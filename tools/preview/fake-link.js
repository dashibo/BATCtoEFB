// Fake BATCtoEFB Link for the browser preview of the device page (not part of anything shipped):
// serves link\web\ and the Link's API and WebSocket with an aircraft taxiing at Tokyo Haneda
// (the sim's real taxi network from tools\test-data\airport-rjtt-sim.json), a taxi clearance
// from "BeyondATC", ground traffic and the fake SimBrief plan.
//   node tools/preview/fake-link.js [port] [vfr]   (default 8790) -> http://127.0.0.1:8790/
// "vfr": instead, an aircraft flying east through the Inn valley at Innsbruck at 8,500 ft, no
// SimBrief plan - for the VFR chart, terrain colours and the terrain-ahead profile.
// /api/tiles/ is passed on to the real sources (like the Link, without the disk cache).
"use strict";
const http = require("http"), https = require("https"), fs = require("fs"), path = require("path"), crypto = require("crypto");
const esbuild = require(path.join(__dirname, "..", "..", "node_modules", "esbuild"));
const root = path.resolve(__dirname, "..", "..");
const port = Number(process.argv[2]) || 8790;
const scene = process.argv[3] || "taxi";
const TILE_SRC = {
	ofm: "https://nwy-tiles-api.prod.newaydata.com/tiles/{z}/{x}/{y}.png?path=latest/aero/latest",
	dem: "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png",
};

const load = (f) => {
	const code = esbuild.buildSync({ entryPoints: [path.join(root, f)], bundle: true, write: false, format: "cjs", platform: "node" }).outputFiles[0].text;
	const m = { exports: {} };
	new Function("module", "exports", "require", code)(m, m.exports, require);
	return m.exports;
};
const X = load("src/ui/taxi.js");
// the sim scenery sample is not in the public repository: then the OpenStreetMap sample
const simFile = path.join(root, "tools", "test-data", "airport-rjtt-sim.json");
const airportJson = fs.readFileSync(fs.existsSync(simFile) ? simFile : path.join(root, "tools", "test-data", "airport-rjtt.json"), "utf8");
const ap = X.buildAirport(JSON.parse(airportJson));
const CLR = "Austrian 51, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D.";
const c = X.parseClearance(CLR);
const route = X.taxiRoute(ap, X.airportXY(ap, 35.5662, 139.7718), c.via, c.rwy, c);
const pts = route.nodes.map((i) => ap.nodes[i]);
const toLatLon = (p) => ({ lat: ap.lat + p.y / 110540, lon: ap.lon + p.x / (110540 * Math.cos(ap.lat * Math.PI / 180)) });
const t0 = Date.now();
// the aircraft: along the route at 12 kt (6 m/s), from the stand ("vfr": flying near Innsbruck)
function aircraft() {
	if (scene === "vfr") {
		const t = (Date.now() - t0) / 1000, gs = 110, trk = 72, d = gs * t / 3600;     // nm flown
		return { lat: 47.24 + d * Math.cos(trk * Math.PI / 180) / 60, lon: 11.15 + d * Math.sin(trk * Math.PI / 180) / 60 / Math.cos(47.24 * Math.PI / 180),
			gs: gs, alt: 8500, vs: 0, hdg: trk, trk: trk, windDir: 270, windKt: 12, fuelLb: 260, flowPph: 60, zulu: 36000 + t, onGround: false };
	}
	let d = Math.min(((Date.now() - t0) / 1000) * 6, route.len - 1), i = 0;
	while (i < route.cum.length - 2 && route.cum[i + 1] < d) i++;
	const a = pts[i], b = pts[i + 1], f = (d - route.cum[i]) / (route.cum[i + 1] - route.cum[i] || 1);
	const p = toLatLon({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
	const hdg = (Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI + 360) % 360;
	return Object.assign(p, { gs: 12, alt: 20, vs: 0, hdg: hdg, trk: hdg, windDir: 40, windKt: 8, fuelLb: 98000, flowPph: 2400, zulu: 36000 + (Date.now() - t0) / 1000, onGround: true });
}
const LINES = [
	"Callsign: " + JSON.stringify({ full: "Austrian 51", shortForm: "AUA51" }),
	"Facility: Tokyo Ground|121.625",
	"Progress: " + JSON.stringify({ from: "RJTT", to: "LOWW", pct: 0 }),
	"InfoBoxes: " + JSON.stringify([{ title: "Squawk", info: "4716" }, { title: "Taxi to Runway", info: "05" }, { title: "Taxi Via", info: "Q1, T14, B14, R, J, E, D" }]),
	"Player: Tokyo Ground, Austrian 51, request taxi.",
	"ATC: " + CLR,
];
// ground traffic: parked at stands, two taxiing
function feed() {
	const list = [];
	ap.nodes.filter((n) => n.park).slice(20, 60).forEach((n, k) => {
		const q = toLatLon(n);
		list.push({ callsign: ["ANA", "JAL", "SKY", "APJ"][k % 4] + (100 + k), lat: q.lat, lon: q.lon, heading: k * 17 % 360, state: "Parked", onGround: true, inSim: true, groundspeed: 0 });
	});
	return { type: "aircraft-update", aircraft: list };
}

const types = { ".html": "text/html", ".js": "text/javascript", ".css": "text/css" };
const clients = [];
const server = http.createServer((req, res) => {
	const url = req.url.split("?")[0];
	const send = (code, type, body) => { res.writeHead(code, { "Content-Type": type, "Cache-Control": "no-store" }); res.end(body); };
	if (url === "/api/info") return send(200, "application/json", JSON.stringify({ app: "BATCtoEFB Link", version: "fake", url: "http://127.0.0.1:" + port + "/", devices: clients.length }));
	if (url.startsWith("/api/airport/")) return url.endsWith("RJTT") ? send(200, "application/json", airportJson) : send(200, "application/json", '{"error":"airport not found in the sim"}');
	if (url === "/api/simbrief") {
		// "vfr" flies near Innsbruck: the plan LOWI - EDLW of fake-ofp.json fits it
		return send(200, "application/json", fs.readFileSync(path.join(root, "tools", "preview", "fake-ofp.json")));
	}
	// IFR cells: the ones BATCtoEFB Link has read from the sim before (its nav folder)
	const nm = /^\/api\/nav\/(-?\d+)\/(-?\d+)$/.exec(url);
	if (nm) {
		const f = path.join(process.env.LOCALAPPDATA || "", "BATCtoEFB-Link", "nav", nm[1] + "_" + nm[2] + ".json");
		return fs.existsSync(f) ? send(200, "application/json", fs.readFileSync(f)) : send(404, "application/json", '{"error":"cell not read yet"}');
	}
	// recorded flights: one made up here (LOWI eastwards, climbing), nothing from the real log
	if (url === "/api/flights" || url.startsWith("/api/flights/")) {
		const pts = [];
		for (let i = 0; i < 240; i++) pts.push([1796290000 + i * 5, 47.26 + i * 0.0008, 11.35 + i * 0.004, i < 12 ? 1900 : Math.min(9500, 1900 + (i - 12) * 60), i < 12 ? i * 10 : 120, 75, i < 12 ? 1 : 0]);
		const id = "20261203-100000";
		if (url === "/api/flights") return send(200, "application/json", JSON.stringify([{ id: id, start: pts[0][0], end: pts[pts.length - 1][0], from: "LOWI", to: "LOWS", points: pts.length, nm: 42, air: 19 }]));
		if (url === "/api/flights/" + id + ".json") return send(200, "application/json", JSON.stringify({ id: id, from: "LOWI", to: "LOWS", pts: pts }));
		if (url === "/api/flights/" + id + ".gpx") return send(200, "application/gpx+xml", "<?xml version=\"1.0\"?><gpx version=\"1.1\"></gpx>");
		return send(404, "application/json", "{}");
	}
	// airports and obstacles: what BATCtoEFB Link has kept (nav\apt_*, obst\osm_* + ch_*)
	const am = /^\/api\/(apt|obst)\/(-?\d+)\/(-?\d+)$/.exec(url);
	if (am) {
		const base = path.join(process.env.LOCALAPPDATA || "", "BATCtoEFB-Link");
		if (am[1] === "apt") {
			const f = path.join(base, "nav", "apt_" + am[2] + "_" + am[3] + ".json");
			return fs.existsSync(f) ? send(200, "application/json", fs.readFileSync(f)) : send(200, "application/json", '{"cell":[' + am[2] + "," + am[3] + '],"apt":[]}');
		}
		const parts = ["osm", "ch"].map((s) => path.join(base, "obst", s + "_" + am[2] + "_" + am[3] + ".json")).filter((f) => fs.existsSync(f)).map((f) => JSON.parse(fs.readFileSync(f, "utf8")));
		const all = { cell: [Number(am[2]), Number(am[3])], src: ["osm"], p: [], l: [] };
		parts.forEach((x) => { all.p = all.p.concat(x.p || []); all.l = all.l.concat(x.l || []); });
		return send(200, "application/json", JSON.stringify(all));
	}
	// weather: passed on
	const wx = url === "/api/wx/radar" ? "https://api.rainviewer.com/public/weather-maps.json"
		: url === "/api/wx/metar" ? "https://aviationweather.gov/api/data/metar?" + (req.url.split("?")[1] || "") + "&format=json" : null;
	const rv = /^\/api\/tiles\/rv\/([A-Za-z0-9]+)\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(url);
	if (wx || rv) {
		const up = wx || "https://tilecache.rainviewer.com/v2/radar/" + rv[1] + "/256/" + rv[2] + "/" + rv[3] + "/" + rv[4] + "/2/1_1.png";
		https.get(up, { headers: { "User-Agent": "BATCtoEFB-Link-preview" } }, (r) => {
			res.writeHead(r.statusCode, { "Content-Type": wx ? "application/json" : "image/png", "Cache-Control": "no-store" });
			r.pipe(res);
		}).on("error", () => send(502, "text/plain", "not reachable"));
		return undefined;
	}
	const tm = /^\/api\/tiles\/(ofm|dem)\/(\d+)\/(\d+)\/(\d+)\.png$/.exec(url);
	if (tm) {
		const up = TILE_SRC[tm[1]].replace("{z}", tm[2]).replace("{x}", tm[3]).replace("{y}", tm[4]);
		https.get(up, { headers: { "User-Agent": "BATCtoEFB-Link-preview" } }, (r) => {
			res.writeHead(r.statusCode, { "Content-Type": "image/png", "Cache-Control": "max-age=86400" });
			r.pipe(res);
		}).on("error", () => send(502, "text/plain", "tile not reachable"));
		return undefined;
	}
	if (url.startsWith("/api/metar/")) return send(200, "text/plain", url.slice(11) + " 031200Z 04008KT 9999 FEW030 12/04 Q1018 NOSIG");
	const f = path.join(root, "link", "web", url === "/" ? "index.html" : url.replace(/^\/+/, ""));
	if (!f.startsWith(path.join(root, "link", "web")) || !fs.existsSync(f)) return send(404, "text/plain", "not found");
	send(200, types[path.extname(f)] || "application/octet-stream", fs.readFileSync(f));
});
// WebSocket (text frames only, enough for the page)
server.on("upgrade", (req, sock) => {
	const key = req.headers["sec-websocket-key"];
	const accept = crypto.createHash("sha1").update(key + "258EAFA5-E914-47DA-95CA-C5AB0DC85B11").digest("base64");
	sock.write("HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: " + accept + "\r\n\r\n");
	clients.push(sock);
	const drop = () => { const i = clients.indexOf(sock); if (i >= 0) clients.splice(i, 1); };
	sock.on("close", drop);
	sock.on("error", drop);
	sock.on("data", () => {});
	frame(sock, JSON.stringify([state(), { t: "batc", lines: LINES }, { t: "feed", m: feed() }]));
});
function frame(sock, text) {
	const b = Buffer.from(text), len = b.length;
	const head = len < 126 ? Buffer.from([0x81, len]) : len < 65536 ? Buffer.from([0x81, 126, len >> 8, len & 255]) : Buffer.concat([Buffer.from([0x81, 127, 0, 0, 0, 0]), Buffer.from([(len >>> 24) & 255, (len >> 16) & 255, (len >> 8) & 255, len & 255])]);
	try { sock.write(Buffer.concat([head, b])); } catch (e) { /* gone */ }
}
function state() {
	// the build id of link\web (like the real Link): a page of an older build loads itself again
	const bf = path.join(root, "link", "web", "build.txt");
	const build = fs.existsSync(bf) ? fs.readFileSync(bf, "utf8").trim() : "";
	return { t: "state", link: "fake", build: build, time: Date.now(), simState: "connected", batcState: "connected", batc: true, sim: aircraft(), devices: clients.length };
}
setInterval(() => clients.forEach((s) => frame(s, JSON.stringify(state()))), 1000);
setInterval(() => clients.forEach((s) => frame(s, JSON.stringify({ t: "feed", m: feed() }))), 3000);
server.listen(port, "127.0.0.1", () => console.log("fake BATCtoEFB Link on http://127.0.0.1:" + port + "/"));
