// Connection to the BeyondATC app (WebSocket, text lines) - like the toolbar:
// keep-alive "ping" every 20 s, a connect attempt that hangs is closed after 8 s,
// a silent connection (60 s without any message, once the app answered a ping) is
// closed and opened again.
// Reconnecting: 2 s after a close, then - while BeyondATC is not there - less and
// less often (4, 8, 15, 30 s). The window runs for the whole flight, also with the
// tablet closed, and the sim does not clean up failed sockets well (dev forum:
// "WebSockets not being cleaned up", stutters and freezes), so no new socket every
// 2 seconds for hours. wake() tries at once again (called when the tablet app opens).
// Only 127.0.0.1 - "localhost" can resolve to IPv6 (::1) in the sim.
//
//   var link = new BatcLink({ port: 41716 });
//   link.onOpen = fn; link.onClose = fn(wasConnected); link.onMessage = fn(text);
//   link.start(); link.send("atc_log"); link.stop();
// { ping: false } for a feed that only sends (BeyondATC traffic map, port 41717).

export function BatcLink(options) {
	options = options || {};
	this.port = options.port || 41716;
	this.ping = options.ping !== false;
	this.url = "ws://127.0.0.1:" + this.port;
	this.socket = null;
	this.gen = 0;
	this.running = false;
	this.connected = false;
	this.attempts = 0;
	this.fails = 0;            // connect attempts in a row that did not open
	this.lastAttemptAt = 0;
	this.lastMessageAt = 0;
	this.pongCapable = false;
	this.onOpen = function () {};
	this.onClose = function () {};
	this.onMessage = function () {};
}

BatcLink.prototype.start = function () {
	var self = this;
	if (this.running) return;
	this.running = true;
	this.fails = 0;
	this.connect();
	this.superviseTimer = setInterval(function () { self.supervise(); }, 5000);
};

BatcLink.prototype.stop = function () {
	this.running = false;
	clearInterval(this.superviseTimer);
	clearTimeout(this.reconnectTimer);
	clearTimeout(this.watchdog);
	clearInterval(this.keepAlive);
	this.gen++;
	if (this.socket) { try { this.socket.close(); } catch (e) { /* ignore */ } }
	this.socket = null;
	this.connected = false;
};

BatcLink.prototype.isOpen = function () {
	return !!this.socket && this.socket.readyState === 1;
};

BatcLink.prototype.send = function (text) {
	if (!this.isOpen()) return false;
	try { this.socket.send(text); return true; } catch (e) { return false; }
};

var RETRY_MS = [2000, 4000, 8000, 15000, 30000];

BatcLink.prototype.retryDelay = function () {
	return RETRY_MS[Math.min(this.fails, RETRY_MS.length - 1)];
};

BatcLink.prototype.scheduleReconnect = function () {
	var self = this;
	clearTimeout(this.reconnectTimer);
	if (this.running) this.reconnectTimer = setTimeout(function () { self.connect(); }, this.retryDelay());
};

// the user is looking: try now instead of waiting for the next slow retry
BatcLink.prototype.wake = function () {
	var s = this.socket;
	if (!this.running || (s && (s.readyState === 0 || s.readyState === 1))) return;
	if (Date.now() - this.lastAttemptAt < 1500) return;
	this.fails = 0;
	this.connect();
};

BatcLink.prototype.supervise = function () {
	var s = this.socket;
	if (s && s.readyState === 1) {
		if (this.pongCapable && this.lastMessageAt && Date.now() - this.lastMessageAt > 60000) {
			try { s.close(); } catch (e) { /* ignore */ }
		}
		return;
	}
	if (s && s.readyState === 0) return;
	// safety net when the retry timer got lost
	if (Date.now() - this.lastAttemptAt > this.retryDelay() + 10000) this.connect();
};

BatcLink.prototype.connect = function () {
	var self = this;
	if (!this.running) return;
	clearTimeout(this.watchdog);
	clearTimeout(this.reconnectTimer);      // a retry still waiting must not cut this attempt short
	clearInterval(this.keepAlive);
	var gen = ++this.gen;
	if (this.socket) { try { this.socket.close(); } catch (e) { /* ignore */ } }
	this.socket = null;
	this.lastAttemptAt = Date.now();
	this.attempts++;
	var s;
	try {
		s = new WebSocket(this.url);
	} catch (e) {
		this.fails++;
		this.scheduleReconnect();
		this.closed(false);
		return;
	}
	this.socket = s;
	this.watchdog = setTimeout(function () {
		if (gen === self.gen && s.readyState === 0) { try { s.close(); } catch (e) { /* ignore */ } }
	}, 8000);
	s.addEventListener("open", function () {
		if (gen !== self.gen) return;
		clearTimeout(self.watchdog);
		clearTimeout(self.reconnectTimer);
		self.connected = true;
		self.attempts = 0;
		self.openedAt = Date.now();
		self.lastMessageAt = Date.now();
		self.pongCapable = false;
		if (self.ping) {
			self.keepAlive = setInterval(function () {
				if (gen !== self.gen) return;
				try { s.send("ping"); } catch (e) { try { s.close(); } catch (e2) { /* ignore */ } }
			}, 20000);
		}
		self.onOpen();
	});
	s.addEventListener("message", function (e) {
		if (gen !== self.gen) return;
		self.lastMessageAt = Date.now();
		var text = typeof e.data === "string" ? e.data : String(e.data);
		if (text.indexOf("Pong") === 0) self.pongCapable = true;
		self.onMessage(text);
	});
	s.addEventListener("close", function () {
		if (gen !== self.gen) return;
		clearTimeout(self.watchdog);
		clearInterval(self.keepAlive);
		// A connection that held for a while: quick retry. Never opened (BeyondATC is not
		// there) or closed again at once (it turns us away): slower each time - a socket
		// that opens and closes every 2 s would ask for the whole log and settings each time.
		if (self.connected && Date.now() - (self.openedAt || 0) >= 5000) self.fails = 0;
		else self.fails++;
		self.socket = null;
		self.scheduleReconnect();
		self.closed(self.connected);
	});
	s.addEventListener("error", function () { /* a close event follows */ });
};

BatcLink.prototype.closed = function (wasConnected) {
	this.connected = false;
	this.onClose(wasConnected);
};
