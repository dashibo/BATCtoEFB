// Self-test without the sim (run by build.ps1).
//   node tools/test-core.js
// - every source file of the window is pure ASCII (the sim's fonts have no
//   other glyphs; non-ASCII must be written as \u escapes)
// - the protocol parsers in src/ui/proto.js with fixed inputs
// - the window bundles and renders every page with fake messages (tiny DOM stub)
"use strict";
const path = require("path");
const fs = require("fs");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
// sim airport data (RJTT read from the sim scenery) is not in the public repository: the
// tests that need it run only where the file is
const HAVE_SIM_AP = fs.existsSync(path.join(root, "tools", "test-data", "airport-rjtt-sim.json"));
if (!HAVE_SIM_AP) console.log("note: tools/test-data/airport-rjtt-sim.json missing - the sim airport tests are skipped");
let fails = 0, checks = 0;
function check(cond, msg) { checks++; if (!cond) { fails++; console.log("FAIL: " + msg); } }
function eq(a, b, msg) {
	const sa = typeof a === "string" ? a : JSON.stringify(a), sb = typeof b === "string" ? b : JSON.stringify(b);
	check(sa === sb, msg + ": got '" + sa + "', expected '" + sb + "'");
}

// ---- ASCII --------------------------------------------------------------------------
["src/ui", "src/efb"].forEach((dir) => {
	fs.readdirSync(path.join(root, dir)).forEach((f) => {
		const text = fs.readFileSync(path.join(root, dir, f), "utf8");
		const bad = text.match(/[^\x09\x0a\x0d\x20-\x7e]/);
		check(!bad, dir + "/" + f + ": non-ASCII character '" + (bad && bad[0]) + "'");
	});
});

function load(entry) {
	const code = esbuild.buildSync({ entryPoints: [path.join(root, entry)], bundle: true, write: false, format: "cjs", platform: "node",
		define: { APP_VERSION: '"test"' } }).outputFiles[0].text;
	const m = { exports: {} };
	new Function("module", "exports", "require", code)(m, m.exports, require);
	return m.exports;
}

// ---- Parsers -----------------------------------------------------------------------------
const P = load("src/ui/proto.js");

eq(P.ascii("Vienna \u2022 121.830"), "Vienna - 121.830", "ascii bullet");
eq(P.ascii("M\u00fcnchen \u00c4rger \u00df"), "Muenchen Aerger ss", "ascii umlauts");
eq(P.ascii("Z\u00fcrich \u00e9t\u00e9 Krak\u00f3w"), "Zuerich ete Krakow", "ascii accents");
eq(P.ascii("wind 280\u00b0 \u2013 8 kt \u201cok\u201d\u2026"), "wind 280 deg - 8 kt \"ok\"...", "ascii symbols");
eq(P.ascii("line1\r\nline2\tx"), "line1\nline2 x", "ascii control chars");
eq(P.ascii(null), "", "ascii null");
eq(P.esc("<b>\"A&B\"</b>"), "&lt;b&gt;&quot;A&amp;B&quot;&lt;/b&gt;", "esc");
eq(P.thousands(1234567), "1,234,567", "thousands");

eq(P.splitMessage("ATC: Austrian 7KE, climb FL340: now"), { type: "ATC", body: "Austrian 7KE, climb FL340: now" }, "split ATC");
eq(P.splitMessage("DATIS_END:"), { type: "DATIS_END", body: "" }, "split DATIS_END");
eq(P.splitMessage("Pong"), { type: "Pong", body: "" }, "split without colon");
eq(P.splitMessage("RadioMute:{\"com1\":true}"), { type: "RadioMute", body: "{\"com1\":true}" }, "split without space");

eq(P.parseActions("[Request Taxi\u00acRequest IFR Clearance\u00ac]"), ["Request Taxi", "Request IFR Clearance"], "actions with separator");
eq(P.parseActions("[Request Taxi, Say Again]"), ["Request Taxi", "Say Again"], "actions with commas");
eq(P.parseActions("[Climb to FL340, then direct OBOKA\u00ac]"), ["Climb to FL340, then direct OBOKA"], "comma inside an action");
eq(P.parseActions("[]"), [], "no actions");
eq(P.parseActions(""), [], "empty actions");

eq(P.parseFacility("Vienna Tower|119.405"), { name: "Vienna Tower", freq: "119.405", state: false }, "facility");
eq(P.parseFacility("No Station Tuned|"), { name: "No Station Tuned", freq: "", state: true }, "facility none");
eq(P.parseFacility("Radio Off|118.000"), { name: "Radio Off", freq: "", state: true }, "facility radio off");
eq(P.parseCom2("{\"label\":\"Wien Radar\",\"frequency\":\"134.355\",\"monitor\":true}"), { label: "Wien Radar", frequency: "134.355", monitor: true }, "com2");
eq(P.parseCom2(""), null, "com2 empty");
eq(P.parseCom2("{\"label\":\" \"}"), null, "com2 no label");

eq(P.parseInfoBoxes("[{\"title\":\"Cleared\",\"info\":\"FL330<br>direct OBOKA<br/>\"}]"), [{ title: "Cleared", lines: ["FL330", "direct OBOKA"] }], "info boxes");
eq(P.parseInfoBoxes(""), [], "info boxes empty");
eq(P.parseLoadState("{\"stage\":\"download\",\"text\":\"Loading\",\"pct\":40}"), { stage: "download", text: "Loading", pct: 40, vfr: false, loggedIn: true }, "load state");
eq(P.parseLoadState("{\"stage\":\"menu\",\"loggedIn\":false,\"vfr\":true}").loggedIn, false, "load state logged out");
eq(P.parseLoadState("x"), { stage: "ready", text: "", pct: -1, vfr: false, loggedIn: true }, "load state broken");
eq(P.parseDatis("EDDM|K|INFO KILO|RWY 26"), { icao: "EDDM", letter: "K", text: "INFO KILO|RWY 26" }, "datis");

eq(P.logEntry("ATCTraffic", "x").filter, "traffic", "log ATCTraffic");
eq(P.logEntry("Player", "x").tag, "YOU", "log player");
eq(P.logEntry("CPDLC_Pilot", "x").filter, "cpdlc", "log cpdlc");
eq(P.logEntry("Facility", "x"), null, "not a log line");
check(!P.logVisible(P.logEntry("Traffic", "x"), false, true), "traffic hidden");
check(P.logVisible(P.logEntry("ATC", "x"), false, false), "ATC always shown");

check(P.commsBusy("speaking") && P.commsBusy("queued") && !P.commsBusy("ready") && !P.commsBusy("traffic"), "comms busy");
eq(P.commsCaption("queued"), "QUEUED REQUEST", "comms caption");

const F = P.parseFrequencies(JSON.stringify([
	{ airport: "LOWW", airportName: "Vienna", frequency: "119.405", name: "Tower", type: "Tower", runways: "11 29" },
	{ airport: "LOWW", airportName: "Vienna", frequency: "119.405", name: "Tower", type: "Tower", runways: "" },
	{ airport: "LOWW", airportName: "Vienna", frequency: "122.955", name: "ATIS", type: "ATIS", cpdlcLogonCode: "" },
	{ airport: "LOWW", airportName: "Vienna", frequency: "124.555", name: "Radar", type: "ApproachDeparture" },
	{ airport: "KXYZ", airportName: "Field", frequency: "118.000", name: "AWOS", type: "AWOS", stationType: "ASOS" },
	{ airport: "KXYZ", airportName: "Field", frequency: "", name: "", type: "None" },
	{ airport: "", airportName: "", frequency: "134.355", name: "Wien Radar", type: "Center" },
	{ airport: "", airportName: "", frequency: "126.500", name: "FIS", type: "VFR", cpdlcLogonCode: "EDWW" },
]).replace(/\]$/, ",]"));
check(!!F, "frequencies parsed (trailing comma)");
if (F) {
	eq(F.airports.map((a) => a.icao), ["LOWW", "KXYZ"], "airports in order");
	eq(F.airports[0].groups.map((g) => g.title), ["ATIS", "Tower", "TRACON"], "group order and titles");
	eq(F.airports[0].groups[1].items.length, 1, "duplicate frequency dropped");
	eq(F.airports[0].groups[1].items[0].runways, ["11", "29"], "runways");
	eq(F.airports[1].groups[0].title, "ASOS", "AWOS title from station type");
	eq(F.center.length, 1, "center");
	eq(F.vfr[0].cpdlc, "EDWW", "cpdlc logon code");
}
eq(P.parseFrequencies("not json"), null, "frequencies broken");

// ---- Window: render every page and state with a tiny DOM stub ---------------------------------
function el() {
	const e = {
		innerHTML: "", className: "", style: {}, scrollTop: 0, scrollHeight: 0, clientHeight: 700, clientWidth: 1200, textContent: "",
		classList: { add() {}, remove() {} },
		addEventListener() {}, getAttribute() { return null; }, querySelectorAll() { return []; },
		querySelector(sel) { const m = /data-r="(\w+)"/.exec(sel); if (m) { e._r = e._r || {}; return e._r[m[1]] || (e._r[m[1]] = el()); } return e._kids[sel] || (e._kids[sel] = el()); },
		contains() { return true; },
		getBoundingClientRect() { return { top: 0, left: 0, width: 100, height: 100 }; },
		_kids: {},
	};
	return e;
}
global.WebSocket = function () { this.readyState = 0; this.addEventListener = function () {}; this.close = function () {}; this.send = function () {}; };
global.setInterval = function () { return 0; };
global.window = { addEventListener() {} };
// the window with MAP and TAXI (the device page of BATCtoEFB Link); the EFB app loads only the core (checked below)
const W = load("src/ui/pages-maps.js");
const host = el();
const ui = new W.BatcUi(host, { visible: true });
const sent = [];
ui.link.send = function (t) { sent.push(t); return true; };
ui.link.isOpen = function () { return true; };
const allHtml = () => [ui.headHtml(), ui.stateHtml(), ui.radiosHtml(), ui.atisHtml(), ui.chipsHtml(), ui.actionsHtml(), ui.optionsHtml(),
	ui.logHtml(), ui.freqHtml(), ui.setupHtml(), ui.overlayHtml()].join("");
function asciiPage(label) {
	const h = allHtml();
	const bad = h.match(/[^\x0a\x20-\x7e]/);
	check(!bad, label + ": non-ASCII in the page '" + (bad && bad[0]) + "'");
	check(h.indexOf("undefined") < 0 && h.indexOf("NaN") < 0, label + ": 'undefined' or 'NaN' in the page");
}
asciiPage("disconnected");
check(ui.stateHtml().indexOf("not connected") >= 0, "disconnected page");
ui.onOpen();
check(sent.indexOf("atc_log") >= 0 && sent.indexOf("settings") >= 0, "requests on connect");
[
	"LoadState: {\"stage\":\"ready\"}",
	"Callsign: {\"full\":\"Austrian 7 Kilo Echo\",\"shortForm\":\"AUA7KE\"}",
	"Facility: Wien \u2022 Delivery|121.830",
	"Com2: {\"label\":\"Vienna Information\",\"frequency\":\"122.955\",\"monitor\":true}",
	"InfoBoxes: [{\"title\":\"Squawk\",\"info\":\"4621\"},{\"title\":\"Cleared\",\"info\":\"5000 ft<br>LANUX 2C\"},{\"title\":\"ATIS\",\"info\":\"B\"}]",
	"Actions: [Request IFR Clearance\u00acRequest Taxi\u00ac]",
	"ATC: Austrian 7KE, M\u00fcnchen Radar, identified.",
	"Player: Request IFR clearance",
	"Traffic: Speedbird 8ML climbing",
	"Progress: {\"from\":\"LOWW\",\"to\":\"EDDM\",\"pct\":12}",
	"Frequencies: [{\"airport\":\"LOWW\",\"airportName\":\"Vienna\",\"frequency\":\"122.955\",\"name\":\"ATIS\",\"type\":\"ATIS\"},{\"airport\":\"LOWW\",\"airportName\":\"Vienna\",\"frequency\":\"119.405\",\"name\":\"Tower\",\"type\":\"Tower\",\"runways\":\"11 29\"},]",
	"DATIS: LOWW|B|INFO BRAVO",
	"DATIS_END:",
	"Settings: {\"simIs2024\":true,\"voiceVolume\":80,\"dynamicVoiceOn\":true,\"voiceGenderOptions\":[{\"value\":\"0\",\"label\":\"Any\"}],\"autoRespondVoiceOptions\":[\"US Male\"],\"voiceQualityOptions\":[{\"value\":\"Local\",\"label\":\"Local\"}],\"controllerVoice\":\"Local\",\"premiumUnits\":0,\"premiumUnitsMax\":100}",
].forEach((m) => ui.onMessage(m));
check(ui.flightUi(), "flight ready");
eq(ui.log.length, 3, "log lines");
eq(ui.actions, ["Request IFR Clearance", "Request Taxi"], "actions stored");
asciiPage("flight");
check(ui.atisHtml().indexOf("INFO BRAVO") >= 0 && ui.atisHtml().indexOf("122.955") >= 0, "D-ATIS with its frequency on the ATC page");
check(ui.freqHtml().indexOf("INFO BRAVO") < 0, "no D-ATIS text on the FREQ page");
check(ui.setupHtml().indexOf("Auto Respond") >= 0 && ui.headHtml().indexOf("data-tip=") >= 0 && ui.optionsHtml().indexOf("Allow your co-pilot to respond to ATC") >= 0, "hover information");
check(ui.radiosHtml().indexOf("Wien - Delivery") >= 0, "facility converted to ASCII");
ui.settings.showTraffic = false;
check(ui.logHtml().indexOf("Speedbird") < 0, "traffic filtered");
{
	const lh = ui.logHtml();
	check(lh.indexOf("Request IFR clearance") < lh.indexOf("identified"), "log: newest message first");
	check(/bx-mtime">\d\d\.\d\d\.<br>\d\d:\d\d</.test(lh), "log: date over time");
	check(lh.indexOf("bx-msg you latest") >= 0 && lh.split(" latest").length === 2, "log: only the newest message highlighted");
	const rh = ui.radiosHtml();
	check(rh.indexOf("bx-comrow") >= 0 && rh.indexOf("COM2") >= 0 && rh.indexOf("CALL") >= 0, "radios in one row");
	const ch = ui.chipsHtml();
	check(ch.indexOf(">SQWK<") >= 0 && ch.indexOf("5000 ft - LANUX 2C") >= 0, "info boxes: short title and value in one line");
	check(ui.atisHtml().indexOf("atis-more") >= 0 && !ui.atisOpen, "ATIS text short");
	ui.action("atis-more", "");
	check(ui.atisOpen && ui.atisHtml().indexOf("bx-atis open") >= 0, "ATIS text opens on a tap");
	ui.action("atis-more", "");
}
ui.action("action", "Request Taxi");
eq(sent[sent.length - 1], "set_action: Request Taxi", "action sent");
eq(ui.actions.length, 0, "actions cleared after a request");
ui.action("action", "Request Taxi");
eq(sent[sent.length - 1], "set_action: Request Taxi", "stale action not sent twice");
ui.action("step", "voiceVolume:5");
eq(ui.app.voiceVolume, 85, "volume step");
ui.onMessage("Settings: " + JSON.stringify(Object.assign({}, ui.app, { voiceVolume: 80 })));
eq(ui.app.voiceVolume, 85, "echo of an old value ignored");
ui.action("tune2", "122.955");
eq(sent[sent.length - 1], "set_frequency_com2: 122.955", "tune COM2");
ui.onMessage("Prompt: {\"id\":\"p1\",\"title\":\"Fl\u00fcgel\",\"text\":\"Load?\",\"yesLabel\":\"Load\",\"noLabel\":\"Keep\"}");
asciiPage("prompt");
ui.action("prompt", "yes");
eq(sent[sent.length - 1], "prompt_reply:p1:yes", "prompt reply");
ui.onMessage("AppError: {\"text\":\"COM1 off\",\"fatal\":false}");
check(ui.overlayHtml().indexOf("WARNING") >= 0, "warning overlay");
ui.action("ack-error", "");
eq(sent[sent.length - 1], "ack_error", "ack error");
ui.action("pick", "autoRespondVoice");
ui.action("pk-set", "0");
eq(sent[sent.length - 1], "set_setting: {\"key\":\"autoRespondVoice\",\"value\":0}", "picker sends a number for the manual voice");
ui.app.simIs2024 = false;
check(ui.setupHtml().indexOf("Show Taxi Arrows") >= 0, "taxi arrows always shown, also without simIs2024");
ui.page = "atc";
ui.action("page", "setup");
eq(sent[sent.length - 1], "settings", "SETUP asks for the settings again");
ui.onMessage("Settings: " + JSON.stringify(Object.assign({}, ui.app, { simIs2024: true })));
check(ui.setupHtml().indexOf("Show Taxi Arrows") >= 0, "taxi arrows shown after fresh settings");
ui.onMessage("LoadState: {\"stage\":\"loading\"}");
ui.onMessage("LoadState: {\"stage\":\"ready\"}");
eq(sent[sent.length - 1], "settings", "settings asked again when a flight is ready");
ui.onMessage("LoadState: {\"stage\":\"menu\",\"vfr\":true}");
asciiPage("menu");
check(ui.stateHtml().indexOf("VFR_MSFS") >= 0, "menu with VFR");
ui.onMessage("Wipe:");
eq(ui.log.length, 0, "wipe clears the log");
ui.onClose(true);
check(!ui.connected && ui.app === null, "disconnect clears the app settings");


// ---- MAP page: geometry, SimBrief, rendering ---------------------------------------------------
const G = load("src/ui/geo.js");
const near = (a, b, tol, msg) => check(Math.abs(a - b) <= tol, msg + ": got " + a + ", expected " + b);
near(G.distNm(48.110278, 16.569722, 48.353783, 11.786086), 193, 3, "distance LOWW - EDDM");
near(G.bearing(48.110278, 16.569722, 48.353783, 11.786086), 274, 3, "course LOWW - EDDM");
near(G.distNm(0, 0, 0, 1), 60, 0.2, "one degree on the equator");
eq(G.windComponents(250, 35, 270), { head: 33, cross: -12 }, "wind 250/35 on track 270");
eq(G.windComponents(90, 20, 270), { head: -20, cross: 0 }, "tailwind");
eq(G.hhmm(3900), "1:05", "hhmm");
eq(G.hhmm(-5), "--", "hhmm negative");
eq(G.zulu(53520), "14:52Z", "zulu");
eq(G.zulu(86400 + 60), "00:01Z", "zulu over midnight");
check(/username=kobi%20waldi/.test(G.simbriefUrl("kobi waldi")) && /userid=123456&/.test(G.simbriefUrl("123456")), "SimBrief URL");

const ofpJson = JSON.parse(fs.readFileSync(path.join(root, "tools", "preview", "fake-ofp.json"), "utf8"));
const ofp = G.parseOfp(ofpJson);
check(!ofp.error, "fake OFP parsed: " + ofp.error);
eq(ofp.fixes.map((x) => x.ident).join(" "), "LOWW LANUX TOC DOSUX LNZ ABNUD SBG TOD ROKIL EDDM", "route fixes (airport not twice)");
eq(ofp.units, "kg", "OFP units");
eq(ofp.callsign, "AUA7KE", "OFP callsign");
eq(G.parseOfp({ fetch: { status: "Error: Unknown UserID" } }).error, "Error: Unknown UserID", "SimBrief error");
check(!!G.parseOfp({ origin: {}, destination: {} }).error, "OFP without airports");

const pr = G.routeProgress(ofp.fixes, 48.33, 15.7);       // between LANUX and TOC
eq(pr.next, 2, "next fix between LANUX and TOC");
check(pr.off < 3, "on the route: " + pr.off);
near(pr.dtg, G.distNm(48.33, 15.7, 48.352, 15.42) + 160, 25, "distance to go");
eq(G.routeProgress(ofp.fixes, 48.301, 16.012).next, 2, "at LANUX the next fix is TOC");
eq(G.routeProgress(ofp.fixes, 48.35, 11.79).next, 9, "at the destination");

const M = load("src/ui/map.js");
// the map comes in layers (bg, tr, tf, fg); most checks look at all of them together
const mapAll = (o) => { const r = M.mapHtml(o); return { html: r.bg + r.rt + r.tr + r.tf + r.fg, r: r }; };
const mapBox = (u) => { const b = u.mapBoxHtml(); return b.bg + (b.rt || "") + b.tr + b.tf + b.fg + b.ovl; };
const sim = { lat: 48.33, lon: 15.7, gs: 420, alt: 34000, vs: 0, hdg: 275, trk: 272, windDir: 250, windKt: 35, fuelLb: 12000, flowPph: 5200, zulu: 50000 };
["plane", "route"].forEach((mode) => {
	const r = mapAll({ w: 900, h: 420, ofp: ofp, sim: sim, mode: mode, range: 40 });
	check(r.html.indexOf("<svg") === 0 && r.html.indexOf("LANUX") > 0 || mode === "plane", "map " + mode + " has the route labels");
	check(!/[^\x0a\x20-\x7e]/.test(r.html) && r.html.indexOf("NaN") < 0 && r.html.indexOf("stroke") < 0, "map " + mode + ": ASCII, no NaN, no strokes");
});
check(mapAll({ w: 900, h: 420, ofp: ofp, sim: sim, mode: "route", range: 40 }).html.indexOf("EDDM") > 0, "whole route shows the destination");
const BM = load("src/ui/basemap.js");
const st = BM.basemapStats();
check(st.land > 1000 && st.lakes > 100 && st.borders > 100, "basemap data: " + JSON.stringify(st));
const hp = mapAll({ w: 900, h: 420, ofp: ofp, sim: sim, mode: "plane", range: 40 }).html;
check(hp.indexOf("fill=\"#1e242b\"") > 0 && hp.indexOf("fill=\"#3e4752\"") > 0, "land and borders around Austria");
const hr = mapAll({ w: 1200, h: 700, ofp: ofp, sim: sim, mode: "plane", range: 640 }).html;
check(hr.length < 150000, "map at 640 nm stays small enough: " + Math.round(hr.length / 1024) + " KB");
const sea = mapAll({ w: 900, h: 420, ofp: null, sim: { lat: 45, lon: -30, gs: 0, hdg: 0, trk: 0 }, mode: "plane", range: 40 }).html;
check(sea.indexOf("#1e242b") < 0, "no land in the middle of the Atlantic");
check(hr.indexOf(">GERMANY<") > 0 && hr.indexOf(">AUSTRIA<") > 0 && hr.indexOf(">ITALY<") > 0, "country names at 640 nm");
check(hr.indexOf(">LUXEMBOURG<") < 0, "small countries only when zoomed in");
const zl = mapAll({ w: 1200, h: 700, ofp: null, sim: { lat: 49.7, lon: 6.1, gs: 0, hdg: 0, trk: 0 }, mode: "plane", range: 80 }).html;
check(zl.indexOf(">LUXEMBOURG<") > 0, "Luxembourg at 80 nm");
check(BM.webZoom(350 / 640, 48) > 4 && BM.webZoom(350 / 640, 48) < 6, "web zoom at 640 nm");
eq(M.parseTraffic([{ uId: 7, lat: 48.1, lon: 15.2, alt: 1000, heading: 90 }, { uId: 0, lat: 1, lon: 1 }, { lat: 0, lon: 0, uId: 3 }]).length, 1, "traffic parsed (alt m -> ft, invalid ones dropped)");
near(M.parseTraffic([{ uId: 7, lat: 48.1, lon: 15.2, alt: 1000, heading: 90 }])[0].altFt, 3281, 1, "traffic altitude in feet");
eq(M.parseTraffic("x"), null, "traffic: no answer");
const tf = [{ id: 1, lat: sim.lat, lon: sim.lon, altFt: 34000, hdg: 0, vs: 0 }, { id: 2, lat: sim.lat + 0.1, lon: sim.lon, altFt: 34500, hdg: 90, vs: 0 },
	{ id: 3, lat: sim.lat - 0.1, lon: sim.lon + 0.1, altFt: 30000, hdg: 180, vs: -1500 }];
const ht = mapAll({ w: 900, h: 420, ofp: ofp, sim: sim, mode: "plane", range: 40, traffic: tf }).html;
check(ht.indexOf(">FL345<") > 0 && ht.indexOf(">FL300<") > 0, "traffic labels: altitude");
check(ht.indexOf(">FL340<") < 0, "our own aircraft is not shown as traffic");
check(ht.indexOf("#ff6ec7") > 0 && ht.indexOf("bx-maptfc near") > 0, "pink traffic, within 1000 ft bold");
const hcs = mapAll({ w: 900, h: 420, ofp: null, sim: sim, mode: "plane", range: 40,
	traffic: [{ id: 9, lat: sim.lat + 0.1, lon: sim.lon, altFt: 12000, hdg: 0, vs: 0, gs: 280, cs: "DLH2TA" }] }).html;
check(hcs.indexOf(">DLH2TA<") > 0 && hcs.indexOf(">FL120<") > 0 && hcs.indexOf("kt") < 0, "traffic label: callsign and flight level only");
check(ht.indexOf(">AI<") > 0, "traffic without callsign labelled AI");
const low = mapAll({ w: 900, h: 420, ofp: null, sim: sim, mode: "plane", range: 40, traffic: [{ id: 8, lat: sim.lat + 0.1, lon: sim.lon, altFt: 6800, hdg: 0 }] }).html;
check(low.indexOf(">FL068<") > 0, "low traffic as FL068");

// OFP plan data, track up, trail, places, profile
eq(ofp.fixes[2].ident + " " + ofp.fixes[2].alt + " " + ofp.fixes[2].t, "TOC 34000 840", "planned level and time at a fix");
eq(ofp.dest.t, 4260, "planned time at the destination");
eq(ofp.alternate && ofp.alternate.ident, "EDDN", "alternate");
eq(ofp.schedOff, 1796074200 % 86400, "planned take-off (UTC seconds of the day)");
const tu = mapAll({ w: 900, h: 420, ofp: ofp, sim: sim, mode: "plane", range: 160, trackUp: true, places: true, planBase: 36000,
	trail: [{ lat: 48.30, lon: 15.95 }, { lat: 48.32, lon: 15.8 }] }).html;
check(tu.indexOf("NaN") < 0 && !/[^\x0a\x20-\x7e]/.test(tu) && tu.indexOf("stroke") < 0 && tu.indexOf("transform") < 0, "track-up map: ASCII, no NaN, no strokes, no transforms");
check(tu.indexOf("#c8a24a") > 0, "trail drawn");
check(tu.indexOf("bx-mapplan") > 0 && tu.indexOf("10:") > 0, "planned level and time at the fixes ahead");
check(/bx-mapplace(\sapt)?"/.test(tu), "cities / airports drawn");
const pf = M.profileHtml({ w: 900, h: 100, ofp: ofp, sim: sim });
check(pf.indexOf(">TOC<") > 0 && pf.indexOf(">TOD<") > 0 && pf.indexOf(">FL340<") > 0 && pf.indexOf("NaN") < 0, "vertical profile");
eq(M.profileHtml({ w: 900, h: 100, ofp: null, sim: sim }), "", "no profile without a plan");
// device page (VFR chart / terrain): route in its own layer, the projection handed out, light colours
{
	const vr = M.mapHtml({ w: 900, h: 420, ofp: ofp, sim: sim, mode: "plane", range: 40, light: true });
	check(vr.rt.indexOf("LANUX") > 0 && vr.bg.indexOf("LANUX") < 0, "map: route and its names in their own layer (rt), not in the map (bg)");
	check(vr.view && Math.abs(vr.view.scale - 420 / 2 / 40) < 1e-9 && vr.view.w === 900 && typeof vr.view.lat === "number", "map: the projection is handed out (view)");
	check(vr.bg.indexOf("#eef0e4") > 0 && vr.rt.indexOf("#a08cb0") > 0 && vr.fg.indexOf("#e0701a") > 0, "VFR look: light land, borders again over the terrain, orange aircraft");
	const dk = M.mapHtml({ w: 900, h: 420, ofp: ofp, sim: sim, mode: "plane", range: 40 });
	check(vr.rt.indexOf('class="bx-route" fill="#ff1fe0"') > 0 && vr.rt.indexOf('class="bx-routerim" fill="#ffffff"') > 0, "own route magenta on a white rim (light VFR map)");
	check(dk.rt.indexOf('class="bx-route" fill="#ff1fe0"') > 0 && dk.rt.indexOf('class="bx-routerim" fill="#120612"') > 0 && dk.rt.indexOf("#5b9bd8") < 0, "own route magenta on a dark rim (dark map), no blue route left");
	check(dk.rt.indexOf("bx-routerim") < dk.rt.indexOf('class="bx-route"'), "rim drawn under the route");
	check(M.profileHtml({ w: 900, h: 100, ofp: ofp, sim: sim }).indexOf('fill="#ff1fe0"') > 0, "profile: route line magenta too");
	const ter = { total: 100, pts: [{ d: 30, ft: 1200 }, { d: 35, ft: 1500 }, { d: 50, ft: null }, { d: 60, ft: 3000 }, { d: 62, ft: 2800 }] };
	const pft = M.profileHtml({ w: 900, h: 100, ofp: ofp, sim: sim, terrain: ter });
	check(pft.indexOf('fill="#6e767f"') > 0 && pft.indexOf("NaN") < 0, "profile: terrain silhouette under the route, grey well below the plan (gaps left out)");
	const terHigh = { total: 100, pts: [{ d: 50, ft: 34500 }, { d: 51, ft: 34500 }] };
	const pfh = M.profileHtml({ w: 900, h: 100, ofp: ofp, sim: sim, terrain: terHigh });
	check(pfh.indexOf('fill="#c83a30"') > 0, "profile: terrain at the planned level in red");
	const low = { lat: 47.3, lon: 11.4, gs: 110, alt: 8500, hdg: 72, trk: 72, onGround: false };
	const ah = M.aheadProfileHtml({ w: 900, h: 100, sim: low, terrain: { total: 20, pts: [{ d: 0, ft: 2000 }, { d: 3, ft: 2400 }, { d: 10, ft: 7800 }, { d: 15, ft: 8600 }, { d: 20, ft: 5000 }] } });
	check(ah.indexOf("TERRAIN AHEAD") > 0 && ah.indexOf("#c8a428") > 0 && ah.indexOf("#c83a30") > 0 && ah.indexOf("20 NM") > 0, "terrain ahead: silhouette, yellow within 1000 ft, red at or above, distances");
	const ahG = M.aheadProfileHtml({ w: 900, h: 100, sim: Object.assign({}, low, { onGround: true }), terrain: { total: 20, pts: [{ d: 0, ft: 9000 }, { d: 20, ft: 9000 }] } });
	check(ahG.indexOf("#c83a30") < 0 && ahG.indexOf("#3d8a55") > 0, "terrain ahead: on the ground green, no warning colours");
	check(ah.indexOf("#6e767f") > 0, "terrain ahead: grey where it is well below you");
}
ui.ofp = ofp; ui.sim = sim; ui.settings.mapTod = true; ui.settings.mapPlan = true; ui.takeoffZulu = 50000 - 1500;
const mi = ui.mapInfoHtml();
check(mi.indexOf(">TOD<") > 0 && mi.indexOf(" nm") > 0, "TOD box in the info bar");
check(/bx-(ok|late)/.test(mi), "early / late at the next waypoint");
ui.metars = [{ role: "DEST", icao: "EDDM", text: "EDDM 302250Z 04003KT 2100 BR OVC001 00/00 Q1030" }];
ui.settings.mapMetar = true;
check(mapBox(ui).indexOf("Q1030") > 0, "METAR on the map");
ui.settings.mapMetar = false;
check(mapBox(ui).indexOf("Q1030") < 0, "METAR switched off");

ui.ofp = ofp;
ui.sim = sim;
ui.page = "map";
const info = ui.mapInfoHtml();
check(info.indexOf("420 kt") >= 0 && info.indexOf("FL340") >= 0 && info.indexOf("TOC") >= 0 && info.indexOf("ETA") >= 0 && info.indexOf("kg") >= 0, "map info bar");
check(!/[^\x0a\x20-\x7e]/.test(info + ui.mapCtlHtml() + mapBox(ui)) && (info + mapBox(ui)).indexOf("NaN") < 0, "map page ASCII, no NaN");
ui.action("map-zoom", "1");
eq(ui.mapRange, 80, "zoom out");
check(ui.headHtml().indexOf('data-x="map"') >= 0, "MAP page button");
check(ui.setupHtml().indexOf('data-in="simbriefId"') >= 0, "SimBrief field on SETUP");
// taxi arrows start OFF: BeyondATC reporting ON after a (re)connection is switched off once
ui.app = { taxiArrowsShown: false };
ui.onOpen();
ui.onMessage("Settings: {\"taxiArrowsShown\":true,\"voiceVolume\":50}");
eq(sent[sent.length - 1], "set_setting: {\"key\":\"taxiArrowsShown\",\"value\":false}", "taxi arrows switched off after connecting");
eq(ui.app.taxiArrowsShown, false, "taxi arrows shown OFF");
ui.localSetAt = {};
const n0 = sent.length;
ui.onMessage("Settings: {\"taxiArrowsShown\":true,\"voiceVolume\":50}");
eq(sent.length, n0, "only once per connection (later ON is the pilot's or BeyondATC's)");
ui.onMessage("Wipe:");
ui.onMessage("Settings: {\"taxiArrowsShown\":true}");
eq(sent[sent.length - 1], "set_setting: {\"key\":\"taxiArrowsShown\",\"value\":false}", "taxi arrows switched off for a new flight");

// no timed auto-scroll on the ATC page (removed on the user's wish)
check(typeof ui.logReturn === "undefined" && typeof ui.pageReturn === "undefined", "no timed auto-scroll");

// parked traffic is left out
ui.tfcHist = {};
const T0 = 1000000;
const park = { id: 1, lat: 48.1, lon: 16.5, altFt: 600, hdg: 0 }, fly = { id: 2, lat: 48.2, lon: 15.0, altFt: 30000, hdg: 90 };
eq(ui.movingTraffic([park, fly], T0).length, 0, "new traffic waits until it moved");
const fly2 = Object.assign({}, fly, { lon: 15.01 });
eq(ui.movingTraffic([park, fly2], T0 + 1000).map((x) => x.id).join(","), "2", "flying aircraft shown, parked one not");
const taxi1 = { id: 3, lat: 48.11, lon: 16.55, altFt: 600, hdg: 0 };
ui.movingTraffic([taxi1], T0 + 2000);
eq(ui.movingTraffic([Object.assign({}, taxi1, { lat: 48.1102 })], T0 + 6000).length, 1, "taxiing aircraft (about 22 m in 4 s) shown");
eq(ui.movingTraffic([Object.assign({}, taxi1, { lat: 48.1102 })], T0 + 15000).length, 0, "stopped for 8 s: hidden again");

// BeyondATC traffic feed (port 41717)
const fd = M.parseFeedTraffic({ type: "aircraft-update", aircraft: [
	{ callsign: "TTW217", lat: 35.55, lon: 139.76, heading: 330, alt: 20, groundspeed: 0, state: "Parked", icaoFrom: "RJTT", icaoTo: "RCTP", inSim: true, onGround: true, isPlayer: false },
	{ callsign: "ANA850", lat: 35.3, lon: 139.9, heading: 340, alt: 3000, groundspeed: 160, state: "Flight", icaoFrom: "RJFF", icaoTo: "RJTT", inSim: true, onGround: false, isPlayer: false },
	{ callsign: "JAL55", lat: 35.0, lon: 140.3, heading: 20, alt: 7000, groundspeed: 280, state: "Flight", icaoFrom: "ROAH", icaoTo: "RJTT", inSim: false, onGround: false, isPlayer: false },
	{ callsign: "QREX4411", lat: 35.55, lon: 139.78, heading: 50, alt: 20, groundspeed: 12, state: "Player", inSim: true, onGround: true, isPlayer: true },
	{ callsign: "ANA22", lat: 35.54, lon: 139.79, heading: 160, alt: 20, groundspeed: 14, state: "Taxi", icaoFrom: "RJTT", icaoTo: "RJCC", inSim: true, onGround: true, isPlayer: false },
] });
eq(fd.map((x) => x.cs).join(","), "ANA850,JAL55,ANA22", "feed: parked and player left out, taxiing kept");
check(fd[1].radio && !fd[0].radio, "feed: radio only marked");
eq(M.parseFeedTraffic({ type: "other" }), null, "feed: other messages ignored");
const ft = mapAll({ w: 900, h: 420, ofp: null, sim: { lat: 35.3, lon: 140.0, gs: 0, hdg: 0, trk: 0, alt: 5000 }, mode: "plane", range: 40, traffic: fd }).html;
check(ft.indexOf(">ANA850<") > 0 && ft.indexOf("FL030 RJFF-RJTT") > 0, "feed traffic label: callsign, FL, route");
check(ft.indexOf("#b77ee0") > 0 && ft.indexOf("bx-maptfc radio") > 0, "radio-only traffic in purple");
const fg = M.parseFeedGround({ type: "aircraft-update", aircraft: [
	{ callsign: "TTW217", lat: 35.55, lon: 139.76, heading: 330, groundspeed: 0, state: "Parked", inSim: true, onGround: true },
	{ callsign: "ANA850", lat: 35.3, lon: 139.9, heading: 340, groundspeed: 160, state: "Flight", inSim: true, onGround: false },
	{ callsign: "QREX4411", lat: 35.55, lon: 139.78, groundspeed: 12, state: "Player", inSim: true, onGround: true, isPlayer: true },
	{ callsign: "ANA22", lat: 35.54, lon: 139.79, heading: 160, groundspeed: 14, state: "Taxi", inSim: true, onGround: true },
	{ callsign: "JAL9", lat: 35.54, lon: 139.79, groundspeed: 0, state: "Parked", inSim: false, onGround: true },
] });
eq(fg.map((x) => x.cs + (x.parked ? "/P" : "")).join(","), "TTW217/P,ANA22", "ground feed (TAXI page): parked and taxiing in the sim, no flying, player or radio only");

// ---- TAXI page: airport from the sim module, clearance, route ----------------------------------
{
const X = load("src/ui/taxi.js");
eq(X.parseVia("Lima, Bravo"), ["L", "B"], "via: phonetic words");
eq(X.parseVia("M1, W, H, H1"), ["M1", "W", "H", "H1"], "via: letters and numbers");
eq(X.parseVia("Bravo 6 then Lima, hold short runway 16"), ["B6", "L"], "via: spoken number joined, hold short cut off");
eq(X.parseRunway("RWY 34R"), "34R", "runway: RWY 34R");
eq(X.parseRunway("Runway 3 4 Right"), "34R", "runway: spoken");
eq(X.parseRunway("runway 9"), "09", "runway: two digits");
eq(X.parseClearance("Austrian 7 Kilo Echo, taxi to holding point runway 29 via Lima, Bravo."), { rwy: "29", via: ["L", "B"], hp: "", hold: "", gate: "" }, "clearance in words");
eq(X.parseClearance("ANA 23, taxi to holding point runway 34R via Whiskey, Hotel, cross runway 34L, Romeo"), { rwy: "34R", via: ["W", "H"], hp: "", hold: "", gate: "" }, "clearance: stops at cross");
// BeyondATC's own wording (its log at RJTT, 01.12.2026)
eq(X.parseClearance("Qrex 4411, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D, cross runway 04."),
	{ rwy: "05", via: ["Q1", "T14", "B14", "R", "J", "E", "D"], hp: "D1", hold: "", gate: "" }, "clearance: named holding point");
eq(X.parseClearance("Qrex 4411, taxi via V, P9, L9, hold short of runway 34L."), { rwy: "", via: ["V", "P9", "L9"], hp: "", hold: "34L", gate: "" }, "clearance: hold short is the end, not the take-off runway");
eq(X.parseClearance("Air Peach 859, via L2 cross runway 34L, taxi to holding point D1, runway 05, via L2, A3, A, R, D."),
	{ rwy: "05", via: ["L2", "A3", "A", "R", "D"], hp: "D1", hold: "", gate: "" }, "clearance: cross first, then the taxi route");
eq(X.parseClearance("qrex four four one one, taxi to holding point delta one, runway zero five, via quebec one, tango one four."),
	{ rwy: "05", via: ["Q1", "T14"], hp: "D1", hold: "", gate: "" }, "clearance: spoken words");
eq(X.parseClearance("Himalaya 363, taxi to stand B2 via A5, B, A3, C, E."), { rwy: "", via: ["A5", "B", "A3", "C", "E"], hp: "", hold: "", gate: "B2" }, "clearance: arrival to a stand");
eq(X.parseRunway("D1"), "", "runway: D1 is a taxiway, not runway 01");
eq(X.rwyName(16, 1) + " " + X.rwyName(4, 0) + " " + X.rwyName(37, 0), "16L 04 N", "runway names");
const rawAp = JSON.parse(fs.readFileSync(path.join(root, "tools", "test-data", "airport-rjtt.json"), "utf8"));
const ap = X.buildAirport(rawAp);
eq(ap.orient, 5, "airport: BIAS_X / BIAS_Z reading found from the runway paths");
check(ap.runways.length === 3 && ap.holds.length > 20 && ap.chains.length < ap.edges.length / 2, "airport: runways, hold shorts, joined lines");
eq(X.findRunwayEnd(ap, "34R").rwy.id, "16L/34R", "runway end 34R");
const me = X.airportXY(ap, 35.5515, 139.7838);
const rt = X.taxiRoute(ap, me, ["M1", "W", "H", "H1", "G", "R", "A", "E1", "C1"], "34R");
check(rt && rt.ok && rt.rwy === "34R" && rt.missing.length === 0, "route to the hold short of 34R");
check(rt && rt.named.slice(0, 9).join(" ") === "M1 W H H1 G R A E1 C1", "route follows the taxiways of the clearance: " + (rt && rt.named.join(" ")));
const goal = rt && ap.nodes[rt.goal];
check(goal && (goal.type === 2 || goal.type === 4), "route ends at a hold short point");
const rt2 = X.taxiRoute(ap, me, ["QQ", "W"], "34R");
check(rt2 && rt2.ok && rt2.missing.join() === "QQ", "unknown taxiway: noted, route still found");
const pr = X.routeProgress(ap, rt, ap.nodes[rt.nodes[3]]);
check(pr && pr.off < 1 && pr.left < rt.len && pr.next && pr.next.name === "W", "progress: distance left and the next taxiway");
const tm = X.taxiMapHtml({ w: 900, h: 420, ap: ap, route: rt, prog: pr, me: { x: me.x, y: me.y, hdg: 150 },
	traffic: [{ x: me.x + 200, y: me.y, hdg: 90, cs: "ANA22" }, { x: me.x - 200, y: me.y, hdg: 0, cs: "TTW217", parked: true }], mode: "route", layers: {} });
check(tm.bg.indexOf("#4d5863") > 0 && tm.bg.indexOf("#e8c020") > 0 && tm.bg.indexOf("#49a8ff") > 0 && tm.fg.indexOf("#ff9a2e") > 0, "taxi map: taxiways, hold shorts, route (background), own aircraft");
check(tm.view && Math.abs(tm.view.mpp) > 0, "taxi map: tells the view it used");
{
	const v = { cx: 100, cy: 50, mpp: 2, rot: 0 }, pv = X.panView(v, 30, -10);
	check(pv.cx === 40 && pv.cy === 30, "drag the map: centre moves against the drag");
	const fr = X.taxiMapHtml({ w: 900, h: 420, ap: ap, route: rt, me: { x: me.x, y: me.y, hdg: 150 }, mode: "free", view: { cx: me.x + 300, cy: me.y, mpp: 1.5, rot: 0 }, layers: {} });
	check(Math.abs(fr.view.cx - me.x - 300) < 0.01 && fr.view.mpp === 1.5, "free view (moved by hand) stays where it was put");
}
// runway crossings: the route stops at the hold short point until ATC clears the crossing
eq(X.parseCrossings("taxi to holding point runway 34R via W, H, cross runway 34L, hold short runway 22"), ["34L"], "crossing cleared, hold short not");
eq(X.parseCrossings("Cross runways 16R and 22."), ["16R", "22"], "two crossings");
{
	const rc = X.taxiRoute(ap, me, ["L", "B"], "04");
	check(rc && rc.cross.length === 1 && rc.cross[0].name === "16R/34L", "route across 16R/34L: crossing found");
	const s1 = X.routeStop(rc, null, []);
	check(s1.cross && s1.idx === rc.cross[0].idx && s1.dist < rc.len, "not cleared: route stops at the crossing");
	const s2 = X.routeStop(rc, null, ["34L"]);
	check(!s2.cross && s2.idx === rc.nodes.length - 1, "cleared (34L): route goes on to the end");
	check(!X.routeStop(rc, null, ["16"]).cross && X.routeStop(rc, null, ["22"]).cross, "crossing cleared by number without side, not by another runway");
	const tmc = X.taxiMapHtml({ w: 900, h: 420, ap: ap, route: rc, me: me, stop: s1.idx, stopLabel: "HOLD SHORT 16R/34L", mode: "route", layers: {} });
	check(tmc.bg.indexOf(">HOLD SHORT 16R/34L<") > 0 && tmc.bg.indexOf("#2f5f92") > 0, "map: hold short label and the rest of the route dim");
}
check(ap.holds.some((i) => ap.nodes[i].type === 2), "hold shorts drawn (all types, also no-draw ones)");
// the real RJTT taxi network of the sim (cached by BeyondATC, tools/make-batc-airport.js) with
// clearances BeyondATC gave at these positions
if (HAVE_SIM_AP) {
	const sim = X.buildAirport(JSON.parse(fs.readFileSync(path.join(root, "tools", "test-data", "airport-rjtt-sim.json"), "utf8")));
	const run = (lat, lon, text, from) => { const c = X.parseClearance(text); return X.taxiRoute(sim, from || X.airportXY(sim, lat, lon), c.via, c.rwy, c); };
	const onWay = (r) => sim.adj[r.goal].map((ei) => sim.edges[ei].name).filter((n) => n)[0] || "";
	const r1 = run(35.5662, 139.7718, "Qrex 4411, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D, cross runway 04.");
	check(r1 && r1.kind === "rwy" && r1.rwy === "05" && onWay(r1) === "D1" && sim.holds.indexOf(r1.goal) >= 0, "sim RJTT: route ends at holding point D1 of runway 05 (was D4): " + (r1 && onWay(r1)));
	check(r1 && r1.named.join(" ").indexOf("Q1 T14 B14 R J E D D1") === 0 && r1.missing.length === 0, "sim RJTT: route follows Q1 T14 B14 R J E D: " + (r1 && r1.named.join(" ")));
	check(r1 && r1.cross.length === 1 && r1.cross[0].name === "22/04" && !X.routeStop(r1, null, X.parseCrossings("cross runway 04.")).cross, "sim RJTT: crossing of 04 found and cleared by the clearance");
	const r2 = run(35.5469, 139.7721, "Qrex 4411, taxi via V, P9, L9, hold short of runway 34L.");
	check(r2 && r2.kind === "hold" && r2.rwy === "16R/34L" && onWay(r2) === "L9" && r2.len < 1000, "sim RJTT: hold short of 34L at the end of L9: " + (r2 && onWay(r2) + " " + Math.round(r2.len) + " m"));
	const r3 = r2 && run(0, 0, "Qrex 4411, via L2 cross runway 34L, taxi to holding point D1, runway 05, via L2, A3, A, R, D.", sim.nodes[r2.goal]);
	check(r3 && onWay(r3) === "D1" && r3.named.join(" ").indexOf("L2 A3 A R D D1") >= 0 && r3.cross.length === 1 && r3.cross[0].name === "16R/34L",
		"sim RJTT: from the L9 hold across 34L on L2 to D1: " + (r3 && r3.named.join(" ")));
	const gate = sim.nodes.findIndex((n) => n.park && n.label === "365");
	const r4 = run(35.5469, 139.7721, "ANA 22, taxi to stand 365 via V.");
	check(gate >= 0 && r4 && r4.kind === "gate" && r4.goal === gate, "sim RJTT: arrival route ends at stand 365");
}
check(tm.tf.indexOf(">ANA22<") > 0 && tm.tf.indexOf("#4f7fa8") > 0 && tm.fg.indexOf("ANA22") < 0, "taxi map: traffic with callsign, parked ones shown");
check((tm.bg + tm.tf + tm.fg).indexOf("NaN") < 0 && !/stroke|transform/.test(tm.bg + tm.tf + tm.fg), "taxi map: no NaN, no strokes, no SVG transforms");
const tp = X.taxiMapHtml({ w: 900, h: 420, ap: ap, route: rt, me: { x: me.x, y: me.y, hdg: 150 }, mode: "plane", range: 600, trackUp: true, layers: {} });
const tp2 = X.taxiMapHtml({ w: 900, h: 420, ap: ap, route: rt, me: { x: me.x + 5, y: me.y + 5, hdg: 152 }, mode: "plane", range: 600, trackUp: true, layers: {} });
check(tp.bg === tp2.bg, "taxi map: background not redrawn for small moves");
// airport module over the CommBus: the app asks, the module answers each question with one message
{
	const js = JSON.stringify(rawAp), SIZE = 30000, n = Math.ceil(js.length / SIZE);
	const link = new X.AirportLink();
	const handlers = {}, calls = [];
	// a fake module that answers like module 1.3.0
	const fakeModule = (name, data) => {
		calls.push(name + ":" + data);
		if (name === "BATCtoEFB_GetAirport" && data.replace("!", "") === "RJTT") handlers.BATCtoEFB_Airport("RJTT|0|" + n + "|");
		if (name === "BATCtoEFB_GetAirport" && data === "XXXX") handlers.BATCtoEFB_Airport("XXXX|0|0|{\"icao\":\"XXXX\",\"error\":\"airport not found in the sim\"}");
		const m = /^RJTT\|(\d+)$/.exec(data);
		if (name === "BATCtoEFB_GetPart" && m) handlers.BATCtoEFB_Airport("RJTT|" + m[1] + "|" + n + "|" + js.slice((m[1] - 1) * SIZE, m[1] * SIZE));
	};
	link.listener = { on: (nm, cb) => { handlers[nm] = cb; }, callWasm: fakeModule };
	link.listener.on("BATCtoEFB_Airport", (t) => link.onPart(String(t)));
	let got = null, got2 = null;
	link.get("rjtt", (err, a) => { got = err || a.icao + " " + a.edges.length; });
	eq(got, "RJTT " + ap.edges.length, "airport fetched from the module in " + n + " parts");
	eq(calls[0], "BATCtoEFB_GetAirport:RJTT", "module asked for the airport");
	eq(calls.length, 1 + n, "one question per part, nothing else (" + calls.length + " calls)");
	check(calls.slice(1).every((c, i) => c === "BATCtoEFB_GetPart:RJTT|" + (i + 1)), "parts asked for one after the other");
	check(Object.keys(link.jobs).length === 0, "nothing left over after the airport is complete");
	calls.length = 0;
	link.get("RJTT", () => {}, true);
	eq(calls[0], "BATCtoEFB_GetAirport:RJTT!", "RELOAD asks the module to read the airport again");
	let err = null;
	link.get("XXXX", (e) => { err = e; });
	eq(err, "airport not found in the sim", "module error passed on");
	// a module that does not answer: the second get() does not ask again, both get the timeout
	const silent = new X.AirportLink();
	const scalls = [];
	silent.listener = { on() {}, callWasm: (nm, d) => scalls.push(nm + ":" + d) };
	let late = null, late2 = null;
	silent.get("EDDM", (e) => { late = e; });
	silent.get("EDDM", (e) => { late2 = e; });
	eq(scalls.length, 1, "asked once while the answer is pending");
	silent.jobs.EDDM.at = Date.now() - 9000;
	silent.timeouts(8000);
	check(/does not answer/.test(late) && late2 === late, "no module: a clear message after the timeout, for every caller");
	check(Object.keys(silent.jobs).length === 0, "timed out request forgotten");
	// messages nobody asked for, and nonsense, are ignored
	link.onPart("ZZZZ|1|1|{}");
	link.onPart("garbage");
	link.onPart("RJTT|1|99999|x");
	check(Object.keys(link.jobs).length === 0, "unasked and bad messages ignored");
	// the older module (1.1.0) sent all pieces by itself: still put together
	const old = new X.AirportLink();
	old.listener = { on() {}, callWasm() {} };
	old.get("RJTT", (e, a) => { got2 = e || a.icao + " " + a.edges.length; });
	const n8 = Math.ceil(js.length / 8000);
	for (let i = n8; i >= 1; i--) old.onPart("RJTT|" + i + "|" + n8 + "|" + js.slice((i - 1) * 8000, i * 8000));
	eq(got2, "RJTT " + ap.edges.length, "pieces sent unasked (module 1.1.0) are put together too");
}
// the TAXI page of the window
{
	const fakeLink = { module: "1.1.0", ping() {}, timeouts() {}, get(icao, done) { done(icao === "RJTT" ? null : "airport not found in the sim", icao === "RJTT" ? ap : null); } };
	const tu = new W.BatcUi(el(), { efb: true, airportLink: fakeLink, visible: true });
	tu.progress = { from: "RJTT", to: "RJCC" };
	tu.sim = { lat: 35.5515, lon: 139.7838, gs: 14, hdg: 150, trk: 150 };
	tu.infoBoxes = [{ title: "TAXI TO RUNWAY", lines: ["34R"] }, { title: "TAXI VIA", lines: ["M1, W, H, H1, G, R, A, E1, C1"] }];
	tu.page = "taxi";
	tu.pollTaxi();
	check(tu.taxi.ap === ap && tu.taxi.route && tu.taxi.route.ok, "TAXI page: airport of the flight loaded, route worked out");
	const ti = tu.taxiInfoHtml(), tc = tu.taxiCtlHtml(), tb = tu.taxiBoxHtml();
	check(ti.indexOf("RWY 34R") > 0 && ti.indexOf("bx-txvia now") > 0 && ti.indexOf("TO HOLD") > 0, "TAXI page: runway, via with the current taxiway, distance");
	check(tc.indexOf("RJTT") >= 0 && tc.indexOf('data-x="taxiGates"') > 0, "TAXI page: airport from the sim, SHOW switches");
	check(tb.bg.length > 1000 && tb.ovl.indexOf("worked out by the app") > 0 && tb.fg.length < 2000, "TAXI page: map with background and route");
	check(!/[^\x0a\x20-\x7e]/.test(ti + tc + tb.tf + tb.fg + tb.ovl + tu.taxiClrHtml()), "TAXI page ASCII");
	check(tu.headHtml().indexOf('data-x="taxi"') > 0, "TAXI page button");
	tu.sim = { lat: 48.11, lon: 16.57, gs: 0, hdg: 0, trk: 0 };
	tu.pollTaxi();
	check(!tu.taxi.ap && /not at RJTT/.test(tu.taxiStatus()), "TAXI page: away from the airports of the flight");
	tu.infoBoxes = [];
	tu.log = [{ kind: "atc", text: "All Nippon 23, taxi to holding point runway 34R via Whiskey, Hotel.", at: Date.now() }];
	const c2 = tu.taxiClearance();
	check(c2 && c2.rwy === "34R" && c2.via.join() === "W,H", "clearance from the ATC log when the boxes are missing");
	// crossing: stop at the hold short point, go on after "cross runway"
	tu.sim = { lat: 35.5515, lon: 139.7838, gs: 10, hdg: 150, trk: 150 };
	tu.infoBoxes = [{ title: "TAXI TO RUNWAY", lines: ["04"] }, { title: "TAXI VIA", lines: ["L, B"] }];
	tu.log = [];
	tu.pollTaxi();
	check(tu.taxi.stop && tu.taxi.stop.cross && tu.taxi.stop.cross.name === "16R/34L", "TAXI page: route stops before runway 16R/34L");
	check(tu.taxiInfoHtml().indexOf("HOLD SHORT 16R/34L") > 0 || tu.taxiInfoHtml().indexOf("onto") > 0, "TAXI page: NEXT shows the turn or the hold short line");
	tu.log = [{ kind: "atc", text: "All Nippon 23, cross runway 34L.", at: Date.now() }];
	tu.pollTaxi();
	check(tu.taxi.stop && !tu.taxi.stop.cross, "TAXI page: after 'cross runway 34L' the route goes on");
	// BeyondATC's "Cross Runway" box clears it too
	tu.log = [];
	tu.infoBoxes = [{ title: "Taxi to Runway", lines: ["04"] }, { title: "Taxi Via", lines: ["L, B"] }, { title: "Cross Runway", lines: ["34L"] }];
	tu.pollTaxi();
	check(tu.taxi.stop && !tu.taxi.stop.cross, "TAXI page: 'Cross Runway' box clears the crossing");
	// hold short as the end of the clearance: shown as such, not as the take-off runway
	tu.infoBoxes = [];
	tu.log = [{ kind: "atc", text: "Qrex 4411, taxi via L, B, hold short of runway 34L.", at: Date.now() }];
	tu.pollTaxi();
	const hc = tu.taxi.clr, hi = tu.taxiInfoHtml();
	check(hc && hc.hold === "34L" && !hc.rwy && hi.indexOf("HOLD SHORT") > 0 && hi.indexOf("RWY 34L") > 0, "TAXI page: hold short clearance shown as HOLD SHORT RWY 34L");
	check(tu.taxi.route && tu.taxi.route.kind === "hold" && tu.taxiBoxHtml().bg.indexOf(">HOLD SHORT 16R/34L<") > 0, "TAXI page: route ends at the hold short line with its label");
	tu.log = [{ kind: "atc", text: "Qrex 4411, taxi to holding point D1, runway 05, via Q1, T14.", at: Date.now() }];
	check(tu.taxiClearance().hp === "D1" && tu.taxiClearance().rwy === "05", "TAXI page: named holding point from the log");
	tu.infoBoxes = [{ title: "Taxi to Runway", lines: ["34R"] }];
	check(tu.taxiClearance().hp === "", "TAXI page: holding point of another runway than the box is not used");
	tu.taxiMode = "free";
	tu.taxiView = { cx: 0, cy: 0, mpp: 2, rot: 0 };
	tu.action("taxi-zoom", "1");
	check(tu.taxiView.mpp > 3 && tu.taxiMode === "free", "zoom in the free view");
	tu.action("taxi-mode", "plane");
	check(tu.taxiView === null && tu.taxiMode === "plane", "PLANE follows the aircraft again");
}

}

// ---- Little to draw per second (the sim, VR above all, pays for every big new shape) -------------
if (HAVE_SIM_AP) {
	const X = load("src/ui/taxi.js");
	const simAp = X.buildAirport(JSON.parse(fs.readFileSync(path.join(root, "tools", "test-data", "airport-rjtt-sim.json"), "utf8")));
	const c = X.parseClearance("Qrex 4411, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D.");
	const r = X.taxiRoute(simAp, X.airportXY(simAp, 35.5662, 139.7718), c.via, c.rwy, c);
	const at = (i, dx) => { const n = simAp.nodes[r.nodes[i]]; return { x: n.x + (dx || 0), y: n.y, hdg: 40 }; };
	const tfc = simAp.nodes.filter((n) => n.park).slice(0, 80).map((n, i) => ({ x: n.x, y: n.y, hdg: i * 7, cs: "ANA" + i, parked: i % 3 > 0 }));
	["route", "all", "plane"].forEach((mode) => {
		const o = (me) => X.taxiMapHtml({ w: 1235, h: 470, ap: simAp, route: r, prog: X.routeProgress(simAp, r, me), me: me, traffic: tfc, mode: mode, range: 600, stop: -1, layers: {} });
		const a = o(at(4)), b = o(at(4, 12)), far = o(at(5));
		// (PLANE draws again after 0.3 x range, see below; ROUTE and ALL never)
		check(a.bg === b.bg && (mode === "plane" || a.bg === far.bg), "taxi " + mode + ": the airport is not drawn again while the aircraft taxies");
		check(a.tf === b.tf, "taxi " + mode + ": traffic is not drawn again when it did not move");
		check(a.fg !== b.fg && b.fg.length < 1500, "taxi " + mode + ": only the small aircraft layer changes (" + b.fg.length + " characters)");
		check(a.bg.length < 60000, "taxi " + mode + ": Haneda background small enough: " + Math.round(a.bg.length / 1024) + " KB");
		check(!/NaN|stroke|transform|<circle|<polygon/.test(a.bg + a.tf + a.fg), "taxi " + mode + ": plain filled paths only");
	});
	// PLANE: a new picture only after a good way (0.3 x range), not at every step
	let rebuilt = 0, last = "";
	for (let m = 0; m <= 600; m += 7) {
		const me = { x: m, y: 0, hdg: 90 };
		const o = X.taxiMapHtml({ w: 1235, h: 470, ap: simAp, route: null, me: me, mode: "plane", range: 600, layers: {} });
		if (o.bg !== last) { rebuilt++; last = o.bg; }
	}
	check(rebuilt >= 2 && rebuilt <= 5, "taxi plane: 600 m of taxiing draw the airport " + rebuilt + " times (not every second)");
	// lines: one shape per line, in whole pixels, always wound the same way
	const D = load("src/ui/draw.js");
	const rb = D.ribbon([{ x: 0, y: 0 }, { x: 50, y: 0 }, { x: 50, y: 40 }], 4);
	check(rb.split("M").length === 2 && rb.split("L").length === 6 && !/\./.test(rb), "a line with a bend is one shape of six corners: " + rb);
	check(D.ribbon([{ x: 0, y: 0 }, { x: 60, y: 0 }, { x: 0, y: 1 }], 4).split("M").length === 3, "a line that turns back is cut in two (no spike)");
	eq(D.simplify([{ x: 0, y: 0 }, { x: 1, y: 0 }, { x: 20, y: 0.2 }, { x: 40, y: 0 }, { x: 40, y: 30 }], 2, 0.7).length, 3, "points on a straight line are dropped");
	const ring = D.ringPath({ x: 100.4, y: 50.6 }, 174.7, 1.4);
	const nums = ring.match(/-?\d+/g).map(Number);
	check(nums[1] === 51 && nums[2] === nums[3] && nums[7] - nums[0] === 2 * nums[2], "ring: the half circles meet (end points and radius fit): " + ring.slice(0, 60));
	// MAP
	const G = load("src/ui/geo.js"), M = load("src/ui/map.js");
	const plan = G.parseOfp(JSON.parse(fs.readFileSync(path.join(root, "tools", "preview", "fake-ofp.json"), "utf8")));
	const trail = Array.from({ length: 150 }, (_, i) => ({ lat: 48.11 + i * 0.0015, lon: 16.57 - i * 0.006 }));
	const traffic = Array.from({ length: 60 }, (_, i) => ({ id: i, lat: 48.33 + Math.sin(i) * 0.5, lon: 15.7 + Math.cos(i * 1.7) * 0.8, altFt: 20000 + i * 300, hdg: i * 13, cs: "DLH" + i, from: "EDDF", to: "LOWW", radio: i % 5 === 0 }));
	[false, true].forEach((trackUp) => {
		const o = (lon) => M.mapHtml({ w: 1235, h: 470, ofp: plan, sim: { lat: 48.33, lon: lon, gs: 420, alt: 34000, hdg: 275, trk: 272 }, mode: "plane", range: 40, trackUp: trackUp,
			places: true, planBase: 36000, traffic: traffic, trail: trail });
		const a = o(15.7), b = o(15.697), name = "map " + (trackUp ? "track up" : "north up");
		check(a.bg === b.bg && a.tr === b.tr, name + ": land, route and flown track are not drawn again every second");
		check(a.fg !== b.fg && b.fg.length < 2500, name + ": only the small aircraft layer changes (" + b.fg.length + " characters)");
		check(a.bg.length + a.tr.length + a.tf.length + a.fg.length < 40000, name + ": whole picture " + Math.round((a.bg.length + a.tr.length + a.tf.length + a.fg.length) / 1024) + " KB (was about 130 KB a second)");
		check(a.bg.indexOf("#1e242b") > 0 && a.bg.indexOf("#3e4752") > 0, name + ": land and borders drawn");
		check(!/NaN|stroke|transform|<polygon/.test(a.bg + a.tr + a.tf + a.fg), name + ": plain filled shapes only");
	});
	// far out: land is cut to the picture (a continent costs only its coast on screen)
	const wide = M.mapHtml({ w: 1235, h: 470, ofp: plan, sim: { lat: 48.33, lon: 15.7, gs: 420, alt: 34000, hdg: 275, trk: 272 }, mode: "plane", range: 640, places: true });
	check(wide.bg.length < 90000 && wide.bg.indexOf(">GERMANY<") > 0, "map at 640 nm: " + Math.round(wide.bg.length / 1024) + " KB");
	const coords = (wide.bg.match(/-?\d+(?:\.\d+)?,-?\d+(?:\.\d+)?/g) || []).map((p) => p.split(",").map(Number));
	check(coords.length > 100 && coords.every((p) => p[0] >= -60 && p[0] <= 1235 + 60 && p[1] >= -60 && p[1] <= 470 + 60), "map: no shape reaches far outside the picture");
	// the whole route: the view does not move with the aircraft
	const ro = (lat) => M.mapHtml({ w: 1235, h: 470, ofp: plan, sim: { lat: lat, lon: 14.0, gs: 420, alt: 34000, hdg: 275, trk: 272 }, mode: "route", range: 40 });
	check(ro(48.26).bg === ro(48.262).bg, "map route view: stays put while the aircraft moves");
}

// ---- Findings of the code review (1.3.0): each one fixed and pinned down here -------------------------
if (HAVE_SIM_AP) {
	const X = load("src/ui/taxi.js"), G = load("src/ui/geo.js");
	const raw = JSON.parse(fs.readFileSync(path.join(root, "tools", "test-data", "airport-rjtt-sim.json"), "utf8"));
	const js = JSON.stringify(raw), SIZE = 30000, n = Math.ceil(js.length / SIZE);
	// two views of the tablet on one module: every answer is broadcast to both. The questions
	// must not multiply (they doubled with every piece before).
	{
		const views = [new X.AirportLink(), new X.AirportLink()];
		let sent = 0;
		const queue = [];
		const fakeModule = (name, data) => {
			if (name === "BATCtoEFB_GetAirport") queue.push("RJTT|0|" + n + "|");
			const m = /^RJTT\|(\d+)$/.exec(data);
			if (name === "BATCtoEFB_GetPart" && m) queue.push("RJTT|" + m[1] + "|" + n + "|" + js.slice((m[1] - 1) * SIZE, m[1] * SIZE));
		};
		const done = [];
		views.forEach((v, i) => {
			v.listener = { on() {}, callWasm: fakeModule };
			v.get("RJTT", (e, a) => { done[i] = e || a.icao; });
		});
		while (queue.length && sent < 5000) { const msg = queue.shift(); sent++; views.forEach((v) => v.onPart(msg)); }
		eq(done, ["RJTT", "RJTT"], "two views: both get the airport");
		check(sent <= 2 * (n + 1), "two views: " + sent + " messages for " + n + " parts (no doubling)");
		// several headers at once (answers that waited during a pause): still one fetch
		const one = new X.AirportLink();
		const asked = [];
		one.listener = { on() {}, callWasm: (nm, d) => asked.push(nm + ":" + d) };
		one.get("RJTT", () => {});
		for (let i = 0; i < 5; i++) one.onPart("RJTT|0|" + n + "|");
		eq(asked.filter((c) => /GetPart/.test(c)).length, 1, "five headers at once start one fetch");
		one.onPart("RJTT|3|" + n + "|x");
		one.onPart("RJTT|1|" + n + "|" + js.slice(0, SIZE));
		one.onPart("RJTT|1|" + n + "|" + js.slice(0, SIZE));
		eq(asked.filter((c) => /GetPart/.test(c)).join(), "BATCtoEFB_GetPart:RJTT|1,BATCtoEFB_GetPart:RJTT|2", "a piece out of turn or twice asks for nothing");
		// the module holds another airport by now: asked once more, not given up
		const re = new X.AirportLink();
		const reAsked = [];
		let reErr = null;
		re.listener = { on() {}, callWasm: (nm, d) => reAsked.push(nm + ":" + d) };
		re.get("RJTT", (e) => { reErr = e; });
		re.onPart("RJTT|0|0|{\"icao\":\"RJTT\",\"error\":\"airport not in memory, ask again\"}");
		check(reErr === null && reAsked.filter((c) => /GetAirport/.test(c)).length === 2, "'not in memory': the airport is asked for again");
		re.onPart("RJTT|0|0|{\"icao\":\"RJTT\",\"error\":\"airport not in memory, ask again\"}");
		re.onPart("RJTT|0|0|{\"icao\":\"RJTT\",\"error\":\"airport not in memory, ask again\"}");
		check(/not in memory/.test(reErr) && reAsked.filter((c) => /GetAirport/.test(c)).length === 3, "... but not for ever");
		// an answer nobody waits for (it waited while the sim was paused) is noted
		re.onPart("EDDM|0|4|");
		check(re.heard.EDDM > 0, "late answer noted, so the page asks again at once");
	}
	// parser edge cases
	eq(X.parseClearance("Qrex 1, cross runway 34L at L2 then taxi via A to holding point A1 runway 34R."), { rwy: "34R", via: ["A"], hp: "A1", hold: "", gate: "" }, "clearance: a second runway after 'cross runway' is seen");
	eq(X.parseClearance("Qrex 1, vacate runway 34L, taxi to stand B2 via A5, B."), { rwy: "", via: ["A5", "B"], hp: "", hold: "", gate: "B2" }, "clearance: the runway we vacate is no target");
	eq(X.parseVia("A5, B to stand 12"), ["A5", "B"], "via: ends at 'to stand'");
	eq(X.parseVia("A5, B, give way to the A320 from the right"), ["A5", "B"], "via: ends at 'give way'");
	eq(X.parseVia("A, B, cross 04"), ["A", "B"], "via: ends at 'cross'");
	eq(X.parseVia("B, 12, C"), ["B", "12", "C"], "via: a number after a comma is a name of its own");
	eq(X.parseVia("Bravo 6, tango one four"), ["B6", "T14"], "via: spoken numbers still join their letter");
	// longitudes across 180 degrees
	const pac = [{ lat: 35, lon: 170 }, { lat: 37, lon: 178 }, { lat: 39, lon: -174 }, { lat: 40, lon: -165 }];
	const pp = G.routeProgress(pac, 38, -178);
	check(pp.leg === 1 && pp.next === 2 && pp.off < 30, "route across 180 degrees: on the second leg (off " + Math.round(pp.off) + " nm)");
	// a round trip: at the departure the first leg is the active one
	const round = [{ lat: 48, lon: 16 }, { lat: 48.5, lon: 15 }, { lat: 48, lon: 14 }, { lat: 48, lon: 16 }];
	eq(G.routeProgress(round, 48, 16).leg, 0, "round trip: at the departure the first leg is active");

	// the TAXI page
	const simAp = X.buildAirport(raw);
	const fakeLink = { module: "1.3.0", heard: {}, ping() {}, timeouts() {}, get(icao, done) { done(icao === "RJTT" ? null : "airport not found in the sim", icao === "RJTT" ? simAp : null); } };
	const tu = new W.BatcUi(el(), { efb: true, airportLink: fakeLink, visible: true });
	tu.progress = { from: "RJTT", to: "RJCC" };
	tu.page = "taxi";
	const CLR = "Qrex 4411, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D.";
	const atc = (text) => ({ kind: "atc", text: text, at: 1000 });      // all at the same time, like the history after a reconnect
	// crossings: only what was said AFTER the clearance counts, by its place in the log
	tu.log = [atc("Qrex 4411, taxi to holding point D1, runway 05, via Q1, cross runway 04."), atc(CLR)];
	eq(tu.taxiClearance().cross, [], "an older clearance's 'cross runway' does not clear the crossing of the new one");
	tu.log.push(atc("Qrex 4411, cross runway 04, continue taxi."));
	const c1 = tu.taxiClearance();
	check(c1.cross.join() === "04" && c1.hp === "D1" && c1.via.length === 7, "'cross runway 04, continue taxi' clears the crossing and is not taken for the clearance");
	// after the take-off / landing clearance the old taxi clearance is over
	tu.log.push(atc("Qrex 4411, runway 05, cleared for take-off."));
	eq(tu.taxiClearance(), null, "after 'cleared for take-off' the taxi clearance is over");
	tu.log.push(atc("Qrex 4411, cleared to land runway 16L."));
	tu.log.push(atc("Qrex 4411, taxi to stand 365 via V."));
	eq(tu.taxiClearance().gate, "365", "the taxi-in clearance after landing is the new one");
	// off the route: the new route goes on from the taxiway we are on, not back to the first one
	tu.log = [atc(CLR)];
	const c = X.parseClearance(CLR);
	const full = X.taxiRoute(simAp, X.airportXY(simAp, 35.5662, 139.7718), c.via, c.rwy, c);
	const ll = (p) => ({ lat: simAp.lat + p.y / 110540, lon: simAp.lon + p.x / (110540 * Math.cos(simAp.lat * Math.PI / 180)) });
	const sim = (p) => Object.assign({ gs: 12, hdg: 100, trk: 100 }, ll(p));
	tu.sim = { lat: 35.5662, lon: 139.7718, gs: 0, hdg: 0, trk: 0 };
	tu.pollTaxi();
	check(tu.taxi.route && tu.taxi.route.named.join(" ").indexOf("Q1 T14 B14 R J E D D1") === 0, "TAXI page: route from the stand");
	// taxi along it up to E ...
	const iE = full.edges.findIndex((ei) => simAp.edges[ei].name === "E");
	[2, Math.floor(iE / 2), iE + 3, iE + 30].forEach((i) => { tu.sim = sim(simAp.nodes[full.nodes[i]]); tu.pollTaxi(); });
	eq(tu.taxi.viaAt, c.via.indexOf("E"), "TAXI page: knows it has got as far as E");
	// ... then leave it by 90 m, 2 km before the end
	const onE = simAp.nodes[full.nodes[iE + 30]], nxt = simAp.nodes[full.nodes[iE + 31]];
	const ux = nxt.x - onE.x, uy = nxt.y - onE.y, ul = Math.sqrt(ux * ux + uy * uy) || 1;
	tu.sim = sim({ x: onE.x - uy / ul * 90, y: onE.y + ux / ul * 90 });
	tu.taxi.routedAt = 0;
	const idBefore = tu.taxi.route.id;
	tu.pollTaxi();
	const left = full.len - full.cum[iE + 30];
	check(tu.taxi.route.id !== idBefore && tu.taxi.route.len < left + 800 && tu.taxi.route.named.indexOf("Q1") < 0,
		"TAXI page: off the route on E -> on from here (" + Math.round(tu.taxi.route.len) + " m, " + tu.taxi.route.named.join(" ") + "), not back via Q1");
	// standing there: no new route every 5 seconds
	const idOff = tu.taxi.route.id;
	tu.taxi.routedAt = 0;
	tu.pollTaxi();
	eq(tu.taxi.route.id, idOff, "TAXI page: same place, same clearance -> the route is not worked out again");
	// the end of the clearance is not in the scenery: said so
	tu.log = [atc("Qrex 4411, taxi to stand Z99 via V, P9.")];
	tu.sim = { lat: 35.5469, lon: 139.7721, gs: 0, hdg: 0, trk: 0 };
	tu.pollTaxi();
	check(tu.taxi.route && !tu.taxi.route.kind && /stand Z99\) is not in the sim scenery/.test(tu.taxiCtlHtml()), "TAXI page: unknown stand -> the page says the end is not in the scenery");
	// a drag that never gets its mouseup ends when the app is closed
	tu.taxiDrag = true;
	tu.show(false);
	eq(tu.taxiDrag, false, "closing the app ends a map drag (the map would stop updating)");
	// which airport: the nearest one, and the next only when we are not at the first
	const far = { icao: "RJAA", lat: simAp.lat + 0.5, lon: simAp.lon + 0.5, nodes: [], edges: [], adj: [], runways: [], holds: [], chains: [], names: {} };
	const asked = [];
	const twoLink = { module: "1.3.0", heard: {}, ping() {}, timeouts() {}, get(icao, done) { asked.push(icao); done(null, icao === "RJTT" ? simAp : far); } };
	const t2 = new W.BatcUi(el(), { efb: true, airportLink: twoLink, visible: true });
	t2.progress = { from: "RJTT", to: "RJAA" };
	t2.page = "taxi";
	t2.sim = { lat: 35.5469, lon: 139.7721, gs: 0, hdg: 0, trk: 0 };
	t2.pollTaxi();
	check(asked.join() === "RJTT" && t2.taxi.ap === simAp, "at the departure airport the destination is not loaded");
	t2.sim = { lat: simAp.lat + 0.5, lon: simAp.lon + 0.5, gs: 0, hdg: 0, trk: 0 };
	t2.pollTaxi();
	check(asked.join() === "RJTT,RJAA" && t2.taxi.ap === far, "away from it the destination is loaded and shown");
}

// ---- Nothing far outside the picture (crash to desktop reported while moving and zooming the taxi map) ----
if (HAVE_SIM_AP) {
	const X = load("src/ui/taxi.js"), M = load("src/ui/map.js"), G = load("src/ui/geo.js"), D = load("src/ui/draw.js");
	// all coordinates of all shapes (the d="..." of the paths)
	const coords = (html) => {
		const out = [];
		(html.match(/ d="[^"]*"/g) || []).forEach((d) => {
			// arcs: "A rx,ry rot large sweep x,y" - only the end point is a place
			d = d.replace(/A[\d.]+,[\d.]+ \d+ \d+ \d+ /g, "L");
			const n = d.match(/-?\d+(?:\.\d+)?/g) || [];
			for (let i = 0; i + 1 < n.length; i += 2) out.push([+n[i], +n[i + 1]]);
		});
		return out;
	};
	const W0 = 1235, H0 = 470, LIM = 300;
	const worst = (html) => coords(html).reduce((m, p) => Math.max(m, -p[0], p[0] - W0, -p[1], p[1] - H0), 0);
	// clipping helpers
	const box = D.clipBox(100, 100, 10);
	eq(D.clipSeg({ x: -1000, y: 50 }, { x: 1000, y: 50 }, box).slice(0, 2).map((p) => Math.round(p.x)), [-10, 110], "a long line is cut at the frame");
	eq(D.clipSeg({ x: -1000, y: -1000 }, { x: -900, y: 5000 }, box), null, "a line outside the frame is left out");
	eq(D.clipLine([{ x: 50, y: 50 }, { x: 5000, y: 50 }, { x: 5000, y: 60 }, { x: 50, y: 60 }], box).length, 2, "a line that leaves and comes back is two pieces");
	check(D.bar({ x: -50000, y: 50 }, { x: 50000, y: 50 }, 4, false, box).match(/-?\d+/g).every((v) => Math.abs(+v) <= 120), "a bar is cut to the frame");
	// TAXI: every zoom step from the farthest to the closest, dragged far in every direction, north up and turned
	const simAp = X.buildAirport(JSON.parse(fs.readFileSync(path.join(root, "tools", "test-data", "airport-rjtt-sim.json"), "utf8")));
	const c = X.parseClearance("Qrex 4411, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D.");
	const r = X.taxiRoute(simAp, X.airportXY(simAp, 35.5662, 139.7718), c.via, c.rwy, c);
	const me = simAp.nodes[r.nodes[20]];
	const pr = X.routeProgress(simAp, r, me);
	const tfc = simAp.nodes.filter((n) => n.park).slice(0, 60).map((n, i) => ({ x: n.x, y: n.y, hdg: i * 9, cs: "T" + i, parked: i % 2 > 0 }));
	let maxOut = 0, views = 0, where = "";
	for (let mpp = 25; mpp >= 0.15; mpp /= 1.6) {
		[[0, 0], [3000, 0], [-3000, 0], [0, 4000], [0, -4000], [12000, 9000], [-40000, 25000]].forEach((off) => {
			[0, 37, 160].forEach((rot) => {
				const o = X.taxiMapHtml({ w: W0, h: H0, ap: simAp, route: r, prog: pr, me: { x: me.x, y: me.y, hdg: 70 }, traffic: tfc,
					mode: "free", view: { cx: me.x + off[0], cy: me.y + off[1], mpp: mpp, rot: rot }, stop: 10, stopLabel: "HOLD SHORT 22/04", layers: {} });
				const wv = worst(o.bg + o.tf + o.fg);
				views++;
				if (wv > maxOut) { maxOut = wv; where = "mpp " + mpp.toFixed(2) + " offset " + off + " rot " + rot; }
			});
		});
	}
	check(maxOut <= LIM, "taxi map, " + views + " views (all zoom steps, dragged far, turned): nothing more than " + LIM + " px outside the picture (worst " + Math.round(maxOut) + " px " + where + ")");
	// MAP: closest zoom on a long route, track up, the whole route, a long flown track
	const plan = G.parseOfp(JSON.parse(fs.readFileSync(path.join(root, "tools", "preview", "fake-ofp.json"), "utf8")));
	const trail = Array.from({ length: 300 }, (_, i) => ({ lat: 48.11 + i * 0.001, lon: 16.57 - i * 0.012 }));
	let mapOut = 0, mapWhere = "";
	[5, 10, 20, 40, 80, 160, 320, 640].forEach((range) => {
		[["plane", false], ["plane", true], ["route", false]].forEach((m) => {
			[[48.33, 15.7], [48.12, 16.55], [47.0, 9.0]].forEach((pos) => {
				const o = M.mapHtml({ w: W0, h: H0, ofp: plan, sim: { lat: pos[0], lon: pos[1], gs: 420, alt: 34000, hdg: 275, trk: 272 }, mode: m[0], range: range,
					trackUp: m[1], places: true, planBase: 36000, trail: trail,
					traffic: [{ id: 1, lat: pos[0] + 0.2, lon: pos[1], altFt: 30000, hdg: 90, cs: "DLH1" }] });
				const wv = worst(o.bg + o.tr + o.tf + o.fg);
				if (wv > mapOut) { mapOut = wv; mapWhere = range + " nm " + m.join(" ") + " at " + pos; }
			});
		});
	});
	check(mapOut <= LIM, "moving map, all ranges, north and track up, whole route: nothing more than " + LIM + " px outside the picture (worst " + Math.round(mapOut) + " px " + mapWhere + ")");
}

// ---- The EFB app without MAP / TAXI, the MAP / TAXI page of BATCtoEFB Link, the device page ----------
{
	// the EFB app loads only the core and the QR page: no map code at all
	const E = load("src/ui/Batc.js");
	const eu = new E.BatcUi(el(), { visible: true });
	eq(eu.pages(), ["atc", "freq", "setup"], "EFB app: ATC, FREQ, SETUP only");
	check(typeof eu.mapBoxHtml === "undefined" && typeof eu.pollTaxi === "undefined" && !eu.feed && !eu.apLink, "EFB app: no MAP / TAXI code, no traffic feed, no airport link");
	check(eu.setupHtml().indexOf("SimBrief") < 0, "EFB app: no SimBrief field");
	const efbBundle = require("esbuild").buildSync({ entryPoints: [path.join(root, "src/ui/Batc.js")], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
	check(efbBundle.length < 150000 && efbBundle.indexOf("basemap") < 0 && efbBundle.indexOf("taxiMapHtml") < 0, "EFB app bundle: " + Math.round(efbBundle.length / 1024) + " KB, without the map data");
	// the QR page: there only while BATCtoEFB Link answers
	const L = load("src/ui/page-link.js");
	const answers = {};
	global.XMLHttpRequest = function () {
		const x = this;
		x.open = (m, u) => { x.url = u; };
		x.send = () => {
			const a = answers[x.url.replace(/^http:\/\/127\.0\.0\.1:41720/, "")];
			x.readyState = 4;
			x.status = a ? 200 : 0;
			x.responseText = a ? JSON.stringify(a) : "";
			if (a) x.onreadystatechange(); else x.onerror();
		};
		x.abort = () => {};
	};
	const realSetTimeout = global.setTimeout;
	global.setTimeout = () => 0;
	try {
		const lu = new L.BatcUi(el(), { visible: true });
		lu.linkTick();
		eq(lu.pages(), ["atc", "freq", "setup"], "no BATCtoEFB Link: no MAP / TAXI page");
		check(lu.setupHtml().indexOf("start BATCtoEFB Link") > 0, "no BATCtoEFB Link: SETUP says where MAP and TAXI are");
		answers["/api/info"] = { app: "BATCtoEFB Link", version: "0.1.0", url: "https://192.168.178.23:41721/", https: true, devices: 2, batc: "connected", sim: "connected" };
		answers["/api/qr"] = { url: "https://192.168.178.23:41721/", rows: ["1110111", "1010101", "1110111", "0000000", "1110111", "1010101", "1110111"] };
		lu.linkAt = 0;
		lu.linkTick();
		eq(lu.pages(), ["atc", "freq", "link", "setup"], "BATCtoEFB Link runs: MAP / TAXI page with the QR code");
		const lh = lu.linkHtml();
		check(lh.indexOf("https://192.168.178.23:41721/") > 0 && lh.indexOf("<path fill=\"#000000\"") > 0 && lh.indexOf("2 connected") > 0, "QR page: address, QR code, devices");
		check(!/[^\x0a\x20-\x7e]/.test(lh) && !/stroke|transform/.test(lh), "QR page: ASCII, filled shapes only");
		check(lh.indexOf("bx-lkwarn") < 0, "QR page: no warning while devices can get in");
		lu.linkInfo.network = "blocked";
		check(lu.linkHtml().indexOf("ALLOW DEVICES") > 0, "QR page: firewall blocks devices - says what to do");
		lu.linkInfo.network = "public";
		check(lu.linkHtml().indexOf("set it to Private") > 0, "QR page: Public network - says what to do");
		lu.linkInfo.network = "ok";
		check(lh.indexOf('data-a="link-kick"') > 0 && lu.setupHtml().indexOf("start BATCtoEFB Link") < 0, "QR page: DISCONNECT ALL; SETUP hint gone while the Link runs");
		answers["/api/disconnect-all"] = { disconnected: 2 };
		lu.action("link-kick");
		check(lu.linkInfo.devices === 0 && lu.linkAt === 0, "DISCONNECT ALL: asks the Link, shows no devices until the next answer");
		lu.page = "link";
		delete answers["/api/info"];
		lu.linkAt = 0;
		lu.linkTick();
		check(lu.page === "atc" && lu.pages().indexOf("link") < 0, "BATCtoEFB Link closed: the page goes away");
	} finally {
		global.setTimeout = realSetTimeout;
		delete global.XMLHttpRequest;
	}
	// the Link on another http port (Settings): the app looks on 41720 - 41729 and keeps the port
	{
		const asked = [], store = {};
		global.GetStoredData = (k) => store[k] || "";
		global.SetStoredData = (k, v) => { store[k] = v; };
		const info = { app: "BATCtoEFB Link", version: "1.4.0", url: "https://192.168.178.23:41724/", https: true, devices: 0 };
		global.XMLHttpRequest = function () {
			const x = this;
			x.open = (m, u) => { x.url = u; asked.push(u); };
			x.send = () => {
				const ok = /^http:\/\/127\.0\.0\.1:41723\/api\/(info|qr)$/.test(x.url);
				x.readyState = 4; x.status = ok ? 200 : 0;
				x.responseText = ok ? JSON.stringify(/qr$/.test(x.url) ? { url: info.url, rows: ["1"] } : info) : "";
				if (ok) x.onreadystatechange(); else x.onerror();
			};
			x.abort = () => {};
		};
		const realST = global.setTimeout;
		global.setTimeout = () => 0;
		try {
			const pu = new L.BatcUi(el(), { visible: true });
			pu.linkTick();
			check(pu.linkInfo && pu.linkPort === 41723 && store.BATCtoEFB_LinkPort === "41723", "Link on port 41723: found, port kept");
			check(asked[0] === "http://127.0.0.1:41720/api/info" && asked.indexOf("http://127.0.0.1:41724/api/info") < 0, "port search: 41720 first, stops at the Link");
			asked.length = 0;
			const pu2 = new L.BatcUi(el(), { visible: true });
			pu2.linkTick();
			eq(asked[0], "http://127.0.0.1:41723/api/info", "next start: the kept port first");
			check(pu2.linkBase() === "http://127.0.0.1:41723", "DISCONNECT ALL etc. go to the port found");
			asked.length = 0;
			pu2.linkInfo = null; pu2.linkMissed = true; pu2.linkAt = Date.now() - 15000;
			pu2.linkTick();
			eq(asked.length, 0, "Link not there: the search runs every 30 s, not every 10 s");
		} finally {
			global.setTimeout = realST;
			delete global.XMLHttpRequest;
			delete global.GetStoredData;
			delete global.SetStoredData;
		}
	}
	// the window of the device page: MAP and TAXI only, read only, data from outside
	const du = new W.BatcUi(el(), { visible: true, pages: ["map", "taxi"], readOnly: true, link: { start() {}, stop() {}, wake() {}, isOpen() { return true; }, send() { return false; } },
		feed: { start() {}, stop() {} }, readSim: () => ({ lat: 35.55, lon: 139.78, gs: 0, alt: 20, hdg: 0, trk: 0, onGround: true }) });
	eq(du.pages(), ["map", "taxi"], "device page: MAP and TAXI");
	eq(du.page, "map", "device page starts on MAP");
	check(du.headHtml().indexOf("QUIT FLIGHT") < 0, "device page: no QUIT FLIGHT (read only)");
	check(du.readSimNow().lat === 35.55, "device page: the aircraft from the Link, not from SimVars");

	// the whole app on the device page: all pages, the commands go to the Link
	const sent = [];
	const rl = { start() {}, stop() {}, wake() {}, isOpen() { return false; }, send(t) { sent.push(t); return true; } };
	const fu = new W.BatcUi(el(), { visible: true, remote: true, link: rl, feed: { start() {}, stop() {} }, simbriefUrl: "/api/simbrief",
		readSim: () => null });
	eq(fu.pages(), ["atc", "freq", "map", "taxi", "brief", "setup"], "device page: the whole app (ATC, FREQ, MAP, TAXI, BRIEF, SETUP)");
	eq(fu.page, "atc", "device page starts on ATC");
	rl.status = () => "BATCtoEFB Link is looking for BeyondATC on 127.0.0.1:41716 (every 2 seconds)";
	check(fu.stateHtml().indexOf("127.0.0.1:41716 (every 2 seconds)") > 0 && fu.stateHtml().indexOf(":0<") < 0 && fu.stateHtml().indexOf("on the sim PC") > 0, "device page: who looks for BeyondATC, no port 0");
	delete rl.status;
	fu.link.onOpen();
	clearInterval(fu.settingsTimer); clearTimeout(fu.connectingTimer);
	check(sent.indexOf("atc_log") >= 0 && sent.indexOf("settings") >= 0 && sent.indexOf("frequencies") >= 0, "device page: asks the Link for log, settings, frequencies");
	sent.length = 0;
	fu.onMessage('Settings: {"taxiArrowsShown":true,"voiceVolume":80}');
	check(sent.length === 0 && fu.app.taxiArrowsShown === true, "device page: joining leaves the taxi arrows ON (no set_setting)");
	fu.onMessage("Actions: [Request Taxi]");
	fu.action("action", "Request Taxi");
	check(sent.indexOf("set_action: Request Taxi") >= 0, "device page: an action goes out as set_action");
	const sbCard = fu.simbriefCard();
	check(sbCard.indexOf("data-in=\"simbriefId\"") < 0 && sbCard.indexOf("BATCtoEFB Link &gt; Settings") > 0, "device page: SimBrief ID lives in the Link (no input field)");
	check(fu.mapCtlHtml().indexOf('data-x="mapVfr"') < 0, "no chart module: no VFR / TERRAIN switches");
	// VFR chart / terrain: the switches, the info box and the profile with a chart module
	const drawn = [];
	const fakeCharts = { vfrNote: "", draw(box, view, o) { drawn.push({ view: view, o: o }); }, attribution() { return "VFR: open flightmaps"; },
		ahead() { return { maxFt: 7600, partial: false }; }, routeProfile() { return null; },
		trackProfile() { return { total: 20, pts: [{ d: 0, ft: 2000 }, { d: 20, ft: 7600 }] }; } };
	const cu = new W.BatcUi(el(), { visible: true, remote: true, link: rl, feed: { start() {}, stop() {} }, charts: fakeCharts,
		readSim: () => ({ lat: 47.3, lon: 11.4, gs: 110, alt: 8000, vs: 0, hdg: 72, trk: 72, onGround: false }) });
	cu.settings.mapTerrain = true; cu.settings.mapProfile = true;
	cu.sim = cu.readSimNow(); cu.mapW = 900; cu.mapH = 420;
	const filt = cu.mapFiltHtml();
	check(filt.indexOf('data-x="mapVfr"') > 0 && filt.indexOf('data-x="mapTerrain"') > 0, "chart module: VFR and TERRAIN switches in the FILTER column");
	check(filt.indexOf('data-x="mapIfrHi"') > 0 && filt.indexOf('data-x="mapIfrLo"') > 0 && cu.chartOpts().ifrHi === false, "chart module: IFR HI and IFR LO switches (off at first)");
	check(cu.mapCtlHtml().indexOf("bx-maplayers") < 0 && cu.mapCtlHtml().indexOf('data-x="mapFilter"') > 0, "device page: FILTER button instead of the SHOW row");
	check(["mapVfrOver", "mapVfrTint", "mapRelief", "mapIfrAwy", "mapIfrAwyNames", "mapIfrVor", "mapIfrNdb", "mapIfrFix", "mapIfrFixNames", "mapRoute", "mapRouteNames", "mapTraffic", "mapProfile"].every((k) => filt.indexOf('data-x="' + k + '"') > 0) &&
		filt.indexOf('data-a="map-detail" data-x="H"') > 0, "FILTER column: VFR, IFR and map switches, VFR detail");
	cu.action("map-detail", "H");
	check(cu.chartOpts().detail === 1 && cu.mapFiltHtml().indexOf('class="on" data-a="map-detail" data-x="H"') > 0, "VFR detail HIGH: one zoom level finer");
	cu.action("map-detail", "X");
	check(cu.settings.mapVfrDetail === "H", "unknown detail: ignored");
	cu.action("map-detail", "N");
	cu.action("map-layer", "mapIfrNdb");
	check(cu.chartOpts().ndb === false, "NDB off: handed to the chart module");
	cu.action("map-layer", "mapIfrNdb");
	cu.action("map-layer", "mapRoute");
	cu.mapW = 900; cu.mapH = 420;
	check(cu.mapBoxHtml().rt.indexOf("bx-route") < 0, "Route off: no route on the map");
	cu.action("map-layer", "mapRoute");
	check(fu.mapCtlHtml().indexOf("bx-maplayers") > 0 && fu.mapCtlHtml().indexOf('data-x="mapFilter"') < 0, "EFB app (no chart module): SHOW row as before, no FILTER");
	// one chart at a time: switching one on switches the others off
	cu.action("map-layer", "mapIfrLo");
	check(cu.chartOpts().ifrLo === true && cu.chartOpts().terrain === false, "IFR LO on: handed to the chart module, TERRAIN off");
	cu.action("map-layer", "mapVfr");
	check(cu.chartOpts().vfr === true && cu.chartOpts().ifrLo === false && (cu.mapFiltHtml().match(/bx-layer on" data-a="map-layer" data-x="map(Vfr|Terrain|IfrHi|IfrLo)"/g) || []).length === 1, "VFR on: IFR LO off, one chart switch lit");
	cu.action("map-layer", "mapVfr");
	check(!cu.chartOpts().vfr && !cu.chartOpts().terrain && !cu.chartOpts().ifrHi && !cu.chartOpts().ifrLo, "VFR off again: no chart at all");
	cu.settings.mapVfr = true; cu.settings.mapIfrHi = true;
	check(cu.chartOpts().vfr === true && cu.settings.mapIfrHi === false, "two charts saved on (older settings): the first one stays");
	cu.settings.mapVfr = false; cu.settings.mapTerrain = true;
	check(cu.mapProfHtml().indexOf("TERRAIN AHEAD") > 0, "no plan, TERRAIN on: profile of the ground ahead");
	// every button of the window has a tooltip
	const allHtml = [cu.mapCtlHtml(), cu.mapFiltHtml(), cu.setupHtml(), cu.headHtml()].join("");
	const noTip = (allHtml.match(/<button[^>]*>/g) || []).filter((b) => b.indexOf("data-tip=") < 0);
	check(noTip.length === 0, "every button has a tooltip" + (noTip.length ? ": " + noTip[0] : ""));
	const cinfo = cu.mapInfoHtml();
	check(cinfo.indexOf("TERRAIN 10 NM") > 0 && cinfo.indexOf("7,600 ft") > 0 && cinfo.indexOf("+400") > 0 && cinfo.indexOf("caution") > 0, "TERRAIN 10 NM: highest ground ahead, 400 ft below you, yellow");
	cu.action("map-layer", "mapVfr");
	const cb = cu.mapBoxHtml();
	check(cb.rt !== undefined && cu.mapView && cu.mapView.scale > 0 && cb.ovl.indexOf("open flightmaps") > 0 && cb.bg.indexOf("#eef0e4") > 0 && !cu.settings.mapTerrain, "VFR: projection kept, sources shown, light map, TERRAIN off");
	// the EFB app itself still switches leftover taxi arrows off at the start
	const esent = [];
	const ex = new E.BatcUi(el(), { visible: true, link: { start() {}, stop() {}, wake() {}, isOpen() { return false; }, send(t) { esent.push(t); return true; } } });
	ex.link.onOpen();
	clearInterval(ex.settingsTimer); clearTimeout(ex.connectingTimer);
	ex.onMessage('Settings: {"taxiArrowsShown":true}');
	clearTimeout(ex.resyncTimer);
	check(esent.some((t) => /^set_setting: .*taxiArrowsShown.*false/.test(t)), "EFB app: taxi arrows OFF at the start (unchanged)");
}

// ---- Traffic feed: only the newest message, read at most once a second ------------------------
{
	const fu = new W.BatcUi(el(), { efb: true, visible: true });
	const msg = (cs) => JSON.stringify({ type: "aircraft-update", aircraft: [{ callsign: cs, lat: 48.2, lon: 15.1, alt: 30000, heading: 90, inSim: true, state: "Flight", groundspeed: 400 }] });
	let parses = 0;
	const realParse = JSON.parse;
	JSON.parse = function (x) { if (typeof x === "string" && x.indexOf("aircraft-update") > 0) parses++; return realParse.apply(JSON, arguments); };
	try {
		fu.onFeed(msg("AAA1"));
		for (let i = 0; i < 20; i++) fu.onFeed(msg("BBB" + i));
		eq(parses, 1, "21 feed messages in a row: one is read");
		eq(fu.traffic && fu.traffic[0].cs, "AAA1", "the first one shows at once");
		fu.readFeed();
		eq(parses, 2, "the next tick reads the newest one");
		eq(fu.traffic && fu.traffic[0].cs, "BBB19", "newest message wins");
		fu.readFeed();
		eq(parses, 2, "nothing new: nothing read");
	} finally { JSON.parse = realParse; }
}

// ---- Connection: slower and slower retries while BeyondATC is not there ---------------------------
{
	const LK = load("src/ui/link.js");
	const sockets = [];
	const oldWS = global.WebSocket, oldST = global.setTimeout, oldSI = global.setInterval;
	const timers = [];
	global.WebSocket = function () {
		const s = this;
		s.readyState = 0; s.handlers = {};
		s.addEventListener = (n, cb) => { s.handlers[n] = cb; };
		s.close = () => { s.readyState = 3; };
		s.send = () => {};
		sockets.push(s);
	};
	global.setTimeout = (fn, ms) => { timers.push(ms); return 0; };
	global.setInterval = () => 0;
	try {
		const link = new LK.BatcLink({ port: 41716 });
		link.start();
		eq(sockets.length, 1, "connect on start");
		const delays = [];
		for (let i = 0; i < 6; i++) {
			timers.length = 0;
			const s = sockets[sockets.length - 1];
			s.readyState = 3;
			s.handlers.close();                     // refused: BeyondATC is not running
			delays.push(timers[timers.length - 1]);
			link.connect();                         // what the retry timer would do
		}
		eq(delays, [4000, 8000, 15000, 30000, 30000, 30000], "retries get slower while BeyondATC is away");
		// connected, then BeyondATC closes: quick first retry again
		const open = sockets[sockets.length - 1];
		open.readyState = 1;
		open.handlers.open();
		link.openedAt = Date.now() - 60000;          // it held for a minute
		timers.length = 0;
		open.readyState = 3;
		open.handlers.close();
		eq(timers[timers.length - 1], 2000, "2 s after a connection that held was lost");
		// opens and is closed again at once (BeyondATC turns us away): no quick loop
		const flap = [];
		for (let i = 0; i < 4; i++) {
			link.connect();
			const s2 = sockets[sockets.length - 1];
			s2.readyState = 1; s2.handlers.open();
			timers.length = 0;
			s2.readyState = 3; s2.handlers.close();
			flap.push(timers[timers.length - 1]);
		}
		eq(flap, [4000, 8000, 15000, 30000], "a connection that closes at once is retried slower each time");
		// opening the tablet app tries at once
		link.fails = 4;
		link.lastAttemptAt = Date.now() - 20000;
		const before = sockets.length;
		link.wake();
		check(sockets.length === before + 1 && link.fails === 0, "wake(): a new attempt right away");
		link.wake();
		eq(sockets.length, before + 1, "wake() while connecting does nothing");
		link.stop();
	} finally {
		global.WebSocket = oldWS; global.setTimeout = oldST; global.setInterval = oldSI;
	}
}

// ---- VFR chart: the zoom of the tiles (detail, full detail up to 150 NM, overview above) -------------
{
	const CH = load("src/web/charts.js");
	const oldImage = global.Image;
	global.Image = function () {};
	try {
		const cl = new CH.ChartLayer({});
		const view = (range) => ({ lat: 47.3, lon: 11.4, scale: 210 / range, rot: 0, w: 900, h: 420, cx: 450, cy: 210 });
		const z = (range, o) => { const c = cl.cover(view(range), Object.assign({ vfr: true }, o)); return c.ofm.length ? c.ofm[0].z : -1; };
		eq(z(40, { detail: 0 }), 8, "VFR 40 NM, normal detail: zoom 8");
		eq(z(40, { detail: 1 }), 9, "VFR 40 NM, HIGH: one level finer");
		eq(z(40, { detail: -1 }), 7, "VFR 40 NM, LOW: one level coarser");
		eq(z(120, { detail: 0 }), 7, "VFR 120 NM: still drawn (was 80 NM at most)");
		check(z(120, { detail: 0 }) === 7 && cl.vfrNote === "", "VFR up to 150 NM: no note");
		eq(z(160, { detail: 1 }), 7, "VFR above 150 NM: the overview (zoom 7) whatever the detail");
		check(cl.vfrNote.indexOf("overview") >= 0, "VFR above 150 NM: says it is the overview");
		eq(z(40, { vfrOver: false }), -1, "Chart overlay off: no VFR tiles (terrain map only)");
		const c640 = cl.cover(view(640), { vfr: true });
		check(c640.ofm.length === 0 && cl.vfrNote.indexOf("zoom in") >= 0, "VFR far out (640 NM): too many tiles, asks to zoom in");
	} finally { global.Image = oldImage; }
}

// ---- map extras: obstacles ahead, NEAREST, glide range, a tap (charts-extra.js) ----------------------
{
	const CX = load("src/web/charts-extra.js");
	const oldImage = global.Image, oldXhr = global.XMLHttpRequest;
	global.Image = function () {};
	global.XMLHttpRequest = function () { this.open = () => {}; this.send = () => {}; };       // never answers: the cells are put in below
	try {
		const cl = new CX.ChartLayer({});
		cl.heightFt = () => 1000;                       // flat ground at 1000 ft everywhere
		cl.cells = { apt: {}, obst: {} };
		const ok = (data) => ({ state: "ok", data: data, at: Date.now(), used: Date.now() });
		cl.cells.apt["47/11"] = ok({ cell: [47, 11], apt: [
			["LOWI", "Innsbruck", 47.26, 11.344, 1896, [["08/26", 6408, 143, 1, 81, 47.26, 11.344]], [[1, 126.03, "ATIS"], [6, 120.1, "TWR"]], []],
			["LOXX", "Grass strip", 47.30, 11.40, 2000, [["09/27", 1800, 60, 0, 90, 47.30, 11.40]], [], []],
			["LOJK", "Heli base", 47.28, 11.88, 1813, [], [], [[47.28, 11.88, 0, 20, 20, 0]]],
		] });
		cl.cells.obst["47/11"] = ok({ cell: [47, 11], p: [["wind", 47.30, 11.50, 150, null, 1], ["mast", 47.40, 11.30, 40, null, 0]], l: [] });
		const sim = { lat: 47.30, lon: 11.40, alt: 2400, gs: 120, trk: 90, hdg: 90, onGround: false };
		cl.obstOn = true;
		const ob = cl.obstAhead(sim, 10);
		check(ob && ob.kind === "wind" && Math.round(ob.topFt) === Math.round(1000 + 150 * 3.28084), "obstacle ahead: the wind turbine on the track, top = ground + height");
		cl.obstOn = false;
		check(cl.obstAhead(sim, 10) === null, "obstacles off: none ahead");
		const near = cl.nearest({ lat: 47.26, lon: 11.30 }, { n: 5 });
		check(near.length === 2 && near[0].id === "LOWI" && near[0].rwy[1] === 6408 && near[0].brg > 80 && near[0].brg < 100, "NEAREST: airports by distance, heliport left out, bearing");
		check(cl.nearest({ lat: 47.26, lon: 11.30 }, { minFt: 4000 }).map((q) => q.id).join() === "LOWI", "NEAREST: shorter runways left out");
		check(cl.nearest({ lat: 47.26, lon: 11.30 }, { heli: true }).some((q) => q.id === "LOJK" && q.heli), "NEAREST with heliports");
		const ring = cl.glideRing({ lat: 47.3, lon: 11.4, alt: 7000, gs: 100, onGround: false }, 10, 0, 0);
		const expect = (7000 - 1500) * 10 / 6076.1;        // down to ground + 500 ft
		check(ring && ring.pts.length === 36 && ring.pts.every((q) => Math.abs(q.d - expect) < 0.6), "glide range: height above terrain + 500 ft x ratio, all round without wind");
		const windy = cl.glideRing({ lat: 47.3, lon: 11.4, alt: 7000, gs: 100, onGround: false }, 10, 270, 30);
		check(windy.pts[9].d > windy.pts[27].d, "glide range: further downwind (east) than upwind (west)");
		check(cl.glideRing({ lat: 47.3, lon: 11.4, alt: 7000, gs: 0, onGround: true }, 10) === null, "glide range: none on the ground");
		const view = { lat: 47.3, lon: 11.4, scale: 20, rot: 0, w: 800, h: 400, cx: 400, cy: 200 };
		const hit = cl.pickAt(view, 400, 200, { apt: true, heli: false });
		check(hit && hit.kind === "apt" && hit.a[0] === "LOXX", "tap: the airport under the finger");
		check(cl.pickAt(view, 40, 40, { apt: true }) === null, "tap on nothing: no airport");
	} finally { global.Image = oldImage; global.XMLHttpRequest = oldXhr; }
}

// ---- map tools: traffic alert, the popup of a tap, glide ratio (maps-tools.js) -------------------------
{
	const fakeCharts = { draw() {}, attribution() { return ""; }, nearest() { return [{ id: "LOWI", name: "Innsbruck", lat: 47.26, lon: 11.34, elev: 1896, dist: 5.2, brg: 88, rwy: ["08/26", 6408, 1], rwys: [["08/26", 6408, 143, 1]], freqs: [[1, 126.03, "ATIS"]], helis: [], heli: false }]; },
		metarOf() { return { rawOb: "METAR LOWI 031720Z VRB02KT 9999 NCD M03/M05 Q1036", fltCat: "VFR" }; }, heightFt() { return 1900; } };
	const tu = new W.BatcUi(el(), { visible: true, remote: true, link: { start() {}, stop() {}, wake() {}, isOpen() { return false; }, send() { return true; } }, feed: { start() {}, stop() {} }, charts: fakeCharts, readSim: () => null });
	tu.sim = { lat: 47.3, lon: 11.2, alt: 8500, gs: 120, trk: 90, hdg: 90, onGround: false, windDir: 270, windKt: 12 };
	tu.traffic = [{ id: "A", cs: "DLH12", lat: 47.295, lon: 11.22, altFt: 8800, radio: false }, { id: "B", cs: "RADIO1", lat: 47.30, lon: 11.21, altFt: 8500, radio: true }];
	const al = tu.trafficAlert();
	check(al && al.t.cs === "DLH12" && al.level === "close" && al.rel === 300 && al.clock >= 1 && al.clock <= 3, "TRAFFIC: the aircraft in the sim close by (radio-only ones left out), +300 ft, 2 o'clock");
	tu.traffic = [{ id: "A", cs: "FAR1", lat: 47.6, lon: 11.2, altFt: 8500 }];
	check(tu.trafficAlert() === null, "TRAFFIC: none when far away");
	tu.settings.mapNearest = true; tu.settings.mapTfcList = true; tu.settings.mapWind = true;
	const ovl = tu.mapToolsHtml();
	check(ovl.indexOf("NEAREST") > 0 && ovl.indexOf('data-x="LOWI"') > 0 && ovl.indexOf("FAR1") > 0 && ovl.indexOf("bx-mapwind") > 0, "map tools: NEAREST, traffic list and wind");
	tu.action("map-near", "LOWI");
	const pop = tu.mapToolsHtml();
	check(tu.mapPick && tu.mapPick.kind === "apt" && pop.indexOf("RWY 08/26 - 6,408 ft") > 0 && pop.indexOf('data-a="tune1" data-x="126.030"') > 0 && pop.indexOf("METAR LOWI") > 0, "NEAREST tapped: popup with runway, tune button and METAR");
	check(tu.chartOpts().measure && Math.abs(tu.chartOpts().measure.lat - 47.26) < 1e-6, "the line to the chosen airport");
	tu.action("map-tapclose", "");
	check(tu.mapPick === null && tu.chartOpts().measure === null, "popup closed: no line");
	tu.settings.mapGlideRatio = 12; tu.action("map-glide", "+");
	check(tu.settings.mapGlideRatio === 15, "glide ratio one step better");
	tu.action("map-nearmin", "4000");
	check(tu.settings.mapNearMin === 4000, "NEAREST minimum runway");
	tu.settings.mapObst = true; tu.settings.mapGlide = true;
	const co = tu.chartOpts();
	check(co.extra && co.obst && co.needDem && co.glide && co.glideRatio === 15, "chart options: obstacles and glide range handed to the chart module");
	const allHtml2 = [tu.mapToolsHtml(), tu.mapFiltHtml()].join("");
	const noTip2 = (allHtml2.match(/<button[^>]*>/g) || []).filter((b) => b.indexOf("data-tip=") < 0);
	check(noTip2.length === 0, "map tools and FILTER: every button has a tooltip" + (noTip2.length ? ": " + noTip2[0] : ""));

	// ---- BRIEF page: cards, stopwatch, flight times, replay (pages-brief.js) ----
	tu.ofp = { origin: { ident: "LOWI" }, dest: { ident: "EDDM" }, fixes: [] };
	tu.ofpRaw = { params: { units: "kgs" }, general: { route: "DCT KOGOL", initial_altitude: "24000" }, fuel: { plan_ramp: "5200", enroute_burn: "2100" }, weights: { est_zfw: "41000" },
		times: { sched_out: 1796290000, est_time_enroute: 3000 }, origin: { icao_code: "LOWI", metar: "LOWI 031720Z 9999" } };
	tu.flights = [{ id: "20261203-100000", start: 1796290000, end: 1796291200, from: "LOWI", to: "EDDM", nm: 70 }];
	const bh = tu.briefHtml();
	check(bh.indexOf("FL240") > 0 && bh.indexOf("5,200 KG") > 0 && bh.indexOf("DCT KOGOL") > 0 && bh.indexOf(".gpx") > 0 && bh.indexOf('data-a="replay"') > 0, "BRIEF: SimBrief plan (level, fuel, route) and the flight log with GPX and REPLAY");
	const noTip3 = (bh.match(/<(button|a) [^>]*>/g) || []).filter((b) => b.indexOf("data-tip=") < 0);
	check(noTip3.length === 0, "BRIEF: every button has a tooltip" + (noTip3.length ? ": " + noTip3[0] : ""));
	tu.action("brief-card", "briefLog");
	check(tu.briefHtml().indexOf(".gpx") < 0 && !tu.settings.briefLog, "BRIEF: a card switched off");
	tu.action("watch", "start");
	const t0 = tu.watch.start;
	tu.watch.start = t0 - 65000;
	tu.action("watch", "lap"); tu.action("watch", "stop");
	check(tu.watch.laps.length === 1 && tu.watch.acc >= 65000 && tu.briefWatchHtml().indexOf("01:05") > 0, "stopwatch: start, lap, stop");
	tu.action("countdown", "2");
	check(tu.watch.downFor === 2 && tu.watch.downEnd > Date.now(), "countdown 2 min");
	tu.times = { off: 0, takeoff: 0, landing: 0, on: 0, slowSince: 0 };
	tu.briefWasAir = undefined;
	tu.briefSample({ zulu: 36000, onGround: true, gs: 0 });
	tu.briefSample({ zulu: 36060, onGround: true, gs: 10 });
	tu.briefSample({ zulu: 36600, onGround: false, gs: 140 });
	tu.briefSample({ zulu: 40200, onGround: true, gs: 100 });
	tu.briefSample({ zulu: 40500, onGround: true, gs: 0 });
	tu.briefSample({ zulu: 40540, onGround: true, gs: 0 });
	check(tu.times.off === 36060 && tu.times.takeoff === 36600 && tu.times.landing === 40200 && tu.times.on === 40500, "flight times: block off, take-off, landing, block on");
	tu.replay = { id: "x", name: "LOWI - EDDM", pts: [[100, 47.26, 11.34, 1900, 0, 80, 1], [105, 47.27, 11.36, 2500, 120, 80, 0], [110, 47.28, 11.38, 3100, 125, 80, 0]], i: 0, playing: true, speed: 10 };
	const r1 = tu.replayStep(), r2 = tu.replayStep();
	check(r1.onGround && !r2.onGround && r2.alt === 3100 && tu.replay.playing === false, "replay: the recorded aircraft, two points a second at x10, stops at the end");
	check(tu.replayHtml().indexOf("REPLAY") > 0 && tu.replayHtml().indexOf("100 %") > 0, "replay bar");
	tu.action("rp-close", "");
	check(tu.replay === null, "replay closed");

	// ---- German user interface (i18n.js) ----
	const I = load("src/ui/i18n.js");
	eq(I.translateHtml('<button data-tip="Show the whole route">Route</button><div>Obstacles: 40 NM range or less</div>'),
		'<button data-tip="Die ganze Route zeigen">Route</button><div>Hindernisse: bis 40 NM</div>', "German: tooltip, text and a pattern");
	eq(I.translateHtml("<div>Request Taxi</div>"), "<div>Request Taxi</div>", "German: unknown text (BeyondATC's) stays");
	tu.action("lang", "de");
	check(tu.settings.lang === "de" && I.translateHtml(tu.headHtml()).indexOf(">Karte<") > 0, "German: switched on, the page names in German");
	check(I.translateHtml(tu.mapFiltHtml()).indexOf("Hindernisse") > 0 && I.translateHtml(tu.mapFiltHtml()).indexOf("Windr\u00e4der") > 0, "German: the FILTER column");
	tu.action("lang", "en");
}

console.log(fails ? fails + " of " + checks + " checks failed" : "self-test ok (" + checks + " checks)");
process.exit(fails ? 1 : 0);
