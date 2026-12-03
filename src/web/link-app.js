// BATCtoEFB Link - the page on the phone, tablet or browser: the whole app (ATC, FREQ, MAP,
// TAXI, SETUP). The same window as in the EFB app (src/ui/Batc.js with pages-maps.js), but it
// talks to BATCtoEFB Link on the sim PC over one WebSocket instead of to BeyondATC:
//   {"t":"state", sim: {...}, batc: bool, control: bool, ...}  once a second -> aircraft, connection
//   {"t":"batc", lines: [...]}                   BeyondATC's lines, as BeyondATC sends them
//   {"t":"feed", m: {...}}                       BeyondATC's traffic
//   -> {"t":"cmd", text: "set_action: ..."}      what the app would send to BeyondATC; the Link
//                                                checks it and passes it on (unless the Link is
//                                                set to "view only": control false)
// Airport, SimBrief and METAR come from the Link's API. Rendering happens here, on the device.
import { BatcUi } from "../ui/pages-maps.js";
import { buildAirport } from "../ui/taxi.js";
import { ChartLayer } from "./charts-extra.js";
import { translateText } from "../ui/i18n.js";

/* global window, document, localStorage, sessionStorage, navigator, location, WebSocket, XMLHttpRequest, LINK_BUILD */

// settings of this device (the sim keeps its own with GetStoredData; here the browser does)
window.GetStoredData = function (k) { try { return localStorage.getItem(k) || ""; } catch (e) { return ""; } };
window.SetStoredData = function (k, v) { try { localStorage.setItem(k, v); } catch (e) { /* private mode */ } };

// the page stayed open while BATCtoEFB Link was updated: load it again, once per new build
// (sessionStorage remembers the try, so a page that cannot get the new build does not loop)
var PAGE_BUILD = (function () { try { return LINK_BUILD; } catch (e) { return ""; } })();
function checkBuild(build) {
	if (!build || !PAGE_BUILD || build === PAGE_BUILD) return false;
	var tried = "";
	try { tried = sessionStorage.getItem("BATCtoEFB_Link_build") || ""; } catch (e) { return false; }
	if (tried === build) return false;
	try { sessionStorage.setItem("BATCtoEFB_Link_build", build); } catch (e) { return false; }
	location.reload();
	return true;
}

var state = { link: false, batc: false, control: true, sim: null, simState: "", batcState: "", devices: 0, at: 0 };
// the app's requests: allowed also while the Link is set to "view only"
var ASK = { settings: 1, datis: 1, frequencies: 1, atc_log: 1 };

// ---- the connection to the Link ---------------------------------------------------------------
function LinkSocket() {
	this.ws = null;
	this.onState = function () {};
	this.onBatc = function () {};
	this.onFeed = function () {};
	this.onDown = function () {};
	this.onBye = function () {};
	this.fails = 0;
	this.stopped = false;
}
// after being sent off: only when the pilot asks for it (this device then sends the oldest off)
LinkSocket.prototype.again = function () {
	this.stopped = false;
	this.fails = 0;
	if (!this.ws) this.connect();
};
LinkSocket.prototype.connect = function () {
	var self = this, ws;
	try { ws = new WebSocket((location.protocol === "https:" ? "wss://" : "ws://") + location.host + "/ws"); } catch (e) { this.retry(); return; }
	this.ws = ws;
	ws.onopen = function () { self.fails = 0; };
	ws.onmessage = function (e) {
		var m;
		try { m = JSON.parse(e.data); } catch (x) { return; }
		(Array.isArray(m) ? m : [m]).forEach(function (x) {
			if (!x) return;
			if (x.t === "state") self.onState(x);
			else if (x.t === "batc" && x.lines) x.lines.forEach(function (l) { self.onBatc(l); });
			else if (x.t === "feed" && x.m) self.onFeed(x.m);
			// sent off by the Link (a third device came, or "disconnect all"): no reconnect by itself
			else if (x.t === "bye") { self.stopped = true; self.onBye(String(x.why || "")); }
		});
	};
	ws.onclose = function () { self.ws = null; self.onDown(); if (!self.stopped) self.retry(); };
	ws.onerror = function () { /* a close follows */ };
};
LinkSocket.prototype.send = function (obj) {
	if (!this.ws || this.ws.readyState !== 1) return false;
	try { this.ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
};
LinkSocket.prototype.retry = function () {
	var self = this;
	if (this.stopped) return;
	this.fails++;
	setTimeout(function () { if (!self.stopped && !self.ws) self.connect(); }, Math.min(3000, 1000 * this.fails));
};
// the page is shown again (phone woken up, tab back in front): try now, not at the next retry
LinkSocket.prototype.nudge = function () {
	if (this.stopped || this.ws) return;
	this.fails = 0;
	this.connect();
};

// what the window takes as "the BeyondATC connection": lines come from the Link, commands go to it
function RemoteBatc(sock) {
	this.sock = sock;
	this.port = 41716;
	this.attempts = 0;
	this.open = false;
	this.onOpen = function () {};
	this.onClose = function () {};
	this.onMessage = function () {};
}
RemoteBatc.prototype.start = function () {};
RemoteBatc.prototype.stop = function () {};
RemoteBatc.prototype.wake = function () {};
RemoteBatc.prototype.isOpen = function () { return this.open; };
// the line under "BeyondATC not connected": who is looking for what
RemoteBatc.prototype.status = function () {
	if (!state.link) return "Waiting for BATCtoEFB Link on the sim PC ...";
	return "BATCtoEFB Link is looking for BeyondATC on 127.0.0.1:" + this.port + " (every 2 seconds)";
};
RemoteBatc.prototype.send = function (text) {
	if (!this.open) return false;
	if (!state.control && !ASK[text]) return false;      // the Link is set to "view only"
	return this.sock.send({ t: "cmd", text: String(text) });
};
RemoteBatc.prototype.set = function (on) {
	if (on === this.open) return;
	this.open = on;
	if (on) this.onOpen(); else this.onClose(true);
};

// BeyondATC's traffic feed, handed on by the Link (start / stop do nothing here)
function RemoteFeed() { this.onMessage = function () {}; }
RemoteFeed.prototype.start = function () {};
RemoteFeed.prototype.stop = function () {};

// the airport layout: asked from the Link, which reads it from the sim (it answers 202 while it loads)
function HttpAirportLink() {
	this.module = "link";
	this.heard = {};
	this.jobs = {};
}
HttpAirportLink.prototype.ping = function () {};
HttpAirportLink.prototype.timeouts = function () {};
HttpAirportLink.prototype.get = function (icao, done, force) {
	var self = this, started = Date.now();
	icao = String(icao || "").toUpperCase();
	if (this.jobs[icao]) { this.jobs[icao].push(done); return; }
	this.jobs[icao] = [done];
	var finish = function (err, ap) {
		var list = self.jobs[icao] || [];
		delete self.jobs[icao];
		list.forEach(function (cb) { try { cb(err, ap); } catch (e) { /* the page's problem */ } });
	};
	var ask = function (first) {
		var xhr = new XMLHttpRequest();
		xhr.open("GET", "/api/airport/" + encodeURIComponent(icao) + (first && force ? "?force=1" : ""), true);
		xhr.timeout = 15000;
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) return;
			if (xhr.status === 202) {
				if (Date.now() - started > 70000) { finish("no answer from the sim"); return; }
				setTimeout(function () { ask(false); }, 1500);
				return;
			}
			var raw = null;
			try { raw = JSON.parse(xhr.responseText); } catch (e) { raw = null; }
			if (!raw) { finish(xhr.status ? "bad answer from BATCtoEFB Link" : "BATCtoEFB Link not reachable"); return; }
			if (raw.error) { finish(String(raw.error)); return; }
			var ap = null;
			try { ap = buildAirport(raw); } catch (e) { ap = null; }
			finish(ap ? null : "bad airport data", ap);
		};
		try { xhr.send(); } catch (e) { finish("BATCtoEFB Link not reachable"); }
	};
	ask(true);
};

// ---- start --------------------------------------------------------------------------------------
window.addEventListener("load", function () {
	var sock = new LinkSocket(), batc = new RemoteBatc(sock), feed = new RemoteFeed();
	// VFR chart and terrain under the MAP (tiles through the Link); a tile that arrives draws
	// the map again - at most every 200 ms, not once per tile
	var redrawTimer = null, ui;
	var charts = new ChartLayer({ base: "/api/tiles/", onChange: function () {
		if (redrawTimer) return;
		redrawTimer = setTimeout(function () { redrawTimer = null; if (ui && ui.page === "map") ui.dirty(); }, 200);
	} });
	ui = new BatcUi(document.getElementById("app"), {
		charts: charts,
		visible: true,
		remote: true,           // joins a running flight: leaves the taxi arrows alone
		readOnly: false,        // follows "control" of the Link (see onState)
		titleTail: '<span class="bx-link"> LINK</span>',
		link: batc,
		feed: feed,
		airportLink: new HttpAirportLink(),
		simbriefUrl: "/api/simbrief",
		metarUrl: "/api/metar/",
		readSim: function () { return state.sim && Date.now() - state.at < 5000 ? state.sim : null; },
		status: function () {
			if (!state.link) return { sub: "Not connected to BATCtoEFB Link - is it running on the sim PC?", dot: "off" };
			if (!state.batc) return { sub: "Link ok - BeyondATC not connected" + (state.sim ? "" : ", sim not running"), dot: "wait" };
			if (!state.sim) return { sub: "Link ok - simulator: " + (state.simState || "not connected"), dot: "wait" };
			return { sub: "Live" + (ui.callsign ? " - " + ui.callsign.full : "") + (state.control ? "" : " - view only"), dot: "on" };
		},
	});
	window.batc = ui;
	sock.onState = function (m) {
		if (checkBuild(m.build)) return;
		state.link = true;
		state.at = Date.now();
		state.sim = m.sim || null;
		state.simState = m.simState || "";
		state.batcState = m.batcState || "";
		state.devices = m.devices || 0;
		state.batc = !!m.batc;
		if (m.batcPort) batc.port = m.batcPort;
		var control = m.control !== false;
		if (control !== state.control) { state.control = control; ui.options.readOnly = !control; ui.dirty(); }
		batc.set(state.batc);
		autoPage(ui);
	};
	sock.onBatc = function (line) { batc.onMessage(line); };
	sock.onFeed = function (m) { feed.onMessage(JSON.stringify(m)); };
	sock.onDown = function () { state.link = false; state.sim = null; batc.set(false); ui.dirty(); };
	document.addEventListener("visibilitychange", function () { if (!document.hidden) sock.nudge(); });
	window.addEventListener("online", function () { sock.nudge(); });
	window.addEventListener("focus", function () { sock.nudge(); });
	var bye = document.getElementById("bye");
	sock.onBye = function (why) {
		var w2 = why || "BATCtoEFB Link closed the connection.";
		document.getElementById("byewhy").textContent = ui.settings.lang === "de" ? translateText(w2) : w2;
		bye.style.display = "flex";
	};
	document.getElementById("byeagain").addEventListener("click", function () {
		bye.style.display = "none";
		sock.again();
	});
	ui.start();
	ui.show(true);          // starts the 1 s tick (like opening the app on the EFB)
	sock.connect();
	setupBar(ui);
	hookTouchLog(ui);
	hookTips(ui);
});

// on MAP / TAXI: on the ground TAXI, in the air MAP - when the phase changes, unless the
// pilot picked a page by hand in the last two minutes (ATC, FREQ, SETUP stay as they are)
var lastGround = null, pickedAt = 0;
function autoPage(ui) {
	var s = state.sim;
	if (!s) return;
	var g = !!s.onGround && s.gs < 60;
	if (lastGround !== null && g !== lastGround && Date.now() - pickedAt > 120000 && (ui.page === "map" || ui.page === "taxi")) {
		var want = g ? "taxi" : "map";
		if (ui.page !== want) { ui.action("page", want); ui.render(); }
	}
	lastGround = g;
}

// ---- the ATC log follows the finger (in the sim: wheel and scroll bar only) ---------------------
function hookTouchLog(ui) {
	var root = document.getElementById("app"), y = null, box = null;
	root.addEventListener("touchstart", function (e) {
		var t = e.target;
		while (t && t !== root && !(t.className && typeof t.className === "string" && t.className.indexOf("bx-logbox") >= 0)) t = t.parentNode;
		box = t && t !== root ? t : null;
		y = box && e.touches.length === 1 ? e.touches[0].clientY : null;
	}, { passive: true });
	root.addEventListener("touchmove", function (e) {
		if (y === null || !box || e.touches.length !== 1) return;
		if (!box.isConnected) box = ui.logBox();          // the log was drawn again meanwhile
		if (!box) return;
		var ny = e.touches[0].clientY, before = box.scrollTop;
		box.scrollTop = before + (y - ny);
		y = ny;
		ui.updateLogBar();
		// the log took the move: the page stays (at the end of the log the page scrolls on)
		if (box.scrollTop !== before) e.preventDefault();
	}, { passive: false });
	root.addEventListener("touchend", function () { y = null; box = null; }, { passive: true });
}

// ---- tooltips: hover with a mouse (the window's own), press and hold on a touch screen ----------
// A tap must not leave a tooltip standing (the browser sends a "mouseover" for a tap): after a
// touch, tooltips come only from press-and-hold (half a second, no move); the tap that ends a
// hold does nothing. The buttons outside the window (bottom bar, RECONNECT) use the same tooltip.
function hookTips(ui) {
	var lastTouch = 0, holdTimer = null, held = null, hideTimer = null, startX = 0, startY = 0;
	var tipEl = ui.tipEl, app = document.getElementById("app");
	var tipOf = function (el) {
		while (el && el !== document.body) { if (el.getAttribute && el.getAttribute("data-tip")) return el; el = el.parentNode; }
		return null;
	};
	var show = function (el) {
		if (app.contains(el)) { realShow(el); return; }
		// outside the window: same tooltip, placed over the button
		tipEl.textContent = el.getAttribute("data-tip");
		tipEl.className = "bx-tip";
		var box = app.getBoundingClientRect(), r = el.getBoundingClientRect(), w = tipEl.offsetWidth, h = tipEl.offsetHeight;
		tipEl.style.left = Math.round(Math.max(8, Math.min(r.left - box.left + r.width / 2 - w / 2, box.width - w - 8))) + "px";
		tipEl.style.top = Math.round(Math.max(8, r.top - box.top - h - 6)) + "px";
	};
	var realShow = ui.showTip.bind(ui);
	ui.showTip = function (el) { if (Date.now() - lastTouch < 1500) return; realShow(el); };
	// a mouse over the bottom bar / RECONNECT
	["bar", "bye"].forEach(function (id) {
		var box = document.getElementById(id);
		box.addEventListener("mouseover", function (e) { var el = tipOf(e.target); if (el && Date.now() - lastTouch > 1500) show(el); });
		box.addEventListener("mouseout", function () { ui.hideTip(); });
	});
	document.addEventListener("touchstart", function (e) {
		lastTouch = Date.now();
		clearTimeout(holdTimer); clearTimeout(hideTimer);
		ui.hideTip();
		held = null;
		var el = e.touches.length === 1 ? tipOf(e.target) : null;
		if (!el) return;
		startX = e.touches[0].clientX; startY = e.touches[0].clientY;
		holdTimer = setTimeout(function () { held = el; show(el); }, 500);
	}, { passive: true, capture: true });
	document.addEventListener("touchmove", function (e) {
		if (!holdTimer || held) return;
		var t = e.touches[0];
		if (Math.abs(t.clientX - startX) + Math.abs(t.clientY - startY) > 10) { clearTimeout(holdTimer); holdTimer = null; }
	}, { passive: true, capture: true });
	document.addEventListener("touchend", function (e) {
		lastTouch = Date.now();
		clearTimeout(holdTimer); holdTimer = null;
		if (!held) return;
		// the hold showed the tooltip: this release is not a tap on the button
		if (e.cancelable) e.preventDefault();
		held = null;
		hideTimer = setTimeout(function () { ui.hideTip(); }, 2500);
	}, { passive: false, capture: true });
}

// ---- full screen and "keep the screen on" -------------------------------------------------------
function setupBar(ui) {
	var bar = document.getElementById("bar");
	var full = document.getElementById("full"), awake = document.getElementById("awake");
	var lock = null, wantAwake = false;
	try { wantAwake = localStorage.getItem("BATCtoEFB_Link_awake") !== "0"; } catch (e) { wantAwake = true; }
	var can = window.isSecureContext && navigator.wakeLock;
	var paint = function () {
		// the buttons outside the window: German too when the window is (SETUP > Language)
		var de = function (t) { return ui.settings.lang === "de" ? translateText(t) : t; };
		awake.className = "dv-btn" + (lock ? " on" : "");
		awake.textContent = de(lock ? "SCREEN ON" : can ? "SCREEN OFF" : "SCREEN (https only)");
		full.textContent = de("FULL SCREEN");
		[awake, full, document.getElementById("byeagain")].forEach(function (b) {
			if (!b) return;
			if (!b._tip) b._tip = b.getAttribute("data-tip");
			b.setAttribute("data-tip", de(b._tip));
		});
		var again = document.getElementById("byeagain");
		if (again) again.textContent = de("RECONNECT");
	};
	setInterval(paint, 1000);
	var take = function () {
		if (!can || !wantAwake || lock || document.visibilityState !== "visible") { paint(); return; }
		navigator.wakeLock.request("screen").then(function (l) {
			lock = l;
			l.addEventListener("release", function () { lock = null; paint(); });
			paint();
		}).catch(function () { lock = null; paint(); });
	};
	awake.addEventListener("click", function () {
		if (!can) return;
		wantAwake = !lock;
		try { localStorage.setItem("BATCtoEFB_Link_awake", wantAwake ? "1" : "0"); } catch (e) { /* ignore */ }
		if (lock) { lock.release(); lock = null; paint(); } else take();
	});
	// the lock ends when the page is hidden; ask again when it comes back
	document.addEventListener("visibilitychange", take);
	take();
	var fs = document.documentElement.requestFullscreen || document.documentElement.webkitRequestFullscreen;
	if (!fs) full.style.display = "none";
	full.addEventListener("click", function () {
		var d = document;
		if (d.fullscreenElement || d.webkitFullscreenElement) (d.exitFullscreen || d.webkitExitFullscreen).call(d);
		else fs.call(d.documentElement);
	});
	// a page picked by hand wins over the automatic switch for two minutes
	document.getElementById("app").addEventListener("click", function (e) {
		var t = e.target;
		while (t && t.getAttribute && t.getAttribute("data-a") !== "page") t = t.parentNode;
		if (t && t.getAttribute) pickedAt = Date.now();
	}, true);
	bar.style.display = "block";
}
