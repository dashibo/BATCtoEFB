// BATCtoEFB - MAP and TAXI pages (moving map with the SimBrief route and traffic, airport map
// with the taxi route), with SimBrief, METAR and BeyondATC's traffic feed. A module of its own:
//   import { BatcUi } from "./Batc.js"; import "./pages-maps.js";   -> the window has MAP and TAXI
// The EFB app does not load it (MAP / TAXI live in BATCtoEFB Link, on phones and tablets);
// the device page of BATCtoEFB Link does.
//
// Hooks the core (Batc.js) calls when this module is loaded: mapsInit, mapsStart, mapsShown,
// mapsHidden, mapsWipe, mapsPage, mapsAction, mapsTick, mapsPages, mapsSkeleton, mapsRegions,
// mapsLayout, mapsWheel, mapsHook, mapsEndDrag.
// Options of the window used here: readSim (function -> aircraft data, instead of SimVars),
// feed (object like BatcLink for the traffic feed), airportLink, simbriefUrl, metarUrl.

import { BatcUi, DEFAULTS, FONT_PX, seg, tip, toggle, statusBox, insideClass } from "./Batc.js";
import { GLIDE_RATIOS } from "./maps-tools.js";
import "./pages-brief.js";
import { ascii, esc, attr, thousands } from "./proto.js";
import { distNm, windComponents, routeProgress, hhmm, zulu, simbriefUrl, parseOfp } from "./geo.js";
import { readSim, readTraffic, parseFeedTraffic, parseFeedGround, mapHtml, profileHtml, aheadProfileHtml, RANGES } from "./map.js";
import { AirportLink, airportXY, nearestNode, parseVia, parseRunway, parseClearance, parseCrossings, taxiRoute, routeProgress as taxiProgress,
	routeStop, taxiMapHtml, panView, TAXI_RANGES } from "./taxi.js";
import { BatcLink } from "./link.js";

/* global Coherent */

Object.assign(DEFAULTS, { simbriefId: "", mapTraffic: true,
	mapTrail: true, mapTod: true, mapAtc: true, mapPlan: true, mapPlaces: true, mapMetar: true, mapProfile: true, mapTrackUp: false,
	mapVfr: false, mapTerrain: false,       // device page only (options.charts): VFR chart, terrain,
	mapIfrHi: false, mapIfrLo: false,       // IFR high / low (navigation data of the sim)
	// device page: the FILTER column (what the map shows in detail)
	mapFilter: true, mapRoute: true, mapRouteNames: true,
	mapVfrOver: true, mapVfrTint: true, mapRelief: true, mapVfrDetail: "N",
	mapIfrAwy: true, mapIfrAwyNames: true, mapIfrVor: true, mapIfrNdb: true, mapIfrFix: true, mapIfrFixNames: true,
	mapObst: false, obstWind: true, obstPower: true, obstCable: true, obstMast: true,
	mapApt: true, mapHeli: false, mapWxDots: false, mapRadar: false, mapWind: true,
	mapGlide: false, mapGlideRatio: 12, mapNearest: false, mapNearHeli: false, mapNearMin: 0,
	mapTcas: true, mapTfcList: false, mapTap: true,
	taxiRoute: true, taxiNames: true, taxiHold: true, taxiTraffic: true, taxiGates: true, taxiTrackUp: false });
// TAXI page: SHOW switches
var TAXI_LAYERS = [["taxiRoute", "ROUTE", "Your taxi route, worked out from the taxi clearance of BeyondATC"],
	["taxiNames", "NAMES", "Names of the taxiways"], ["taxiHold", "HOLD SHORT", "Hold short lines in front of the runways"],
	["taxiTraffic", "TRAFFIC", "Aircraft of BeyondATC on the ground, parked and taxiing"], ["taxiGates", "GATES", "Parking spots and their lanes"]];

// ---- Hooks ------------------------------------------------------------------------------------

BatcUi.prototype.mapsInit = function () {
	var self = this;
	this.ofp = null;            // SimBrief plan (MAP page)
	this.sbInfo = "";
	this.sbBusy = false;
	this.sim = null;            // aircraft data, read once a second while MAP / TAXI is open
	this.mapMode = "plane";     // "plane" (follow the aircraft) or "route" (whole route)
	this.mapRange = 40;
	this.mapW = 0;
	this.mapH = 0;
	this.trail = [];            // flown track (MAP page)
	this.takeoffZulu = null;    // UTC seconds of the take-off seen by the app
	this.wasOnGround = null;
	this.metars = [];           // [{ role, icao, text }] (MAP page)
	this.metarAt = 0;
	this.metarKey = "";
	this.metarBusy = false;
	this.traffic = null;        // AI aircraft (MAP page), null = no answer
	this.trafficTried = false;
	// BeyondATC's traffic feed (what its Traffic Map shows): only while MAP / TAXI is open
	this.feed = this.options.feed || new BatcLink({ port: this.options.feedPort || 41717, ping: false });
	this.feed.onMessage = function (text) { self.onFeed(text); };
	this.feedTraffic = null;
	this.feedAt = 0;
	this.feedGround = null;     // the feed's aircraft on the ground (TAXI page)
	this.trafficSource = "";
	// TAXI page: airport layout from the sim
	this.apLink = this.options.airportLink || new AirportLink();
	this.airports = {};         // icao -> { ap, err, at, busy }
	this.taxi = { ap: null, route: null, key: "", prog: null, me: null, clr: null, list: [] };
	this.taxiMode = "route";    // "route", "plane" or "all"
	this.taxiRange = 600;       // PLANE view: half the map height in metres
};

// the aircraft now: from the window's options (a device page) or the sim's SimVars
BatcUi.prototype.readSimNow = function () {
	return this.options.readSim ? this.options.readSim() : readSim();
};

BatcUi.prototype.mapsPages = function () { return ["map", "taxi"]; };

BatcUi.prototype.mapsStart = function () {
	if (this.settings.simbriefId || this.options.simbriefUrl) this.loadSimBrief(true);
};

BatcUi.prototype.mapsShown = function () {
	if (this.page === "map") { this.sim = this.readSimNow(); this.pollMetar(false); }
	if (this.page === "taxi") { this.sim = this.readSimNow(); this.apPingN = 0; this.apPingAt = 0; this.pollTaxi(); }
};

BatcUi.prototype.mapsHidden = function () { this.feed.stop(); };

BatcUi.prototype.mapsWipe = function () {
	this.trail = [];
	this.takeoffZulu = null;
	this.metarKey = "";
};

BatcUi.prototype.mapsPage = function (x) {
	if (x === "map") {
		this.sim = this.readSimNow();
		this.pollMetar(false);
		if (!this.ofp && !this.sbBusy && (this.settings.simbriefId || this.options.simbriefUrl)) this.loadSimBrief(true);
	}
	if (x === "taxi") { this.sim = this.readSimNow(); this.apPingN = 0; this.apPingAt = 0; this.pollTaxi(); }
};

BatcUi.prototype.mapsAction = function (a, x) {
	var s = this.settings;
	if (this.mapsToolAction && this.mapsToolAction(a, x)) return;
	switch (a) {
		case "map-mode": this.mapMode = x; break;
		case "map-layer":
			if (DEFAULTS[x] === undefined) break;
			s[x] = !s[x];
			if (s[x] && isChart(x)) oneChart(s, x);      // one chart at a time: VFR, TERRAIN, IFR HI or IFR LO
			this.save();
			if (x === "mapTraffic") { if (!s.mapTraffic) { this.traffic = null; this.trafficTried = false; } else this.pollTraffic(); }
			if (x === "mapMetar" && s.mapMetar) this.pollMetar(true);
			break;
		case "map-detail":
			if (VFR_DETAIL[x] === undefined) break;
			s.mapVfrDetail = x;
			this.save();
			break;
		case "map-zoom":
			var ri = RANGES.indexOf(this.mapRange);
			if (ri < 0) ri = 3;
			this.mapRange = RANGES[Math.max(0, Math.min(RANGES.length - 1, ri + Number(x)))];
			this.mapMode = "plane";
			break;
		case "taxi-mode": this.taxiMode = x; this.taxiView = null; break;
		case "taxi-zoom":
			// moved by hand: zoom around the middle of what is shown
			if (this.taxiMode === "free" && this.taxiView) {
				var v = this.taxiView;
				this.taxiView = { cx: v.cx, cy: v.cy, rot: v.rot, mpp: Math.max(0.15, Math.min(25, v.mpp * (Number(x) > 0 ? 1.6 : 1 / 1.6))) };
				break;
			}
			var ti = TAXI_RANGES.indexOf(this.taxiRange);
			if (ti < 0) ti = 2;
			this.taxiRange = TAXI_RANGES[Math.max(0, Math.min(TAXI_RANGES.length - 1, ti + Number(x)))];
			this.taxiMode = "plane";
			break;
		case "taxi-layer":
			if (DEFAULTS[x] === undefined) break;
			s[x] = !s[x];
			this.save();
			if (x === "taxiTraffic" && !s.taxiTraffic) this.feed.stop();
			break;
		case "taxi-reload":
			this.airports = {};
			this.taxi.ap = null;
			this.taxi.key = "";
			this.apForce = true;      // the module reads it from the sim again
			this.apPingN = 0;
			this.apPingAt = 0;
			this.pollTaxi();
			this.flash("Airport layout requested from the sim");
			break;
		case "sb-load": this.releaseFocus(); this.loadSimBrief(false); break;
	}
};

// once a second: MAP / TAXI poll and draw; other pages stop the feed -> true when handled
BatcUi.prototype.mapsTick = function () {
	// a recorded flight replayed: its aircraft instead of the one in the sim
	var s = this.replay && this.replayStep ? this.replayStep() : this.sampleFlight();
	if (this.page === "map") { this.sim = s; this.pollTraffic(); this.pollMetar(false); this.render(); return true; }
	if (this.page === "taxi") { this.sim = s; this.pollTaxi(); this.render(); return true; }
	this.feed.stop();
	return false;
};

BatcUi.prototype.mapsSkeleton = function (page) {
	if (page === "map") {
		// the map is a stack of layers: the big background is only replaced when the view
		// changes, the small ones (traffic, aircraft) when they do
		// (device page: "mapchart" holds the canvas of the VFR chart / terrain, between the map and the route)
		var box = '<div class="bx-mapbox">' + mapLayers(["mapbg", "mapchart", "maprt", "maptr", "maptf", "mapfg", "mapovl"]) + "</div>";
		// device page: the FILTER column left of the map
		if (this.options.charts) box = '<div class="bx-maprow"><div class="bx-mapfilt" data-r="mapfilt"></div>' + box + "</div>";
		return { kind: "map", skel: '<div data-r="mapinfo"></div><div data-r="mapctl"></div>' + box +
			'<div class="bx-mapprof" data-r="mapprof"></div>' };
	}
	if (page === "taxi") {
		return { kind: "taxi", skel: '<div data-r="taxiclr"></div><div data-r="taxiinfo"></div><div data-r="taxictl"></div>' +
			'<div class="bx-mapbox bx-taxibox">' + mapLayers(["taxibg", "taxitf", "taxifg", "taxiovl"]) + "</div>" };
	}
	return null;
};

BatcUi.prototype.mapsRegions = function (page) {
	if (page === "map") {
		this.region("mapinfo", this.mapInfoHtml());
		this.region("mapctl", this.mapCtlHtml());
		if (this.options.charts) this.region("mapfilt", this.mapFiltHtml());
		var mb = this.mapBoxHtml();
		this.region("mapbg", mb.bg);
		this.region("maprt", mb.rt || "");
		this.drawCharts();
		this.region("maptr", mb.tr);
		this.region("maptf", mb.tf);
		this.region("mapfg", mb.fg);
		this.region("mapovl", mb.ovl);
		this.region("mapprof", this.mapProfHtml());
		return true;
	}
	if (page === "taxi") {
		this.region("taxiclr", this.taxiClrHtml());
		this.region("taxiinfo", this.taxiInfoHtml());
		this.region("taxictl", this.taxiCtlHtml());
		// not while the map is dragged (the layers are shifted by hand then)
		if (!this.taxiDrag) {
			var tb = this.taxiBoxHtml();
			this.region("taxibg", tb.bg);
			this.region("taxitf", tb.tf);
			this.region("taxifg", tb.fg);
			this.region("taxiovl", tb.ovl);
		}
		return true;
	}
	return false;
};

// the map fills the rest of the screen (at least 14 lines); a new size draws it again
BatcUi.prototype.mapsLayout = function (px, topOf, padB) {
	var mb = this.root.querySelector(".bx-mapbox");
	if (!mb) return;
	// the profile (when shown) sits under the map
	var pb = this.root.querySelector(".bx-mapprof"), ph = pb && pb.innerHTML ? this.profH() : 0;
	if (pb && pb._h !== ph) { pb._h = ph; pb.style.height = ph + "px"; pb.style.display = ph ? "block" : "none"; }
	var mh = Math.max(Math.round(this.scroll.clientHeight - topOf(mb) - padB - (ph ? ph + px * 0.5 : 0)), px * 14);
	if (mb._h !== mh) { mb._h = mh; mb.style.height = mh + "px"; }
	// the FILTER column: as high as the map, shown or not
	var fc = this.root.querySelector(".bx-mapfilt");
	if (fc) {
		var fon = this.settings.mapFilter ? "block" : "none";
		if (fc._h !== mh) { fc._h = mh; fc.style.height = mh + "px"; }
		if (fc.style.display !== fon) fc.style.display = fon;
	}
	var mw = mb.clientWidth;
	if (mw && (mw !== this.mapW || mh !== this.mapH)) { this.mapW = mw; this.mapH = mh; this.dirty(); }
};

// over a map: wheel forward zooms in, back zooms out (one step per notch) -> true when used
BatcUi.prototype.mapsWheel = function (e) {
	if (!insideClass(e.target, this.root, "bx-mapbox")) return false;
	var dir = e.deltaY !== undefined ? e.deltaY : -(e.wheelDelta || 0);
	if (e.preventDefault) e.preventDefault();
	if (e.stopPropagation) e.stopPropagation();
	if (!dir || Date.now() - (this.mapWheelAt || 0) < 180) return true;      // touchpads send many events
	this.mapWheelAt = Date.now();
	this.action(this.page === "taxi" ? "taxi-zoom" : "map-zoom", dir < 0 ? "-1" : "1");
	this.render();
	return true;
};

BatcUi.prototype.mapsHook = function () {
	var self = this;
	// TAXI map: press and drag moves the map by hand (it then stops following the aircraft).
	// While dragging only the two layers are shifted (CSS position, no new drawing); on
	// release the map is drawn once around the new centre.
	var pan = null;
	// end of a drag: with the mouse button, and also when the button was let go where the
	// tablet did not see it (pointer off the tablet, VR controller) - else the map would
	// hang on the pointer and stop updating
	var endPan = function (apply) {
		var p = pan;
		pan = null;
		if (!p && !self.taxiDrag) return;
		self.taxiDrag = false;
		var layers = self.root.querySelectorAll(".bx-moves");
		for (var i = 0; i < layers.length; i++) { layers[i].style.left = "0px"; layers[i].style.top = "0px"; }
		if (!p || !p.moved) return;
		if (apply) { self.taxiView = panView(p.view, p.dx, p.dy); self.taxiMode = "free"; }
		self.render();
	};
	this.mapsEndDrag = function () { endPan(false); };
	this.root.addEventListener("mousedown", function (e) {
		if (self.page !== "taxi" || !self.taxiLastView || !insideClass(e.target, self.root, "bx-taxibox")) return;
		pan = { x: e.clientX, y: e.clientY, dx: 0, dy: 0, view: self.taxiLastView, moved: false };
		if (e.preventDefault) e.preventDefault();
	});
	window.addEventListener("mousemove", function (e) {
		if (!pan) return;
		// no button down any more: the mouseup was missed
		if (e.buttons === 0 || (e.buttons === undefined && e.which === 0)) { endPan(true); return; }
		pan.dx = e.clientX - pan.x;
		pan.dy = e.clientY - pan.y;
		if (!pan.moved && Math.abs(pan.dx) + Math.abs(pan.dy) < 4) return;
		pan.moved = true;
		self.taxiDrag = true;
		var layers = self.root.querySelectorAll(".bx-moves");
		for (var i = 0; i < layers.length; i++) { layers[i].style.left = pan.dx + "px"; layers[i].style.top = pan.dy + "px"; }
	});
	window.addEventListener("mouseup", function () { endPan(true); });
	this.root.addEventListener("mouseleave", function () { endPan(true); });

	// fingers (phone / tablet with BATCtoEFB Link): one finger drags the TAXI map, two fingers
	// zoom both maps - one zoom step each time the gap between them grows or shrinks by a third
	var pinch = null;
	var gap = function (t) { var dx = t[0].clientX - t[1].clientX, dy = t[0].clientY - t[1].clientY; return Math.sqrt(dx * dx + dy * dy) || 1; };
	this.root.addEventListener("touchstart", function (e) {
		if (!insideClass(e.target, self.root, "bx-mapbox")) return;
		var t = e.touches;
		if (t.length >= 2) {
			endPan(false);
			pinch = { d: gap(t) };
		} else if (t.length === 1 && self.page === "taxi" && self.taxiLastView) {
			pan = { x: t[0].clientX, y: t[0].clientY, dx: 0, dy: 0, view: self.taxiLastView, moved: false };
		}
		if (e.cancelable) e.preventDefault();
	}, { passive: false });
	this.root.addEventListener("touchmove", function (e) {
		var t = e.touches;
		if (pinch && t.length >= 2) {
			var r = gap(t) / pinch.d;
			if (r > 1.33 || r < 0.75) {
				pinch.d = gap(t);
				self.action(self.page === "taxi" ? "taxi-zoom" : "map-zoom", r > 1 ? "-1" : "1");
				self.render();
			}
		} else if (pan && t.length === 1) {
			pan.dx = t[0].clientX - pan.x;
			pan.dy = t[0].clientY - pan.y;
			if (pan.moved || Math.abs(pan.dx) + Math.abs(pan.dy) >= 6) {
				pan.moved = true;
				self.taxiDrag = true;
				var layers = self.root.querySelectorAll(".bx-moves");
				for (var i = 0; i < layers.length; i++) { layers[i].style.left = pan.dx + "px"; layers[i].style.top = pan.dy + "px"; }
			}
		} else return;
		if (e.cancelable) e.preventDefault();
	}, { passive: false });
	var touchEnd = function (e) {
		if (e.touches.length < 2) pinch = null;
		if (e.touches.length === 0) endPan(true);
	};
	this.root.addEventListener("touchend", touchEnd);
	this.root.addEventListener("touchcancel", touchEnd);
};

// ---- SimBrief (route for the MAP page) ----------------------------------------------------

// XHR with a timeout, one callback only
function getJson(url, timeoutMs, done) {
	var xhr = new XMLHttpRequest(), finished = false;
	// an own timer too: when the engine never reports back, the caller still gets its answer
	var guard = setTimeout(function () { finish("timeout"); try { xhr.abort(); } catch (e) { /* ignore */ } }, (timeoutMs || 10000) + 2000);
	var finish = function (err, data) { if (!finished) { finished = true; clearTimeout(guard); done(err, data); } };
	try {
		xhr.open("GET", url, true);
		xhr.timeout = timeoutMs || 10000;
		xhr.ontimeout = function () { finish("timeout"); };
		xhr.onerror = function () { finish("not reachable"); };
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) return;
			var data = null;
			try { data = JSON.parse(xhr.responseText); } catch (e) { data = null; }
			if (xhr.status < 200 || xhr.status >= 300) { finish("HTTP " + xhr.status, data); return; }
			finish(null, data);
		};
		xhr.send();
	} catch (e) { finish("request failed"); }
}

// plain text (METAR) with a timeout, one callback only
function getText(url, timeoutMs, done) {
	var xhr = new XMLHttpRequest(), finished = false;
	// an own timer too: when the engine never reports back, the caller still gets its answer
	var guard = setTimeout(function () { finish("timeout"); try { xhr.abort(); } catch (e) { /* ignore */ } }, (timeoutMs || 10000) + 2000);
	var finish = function (err, text) { if (!finished) { finished = true; clearTimeout(guard); done(err, text); } };
	try {
		xhr.open("GET", url, true);
		xhr.timeout = timeoutMs || 10000;
		xhr.ontimeout = function () { finish("timeout"); };
		xhr.onerror = function () { finish("not reachable"); };
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) return;
			if (xhr.status < 200 || xhr.status >= 300) { finish("HTTP " + xhr.status); return; }
			finish(null, xhr.responseText);
		};
		xhr.send();
	} catch (e) { finish("request failed"); }
}

BatcUi.prototype.loadSimBrief = function (silent) {
	var self = this, id = String(this.settings.simbriefId || "").trim();
	if (!id && !this.options.simbriefUrl) { if (!silent) this.flash("Enter your SimBrief Pilot ID first.", true); return; }
	if (this.sbBusy) return;
	this.sbBusy = true;
	this.sbInfo = "Loading from SimBrief...";
	this.dirty();
	getJson(this.options.simbriefUrl || simbriefUrl(id), 20000, function (err, d) {
		self.sbBusy = false;
		var o = d ? parseOfp(d) : { error: "SimBrief not reachable (" + err + ")" };
		if (o.error) {
			self.sbInfo = o.error;
			if (!silent) self.flash(o.error, true);
		} else {
			self.ofp = o;
			self.ofpRaw = d;              // the whole plan for the BRIEF page
			self.metarKey = "";
			self.sbInfo = o.origin.ident + " - " + o.dest.ident + ", " + (o.fixes.length - 2) + " waypoints" + (o.callsign ? " (" + o.callsign + ")" : "");
			if (!silent) self.flash("SimBrief plan loaded: " + o.origin.ident + " - " + o.dest.ident);
		}
		self.dirty();
	});
};

BatcUi.prototype.simbriefCard = function () {
	var s = this.settings;
	// device page of BATCtoEFB Link: the Link on the sim PC keeps the Pilot ID
	if (this.options.simbriefUrl) {
		return '<div class="bx-card"><div class="bx-label">SimBrief - route for the MAP page</div>' +
			'<div class="bx-frow2"><div class="bx-hint first">' + esc(this.ofp ? "Flight plan loaded: " + this.ofp.origin.ident + " - " + this.ofp.dest.ident : this.sbInfo || "The SimBrief Pilot ID is set in BATCtoEFB Link > Settings on the sim PC.") + "</div>" +
			'<button type="button" class="bx-btn blue" data-a="sb-load"' + tip("Load your latest SimBrief flight plan") + ">" + (this.ofp ? "RELOAD" : "LOAD") + "</button></div></div>";
	}
	return '<div class="bx-card"><div class="bx-label">SimBrief - route for the MAP page</div>' +
		'<div class="bx-frow2"><div class="bx-field"><span class="bx-fieldlabel">SIMBRIEF PILOT ID OR USERNAME</span>' +
		'<input type="text" data-in="simbriefId" value="' + attr(s.simbriefId) + '"/></div>' +
		'<button type="button" class="bx-btn blue" data-a="sb-load"' + tip("Load your latest SimBrief flight plan") + ">" + (this.ofp ? "RELOAD" : "LOAD") + "</button></div>" +
		'<div class="bx-hint' + (this.sbInfo && !this.ofp && !this.sbBusy ? " err" : "") + '">' +
		esc(this.sbInfo || "The same Pilot ID as in BeyondATC (SimBrief > Account > Pilot ID). Loaded when the app starts.") + "</div></div>";
};

// ---- MAP page ------------------------------------------------------------------------------

function infoBox(title, value, cls) {
	return { title: title, value: value, cls: cls || "" };
}

function infoRows(rows) {
	return '<div class="bx-chips">' + rows.map(function (r) {
		var w = Math.floor(1000 / r.length) / 10;
		return '<div class="bx-chiprow">' + r.map(function (b) {
			return '<div class="bx-chip" style="width:' + (b.w || w) + '%"><div class="bx-chipin' + (b.cls ? " " + b.cls : "") + '">' +
				'<div class="bx-chipt">' + esc(b.title) + '</div><div class="bx-chipv">' + b.value + "</div></div></div>";
		}).join("") + "</div>";
	}).join("") + "</div>";
}

function pad3(n) {
	n = Math.round(((n % 360) + 360) % 360) || 360;
	return (n < 10 ? "00" : n < 100 ? "0" : "") + n;
}

// UTC seconds of the take-off: seen by the app (in the air after being on the ground),
// else the planned take-off of the SimBrief plan
BatcUi.prototype.planBase = function () {
	if (this.takeoffZulu !== null) return this.takeoffZulu;
	return this.ofp && this.ofp.schedOff !== null ? this.ofp.schedOff : null;
};

// seconds a - b on a 24 h clock, -12 h .. +12 h
function clockDiff(a, b) {
	var d = ((a - b) % 86400 + 86400) % 86400;
	return d > 43200 ? d - 86400 : d;
}

BatcUi.prototype.mapInfoHtml = function () {
	var s = this.sim, o = this.ofp, st = this.settings, dash = '<span class="bx-dim">--</span>';
	var prog = s && o ? routeProgress(o.fixes, s.lat, s.lon) : null;
	var moving = s && s.gs > 50;
	var gs = s ? Math.round(s.gs) + " kt" : dash;
	var alt = dash;
	if (s && s.alt !== null) {
		alt = s.alt >= 18000 ? "FL" + Math.round(s.alt / 100) : thousands(Math.round(s.alt / 10) * 10) + " ft";
		if (s.vs !== null && Math.abs(s.vs) >= 200) alt += ' <span class="bx-dim">' + (s.vs > 0 ? "+" : "-") + thousands(Math.round(Math.abs(s.vs) / 50) * 50) + "</span>";
	}
	var hdg = s && s.hdg !== null ? pad3(s.hdg) + ' <span class="bx-dim">/ ' + pad3(s.trk) + "</span>" : dash;
	var wind = dash;
	if (s && s.windDir !== null && s.windKt !== null) {
		var wc = windComponents(s.windDir, s.windKt, s.trk || 0);
		wind = pad3(s.windDir) + "/" + Math.round(s.windKt) + ' <span class="bx-dim">' + (wc.head >= 0 ? "H" + wc.head : "T" + -wc.head) +
			" X" + Math.abs(wc.cross) + (wc.cross > 0 ? "R" : wc.cross < 0 ? "L" : "") + "</span>";
	}
	var utc = s && s.zulu !== null ? zulu(s.zulu) : dash;
	var next = dash;
	if (prog) {
		var nf = o.fixes[prog.next];
		next = esc(nf.ident) + " " + Math.round(prog.nextDist) + " nm" + (moving ? ' <span class="bx-dim">' + hhmm(prog.nextDist / s.gs * 3600) + "</span>" : "");
		// PLAN: early / late at the next waypoint against the plan
		var base = this.planBase();
		if (st.mapPlan && moving && base !== null && nf.t !== null && nf.t !== undefined && s.zulu !== null) {
			var late = Math.round(clockDiff(s.zulu + prog.nextDist / s.gs * 3600, base + nf.t) / 60);
			next += Math.abs(late) < 1 ? ' <span class="bx-ok">on time</span>'
				: late > 0 ? ' <span class="bx-late">+' + late + " min</span>" : ' <span class="bx-ok">' + late + " min</span>";
		}
	}
	var dest = o ? esc(o.dest.ident) + (prog ? " " + thousands(Math.round(prog.dtg)) + " nm" : "") : dash;
	var ete = moving && prog ? prog.dtg / s.gs * 3600 : null;
	var eta = ete !== null ? hhmm(ete) + ' <span class="bx-dim">ETA</span> ' + (s.zulu !== null ? zulu(s.zulu + ete) : "--") : dash;
	var fuel = dash;
	if (s && s.fuelLb !== null) {
		var lb = o && o.units === "lb", k = lb ? 1 : 0.45359237, unit = lb ? " lb" : " kg";
		fuel = thousands(Math.round(s.fuelLb * k / 10) * 10) + unit;
		if (ete !== null && s.flowPph > 0) {
			var left = (s.fuelLb - s.flowPph * ete / 3600) * k;
			fuel += ' <span class="bx-dim">DEST ~' + thousands(Math.max(0, Math.round(left / 10) * 10)) + "</span>";
		}
	}
	var row2 = [infoBox("NEXT WPT", next), infoBox("DEST / DTG", dest), infoBox("ETE / ETA", eta), infoBox("FUEL / AT DEST", fuel)];
	// TOD: distance and time to the top of descent of the plan
	if (st.mapTod) {
		var tod = dash, ti = o ? o.fixes.map(function (x) { return x.ident; }).indexOf("TOD") : -1;
		if (o && ti < 0) tod = '<span class="bx-dim">not in plan</span>';
		else if (prog && ti >= 0) {
			if (prog.next > ti) tod = '<span class="bx-dim">passed</span>';
			else {
				var dt = prog.nextDist;
				for (var q = prog.next; q < ti; q++) dt += distNm(o.fixes[q].lat, o.fixes[q].lon, o.fixes[q + 1].lat, o.fixes[q + 1].lon);
				tod = Math.round(dt) + " nm" + (moving ? ' <span class="bx-dim">' + hhmm(dt / s.gs * 3600) + "</span>" : "");
			}
		}
		row2.splice(2, 0, infoBox("TOD", tod));
	}
	var row1 = [infoBox("GS", gs), infoBox("ALT / VS", alt), infoBox("HDG / TRK", hdg), infoBox("WIND / HEAD-X", wind), infoBox("UTC", utc)];
	// TERRAIN (device page): the highest ground in the next 10 nm along the track and the room above it
	if (this.options.charts && st.mapTerrain) {
		var ta = s ? this.options.charts.ahead(s, 10) : null, tv = dash, tcls = "";
		if (ta) {
			var room = s.alt !== null ? s.alt - ta.maxFt : null;
			tv = thousands(Math.round(ta.maxFt / 10) * 10) + " ft";
			if (room !== null && !s.onGround) {
				tv += ' <span class="' + (room < 100 ? "bx-late" : room < 1000 ? "bx-warnt" : "bx-dim") + '">' + (room < 0 ? "ABOVE YOU" : "+" + thousands(Math.round(room / 10) * 10)) + "</span>";
				tcls = room < 100 ? "warn" : room < 1000 ? "caution" : "";
			}
		} else if (s) tv = '<span class="bx-dim">loading</span>';
		row1.splice(2, 0, infoBox("TERRAIN 10 NM", tv, tcls));
	}
	return infoRows([row1, row2]);
};

// switches for the map layers
var LAYERS = [
	["mapTraffic", "Traffic", "BeyondATC traffic with callsign and route: pink in the sim, purple radio only (without BeyondATC: the AI aircraft of the sim)"],
	["mapTrail", "Trail", "Your flown track"],
	["mapTod", "TOD", "Distance and time to the top of descent"],
	["mapAtc", "ATC", "The ATC station you are talking to (COM1 / COM2)"],
	["mapPlan", "Plan", "Planned level and time at the waypoints; early or late at the next one"],
	["mapPlaces", "Places", "Cities and big airports"],
	["mapMetar", "METAR", "Weather at departure, destination and alternate (VATSIM METAR)"],
	["mapProfile", "Profile", "Vertical profile of the route under the map"],
];
// device page only (BATCtoEFB Link draws them, the sim does not)
var CHART_LAYERS = [
	["mapVfr", "VFR", "VFR chart: open flightmaps airspaces, airfields and frequencies (Europe) on a terrain map - in the chosen detail up to 150 NM, above an overview"],
	["mapTerrain", "Terrain", "Terrain against your altitude: grey more than 1000 ft below you, yellow within 1000 ft, red within 100 ft or higher, green on the ground; terrain ahead and in the profile"],
	["mapIfrHi", "IFR HI", "IFR high: airways for high levels (jet and both), high VORs, minimum altitude as FL - from the sim's navigation data, 160 NM range or less"],
	["mapIfrLo", "IFR LO", "IFR low: airways for low levels (victor and both), VORs, NDBs, fix names, minimum altitude in ft - from the sim's navigation data, 80 NM range or less"],
];
// FILTER column (device page): the details of each chart and of the map
var VFR_DETAIL = { L: -1, N: 0, H: 1 };
var VFR_FULL_NM = 150;      // the VFR chart in the chosen detail up to here, above: the overview only
var FILTER_VFR = [
	["mapVfrOver", "Chart overlay", "open flightmaps: airspaces, airfields, frequencies, reporting points (off: the terrain map only)"],
	["mapVfrTint", "Height colours", "Terrain tinted by height like a paper chart (off: plain land)"],
	["mapRelief", "Relief", "Hill shading (VFR and TERRAIN)"],
];
var FILTER_IFR = [
	["mapIfrAwy", "Airways", "Airway lines"],
	["mapIfrAwyNames", "Airway names", "Airway name and minimum altitude in boxes"],
	["mapIfrVor", "VOR", "VORs with ident and frequency"],
	["mapIfrNdb", "NDB", "NDBs with ident and frequency (IFR LO)"],
	["mapIfrFix", "Fixes", "Waypoints on the airways (triangles)"],
	["mapIfrFixNames", "Fix names", "Names of the waypoints when zoomed in"],
];
var FILTER_OBST = [
	["obstWind", "Wind turbines", "Wind turbines (OpenStreetMap, BAZL): 150 m when the height is not known"],
	["obstPower", "Power lines", "High voltage lines and railway wires - height by voltage when not known"],
	["obstCable", "Cable cars", "Cable cars, gondolas, chair lifts, goods ropes - deadly in the valleys"],
	["obstMast", "Masts / towers", "Masts, towers, chimneys, cranes, buildings (30 m and higher; far out only 100 m and higher)"],
];
var FILTER_APT = [
	["mapApt", "Airports", "Airports of the sim: filled ring = hard runway, the line = the longest runway; runways to scale when close"],
	["mapHeli", "Heliports / helipads", "Heliports of the sim (H in a ring), helipads at airports when close"],
];
var FILTER_WX = [
	["mapWxDots", "METAR dots", "Real-world METAR at the airports: green VFR, blue MVFR, red IFR, magenta LIFR (aviationweather.gov) - the sim's weather is the same only with live weather"],
	["mapRadar", "Rain radar", "Real-world rain radar (RainViewer), the newest picture (every 10 minutes)"],
	["mapWind", "Wind", "The wind of the sim, bottom right of the map"],
];
var FILTER_TOOLS = [
	["mapTap", "Tap info / measure", "Tap the map: the airport (runways, frequencies, METAR), heliport or obstacle there, or a place - with the line, bearing, distance and time from you"],
	["mapNearest", "Nearest", "The nearest airports, tap one for the line and the info; a tick: within your glide range"],
	["mapGlide", "Glide range", "How far you glide at the glide ratio, with the wind, staying 500 ft above the terrain"],
	["mapTcas", "Traffic alert", "TRAFFIC when an aircraft in the sim is within 3 NM and 1000 ft (close: 1.5 NM and 600 ft)"],
	["mapTfcList", "Traffic list", "The traffic around you, nearest first, with the height difference"],
];
var FILTER_MAP = [
	["mapRoute", "Route", "Your SimBrief route in magenta with its waypoints"],
	["mapRouteNames", "Waypoint names", "Names of the waypoints of your route"],
].concat(LAYERS);

BatcUi.prototype.mapFiltHtml = function () {
	var st = this.settings, tn = this.traffic ? this.traffic.length : 0;
	var row = function (l, off) {
		var t = l[2] + (l[0] === "mapTraffic" && st.mapTraffic && tn ? " - " + tn + " aircraft" : "");
		return '<button type="button" class="bx-filt' + (st[l[0]] ? " on" : "") + (off ? " off" : "") + '" data-a="map-layer" data-x="' + l[0] + '"' + tip(t) + ">" +
			'<span class="bx-filtbox"></span>' + esc(l[1]) + "</button>";
	};
	var head = function (s) { return '<div class="bx-filth">' + s + "</div>"; };
	var vfrOff = !st.mapVfr, ifrOff = !st.mapIfrHi && !st.mapIfrLo;
	var h = head("CHART") + '<div class="bx-filtcharts">' + CHART_LAYERS.map(function (l) {
		return '<button type="button" class="bx-layer' + (st[l[0]] ? " on" : "") + '" data-a="map-layer" data-x="' + l[0] + '"' + tip(l[2] + " - one chart at a time") + ">" + l[1] + "</button>";
	}).join("") + "</div>";
	h += head("VFR") + FILTER_VFR.map(function (l) { return row(l, l[0] === "mapRelief" ? vfrOff && !st.mapTerrain : vfrOff); }).join("");
	h += '<div class="bx-filtsub">DETAIL</div><div class="bx-filtseg">' + seg([
		{ a: "map-detail", x: "L", html: "LOW", on: st.mapVfrDetail === "L", tip: "VFR chart: less detail, bigger text (one zoom level coarser)" },
		{ a: "map-detail", x: "N", html: "NORM", on: st.mapVfrDetail === "N", tip: "VFR chart: normal detail for the range" },
		{ a: "map-detail", x: "H", html: "HIGH", on: st.mapVfrDetail === "H", tip: "VFR chart: more detail, smaller text (one zoom level finer)" },
	]) + "</div>" + '<div class="bx-filtnote">Up to ' + VFR_FULL_NM + " NM as chosen, above: overview</div>";
	h += head("IFR") + FILTER_IFR.map(function (l) { return row(l, ifrOff || (l[0] === "mapIfrNdb" && !st.mapIfrLo)); }).join("");
	h += head("OBSTACLES") + row(["mapObst", "Obstacles", "Obstacles coloured against your altitude like TERRAIN: grey more than 1000 ft below you, yellow within 1000 ft, red within 100 ft or higher - 40 NM range or less (lines 25 NM)"]) +
		FILTER_OBST.map(function (l) { return row(l, !st.mapObst); }).join("");
	h += head("AIRPORTS") + FILTER_APT.map(function (l) { return row(l); }).join("");
	h += head("WEATHER") + FILTER_WX.map(function (l) { return row(l); }).join("");
	h += head("TOOLS") + FILTER_TOOLS.map(function (l) {
		var r = row(l);
		if (l[0] === "mapGlide") {
			r += '<div class="bx-filtstep' + (st.mapGlide ? "" : " off") + '"><span>GLIDE 1:' + st.mapGlideRatio + "</span>" +
				'<button type="button" class="bx-step" data-a="map-glide" data-x="-"' + tip("Worse glide (a steeper descent)") + ">-</button>" +
				'<button type="button" class="bx-step" data-a="map-glide" data-x="+"' + tip("Better glide (glider: 30 - 40, light aircraft about 10, airliner about 15 - 18)") + ">+</button></div>";
		}
		if (l[0] === "mapNearest") {
			r += row(["mapNearHeli", "with heliports", "NEAREST also lists heliports (helicopters)"], !st.mapNearest) +
				'<div class="bx-filtseg' + (st.mapNearest ? "" : " off") + '">' + seg([0, 2000, 4000, 6000].map(function (ft) {
					return { a: "map-nearmin", x: String(ft), html: ft ? ft / 1000 + "K" : "ANY", on: st.mapNearMin === ft, tip: ft ? "NEAREST: runways of " + ft + " ft and longer" : "NEAREST: every runway" };
				})) + "</div>";
		}
		return r;
	}).join("");
	h += head("MAP") + FILTER_MAP.map(function (l) { return row(l, l[0] === "mapRouteNames" && !st.mapRoute); }).join("");
	return h;
};

function isChart(k) { return CHART_LAYERS.some(function (l) { return l[0] === k; }); }
// only one chart is on: "keep", or else the first one that is on (settings saved before)
function oneChart(st, keep) {
	CHART_LAYERS.forEach(function (l) {
		if (!keep && st[l[0]]) keep = l[0];
		else if (l[0] !== keep) st[l[0]] = false;
	});
}

BatcUi.prototype.mapCtlHtml = function () {
	var o = this.ofp, pr = this.progress, st = this.settings;
	if (this.options.charts) oneChart(st);
	var h = '<div class="bx-mapctl"><div class="bx-mapseg">' + seg([
		{ a: "map-mode", x: "plane", html: "Plane", on: this.mapMode === "plane", tip: "Follow the aircraft" },
		{ a: "map-mode", x: "route", html: "Route", on: this.mapMode === "route", tip: "Show the whole route" },
	]) + "</div>" +
		'<button type="button" class="bx-step" data-a="map-zoom" data-x="-1"' + tip("Zoom in (or mouse wheel over the map)") + ">-</button>" +
		'<span class="bx-maprange">' + (this.mapMode === "route" ? "FIT" : this.mapRange + " NM") + "</span>" +
		'<button type="button" class="bx-step" data-a="map-zoom" data-x="1"' + tip("Zoom out (or mouse wheel over the map)") + ">+</button>" +
		'<button type="button" class="bx-toggle' + (st.mapTrackUp ? " on" : "") + '" data-a="map-layer" data-x="mapTrackUp"' +
		tip("Track up: the map turns with your track (PLANE mode). Off: north up") + ">" + (st.mapTrackUp ? "TRK UP" : "N UP") + "</button>";
	var info, warn = false;
	if (this.sbBusy) info = "Loading from SimBrief...";
	else if (o) {
		info = o.origin.ident + " - " + o.dest.ident + (o.route ? ": " + o.route : "");
		if (pr && (pr.from !== o.origin.ident || pr.to !== o.dest.ident)) { info = "SimBrief plan " + o.origin.ident + " - " + o.dest.ident + " is not the BeyondATC flight " + pr.from + " - " + pr.to + ". Reload it?"; warn = true; }
	} else if (st.simbriefId || this.options.simbriefUrl) { info = this.sbInfo || "No SimBrief plan loaded."; warn = !!this.sbInfo; }
	else info = "Enter your SimBrief Pilot ID on SETUP to see the route.";
	h += '<span class="bx-mapinfo' + (warn ? " warn" : "") + '"' + tip(info) + ">" + esc(info) + "</span>";
	if (st.simbriefId || this.options.simbriefUrl) {
		h += '<button type="button" class="bx-mini" data-a="sb-load"' + tip("Load your latest SimBrief flight plan") + ">" + (o ? "RELOAD" : "LOAD") + "</button>";
	} else {
		h += '<button type="button" class="bx-mini" data-a="page" data-x="setup"' + tip("Open SETUP to enter your SimBrief Pilot ID") + ">SETUP</button>";
	}
	// device page: the FILTER column holds the switches (button to show / hide it)
	if (this.options.charts) {
		return h + '<button type="button" class="bx-mini' + (st.mapFilter ? " on" : "") + '" data-a="map-layer" data-x="mapFilter"' +
			tip((st.mapFilter ? "Hide" : "Show") + " the FILTER column: what the map shows (chart, VFR detail, IFR, route, traffic ...)") + ">FILTER</button></div>";
	}
	h += "</div>";
	// second row: layers on / off
	var tn = this.traffic ? this.traffic.length : 0;
	h += '<div class="bx-maplayers"><span class="bx-maplayk">SHOW</span>' + LAYERS.map(function (l) {
		var t = l[2] + (l[0] === "mapTraffic" && st.mapTraffic && tn ? " - " + tn + " aircraft" : "");
		return '<button type="button" class="bx-layer' + (st[l[0]] ? " on" : "") + '" data-a="map-layer" data-x="' + l[0] + '"' + tip(t) + ">" + l[1] + "</button>";
	}).join("") + "</div>";
	return h;
};

// Traffic once a second while MAP is open (and TRAFFIC is on). First choice is
// BeyondATC's own feed: all its traffic, also "radio only", with callsign and
// route, parked ones left out by their state. Without the feed (no message for
// 20 s) the AI aircraft of the sim, parked ones left out by not moving.
BatcUi.prototype.pollTraffic = function () {
	var self = this;
	if (!this.settings.mapTraffic) { this.feed.stop(); return; }
	this.feed.start();
	this.readFeed();
	var now = Date.now();
	if (this.feedTraffic && now - this.feedAt < 20000) {
		this.trafficTried = true;
		this.trafficSource = "batc";
		this.traffic = this.feedTraffic;
		this.feedWaitFrom = 0;
		return;
	}
	// No feed: the AI aircraft of the sim - but only after the feed has been silent for 3 s
	// (it usually answers within a second), then every 2 s (the answer lists them all),
	// every 10 s when the sim did not answer three times in a row.
	if (!this.feedWaitFrom) this.feedWaitFrom = now;
	if (now - this.feedWaitFrom < 3000) return;
	if (now - (this.simTfcAt || 0) < ((this.simTfcFails || 0) >= 3 ? 10000 : 1900)) return;
	this.simTfcAt = now;
	readTraffic(function (list) {
		self.simTfcFails = list ? 0 : (self.simTfcFails || 0) + 1;
		self.trafficTried = true;
		self.trafficSource = "sim";
		self.traffic = list ? self.movingTraffic(list, Date.now()) : null;
		self.dirty();
	});
};

// A message of the traffic feed ("aircraft-update"; empty ones keep it alive). The feed
// can send often and a lot (every aircraft of BeyondATC each time): only the newest
// message is kept, and it is read at most once a second - less work and less garbage
// for the sim than reading every one.
BatcUi.prototype.onFeed = function (text) {
	if (!text || text.length < 3 || !String(text).trim()) return;
	this.feedRaw = text;
	if (Date.now() - (this.feedReadAt || 0) >= 900) this.readFeed();
};

// read the newest feed message (also called by the 1 s tick of MAP and TAXI)
BatcUi.prototype.readFeed = function () {
	var text = this.feedRaw;
	if (!text) return;
	this.feedRaw = null;
	this.feedReadAt = Date.now();
	var m;
	try { m = JSON.parse(text); } catch (e) { return; }
	var ground = parseFeedGround(m);
	if (ground) this.feedGround = ground;
	var list = parseFeedTraffic(m);
	if (!list) return;
	this.feedTraffic = list;
	this.feedAt = Date.now();
	// no redraw here: MAP and TAXI draw once a second anyway (a redraw for every feed
	// message was too much work for the sim, VR above all)
	if (this.settings.mapTraffic) { this.traffic = list; this.trafficSource = "batc"; this.trafficTried = true; }
};

// Only aircraft that move: the sim does not say whether an aircraft is on the
// ground, so one that moved less than 0.01 nm (about 20 m) in 8 seconds counts
// as parked. Taxiing aircraft move more than that, flying ones much more; a new
// one shows up once it has moved.
var PARK_NM = 0.01, PARK_MS = 8000;

BatcUi.prototype.movingTraffic = function (list, now) {
	var hist = this.tfcHist || {}, next = {};
	var out = list.filter(function (x) {
		var h = hist[x.id];
		if (!h) h = { lat: x.lat, lon: x.lon, t: now, moving: false };
		else if (distNm(h.lat, h.lon, x.lat, x.lon) > PARK_NM) h = { lat: x.lat, lon: x.lon, t: now, moving: true };
		else if (now - h.t >= PARK_MS) h = { lat: x.lat, lon: x.lon, t: now, moving: false };
		next[x.id] = h;
		return h.moving;
	});
	this.tfcHist = next;
	return out;
};

// position, take-off, trail: once a second while the app is on screen (any page)
BatcUi.prototype.sampleFlight = function () {
	var s = this.readSimNow();
	if (!s) return null;
	if (this.wasOnGround === true && !s.onGround && s.zulu !== null) this.takeoffZulu = s.zulu;
	this.wasOnGround = s.onGround;
	var last = this.trail[this.trail.length - 1];
	if (!s.onGround && (!last || distNm(last.lat, last.lon, s.lat, s.lon) > 0.25)) {
		this.trail.push({ lat: s.lat, lon: s.lon });
		if (this.trail.length > 3000) this.trail = this.trail.filter(function (p, i) { return i % 2 === 0; });
	}
	return s;
};

// METAR (VATSIM, real-world reports) for departure, destination and alternate:
// when MAP opens and every 10 minutes
BatcUi.prototype.pollMetar = function (force) {
	var self = this, o = this.ofp, pr = this.progress;
	if (!this.settings.mapMetar || this.metarBusy) return;
	var list = o ? [["DEP", o.origin.ident], ["DEST", o.dest.ident]].concat(o.alternate ? [["ALTN", o.alternate.ident]] : [])
		: pr ? [["DEP", pr.from], ["DEST", pr.to]] : [];
	var key = list.map(function (x) { return x[1]; }).join(",");
	if (!list.length || (!force && key === this.metarKey && Date.now() - this.metarAt < 600000)) return;
	this.metarBusy = true;
	this.metarKey = key;
	this.metarAt = Date.now();
	var left = list.length, res = [];
	list.forEach(function (x, i) {
		getText((self.options.metarUrl || "https://metar.vatsim.net/") + encodeURIComponent(x[1]), 10000, function (err, text) {
			var line = !err && text ? String(text).split("\n")[0].trim() : "";
			res[i] = { role: x[0], icao: x[1], text: /^[A-Z]{4} /.test(line) ? line : "" };
			if (--left === 0) { self.metars = res; self.metarBusy = false; self.dirty(); }
		});
	});
};

// the device page's VFR chart / terrain (options.charts, src\web\charts.js): drawn into the
// "mapchart" layer in the projection of the map just drawn
BatcUi.prototype.chartOpts = function () {
	var st = this.settings, c = this.options.charts;
	if (!c) return null;
	oneChart(st);
	var o = { vfr: !!st.mapVfr, terrain: !!st.mapTerrain, light: !!st.mapVfr, ifrHi: !!st.mapIfrHi, ifrLo: !!st.mapIfrLo,
		alt: this.sim ? this.sim.alt : null, onGround: this.sim ? !!this.sim.onGround : true,
		// FILTER column
		vfrOver: !!st.mapVfrOver, vfrTint: !!st.mapVfrTint, relief: !!st.mapRelief, detail: VFR_DETAIL[st.mapVfrDetail] || 0, vfrFullNm: VFR_FULL_NM,
		awy: !!st.mapIfrAwy, awyNames: !!st.mapIfrAwyNames, vor: !!st.mapIfrVor, ndb: !!st.mapIfrNdb, fix: !!st.mapIfrFix, fixNames: !!st.mapIfrFixNames };
	// the extra layers (charts-extra.js)
	var sim = this.sim, pick = st.mapTap ? this.mapPick : null;
	o.obst = !!st.mapObst; o.obstWind = !!st.obstWind; o.obstPower = !!st.obstPower; o.obstCable = !!st.obstCable; o.obstMast = !!st.obstMast;
	o.apt = !!st.mapApt; o.heli = !!st.mapHeli; o.wxDots = !!st.mapWxDots; o.radar = !!st.mapRadar;
	o.glide = !!st.mapGlide && !!sim && !sim.onGround; o.glideRatio = st.mapGlideRatio;
	o.measure = pick && sim ? { lat: pick.lat, lon: pick.lon } : null;
	o.sim = sim || null;
	if (sim) { o.windDir = sim.windDir; o.windKt = sim.windKt; }
	o.extra = o.obst || o.apt || o.heli || o.wxDots || o.radar || o.glide || !!o.measure;
	o.needDem = o.obst || o.glide;
	o.extraKey = [o.obst, o.obstWind, o.obstPower, o.obstCable, o.obstMast, o.apt, o.heli, o.wxDots, o.radar, o.glide ? o.glideRatio : 0,
		o.measure ? o.measure.lat.toFixed(4) + "," + o.measure.lon.toFixed(4) : "", (o.glide || o.measure) && sim ? sim.lat.toFixed(3) + "," + sim.lon.toFixed(3) : "",
		o.obst && o.alt !== null ? Math.floor(o.alt / 100) : "", o.onGround].join(",");
	return o;
};

BatcUi.prototype.drawCharts = function () {
	var c = this.options.charts, o = this.chartOpts();
	if (!c) return;
	var box = this.root.querySelector('[data-r="mapchart"]'), mb = this.root.querySelector(".bx-mapbox");
	if (mb) { var v = o.vfr ? " vfr" : ""; if (mb._v !== v) { mb._v = v; mb.className = "bx-mapbox" + v; } }
	c.obstOn = !!o.obst;
	c.draw(box, this.mapView, o);
};

BatcUi.prototype.mapBoxHtml = function () {
	var st = this.settings, co = this.chartOpts();
	if (!this.sim && !this.ofp) {
		this.mapView = null;
		return { bg: "", rt: "", tr: "", tf: "", fg: "", ovl: '<div class="bx-mapempty">No position yet. The map shows your aircraft when the sim runs, and the route once a SimBrief plan is loaded.</div>' };
	}
	var r = mapHtml({ w: this.mapW || 800, h: this.mapH || 420, ofp: this.ofp, sim: this.sim, mode: this.mapMode, range: this.mapRange,
		fontPx: FONT_PX[st.font] || 15, traffic: st.mapTraffic ? this.traffic : null, trackUp: st.mapTrackUp,
		trail: st.mapTrail ? this.trail : null, places: st.mapPlaces, planBase: st.mapPlan ? this.planBase() : null, light: !!(co && co.light),
		route: !co || st.mapRoute, routeNames: !co || st.mapRouteNames,
		over: !!(co && (co.vfr || co.terrain)) });
	this.mapView = r.view || null;
	// notes, legend, ATC station and METAR: a layer of their own on top (they change rarely)
	var html = "", notes = [];
	if (!this.sim) notes.push("No aircraft position (not in the sim)");
	else if (st.mapTraffic && this.trafficTried && !this.traffic) notes.push("No traffic data");
	if (co && (co.vfr || co.terrain || co.ifrHi || co.ifrLo || co.obst || co.radar || co.wxDots)) {
		var c = this.options.charts;
		if (c.vfrNote) notes.push(c.vfrNote);
		if (c.ifrNote) notes.push(c.ifrNote);
		if (c.extraNote) notes.push(c.extraNote);
		if (co.radar && c.radarAge && c.radarAge() !== null) notes.push("Radar " + c.radarAge() + " min old");
		html += '<div class="bx-mapattr">' + esc(c.attribution(co)) + "</div>";
		// what the terrain colours mean (TERRAIN on the dark map)
		if (co.terrain && !co.vfr) {
			html += '<div class="bx-terlegend">' + (this.sim && this.sim.onGround
				? '<span class="bx-tl g"></span>ON GROUND'
				: '<span class="bx-tl n"></span>&gt;1000 FT BELOW<span class="bx-tl y"></span>&lt;1000 FT<span class="bx-tl r"></span>&lt;100 FT / ABOVE') + "</div>";
		}
	}
	if (notes.length) html += '<div class="bx-mapnote">' + notes.map(esc).join("<br/>") + "</div>";
	if (this.sim && st.mapTraffic && this.traffic && this.traffic.length && this.trafficSource === "batc") {
		html += '<div class="bx-maplegend"><span class="bx-lgdot"></span>IN SIM<span class="bx-lgdot radio"></span>RADIO ONLY</div>';
	}
	// ATC station (BeyondATC) top right
	if (st.mapAtc && this.flightUi()) {
		var f = this.facility, c2 = this.com2;
		html += '<div class="bx-mapatc"><div><span class="bx-mapatck">COM1</span>' + esc(f.name || "No Station Tuned") + (f.freq ? " " + esc(f.freq) : "") + "</div>" +
			(c2 ? '<div><span class="bx-mapatck">COM2</span>' + esc(c2.label) + (c2.frequency ? " " + esc(c2.frequency) : "") + "</div>" : "") + "</div>";
	}
	// METAR bottom left
	if (st.mapMetar && this.metars && this.metars.length) {
		html += '<div class="bx-mapmetar">' + this.metars.map(function (m) {
			return '<div><span class="bx-mapatck">' + m.role + "</span>" + (m.text ? esc(m.text) : esc(m.icao) + ' <span class="bx-dim">no METAR</span>') + "</div>";
		}).join("") + "</div>";
	}
	this.mapNotesN = notes.length;      // the wind arrow goes above the notes
	if (this.replay && this.replayHtml) html += this.replayHtml();
	if (this.mapToolsHtml) html += this.mapToolsHtml();
	return { bg: r.bg, rt: r.rt, tr: r.tr, tf: r.tf, fg: r.fg, ovl: html };
};

// the profile: the plan's route (with the terrain under it when TERRAIN is on), or without a
// plan and TERRAIN on, the ground straight ahead (20 nm)
BatcUi.prototype.mapProfHtml = function () {
	var st = this.settings, c = this.options.charts, w = this.mapW || 800;
	if (!st.mapProfile) return "";
	var terrainOn = c && st.mapTerrain;
	if (this.ofp) {
		return profileHtml({ w: w, h: this.profH(), ofp: this.ofp, sim: this.sim, fontPx: FONT_PX[st.font] || 15,
			terrain: terrainOn ? c.routeProfile(this.ofp.fixes, Math.min(240, Math.round(w / 4))) : null });
	}
	if (terrainOn && this.sim) return aheadProfileHtml({ w: w, h: this.profH(), sim: this.sim, terrain: c.trackProfile(this.sim, 20, 80) });
	return "";
};

BatcUi.prototype.profH = function () {
	return Math.round((FONT_PX[this.settings.font] || 15) * 6.5);
};

// ---- TAXI page ----------------------------------------------------------------------------
// The airport is the departure or destination of the flight (BeyondATC, else SimBrief)
// the aircraft is at. Its layout comes from the sim (airport module); the route is
// worked out from BeyondATC's taxi clearance over the taxi network of the sim.

BatcUi.prototype.pollTaxi = function () {
	var self = this, st = this.settings, now = Date.now(), t = this.taxi, s = this.sim;
	this.apLink.timeouts(8000);
	if (st.taxiTraffic) { this.feed.start(); this.readFeed(); } else this.feed.stop();
	// Is the airport module there? Asked at once when the page opens, then (while it stays
	// silent) less and less often: 5, 10, 20, 40, 80 s. Every question gets an answer
	// that waits while the sim is paused, so no steady stream of them.
	if (!this.apLink.module) {
		if (now - (this.apPingAt || 0) > 5000 * Math.pow(2, Math.min(this.apPingN || 0, 4))) {
			this.apPingAt = now;
			this.apPingN = (this.apPingN || 0) + 1;
			this.apLink.ping();
		}
	} else this.apPingN = 0;
	var list = [];
	var add = function (c) { c = String(c || "").toUpperCase(); if (/^[A-Z0-9]{3,8}$/.test(c) && list.indexOf(c) < 0) list.push(c); };
	if (this.progress) { add(this.progress.from); add(this.progress.to); }
	if (this.ofp) { add(this.ofp.origin.ident); add(this.ofp.dest.ident); }
	t.list = list;
	// One airport at a time, in the order departure - destination, and the next one only
	// when the aircraft is not at the one before (loaded and more than 6 km away, or it
	// could not be loaded). Shown is the nearest loaded one within 15 km. A failed one is
	// asked again after 30 s, 1, 2, 4, 5 minutes - at once when its answer has come in
	// meanwhile (it waited while the sim was paused and found nobody waiting).
	var best = null, bd = 15000, heard = this.apLink.heard || {};
	for (var li = 0; li < list.length; li++) {
		var icao = list[li], a = this.airports[icao];
		if (a && a.busy) break;
		if (a && a.ap) {
			if (!s) break;
			var ap0 = airportXY(a.ap, s.lat, s.lon), d0 = Math.sqrt(ap0.x * ap0.x + ap0.y * ap0.y);
			if (d0 < bd) { bd = d0; best = a.ap; }
			if (d0 < 6000) break;
			continue;
		}
		var late = !!a && heard[icao] > a.at;
		if (a && !late && now - a.at < Math.min(300000, 30000 * Math.pow(2, Math.min((a.tries || 1) - 1, 4)))) continue;
		this.loadAirport(icao, a && !late ? (a.tries || 0) + 1 : 1);
		// answered at once (no module, or a test): look at this airport again right away
		if (!this.airports[icao].busy) { li--; continue; }
		break;
	}
	if (t.ap !== best) { t.ap = best; t.route = null; t.key = ""; t.prog = null; }
	if (!best) { t.me = null; return; }
	var me = s ? airportXY(best, s.lat, s.lon) : null;
	if (me) me.hdg = s.hdg || 0;
	t.me = me;
	var clr = this.taxiClearance();
	t.clr = clr;
	var key = clr ? [best.icao, clr.rwy, clr.via.join(","), clr.hp, clr.hold, clr.gate].join("|") : "";
	if (!clr || !me) { t.route = null; t.key = key; t.prog = null; t.stop = null; t.viaAt = 0; t.routeSig = ""; return; }
	if (key !== t.key) t.viaAt = 0;
	var again = key !== t.key || !t.route || t.route.nodes.length < 2;
	if (!again) {
		t.prog = taxiProgress(best, t.route, me);
		// how far through the clearance we are: the taxiway under the aircraft while it is on the route
		if (t.prog && t.prog.off < 40 && t.prog.cur) {
			var vi = clr.via.indexOf(t.prog.cur, t.viaAt || 0);
			if (vi > (t.viaAt || 0)) t.viaAt = vi;
		}
		// far off the route (another way taken): a new route from here
		if (t.prog && t.prog.off > 70) again = true;
	}
	if (again && (key !== t.key || now - (t.routedAt || 0) > 5000)) {
		t.routedAt = now;
		// Worked out anew only when something changed: the clearance, the point of the taxi
		// network the aircraft is nearest to, or how far through the clearance it is. A new
		// route starts with the taxiway we were last on - not with the first one of the
		// clearance again (that led back to the stand).
		var viaAt = key === t.key ? (t.viaAt || 0) : 0;
		var sig = key + "|" + nearestNode(best, me, 400) + "|" + viaAt;
		if (key !== t.key || sig !== t.routeSig) {
			t.key = key;
			t.routeSig = sig;
			t.route = taxiRoute(best, me, clr.via.slice(viaAt), clr.rwy, clr);
		}
		t.prog = t.route ? taxiProgress(best, t.route, me) : null;
	}
	// the route stops at the hold short point of a runway crossing until ATC clears it
	t.stop = t.route ? routeStop(t.route, t.prog, clr.cross) : null;
};

// ask the airport module for an airport (this.apForce: read it from the sim again)
BatcUi.prototype.loadAirport = function (icao, tries) {
	var self = this, force = !!this.apForce;
	this.apForce = false;
	this.airports[icao] = { busy: true, at: Date.now(), tries: tries };
	this.apLink.get(icao, function (err, ap) {
		self.airports[icao] = { ap: ap || null, err: err || "", at: Date.now(), tries: tries };
		self.dirty();
	}, force);
};

// BeyondATC's taxi clearance: its info boxes (TAXI TO RUNWAY / TAXI VIA) and the
// last ATC message with a taxi clearance (shown, and used when a box is missing)
// BeyondATC's boxes: "Taxi to Runway", "Taxi to Gate/Ramp/Cargo", "Taxi Via", "Hold Short", "Cross Runway"
BatcUi.prototype.taxiClearance = function () {
	var rwy = "", via = [], text = "", at = 0, hold = "", boxCross = [];
	this.infoBoxes.forEach(function (b) {
		var title = String(b.title || "").toUpperCase(), v = b.lines.join(" ");
		if (/^TAXI TO (RUNWAY|RWY|HOLD)/.test(title) || title === "TAXI TO") rwy = parseRunway(v);
		else if (/^TAXI VIA/.test(title)) via = parseVia(v);
		else if (/^HOLD SHORT/.test(title)) hold = parseRunway(v);
		else if (/^CROSS/.test(title)) v.split(/[,\/&]|\band\b/i).forEach(function (p) { var r = parseRunway(p); if (r) boxCross.push(r); });
	});
	// The newest ATC line to us that really is a taxi clearance (a line like "cross runway
	// 04, continue taxi" is none and is passed over). A take-off or landing clearance ends
	// the search: what was said before it is over, so the taxi clearance of the departure
	// does not draw a route at the destination.
	var c = null, at2 = -1, phase = 0;      // phase: first log line of this taxi phase
	for (var i = this.log.length - 1; i >= 0; i--) {
		var e = this.log[i];
		if (e.kind !== "atc") continue;
		if (/\bcleared\s+(?:for\s+take-?\s?off|to\s+land)\b/i.test(e.text)) { phase = i + 1; break; }
		if (!/\btaxi\b/i.test(e.text)) continue;
		var pc = parseClearance(e.text);
		if (pc.rwy || pc.via.length || pc.hold || pc.gate) { c = pc; text = e.text; at = e.at; at2 = i; break; }
	}
	if (!c) c = { rwy: "", via: [], hp: "", hold: "", gate: "" };
	if (!rwy) rwy = c.rwy;
	if (!via.length) via = c.via;
	if (!hold) hold = c.hold;
	// the named holding point only when it belongs to that runway
	var hp = c.hp && (!c.rwy || c.rwy === rwy) ? c.hp : "";
	var gate = rwy ? "" : c.gate;
	if (!rwy && !via.length && !hold && !gate) return null;
	// runway crossings ATC cleared: in the clearance itself or in an ATC message after it
	var cross = parseCrossings(text);
	boxCross.forEach(function (r) { if (cross.indexOf(r) < 0) cross.push(r); });
	// ... by its place in the log, not by its time (the history after a reconnect comes in
	// one burst with the same time). Without a clearance line in the log (boxes only):
	// every line since the last take-off / landing clearance.
	for (var k = at2 >= 0 ? at2 + 1 : phase; k < this.log.length; k++) {
		var m = this.log[k];
		if (m.kind !== "atc") continue;
		parseCrossings(m.text).forEach(function (r) { if (cross.indexOf(r) < 0) cross.push(r); });
	}
	return { rwy: rwy, via: via, hp: hp, hold: hold, gate: gate, text: text, at: at, cross: cross };
};

// what the TAXI TO box shows: "D1 RWY 05", "RWY 05", "STAND B2"
function taxiTarget(c) {
	if (!c) return "";
	if (c.rwy) return (c.hp ? c.hp + " " : "") + "RWY " + c.rwy;
	if (c.gate) return "STAND " + c.gate;
	return "";
}

BatcUi.prototype.taxiClrHtml = function () {
	var c = this.taxi.clr;
	if (!c) return '<div class="bx-txclr none">No taxi clearance yet - request taxi on the ATC page. The route appears here with the clearance.</div>';
	var when = "";
	if (c.at) { var d = new Date(c.at); when = (d.getHours() < 10 ? "0" : "") + d.getHours() + ":" + (d.getMinutes() < 10 ? "0" : "") + d.getMinutes(); }
	return '<div class="bx-txclr"><span class="bx-txclrk">ATC' + (when ? " " + when : "") + "</span>" +
		esc(ascii(c.text || ("Taxi" + (taxiTarget(c) ? " to " + taxiTarget(c) : "") + (c.via.length ? " via " + c.via.join(", ") : "") +
			(c.hold ? ", hold short of runway " + c.hold : "")))) + "</div>";
};

BatcUi.prototype.taxiInfoHtml = function () {
	var t = this.taxi, c = t.clr, pr = t.prog, s = this.sim, dash = '<span class="bx-dim">--</span>';
	var via = dash;
	if (c && c.via.length) {
		var cur = pr ? pr.cur : "", nxt = pr && pr.next ? pr.next.name : "";
		via = c.via.map(function (v) {
			var miss = t.route && t.route.missing.indexOf(v) >= 0;
			return '<span class="bx-txvia' + (v === cur ? " now" : v === nxt ? " next" : "") + (miss ? " miss" : "") + '"' +
				(miss ? tip(v + " is not a taxiway of this airport in the sim") : "") + ">" + esc(v) + "</span>";
		}).join("");
	}
	var next = dash, left = dash, sp = t.stop;
	if (pr && sp) {
		// the next turn before the stop, else the hold short line itself
		var kind = t.route.kind, endAt = sp.cross ? "HOLD SHORT " + sp.cross.name : kind === "gate" ? "STAND " + t.route.rwy : kind ? "HOLD SHORT " + t.route.rwy : "";
		if (pr.next && pr.next.dist < sp.dist - 5) next = (pr.next.turn ? pr.next.turn + " " : "") + "onto " + esc(pr.next.name) + ' <span class="bx-dim">' + Math.round(pr.next.dist / 10) * 10 + " m</span>";
		else if (endAt) next = esc(endAt) + ' <span class="bx-dim">' + Math.round(sp.dist / 10) * 10 + " m</span>";
		var kt = Math.max(s ? s.gs : 0, 12);
		left = (sp.dist / 1000).toFixed(1) + ' km <span class="bx-dim">' + Math.max(1, Math.round(sp.dist / (kt * 0.5144) / 60)) + " min</span>";
	}
	return infoRows([[
		c && c.hold ? { title: "HOLD SHORT", value: "RWY " + esc(c.hold), w: 13 } : { title: "TAXI TO", value: taxiTarget(c) ? esc(taxiTarget(c)) : dash, w: 13 },
		{ title: "VIA", value: via, w: 37 },
		{ title: "NEXT", value: next, w: 20 },
		{ title: "TO HOLD", value: left, w: 15 },
		{ title: "GS", value: s ? Math.round(s.gs) + " kt" : dash, w: 15 },
	]]);
};

BatcUi.prototype.taxiCtlHtml = function () {
	var st = this.settings, t = this.taxi;
	var h = '<div class="bx-mapctl"><div class="bx-mapseg">' + seg([
		{ a: "taxi-mode", x: "route", html: "Route", on: this.taxiMode === "route", tip: "Show the whole taxi route (drag the map to move it by hand)" },
		{ a: "taxi-mode", x: "plane", html: "Plane", on: this.taxiMode === "plane", tip: "Follow the aircraft" },
		{ a: "taxi-mode", x: "all", html: "All", on: this.taxiMode === "all", tip: "Show the whole airport" },
	]) + "</div>" +
		'<button type="button" class="bx-step" data-a="taxi-zoom" data-x="-1"' + tip("Zoom in (or mouse wheel over the map)") + ">-</button>" +
		'<span class="bx-maprange"' + (this.taxiMode === "free" ? tip("Moved by hand - ROUTE, PLANE or ALL to go back") : "") + ">" +
		(this.taxiMode === "plane" ? this.taxiRange + " M" : this.taxiMode === "free" && this.taxiView ? Math.round(this.taxiView.mpp * (this.mapH || 420) / 2 / 10) * 10 + " M" : "FIT") + "</span>" +
		'<button type="button" class="bx-step" data-a="taxi-zoom" data-x="1"' + tip("Zoom out (or mouse wheel over the map)") + ">+</button>" +
		'<button type="button" class="bx-toggle' + (st.taxiTrackUp ? " on" : "") + '" data-a="taxi-layer" data-x="taxiTrackUp"' +
		tip("Track up: the map turns with your heading (PLANE view). Off: north up") + ">" + (st.taxiTrackUp ? "TRK UP" : "N UP") + "</button>";
	var info, warn = false;
	if (t.ap) {
		info = t.ap.icao + (t.ap.name ? " " + ascii(t.ap.name) : "") + " - " + t.ap.edges.length + " taxi paths from the sim";
		if (t.route && t.route.missing.length) { info = "Not in the sim scenery: " + t.route.missing.join(", ") + " - route goes the nearest way"; warn = true; }
		else if (t.clr && !t.route) { info = "No route found for this clearance in the sim layout"; warn = true; }
		else if (t.route && !t.route.kind && (t.clr.rwy || t.clr.gate || t.clr.hold)) {
			info = "The end of the clearance (" + (t.clr.hold ? "runway " + t.clr.hold : t.clr.rwy ? "runway " + t.clr.rwy : "stand " + t.clr.gate) +
				") is not in the sim scenery - the route is shown as far as the taxiways go";
			warn = true;
		}
	} else info = this.taxiStatus();
	h += '<span class="bx-mapinfo' + (warn ? " warn" : "") + '"' + tip(info) + ">" + esc(info) + "</span>" +
		'<button type="button" class="bx-mini" data-a="taxi-reload"' + tip("Load the airport layout from the sim again") + ">RELOAD</button></div>";
	h += '<div class="bx-maplayers"><span class="bx-maplayk">SHOW</span>' + TAXI_LAYERS.map(function (l) {
		return '<button type="button" class="bx-layer' + (st[l[0]] ? " on" : "") + '" data-a="taxi-layer" data-x="' + l[0] + '"' + tip(l[2]) + ">" + l[1] + "</button>";
	}).join("") + "</div>";
	return h;
};

// why there is no airport (yet)
BatcUi.prototype.taxiStatus = function () {
	var self = this, t = this.taxi;
	if (!t.list.length) return "Start a flight in BeyondATC (or load a SimBrief plan): the page shows the airport of the flight you are at.";
	var errs = [], busy = false, loaded = [];
	t.list.forEach(function (icao) {
		var a = self.airports[icao];
		if (!a || a.busy) busy = true;
		else if (a.ap) loaded.push(icao);
		else if (a.err) errs.push(icao + ": " + a.err);
	});
	if (loaded.length && !this.sim) return "No aircraft position (not in the sim).";
	if (loaded.length) return "You are not at " + loaded.join(" or ") + ".";
	if (busy) return "Loading the airport layout from the sim...";
	return errs.join(" - ") || "No airport layout.";
};

BatcUi.prototype.taxiBoxHtml = function () {
	var st = this.settings, t = this.taxi;
	if (!t.ap) {
		var mod = this.apLink.module;
		return { bg: "", tf: "", fg: "", ovl: '<div class="bx-mapempty">' + esc(this.taxiStatus()) + "<br><br>" +
			'<span class="bx-dim">The airport layout comes from the sim through the BATCtoEFB airport module (modules folder of the package)' +
			(mod ? " - module " + esc(mod) + " is running." : " - no answer from it yet. After installing, restart the sim.") + "</span></div>" };
	}
	var traffic = null;
	if (st.taxiTraffic && this.feedGround && Date.now() - this.feedAt < 20000) {
		var ap = t.ap;
		traffic = this.feedGround.map(function (a) {
			var p = airportXY(ap, a.lat, a.lon);
			return { x: p.x, y: p.y, hdg: a.hdg, cs: a.cs, parked: a.parked };
		}).filter(function (a) { return Math.abs(a.x) < 6000 && Math.abs(a.y) < 6000; });
	}
	var sp = t.stop;
	var r = taxiMapHtml({ w: this.mapW || 800, h: this.mapH || 420, ap: t.ap, route: t.route, prog: t.prog, me: t.me, traffic: traffic,
		stop: sp ? sp.idx : -1, stopLabel: sp && sp.cross ? "HOLD SHORT " + sp.cross.name : sp && t.route && t.route.kind === "hold" ? "HOLD SHORT " + t.route.rwy : "",
		mode: this.taxiMode === "route" && !t.route ? "all" : this.taxiMode, view: this.taxiView, range: this.taxiRange, trackUp: st.taxiTrackUp,
		layers: { route: st.taxiRoute, names: st.taxiNames, hold: st.taxiHold, traffic: st.taxiTraffic, gates: st.taxiGates } });
	this.taxiLastView = r.view;
	// north mark, legend and notes: a layer of their own on top (they change rarely)
	var ovl = '<div class="bx-mapnorth">' + (r.view && r.view.rot ? "TRK UP" : "N") + "</div>" +
		'<div class="bx-txlegend"><span class="bx-txlg own"></span>YOU<span class="bx-txlg ai"></span>AI TRAFFIC<span class="bx-txlg park"></span>PARKED' +
		'<span class="bx-txlg rt"></span>ROUTE<span class="bx-txlg hs"></span>HOLD SHORT</div>' +
		(t.route ? '<div class="bx-txsrc">Route: worked out by the app from the ATC taxi clearance</div>' : "");
	if (!t.me) ovl += '<div class="bx-mapnote">No aircraft position</div>';
	return { bg: r.bg, tf: r.tf, fg: r.fg, ovl: ovl };
};

// the layers of a map box (each one a region that fills the box)
function mapLayers(names) {
	// "bx-moves": shifted with the mouse while the map is dragged (not the notes on top)
	return names.map(function (n) { return '<div class="bx-taxilayer' + (/ovl$/.test(n) ? "" : " bx-moves") + '" data-r="' + n + '"></div>'; }).join("");
}



// the window class with MAP and TAXI installed
export { BatcUi };
