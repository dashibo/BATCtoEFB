// Turns an airport file that BeyondATC caches from the sim
// (%USERPROFILE%\AppData\LocalLow\Skirmish Mode Games, Inc\BeyondATC\GeneratedAirports\XXXX.json)
// into the JSON our airport module sends, so the routing can be tested with real sim data.
// node tools/make-batc-airport.js <in.json> <out.json>
"use strict";
const fs = require("fs");
const [inF, outF] = process.argv.slice(2);
if (!inF || !outF) { console.log("usage: node tools/make-batc-airport.js <in.json> <out.json>"); process.exit(1); }
const j = JSON.parse(fs.readFileSync(inF, "utf8"));
const FT = 0.3048, D2R = Math.PI / 180;
const DES = { "": 0, L: 1, R: 2, C: 3 };
const num = (id) => { const m = /^(\d{1,2})([LRC]?)$/.exec(String(id || "")); return m ? [Number(m[1]), DES[m[2]]] : [0, 0]; };

// BeyondATC lists a runway once per direction: keep one of each pair
const seenRwy = {};
const rwy = j.runways.filter((r) => {
	const k = [r.runwayIdentifier, r.reverseRunwayIdentifier].sort().join("/");
	if (seenRwy[k]) return false;
	return (seenRwy[k] = true);
}).map((r) => {
	const la0 = r.latitudeStart, lo0 = r.longitudeStart, la1 = r.latitudeCenter, lo1 = r.longitudeCenter;
	const hdg = (Math.atan2((lo1 - lo0) * Math.cos(la1 * D2R), la1 - la0) / D2R + 360) % 360;
	const p = num(r.runwayIdentifier), s = num(r.reverseRunwayIdentifier);
	return [r.latitudeCenter, r.longitudeCenter, hdg, r.lengthFeet * FT, r.widthFeet * FT, p[0], p[1], s[0], s[1]];
});

// TAXI_PARKING NAME as the sim numbers it (0 NONE, 1 PARKING, 2 - 9 N_PARKING - NW_PARKING, 10 GATE, 11 DOCK, 12 - 37 GATE_A - GATE_Z)
const PARK = ["NONE", "PARKING", "N_PARKING", "NE_PARKING", "E_PARKING", "SE_PARKING", "S_PARKING", "SW_PARKING", "W_PARKING", "NW_PARKING", "GATE", "DOCK"];
function gateName(s) {
	s = String(s || "");
	if (PARK.indexOf(s) >= 0) return PARK.indexOf(s);
	const m = /^(?:GATE_)?([A-Z])$/.exec(s);
	return m ? 12 + m[1].charCodeAt(0) - 65 : 0;
}
// gates are points in BeyondATC's list; the module sends them as parkings
const pts = j.rawTaxiPoints, idx = {}, gateOf = {}, pk = [], pt = [];
const gateKey = (x, z) => x.toFixed(2) + "," + z.toFixed(2);
const gates = {};
j.gates.forEach((g) => { gates[gateKey(g.biasX, g.biasZ)] = g; });
pts.forEach((p) => {
	const g = p.pointType === 0 ? gates[gateKey(p.biasX, p.biasZ)] : null;
	if (g) { gateOf[p.guid] = pk.length; pk.push([g.gateType, gateName(g.gateName), g.gateNumber, g.heading, g.radius, g.biasX, g.biasZ]); return; }
	idx[p.guid] = pt.length;
	pt.push([p.pointType, p.orientation, p.biasX, p.biasZ]);
});
const nm = [""], nmIdx = { "": 0 };
const nameIndex = (n) => { if (!(n in nmIdx)) { nmIdx[n] = nm.length; nm.push(n); } return nmIdx[n]; };
const seen = {}, pa = [];
pts.forEach((p) => {
	p.connections.forEach((c) => {
		const ga = gateOf[p.guid], gb = gateOf[c.taxiPointGuid];
		let a = idx[p.guid], b = idx[c.taxiPointGuid], type = c.pathType;
		if (ga !== undefined || gb !== undefined) {
			// a parking path: from a taxi point to a parking
			if (ga !== undefined && gb !== undefined) return;
			type = 3;
			a = ga !== undefined ? b : a;
			b = ga !== undefined ? ga : gb;
			if (a === undefined) return;
		} else if (a === undefined || b === undefined) return;
		const k = type + ":" + (type === 3 ? a + ">" + b : Math.min(a, b) + "-" + Math.max(a, b));
		if (seen[k]) return;
		seen[k] = 1;
		// runway paths: BeyondATC keeps no runway number for them (the app only needs the type)
		pa.push({ type, w: c.widthFeet * FT, a, b, name: type === 3 || type === 2 ? 0 : nameIndex(String(c.icao || "").trim().toUpperCase()) });
	});
});
const raw = { icao: j.icaoId, name: j.name, lat: j.latitude, lon: j.longitude, alt: j.elevationFeet * FT, rwy, pt, pk,
	pa: pa.map((q) => [q.type, q.w, 0, 0, q.a, q.b, q.name || 0]), nm };
fs.writeFileSync(outF, JSON.stringify(raw));
const runwayPaths = pa.filter((q) => q.type === 2);
console.log(outF + ": " + rwy.length + " runways, " + pt.length + " points, " + pk.length + " parkings, " + pa.length + " paths (" + runwayPaths.length + " runway), " + nm.length + " names");
