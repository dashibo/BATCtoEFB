// Design preview of a TAXI ROUTE page (not part of the package).
// Airport geometry here comes from tools/preview/fake-osm-rjtt.json (an
// OpenStreetMap sample of Tokyo Haneda) only to have realistic shapes for the
// mockup. The real app would get the same kind of data from the sim
// (SimConnect facility data: TAXI_POINT / TAXI_PATH / TAXI_NAME / RUNWAY).
// usage: node tools/preview/make-taxi-design.js  -> tools/preview/taxi-design.html
"use strict";
const fs = require("fs");
const path = require("path");

const osm = JSON.parse(fs.readFileSync(path.join(__dirname, "fake-osm-rjtt.json"), "utf8"));
const W = 1196, H = 470; // map box in px (tablet 1280 wide, 22 px padding each side)

// ---- graph ---------------------------------------------------------------
const C = { lat: 35.5490, lon: 139.7880 };
const KX = 111320 * Math.cos(C.lat * Math.PI / 180), KY = 110540;
function xy(lat, lon) { return [(lon - C.lon) * KX, (lat - C.lat) * KY]; } // metres, y north

const nodes = {}; // id -> {x,y,ways:[]}
const ways = [];
osm.elements.forEach((e) => {
	if (!e.geometry || !e.nodes) return;
	const t = e.tags.aeroway;
	if (t !== "taxiway" && t !== "runway") return;
	const w = { id: e.id, type: t, ref: e.tags.ref || "", width: parseFloat(e.tags.width) || (t === "runway" ? 60 : 23), pts: [] };
	e.nodes.forEach((nid, i) => {
		const g = e.geometry[i];
		if (!nodes[nid]) { const p = xy(g.lat, g.lon); nodes[nid] = { id: nid, x: p[0], y: p[1], ways: [] }; }
		nodes[nid].ways.push(w);
		w.pts.push(nid);
	});
	ways.push(w);
});
const adj = {};
function link(a, b, w) {
	const d = Math.hypot(nodes[a].x - nodes[b].x, nodes[a].y - nodes[b].y);
	(adj[a] = adj[a] || []).push({ to: b, d: d, w: w });
	(adj[b] = adj[b] || []).push({ to: a, d: d, w: w });
}
ways.forEach((w) => { if (w.type === "taxiway") for (let i = 1; i < w.pts.length; i++) link(w.pts[i - 1], w.pts[i], w); });

function nearest(lat, lon, filter) {
	const p = xy(lat, lon); let best = null, bd = 1e12;
	Object.keys(adj).forEach((id) => { const n = nodes[id]; if (filter && !filter(n)) return; const d = Math.hypot(n.x - p[0], n.y - p[1]); if (d < bd) { bd = d; best = id; } });
	return best;
}
function dijkstra(a, b) {
	const dist = {}, prev = {}, done = {}; dist[a] = 0; const open = [a];
	while (open.length) {
		open.sort((x, y) => dist[x] - dist[y]);
		const u = open.shift(); if (done[u]) continue; done[u] = true; if (u === b) break;
		(adj[u] || []).forEach((e) => {
			// unnamed taxiways cost more, like ATC prefers named ones
			const nd = dist[u] + e.d * (e.w.ref ? 1 : 3);
			if (dist[e.to] === undefined || nd < dist[e.to]) { dist[e.to] = nd; prev[e.to] = { from: u, w: e.w }; open.push(e.to); }
		});
	}
	if (dist[b] === undefined) return null;
	const out = []; let v = b;
	while (v !== a) { out.unshift({ node: v, w: prev[v].w }); v = prev[v].from; }
	out.unshift({ node: a, w: out.length ? out[0].w : null });
	return out;
}

// start: apron near terminal 1, goal: taxiway end at runway 34R (south end of 16L/34R)
const start = nearest(35.5515, 139.7838, (n) => n.ways.some((w) => w.ref));
const rwy34R = ways.filter((w) => w.type === "runway" && w.ref === "16L/34R");
const rwyNodes = {}; rwy34R.forEach((w) => w.pts.forEach((id) => { rwyNodes[id] = true; }));
const goal = nearest(35.5410, 139.8040, (n) => rwyNodes[n.id] && n.ways.some((w) => w.type === "taxiway"));
const route = dijkstra(start, goal) || [];
const via = [];
route.forEach((s) => { if (s.w && s.w.ref && via[via.length - 1] !== s.w.ref) via.push(s.w.ref); });
// runways crossed: route nodes shared with another runway
const crossed = [];
route.forEach((s) => nodes[s.node].ways.forEach((w) => { if (w.type === "runway" && w.ref !== "16L/34R") { const r = w.ref.split("/")[1] || w.ref; if (crossed.indexOf(w.ref) < 0) crossed.push(w.ref); } }));
let routeLen = 0;
for (let i = 1; i < route.length; i++) routeLen += Math.hypot(nodes[route[i].node].x - nodes[route[i - 1].node].x, nodes[route[i].node].y - nodes[route[i - 1].node].y);
console.log("nodes", Object.keys(nodes).length, "ways", ways.length, "route pts", route.length, "len m", Math.round(routeLen), "via", via.join(" "), "crossing", crossed.join(","));

// ---- view: fit the route ---------------------------------------------------
let minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
route.forEach((s) => { const n = nodes[s.node]; minx = Math.min(minx, n.x); maxx = Math.max(maxx, n.x); miny = Math.min(miny, n.y); maxy = Math.max(maxy, n.y); });
const pad = 260;
minx -= pad; maxx += pad; miny -= pad; maxy += pad;
const S = Math.min(W / (maxx - minx), H / (maxy - miny)); // px per metre
const cx = (minx + maxx) / 2, cy = (miny + maxy) / 2;
function px(n) { return [W / 2 + (n.x - cx) * S, H / 2 - (n.y - cy) * S]; }
const f = (v) => Math.round(v * 10) / 10;

// filled band along a polyline: one quad per segment + a disc at every joint
function band(pts, wpx) {
	let d = "";
	const r = wpx / 2;
	for (let i = 1; i < pts.length; i++) {
		const a = pts[i - 1], b = pts[i];
		const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 0.01) continue;
		const nx = -(b[1] - a[1]) / L * r, ny = (b[0] - a[0]) / L * r;
		d += "M" + f(a[0] + nx) + "," + f(a[1] + ny) + "L" + f(b[0] + nx) + "," + f(b[1] + ny) + "L" + f(b[0] - nx) + "," + f(b[1] - ny) + "L" + f(a[0] - nx) + "," + f(a[1] - ny) + "Z";
	}
	pts.forEach((p) => { d += disc(p, r); });
	return d;
}
function disc(p, r) { return "M" + f(p[0] - r) + "," + f(p[1]) + "a" + f(r) + "," + f(r) + " 0 1,0 " + f(2 * r) + ",0a" + f(r) + "," + f(r) + " 0 1,0 " + f(-2 * r) + ",0Z"; }
function inView(pts) { return pts.some((p) => p[0] > -200 && p[0] < W + 200 && p[1] > -200 && p[1] < H + 200); }

let svg = "";
// runways
let rd = "", rc = "";
ways.filter((w) => w.type === "runway").forEach((w) => {
	const pts = w.pts.map((id) => px(nodes[id])); if (!inView(pts)) return;
	rd += band(pts, Math.max(6, w.width * S));
	rc += band(pts, Math.max(1, 1.2 * S * 1.5)); // centre line (filled thin band)
});
// taxiways (all) and route
let td = "";
ways.filter((w) => w.type === "taxiway").forEach((w) => {
	const pts = w.pts.map((id) => px(nodes[id])); if (!inView(pts)) return;
	td += band(pts, Math.max(3, w.width * S * 0.9));
});
svg += '<path fill="#2c3238" d="' + td + '"/>';
svg += '<path fill="#454b52" d="' + rd + '"/>';
svg += '<path fill="#6a7078" d="' + rc + '"/>';

// hold short bars: on taxiways, where they meet a runway, about runway half width + 40 m out
let hd = "";
const holds = [];
Object.keys(nodes).forEach((id) => {
	const n = nodes[id];
	const rw = n.ways.find((w) => w.type === "runway"); if (!rw) return;
	n.ways.filter((w) => w.type === "taxiway").forEach((tw) => {
		const i = tw.pts.indexOf(Number(id)); if (i < 0) return;
		const j = i === 0 ? 1 : i === tw.pts.length - 1 ? i - 1 : -1; if (j < 0) return;
		const o = nodes[tw.pts[j]]; const L = Math.hypot(o.x - n.x, o.y - n.y); if (L < 1) return;
		const dist = Math.min(L * 0.9, rw.width / 2 + 45);
		const hx = n.x + (o.x - n.x) / L * dist, hy = n.y + (o.y - n.y) / L * dist;
		holds.push({ x: hx, y: hy, ux: (o.x - n.x) / L, uy: (o.y - n.y) / L, w: tw.width, rwy: rw.ref, tw: tw.ref, node: Number(id) });
	});
});
holds.forEach((h) => {
	const p = px(h), half = Math.max(4, h.w * S * 0.6), th = Math.max(2, 3.5 * S);
	if (p[0] < -20 || p[0] > W + 20 || p[1] < -20 || p[1] > H + 20) return;
	const nx = -h.uy, ny = h.ux; // perpendicular in metres (y north) -> screen y flips
	const a = [p[0] + nx * half, p[1] - ny * half], b = [p[0] - nx * half, p[1] + ny * half];
	hd += band([a, b], th);
});
svg += '<path fill="#e8c020" d="' + hd + '"/>';

// route: flown part grey, rest bright, arrows on top
const rp = route.map((s) => px(nodes[s.node]));
// the route ends at the hold short bar in front of the runway, not on it
const lastW = route.length ? route[route.length - 1].w : null;
const endHold = holds.find((h) => h.node === Number(goal) && (!lastW || h.tw === lastW.ref)) || holds.find((h) => h.node === Number(goal));
if (endHold) rp[rp.length - 1] = px(endHold);
// own aircraft about 12 % along the route
let acc = 0, at = 0.12 * routeLen, ai = 1, ac = rp[0], hdg = 0;
for (let i = 1; i < route.length; i++) {
	const a = nodes[route[i - 1].node], b = nodes[route[i].node], L = Math.hypot(b.x - a.x, b.y - a.y);
	if (acc + L >= at) { const k = (at - acc) / L; ac = px({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k }); ai = i; hdg = Math.atan2(b.x - a.x, b.y - a.y); break; }
	acc += L;
}
const done = rp.slice(0, ai).concat([ac]), todo = [ac].concat(rp.slice(ai));
const rw = Math.max(5, 9 * S);
svg += '<path fill="#5a6470" d="' + band(done, rw * 0.7) + '"/>';
svg += '<path fill="#1f6fd0" d="' + band(todo, rw + 4) + '"/>';
svg += '<path fill="#49a8ff" d="' + band(todo, rw) + '"/>';
// arrows every ~70 px
let ad = "", run = 0;
for (let i = 1; i < todo.length; i++) {
	const a = todo[i - 1], b = todo[i], L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 1) continue;
	const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
	for (let s = 70 - run; s < L; s += 70) {
		const c = [a[0] + ux * s, a[1] + uy * s], k = rw * 0.42;
		ad += "M" + f(c[0] + ux * k) + "," + f(c[1] + uy * k) + "L" + f(c[0] - ux * k - uy * k) + "," + f(c[1] - uy * k + ux * k) + "L" + f(c[0] - ux * k * 0.4) + "," + f(c[1] - uy * k * 0.4) + "L" + f(c[0] - ux * k + uy * k) + "," + f(c[1] - uy * k - ux * k) + "Z";
	}
	run = (run + L) % 70;
}
svg += '<path fill="#0c2a4a" d="' + ad + '"/>';
// goal: the hold short bar at the end gets a ring
const end = rp[rp.length - 1];
svg += '<path fill="#e8c020" fill-rule="evenodd" d="' + disc(end, 13) + disc(end, 9) + '"/>';

// aircraft shapes (filled, rotated by maths - no SVG transforms)
function plane(p, h, k, color, edge) {
	const P = [[0, -12], [1.6, -9], [1.6, -3], [11, 2], [11, 4], [1.6, 1.5], [1.4, 7], [4.5, 9.5], [4.5, 11], [0, 10], [-4.5, 11], [-4.5, 9.5], [-1.4, 7], [-1.6, 1.5], [-11, 4], [-11, 2], [-1.6, -3], [-1.6, -9]];
	const s = Math.sin(h), c = Math.cos(h);
	const pts = (kk) => P.map((q) => [p[0] + (q[0] * c - q[1] * s) * kk, p[1] + (q[0] * s + q[1] * c) * kk]);
	const path = (a) => "M" + a.map((q) => f(q[0]) + "," + f(q[1])).join("L") + "Z";
	return (edge ? '<path fill="' + edge + '" d="' + path(pts(k * 1.25)) + '"/>' : "") + '<path fill="' + color + '" d="' + path(pts(k)) + '"/>';
}
// AI traffic on the ground (BeyondATC feed: state Taxi / Parked)
const tfc = [];
[[35.5470, 139.7905, 1.9, "JAL517", "B788"], [35.5440, 139.7985, 2.6, "ANA23", "B772"], [35.5525, 139.7795, 0.3, "SKY811", "B738"]].forEach((t) => {
	const n = nodes[nearest(t[0], t[1], (q) => q.ways.some((w) => w.ref))]; const p = px(n);
	tfc.push({ p: p, cs: t[3], type: t[4] });
	svg += plane(p, t[2], 1.0, "#5aa8f0", "#0d2236");
});
svg += plane(ac, hdg, 1.35, "#ff9a2e", "#3a1d00");

// ---- labels (HTML on top of the SVG, like the MAP page) ---------------------
const labels = [];
const placed = [];
function free(x, y, w, h) { return !placed.some((b) => x < b[0] + b[2] && x + w > b[0] && y < b[1] + b[3] && y + h > b[1]); }
function addLabel(x, y, text, cls) {
	const w = text.length * 8 + 10, h = 18; const bx = x - w / 2, by = y - h / 2;
	if (bx < 2 || by < 2 || bx + w > W - 2 || by + h > H - 2 || !free(bx, by, w, h)) return false;
	placed.push([bx - 6, by - 4, w + 12, h + 8]);
	labels.push('<div class="tx-lbl ' + cls + '" style="left:' + Math.round(bx) + "px;top:" + Math.round(by) + 'px">' + text + "</div>");
	return true;
}
// runway designators at both ends
ways.filter((w) => w.type === "runway").forEach((w) => {
	const r = w.ref.split("/"); if (r.length !== 2) return;
	const a = px(nodes[w.pts[0]]), b = px(nodes[w.pts[w.pts.length - 1]]);
	const L = Math.hypot(b[0] - a[0], b[1] - a[1]); if (L < 120) return;
	const ux = (b[0] - a[0]) / L, uy = (b[1] - a[1]) / L;
	addLabel(a[0] + ux * 26, a[1] + uy * 26, r[0], "rwy");
	addLabel(b[0] - ux * 26, b[1] - uy * 26, r[1], "rwy");
});
// own aircraft and traffic first so names do not cover them
placed.push([ac[0] - 16, ac[1] - 16, 32, 32]);
tfc.forEach((t) => { placed.push([t.p[0] - 12, t.p[1] - 12, 24, 24]); addLabel(t.p[0], t.p[1] - 22, t.cs, "tfc"); });
// route names, then the other taxiway names
const onRoute = {}; via.forEach((v) => { onRoute[v] = true; });
const seen = {};
function nameWays(list, cls) {
	list.forEach((w) => {
		if (!w.ref || seen[w.ref + cls] > 2) return;
		const pts = w.pts.map((id) => px(nodes[id]));
		for (let i = Math.floor(pts.length / 2), tries = 0; tries < pts.length; tries++, i = (i + 1) % pts.length) {
			const q = pts[i];
			if (addLabel(q[0], q[1], w.ref, cls)) { seen[w.ref + cls] = (seen[w.ref + cls] || 0) + 1; break; }
		}
	});
}
const routeWays = []; route.forEach((s) => { if (s.w && routeWays.indexOf(s.w) < 0) routeWays.push(s.w); });
nameWays(routeWays.filter((w) => w.ref), "route");
nameWays(ways.filter((w) => w.type === "taxiway" && !onRoute[w.ref] && inView(w.pts.map((id) => px(nodes[id])))), "");

// ---- page --------------------------------------------------------------------
const holdRwy = "34R";
const viaHtml = via.map((v, i) => '<span class="tx-via' + (i === 0 ? " now" : i === 1 ? " next" : "") + '">' + v + "</span>").join("");
const left = Math.round(routeLen * 0.88);
function chip(w, t, v) { return '<div class="bx-chip" style="width:' + w + '%"><div class="bx-chipin"><div class="bx-chipt">' + t + '</div><div class="bx-chipv">' + v + "</div></div></div>"; }
const head = '<header class="bx-head"><div class="bx-titles"><div class="bx-title">BATC<span>to</span>EFB</div><div class="bx-subtitle"><span class="bx-dot on"></span>Connected - All Nippon 123</div></div>' +
	'<div class="bx-seg bx-pages"><button type="button">ATC</button><button type="button">Freq</button><button type="button">Map</button><button type="button" class="on">Taxi</button><button type="button">Setup</button></div>' +
	'<button type="button" class="bx-home"><svg viewBox="0 0 24 24"><path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"></path></svg><span>QUIT FLIGHT</span></button></header>';
const clr = '<div class="tx-clr"><span class="tx-clrk">ATC 12:41</span>All Nippon 123, taxi to holding point runway ' + holdRwy + " via " + via.join(", ") +
	(crossed.length ? ", cross runway " + crossed.map((c) => c.split("/")[0]).join(", ") : "") + ".</div>";
const chips = '<div class="bx-chips"><div class="bx-chiprow">' +
	chip(13, "TAXI TO", "RWY " + holdRwy) +
	chip(37, "VIA", viaHtml) +
	chip(20, "NEXT", "LEFT onto " + (via[1] || "-") + ' <span class="bx-dim">180 m</span>') +
	chip(15, "TO HOLD", (left / 1000).toFixed(1) + ' km <span class="bx-dim">5 min</span>') +
	chip(15, "GS", "14 kt") + "</div></div>";
const ctl = '<div class="bx-mapctl"><div class="bx-mapseg"><div class="bx-seg"><button type="button" class="on">Route</button><button type="button">Plane</button><button type="button">All</button></div></div>' +
	'<button type="button" class="bx-step">-</button><span class="bx-maprange">FIT</span><button type="button" class="bx-step">+</button>' +
	'<button type="button" class="bx-toggle">N UP</button>' +
	'<span class="bx-mapinfo">RJTT Tokyo Haneda - ' + ways.length + " taxi paths from the sim</span>" +
	'<button type="button" class="bx-mini">RELOAD</button></div>' +
	'<div class="bx-maplayers"><span class="bx-maplayk">SHOW</span>' +
	["ROUTE", "NAMES", "HOLD SHORT", "TRAFFIC", "GATES"].map((l, i) => '<button type="button" class="bx-layer' + (i < 4 ? " on" : "") + '">' + l + "</button>").join("") + "</div>";
const legend = '<div class="tx-legend"><span class="tx-lg own"></span>YOU<span class="tx-lg ai"></span>AI TRAFFIC<span class="tx-lg rt"></span>ROUTE<span class="tx-lg hs"></span>HOLD SHORT</div>';
const north = '<div class="bx-mapnorth">N</div>';
const box = '<div class="bx-mapbox tx-box" style="height:' + H + 'px"><svg class="bx-mapsvg" width="' + W + '" height="' + H + '" style="width:' + W + "px;height:" + H + 'px" viewBox="0 0 ' + W + " " + H + '">' + svg + "</svg>" +
	'<div class="bx-maplabels">' + labels.join("") + "</div>" + north + legend +
	'<div class="tx-src">Route: worked out by the app from the ATC taxi clearance</div></div>';

const css = `
.tx-clr { margin: 0 0 8px; padding: 6px 10px; background: var(--info); border-left: 3px solid var(--info-bar); color: #a8d8ff; font-weight: bold; font-size: .9em; }
.tx-clrk { color: var(--muted); font-weight: normal; margin-right: 10px; font-size: .85em; }
.tx-via { display: inline-block; padding: 0 6px; margin-right: 4px; border-radius: 3px; background: #2a3038; color: var(--text-hi); }
.tx-via.now { background: #1f6fd0; color: #fff; }
.tx-via.next { background: #24476e; color: #cfe6ff; }
.tx-box { position: relative; background: #15191d; }
.tx-lbl { position: absolute; height: 18px; line-height: 18px; padding: 0 5px; font-size: 12px; border-radius: 3px; background: rgba(20,24,28,.82); color: #9aa4ae; white-space: nowrap; }
.tx-lbl.route { background: #1f6fd0; color: #fff; font-weight: bold; }
.tx-lbl.rwy { background: #d8d8e0; color: #14181c; font-weight: bold; }
.tx-lbl.tfc { background: rgba(13,34,54,.9); color: #9fd0ff; }
.tx-legend { position: absolute; left: 10px; bottom: 8px; font-size: 11px; color: var(--muted); background: rgba(20,24,28,.8); padding: 3px 8px; border-radius: 3px; }
.tx-lg { display: inline-block; width: 10px; height: 10px; margin: 0 5px 0 10px; border-radius: 2px; vertical-align: -1px; }
.tx-lg.own { background: #ff9a2e; margin-left: 0; } .tx-lg.ai { background: #5aa8f0; } .tx-lg.rt { background: #49a8ff; height: 4px; vertical-align: 2px; width: 16px; } .tx-lg.hs { background: #e8c020; height: 4px; vertical-align: 2px; width: 14px; }
.tx-src { position: absolute; right: 10px; bottom: 8px; font-size: 11px; color: var(--muted); background: rgba(20,24,28,.8); padding: 3px 8px; border-radius: 3px; }
`;
const html = `<!DOCTYPE html>
<html><head><meta charset="utf-8"/><title>BATCtoEFB - TAXI ROUTE design</title>
<link rel="stylesheet" href="../../src/ui/Batc.css"/>
<link rel="stylesheet" href="../../src/efb/efb.css"/>
<style>
body { margin: 0; padding: 16px; background: #3a3f47; font-family: sans-serif; }
.label { color: #ccc; font-size: 12px; margin-bottom: 6px; }
.tablet { width: 1280px; height: 800px; border: 14px solid #111; border-radius: 22px; overflow: hidden; position: relative; }
.topbar { position: absolute; left: 0; top: 0; right: 0; height: 52px; background: rgba(20,24,28,.85); color: #889; font-size: 12px; padding: 8px 16px; box-sizing: border-box; z-index: 20; }
.dock { position: absolute; left: 0; bottom: 0; right: 0; height: 40px; background: rgba(11,13,16,.92); color: #889; font-size: 12px; text-align: center; line-height: 40px; z-index: 20; }
${css}
</style></head><body>
<div class="label">DESIGN PREVIEW - TAXI page (fake data: Tokyo Haneda, All Nippon 123 to runway ${holdRwy})</div>
<div class="tablet"><div class="topbar">EFB status bar</div><div class="bx-efb"><section id="efb"><div class="bx-main"><div class="bx-scroll">
${head}${clr}${chips}${ctl}${box}
</div></div></section></div><div class="dock">EFB app bar</div></div>
</body></html>`;
fs.writeFileSync(path.join(__dirname, "taxi-design.html"), html);
console.log("written taxi-design.html", html.length, "bytes");
