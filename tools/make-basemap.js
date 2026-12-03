// Builds src/data/basemap.json (the MAP page background) from Natural Earth
// 1:50m data (public domain, https://www.naturalearthdata.com) in tools/naturalearth/:
//   ne_50m_land.geojson, ne_50m_lakes.geojson, ne_50m_admin_0_boundary_lines_land.geojson,
//   ne_50m_admin_0_countries.geojson (only names and label points are used),
//   ne_50m_populated_places_simple.geojson, ne_10m_airports.geojson (-> src/data/places.json)
// Download them from https://github.com/nvkelso/natural-earth-vector (geojson/).
//   node tools/make-basemap.js
// Run by hand when the data changes; build.ps1 uses the generated file.
//
// Output: { land: [poly], lakes: [poly], borders: [line], labels: [label] }
//   label = [name, lon, lat, minZoom * 10, labelRank, size]   (country names, ASCII;
//           size = extent of the country in 1/100 degree, east-west scaled by cos(lat))
//   poly = [bbox, ring, ring, ...]   (first ring outside, then holes)
//   line = [bbox, ring]
//   bbox = [west, south, east, north], ring = [lon0, lat0, dlon1, dlat1, ...]
// All numbers in 1/100 degree (about 0.6 nm), rings delta-encoded.
"use strict";
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const src = path.join(__dirname, "naturalearth");
const out = path.join(root, "src", "data", "basemap.json");
const TOL = 0.015;      // Douglas-Peucker tolerance in degrees (about 0.9 nm)
const Q = 100;          // 1/100 degree

function read(name) {
	const f = path.join(src, name + ".geojson");
	if (!fs.existsSync(f)) { console.error("missing " + f); process.exit(1); }
	return JSON.parse(fs.readFileSync(f, "utf8")).features || [];
}

// Douglas-Peucker on [lon, lat] points
function simplify(pts, tol) {
	if (pts.length <= 3) return pts;
	const keep = new Uint8Array(pts.length);
	keep[0] = keep[pts.length - 1] = 1;
	const stack = [[0, pts.length - 1]];
	while (stack.length) {
		const [a, b] = stack.pop();
		const ax = pts[a][0], ay = pts[a][1], bx = pts[b][0], by = pts[b][1];
		const dx = bx - ax, dy = by - ay, len2 = dx * dx + dy * dy;
		let best = -1, bestD = tol * tol;
		for (let i = a + 1; i < b; i++) {
			let t = len2 ? ((pts[i][0] - ax) * dx + (pts[i][1] - ay) * dy) / len2 : 0;
			t = Math.max(0, Math.min(1, t));
			const ex = ax + t * dx - pts[i][0], ey = ay + t * dy - pts[i][1];
			const d = ex * ex + ey * ey;
			if (d > bestD) { bestD = d; best = i; }
		}
		if (best >= 0) { keep[best] = 1; stack.push([a, best], [best, b]); }
	}
	return pts.filter((p, i) => keep[i]);
}

function encode(pts) {
	const r = [];
	let px = 0, py = 0;
	pts.forEach((p, i) => {
		const x = Math.round(p[0] * Q), y = Math.round(p[1] * Q);
		if (i > 0 && x === px && y === py) return;
		r.push(i === 0 ? x : x - px, i === 0 ? y : y - py);
		px = x; py = y;
	});
	return r;
}

function bbox(rings) {
	let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
	rings.forEach((pts) => pts.forEach((p) => {
		w = Math.min(w, p[0]); e = Math.max(e, p[0]); s = Math.min(s, p[1]); n = Math.max(n, p[1]);
	}));
	return [Math.floor(w * Q), Math.floor(s * Q), Math.ceil(e * Q), Math.ceil(n * Q)];
}

let points = 0;
function polys(features, minRing) {
	const res = [];
	features.forEach((f) => {
		const g = f.geometry;
		if (!g) return;
		const list = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
		list.forEach((poly) => {
			const rings = poly.map((r) => simplify(r, TOL)).filter((r) => r.length >= minRing);
			if (!rings.length) return;
			points += rings.reduce((n, r) => n + r.length, 0);
			res.push([bbox(rings)].concat(rings.map(encode)));
		});
	});
	return res;
}

function lines(features) {
	const res = [];
	features.forEach((f) => {
		const g = f.geometry;
		if (!g) return;
		const list = g.type === "LineString" ? [g.coordinates] : g.type === "MultiLineString" ? g.coordinates : [];
		list.forEach((l) => {
			const pts = simplify(l, TOL);
			if (pts.length < 2) return;
			points += pts.length;
			res.push([bbox([pts]), encode(pts)]);
		});
	});
	return res;
}

// country names in ASCII (the sim's fonts have no accents)
function asciiName(s) {
	return String(s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^ -~]/g, "");
}

function labels(features) {
	return features.map((f) => {
		const p = f.properties || {};
		const x = Number(p.LABEL_X), y = Number(p.LABEL_Y);
		if (!isFinite(x) || !isFinite(y)) return null;
		// extent of the main part around the label point (overseas parts would make it huge)
		let w = Infinity, s = Infinity, e = -Infinity, n = -Infinity;
		const g = f.geometry || {};
		const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : [];
		polys.forEach((poly) => {
			const ring = poly[0] || [];
			let pw = Infinity, ps = Infinity, pe = -Infinity, pn = -Infinity;
			ring.forEach((c) => { pw = Math.min(pw, c[0]); pe = Math.max(pe, c[0]); ps = Math.min(ps, c[1]); pn = Math.max(pn, c[1]); });
			if (x < pw - 0.5 || x > pe + 0.5 || y < ps - 0.5 || y > pn + 0.5) return;      // not the part with the label
			w = Math.min(w, pw); e = Math.max(e, pe); s = Math.min(s, ps); n = Math.max(n, pn);
		});
		const size = isFinite(w) ? Math.max((e - w) * Math.cos(y * Math.PI / 180), n - s) : 1;
		return [asciiName(p.NAME || p.NAME_EN), Math.round(x * Q), Math.round(y * Q),
			Math.round((Number(p.MIN_LABEL) || 5) * 10), Number(p.LABELRANK) || 9, Math.round(size * Q)];
	}).filter((l) => l && l[0]).sort((a, b) => a[4] - b[4] || a[3] - b[3]);
}

const data = {
	source: "Natural Earth 1:50m (public domain), simplified",
	land: polys(read("ne_50m_land"), 4),
	lakes: polys(read("ne_50m_lakes"), 4),
	borders: lines(read("ne_50m_admin_0_boundary_lines_land")),
	labels: labels(read("ne_50m_admin_0_countries")),
};
fs.mkdirSync(path.dirname(out), { recursive: true });
const json = JSON.stringify(data);
fs.writeFileSync(out, json);
console.log("basemap.json: " + data.land.length + " land, " + data.lakes.length + " lakes, " + data.borders.length +
	" borders, " + data.labels.length + " names, " + points + " points, " + Math.round(json.length / 1024) + " KB");

// ---- Cities and big airports -> src/data/places.json -------------------------------------
//   cities:   [name, lon, lat, minZoom * 10]      (Natural Earth min_zoom)
//   airports: [icao, lon, lat, minZoom * 10]      (minZoom = scalerank + 2.5: big hubs far out)
const placesOut = path.join(root, "src", "data", "places.json");
const cities = read("ne_50m_populated_places_simple").map((f) => {
	const p = f.properties || {};
	const x = Number(p.longitude), y = Number(p.latitude);
	if (!isFinite(x) || !isFinite(y)) return null;
	return [asciiName(p.nameascii || p.name), Math.round(x * Q), Math.round(y * Q), Math.round((Number(p.min_zoom) || 6) * 10), Number(p.labelrank) || 9];
}).filter((c) => c && c[0]).sort((a, b) => a[3] - b[3] || a[4] - b[4]).map((c) => c.slice(0, 4));
const airports = read("ne_10m_airports").map((f) => {
	const p = f.properties || {}, g = f.geometry || {};
	const icao = String(p.gps_code || "").toUpperCase();
	if (!/^[A-Z]{4}$/.test(icao) || g.type !== "Point") return null;
	return [icao, Math.round(g.coordinates[0] * Q), Math.round(g.coordinates[1] * Q), Math.round(((Number(p.scalerank) || 9) + 2.5) * 10)];
}).filter(Boolean).sort((a, b) => a[3] - b[3]);
const pj = JSON.stringify({ source: "Natural Earth 1:50m places, 1:10m airports (public domain)", cities: cities, airports: airports });
fs.writeFileSync(placesOut, pj);
console.log("places.json: " + cities.length + " cities, " + airports.length + " airports, " + Math.round(pj.length / 1024) + " KB");
