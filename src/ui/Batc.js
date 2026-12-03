// BATCtoEFB - the window (EFB app page; also shown by tools/preview/preview.html).
//
// A client of the BeyondATC app like the BeyondATC Toolbar 3.1: same WebSocket
// protocol (see proto.js), same functions, laid out for the tablet in one column:
//   ATC     radios + callsign, ATIS (D-ATIS text), info boxes (taxi, clearance ...),
//           ATC log | actions (two columns)
//   FREQ    stations of departure / destination, tune COM1 / COM2
//   SETUP   options (auto respond / tune, log filters), BeyondATC settings
//           (taxi arrows, audio, voices, AI traffic) + text size
// Full-page states: not connected, main menu (start a flight), loading.
// Overlays: app prompts (yes / no), warnings / errors, quit flight, pickers.
// Hover information (data-tip) like the toolbar's tooltips.
//
// Written for the sim's HTML engine (Coherent GT): ASCII text only (app texts
// are converted), no flex gap, no grid, no flex-wrap, no :empty; content keeps
// its natural height and scrolls. The page is cut into regions; a region is
// only replaced when its HTML changes, so clicks are not lost.
//
// Usage: var ui = new BatcUi(sectionElement, { efb: true }); ui.start(); ui.show(true); ... ui.stop();

import { translateHtml, translateText, NO_TRANSLATE } from "./i18n.js";
import {
	ascii, esc, attr, thousands, splitMessage, parseJson, logEntry, logVisible, parseActions, parseFacility,
	parseCom2, parseInfoBoxes, parseLoadState, parseDatis, parseFrequencies, commsBusy, commsCaption,
} from "./proto.js";
import { BatcLink } from "./link.js";

/* global APP_VERSION, GetStoredData, SetStoredData, Coherent */

var STORE_KEY = "BATCtoEFB_Settings_v1";
var FONT_PX = { S: 13, M: 15, L: 17, XL: 20 };
var LOG_MAX = 400;
var ECHO_MS = 2500;         // ignore the app's echo of a setting changed here for this long
var VERSION = (function () { try { return APP_VERSION; } catch (e) { return "dev"; } })();
// settings of the core pages; the MAP / TAXI module (pages-maps.js) adds its own
var DEFAULTS = { font: "M", showTraffic: true, showCpdlc: true, lang: "en" };
// the page buttons: which pages there are is decided per window (pages())
var PAGE_INFO = {
	atc: ["ATC", "Radios, ATIS, actions and the ATC log"], freq: ["Freq", "Frequencies of departure and destination"],
	map: ["Map", "Map with your position and the SimBrief route"], taxi: ["Taxi", "Airport map with your taxi route"],
	link: ["Map / Taxi", "MAP, TAXI and the whole app on your phone, tablet or browser (BATCtoEFB Link)"], setup: ["Setup", "Settings"],
	brief: ["Brief", "SimBrief briefing, flight times, stopwatch, notes and your recorded flights"],
};

var ICON_HOME = '<svg viewBox="0 0 24 24"><path d="M12 3 2 11.5h3V21h5.5v-6h3v6H19v-9.5h3z"/></svg>';
var ICON_UP = '<svg viewBox="0 0 24 24"><path d="M12 7 20 16H4z"/></svg>';
var ICON_DOWN = '<svg viewBox="0 0 24 24"><path d="M12 17 4 8h16z"/></svg>';
var ICON_SOUND = '<svg viewBox="0 0 24 24"><path d="M3 9v6h4l5 4V5L7 9z"/><path d="M15.5 7.6l1.3-1.5C18.8 7.7 20 9.7 20 12s-1.2 4.3-3.2 5.9l-1.3-1.5c1.5-1.2 2.5-2.7 2.5-4.4s-1-3.2-2.5-4.4z"/></svg>';

function loadSettings() {
	var s = {};
	try {
		var raw = typeof GetStoredData === "function" ? GetStoredData(STORE_KEY) : "";
		s = raw ? JSON.parse(raw) : {};
	} catch (e) { s = {}; }
	var out = {};
	Object.keys(DEFAULTS).forEach(function (k) {
		out[k] = s && s[k] !== undefined && typeof s[k] === typeof DEFAULTS[k] ? s[k] : DEFAULTS[k];
	});
	if (!FONT_PX[out.font]) out.font = "M";
	return out;
}

function actionOf(el, stop) {
	while (el && el !== stop) {
		if (el.getAttribute && el.getAttribute("data-a")) return el;
		el = el.parentNode;
	}
	return null;
}

function seg(items, cls) {
	return '<div class="bx-seg' + (cls ? " " + cls : "") + '">' + items.map(function (it) {
		return '<button type="button" class="' + (it.on ? "on" : "") + '" data-a="' + it.a + '" data-x="' + attr(it.x) + '"' + tip(it.tip) + ">" + it.html + "</button>";
	}).join("") + "</div>";
}

// hover information (shown by BatcUi.hookTips)
function tip(text) {
	return text ? ' data-tip="' + attr(ascii(text)) + '"' : "";
}

function toggle(on, a, x, locked, tipText) {
	// every switch says what a tap does (its row may say more)
	var t = tipText || (locked ? "Not available now" : on ? "On - tap to switch it off" : "Off - tap to switch it on");
	if (locked) return '<button type="button" class="bx-toggle lock"' + tip(t) + ">" + (on ? "ON" : "OFF") + "</button>";
	return '<button type="button" class="bx-toggle' + (on ? " on" : "") + '" data-a="' + a + '" data-x="' + attr(x) + '"' + tip(t) + ">" + (on ? "ON" : "OFF") + "</button>";
}


// ---- Window -----------------------------------------------------------------------------

export function BatcUi(root, options) {
	var self = this;
	this.root = root;
	this.options = options || {};
	this.settings = loadSettings();
	this.page = this.options.pages ? this.options.pages[0] : "atc";
	this.visible = !!this.options.visible;
	this.connected = false;
	this.loadState = { stage: "ready", text: "", pct: -1, vfr: false, loggedIn: true };
	this.appError = null;
	this.appPrompt = null;
	this.quitAsk = false;
	this.picker = null;
	this.app = null;            // settings of the BeyondATC app
	this.localSetAt = {};
	this.stepTimers = {};
	this.autoTune = false;
	this.autoRespond = false;
	this.radioMuted = { com1: false, com2: false };
	this.log = [];
	this.resyncUntil = 0;
	this.resyncDone = true;
	this.taxiOff = false;       // switch taxi arrows OFF with the next settings (new connection / flight)
	this.wipeAll("No Station Tuned");
	this.focused = null;        // text field with the input focus (Coherent GT focus handling)
	this.pendingRender = false;
	this.guid = "BATCtoEFB_" + Math.floor(Math.random() * 1e9);
	// the connection to BeyondATC (a device page gets the lines from BATCtoEFB Link instead)
	this.link = this.options.link || new BatcLink({ port: this.options.port });
	this.link.onOpen = function () { self.onOpen(); };
	this.link.onClose = function (was) { self.onClose(was); };
	this.link.onMessage = function (text) { self.onMessage(text); };
	if (this.mapsInit) this.mapsInit();     // MAP / TAXI pages, when pages-maps.js is loaded
	this.build();
}

BatcUi.prototype.start = function () {
	this.link.start();
	if (this.mapsStart) this.mapsStart();
	this.render();
};

BatcUi.prototype.stop = function () {
	this.link.stop();
	if (this.mapsHidden) this.mapsHidden();
	this.show(false);
};

// on screen or not: layout checks and rendering run only while visible
BatcUi.prototype.show = function (on) {
	var self = this;
	this.visible = !!on;
	clearInterval(this.layoutTimer);
	// closed: no traffic feed, and the text field gives the keyboard back to the sim
	if (!on) { if (this.mapsHidden) this.mapsHidden(); this.releaseFocus(); if (this.endDrags) this.endDrags(); return; }
	this.layoutTimer = setInterval(function () { self.checkSize(); }, 1000);
	this.link.wake();          // not connected: try now (the retries get slow while BeyondATC is away)
	this.logToTop = true;
	if (this.page !== "setup") this.requestFrequencies();     // ATIS card (ATC) and FREQ page
	this.send("settings");     // fresh values when the app is opened (it may have run in the background for a while)
	if (this.mapsShown) this.mapsShown();
	this.render();
};

BatcUi.prototype.save = function () {
	try { if (typeof SetStoredData === "function") SetStoredData(STORE_KEY, JSON.stringify(this.settings)); } catch (e) { /* ignore */ }
};

BatcUi.prototype.send = function (text) {
	return this.link.send(text);
};

// ---- Connection and messages --------------------------------------------------------

BatcUi.prototype.onOpen = function () {
	var self = this;
	this.connected = true;
	this.loadState = { stage: "loading", text: "Connecting...", pct: -1, vfr: false, loggedIn: true };
	clearTimeout(this.connectingTimer);
	this.connectingTimer = setTimeout(function () {
		if (self.loadState.text === "Connecting...") { self.loadState = { stage: "ready", text: "", pct: -1, vfr: false, loggedIn: true }; self.dirty(); }
	}, 2500);
	this.facility = parseFacility("No Station Tuned|");
	// the history from atc_log replaces the log (it arrives right after the request)
	this.resyncUntil = Date.now() + 2500;
	this.resyncDone = false;
	this.send("atc_log");
	this.requestFrequencies();
	this.taxiOff = true;
	clearInterval(this.settingsTimer);
	this.send("settings");
	this.settingsTimer = setInterval(function () {
		if (self.app || !self.link.isOpen()) { clearInterval(self.settingsTimer); return; }
		self.send("settings");
	}, 3000);
	this.dirty();
};

BatcUi.prototype.onClose = function (wasConnected) {
	clearInterval(this.settingsTimer);
	if (!wasConnected && !this.connected) { this.dirty(); return; }
	this.connected = false;
	if (this.appError && !this.appError.fatal) this.appError = null;
	this.appPrompt = null;
	this.quitAsk = false;
	this.picker = null;
	this.app = null;
	this.autoTune = false;
	this.autoRespond = false;
	var log = this.log;
	this.wipeAll("No Station Tuned");
	this.log = log;                // the log stays readable while BeyondATC is away
	this.dirty();
};

BatcUi.prototype.wipeAll = function (facilityText) {
	this.log = [];
	this.freqData = null;
	this.freqSub = 0;
	this.atisPick = "";
	this.datis = {};
	this.pendingDatis = [];
	this.progress = null;
	this.actions = [];
	this.actionSent = "";
	this.comms = { mode: "ready", text: "" };
	this.infoBoxes = [];
	this.com2 = null;
	this.callsign = null;
	this.facility = parseFacility(facilityText + "|");
};

BatcUi.prototype.addLog = function (entry) {
	if (!this.resyncDone && Date.now() < this.resyncUntil) { this.log = []; this.resyncDone = true; }
	if (!entry.at) entry.at = Date.now();
	this.log.push(entry);
	if (this.log.length > LOG_MAX) this.log.splice(0, this.log.length - LOG_MAX);
};

BatcUi.prototype.onMessage = function (raw) {
	var m = splitMessage(raw);
	var b = m.body, o;
	var entry = logEntry(m.type, b);
	if (entry) { this.addLog(entry); this.dirty(); return; }
	switch (m.type) {
		case "Facility": this.facility = parseFacility(b); break;
		case "Com2": this.com2 = parseCom2(b); break;
		case "RadioMute":
			o = parseJson(b);
			if (o && typeof o === "object") this.radioMuted = { com1: !!o.com1, com2: !!o.com2 };
			break;
		case "Callsign":
			o = parseJson(b);
			this.callsign = o && o.full ? { full: String(o.full), shortForm: o.shortForm ? String(o.shortForm) : "" } : null;
			break;
		case "Actions":
			this.actions = parseActions(b);
			this.actionSent = "";
			break;
		case "AutoTune": this.autoTune = b.trim() === "true"; break;
		case "AutoRespond": this.autoRespond = b.trim() === "true"; break;
		case "CommsState":
			o = parseJson(b);
			if (o && typeof o === "object") this.comms = { mode: o.mode || "ready", text: o.text || "" };
			break;
		case "InfoBoxes": this.infoBoxes = parseInfoBoxes(b); break;
		case "Frequencies":
			o = parseFrequencies(b);
			if (o) { this.freqData = o; if (this.freqSub >= o.airports.length) this.freqSub = 0; }
			break;
		case "DATIS": this.pendingDatis.push(parseDatis(b)); return;
		case "DATIS_END":
			var d = {};
			this.pendingDatis.forEach(function (x) { if (x.icao) d[x.icao] = { letter: x.letter, text: x.text }; });
			this.datis = d;
			this.pendingDatis = [];
			break;
		case "Progress":
			o = parseJson(b);
			this.progress = o && o.from && o.to ? o : null;
			break;
		case "Settings":
			o = parseJson(b);
			if (o && typeof o === "object") this.applyAppSettings(o);
			break;
		case "Wipe":
			this.wipeAll("No Station Tuned");
			if (this.mapsWipe) this.mapsWipe();
			this.taxiOff = true;
			this.appPrompt = null;
			this.loadState = { stage: "loading", text: "Loading Flight...", pct: -1, vfr: false, loggedIn: true };
			break;
		case "LoadState":
			var before = this.loadState.stage;
			this.loadState = parseLoadState(b);
			if (this.loadState.stage === "ready" && before !== "ready") { this.taxiOff = true; this.refreshFreqPage(); this.send("settings"); }
			break;
		case "AppError":
			o = parseJson(b);
			this.appError = o && typeof o === "object" ? { text: String(o.text || ""), fatal: !!o.fatal } : null;
			break;
		case "Prompt":
			o = parseJson(b);
			this.appPrompt = o && typeof o === "object" && o.id ? o : null;
			break;
		default:
			// Pong, ToolbarVersion, HideActions, CPDLCCode, QueuedAction, Donut: not used (like the toolbar)
			return;
	}
	this.dirty();
};

// settings from the app; a value changed here a moment ago wins over the echo
BatcUi.prototype.applyAppSettings = function (o) {
	var now = Date.now(), old = this.app || {};
	var self = this;
	Object.keys(this.localSetAt).forEach(function (k) {
		if (now - self.localSetAt[k] < ECHO_MS && old[k] !== undefined) o[k] = old[k];
	});
	this.app = o;
	// Taxi arrows are OFF at the start of every flight and after (re)connecting:
	// BeyondATC may still report ON from an earlier flight. Only the pilot switches
	// them on (BeyondATC accepts that after a taxi clearance).
	// A device of BATCtoEFB Link (options.remote) joins a running flight: it leaves them alone.
	if (this.taxiOff && this.options.remote) this.taxiOff = false;
	if (this.taxiOff && o.taxiArrowsShown !== undefined) {
		this.taxiOff = false;
		if (o.taxiArrowsShown) {
			o.taxiArrowsShown = false;
			this.sendSetting("taxiArrowsShown", false);
		}
	}
};

BatcUi.prototype.sendSetting = function (key, value) {
	var self = this;
	this.localSetAt[key] = Date.now();
	this.send("set_setting: " + JSON.stringify({ key: key, value: value }));
	// BeyondATC may refuse a value (taxi arrows only after a taxi clearance):
	// ask again once the echo protection is over, so the switch shows the truth
	clearTimeout(this.resyncTimer);
	this.resyncTimer = setTimeout(function () { self.send("settings"); }, ECHO_MS + 500);
};

BatcUi.prototype.requestFrequencies = function () {
	this.send("datis");
	this.send("frequencies");
};

BatcUi.prototype.refreshFreqPage = function () {
	var self = this;
	clearTimeout(this.freqRefreshTimer);
	if (this.page === "setup") return;
	this.requestFrequencies();
	this.freqRefreshTimer = setTimeout(function () {
		if (self.page !== "setup" && self.loadState.stage === "ready") self.requestFrequencies();
	}, 2000);
};

BatcUi.prototype.flightUi = function () {
	var st = this.loadState.stage;
	return this.connected && (st === "ready" || st === "turnaround");
};

// ---- Building and events ----------------------------------------------------------------

BatcUi.prototype.build = function () {
	var self = this;
	this.root.classList.add("bx-main");
	this.root.innerHTML = '<div class="bx-scroll"><div data-r="head"></div><div data-r="body"></div></div>' +
		'<div class="bx-ovl bx-hidden"></div><div class="bx-toast bx-hidden"></div><div class="bx-tip bx-hidden"></div>';
	this.scroll = this.root.querySelector(".bx-scroll");
	this.ovl = this.root.querySelector(".bx-ovl");
	this.toastEl = this.root.querySelector(".bx-toast");
	this.tipEl = this.root.querySelector(".bx-tip");
	this.regions = {};
	this.cache = {};
	this.root.addEventListener("click", function (e) { self.onClick(e); });
	this.hookTips();
	this.hookLogScroll();
	this.hookFocusRelease();
	this.applyFont();
};

BatcUi.prototype.onClick = function (e) {
	var el = actionOf(e.target, this.root);
	if (!el) {
		// a tap on the map of the device page (no button): what is there
		if (this.mapsTap && this.mapsTap(e)) this.render();
		return;
	}
	e.stopPropagation();
	this.action(el.getAttribute("data-a"), el.getAttribute("data-x") || "");
	this.render();
};

BatcUi.prototype.action = function (a, x) {
	var s = this.settings, app = this.app, self = this;
	switch (a) {
		case "page":
			if (this.page !== x) { this.page = x; this.scroll.scrollTop = 0; this.logToTop = true; }
			if (x !== "setup") this.requestFrequencies();
			if (x === "setup") this.send("settings");
			if (this.mapsPage) this.mapsPage(x);
			break;
		case "action":
			if (this.actions.indexOf(x) < 0) { this.flash("The actions have changed - try again.", true); break; }
			if (!this.send("set_action: " + x)) { this.flash("Not connected to BeyondATC.", true); break; }
			this.actions = [];
			this.actionSent = x;
			break;
		case "turnaround":
			if (!this.send("turnaround")) break;
			this.loadState = { stage: "download", text: "Starting Turnaround...", pct: -1, vfr: false, loggedIn: true };
			break;
		case "autorespond":
			if (this.send("set_autorespond: " + !this.autoRespond)) this.autoRespond = !this.autoRespond;
			else this.flash("Not connected to BeyondATC.", true);
			break;
		case "autotune":
			if (this.send("set_autotune: " + !this.autoTune)) this.autoTune = !this.autoTune;
			else this.flash("Not connected to BeyondATC.", true);
			break;
		case "show":
			s[x] = !s[x];
			this.save();
			this.logToTop = true;
			break;
		case "start": this.send("start_flight: " + x); break;
		case "quit-ask": this.quitAsk = true; break;
		case "quit-cancel": this.quitAsk = false; break;
		case "quit":
			this.quitAsk = false;
			this.send("quit_to_menu");
			break;
		case "prompt":
			if (this.appPrompt && this.appPrompt.id) this.send("prompt_reply:" + this.appPrompt.id + ":" + (x === "yes" ? "yes" : "no"));
			this.appPrompt = null;
			break;
		case "ack-error":
			this.send("ack_error");
			this.appError = null;
			break;
		case "tune1":
		case "tune2":
			if (this.send((a === "tune1" ? "set_frequency: " : "set_frequency_com2: ") + x)) this.flash((a === "tune1" ? "COM1" : "COM2") + " set to " + x);
			else this.flash("Not connected to BeyondATC.", true);
			break;
		case "fsub": this.freqSub = Number(x) || 0; break;
		case "atis-pick": this.atisPick = x; break;
		case "atis-more": this.atisOpen = !this.atisOpen; break;
		case "log-up": this.scrollLog(-0.6); break;
		case "log-down": this.scrollLog(0.6); break;
		case "freq-refresh": this.requestFrequencies(); this.flash("Frequencies requested"); break;
		case "font": s.font = x; this.save(); this.applyFont(); this.cache = {}; break;
		case "lang": s.lang = x === "de" ? "de" : "en"; this.save(); this.cache = {}; this.ovlHtml = null; break;
		case "set-tog":
			if (!app) break;
			if (x === "taxiArrowsShown") this.taxiOff = false;
			if (x === "navigraphLiveTraffic" && !(app.navigraphLinked && app.navigraphUltimate)) break;
			app[x] = !app[x];
			this.sendSetting(x, app[x]);
			break;
		case "step":
			if (!app) break;
			var p = x.split(":"), key = p[0], d = Number(p[1]);
			var max = key === "voiceVolume" ? 100 : 10;
			var v = Math.max(0, Math.min(max, (parseInt(app[key], 10) || 0) + d));
			if (key === "voiceVolume") v = Math.round(v / 5) * 5;
			app[key] = v;
			this.localSetAt[key] = Date.now();
			clearTimeout(this.stepTimers[key]);
			this.stepTimers[key] = setTimeout(function () { if (self.app) self.sendSetting(key, self.app[key]); }, 500);
			break;
		case "sample": this.send("play_sample: " + x); this.flash("Playing voice sample"); break;
		case "pick": this.openPicker(x); break;
		case "pk-close": this.picker = null; break;
		case "pk-set":
			if (this.picker && app) {
				var k = this.picker.key;
				var val = k === "autoRespondVoice" ? Number(x) : x;
				app[k] = val;
				this.sendSetting(k, val);
			}
			this.picker = null;
			break;
		default:
			if (this.briefAction && this.briefAction(a, x)) break;
			if (this.replayAction && this.replayAction(a, x)) break;
			if (this.mapsAction) this.mapsAction(a, x);
			if (this.linkAction) this.linkAction(a, x);
	}
};

BatcUi.prototype.applyFont = function () {
	this.root.style.fontSize = (FONT_PX[this.settings.font] || 15) + "px";
};

// short message at the bottom of the screen
BatcUi.prototype.flash = function (text, isError) {
	var t = this.toastEl;
	t.textContent = this.settings.lang === "de" ? translateText(String(text)) : ascii(text);
	t.className = "bx-toast" + (isError ? " err" : "");
	clearTimeout(this.toastTimer);
	this.toastTimer = setTimeout(function () { t.className = "bx-toast bx-hidden"; }, isError ? 5000 : 2500);
};

// ---- Rendering --------------------------------------------------------------------------

BatcUi.prototype.dirty = function () {
	var self = this;
	if (!this.visible || this.renderTimer) return;
	this.renderTimer = setTimeout(function () { self.renderTimer = null; self.render(); }, 60);
};

// replace a region only when its HTML changed
BatcUi.prototype.region = function (name, html) {
	// German user interface (SETUP > Language): the finished HTML translated
	if (this.settings.lang === "de" && !NO_TRANSLATE[name]) html = translateHtml(html);
	var el = this.regions[name];
	if (!el || !this.root.contains(el)) {
		el = this.root.querySelector('[data-r="' + name + '"]');
		this.regions[name] = el;
		this.cache[name] = null;
	}
	if (!el || this.cache[name] === html) return false;
	var box = name === "log" ? el.querySelector(".bx-logbox") : null;
	var atTop = !box || box.scrollTop <= 8;
	var top = box ? box.scrollTop : 0;
	el.innerHTML = html;
	this.cache[name] = html;
	this.hookInputs(el);
	if (name === "log") {
		this.layout();
		var nb = el.querySelector(".bx-logbox");
		if (nb) nb.scrollTop = atTop || this.logToTop ? 0 : top;
		this.updateLogBar();
		this.logToTop = false;
	}
	return true;
};

// ---- ATC log scrolling ------------------------------------------------------------------------
// The log box has no native scroll bar (overflow hidden). Mouse wheel over the log,
// the arrows, a click into the track and dragging the thumb scroll only the log,
// never the page around it.

BatcUi.prototype.logBox = function () {
	return this.root.querySelector(".bx-logbox");
};

// scroll by a part of the visible height (negative = up)
BatcUi.prototype.scrollLog = function (pages) {
	var box = this.logBox();
	if (!box) return;
	box.scrollTop = box.scrollTop + Math.round(box.clientHeight * pages);

	this.updateLogBar();
};

BatcUi.prototype.updateLogBar = function () {
	var box = this.logBox(), track = this.root.querySelector(".bx-ltrack"), thumb = this.root.querySelector(".bx-lthumb");
	if (!box || !track || !thumb) return;
	var range = box.scrollHeight - box.clientHeight, th = track.clientHeight;
	if (range <= 1 || !th) { thumb.className = "bx-lthumb bx-hidden"; return; }
	var size = Math.max(Math.round(th * box.clientHeight / box.scrollHeight), 24);
	var top = Math.round((th - size) * Math.min(1, Math.max(0, box.scrollTop / range)));
	thumb.className = "bx-lthumb";
	thumb.style.height = size + "px";
	thumb.style.top = top + "px";
};

function insideClass(el, stop, cls) {
	while (el && el !== stop) {
		if (el.className && typeof el.className === "string" && el.className.indexOf(cls) >= 0) return true;
		el = el.parentNode;
	}
	return false;
}

function insideLog(el, stop) {
	return insideClass(el, stop, "bx-logwrap");
}

BatcUi.prototype.hookLogScroll = function () {
	var self = this, drag = null;
	var px = function () { return FONT_PX[self.settings.font] || 15; };
	var wheel = function (e) {
		// over a map: the map module zooms
		if (self.mapsWheel && self.mapsWheel(e)) return;
		if (!insideLog(e.target, self.root)) return;
		var box = self.logBox();
		if (!box) return;
		var dy;
		if (e.deltaY !== undefined) dy = e.deltaY * (e.deltaMode === 1 ? px() * 1.35 : e.deltaMode === 2 ? box.clientHeight : 1);
		else dy = -(e.wheelDelta || 0) / 120 * px() * 4;
		box.scrollTop = box.scrollTop + dy;

		self.updateLogBar();
		if (e.preventDefault) e.preventDefault();
		if (e.stopPropagation) e.stopPropagation();
	};
	this.root.addEventListener("wheel", wheel, false);
	this.root.addEventListener("mousewheel", wheel, false);     // Coherent GT
	this.root.addEventListener("mousedown", function (e) {
		var el = e.target;
		if (!el || !el.className || typeof el.className !== "string") return;
		var box = self.logBox(), track = self.root.querySelector(".bx-ltrack");
		if (!box || !track) return;
		if (el.className.indexOf("bx-lthumb") >= 0) {
			drag = { y: e.clientY, top: box.scrollTop, thumb: el.offsetHeight };
			self.logDrag = true;

			e.preventDefault();
		} else if (el.className.indexOf("bx-ltrack") >= 0) {
			var thumb = self.root.querySelector(".bx-lthumb");
			var below = thumb && e.clientY > thumb.getBoundingClientRect().bottom;
			self.scrollLog(below ? 0.9 : -0.9);
			e.preventDefault();
		}
	});
	// a drag that never gets its mouseup (button let go off the tablet) ends here too
	this.endDrags = function () { drag = null; self.logDrag = false; if (self.mapsEndDrag) self.mapsEndDrag(); };
	window.addEventListener("blur", function () { self.endDrags(); });
	try { Coherent.on("mousePressOutsideView", function () { self.endDrags(); }); } catch (e) { /* not in the sim */ }
	if (this.mapsHook) this.mapsHook();
	window.addEventListener("mousemove", function (e) {
		if (!drag) return;
		if (e.buttons === 0 || (e.buttons === undefined && e.which === 0)) { drag = null; self.logDrag = false; return; }
		var box = self.logBox(), track = self.root.querySelector(".bx-ltrack");
		if (!box || !track) { drag = null; return; }
		var free = track.clientHeight - drag.thumb;
		if (free > 0) box.scrollTop = drag.top + (e.clientY - drag.y) * (box.scrollHeight - box.clientHeight) / free;

		self.updateLogBar();
	});
	window.addEventListener("mouseup", function () {

		drag = null;
		self.logDrag = false;
	});
};

// ---- Hover information (like the toolbar's tooltips) ----------------------------------------

function tipOf(el, stop) {
	while (el && el !== stop) {
		if (el.getAttribute && el.getAttribute("data-tip")) return el;
		el = el.parentNode;
	}
	return null;
}

BatcUi.prototype.hookTips = function () {
	var self = this;
	this.root.addEventListener("mouseover", function (e) {
		var el = tipOf(e.target, self.root);
		if (el === self.tipTarget) return;
		self.hideTip();
		if (!el) return;
		self.tipTarget = el;
		self.tipTimer = setTimeout(function () { self.showTip(el); }, 400);
	});
	this.root.addEventListener("mouseout", function (e) {
		var to = tipOf(e.relatedTarget, self.root);
		if (!to || to !== self.tipTarget) self.hideTip();
	});
	this.root.addEventListener("mousedown", function () { self.hideTip(); });
	this.scroll.addEventListener("scroll", function () { self.hideTip(); });
};

BatcUi.prototype.hideTip = function () {
	clearTimeout(this.tipTimer);
	this.tipTarget = null;
	if (this.tipEl) this.tipEl.className = "bx-tip bx-hidden";
};

// below the element, or above it near the bottom; kept inside the window
BatcUi.prototype.showTip = function (el) {
	var t = this.tipEl;
	if (!t || !this.root.contains(el)) return;
	t.textContent = ascii(el.getAttribute("data-tip"));
	t.className = "bx-tip";
	var box = this.root.getBoundingClientRect(), r = el.getBoundingClientRect();
	var w = t.offsetWidth, h = t.offsetHeight;
	var left = r.left - box.left + r.width / 2 - w / 2;
	left = Math.max(8, Math.min(left, box.width - w - 8));
	var top = r.bottom - box.top + 6;
	if (top + h > box.height - 8) top = r.top - box.top - h - 6;
	t.style.left = Math.round(left) + "px";
	t.style.top = Math.round(Math.max(8, top)) + "px";
};

BatcUi.prototype.render = function () {
	clearTimeout(this.renderTimer);
	this.renderTimer = null;
	if (!this.visible) return;
	// never rebuild while a text field has the focus (it would lose it); after the blur
	if (this.focused && this.root.contains(this.focused)) { this.pendingRender = true; return; }
	this.pendingRender = false;
	this.lastWidth = this.scroll.clientWidth;
	this.region("head", this.headHtml());

	// the body skeleton decides which regions exist
	// all pages are one column (top to bottom)
	var skel, kind, ms;
	if ((this.page === "atc" || this.page === "freq") && !this.flightUi()) {
		kind = "state";
		skel = '<div data-r="state"></div>';
	} else if (this.page === "atc") {
		kind = "atc";
		// log and actions side by side, both down to the bottom: the actions are always on screen
		skel = '<div data-r="radios"></div><div data-r="atis"></div><div data-r="chips"></div>' +
			'<div class="bx-cols"><div class="bx-col" style="width:58%"><div data-r="log"></div></div>' +
			'<div class="bx-col" style="width:42%"><div data-r="actions"></div></div></div>';
	} else if (this.mapsSkeleton && (ms = this.mapsSkeleton(this.page))) {
		kind = ms.kind;
		skel = ms.skel;
	} else {
		kind = this.page;
		skel = '<div data-r="' + this.page + '"></div>';
	}
	if (this.bodyKind !== kind) {
		this.bodyKind = kind;
		this.cache = { head: this.cache.head };
		this.regions = {};
		this.root.querySelector('[data-r="body"]').innerHTML = skel;
		this.logToTop = true;
	}
	if (kind === "state") this.region("state", this.stateHtml());
	else if (this.page === "atc") {
		this.region("radios", this.radiosHtml());
		this.region("atis", this.atisHtml());
		this.region("chips", this.chipsHtml());
		this.region("actions", this.actionsHtml());
		this.region("log", this.logHtml());
	} else if (this.page === "freq") this.region("freq", this.freqHtml());
	else if (this.mapsRegions && this.mapsRegions(this.page)) { /* MAP / TAXI */ }
	else if (this.page === "link" && this.linkHtml) this.region("link", this.linkHtml());
	else if (this.page === "brief" && this.briefHtml) this.region("brief", this.briefHtml());
	else this.region("setup", this.setupHtml());

	if (this.tipTarget && !this.root.contains(this.tipTarget)) this.hideTip();
	var ovl = this.overlayHtml();
	if (this.settings.lang === "de") ovl = translateHtml(ovl);
	if (this.ovlHtml !== ovl) {
		this.ovlHtml = ovl;
		this.ovl.innerHTML = ovl;
		this.ovl.className = "bx-ovl" + (ovl ? "" : " bx-hidden");
		this.ovl.scrollTop = 0;
	}
	this.layout();
};

// the log box has its own scroll and reaches down to the bottom of the screen; the
// actions card next to it gets the same height (its list scrolls when it is long);
// at least 10 lines (then the page scrolls)
BatcUi.prototype.layout = function () {
	if (!this.scroll.clientHeight) return;
	var px = FONT_PX[this.settings.font] || 15, self = this;
	var topOf = function (el) { return el.getBoundingClientRect().top - self.scroll.getBoundingClientRect().top + self.scroll.scrollTop; };
	// bottom padding of the page: in the EFB it keeps clear of the app bar (efb.css)
	var padB = 24;
	try { padB = parseFloat(window.getComputedStyle(this.scroll).paddingBottom) || 24; } catch (e) { /* default */ }
	var box = this.root.querySelector(".bx-logbox");
	if (box) {
		var h = Math.max(Math.round(this.scroll.clientHeight - topOf(box) - padB - px * 1.6), px * 10);
		if (box._h !== h) { box._h = h; box.style.height = h + "px"; }
		var logCard = this.root.querySelector(".bx-logcard"), actCard = this.root.querySelector(".bx-actcard");
		if (logCard && actCard) {
			var ch = logCard.offsetHeight;
			if (ch && actCard._h !== ch) { actCard._h = ch; actCard.style.height = ch + "px"; }
		}
		this.updateLogBar();
	}
	if (this.mapsLayout) this.mapsLayout(px, topOf, padB);
};

// once a second while the app is on screen
BatcUi.prototype.checkSize = function () {
	if (this.briefTick) this.briefTick();             // BRIEF: flight times (on every page), stopwatch
	if (this.mapsTick && this.mapsTick()) return;     // MAP / TAXI: polled and drawn there
	if (this.linkTick) this.linkTick();
	if (this.scroll.clientWidth && this.scroll.clientWidth !== this.lastWidth) this.render();
	else this.layout();
};

BatcUi.prototype.headHtml = function () {
	var sub, dot;
	if (!this.connected) { sub = "Not connected - start the BeyondATC app"; dot = "off"; }
	else if (this.loadState.stage === "menu") { sub = "Connected - main menu"; dot = "on"; }
	else if (!this.flightUi()) { sub = "Connected - " + (this.loadState.text || "loading"); dot = "wait"; }
	else { sub = "Connected" + (this.callsign ? " - " + this.callsign.full : ""); dot = "on"; }
	if (this.options.status) { var st0 = this.options.status(); sub = st0.sub; dot = st0.dot; }
	var self = this;
	var pages = seg(this.pages().map(function (p) {
		return { a: "page", x: p, html: PAGE_INFO[p][0], on: self.page === p, tip: PAGE_INFO[p][1] };
	}), "bx-pages");
	var quit = this.flightUi() && !this.options.readOnly
		? '<button type="button" class="bx-home" data-a="quit-ask"' + tip("Quit to main menu") + ">" + ICON_HOME + "<span>QUIT FLIGHT</span></button>"
		: '<span class="bx-home off"></span>';
	return '<header class="bx-head"><div class="bx-titles"><div class="bx-title">BATC<span>to</span>EFB' + (this.options.titleTail || "") + "</div>" +
		'<div class="bx-subtitle"><span class="bx-dot ' + dot + '"></span>' + esc(sub) + "</div></div>" + pages + quit + "</header>";
};

// the pages of this window: ATC, FREQ (MAP, TAXI with the map module, MAP / TAXI when
// BATCtoEFB Link runs) and SETUP - or only those the window was made with (a device page)
BatcUi.prototype.pages = function () {
	var list = ["atc", "freq"].concat(this.mapsPages ? this.mapsPages() : []).concat(this.briefPages ? this.briefPages() : []).concat(this.linkPages ? this.linkPages() : []).concat(["setup"]);
	var only = this.options.pages;
	return only ? list.filter(function (p) { return only.indexOf(p) >= 0; }) : list;
};

// ---- Full-page states ------------------------------------------------------------------

function statusBox(color, title, text, extra) {
	return '<div class="bx-status ' + color + '"><span class="bx-sdot"></span><div class="bx-sbody">' +
		'<div class="bx-stitle">' + esc(title) + "</div>" + (text ? '<div class="bx-stext">' + esc(text) + "</div>" : "") +
		(extra || "") + "</div></div>";
}

BatcUi.prototype.stateHtml = function () {
	var ls = this.loadState;
	if (!this.connected) {
		// the device page (remote): the Link looks for BeyondATC, the page for the Link
		var sub = this.link.status ? this.link.status() : "Looking for BeyondATC on 127.0.0.1:" + this.link.port +
			(this.link.attempts > 1 ? " - attempt " + this.link.attempts : "");
		return statusBox("red", "BeyondATC not connected", this.options.remote
			? "Start the BeyondATC app on the sim PC. This page connects by itself."
			: "Start the BeyondATC app on this PC. The tablet connects by itself.",
			'<div class="bx-ssub">' + esc(sub) + "</div>") +
			'<div class="bx-card"><div class="bx-label">Good to know</div>' +
			'<div class="bx-hint first">The tablet stays connected in the background, so the ATC log and questions from BeyondATC ' +
			"are here when you open the app. The SETUP page keeps the text size of this app.</div></div>";
	}
	if (ls.stage === "menu") {
		if (!ls.loggedIn) return statusBox("orange", "BeyondATC main menu", "Log into BeyondATC to start a flight.");
		var h = statusBox("blue", "BeyondATC main menu", "Start a flight");
		h += '<div class="bx-card"><div class="bx-label">IFR - instrument flight rules</div>' +
			'<div class="bx-hint first">Uses your SimBrief flight plan. Set your SimBrief ID in the BeyondATC app.</div>' +
			'<div class="bx-actions"><button type="button" class="bx-btn blue big" data-a="start" data-x="IFR"' + tip("Start a IFR (Instrument Flight Rules) flight using a Simbrief flight plan. Set your Simbrief ID within BeyondATC") + '>START IFR - SIMBRIEF</button></div></div>';
		if (ls.vfr) {
			h += '<div class="bx-card"><div class="bx-label">VFR - visual flight rules</div>' +
				'<div class="bx-hint first">SimBrief: uses your SimBrief flight plan. MSFS: uses departure and arrival from the MSFS world map.</div>' +
				'<div class="bx-actions"><button type="button" class="bx-btn blue big" data-a="start" data-x="VFR_SIMBRIEF"' + tip("Start a VFR (Visual Flight Rules) flight using a Simbrief flight plan. Set your Simbrief ID within BeyondATC") + '>VFR - SIMBRIEF</button>' +
				'<button type="button" class="bx-btn blue big" data-a="start" data-x="VFR_MSFS"' + tip("Start a VFR (Visual Flight Rules) flight using your departure and arrival from the MSFS world map") + '>VFR - MSFS WORLD MAP</button></div></div>';
		}
		return h;
	}
	var bar = "";
	if (ls.pct >= 0) {
		var p = Math.max(0, Math.min(100, ls.pct));
		bar = '<div class="bx-load"><div class="bx-loadfill" style="width:' + p + '%"></div></div><div class="bx-ssub">' + Math.round(p) + " %</div>";
	}
	return statusBox("blue", "BeyondATC loading", ls.text || "Loading Flight...", bar);
};

// ---- ATC page ----------------------------------------------------------------------------

var TAG_TIPS = { "MON+TX": "Monitor & Transmit", MON: "Monitor Only" };

BatcUi.prototype.comRow = function (n, name, freq, muted, state, tag, grow) {
	var nameHtml = muted ? '<span class="bx-comname dim">Muted</span>' : '<span class="bx-comname' + (state ? " dim" : "") + '"' + tip(name) + ">" + esc(name) + "</span>";
	var freqHtml = !muted && !state && freq ? '<span class="bx-comfreq">' + esc(freq) + "</span>" : "";
	var tagHtml = muted ? '<span class="bx-tag red"' + tip("COM" + n + " is muted") + ">MUTED</span>" : tag ? '<span class="bx-tag"' + tip(TAG_TIPS[tag]) + ">" + tag + "</span>" : "";
	return '<div class="bx-com" style="flex:' + grow + ' 1 0"><span class="bx-comk"' + tip("COM" + n + " Radio") + ">COM" + n + "</span>" + nameHtml + freqHtml + tagHtml + "</div>";
};

// one row: COM1 | COM2 | CALL
BatcUi.prototype.radiosHtml = function () {
	var f = this.facility, c2 = this.com2, cs = this.callsign;
	var h = '<div class="bx-card bx-radios"><div class="bx-comrow">';
	var m1 = this.radioMuted.com1 && !!f.freq && !f.state;
	h += this.comRow(1, f.name || "No Station Tuned", f.freq, m1, f.state, f.state ? "" : "MON+TX", 1.7);
	if (c2) {
		var m2 = this.radioMuted.com2 && !!c2.frequency;
		h += this.comRow(2, c2.label, c2.frequency, m2, !c2.frequency, c2.monitor && !m2 ? "MON" : "", 1.1);
	}
	if (cs) {
		h += '<div class="bx-com" style="flex:1 1 0"><span class="bx-comk"' + tip("Your callsign") + ">CALL</span>" +
			'<span class="bx-comname bx-callsign"' + tip(cs.shortForm ? cs.full + " (" + cs.shortForm + ")" : cs.full) + ">" + esc(cs.full) + "</span></div>";
	}
	return h + "</div></div>";
};

// D-ATIS: departure before half way, destination after (or the one tapped)
BatcUi.prototype.atisList = function () {
	var d = this.datis, pr = this.progress;
	var list = Object.keys(d).filter(function (k) { return d[k] && d[k].text; });
	if (pr) {
		list.sort(function (a, b) {
			var ra = a === pr.from ? 0 : a === pr.to ? 1 : 2, rb = b === pr.from ? 0 : b === pr.to ? 1 : 2;
			return ra - rb;
		});
	}
	return list;
};

BatcUi.prototype.atisIcao = function (list) {
	if (!list.length) return "";
	if (this.atisPick && list.indexOf(this.atisPick) >= 0) return this.atisPick;
	var pr = this.progress;
	if (pr) {
		var want = (parseFloat(pr.pct) || 0) < 50 ? pr.from : pr.to;
		if (list.indexOf(want) >= 0) return want;
	}
	return list[0];
};

BatcUi.prototype.atisHtml = function () {
	var list = this.atisList(), icao = this.atisIcao(list);
	if (!icao) return "";
	var a = this.datis[icao];
	var ap = this.freqData ? this.freqData.airports.filter(function (x) { return x.icao === icao; })[0] : null;
	var grp = ap ? ap.groups.filter(function (g) { return g.type === "ATIS"; })[0] : null;
	// one row: ATIS | airports | frequency COM1 COM2 | station | INFO letter
	var h = '<div class="bx-card bx-atiscard"><div class="bx-atisrow"><span class="bx-atislabel">ATIS</span>';
	if (list.length > 1) {
		h += '<div class="bx-atisseg" style="width:' + list.length * 5 + 'em">' + seg(list.map(function (k) {
			return { a: "atis-pick", x: k, html: esc(k), on: k === icao, tip: "Show the D-ATIS of " + k };
		})) + "</div>";
	} else {
		h += '<span class="bx-atisicao"' + tip(ap && ap.name ? ap.name : "") + ">" + esc(icao) + "</span>";
	}
	var items = grp ? grp.items : [];
	items.forEach(function (it) { h += freqButtons(it) + '<span class="bx-fname">' + esc(it.name) + "</span>"; });
	if (!items.length) h += '<span class="bx-fname">' + esc(ap && ap.name ? ap.name : "") + "</span>";
	h += a.letter ? '<span class="bx-atisletter"' + tip("ATIS information letter") + ">INFO " + esc(a.letter) + "</span>" : "";
	var open = this.atisOpen;
	return h + '</div><div class="bx-atis' + (open ? " open" : "") + '" data-a="atis-more"' +
		tip(open ? "Show less" : "Show the whole ATIS") + ">" + esc(a.text) + "</div></div>";
};

var BOX_SHORT = { "TAXI TO RUNWAY": "TAXI", "TAXI VIA": "VIA", "TRANSITION": "TRANS", "ALTITUDE CLEARANCE": "ALT",
	"SQUAWK": "SQWK", "GROUND FREQUENCY": "GND", "TOWER FREQUENCY": "TWR", "DEPARTURE FREQUENCY": "DEP",
	"APPROACH FREQUENCY": "APP", "CENTER FREQUENCY": "CTR", "DEPARTURE RUNWAY": "RWY", "ARRIVAL RUNWAY": "RWY",
	"HOLD SHORT": "HOLD", "APPROACH": "APP", "RUNWAY": "RWY" };

function boxShort(title) {
	var k = String(title || "").toUpperCase();
	return BOX_SHORT[k] || k;
}

BatcUi.prototype.chipsHtml = function () {
	var boxes = this.infoBoxes;
	if (!boxes.length) return "";
	var per = Math.min(6, boxes.length), rows = [];
	for (var i = 0; i < boxes.length; i += per) rows.push(boxes.slice(i, i + per));
	var w = Math.floor(1000 / per) / 10;
	return '<div class="bx-ibox">' + rows.map(function (r) {
		return '<div class="bx-iboxrow">' + r.map(function (b) {
			var v = b.lines.join(" - ");
			return '<div class="bx-ib" style="width:' + w + '%"><div class="bx-ibin"' + tip(b.title + ": " + v) + ">" +
				'<span class="bx-ibt">' + esc(boxShort(b.title)) + '</span><span class="bx-ibv">' + esc(v) + "</span></div></div>";
		}).join("") + "</div>";
	}).join("") + "</div>";
};

BatcUi.prototype.actionsHtml = function () {
	var c = this.comms, busy = commsBusy(c.mode);
	var h = '<div class="bx-card bx-actcard"><div class="bx-cardhead"><span class="bx-label">Actions</span>' +
		(this.actions.length && !busy ? '<span class="bx-count">' + this.actions.length + "</span>" : "") + "</div>";
	if (this.loadState.stage === "turnaround") {
		h += '<div class="bx-actions first"><button type="button" class="bx-btn green big" data-a="turnaround"' + tip("Start the next leg from here (BeyondATC turnaround)") + ">START TURNAROUND</button></div>" +
			'<div class="bx-hint">Flight complete. A turnaround prepares the next leg.</div>';
	}
	if (busy || (c.mode === "traffic" && c.text)) {
		h += '<div class="bx-comms ' + (c.mode === "queued" ? "orange" : c.mode === "traffic" ? "grey" : "blue") + '">' +
			'<span class="bx-commsk">' + esc(commsCaption(c.mode)) + "</span>" + (c.text ? '<span class="bx-commst">' + esc(c.text) + "</span>" : "") + "</div>";
	}
	if (busy) return h + "</div>";
	if (this.actionSent && !this.actions.length) {
		return h + '<div class="bx-sent"><span class="bx-commsk">SENT</span><span class="bx-commst">' + esc(this.actionSent) + "</span></div></div>";
	}
	if (!this.actions.length) return h + '<div class="bx-empty">No actions</div></div>';
	return h + '<div class="bx-alist">' + this.actions.map(function (a) {
		return '<button type="button" class="bx-action" data-a="action" data-x="' + attr(a) + '"' + tip("Say it to ATC: " + a) + ">" + esc(a) + "</button>";
	}).join("") + "</div></div>";
};

BatcUi.prototype.optionsHtml = function () {
	var s = this.settings;
	var row = function (name, sub, on, a, x, tipText) {
		return '<div class="bx-opt"' + tip(tipText) + '><div class="bx-optname">' + name + '<div class="bx-optsub">' + sub + "</div></div>" + toggle(on, a, x) + "</div>";
	};
	return '<div class="bx-card"><div class="bx-label">Options</div>' +
		row("Auto Respond", "Your co-pilot answers ATC", this.autoRespond, "autorespond", "", "Allow your co-pilot to respond to ATC") +
		row("Auto Tune Radio", "Your co-pilot tunes the radio on handoffs", this.autoTune, "autotune", "", "Allow your co-pilot to tune the radio on frequency handoffs") +
		row("Show Traffic", "Other aircraft in the ATC log", s.showTraffic, "show", "showTraffic", "Show other aircraft's transmissions in the ATC log") +
		row("Show CPDLC Messages", "Datalink messages in the ATC log", s.showCpdlc, "show", "showCpdlc", "Show datalink messages in the ATC log") + "</div>";
};

// date over time, the PC's local time when the message came in
function logStamp(at) {
	if (!at) return '<span class="bx-mtime"></span>';
	var d = new Date(at), p = function (n) { return (n < 10 ? "0" : "") + n; };
	return '<span class="bx-mtime">' + p(d.getDate()) + "." + p(d.getMonth() + 1) + ".<br>" + p(d.getHours()) + ":" + p(d.getMinutes()) + "</span>";
}

BatcUi.prototype.logHtml = function () {
	var s = this.settings;
	// newest first
	var rows = this.log.filter(function (e) { return logVisible(e, s.showTraffic, s.showCpdlc); }).reverse();
	var hidden = [];
	if (!s.showTraffic) hidden.push("traffic");
	if (!s.showCpdlc) hidden.push("CPDLC");
	return '<div class="bx-card bx-logcard"><div class="bx-cardhead"><span class="bx-label">ATC log</span>' +
		(hidden.length ? '<span class="bx-lnote">' + hidden.join(" + ") + " hidden</span>" : "") + "</div>" +
		'<div class="bx-logwrap"><div class="bx-logbox">' + (rows.length ? rows.map(function (e, i) {
			// the newest message (on top) stands out: frame and a NEW mark
			return '<div class="bx-msg ' + e.kind + (i === 0 ? " latest" : "") + '">' + logStamp(e.at) + '<span class="bx-mtag">' + (e.kind === "atc-tfc" ? "ATC" : e.tag) +
				(i === 0 ? '<span class="bx-mnew">NEW</span>' : "") + "</span>" +
				'<span class="bx-mtext">' + esc(e.text) + "</span></div>";
		}).join("") : '<div class="bx-empty">No messages to show</div>') + "</div>" +
		// own scroll bar: the sim's native one is hard to see and to hit
		'<div class="bx-lbar"><button type="button" class="bx-lbtn" data-a="log-up"' + tip("Scroll the ATC log up") + ">" + ICON_UP + "</button>" +
		'<div class="bx-ltrack"><div class="bx-lthumb"></div></div>' +
		'<button type="button" class="bx-lbtn" data-a="log-down"' + tip("Scroll the ATC log down") + ">" + ICON_DOWN + "</button></div></div></div>";
};

// ---- FREQ page ---------------------------------------------------------------------------

function freqButtons(it) {
	return '<button type="button" class="bx-fbtn" data-a="tune1" data-x="' + attr(it.frequency) + '"' + tip("Tune COM1") + ">" +
		esc(it.frequency) + '<span class="bx-fsub">COM1</span></button>' +
		'<button type="button" class="bx-fbtn2" data-a="tune2" data-x="' + attr(it.frequency) + '"' + tip("Tune COM2") + ">COM2</button>";
}

// one station: COM1 / COM2 buttons, name, CPDLC logon, runways ("RWY 11/29")
// one station: COM1 / COM2 buttons; under them the name, under that CPDLC logon / runways ("RWY 11/29")
function freqCell(it, w) {
	var tags = (it.cpdlc ? '<span class="bx-tag cpdlc"' + tip("CPDLC logon code") + ">CPDLC " + esc(it.cpdlc) + "</span>" : "") +
		(it.runways.length ? '<span class="bx-rwy"' + tip("Runways of this station") + ">RWY " + esc(it.runways.join("/")) + "</span>" : "");
	// stacked: frequency, name, tags
	return '<div class="bx-fcell" style="width:' + w + '%"><div class="bx-fbtns">' + freqButtons(it) + "</div>" +
		'<div class="bx-fsubline"><span class="bx-fname"' + tip(it.name) + ">" + esc(it.name) + "</span></div>" +
		(tags ? '<div class="bx-ftags">' + tags + "</div>" : "") + "</div>";
}

// a group in one line: label, then its stations side by side, aligned in columns
// over all groups (no flex-wrap in the sim). "per": stations per line, 1 to 3,
// from the screen width (BatcUi.freqPerLine)

function groupCard(title, items, per) {
	var lines = [];
	for (var i = 0; i < items.length; i += per) lines.push(items.slice(i, i + per));
	var w = Math.floor(1000 / per) / 10;
	return '<div class="bx-card bx-fgroup"><div class="bx-fgrow"><span class="bx-fglabel">' + esc(title) + '</span><div class="bx-fgitems">' +
		lines.map(function (l) { return '<div class="bx-fline">' + l.map(function (it) { return freqCell(it, w); }).join("") + "</div>"; }).join("") +
		"</div></div></div>";
}

// about 15 em per station (buttons; name and runways below), after the 7.5 em group label
BatcUi.prototype.freqPerLine = function () {
	var px = FONT_PX[this.settings.font] || 15;
	var avail = (this.scroll.clientWidth || 1000) / px - 10.5;
	return Math.max(1, Math.min(4, Math.floor(avail / 15)));
};

BatcUi.prototype.freqHtml = function () {
	var fd = this.freqData, self = this;
	var refresh = '<button type="button" class="bx-mini" data-a="freq-refresh"' + tip("Ask BeyondATC for the frequencies again") + ">REFRESH</button>";
	if (!fd || (fd.airports.length === 0 && fd.center.length === 0 && fd.vfr.length === 0)) {
		return '<div class="bx-bar"><div class="bx-barmain"></div>' + refresh + "</div>" + '<div class="bx-empty">No frequencies to show</div>';
	}
	var h = '<div class="bx-bar"><div class="bx-barmain">';
	var pr = this.progress;
	if (pr) {
		var p = Math.max(0, Math.min(100, parseFloat(pr.pct) || 0));
		h += '<div class="bx-route"><button type="button" class="bx-apbtn' + (this.freqSub === 0 ? " on" : "") + '" data-a="fsub" data-x="0"' + tip("Frequencies of the departure airport") + ">" + esc(pr.from) + "</button>" +
			'<div class="bx-track"><div class="bx-trackfill" style="width:' + p + '%"></div><div class="bx-trackdot" style="left:' + p + '%"></div></div>' +
			'<button type="button" class="bx-apbtn' + (this.freqSub === 1 ? " on" : "") + '" data-a="fsub" data-x="1"' + tip("Frequencies of the destination airport") + ">" + esc(pr.to) + "</button></div>";
	} else if (fd.airports.length > 1) {
		h += seg(fd.airports.map(function (ap, i) {
			return { a: "fsub", x: String(i), html: esc((ap.icao || (i === 0 ? "Departure" : "Destination")).toUpperCase()), on: i === self.freqSub };
		}));
	}
	h += "</div>" + refresh + "</div>";

	var ap = fd.airports[this.freqSub] || fd.airports[0];
	// one column; the D-ATIS text is on the ATC page
	var per = this.freqPerLine();
	if (ap) {
		if (ap.icao || ap.name) h += '<div class="bx-aphead">' + esc((ap.icao + (ap.name ? " - " + ap.name : "")).toUpperCase()) + "</div>";
		ap.groups.forEach(function (g) { h += groupCard(g.title, g.items, per); });
		if (!ap.groups.length && !fd.vfr.length && !fd.center.length) h += '<div class="bx-empty">No frequencies at this airport</div>';
	}
	fd.vfr.forEach(function (it) { h += groupCard(it.name || "VFR Service", [it], per); });
	if (fd.center.length) h += groupCard("Center", fd.center, per);
	return h;
};

// ---- SETUP page ---------------------------------------------------------------------------

BatcUi.prototype.openPicker = function (key) {
	var app = this.app;
	if (!app) return;
	var opts = [], title = "", cur = "";
	if (key === "controllerVoice" || key === "trafficVoice") {
		title = key === "controllerVoice" ? "Controller voice model" : "Traffic voice model";
		opts = (app.voiceQualityOptions || []).filter(function (o) { return o && o.value !== undefined && o.value !== null; })
			.map(function (o) { return { value: String(o.value), label: o.label || String(o.value) }; });
		cur = String(app[key] == null ? "" : app[key]);
	} else if (key === "dynamicVoiceGender") {
		title = "Dynamic voice gender";
		opts = (app.voiceGenderOptions || []).filter(function (o) { return o && o.value !== undefined && o.value !== null; })
			.map(function (o) { return { value: String(o.value), label: o.label || String(o.value) }; });
		cur = String(app.dynamicVoiceGender || 0);
	} else if (key === "autoRespondVoice") {
		title = "Manual auto respond voice";
		opts = (app.autoRespondVoiceOptions || []).map(function (l, i) { return { value: String(i), label: String(l) }; });
		cur = String(parseInt(app.autoRespondVoice, 10) || 0);
	}
	if (!opts.length) { this.flash("BeyondATC sent no choices for this setting.", true); return; }
	this.picker = { key: key, title: title, options: opts, current: cur };
};

function pickLabel(opts, value) {
	var o = (opts || []).filter(function (x) { return x && String(x.value) === String(value); })[0];
	return o ? o.label || String(o.value) : value == null || value === "" ? "--" : String(value);
}

BatcUi.prototype.setupHtml = function () {
	var app = this.app, s = this.settings;
	var tablet = '<div class="bx-card"><div class="bx-label">This tablet app</div>' +
		'<div class="bx-opt"><div class="bx-optname">Text size</div><div class="bx-optseg">' +
		seg(["S", "M", "L", "XL"].map(function (f) { return { a: "font", x: f, html: f, on: s.font === f, tip: "Text size of this app" }; })) + "</div></div>" +
		'<div class="bx-opt"><div class="bx-optname">Language</div><div class="bx-optseg">' +
		seg([["en", "English"], ["de", "Deutsch"]].map(function (l) { return { a: "lang", x: l[0], html: l[1], on: (s.lang || "en") === l[0], tip: "Language of this app (BeyondATC's own texts stay English)" }; })) + "</div></div>" +
		'<div class="bx-hint">BATCtoEFB ' + esc(VERSION) + ' by kobiwaldi. Not made by BeyondATC. Open the BeyondATC app for all settings.</div>' +
		(this.linkHint ? this.linkHint() : "") + "</div>";
	if (!app) {
		return this.optionsHtml() + (this.simbriefCard ? this.simbriefCard() : "") + statusBox(this.connected ? "blue" : "red", "BeyondATC settings",
			this.connected ? "Waiting for the settings from BeyondATC..." : "The settings appear here when BeyondATC is connected.") + tablet;
	}
	var opt = function (name, sub, ctrl, off, tipText) {
		return '<div class="bx-opt' + (off ? " off" : "") + '"' + tip(tipText) + '><div class="bx-optname">' + name +
			(sub ? '<div class="bx-optsub">' + sub + "</div>" : "") + "</div>" + ctrl + "</div>";
	};
	var stepper = function (key, d, fmt, off) {
		var tl = tip(off ? "Not available now" : "Less (- " + d + ")"), tm = tip(off ? "Not available now" : "More (+ " + d + ")");
		return '<div class="bx-stepper">' + (off ? '<button type="button" class="bx-step"' + tl + ">-</button>" : '<button type="button" class="bx-step" data-a="step" data-x="' + key + ":-" + d + '"' + tl + ">-</button>") +
			'<span class="bx-stepv">' + (parseInt(app[key], 10) || 0) + (fmt || "") + "</span>" +
			(off ? '<button type="button" class="bx-step"' + tm + ">+</button>" : '<button type="button" class="bx-step" data-a="step" data-x="' + key + ":" + d + '"' + tm + ">+</button>") + "</div>";
	};
	var picker = function (key, label, sample, off) {
		return '<div class="bx-pickrow">' + (sample ? '<button type="button" class="bx-sample"' + (off ? "" : ' data-a="sample" data-x="' + sample + '"') + tip("Play voice sample") + ">" + ICON_SOUND + "</button>" : "") +
			'<button type="button" class="bx-pick"' + (off ? "" : ' data-a="pick" data-x="' + key + '"') + tip(off ? "Not available now" : "Choose from the list") + ">" + esc(label) + "</button></div>";
	};

	// one column, in the order of the toolbar
	// Taxi arrows are always shown (the toolbar hides them while BeyondATC reports
	// simIs2024: false, which it does until it sees the sim); BeyondATC refuses ON
	// before a taxi clearance
	var h = this.optionsHtml();     // flight options first (were on the ATC page until 0.2.0)
	if (this.simbriefCard) h += this.simbriefCard();
	h += '<div class="bx-card"><div class="bx-label">Taxi arrows</div>' +
		opt("Show Taxi Arrows", "Can be switched on after a taxi clearance. A hotkey can be bound in the BeyondATC app",
			toggle(!!app.taxiArrowsShown, "set-tog", "taxiArrowsShown"), false, "Shows arrows on the taxi route BeyondATC gave you") + "</div>";
	h += '<div class="bx-card"><div class="bx-label">Audio</div>' +
		opt("Voice Volume", "", stepper("voiceVolume", 5, "%")) +
		opt("UI Sounds", "Feedback sound when transmitting (recommended)", toggle(!!app.uiSounds, "set-tog", "uiSounds"), false,
			"Turn on or off the BATC feedback sound when transmitting. We recommend leaving this on") + "</div>";
	if (app.dynamicVoiceOn !== undefined) {
		var dyn = !!app.dynamicVoiceOn;
		h += '<div class="bx-card"><div class="bx-label">Co-pilot voice</div>' +
			opt("Dynamic Auto Respond Voice", "", toggle(dyn, "set-tog", "dynamicVoiceOn"), false, "On: BeyondATC picks the co-pilot voice by itself (gender below). Off: the voice chosen below") +
			opt("Dynamic Voice Gender", "", picker("dynamicVoiceGender", pickLabel(app.voiceGenderOptions, String(app.dynamicVoiceGender || 0)), "", !dyn), !dyn) +
			opt("Manual Auto Respond Voice", "",
				picker("autoRespondVoice", (app.autoRespondVoiceOptions || [])[parseInt(app.autoRespondVoice, 10) || 0] || "--", "autoRespond", dyn), dyn) + "</div>";
	}
	h += '<div class="bx-card"><div class="bx-label">Voice quality</div>';
	if (app.premiumUnitsMax !== undefined) {
		var max = Math.max(parseInt(app.premiumUnitsMax, 10) || 0, 1), left = Math.max(parseInt(app.premiumUnits, 10) || 0, 0);
		var pct = Math.min(left / max, 1) * 100;
		h += opt("Premium Characters", "Left on your account",
			'<div class="bx-meter"><div class="bx-meterbar"><div class="bx-meterfill ' + (pct > 50 ? "green" : pct > 20 ? "orange" : "red") + '" style="width:' + pct + '%"></div></div>' +
			'<span class="bx-meterv">' + (left === 0 ? "None" : thousands(left)) + "</span></div>", false, "Premium characters remaining on your account");
	}
	h += opt("Controller Voice Model", "", picker("controllerVoice", pickLabel(app.voiceQualityOptions, app.controllerVoice), "controller")) +
		opt("Traffic Voice Model", "", picker("trafficVoice", pickLabel(app.voiceQualityOptions, app.trafficVoice), "traffic")) + "</div>";
	var ng = !!(app.navigraphLinked && app.navigraphUltimate);
	h += '<div class="bx-card"><div class="bx-label">AI traffic</div>' +
		opt("Traffic On", "", toggle(!!app.trafficOn, "set-tog", "trafficOn"), false, "AI traffic of BeyondATC on or off") +
		opt("Parked Density", "", stepper("parkedDensity", 1)) +
		opt("Departures Density", "", stepper("departuresDensity", 1)) +
		opt("Arrivals Density", "", stepper("arrivalsDensity", 1)) +
		opt("Enroute Density", "", stepper("enrouteDensity", 1)) +
		opt("Navigraph Live Traffic", "Live traffic by FR24", toggle(!!(app.navigraphLiveTraffic && ng), "set-tog", "navigraphLiveTraffic", !ng), false,
			"Live traffic provided by FR24 - requires a Navigraph Ultimate Subscription") +
		(ng ? "" : '<div class="bx-hint err">Needs a linked Navigraph account with an Ultimate subscription. Link your account in the BeyondATC app.</div>') + "</div>";
	return h + tablet;
};

// ---- Text fields (Coherent GT focus handling, like the efb_api inputs) -------------------

BatcUi.prototype.hookInputs = function (el) {
	var self = this;
	var list = el.querySelectorAll ? el.querySelectorAll("input[data-in]") : [];
	for (var i = 0; i < list.length; i++) {
		(function (input) {
			var key = input.getAttribute("data-in");
			self.hookInput(input, function (v) { self.settings[key] = v.trim(); self.save(); });
		})(list[i]);
	}
};

BatcUi.prototype.hookInput = function (input, onChange) {
	var self = this;
	input.addEventListener("focus", function () {
		self.focused = input;
		try { Coherent.trigger("FOCUS_INPUT_FIELD", { title: "BATCtoEFB", description: "", default_text: input.value, is_numeric: false, is_efb: true }); } catch (e) { /* not in the sim */ }
	});
	input.addEventListener("blur", function () {
		if (self.focused === input) self.focused = null;
		try { Coherent.trigger("UNFOCUS_INPUT_FIELD", self.guid); } catch (e) { /* not in the sim */ }
		if (self.pendingRender) setTimeout(function () { self.render(); }, 0);
	});
	input.addEventListener("keydown", function (e) {
		e.stopPropagation();
		if (e.keyCode === 13) { input.blur(); if (self.loadSimBrief) self.loadSimBrief(false); }
		if (e.keyCode === 27) input.blur();
	});
	input.addEventListener("input", function () { onChange(input.value); });
};

// a click elsewhere, outside the EFB view or the window losing focus releases the field
BatcUi.prototype.hookFocusRelease = function () {
	var self = this;
	this.root.addEventListener("mousedown", function (e) {
		if (self.focused && e.target !== self.focused) self.releaseFocus();
	});
	try { Coherent.on("mousePressOutsideView", function () { self.releaseFocus(); }); } catch (e) { /* not in the sim */ }
	try { window.addEventListener("blur", function () { self.releaseFocus(); }); } catch (e) { /* no window */ }
	try {   // text from the on-screen / OS keyboard (VR, gamepad)
		Coherent.on("SetInputTextFromOS", function (text) {
			if (!self.focused) return;
			self.focused.value = String(text || "");
			var ev = document.createEvent("Event");
			ev.initEvent("input", true, true);
			self.focused.dispatchEvent(ev);
		});
	} catch (e) { /* not in the sim */ }
};

// The sim keeps its keyboard and controls off while a text field has the focus, so it
// is given back for sure: also when the blur event does not come (field already gone).
BatcUi.prototype.releaseFocus = function () {
	var el = this.focused;
	if (!el) return;
	this.focused = null;
	try { el.blur(); } catch (e) { /* gone */ }
	try { Coherent.trigger("UNFOCUS_INPUT_FIELD", this.guid); } catch (e2) { /* not in the sim */ }
};

// ---- Overlays ------------------------------------------------------------------------------

BatcUi.prototype.overlayHtml = function () {
	var e = this.appError;
	if (e) {
		return '<div class="bx-pk"><div class="bx-ovtitle ' + (e.fatal ? "red" : "orange") + '">' + (e.fatal ? "ERROR" : "WARNING") + "</div>" +
			'<div class="bx-ovtext">' + esc(e.text) + '</div><div class="bx-pkfoot"><button type="button" class="bx-btn blue" data-a="ack-error"' + tip("Close the message (BeyondATC is told)") + ">OK</button></div></div>";
	}
	var p = this.appPrompt;
	if (p) {
		return '<div class="bx-pk"><div class="bx-ovtitle orange">' + esc(p.title || "BeyondATC") + "</div>" +
			'<div class="bx-ovtext">' + esc(p.text || "") + '</div><div class="bx-pkfoot">' +
			'<button type="button" class="bx-btn" data-a="prompt" data-x="no"' + tip("Answer BeyondATC: " + (p.noLabel || "No")) + ">" + esc(p.noLabel || "No") + "</button>" +
			'<button type="button" class="bx-btn blue" data-a="prompt" data-x="yes"' + tip("Answer BeyondATC: " + (p.yesLabel || "Yes")) + ">" + esc(p.yesLabel || "Yes") + "</button></div></div>";
	}
	if (this.quitAsk && this.flightUi()) {
		return '<div class="bx-pk"><div class="bx-ovtitle">QUIT FLIGHT</div>' +
			'<div class="bx-ovtext">Return to the BeyondATC main menu? Your current flight will end.</div><div class="bx-pkfoot">' +
			'<button type="button" class="bx-btn" data-a="quit-cancel"' + tip("Keep flying") + ">CANCEL</button>" +
			'<button type="button" class="bx-btn red" data-a="quit"' + tip("End the flight: BeyondATC goes back to its main menu") + ">QUIT FLIGHT</button></div></div>";
	}
	var pk = this.picker;
	if (pk && this.app) {
		return '<div class="bx-pk"><div class="bx-label">' + esc(pk.title) + '</div><div class="bx-plist">' + pk.options.map(function (o) {
			return '<button type="button" class="bx-popt' + (o.value === pk.current ? " on" : "") + '" data-a="pk-set" data-x="' + attr(o.value) + '"' + tip("Choose: " + o.label) + ">" + esc(o.label) + "</button>";
		}).join("") + '</div><div class="bx-pkfoot"><button type="button" class="bx-btn" data-a="pk-close"' + tip("Close the list, nothing changed") + ">CLOSE</button></div></div>";
	}
	return "";
};

// for pages-maps.js (and a device page)
export { DEFAULTS, FONT_PX, VERSION, seg, tip, toggle, statusBox, insideClass, actionOf };
