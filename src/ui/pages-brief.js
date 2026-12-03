// BATCtoEFB - BRIEF page of the device page (BATCtoEFB Link): everything for the flight on one
// page, each card switched on or off with the buttons at the top (FILTER like the map):
//   FLIGHT     the SimBrief plan: callsign, aircraft, route, levels, times, fuel, weights, weather
//   TIMES      block off, take-off, landing, block on - seen in the sim; block and air time
//   STOPWATCH  start / stop / lap, and a countdown (1, 2, 3, 5, 10 minutes)
//   NOTES      a notepad (clearance, ATIS, QNH ...), kept on this device
//   LOG        the flights BATCtoEFB Link recorded: GPX / KML to download, REPLAY on the map

/* global XMLHttpRequest, document, GetStoredData, SetStoredData */

import { BatcUi, DEFAULTS, tip } from "./Batc.js";

Object.assign(DEFAULTS, { briefFlight: true, briefTimes: true, briefWatch: true, briefNotes: true, briefLog: true });

var NOTES_KEY = "BATCtoEFB_Notes";
var CARDS = [
	["briefFlight", "Flight", "The SimBrief plan: route, levels, times, fuel, weights, weather"],
	["briefTimes", "Times", "Block off, take-off, landing, block on - seen in the sim"],
	["briefWatch", "Stopwatch", "Stopwatch with laps and a countdown"],
	["briefNotes", "Notes", "A notepad for clearance, ATIS, QNH ... (kept on this device)"],
	["briefLog", "Log", "Your recorded flights: GPX / KML for other programs, replay on the map"],
];
var COUNTDOWNS = [1, 2, 3, 5, 10];

function esc(s) { return String(s === null || s === undefined ? "" : s).replace(/[&<>"]/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]; }); }
function thou(n) { var v = Number(n); return isFinite(v) ? String(Math.round(v)).replace(/\B(?=(\d{3})+(?!\d))/g, ",") : "-"; }
function two(n) { return ("0" + n).slice(-2); }
// unix seconds -> "14:05Z"
function hhmmZ(s) { if (!s) return "-"; var d = new Date(Number(s) * 1000); return two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + "Z"; }
// seconds -> "1:23"
function dur(s) { if (!(s >= 0)) return "-"; var m = Math.round(s / 60); return Math.floor(m / 60) + ":" + two(m % 60); }
// milliseconds -> "02:31.4"
function watch(ms) { var t = Math.max(0, ms) / 1000, m = Math.floor(t / 60); return two(m) + ":" + two(Math.floor(t % 60)) + "." + Math.floor((t * 10) % 10); }
function get(o, path) { var v = o; for (var i = 0; i < path.length && v; i++) v = v[path[i]]; return v === undefined || v === null || v === "" || typeof v === "object" ? null : v; }

BatcUi.prototype.briefPages = function () { return this.options.remote ? ["brief"] : []; };

BatcUi.prototype.briefInit = function () {
	if (this.briefReady) return;
	this.briefReady = true;
	var self = this;
	this.watch = { start: 0, acc: 0, laps: [], downEnd: 0, downFor: 0 };
	this.times = { off: 0, takeoff: 0, landing: 0, on: 0, slowSince: 0 };
	if (this.flights === undefined) this.flights = null;
	// the notepad: kept on every key (no redraw while typing: the window waits for the blur)
	this.root.addEventListener("input", function (e) {
		if (e.target && e.target.getAttribute && e.target.getAttribute("data-note") !== null) {
			try { if (typeof SetStoredData === "function") SetStoredData(NOTES_KEY, e.target.value); } catch (x) { /* private mode */ }
		}
	});
};

// once a second (all pages): the times of the flight from the sim
BatcUi.prototype.briefSample = function (s) {
	if (!s || s.zulu === null || s.zulu === undefined) return;
	var t = this.times, now = s.zulu;
	if (!t) return;
	if (s.onGround) {
		if (!t.off && s.gs > 3 && !t.takeoff) t.off = now;                        // rolling: off block
		if (t.landing && !t.on) {
			if (s.gs < 1) { if (!t.slowSince) t.slowSince = now; else if (now - t.slowSince >= 30) t.on = t.slowSince; }
			else t.slowSince = 0;
		}
		if (this.briefWasAir) t.landing = now;
	} else if (this.briefWasAir === false) {
		// a new take-off after a landing: a new flight
		if (t.landing) { t.off = t.off && t.on ? 0 : t.off; t.landing = 0; t.on = 0; }
		t.takeoff = now;
		if (!t.off) t.off = now;
	}
	this.briefWasAir = !s.onGround;
};

BatcUi.prototype.briefTick = function () {
	this.briefInit();
	if (this.readSimNow) this.briefSample(this.readSimNow());
	// countdown over: a flash (once)
	var w = this.watch;
	if (w.downEnd && Date.now() >= w.downEnd) { w.downEnd = 0; this.flash("Countdown " + w.downFor + " min: time is up"); }
	if (this.page === "brief") this.dirty();
};

BatcUi.prototype.briefAction = function (a, x) {
	var s = this.settings, w = this.watch;
	switch (a) {
		case "brief-card": if (s[x] !== undefined) { s[x] = !s[x]; this.save(); } return true;
		case "watch":
			if (x === "start") { if (!w.start) w.start = Date.now(); }
			else if (x === "stop") { if (w.start) { w.acc += Date.now() - w.start; w.start = 0; } }
			else if (x === "lap") { var now = w.acc + (w.start ? Date.now() - w.start : 0); if (now > 0) w.laps.unshift(now); w.laps = w.laps.slice(0, 6); }
			else if (x === "reset") { w.start = 0; w.acc = 0; w.laps = []; }
			return true;
		case "countdown":
			if (x === "off") { w.downEnd = 0; return true; }
			w.downFor = Number(x) || 1;
			w.downEnd = Date.now() + w.downFor * 60000;
			return true;
		case "notes-clear":
			try { if (typeof SetStoredData === "function") SetStoredData(NOTES_KEY, ""); } catch (e) { /* ignore */ }
			this.notesRev = (this.notesRev || 0) + 1;
			return true;
		case "times-reset": this.times = { off: 0, takeoff: 0, landing: 0, on: 0, slowSince: 0 }; return true;
		case "log-load": this.loadFlights(); return true;
		case "replay": this.startReplay(x); return true;
	}
	return false;
};

BatcUi.prototype.loadFlights = function () {
	if (typeof XMLHttpRequest === "undefined") return;
	var self = this, x = new XMLHttpRequest();
	this.flightsBusy = true;
	x.open("GET", "/api/flights", true);
	x.timeout = 15000;
	x.onreadystatechange = function () {
		if (x.readyState !== 4) return;
		self.flightsBusy = false;
		try { self.flights = JSON.parse(x.responseText); } catch (e) { self.flights = []; }
		if (!Array.isArray(self.flights)) self.flights = [];
		self.dirty();
	};
	try { x.send(); } catch (e) { this.flightsBusy = false; }
};

// ---- the page ------------------------------------------------------------------------------------
BatcUi.prototype.briefHtml = function () {
	this.briefInit();
	var st = this.settings, self = this;
	var h = '<div class="bx-briefbar"><span class="bx-maplayk">SHOW</span>' + CARDS.map(function (c) {
		return '<button type="button" class="bx-layer' + (st[c[0]] ? " on" : "") + '" data-a="brief-card" data-x="' + c[0] + '"' + tip(c[2]) + ">" + c[1] + "</button>";
	}).join("") + "</div>";
	h += '<div class="bx-briefgrid">';
	if (st.briefFlight) h += this.briefFlightHtml();
	if (st.briefTimes) h += this.briefTimesHtml();
	if (st.briefWatch) h += this.briefWatchHtml();
	if (st.briefNotes) h += this.briefNotesHtml();
	if (st.briefLog) h += this.briefLogHtml();
	if (!CARDS.some(function (c) { return st[c[0]]; })) h += '<div class="bx-card bx-dim">Everything is switched off - use the buttons above.</div>';
	return h + "</div>";
};

function card(title, body, wide) { return '<div class="bx-card bx-bcard' + (wide ? " wide" : "") + '"><div class="bx-label">' + title + "</div>" + body + "</div>"; }
// key / value rows; empty values left out (keep: shown as "-"); "" when nothing is left
function kv(rows, keep) {
	var r2 = rows.filter(function (r) { return keep || (r[1] !== null && r[1] !== undefined && r[1] !== "" && r[1] !== "-"); });
	if (!r2.length) return "";
	return '<div class="bx-kv">' + r2.map(function (r) {
		return '<span class="bx-k">' + esc(r[0]) + '</span><span class="bx-v">' + esc(r[1] === null || r[1] === undefined || r[1] === "" ? "-" : r[1]) + "</span>";
	}).join("") + "</div>";
}
function col(title, body) { return body ? '<div><div class="bx-bsub">' + title + "</div>" + body + "</div>" : ""; }

BatcUi.prototype.briefFlightHtml = function () {
	var d = this.ofpRaw, o = this.ofp;
	if (!d || !o) {
		return card("FLIGHT", '<div class="bx-dim">No SimBrief plan loaded.</div>' +
			'<div class="bx-actions"><button type="button" class="bx-btn blue" data-a="sb-load"' + tip("Load your latest SimBrief flight plan") + ">LOAD SIMBRIEF</button></div>", true);
	}
	var unit = String(get(d, ["params", "units"]) || "kgs").toUpperCase().replace("KGS", "KG").replace("LBS", "LB");
	var w = function (k1, k2) { var v = get(d, [k1, k2]); return v === null ? null : thou(v) + " " + unit; };
	var cs = get(d, ["atc", "callsign"]) || ((get(d, ["general", "icao_airline"]) || "") + (get(d, ["general", "flight_number"]) || ""));
	var ac = [get(d, ["aircraft", "icaotype"]) || get(d, ["aircraft", "icao_code"]), get(d, ["aircraft", "reg"])].filter(Boolean).join(" ");
	var fl = get(d, ["general", "initial_altitude"]);
	var head = '<div class="bx-bhead"><b>' + esc(o.origin.ident) + " - " + esc(o.dest.ident) + "</b>" + (cs ? " " + esc(cs) : "") + (ac ? ' <span class="bx-dim">' + esc(ac) + "</span>" : "") +
		'<button type="button" class="bx-mini" data-a="sb-load"' + tip("Load your latest SimBrief flight plan again") + ">RELOAD</button></div>";
	var route = get(d, ["general", "route"]);
	var plan = kv([
		["Cruise", fl ? "FL" + Math.round(Number(fl) / 100) : null], ["Cost index", get(d, ["general", "costindex"])],
		["Distance", get(d, ["general", "route_distance"]) ? thou(get(d, ["general", "route_distance"])) + " NM" : null],
		["Avg wind", get(d, ["general", "avg_wind_dir"]) !== null ? get(d, ["general", "avg_wind_dir"]) + "/" + get(d, ["general", "avg_wind_spd"]) + " (" + get(d, ["general", "avg_wind_comp"]) + ")" : null],
		["Dep runway", get(d, ["origin", "plan_rwy"])], ["Arr runway", get(d, ["destination", "plan_rwy"])],
		["Alternate", o.alternate ? o.alternate.ident + (get(d, ["alternate", "plan_rwy"]) ? " RWY " + get(d, ["alternate", "plan_rwy"]) : "") : null],
		["AIRAC", get(d, ["params", "airac"])],
	]);
	var times = kv([
		["Out", hhmmZ(get(d, ["times", "sched_out"]))], ["Off", hhmmZ(get(d, ["times", "sched_off"]))],
		["On", hhmmZ(get(d, ["times", "sched_on"]))], ["In", hhmmZ(get(d, ["times", "sched_in"]))],
		["Enroute", get(d, ["times", "est_time_enroute"]) ? dur(get(d, ["times", "est_time_enroute"])) : null],
		["Endurance", get(d, ["times", "endurance"]) ? dur(get(d, ["times", "endurance"])) : null],
	]);
	var fuel = kv([
		["Ramp", w("fuel", "plan_ramp")], ["Taxi", w("fuel", "taxi")], ["Trip", w("fuel", "enroute_burn")], ["Contingency", w("fuel", "contingency")],
		["Alternate", w("fuel", "alternate_burn")], ["Reserve", w("fuel", "reserve")], ["Extra", w("fuel", "extra")],
		["Min take-off", w("fuel", "min_takeoff")], ["Take-off", w("fuel", "plan_takeoff")], ["Landing", w("fuel", "plan_landing")],
	]);
	var weights = kv([
		["Passengers", get(d, ["weights", "pax_count"])], ["Payload", w("weights", "payload")],
		["ZFW", w("weights", "est_zfw")], ["Max ZFW", w("weights", "max_zfw")], ["TOW", w("weights", "est_tow")], ["Max TOW", w("weights", "max_tow")],
		["LDW", w("weights", "est_ldw")], ["Max LDW", w("weights", "max_ldw")],
	]);
	var wx = ["origin", "destination", "alternate"].map(function (k) {
		var m = get(d, [k, "metar"]), t = get(d, [k, "taf"]);
		if (!m && !t) return "";
		return '<div class="bx-bwx"><b>' + esc(get(d, [k, "icao_code"]) || "") + "</b> " + esc(m || "") + (t ? '<div class="bx-dim">' + esc(t) + "</div>" : "") + "</div>";
	}).join("");
	return card("FLIGHT", head + (route ? '<div class="bx-broute">' + esc(route) + "</div>" : "") +
		'<div class="bx-bcols">' + col("PLAN", plan) + col("TIMES (PLAN)", times) + col("FUEL", fuel) + col("WEIGHTS", weights) + "</div>" +
		(wx ? '<div class="bx-bsub">WEATHER (SIMBRIEF)</div>' + wx : ""), true);
};

BatcUi.prototype.briefTimesHtml = function () {
	var t = this.times;
	var block = t.off && t.on ? t.on - t.off : t.off && this.sim && this.sim.zulu ? this.sim.zulu - t.off : null;
	var air = t.takeoff && t.landing ? t.landing - t.takeoff : t.takeoff && this.sim && this.sim.zulu && !this.sim.onGround ? this.sim.zulu - t.takeoff : null;
	var z = function (s) { if (!s) return "-"; s = ((s % 86400) + 86400) % 86400; return two(Math.floor(s / 3600)) + ":" + two(Math.floor(s / 60) % 60) + "Z"; };
	return card("TIMES", kv([["Block off", z(t.off)], ["Take-off", z(t.takeoff)], ["Landing", z(t.landing)], ["Block on", z(t.on)],
		["Block time", block !== null ? dur(block) : "-"], ["Air time", air !== null ? dur(air) : "-"]], true) +
		'<div class="bx-dim bx-small">Seen in the sim while this page is open (UTC of the sim).</div>' +
		'<div class="bx-actions"><button type="button" class="bx-mini" data-a="times-reset"' + tip("Start the times again") + ">RESET</button></div>");
};

BatcUi.prototype.briefWatchHtml = function () {
	var w = this.watch, run = !!w.start, now = w.acc + (run ? Date.now() - w.start : 0);
	var down = w.downEnd ? Math.max(0, w.downEnd - Date.now()) : 0;
	return card("STOPWATCH", '<div class="bx-watch' + (run ? " run" : "") + '">' + watch(now) + "</div>" +
		'<div class="bx-actions">' +
		(run ? '<button type="button" class="bx-btn" data-a="watch" data-x="stop"' + tip("Stop the stopwatch") + ">STOP</button>"
			: '<button type="button" class="bx-btn blue" data-a="watch" data-x="start"' + tip("Start the stopwatch") + ">START</button>") +
		'<button type="button" class="bx-btn" data-a="watch" data-x="lap"' + tip("Note the time (lap)") + ">LAP</button>" +
		'<button type="button" class="bx-btn" data-a="watch" data-x="reset"' + tip("Stopwatch back to zero") + ">RESET</button></div>" +
		(w.laps.length ? '<div class="bx-laps">' + w.laps.map(function (l, i) { return "<span>" + (w.laps.length - i) + ". " + watch(l) + "</span>"; }).join("") + "</div>" : "") +
		'<div class="bx-bsub">COUNTDOWN' + (down ? ' <b class="bx-down">' + watch(down).slice(0, 5) + "</b>" : "") + "</div>" +
		'<div class="bx-actions">' + COUNTDOWNS.map(function (m) {
			return '<button type="button" class="bx-mini' + (w.downEnd && w.downFor === m ? " on" : "") + '" data-a="countdown" data-x="' + m + '"' + tip("Countdown " + m + " min (a holding leg, a timed approach ...)") + ">" + m + " MIN</button>";
		}).join("") + (w.downEnd ? '<button type="button" class="bx-mini" data-a="countdown" data-x="off"' + tip("Stop the countdown") + ">OFF</button>" : "") + "</div>");
};

BatcUi.prototype.briefNotesHtml = function () {
	var v = "";
	try { v = typeof GetStoredData === "function" ? GetStoredData(NOTES_KEY) || "" : ""; } catch (e) { v = ""; }
	return card("NOTES", '<textarea class="bx-notes" data-note="" data-rev="' + (this.notesRev || 0) + '" rows="7" placeholder="Clearance, ATIS, QNH, squawk, taxi ..." spellcheck="false">' + esc(v) + "</textarea>" +
		'<div class="bx-actions"><button type="button" class="bx-mini" data-a="notes-clear"' + tip("Clear the notepad") + ">CLEAR</button></div>");
};

BatcUi.prototype.briefLogHtml = function () {
	if (!this.flights && !this.flightsBusy) this.loadFlights();
	var list = this.flights || [];
	var rows = list.slice(0, 15).map(function (f) {
		var d = new Date(f.start * 1000);
		var when = d.getUTCFullYear() + "-" + two(d.getUTCMonth() + 1) + "-" + two(d.getUTCDate()) + " " + two(d.getUTCHours()) + ":" + two(d.getUTCMinutes()) + "Z";
		var name = (f.from || f.to ? (f.from || "?") + " - " + (f.to || "?") : "Flight");
		return '<div class="bx-logrow"><span class="bx-lname"><b>' + esc(name) + "</b> " + esc(when) + '</span><span class="bx-dim">' + dur(f.end - f.start) + " - " + thou(f.nm) + " NM</span>" +
			'<a class="bx-mini" href="/api/flights/' + esc(f.id) + '.gpx" download="BATCtoEFB-' + esc(f.id) + '.gpx"' + tip("Download the track as GPX (LittleNavMap, Garmin, ...)") + ">GPX</a>" +
			'<a class="bx-mini" href="/api/flights/' + esc(f.id) + '.kml" download="BATCtoEFB-' + esc(f.id) + '.kml"' + tip("Download the track as KML (Google Earth, 3D)") + ">KML</a>" +
			'<button type="button" class="bx-mini" data-a="replay" data-x="' + esc(f.id) + '"' + tip("Replay this flight on the map") + ">REPLAY</button></div>";
	}).join("");
	return card("LOG", (rows || '<div class="bx-dim">' + (this.flightsBusy ? "Loading ..." : "No flights recorded yet. BATCtoEFB Link records every flight by itself.") + "</div>") +
		'<div class="bx-actions"><button type="button" class="bx-mini" data-a="log-load"' + tip("Read the list again") + ">REFRESH</button></div>", true);
};

// ---- replay of a recorded flight on the map ------------------------------------------------------
BatcUi.prototype.startReplay = function (id) {
	var self = this, x = new XMLHttpRequest();
	x.open("GET", "/api/flights/" + encodeURIComponent(id) + ".json", true);
	x.timeout = 20000;
	x.onreadystatechange = function () {
		if (x.readyState !== 4) return;
		var d = null;
		try { d = JSON.parse(x.responseText); } catch (e) { d = null; }
		if (!d || !d.pts || d.pts.length < 2) { self.flash("This flight cannot be read.", true); return; }
		self.replay = { id: id, name: (d.from || "?") + " - " + (d.to || "?"), pts: d.pts, i: 0, playing: true, speed: 10 };
		self.trail = [];
		self.action("page", "map");
		self.mapMode = "plane";
		self.render();
	};
	try { x.send(); } catch (e) { this.flash("This flight cannot be read.", true); }
};

// the replayed aircraft (as the sim gives it) - and one step on (called once a second)
BatcUi.prototype.replayStep = function () {
	var r = this.replay;
	if (!r) return null;
	var p = r.pts[Math.min(r.i, r.pts.length - 1)];
	if (r.playing) {
		r.i = Math.min(r.pts.length - 1, r.i + Math.max(1, Math.round(r.speed / 5)));        // a point = 5 s
		if (r.i >= r.pts.length - 1) r.playing = false;
	}
	this.trail = r.pts.slice(0, r.i + 1).filter(function (q, k) { return k % 2 === 0 && !q[6]; }).map(function (q) { return { lat: q[1], lon: q[2] }; });
	return { lat: p[1], lon: p[2], alt: p[3], gs: p[4], hdg: p[5], trk: p[5], vs: 0, onGround: !!p[6], zulu: p[0] % 86400, windDir: null, windKt: null, fuelLb: null, flowPph: null, replay: true };
};

BatcUi.prototype.replayAction = function (a, x) {
	var r = this.replay;
	if (!r) return false;
	if (a === "rp-play") { if (r.i >= r.pts.length - 1) r.i = 0; r.playing = !r.playing; return true; }
	if (a === "rp-speed") { r.speed = Number(x) || 10; return true; }
	if (a === "rp-seek") { r.i = Math.max(0, Math.min(r.pts.length - 1, Math.round((Number(x) || 0) / 100 * (r.pts.length - 1)))); return true; }
	if (a === "rp-close") { this.replay = null; this.trail = []; return true; }
	return false;
};

BatcUi.prototype.replayHtml = function () {
	var r = this.replay;
	if (!r) return "";
	var p = r.pts[Math.min(r.i, r.pts.length - 1)], pct = Math.round(r.i / (r.pts.length - 1) * 100);
	var steps = [0, 10, 25, 50, 75, 90, 100];
	return '<div class="bx-replay"><b>REPLAY</b> ' + esc(r.name) + " " + hhmmZ(p[0]) + " - " + thou(p[3]) + " ft " + thou(p[4]) + " kt" +
		'<button type="button" class="bx-mini" data-a="rp-play"' + tip(r.playing ? "Pause" : "Play") + ">" + (r.playing ? "PAUSE" : "PLAY") + "</button>" +
		[1, 10, 60].map(function (s) { return '<button type="button" class="bx-mini' + (r.speed === s ? " on" : "") + '" data-a="rp-speed" data-x="' + s + '"' + tip("Speed x" + s) + ">x" + s + "</button>"; }).join("") +
		'<span class="bx-rpseek">' + steps.map(function (s) {
			return '<button type="button" class="bx-rpdot' + (Math.abs(pct - s) < 6 ? " on" : "") + '" data-a="rp-seek" data-x="' + s + '"' + tip("Jump to " + s + " %") + "></button>";
		}).join("") + "</span>" + pct + " %" +
		'<button type="button" class="bx-mini" data-a="rp-close"' + tip("End the replay: back to the live aircraft") + ">CLOSE</button></div>";
};
