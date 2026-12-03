// Test data for tools/test-core.js (not part of the package): turns the OpenStreetMap
// sample of Tokyo Haneda (tools/preview/fake-osm-rjtt.json) into the JSON format the
// airport module sends (src/wasm/BatcAirport.cpp): runways, taxi points with BIAS_X /
// BIAS_Z, taxi paths with point indices and name index, taxi names; hold short points
// are added where a taxiway meets a runway (like in sim sceneries).
// The biases are written with the axes swapped (x = -BIAS_Z ...) on purpose, so the
// tests check that the app finds the right reading by itself.
// usage: node tools/make-test-airport.js -> tools/test-data/airport-rjtt.json
"use strict";
const fs = require("fs");
const path = require("path");
const osm = JSON.parse(fs.readFileSync(path.join(__dirname, "preview", "fake-osm-rjtt.json"), "utf8"));

const REF = { lat: 35.5523, lon: 139.7797 };
const KX = 110540 * Math.cos(REF.lat * Math.PI / 180), KY = 110540;
const xy = (lat, lon) => ({ x: (lon - REF.lon) * KX, y: (lat - REF.lat) * KY });

const pts = [], idOf = {}, names = [""], nameIdx = { "": 0 };
const paths = [];
function point(nid, g) {
	if (idOf[nid] === undefined) { const p = xy(g.lat, g.lon); idOf[nid] = pts.length; pts.push({ x: p.x, y: p.y, type: 1 }); }
	return idOf[nid];
}
function nameOf(n) { if (nameIdx[n] === undefined) { nameIdx[n] = names.length; names.push(n); } return nameIdx[n]; }

const runwayWays = {};
osm.elements.forEach((e) => {
	if (!e.geometry || !e.nodes) return;
	const t = e.tags.aeroway;
	if (t !== "taxiway" && t !== "runway") return;
	const idx = e.nodes.map((nid, i) => point(nid, e.geometry[i]));
	if (t === "runway") (runwayWays[e.tags.ref] = runwayWays[e.tags.ref] || []).push(idx);
	for (let i = 1; i < idx.length; i++) {
		paths.push({ type: t === "runway" ? 2 : 1, width: parseFloat(e.tags.width) || (t === "runway" ? 60 : 23), a: idx[i - 1], b: idx[i],
			name: t === "runway" ? 0 : nameOf(e.tags.ref || ""), rwy: t === "runway" ? e.tags.ref : "" });
	}
});

// runway records: farthest two points of all pieces with the same ref
const rwy = [];
Object.keys(runwayWays).forEach((ref) => {
	const all = [].concat(...runwayWays[ref]).map((i) => pts[i]);
	let a = all[0], b = all[0], best = -1;
	all.forEach((p) => all.forEach((q) => { const d = (p.x - q.x) ** 2 + (p.y - q.y) ** 2; if (d > best) { best = d; a = p; b = q; } }));
	const ends = ref.split("/");      // e.g. 16L/34R: primary 16L
	let hdg = Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI;
	if (hdg < 0) hdg += 360;
	const pNum = parseInt(ends[0], 10);
	// primary end flies about pNum * 10 degrees: swap a/b when the heading is the other way
	if (Math.abs(((hdg - pNum * 10 + 540) % 360) - 180) > 90) { const t = a; a = b; b = t; hdg = (hdg + 180) % 360; }
	const c = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
	const des = (s) => ({ L: 1, R: 2, C: 3 }[s.replace(/\d+/, "")] || 0);
	rwy.push([REF.lat + c.y / KY, REF.lon + c.x / KX, Math.round(hdg * 100) / 100, Math.round(Math.sqrt(best)), 60,
		pNum, des(ends[0]), parseInt(ends[1], 10), des(ends[1])]);
});
const rwyPts = {};
paths.forEach((p) => { if (p.type === 2) { rwyPts[p.a] = 60; rwyPts[p.b] = 60; } });

// hold short points: on each taxi path that touches a runway point, ~75 m out
const add = [];
paths.forEach((p, k) => {
	if (p.type !== 1) return;
	[[p.a, p.b], [p.b, p.a]].forEach(([r, o]) => {
		if (rwyPts[r] === undefined || rwyPts[o] !== undefined) return;
		const R = pts[r], O = pts[o], L = Math.hypot(O.x - R.x, O.y - R.y);
		if (L < 20) return;
		const d = Math.min(L * 0.8, 75), h = pts.length;
		pts.push({ x: R.x + (O.x - R.x) / L * d, y: R.y + (O.y - R.y) / L * d, type: 2 });
		add.push({ k: k, r: r, o: o, h: h });
	});
});
add.forEach((x) => {
	const p = paths[x.k];
	if (p.cut) return;      // both ends on runways: keep it simple, one hold
	p.cut = true;
	paths.push(Object.assign({}, p, { a: x.r, b: x.h }));
	p.a = x.h; p.b = x.o;
});

const out = {
	icao: "RJTT", name: "Tokyo Haneda", lat: REF.lat, lon: REF.lon, alt: 6,
	rwy: rwy,
	// swapped axes on purpose (orientation 5 in taxi.js: x = BIAS_Z, y = -BIAS_X)
	pt: pts.map((p) => [p.type, 0, Math.round(-p.y * 10) / 10, Math.round(p.x * 10) / 10]),
	pk: [],
	pa: paths.map((p) => {
		const m = /^(\d+)([LRC]?)\/(\d+)([LRC]?)$/.exec(p.rwy || "");
		return [p.type, p.width, m ? parseInt(m[1], 10) : 0, m ? ({ L: 1, R: 2, C: 3 }[m[2]] || 0) : 0, p.a, p.b, p.name];
	}),
	nm: names,
};
fs.mkdirSync(path.join(__dirname, "test-data"), { recursive: true });
fs.writeFileSync(path.join(__dirname, "test-data", "airport-rjtt.json"), JSON.stringify(out));
console.log("points", out.pt.length, "paths", out.pa.length, "names", out.nm.length, "runways", out.rwy.length,
	"holds", out.pt.filter((p) => p[0] === 2).length, "bytes", JSON.stringify(out).length);
