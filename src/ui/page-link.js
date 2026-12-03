// BATCtoEFB - the "MAP / TAXI" page of the EFB app: shows the QR code of BATCtoEFB Link, the
// add-on that puts MAP, TAXI and the whole app (ATC log, actions, FREQ, SETUP - it can work
// BeyondATC from there) on a phone, tablet or browser.
// The page is there only while BATCtoEFB Link runs on this PC: while the app is on screen it
// asks http://127.0.0.1:<port>/api/info every 10 s (one small request, nothing else). The Link's
// http port can be changed in its Settings: the app looks on 41720 - 41729, the port it found
// last first (kept), and while the Link is not there it looks through them every 30 s. Without
// the Link the app is the plain version (ATC, FREQ, SETUP).
//   import { BatcUi } from "./Batc.js"; import "./page-link.js";
import { BatcUi, tip } from "./Batc.js";
import { esc } from "./proto.js";

/* global XMLHttpRequest, GetStoredData, SetStoredData */

var HOST = "http://127.0.0.1:";               // 127.0.0.1, never "localhost" (IPv6 in the sim)
var PORTS = [41720, 41721, 41722, 41723, 41724, 41725, 41726, 41727, 41728, 41729];
var PORT_KEY = "BATCtoEFB_LinkPort";
var EVERY_MS = 10000, SCAN_MS = 30000;

function keptPort() {
	try { var p = parseInt(GetStoredData(PORT_KEY), 10); return PORTS.indexOf(p) >= 0 ? p : 0; } catch (e) { return 0; }
}
function keepPort(p) {
	try { SetStoredData(PORT_KEY, String(p)); } catch (e) { /* not in the sim */ }
}

function getJson(url, ms, done) {
	var xhr = new XMLHttpRequest(), finished = false;
	var finish = function (err, d) { if (!finished) { finished = true; clearTimeout(guard); done(err, d); } };
	var guard = setTimeout(function () { finish("timeout"); try { xhr.abort(); } catch (e) { /* ignore */ } }, ms + 1000);
	try {
		xhr.open("GET", url, true);
		xhr.timeout = ms;
		xhr.ontimeout = function () { finish("timeout"); };
		xhr.onerror = function () { finish("not running"); };
		xhr.onreadystatechange = function () {
			if (xhr.readyState !== 4) return;
			var d = null;
			try { d = JSON.parse(xhr.responseText); } catch (e) { d = null; }
			if (xhr.status !== 200 || !d) { finish("no answer"); return; }
			finish(null, d);
		};
		xhr.send();
	} catch (e) { finish("request failed"); }
}

BatcUi.prototype.linkPages = function () { return this.linkInfo ? ["link"] : []; };

// where the Link answers: options.linkUrl (tests), else the port found (or kept) last
BatcUi.prototype.linkBase = function () {
	return this.options.linkUrl || HOST + (this.linkPort || keptPort() || PORTS[0]);
};

// called once a second by the window while it is on screen (pages ATC, FREQ, SETUP, MAP / TAXI)
BatcUi.prototype.linkTick = function () {
	var self = this, now = Date.now();
	if (this.linkBusy || now - (this.linkAt || 0) < (this.linkInfo || !this.linkMissed ? EVERY_MS : SCAN_MS)) return;
	this.linkBusy = true;
	this.linkAt = now;
	// the port of last time first, then the others - one after the other (a closed port fails at once)
	var first = this.linkPort || keptPort() || PORTS[0];
	var bases = this.options.linkUrl ? [this.options.linkUrl]
		: [first].concat(PORTS.filter(function (p) { return p !== first; })).map(function (p) { return HOST + p; });
	var i = 0;
	var ask = function () {
		getJson(bases[i] + "/api/info", 1500, function (err, info) {
			if (!err && info && info.app === "BATCtoEFB Link") { found(bases[i], info); return; }
			if (++i < bases.length) { ask(); return; }
			self.linkBusy = false;
			self.linkMissed = true;
			var was = !!self.linkInfo;
			self.linkInfo = null;
			if (self.page === "link") self.page = "atc";
			if (was) self.dirty();
		});
	};
	var found = function (base, info) {
		self.linkBusy = false;
		self.linkMissed = false;
		var port = parseInt(base.substring(base.lastIndexOf(":") + 1), 10);
		if (!self.options.linkUrl && port && port !== self.linkPort) { self.linkPort = port; if (port !== keptPort()) keepPort(port); }
		self.linkInfo = info;
		if (self.linkQrUrl !== info.url) {
			getJson(base + "/api/qr", 2500, function (e2, qr) {
				if (!e2 && qr && qr.rows) { self.linkQr = qr.rows; self.linkQrUrl = qr.url; self.dirty(); }
			});
		}
		self.dirty();
	};
	ask();
};

// SETUP, card "This tablet app": where MAP and TAXI are, while BATCtoEFB Link is not running
BatcUi.prototype.linkHint = function () {
	if (this.linkInfo) return "";
	return '<div class="bx-hint">MAP, TAXI and this app on your phone, tablet or browser: start BATCtoEFB Link on this PC ' +
		"(Link folder of the BATCtoEFB package in Community; Install-Autostart.cmd there starts it with the sim). " +
		"A Map / Taxi page with the QR code then appears here.</div>";
};

// DISCONNECT ALL: the Link takes this only from this PC (the sim's tablet asks from 127.0.0.1)
BatcUi.prototype.linkAction = function (a) {
	if (a !== "link-kick" || !this.linkInfo) return;
	var self = this;
	getJson(this.linkBase() + "/api/disconnect-all", 2500, function (err, d) {
		if (err || !d) { self.flash("BATCtoEFB Link did not answer.", true); return; }
		self.flash(d.disconnected ? "Disconnected " + d.disconnected + (d.disconnected === 1 ? " device" : " devices") : "No device was connected");
		if (self.linkInfo) self.linkInfo.devices = 0;
		self.linkAt = 0;                 // ask the Link again at the next tick
		self.dirty();
	});
};

// the QR code as one filled shape (runs of dark modules joined), on white with the quiet zone
function qrSvg(rows, px) {
	var n = rows.length, q = 4, size = (n + q * 2) * px, d = "";
	for (var y = 0; y < n; y++) {
		var row = rows[y], x = 0;
		while (x < n) {
			if (row.charAt(x) !== "1") { x++; continue; }
			var s = x;
			while (x < n && row.charAt(x) === "1") x++;
			d += "M" + (s + q) * px + "," + (y + q) * px + "h" + (x - s) * px + "v" + px + "h-" + (x - s) * px + "Z";
		}
	}
	return '<svg class="bx-qr" width="' + size + '" height="' + size + '" style="width:' + size + "px;height:" + size + 'px" viewBox="0 0 ' + size + " " + size + '">' +
		'<path fill="#ffffff" d="M0,0h' + size + "v" + size + "h-" + size + 'Z"/><path fill="#000000" d="' + d + '"/></svg>';
}

// why phones and tablets cannot get in (the Link window may be hidden in the notification area)
function netWarn(n) {
	var t = n === "blocked" ? "Phones and tablets cannot connect: the Windows firewall blocks them. On the PC open BATCtoEFB Link (icon in the notification area) and click ALLOW DEVICES."
		: n === "public" ? "Phones and tablets cannot connect: the network of this PC is set to Public. Windows Settings - Network - set it to Private."
		: n === "none" ? "This PC has no network - connect it to your Wi-Fi / LAN." : "";
	return t ? '<div class="bx-lkwarn">' + esc(t) + "</div>" : "";
}

BatcUi.prototype.linkHtml = function () {
	var i = this.linkInfo;
	if (!i) return '<div class="bx-card"><div class="bx-hint first">BATCtoEFB Link is not running on this PC.</div></div>';
	var qr = this.linkQr && this.linkQrUrl === i.url ? qrSvg(this.linkQr, 5) : '<div class="bx-qrwait">QR code ...</div>';
	var dev = i.devices || 0;
	var row = function (k, v, cls) { return '<div class="bx-lkrow"><span class="bx-lkk">' + k + '</span><span class="bx-lkv' + (cls ? " " + cls : "") + '">' + v + "</span></div>"; };
	return '<div class="bx-card bx-lk"><div class="bx-label">MAP, TAXI and the whole app on your phone, tablet or browser</div>' +
		'<div class="bx-lkcols"><div class="bx-lkqr">' + qr + "</div>" +
		'<div class="bx-lkinfo">' +
		netWarn(i.network) +
		'<div class="bx-hint first">Scan the code with the phone or tablet - it must be on the same Wi-Fi as this PC. Or type the address into a browser:</div>' +
		'<div class="bx-lkurl">' + esc(i.url) + "</div>" +
		(i.https ? '<div class="bx-hint">The first time the browser warns about the certificate: Advanced - Proceed. That is expected (your own PC, nothing leaves the home network).</div>' : "") +
		row("DEVICES", (dev ? dev + " connected" : "none yet") + " (at most 3)", dev ? "ok" : "") +
		(dev ? '<div class="bx-lkrow"><button type="button" class="bx-btn" data-a="link-kick"' + tip("Disconnect all phones, tablets and browsers from BATCtoEFB Link") + ">DISCONNECT ALL</button></div>" : "") +
		row("BEYONDATC", esc(i.batc || "-"), /^connected$/.test(i.batc) ? "ok" : "") +
		row("SIMULATOR", esc(i.sim || "-"), /^connected$/.test(i.sim) ? "ok" : "") +
		'<div class="bx-hint">Settings, firewall and other addresses: in the BATCtoEFB Link window on the PC. BATCtoEFB Link ' + esc(i.version || "") + ".</div>" +
		"</div></div></div>";
};

// the window class with the MAP / TAXI page installed
export { BatcUi };
