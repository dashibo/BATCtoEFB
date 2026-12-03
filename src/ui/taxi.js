// BATCtoEFB - TAXI page: airport layout, taxi route, drawing.
//
// The layout comes from the sim (modules/BatcAirport.wasm, SimConnect facility
// data, the same data BeyondATC draws its airport overlay from) over the CommBus.
// BeyondATC's own taxi route is not readable, so the route is worked out here
// from its taxi clearance ("TAXI TO RUNWAY" / "TAXI VIA" boxes) over the taxi
// network of the sim.
//
// Coherent GT rules as in map.js: filled shapes only (no strokes), no SVG
// transforms (rotation is done in the maths), labels are HTML on top.

import { esc } from "./proto.js";
import { simplify, ribbon, bar, diamond, ringPath, dart, planePath, svgOpen, clipBox, inBox, clippedRibbon } from "./draw.js";

var D2R = Math.PI / 180;
var M_LAT = 110540;     // metres per degree of latitude

// ---- CommBus link to the airport module -------------------------------------------------
// done(error, airport) once per get(icao).
//
// The app asks, the module answers every question with ONE message (module 1.3.0):
//   "BATCtoEFB_GetAirport" "ICAO"    -> "ICAO|0|<parts>|"            loaded, <parts> pieces wait
//                                       "ICAO|0|0|{..error..}"       not loaded
//   "BATCtoEFB_GetPart"    "ICAO|k"  -> "ICAO|k|<parts>|<piece>"     piece k (1 .. parts)
// So the next piece is only asked for when the one before has arrived. Nothing comes in
// bursts and nothing piles up: while the sim is paused the page gets no CommBus
// messages, they wait and are replayed all at once on unpause - which can freeze the
// sim when there are many (SDK, CommBus known issues).

var MAX_PARTS = 400;

export function AirportLink() {
	this.listener = null;
	this.module = "";          // module version once it answered a ping
	this.jobs = {};            // icao -> { cbs: [callbacks], at: time of the last step, n: parts, want: piece asked for, list: [pieces] }
	this.heard = {};           // icao -> time of an answer nobody waited for (any more)
}

AirportLink.prototype.bind = function () {
	var self = this;
	if (this.listener) return true;
	try {
		/* global RegisterCommBusListener, RegisterViewListener, Coherent */
		if (typeof RegisterCommBusListener === "function") this.listener = RegisterCommBusListener();
		else if (typeof RegisterViewListener === "function") this.listener = RegisterViewListener("JS_LISTENER_COMM_BUS");
		if (!this.listener) return false;
		this.listener.on("BATCtoEFB_Pong", function (v) { self.module = String(v || "?").replace(/[^ -~]/g, "") || "?"; });
		this.listener.on("BATCtoEFB_Airport", function (text) {
			// never let an error escape into the sim's message loop
			try { self.onPart(String(text || "")); } catch (e) { /* bad data: the request times out */ }
		});
		return true;
	} catch (e) {
		this.listener = null;
		return false;
	}
};

AirportLink.prototype.call = function (name, data) {
	try {
		var p = null;
		if (this.listener && typeof this.listener.callWasm === "function") p = this.listener.callWasm(name, data);
		else if (typeof Coherent !== "undefined") p = Coherent.call("COMM_BUS_WASM_CALLBACK", name, data);
		if (p && typeof p.catch === "function") p.catch(function () { /* no module */ });
	} catch (e) { /* no module */ }
};

AirportLink.prototype.ping = function () {
	if (this.bind()) this.call("BATCtoEFB_Ping", "");
};

// force: have the module read the airport from the sim again (RELOAD)
AirportLink.prototype.get = function (icao, done, force) {
	icao = String(icao || "").toUpperCase();
	if (!/^[A-Z0-9]{3,8}$/.test(icao)) { done("no airport"); return; }
	if (!this.bind()) { done("no CommBus"); return; }
	var job = this.jobs[icao];
	if (job) { job.cbs.push(done); return; }      // already asked: the answer goes to both
	this.jobs[icao] = { cbs: [done], at: Date.now(), n: 0, want: 0, list: [], restarts: 0 };
	this.call("BATCtoEFB_GetAirport", icao + (force ? "!" : ""));
};

// requests that made no step for ms get an error (the module is not installed / did not answer)
AirportLink.prototype.timeouts = function (ms) {
	var self = this, now = Date.now();
	Object.keys(this.jobs).forEach(function (icao) {
		if (now - self.jobs[icao].at > ms) self.finish(icao, self.module ? "no answer from the sim" : "the BATCtoEFB airport module does not answer");
	});
};

AirportLink.prototype.onPart = function (text) {
	var m = /^([A-Z0-9]{3,8})\|(\d+)\|(\d+)\|/.exec(text);
	if (!m) return;
	var icao = m[1], part = Number(m[2]), parts = Number(m[3]), rest = text.slice(m[0].length);
	var job = this.jobs[icao];
	if (!job) {
		// Not asked for (any more): an answer that waited while the sim was paused, or one
		// for another view of the tablet. Remembered, so the page may ask again at once.
		this.heard[icao] = Date.now();
		return;
	}
	if (parts > MAX_PARTS) { this.finish(icao, "bad data from the module"); return; }
	if (part === 0) {
		if (parts === 0) {
			// an error instead of the airport
			var err = null;
			try { err = JSON.parse(rest); } catch (e) { err = null; }
			var msg = String(err && err.error || "the module could not load the airport");
			// the module holds another airport by now (two views of the tablet): ask once more
			if (/not in memory/.test(msg) && job.restarts < 2) {
				job.restarts++; job.n = 0; job.want = 0; job.list = []; job.at = Date.now();
				this.call("BATCtoEFB_GetAirport", icao);
				return;
			}
			this.finish(icao, msg);
			return;
		}
		// "loaded": start fetching - but only once (a second header, replayed after a pause
		// or meant for another view, must not start a second chain of questions)
		if (job.want && job.n === parts) return;
		job.n = parts; job.list = []; job.want = 1; job.at = Date.now();
		this.call("BATCtoEFB_GetPart", icao + "|1");
		return;
	}
	if (job.want) {
		// exactly the piece that was asked for; anything else (a copy, a piece another view
		// asked for) is dropped WITHOUT a new question - else the questions would multiply
		if (parts !== job.n || part !== job.want) return;
		job.list[part - 1] = rest;
		job.at = Date.now();
		if (part < job.n) { job.want = part + 1; this.call("BATCtoEFB_GetPart", icao + "|" + job.want); return; }
	} else {
		// no header seen: a module that sends all pieces by itself (1.1.0), in any order
		if (!job.n) job.n = parts;
		if (parts !== job.n || part > job.n) return;
		job.list[part - 1] = rest;
		job.at = Date.now();
		for (var k = 0; k < job.n; k++) if (job.list[k] === undefined) return;
	}
	var raw = null;
	try { raw = JSON.parse(job.list.join("")); } catch (e2) { raw = null; }
	if (!raw) { this.finish(icao, "bad data from the module"); return; }
	if (raw.error) { this.finish(icao, String(raw.error)); return; }
	var ap = null;
	try { ap = buildAirport(raw); } catch (e3) { ap = null; }
	this.finish(icao, ap ? null : "bad data from the module", ap);
};

AirportLink.prototype.finish = function (icao, err, ap) {
	var job = this.jobs[icao];
	if (!job) return;
	delete this.jobs[icao];
	job.cbs.forEach(function (cb) {
		try { cb(err, ap); } catch (e) { /* the page's problem, not the link's */ }
	});
};

// ---- Airport model ------------------------------------------------------------------------
// x east, y north in metres from the airport reference point.

var DESIG = ["", "L", "R", "C", "W", "A", "B"];
var DIRS = { 37: "N", 38: "NE", 39: "E", 40: "SE", 41: "S", 42: "SW", 43: "W", 44: "NW" };

export function rwyName(num, des) {
	if (!num) return "";
	var n = DIRS[num] || (num < 10 ? "0" + num : String(num));
	return n + (DESIG[des] || "");
}

function toXY(ap, lat, lon) {
	return { x: (lon - ap.lon) * M_LAT * Math.cos(ap.lat * D2R), y: (lat - ap.lat) * M_LAT };
}
export function airportXY(ap, lat, lon) { return toXY(ap, lat, lon); }

function segDist(p, a, b) {
	var dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
	var t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
	var qx = a.x + dx * t - p.x, qy = a.y + dy * t - p.y;
	return Math.sqrt(qx * qx + qy * qy);
}

// the raw JSON of the module -> { icao, name, lat, lon, runways, nodes, edges, holds }
export function buildAirport(raw) {
	var ap = { icao: String(raw.icao || ""), name: String(raw.name || ""), lat: Number(raw.lat) || 0, lon: Number(raw.lon) || 0 };
	ap.runways = (raw.rwy || []).map(function (r) {
		var c = toXY(ap, r[0], r[1]), h = (Number(r[2]) || 0) * D2R, half = (Number(r[3]) || 0) / 2;
		var ux = Math.sin(h), uy = Math.cos(h);
		var p = rwyName(r[5], r[6]), s = rwyName(r[7], r[8]);
		return { id: p + (s ? "/" + s : ""), width: Number(r[4]) || 45, hdg: Number(r[2]) || 0, len: half * 2,
			// "a" is the threshold of the primary end (its traffic flies the heading), "b" of the secondary
			a: { x: c.x - ux * half, y: c.y - uy * half, id: p }, b: { x: c.x + ux * half, y: c.y + uy * half, id: s } };
	});
	var pts = raw.pt || [], pks = raw.pk || [], pas = raw.pa || [], names = raw.nm || [];
	// which way are BIAS_X / BIAS_Z? The SDK says "longitudinal / latitudinal axis"; pick the
	// reading that puts the runway paths onto the runways (checked once per airport)
	var orient = pickOrientation(ap, pts, pas);
	ap.orient = orient;
	var conv = function (bx, bz) { var o = ORIENT[orient]; return { x: o[0] * (o[2] ? bz : bx), y: o[1] * (o[2] ? bx : bz) }; };
	ap.nodes = pts.map(function (q) { var p = conv(Number(q[2]) || 0, Number(q[3]) || 0); p.type = Number(q[0]) || 0; return p; });
	var parkBase = ap.nodes.length;
	pks.forEach(function (q) {
		var p = conv(Number(q[5]) || 0, Number(q[6]) || 0), nm = Number(q[1]) || 0;
		p.type = -1; p.park = true; p.r = Number(q[4]) || 15;
		// "B2" for GATE_B 2 (names 12 - 37 are GATE_A - GATE_Z), else just the number
		p.label = (nm >= 12 && nm <= 37 ? String.fromCharCode(53 + nm) : "") + (Number(q[2]) || "");
		ap.nodes.push(p);
	});
	ap.edges = [];
	pas.forEach(function (q) {
		var type = Number(q[0]) || 0;
		if (type < 1 || type > 4) return;      // closed, vehicle, road, painted line: not for us
		var a = Number(q[4]), b = Number(q[5]);
		if (type === 3) b = parkBase + b;     // a parking path ends at a parking spot
		if (!ap.nodes[a] || !ap.nodes[b] || a === b) return;
		var name = type === 2 ? rwyName(q[2], q[3]) : type === 3 ? "" : String(names[Number(q[6])] || "").trim().toUpperCase();
		if (name === "0" || name === "NONE") name = "";
		var na = ap.nodes[a], nb = ap.nodes[b];
		ap.edges.push({ a: a, b: b, type: type, w: Number(q[1]) || (type === 2 ? 45 : 20), name: name,
			len: Math.sqrt((na.x - nb.x) * (na.x - nb.x) + (na.y - nb.y) * (na.y - nb.y)) });
	});
	ap.adj = ap.nodes.map(function () { return []; });
	ap.edges.forEach(function (e, i) { ap.adj[e.a].push(i); ap.adj[e.b].push(i); });
	ap.names = {};
	ap.edges.forEach(function (e) { if (e.name && e.type !== 2) ap.names[e.name] = true; });
	ap.holds = [];
	ap.nodes.forEach(function (n, i) { if (n.type === 2 || n.type === 4 || n.type === 5 || n.type === 6) ap.holds.push(i); });
	ap.chains = buildChains(ap);
	return ap;
}

// taxi paths joined into long lines: far fewer shapes to draw than one per path. A line
// goes on through a point with two paths, and straight on (within 40 degrees) through
// a junction. Lines have a fixed width on the map, so only the kind matters:
// taxiway (path types 1 and 4) or parking lane (3).
function buildChains(ap) {
	var used = [], chains = [];
	var lane = function (e) { return e.type === 3; };
	var nextOf = function (node, prev, isLane) {
		var list = ap.adj[node], n = ap.nodes[node], p = ap.nodes[prev];
		var ux = n.x - p.x, uy = n.y - p.y, ul = Math.sqrt(ux * ux + uy * uy) || 1;
		var best = -1, bestCos = -2, count = 0;
		for (var i = 0; i < list.length; i++) {
			var ej = list[i], e = ap.edges[ej];
			if (e.type === 2) continue;
			count++;
			if (used[ej] || lane(e) !== isLane) continue;
			var m = ap.nodes[e.a === node ? e.b : e.a];
			var vx = m.x - n.x, vy = m.y - n.y, vl = Math.sqrt(vx * vx + vy * vy) || 1;
			var cos = (ux * vx + uy * vy) / (ul * vl);
			if (cos > bestCos) { bestCos = cos; best = ej; }
		}
		// two paths meet here: always go on; a junction: only straight on
		return best >= 0 && (count === 2 || bestCos > 0.766) ? best : -1;
	};
	ap.edges.forEach(function (e, i) {
		if (used[i] || e.type === 2) return;
		used[i] = true;
		var nodes = [e.a, e.b], nx, isLane = lane(e);
		while ((nx = nextOf(nodes[nodes.length - 1], nodes[nodes.length - 2], isLane)) >= 0) {
			used[nx] = true;
			var oe = ap.edges[nx];
			nodes.push(oe.a === nodes[nodes.length - 1] ? oe.b : oe.a);
		}
		while ((nx = nextOf(nodes[0], nodes[1], isLane)) >= 0) {
			used[nx] = true;
			var ob = ap.edges[nx];
			nodes.unshift(ob.a === nodes[0] ? ob.b : ob.a);
		}
		chains.push({ nodes: nodes, type: isLane ? 3 : 1 });
	});
	return chains;
}

// [sign x, sign y, swap]
var ORIENT = [[1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0], [1, 1, 1], [1, -1, 1], [-1, 1, 1], [-1, -1, 1]];
export { ORIENT };

function pickOrientation(ap, pts, pas) {
	var rw = (ap.runways || []).filter(function (r) { return r.len > 0; });
	if (!rw.length || !pts.length) return 0;
	// points of runway paths (type 2); without them hold short points (near a runway)
	var idx = [];
	pas.forEach(function (q) { if (Number(q[0]) === 2) { idx.push(Number(q[4])); idx.push(Number(q[5])); } });
	var near = 60;
	if (!idx.length) { pts.forEach(function (q, i) { if (Number(q[0]) === 2 || Number(q[0]) === 4) idx.push(i); }); near = 200; }
	idx = idx.filter(function (i) { return pts[i]; }).slice(0, 400);
	if (!idx.length) return 0;
	var best = 0, bestScore = -1;
	ORIENT.forEach(function (o, k) {
		var hit = 0;
		idx.forEach(function (i) {
			var bx = Number(pts[i][2]) || 0, bz = Number(pts[i][3]) || 0;
			var p = { x: o[0] * (o[2] ? bz : bx), y: o[1] * (o[2] ? bx : bz) };
			var d = Math.min.apply(null, rw.map(function (r) { return segDist(p, r.a, r.b); }));
			if (d < near) hit++;
		});
		if (hit > bestScore) { bestScore = hit; best = k; }
	});
	return best;
}

// ---- Clearance -------------------------------------------------------------------------------

var PHON = { ALPHA: "A", ALFA: "A", BRAVO: "B", CHARLIE: "C", DELTA: "D", ECHO: "E", FOXTROT: "F", GOLF: "G", HOTEL: "H",
	INDIA: "I", JULIET: "J", JULIETT: "J", KILO: "K", LIMA: "L", MIKE: "M", NOVEMBER: "N", OSCAR: "O", PAPA: "P", QUEBEC: "Q",
	ROMEO: "R", SIERRA: "S", TANGO: "T", UNIFORM: "U", VICTOR: "V", WHISKEY: "W", WHISKY: "W", XRAY: "X", YANKEE: "Y", ZULU: "Z",
	ZERO: "0", ONE: "1", TWO: "2", THREE: "3", FOUR: "4", FIVE: "5", SIX: "6", SEVEN: "7", EIGHT: "8", NINE: "9", NINER: "9" };
// small words that are no taxiway names
var SKIP = { VIA: 1, TAXI: 1, TAXIWAY: 1, TAXIWAYS: 1, AND: 1, THEN: 1, TO: 1, ON: 1, ONTO: 1, THE: 1,
	OF: 1, AT: 1, IN: 1, IS: 1, BY: 1, IT: 1, AS: 1, UP: 1, NO: 1, OR: 1, IF: 1 };

// "Lima, Bravo 6" / "L, B6" / "M1 W H" -> ["L", "B6"]
export function parseVia(text) {
	var t = String(text || "").toUpperCase().replace(/X-RAY/g, "XRAY")
		// the list ends where something else begins
		.replace(/\b(?:HOLD(?:ING)?\s+SHORT|CROSS(?:ING)?|CONTACT|MONITOR|GIVE\s+WAY|TO\s+(?:THE\s+)?(?:STAND|GATE|PARKING|HOLDING|RUNWAY|RAMP|APRON))\b.*$/, "");
	// commas are kept as marks: a number belongs to the name before it only when no comma
	// stood between ("B 6" -> B6, "B, 12" not)
	var words = t.replace(/,/g, " , ").split(/[^A-Z0-9,]+/).filter(function (w) { return w.length > 0 && !SKIP[w]; });
	var out = [], comma = false;
	words.forEach(function (w) {
		if (w === ",") { comma = true; return; }
		var v = PHON[w] || w;
		var last = out.length - 1;
		// a number on its own belongs to the taxiway before it (B 6 -> B6, one digit spoken at a time)
		if (!comma && /^\d+$/.test(v) && last >= 0 && /^[A-Z]+\d*$/.test(out[last]) && (!/\d$/.test(out[last]) || /^[A-Z]+\d$/.test(out[last]) && PHON[w])) {
			out[last] += v;
			return;
		}
		comma = false;
		// a taxiway name: one or two letters with up to three digits, three letters only with
		// digits ("WAY" is a word, "HS1" a name), or a plain number
		if (/^[A-Z]{1,2}\d{0,3}$/.test(v) || /^[A-Z]{3}\d{1,2}$/.test(v) || /^\d{1,2}$/.test(v)) out.push(v);
	});
	return out;
}

// "RWY 34R" / "Runway 34 Right" / "34R" -> "34R" ("" when none)
export function parseRunway(text) {
	var t = String(text || "").toUpperCase().replace(/RIGHT/g, "R").replace(/LEFT/g, "L").replace(/CENTER|CENTRE/g, "C");
	Object.keys(PHON).forEach(function (k) { if (/^\d$/.test(PHON[k])) t = t.replace(new RegExp("\\b" + k + "\\b", "g"), PHON[k]); });
	t = t.replace(/(\d)\s+(?=\d)/g, "$1");
	// not a number glued to a taxiway name ("D1" is no runway 01)
	var m = /(?:^|[^0-9A-Z]|RWY)(\d{1,2})\s*([LRC])?\b/.exec(t);
	if (!m) return "";
	var n = Number(m[1]);
	if (n < 1 || n > 36) return "";
	return (n < 10 ? "0" + n : String(n)) + (m[2] || "");
}

// "Delta One" / "D1" / "365" / "Bravo Two" -> "D1" / "365" / "B2" (a name in words, no spaces)
function parseName(text) {
	var words = String(text || "").toUpperCase().split(/[^A-Z0-9]+/).filter(function (w) { return w; });
	var out = "";
	for (var i = 0; i < words.length; i++) {
		var v = PHON[words[i]] || words[i];
		if (/^[A-Z]$/.test(v) && /\d/.test(out)) break;      // "B2 C" - the name ended
		if (!/^[A-Z]{0,2}\d{0,4}$/.test(v)) break;
		out += v;
	}
	return /^[A-Z]{0,2}\d{0,4}$/.test(out) ? out : "";
}

// an ATC taxi clearance in words -> { rwy, via, hp, hold, gate }
//   rwy  the runway to taxi to ("taxi to holding point D1, runway 05")
//   hp   the named holding point of it ("D1"), "" when none
//   hold the runway to hold short of where the route ends ("taxi via V, P9, hold short of runway 34L")
//   gate the stand of an arrival ("taxi to stand B2 via ...")
// "Austrian 7 Kilo Echo, taxi to holding point runway 29 via Lima, Bravo." -> { rwy: "29", via: ["L", "B"] }
// A runway after "cross" is no target, and when ATC gives several "via" lists
// ("via L2 cross runway 34L, taxi to holding point D1, runway 05, via L2, A3, A") the longest is the route.
export function parseClearance(text) {
	var t = String(text || ""), rwy = "", hold = "", m;
	var re = /\brunway\s+/gi;
	while ((m = re.exec(t))) {
		var before = t.slice(Math.max(0, m.index - 28), m.index);
		// only the designator right behind the word ("05", "three four left"), so that a
		// second runway later in the sentence is still seen
		var r = parseRunway(t.slice(m.index + m[0].length, m.index + m[0].length + 26).split(/[,.;]|\b(?:via|hold|cross|taxi|contact|at|then|and)\b/i)[0]);
		if (!r) continue;
		if (/\bcross(?:ing)?\s*$/i.test(before)) continue;
		// the runway we come from is no target ("vacate runway 34L, taxi to stand ...")
		if (/\b(?:vacat\w*|exit\w*|leav\w*|clear\s+of|off)\s+(?:the\s+)?$/i.test(before)) continue;
		if (/\bhold(?:ing)?\s+short\s+(?:of\s+)?$/i.test(before)) { if (!hold) hold = r; continue; }
		if (!rwy) rwy = r;
	}
	var via = [], vre = /\bvia\s+(.+?)(?=[.;]|,?\s*hold(?:ing)?\s+(?:short|position)|,?\s*cross\b|,?\s*contact\b|,?\s*taxi\b|,?\s*runway\b|$)/gi;
	while ((m = vre.exec(t))) {
		var list = parseVia(m[1]);
		if (list.length >= via.length) via = list;
	}
	var hp = "", h = /\bholding\s+point\s+(?!runway\b)([a-z0-9 ]+?)\s*(?:,|\.|;|\brunway\b|\bvia\b|$)/i.exec(t);
	if (h) hp = parseName(h[1]);
	var gate = "", g = /\btaxi\s+(?:to\s+)?(?:the\s+)?(?:stand|gate|parking(?:\s+spot)?|spot)\s+([a-z0-9 ]+?)\s*(?:,|\.|;|\bvia\b|$)/i.exec(t);
	if (g) gate = parseName(g[1]);
	// "taxi to stand B2": an arrival - no runway to taxi to
	if (gate) { rwy = ""; hp = ""; }
	return { rwy: rwy, via: via, hp: hp, hold: hold, gate: gate };
}

// the runway (and its end) for "34R": { rwy, end, other }
export function findRunwayEnd(ap, id) {
	if (!ap || !id) return null;
	var hit = null;
	ap.runways.forEach(function (r) {
		if (hit) return;
		if (r.a.id === id) hit = { rwy: r, end: r.a, other: r.b };
		else if (r.b.id === id) hit = { rwy: r, end: r.b, other: r.a };
	});
	if (hit) return hit;
	// "34" for "34R"/"34L" when the clearance had no side
	var num = id.replace(/[LRC]$/, "");
	ap.runways.forEach(function (r) {
		if (hit) return;
		if (r.a.id.replace(/[LRC]$/, "") === num) hit = { rwy: r, end: r.a, other: r.b };
		else if (r.b.id.replace(/[LRC]$/, "") === num) hit = { rwy: r, end: r.b, other: r.a };
	});
	return hit;
}

// ---- Routing -------------------------------------------------------------------------------
// Dijkstra over (node, how many "via" taxiways are done). Edges of the next taxiway of the
// clearance are cheap, unnamed links and parking paths a bit dearer, anything else much
// dearer (so a route is still found when a name of the clearance is not in the scenery).

function Heap() { this.a = []; }
Heap.prototype.push = function (k, v) {
	var a = this.a, i = a.length;
	a.push([k, v]);
	while (i > 0) { var p = (i - 1) >> 1; if (a[p][0] <= a[i][0]) break; var t = a[p]; a[p] = a[i]; a[i] = t; i = p; }
};
Heap.prototype.pop = function () {
	var a = this.a, top = a[0], last = a.pop();
	if (a.length) {
		a[0] = last;
		var i = 0;
		for (;;) {
			var l = 2 * i + 1, r = l + 1, m = i;
			if (l < a.length && a[l][0] < a[m][0]) m = l;
			if (r < a.length && a[r][0] < a[m][0]) m = r;
			if (m === i) break;
			var t = a[m]; a[m] = a[i]; a[i] = t; i = m;
		}
	}
	return top;
};

export function nearestNode(ap, p, maxM) {
	var best = -1, bd = maxM || 1e9;
	ap.nodes.forEach(function (n, i) {
		if (!ap.adj[i].length) return;
		var d = Math.sqrt((n.x - p.x) * (n.x - p.x) + (n.y - p.y) * (n.y - p.y));
		if (d < bd) { bd = d; best = i; }
	});
	return best;
}

// hold short points of runway "re" (from findRunwayEnd) -> [{ node, extra }]
function goalsFor(ap, re) {
	var r = re.rwy, out = [];
	ap.holds.forEach(function (i) {
		var n = ap.nodes[i], d = segDist(n, r.a, r.b);
		if (d > r.width / 2 + 160) return;
		// prefer the holding points near the threshold the take-off starts from
		var toEnd = Math.sqrt((n.x - re.end.x) * (n.x - re.end.x) + (n.y - re.end.y) * (n.y - re.end.y));
		out.push({ node: i, extra: toEnd * 0.6 });
	});
	if (out.length) return out;
	// no hold short points in this scenery: the last taxi node next to the runway
	ap.edges.forEach(function (e) {
		if (e.type === 2) return;
		[e.a, e.b].forEach(function (i) {
			var n = ap.nodes[i];
			if (segDist(n, r.a, r.b) > r.width / 2 + 100) return;
			var toEnd = Math.sqrt((n.x - re.end.x) * (n.x - re.end.x) + (n.y - re.end.y) * (n.y - re.end.y));
			out.push({ node: i, extra: toEnd * 0.6 });
		});
	});
	return out;
}

// does a node touch a taxi path of that name?
function onTaxiway(ap, i, name) {
	var list = ap.adj[i];
	for (var k = 0; k < list.length; k++) if (ap.edges[list[k]].name === name && ap.edges[list[k]].type !== 2) return true;
	return false;
}

// where the route ends -> { re, goals, end } (end: what the route ends at, for the label)
//   hold: hold short of that runway, at the end of the last taxiway of the clearance
//   hp:   the named holding point ("D1") of the runway
//   rwy:  a holding point of the runway, near the threshold the take-off starts from
//   gate: the stand of an arrival
function routeGoals(ap, rwyId, opt, lastVia) {
	var goals = [], re = null, end = "";
	if (opt.hold) {
		re = findRunwayEnd(ap, opt.hold);
		if (re) {
			goalsFor(ap, re).forEach(function (g) {
				// the hold short line on the last taxiway of the clearance first
				goals.push({ node: g.node, extra: lastVia && onTaxiway(ap, g.node, lastVia) ? 0 : 300 });
			});
			end = re.rwy.id;
		}
		if (goals.length) return { re: re, goals: goals, end: end, kind: "hold" };
	}
	var kind = "";
	re = findRunwayEnd(ap, rwyId);
	if (re) {
		goals = goalsFor(ap, re);
		end = re.end.id;
		kind = "rwy";
		if (opt.hp && ap.names[opt.hp]) {
			var on = goals.filter(function (g) { return onTaxiway(ap, g.node, opt.hp); });
			if (on.length) goals = on.map(function (g) { return { node: g.node, extra: 0 }; });
		}
	} else if (opt.gate) {
		ap.nodes.forEach(function (n, i) {
			if (n.park && ap.adj[i].length && (n.label === opt.gate || n.label.replace(/^[A-Z]/, "") === opt.gate)) goals.push({ node: i, extra: n.label === opt.gate ? 0 : 50 });
		});
		if (goals.length) { end = opt.gate; kind = "gate"; }
	}
	return { re: re, goals: goals, end: end, kind: goals.length ? kind : "" };
}

// -> { nodes: [...], edges: [...], len, ok, missing: [names not in the scenery], goal } or null
// opt: { hp, hold, gate } from parseClearance
export function taxiRoute(ap, from, via, rwyId, opt) {
	if (!ap || !ap.nodes.length) return null;
	var start = nearestNode(ap, from, 400);
	if (start < 0) return null;
	opt = opt || {};
	via = (via || []).filter(function (v) { return v; });
	// "taxi to holding point D1 ... via R, D": D1 is the last taxiway too
	if (opt.hp && ap.names[opt.hp] && !opt.hold && via[via.length - 1] !== opt.hp) via = via.concat([opt.hp]);
	var missing = via.filter(function (v) { return !ap.names[v]; });
	var useVia = via.filter(function (v) { return ap.names[v]; });
	var G = routeGoals(ap, rwyId, opt, useVia[useVia.length - 1]);
	var re = G.re, goals = G.goals;
	var K = useVia.length, goalExtra = {};
	goals.forEach(function (g) { goalExtra[g.node] = Math.min(goalExtra[g.node] === undefined ? 1e9 : goalExtra[g.node], g.extra); });
	if (!goals.length && !K) return null;
	var key = function (n, k) { return n * (K + 1) + (k + 1); };
	var dist = {}, prev = {}, heap = new Heap();
	dist[key(start, -1)] = 0;
	heap.push(0, [start, -1]);
	var bestKey = null, bestCost = 1e18;
	while (heap.a.length) {
		var top = heap.pop(), cost = top[0], n = top[1][0], k = top[1][1], ck = key(n, k);
		if (cost > dist[ck] || cost >= bestCost) continue;
		// done: all via taxiways followed and at a goal (or, without a runway, at the end of the last one)
		if (k === K - 1 || K === 0) {
			if (goalExtra[n] !== undefined) {
				var total = cost + goalExtra[n];
				if (total < bestCost) { bestCost = total; bestKey = ck; }
			} else if (!goals.length && K && k === K - 1) {
				if (cost < bestCost) { bestCost = cost; bestKey = ck; }
			}
		}
		ap.adj[n].forEach(function (ei) {
			var e = ap.edges[ei], m = e.a === n ? e.b : e.a, nk = k, c;
			if (k >= 0 && e.name === useVia[k]) c = e.len;
			else if (k + 1 < K && e.name === useVia[k + 1]) { c = e.len; nk = k + 1; }
			else if (e.type === 3 || (!e.name && e.type !== 2)) c = e.len * (k < 0 ? 1.5 : 2);
			else if (e.type === 2) c = e.len * 6 + 40;           // on / across a runway: crossing yes, taxiing along it no
			else if (k < 0 && K) c = e.len * 4;                 // from the stand to the first taxiway of the clearance
			else c = e.len * 8 + 150;                            // a taxiway the clearance does not name
			var nkey = key(m, nk), nc = cost + c;
			if (dist[nkey] === undefined || nc < dist[nkey]) { dist[nkey] = nc; prev[nkey] = [ck, ei]; heap.push(nc, [m, nk]); }
		});
	}
	if (bestKey === null) return null;
	var edges = [], kk = bestKey;
	while (prev[kk]) { edges.unshift(prev[kk][1]); kk = prev[kk][0]; }
	var seq = [start];
	edges.forEach(function (ei) { var e = ap.edges[ei], last = seq[seq.length - 1]; seq.push(e.a === last ? e.b : e.a); });
	var len = 0;
	edges.forEach(function (ei) { len += ap.edges[ei].len; });
	var named = [];
	edges.forEach(function (ei) { var nm = ap.edges[ei].name; if (nm && ap.edges[ei].type !== 2 && named[named.length - 1] !== nm) named.push(nm); });
	var cum = [0];
	edges.forEach(function (ei, i) { cum.push(cum[i] + ap.edges[ei].len); });
	return { id: ++routeSeq, nodes: seq, edges: edges, len: len, cum: cum, ok: goals.length > 0, missing: missing, via: useVia, named: named,
		goal: seq[seq.length - 1], rwy: G.end, kind: G.kind, cross: findCrossings(ap, seq, cum, re ? re.rwy : null) };
}
var routeSeq = 0;

// runways the route crosses (not the one it goes to): where it gets onto one, and the
// hold short point before it (within 250 m back along the route; else the last point
// before the runway) -> [{ idx (in route.nodes), ids: ["16R", "34L"], name: "16R/34L" }]
function findCrossings(ap, seq, cum, target) {
	var out = [], onR = null;
	for (var i = 0; i < seq.length; i++) {
		var n = ap.nodes[seq[i]], hit = null;
		for (var k = 0; k < ap.runways.length; k++) {
			var r = ap.runways[k];
			if (r !== target && r.len > 0 && segDist(n, r.a, r.b) < r.width / 2 + 3) { hit = r; break; }
		}
		if (hit && hit !== onR && i > 0) {
			var hi = -1;
			for (var j = i - 1; j >= 0 && cum[i] - cum[j] < 250; j--) {
				var t = ap.nodes[seq[j]].type;
				if (t === 2 || t === 4 || t === 5 || t === 6) { hi = j; break; }
			}
			if (hi < 0) hi = i - 1;
			if (!out.length || out[out.length - 1].name !== hit.id) out.push({ idx: hi, ids: [hit.a.id, hit.b.id], name: hit.id });
		}
		onR = hit;
	}
	return out;
}

// is a crossing cleared? cleared = runway ids from "cross runway 34L" (also "34" without side)
function crossCleared(c, cleared) {
	for (var i = 0; i < cleared.length; i++) {
		var x = cleared[i];
		for (var k = 0; k < c.ids.length; k++) {
			var id = c.ids[k];
			if (id === x || (!/[LRC]$/.test(x) && id.replace(/[LRC]$/, "") === x)) return true;
		}
	}
	return false;
}

// where the route stops now: at the hold short point of the next runway crossing that
// is not cleared yet (BeyondATC shows the route so too), else at its end
// -> { idx, cross (or null), dist (m from the aircraft to there) }
export function routeStop(route, prog, cleared) {
	if (!route || route.nodes.length < 2) return null;
	var pos = 0;
	if (prog) pos = route.cum[prog.i] + (route.cum[prog.i + 1] - route.cum[prog.i]) * prog.t;
	var list = route.cross || [];
	for (var i = 0; i < list.length; i++) {
		var c = list[i];
		if (route.cum[c.idx] < pos - 15 || crossCleared(c, cleared || [])) continue;
		return { idx: c.idx, cross: c, dist: Math.max(0, route.cum[c.idx] - pos) };
	}
	var last = route.nodes.length - 1;
	return { idx: last, cross: null, dist: Math.max(0, route.cum[last] - pos) };
}

// "cross runway 34L" / "cross runways 16R and 22" in a text -> ["34L", "16R", "22"]
export function parseCrossings(text) {
	var out = [], re = /\bcross(?:ing)?\s+runways?\s+([^.;]+)/gi, m;
	while ((m = re.exec(String(text || "")))) {
		var list = m[1].split(/\b(?:hold|holding|contact|via|taxi|monitor|line up)\b/i)[0];
		var parts = list.split(/\s*(?:,|\band\b|\bthen\b)\s*/i);
		for (var i = 0; i < parts.length; i++) {
			var r = parseRunway(parts[i]);
			if (!r) break;      // the first word that is not a runway ends the list
			if (out.indexOf(r) < 0) out.push(r);
		}
	}
	return out;
}

// ---- Progress along the route ----------------------------------------------------------------
// -> { left (m to the end), off (m from the route), i (segment), next: { name, dist, turn } }
export function routeProgress(ap, route, p) {
	if (!route || route.nodes.length < 2) return null;
	var pts = route.nodes.map(function (i) { return ap.nodes[i]; });
	var bi = 0, bd = 1e12, bt = 0;
	for (var i = 0; i < pts.length - 1; i++) {
		var a = pts[i], b = pts[i + 1], dx = b.x - a.x, dy = b.y - a.y, l2 = dx * dx + dy * dy;
		var t = l2 ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / l2)) : 0;
		var qx = a.x + dx * t - p.x, qy = a.y + dy * t - p.y, d = qx * qx + qy * qy;
		if (d < bd) { bd = d; bi = i; bt = t; }
	}
	var segLen = function (k) { var a = pts[k], b = pts[k + 1]; return Math.sqrt((b.x - a.x) * (b.x - a.x) + (b.y - a.y) * (b.y - a.y)); };
	var left = segLen(bi) * (1 - bt);
	for (var j = bi + 1; j < pts.length - 1; j++) left += segLen(j);
	// next change of taxiway name ahead
	var cur = ap.edges[route.edges[bi]].name, run = segLen(bi) * (1 - bt), next = null;
	for (var k = bi + 1; k < route.edges.length; k++) {
		var e = ap.edges[route.edges[k]];
		if (e.name && e.name !== cur && e.type !== 3) {
			var A = pts[k - 1], B = pts[k], C = pts[k + 1];
			var cross = (B.x - A.x) * (C.y - B.y) - (B.y - A.y) * (C.x - B.x);
			var dot = (B.x - A.x) * (C.x - B.x) + (B.y - A.y) * (C.y - B.y);
			var ang = Math.abs(Math.atan2(cross, dot)) / D2R;
			next = { name: e.name, dist: run, turn: ang < 25 ? "" : cross > 0 ? "LEFT" : "RIGHT", rwy: e.type === 2 };
			break;
		}
		if (e.name) cur = e.name;
		run += segLen(k);
	}
	return { left: left, off: Math.sqrt(bd), i: bi, t: bt, next: next, cur: ap.edges[route.edges[bi]].name };
}

// ---- Drawing -------------------------------------------------------------------------------
// Simple on purpose (the sim, VR above all, pays for every shape): taxiways and the
// route are plain lines of a fixed width, traffic is an arrow head, and the picture
// is cut into three layers so that little changes per second:
//   bg  airport, route, names      built only when the view or the route changes (cached)
//   tf  traffic                    changes only when an aircraft moved
//   fg  flown part, own aircraft   small, every second

export var TAXI_RANGES = [150, 300, 600, 1200, 2500];      // half the map height in metres (PLANE view)

var COL = { taxi: "#4d5863", lane: "#333a42", rwy: "#3a4047", rwyLine: "#8a9098", gate: "#3f4856", hold: "#e8c020",
	route: "#49a8ff", after: "#2f5f92", done: "#6a7480", own: "#ff9a2e", ownEdge: "#3a1d00", tfc: "#5aa8f0", parked: "#4f7fa8" };
var MAX_NAMES = 70, MAX_TFC_LABELS = 30;

var bgCache = { key: "", html: "", placed: [] };
var planeView = { key: "", cx: 0, cy: 0, rot: 0 };      // where the PLANE view is centred now

// opts: { w, h, ap, route, prog, stop (index in route.nodes where to stop, -1 = end), stopLabel, me {x,y,hdg},
//         traffic [{x,y,hdg,cs,parked}], mode "route"|"plane"|"all"|"free", view (free: {cx,cy,mpp,rot}),
//         range, trackUp, layers { route, names, hold, traffic, gates } }
// -> { bg, tf, fg, view {cx, cy, mpp, rot, ox, oy} }
export function taxiMapHtml(o) {
	var ap = o.ap, w = o.w, h = o.h, L = o.layers || {};
	if (!ap || !w || !h) return { bg: "", tf: "", fg: "", view: null };
	var route = o.route && L.route !== false ? o.route : null, me = o.me;
	// view: centre and metres per px
	var cx, cy, mpp, rot = 0;
	var fit = function (list) {
		var minx = 1e9, maxx = -1e9, miny = 1e9, maxy = -1e9;
		list.forEach(function (p) { minx = Math.min(minx, p.x); maxx = Math.max(maxx, p.x); miny = Math.min(miny, p.y); maxy = Math.max(maxy, p.y); });
		cx = (minx + maxx) / 2; cy = (miny + maxy) / 2;
		mpp = Math.max((maxx - minx + 240) / w, (maxy - miny + 240) / h, 0.2);
	};
	if (o.mode === "free" && o.view) {
		cx = o.view.cx; cy = o.view.cy; mpp = o.view.mpp; rot = o.view.rot || 0;
	} else if (o.mode === "plane" && me) {
		// the view does not follow every second (the background would be built again each
		// time): it stays until the aircraft is 0.3 x range from its centre, and track up
		// turns only when the heading is more than 8 degrees off
		var rng = o.range || 600, pk = [ap.icao, rng, w, h, !!o.trackUp].join("|");
		var dxm = me.x - planeView.cx, dym = me.y - planeView.cy;
		var turn = Math.abs((((me.hdg || 0) - planeView.rot) % 360 + 540) % 360 - 180);
		if (planeView.key !== pk || Math.sqrt(dxm * dxm + dym * dym) > rng * 0.3 || (o.trackUp && turn > 8)) {
			planeView = { key: pk, cx: me.x, cy: me.y, rot: o.trackUp ? Math.round(me.hdg || 0) : 0 };
		}
		cx = planeView.cx; cy = planeView.cy; mpp = rng * 2 / h; rot = o.trackUp ? planeView.rot : 0;
	} else if (o.mode === "route" && route) {
		// the route only (not the aircraft: the view must not change while it taxies)
		fit(route.nodes.map(function (i) { return ap.nodes[i]; }));
	} else {
		// the whole airport: runways and every taxi point (not the aircraft: the view stays put)
		var all = ap.nodes.filter(function (n, i) { return ap.adj[i].length > 0; });
		ap.runways.forEach(function (r) { all.push(r.a); all.push(r.b); });
		fit(all);
	}
	var ra = -rot * D2R, rc = Math.cos(ra), rs = Math.sin(ra), ox = w / 2, oy = o.mode === "plane" && rot ? h * 0.62 : h / 2;
	var P = function (p) {
		var x = (p.x - cx) / mpp, y = (p.y - cy) / mpp;
		return { x: ox + x * rc - y * rs, y: oy - (x * rs + y * rc) };
	};
	var vis = function (q) { return q.x > -40 && q.x < w + 40 && q.y > -40 && q.y < h + 40; };
	// every line is cut to this frame: nothing far outside the picture reaches the sim
	var box = clipBox(w, h, 40);
	var m2px = function (m) { return m / mpp; };
	var open = svgOpen(w, h);
	var rp = route && route.nodes.length > 1 ? route.nodes.map(function (i) { return P(ap.nodes[i]); }) : null;
	var stop = rp ? (o.stop >= 0 && o.stop < rp.length ? o.stop : rp.length - 1) : -1;
	var close = m2px(30) > 8;       // zoomed in: parking lanes and spots are worth drawing

	var key = [ap.icao, ap.edges.length, Math.round(cx * 10), Math.round(cy * 10), mpp.toFixed(5), rot, w, h, oy,
		L.names !== false, L.hold !== false, L.gates !== false, route ? route.id : "-", stop, o.stopLabel || ""].join("|");
	if (bgCache.key !== key) {
		bgCache.key = key;
		var built = background();
		bgCache.html = built.html;
		bgCache.placed = built.placed;
	}

	function background() {
		var svg = "", labels = [], placed = [];
		// taxiways: one thin line each (joined paths); parking lanes only when zoomed in
		var td = "", pd = "";
		ap.chains.forEach(function (ch) {
			if (ch.type === 3 && (!close || L.gates === false)) return;
			var q = [], x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
			for (var i = 0; i < ch.nodes.length; i++) {
				var s = P(ap.nodes[ch.nodes[i]]);
				q.push(s);
				if (s.x < x0) x0 = s.x;
				if (s.x > x1) x1 = s.x;
				if (s.y < y0) y0 = s.y;
				if (s.y > y1) y1 = s.y;
			}
			if (x1 < -20 || x0 > w + 20 || y1 < -20 || y0 > h + 20) return;      // outside the view
			if (ch.type === 3) pd += clippedRibbon(q, 2, box, 3, 1);
			else td += clippedRibbon(q, 3, box, 3, 0.7);
		});
		if (pd) svg += '<path fill="' + COL.lane + '" d="' + pd + '"/>';
		// runways (from the runway records: always complete) with a centre line
		var rd = "", rcl = "";
		ap.runways.forEach(function (r) {
			// (not wider than 200 px: zoomed in far, a runway would be a wall of grey anyway)
			var a = P(r.a), b = P(r.b), rwpx = Math.max(5, Math.min(200, m2px(r.width)));
			rd += bar(a, b, rwpx, false, box);
			if (rwpx >= 8) rcl += bar(a, b, 1, false, box);
		});
		svg += '<path fill="' + COL.rwy + '" d="' + rd + '"/>';
		if (rcl) svg += '<path fill="' + COL.rwyLine + '" d="' + rcl + '"/>';
		svg += '<path fill="' + COL.taxi + '" d="' + td + '"/>';
		// parking spots
		if (L.gates !== false && close) {
			var gd = "";
			ap.nodes.forEach(function (n) { if (!n.park) return; var q = P(n); if (vis(q)) gd += diamond(q, 4); });
			if (gd) svg += '<path fill="' + COL.gate + '" d="' + gd + '"/>';
		}
		// hold short bars across the taxiway at every hold short point (also the "no draw"
		// ones: many sceneries mark the runway crossings so, BeyondATC shows them too)
		if (L.hold !== false) {
			var hd = "";
			ap.holds.forEach(function (i) {
				var n = ap.nodes[i], q = P(n);
				if (!vis(q)) return;
				var e = ap.edges[ap.adj[i][0]];
				if (!e) return;
				var o2 = P(ap.nodes[e.a === i ? e.b : e.a]), dx = o2.x - q.x, dy = o2.y - q.y, l = Math.sqrt(dx * dx + dy * dy) || 1;
				var half = Math.max(5, Math.min(12, m2px(e.w) * 0.6));
				hd += bar({ x: q.x - dy / l * half, y: q.y + dx / l * half }, { x: q.x + dy / l * half, y: q.y - dx / l * half }, 3);
			});
			if (hd) svg += '<path fill="' + COL.hold + '" d="' + hd + '"/>';
		}
		// route: one blue line up to the stop (hold short), the rest after it dim
		if (rp) {
			var after = rp.slice(stop);
			var dAfter = after.length > 1 ? clippedRibbon(after, 3, box, 2, 0.5) : "";
			if (dAfter) svg += '<path fill="' + COL.after + '" d="' + dAfter + '"/>';
			var dTodo = clippedRibbon(rp.slice(0, stop + 1), 5, box, 2, 0.5);
			if (dTodo) svg += '<path fill="' + COL.route + '" d="' + dTodo + '"/>';
			var end = rp[stop];
			if (vis(end)) {
				svg += '<path fill="' + COL.hold + '" fill-rule="evenodd" d="' + ringPath(end, 10, 3) + '"/>';
				placed.push([end.x - 14, end.y - 14, 28, 28]);
				if (o.stopLabel) addLabel(labels, placed, end.x, end.y - 26, o.stopLabel, "hold", w, h);
			}
		}
		// runway designators at the thresholds
		ap.runways.forEach(function (r) {
			var a = P(r.a), b = P(r.b), dx = b.x - a.x, dy = b.y - a.y, l = Math.sqrt(dx * dx + dy * dy);
			if (l < 80) return;
			var ux = dx / l, uy = dy / l;
			if (r.a.id) addLabel(labels, placed, a.x - ux * 16, a.y - uy * 16, r.a.id, "rwy", w, h);
			if (r.b.id) addLabel(labels, placed, b.x + ux * 16, b.y + uy * 16, r.b.id, "rwy", w, h);
		});
		// taxiway names: route names first, then the others (at most two of each)
		if (L.names !== false) {
			var onRoute = {}, seen = {};
			if (route) route.named.forEach(function (n) { onRoute[n] = true; });
			var nameAt = function (e, cls) {
				if (labels.length >= MAX_NAMES) return;
				var k = e.name + cls;
				if ((seen[k] || 0) >= 2) return;
				var a = P(ap.nodes[e.a]), b = P(ap.nodes[e.b]);
				if (Math.abs(a.x - b.x) + Math.abs(a.y - b.y) < 18) return;
				var m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
				if (!vis(m)) return;
				if (addLabel(labels, placed, m.x, m.y, e.name, cls, w, h)) seen[k] = (seen[k] || 0) + 1;
			};
			if (route) route.edges.forEach(function (ei) { var e = ap.edges[ei]; if (e.name && e.type !== 2) nameAt(e, "route"); });
			if (m2px(20) > 1.2) ap.edges.forEach(function (e) { if (e.name && e.type === 1 && !onRoute[e.name]) nameAt(e, ""); });
		}
		return { html: open + svg + '</svg><div class="bx-maplabels">' + labels.join("") + "</div>", placed: placed };
	}

	// traffic: arrow heads, all of one colour in one shape; callsigns for the nearest
	var tf = "";
	if (L.traffic !== false && o.traffic && o.traffic.length) {
		var mv = "", pk = "", tl = [], tplaced = bgCache.placed.slice(), list = [];
		o.traffic.forEach(function (t) {
			var q = P(t);
			if (!vis(q)) return;
			var dd = dart(q, ((t.hdg || 0) - rot) * D2R, 1);
			if (t.parked) pk += dd; else mv += dd;
			if (t.cs) list.push({ q: q, cs: t.cs, d: (t.parked ? 1e6 : 0) + (me ? Math.abs(t.x - me.x) + Math.abs(t.y - me.y) : 0) });
		});
		// moving ones first, then by distance from us
		list.sort(function (a, b) { return a.d - b.d; });
		for (var li = 0; li < list.length && tl.length < MAX_TFC_LABELS; li++) addLabel(tl, tplaced, list[li].q.x, list[li].q.y - 20, list[li].cs, "tfc", w, h);
		tf = open + (pk ? '<path fill="' + COL.parked + '" d="' + pk + '"/>' : "") + (mv ? '<path fill="' + COL.tfc + '" d="' + mv + '"/>' : "") +
			'</svg><div class="bx-maplabels">' + tl.join("") + "</div>";
	}

	// foreground: flown part of the route (covers the blue), own aircraft
	var svg = "";
	var pr = o.prog;
	if (rp && pr && me && pr.off < 80 && rp[pr.i + 1]) {
		var a = rp[pr.i], b = rp[pr.i + 1], cut = { x: a.x + (b.x - a.x) * pr.t, y: a.y + (b.y - a.y) * pr.t };
		var done = rp.slice(0, Math.min(pr.i, stop) + 1);
		if (pr.i < stop) done.push(cut);
		var dDone = done.length > 1 ? clippedRibbon(done, 7, box, 2, 0.5) : "";
		if (dDone) svg += '<path fill="' + COL.done + '" d="' + dDone + '"/>';
	}
	var mp = me ? P(me) : null;
	if (mp && inBox(mp, box)) {
		var mh = ((me.hdg || 0) - rot) * D2R;
		svg += '<path fill="' + COL.ownEdge + '" d="' + planePath(mp, mh, 1.7) + '"/><path fill="' + COL.own + '" d="' + planePath(mp, mh, 1.35) + '"/>';
	}
	return { bg: bgCache.html, tf: tf, fg: open + svg + "</svg>", view: { cx: cx, cy: cy, mpp: mpp, rot: rot, ox: ox, oy: oy } };
}

// a screen offset (dragging the map) -> the new view centre
export function panView(view, dX, dY) {
	var ra = -(view.rot || 0) * D2R, rc = Math.cos(ra), rs = Math.sin(ra);
	var dx = rc * dX + rs * -dY, dy = -rs * dX + rc * -dY;
	return { cx: view.cx - dx * view.mpp, cy: view.cy - dy * view.mpp, mpp: view.mpp, rot: view.rot || 0 };
}

function addLabel(labels, placed, x, y, text, cls, w, h) {
	var lw = text.length * 8 + 10, lh = 18, bx = x - lw / 2, by = y - lh / 2;
	if (bx < 2 || by < 2 || bx + lw > w - 2 || by + lh > h - 2) return false;
	for (var i = 0; i < placed.length; i++) {
		var b = placed[i];
		if (bx < b[0] + b[2] && bx + lw > b[0] && by < b[1] + b[3] && by + lh > b[1]) return false;
	}
	placed.push([bx - 6, by - 4, lw + 12, lh + 8]);
	labels.push('<div class="bx-txlbl' + (cls ? " " + cls : "") + '" style="left:' + Math.round(bx) + "px;top:" + Math.round(by) + 'px">' + esc(text) + "</div>");
	return true;
}
