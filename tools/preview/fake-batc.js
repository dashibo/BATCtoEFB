// Fake BeyondATC app for the browser preview (not part of the package).
//   node tools/preview/fake-batc.js [port]        default 41718 (the real app uses 41716)
// Speaks the toolbar protocol over a minimal WebSocket server (no packages) and
// plays a short IFR flight LOWW -> EDDM. Test switches (used by preview.html):
//   GET http://127.0.0.1:<port>/ctl?do=<name>
//   menu, loggedout, start, ready, turnaround, prompt, warning, error, traffic,
//   cpdlc, queued, mute, unmute, com2off, drop
"use strict";
const http = require("http");
const crypto = require("crypto");

const port = Number(process.argv[2]) || 41718;
const clients = new Set();
let refuseUntil = 0;

// ---- Minimal WebSocket (RFC 6455, text frames) -------------------------------------------

function frame(text) {
	const data = Buffer.from(text, "utf8");
	let head;
	if (data.length < 126) head = Buffer.from([0x81, data.length]);
	else if (data.length < 65536) { head = Buffer.alloc(4); head[0] = 0x81; head[1] = 126; head.writeUInt16BE(data.length, 2); }
	else { head = Buffer.alloc(10); head[0] = 0x81; head[1] = 127; head.writeBigUInt64BE(BigInt(data.length), 2); }
	return Buffer.concat([head, data]);
}

function send(sock, text) { try { sock.write(frame(text)); } catch (e) { /* closed */ } }
function all(text) { clients.forEach((s) => send(s, text)); }

function onFrames(sock, buf, onText) {
	while (buf.length >= 2) {
		const op = buf[0] & 0x0f, masked = buf[1] & 0x80;
		let len = buf[1] & 0x7f, off = 2;
		if (len === 126) { if (buf.length < 4) break; len = buf.readUInt16BE(2); off = 4; }
		else if (len === 127) { if (buf.length < 10) break; len = Number(buf.readBigUInt64BE(2)); off = 10; }
		const mask = masked ? buf.slice(off, off + 4) : null;
		if (masked) off += 4;
		if (buf.length < off + len) break;
		const data = Buffer.from(buf.slice(off, off + len));
		if (mask) for (let i = 0; i < data.length; i++) data[i] ^= mask[i % 4];
		buf = buf.slice(off + len);
		if (op === 8) { sock.end(); return Buffer.alloc(0); }
		if (op === 9) { try { sock.write(Buffer.concat([Buffer.from([0x8a, data.length]), data])); } catch (e) { /* closed */ } continue; }
		if (op === 1) onText(data.toString("utf8"));
	}
	return buf;
}

// ---- Fake flight ---------------------------------------------------------------------

const SETTINGS = {
	// taxi arrows ON as if left over from an earlier flight (the app switches them off)
	simIs2024: true, taxiArrowsShown: true, voiceVolume: 80, uiSounds: true,
	dynamicVoiceOn: false, dynamicVoiceGender: 0,
	voiceGenderOptions: [{ value: "0", label: "Any" }, { value: "1", label: "Female" }, { value: "2", label: "Male" }],
	autoRespondVoice: 2,
	autoRespondVoiceOptions: ["US Male", "US Female", "UK Male", "UK Female", "AU Male", "Jeff Favignano (Premium Only)"],
	premiumUnits: 48250, premiumUnitsMax: 100000,
	controllerVoice: "Premium", trafficVoice: "Local",
	voiceQualityOptions: [{ value: "Off", label: "Off (No Cost)" }, { value: "Local", label: "Local (No Cost)" }, { value: "Premium", label: "Premium (Higher Cost)" }],
	trafficOn: true, parkedDensity: 6, departuresDensity: 5, arrivalsDensity: 5, enrouteDensity: 3,
	navigraphLinked: true, navigraphUltimate: false, navigraphLiveTraffic: false,
};

const FREQUENCIES = [
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "122.955", name: "Vienna Information", type: "ATIS", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "121.830", name: "Vienna Delivery", type: "Clearance", stationType: "", runways: "", cpdlcLogonCode: "LOWW" },
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "121.605", name: "Vienna Apron", type: "Ground", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "121.780", name: "Vienna Ground", type: "Ground", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "119.405", name: "Vienna Tower", type: "Tower", stationType: "", runways: "11 29", cpdlcLogonCode: "" },
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "123.805", name: "Vienna Tower", type: "Tower", stationType: "", runways: "16 34", cpdlcLogonCode: "" },
	{ airport: "LOWW", airportName: "Vienna Schwechat", frequency: "124.555", name: "Vienna Radar", type: "ApproachDeparture", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "EDDM", airportName: "Munich", frequency: "123.130", name: "Muenchen Information", type: "ATIS", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "EDDM", airportName: "Munich", frequency: "121.730", name: "Muenchen Delivery", type: "Clearance", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "EDDM", airportName: "Munich", frequency: "121.780", name: "Muenchen Ground", type: "Ground", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "EDDM", airportName: "Munich", frequency: "118.705", name: "Muenchen Tower", type: "Tower", stationType: "", runways: "08L 26R", cpdlcLogonCode: "" },
	{ airport: "EDDM", airportName: "Munich", frequency: "120.505", name: "Muenchen Tower", type: "Tower", stationType: "", runways: "08R 26L", cpdlcLogonCode: "" },
	{ airport: "EDDM", airportName: "Munich", frequency: "127.955", name: "Muenchen Approach", type: "Approach", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "", airportName: "", frequency: "134.355", name: "Wien Radar", type: "Center", stationType: "", runways: "", cpdlcLogonCode: "" },
	{ airport: "", airportName: "", frequency: "129.105", name: "Langen Radar", type: "Center", stationType: "", runways: "", cpdlcLogonCode: "" },
];

// scripted requests: action -> [pilot text, ATC reply, next actions]
const SCRIPT = [
	["Request IFR Clearance", "Vienna Delivery, Austrian 7 Kilo Echo, information Bravo, request IFR clearance to Munich.",
		"Austrian 7 Kilo Echo, cleared to Munich via LANUX 2C departure, climb 5000 feet, squawk 4621.",
		["Readback Clearance", "Say Again"]],
	["Readback Clearance", "Cleared to Munich via LANUX 2C, climb 5000 feet, squawk 4621, Austrian 7 Kilo Echo.",
		"Austrian 7 Kilo Echo, readback correct, contact Ground 121.780.",
		["Request Pushback", "Request Taxi"]],
	["Request Taxi", "Vienna Ground, Austrian 7 Kilo Echo, stand C35, request taxi.",
		"Austrian 7 Kilo Echo, taxi to holding point runway 29 via Lima, Bravo.",
		["Readback Taxi", "Report Ready for Departure"]],
	["Report Ready for Departure", "Vienna Tower, Austrian 7 Kilo Echo, ready for departure runway 29.",
		"Austrian 7 Kilo Echo, wind 280 degrees 8 knots, runway 29 cleared for take-off.",
		["Readback Takeoff Clearance", "Request Flight Level 340..", "Report Airborne"]],
];
const DEFAULT_ACTIONS = ["Request IFR Clearance", "Request Pushback", "Request Taxi", "Request Weather.."];

const st = {
	stage: "ready", loggedIn: true, actions: DEFAULT_ACTIONS.slice(), autoTune: true, autoRespond: false,
	facility: "Vienna Delivery|121.830", com2: { label: "Vienna Information", frequency: "122.955", monitor: true },
	mute: { com1: false, com2: false }, prompt: null, taxiCleared: false, settings: JSON.parse(JSON.stringify(SETTINGS)), pct: 0,
	log: [
		"ATCTraffic: Speedbird 8 Mike Lima, contact Tower 119.405.",
		"Traffic: Contact Tower 119.405, Speedbird 8 Mike Lima.",
		"CPDLC_ATC: LOGON ACCEPTED - VIENNA DELIVERY (LOWW)",
	],
};

function msgs() {
	return {
		load: (x) => "LoadState: " + JSON.stringify(Object.assign({ stage: st.stage, text: "", pct: -1, vfr: true, loggedIn: st.loggedIn }, x || {})),
		info: "InfoBoxes: " + JSON.stringify([{ title: "Squawk", info: "4621" }, { title: "Cleared", info: "5000 ft<br>LANUX 2C" }, { title: "ATIS", info: "Bravo" }]),
		actions: "Actions: [" + st.actions.map((a) => a + "\u00ac").join("") + "]",
	};
}

function sendState(sock) {
	const m = msgs();
	const out = (t) => (sock ? send(sock, t) : all(t));
	out("ToolbarVersion: 3.1");
	out(m.load());
	if (st.stage !== "ready" && st.stage !== "turnaround") return;
	out("Callsign: " + JSON.stringify({ full: "Austrian 7 Kilo Echo", shortForm: "AUA7KE" }));
	out("Facility: " + st.facility);
	out("Com2: " + JSON.stringify(st.com2));
	out("RadioMute: " + JSON.stringify(st.mute));
	out("AutoTune: " + st.autoTune);
	out("AutoRespond: " + st.autoRespond);
	out(m.info);
	out("Progress: " + JSON.stringify({ from: "LOWW", to: "EDDM", pct: 12 }));
	out("CommsState: " + JSON.stringify({ mode: "ready", text: "" }));
	out(m.actions);
	if (st.prompt) out("Prompt: " + JSON.stringify(st.prompt));
}

function setActions(list) { st.actions = list; all(msgs().actions); }

function logLine(line) { st.log.push(line); all(line); }

function doAction(a) {
	const step = SCRIPT.find((s) => s[0] === a);
	if (a === "Request Taxi") st.taxiCleared = true;     // taxi arrows only after a taxi clearance
	all("Actions: []");
	all("CommsState: " + JSON.stringify({ mode: "speaking", text: "Transmitting..." }));
	logLine("Player: " + (step ? step[1] : a));
	setTimeout(() => {
		all("CommsState: " + JSON.stringify({ mode: "awaiting", text: "Waiting for ATC..." }));
		setTimeout(() => {
			logLine("ATC: " + (step ? step[2] : "Austrian 7 Kilo Echo, roger."));
			all("CommsState: " + JSON.stringify({ mode: "ready", text: "" }));
			setActions(step ? step[3] : DEFAULT_ACTIONS.slice());
		}, 1200);
	}, 1200);
}

function startLoading(text, done) {
	st.stage = "loading";
	all("Wipe:");
	let pct = 0;
	const t = setInterval(() => {
		pct += 20;
		all(msgs().load({ text: text, pct: pct }));
		if (pct >= 100) { clearInterval(t); st.stage = "ready"; st.actions = DEFAULT_ACTIONS.slice(); done && done(); sendState(); }
	}, 600);
}

function onText(sock, text) {
	const i = text.indexOf(":");
	const cmd = i > 0 ? text.substring(0, i) : text;
	const arg = i > 0 ? text.substring(i + 1).trim() : "";
	if (cmd !== "ping") console.log("<- " + text);
	switch (cmd) {
		case "ping": return send(sock, "Pong:");
		case "atc_log": return st.log.forEach((l) => send(sock, l));
		case "settings": return send(sock, "Settings: " + JSON.stringify(st.settings));
		case "frequencies": return send(sock, "Frequencies: " + JSON.stringify(FREQUENCIES).replace(/\]$/, ",]"));
		case "datis":
			send(sock, "DATIS: LOWW|B|VIENNA INFORMATION BRAVO. RUNWAY 29 FOR DEPARTURE, RUNWAY 34 FOR ARRIVAL. WIND 280 DEGREES 8 KNOTS. CAVOK. TEMPERATURE 12, DEW POINT 4. QNH 1018.");
			send(sock, "DATIS: EDDM|K|MUENCHEN INFORMATION KILO. RUNWAYS 26L AND 26R IN USE. WIND 250 DEGREES 12 KNOTS. FEW 3500. QNH 1016.");
			return send(sock, "DATIS_END:");
		case "set_action": return doAction(arg);
		case "set_autotune": st.autoTune = arg === "true"; return all("AutoTune: " + st.autoTune);
		case "set_autorespond": st.autoRespond = arg === "true"; return all("AutoRespond: " + st.autoRespond);
		case "set_frequency": {
			const f = FREQUENCIES.find((x) => x.frequency === arg);
			st.facility = (f ? f.name : "Nothing Tuned") + "|" + (f ? arg : "");
			return all("Facility: " + st.facility);
		}
		case "set_frequency_com2": {
			const f = FREQUENCIES.find((x) => x.frequency === arg);
			st.com2 = { label: f ? f.name : "Nothing Tuned", frequency: f ? arg : "", monitor: true };
			return all("Com2: " + JSON.stringify(st.com2));
		}
		case "set_setting": {
			try {
				const o = JSON.parse(arg);
				st.settings[o.key] = o.key === "taxiArrowsShown" && !st.taxiCleared ? false : o.value;
			} catch (e) { /* ignore */ }
			return setTimeout(() => all("Settings: " + JSON.stringify(st.settings)), 300);
		}
		case "play_sample": return undefined;
		case "start_flight": return startLoading("Loading flight plan from SimBrief...");
		case "quit_to_menu": st.stage = "menu"; all("Wipe:"); return all(msgs().load());
		case "turnaround": return startLoading("Starting Turnaround...");
		case "ack_error": return all("AppError: ");
		case "prompt_reply": st.prompt = null; all("Prompt: "); return logLine("CPDLC_Pilot: " + arg.toUpperCase());
		default: return undefined;
	}
}

// ---- Test switches -----------------------------------------------------------------------

const CTL = {
	menu: () => { st.stage = "menu"; st.loggedIn = true; all("Wipe:"); all(msgs().load()); },
	loggedout: () => { st.stage = "menu"; st.loggedIn = false; all(msgs().load()); },
	start: () => startLoading("Loading flight plan from SimBrief..."),
	ready: () => { st.stage = "ready"; sendState(); },
	turnaround: () => { st.stage = "turnaround"; sendState(); },
	prompt: () => {
		st.prompt = { id: "p" + Date.now(), title: "Flight Plan Changed", text: "SimBrief has a newer flight plan (LOWW - EDDM, OFP 3). Load it now?", yesLabel: "Load", noLabel: "Keep" };
		all("Prompt: " + JSON.stringify(st.prompt));
	},
	warning: () => all("AppError: " + JSON.stringify({ text: "Your COM1 radio is off. Turn on the avionics to talk to ATC.", fatal: false })),
	error: () => all("AppError: " + JSON.stringify({ text: "The connection to the voice server failed. Restart BeyondATC.", fatal: true })),
	traffic: () => { logLine("ATCTraffic: Lufthansa 2 Tango Alpha, descend flight level 120."); logLine("Traffic: Descend flight level 120, Lufthansa 2 Tango Alpha."); },
	cpdlc: () => logLine("CPDLC_ATC: CLIMB TO AND MAINTAIN FL340. REPORT LEVEL FL340."),
	queued: () => all("CommsState: " + JSON.stringify({ mode: "queued", text: "Request Taxi" })),
	mute: () => { st.mute = { com1: true, com2: true }; all("RadioMute: " + JSON.stringify(st.mute)); },
	unmute: () => { st.mute = { com1: false, com2: false }; all("RadioMute: " + JSON.stringify(st.mute)); },
	com2off: () => all("Com2: "),
	drop: () => { refuseUntil = Date.now() + 6000; clients.forEach((s) => s.destroy()); clients.clear(); },
};

const server = http.createServer((req, res) => {
	const u = new URL(req.url, "http://127.0.0.1");
	res.setHeader("Access-Control-Allow-Origin", "*");
	if (u.pathname === "/ctl" && CTL[u.searchParams.get("do")]) {
		CTL[u.searchParams.get("do")]();
		res.end("ok");
		return;
	}
	res.writeHead(404);
	res.end("fake BeyondATC - WebSocket only");
});

server.on("upgrade", (req, sock) => {
	if (Date.now() < refuseUntil) { sock.destroy(); return; }
	const key = req.headers["sec-websocket-key"];
	const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
	sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
	clients.add(sock);
	let buf = Buffer.alloc(0);
	sock.on("data", (d) => { buf = onFrames(sock, Buffer.concat([buf, d]), (t) => onText(sock, t)); });
	sock.on("close", () => clients.delete(sock));
	sock.on("error", () => clients.delete(sock));
	console.log("client connected");
	sendState(sock);
});

server.listen(port, "127.0.0.1", () => console.log("Fake BeyondATC: ws://127.0.0.1:" + port));

// ---- Traffic feed (like BeyondATC's port 41717 for its Traffic Map) on port + 1 --------------
// Every 3 s an "aircraft-update" with all traffic: flying (in the sim or radio only),
// taxiing, parked and the player. The real feed also sends empty messages in between.
const FEED = [
	// callsign, lat, lon, alt ft, heading, from, to, state, inSim, nm per minute
	["DLH2TA", 48.33, 15.62, 34000, 80, "EDDF", "LOWW", "Flight", true, 7],
	["BAW8ML", 48.32, 14.40, 30500, 200, "EGLL", "LIRF", "Flight", true, 7],
	["EWG7KP", 48.30, 12.20, 12000, 100, "EDDK", "LOWW", "Flight", true, 6],
	["AUA131", 48.20, 14.95, 36000, 250, "LOWW", "LFPG", "Flight", false, 7],
	["SWR29W", 48.10, 13.85, 34800, 300, "LIMC", "EKCH", "Flight", false, 7],
	["RYR4TK", 48.25, 13.30, 25000, 90, "EGSS", "LOWW", "Flight", true, 6],
	["THY1SV", 47.90, 13.10, 38000, 30, "LTFM", "EDDH", "Flight", true, 8],
	["AUA65K", 48.1170, 16.5550, 600, 290, "LOWW", "EDDM", "Taxi", true, 0.25],
	["AUA411", 48.1130, 16.5650, 600, 120, "LOWW", "LIRF", "Parked", true, 0],
	["DLH1JK", 48.3560, 11.7790, 1487, 260, "EDDM", "EDDF", "Parked", true, 0],
];
const feedClients = new Set();
const feedT0 = Date.now() - 30000;
function feedMessage() {
	const min = (Date.now() - feedT0) / 60000;
	return JSON.stringify({
		type: "aircraft-update", playerDepAirport: "LOWW", playerArrAirport: "EDDM", simTime: new Date().toISOString(),
		aircraft: FEED.map((a) => {
			const r = a[4] * Math.PI / 180, d = a[9] * min;
			return { callsign: a[0], lat: a[1] + Math.cos(r) * d / 60, lon: a[2] + Math.sin(r) * d / 60 / Math.cos(a[1] * Math.PI / 180),
				heading: a[4], alt: a[3], speed: a[9] * 60, groundspeed: a[9] * 60, type: "A320", state: a[7], icaoFrom: a[5], icaoTo: a[6],
				inSim: a[8], onGround: a[7] !== "Flight", isPlayer: false, atDestination: false };
		}).concat([{ callsign: "AUA7KE", lat: 48.2, lon: 14.0, heading: 260, alt: 34000, groundspeed: 420, state: "Player", inSim: true, isPlayer: true }]),
	});
}
const feedServer = http.createServer((req, res) => { res.writeHead(400); res.end(); });
feedServer.on("upgrade", (req, sock) => {
	const accept = crypto.createHash("sha1").update(req.headers["sec-websocket-key"] + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
	sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
	feedClients.add(sock);
	sock.on("data", (d) => { onFrames(sock, d, () => {}); });
	sock.on("close", () => feedClients.delete(sock));
	sock.on("error", () => feedClients.delete(sock));
	send(sock, feedMessage());
});
setInterval(() => { const m = feedMessage(); feedClients.forEach((s) => { send(s, m); send(s, ""); }); }, 3000);
feedServer.listen(port + 1, "127.0.0.1", () => console.log("Fake BeyondATC traffic feed: ws://127.0.0.1:" + (port + 1)));
