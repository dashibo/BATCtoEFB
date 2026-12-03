// Fake sim for the browser preview (not part of the package): a SimVar stub that
// flies an aircraft along the route of fake-ofp.json, 15 times faster than real.
// Loaded by preview.html before the app. Real SimVar names and units as in map.js.
/* exported SimVar */
var SimVar = (function () {
	var route = [[48.110278, 16.569722], [48.301, 16.012], [48.352, 15.420], [48.284, 14.788], [48.231, 14.190],
		[48.104, 13.402], [47.972, 12.894], [48.045, 12.520], [48.214, 12.071], [48.353783, 11.786086]];
	var R = 3440.065, D = Math.PI / 180, SPEEDUP = 15, GS = 420;
	function dist(a, b) {
		var dLat = (b[0] - a[0]) * D, dLon = (b[1] - a[1]) * D;
		var h = Math.sin(dLat / 2) * Math.sin(dLat / 2) + Math.cos(a[0] * D) * Math.cos(b[0] * D) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
		return 2 * R * Math.atan2(Math.sqrt(h), Math.sqrt(1 - h));
	}
	function brg(a, b) {
		var y = Math.sin((b[1] - a[1]) * D) * Math.cos(b[0] * D);
		var x = Math.cos(a[0] * D) * Math.sin(b[0] * D) - Math.sin(a[0] * D) * Math.cos(b[0] * D) * Math.cos((b[1] - a[1]) * D);
		return (Math.atan2(y, x) / D + 360) % 360;
	}
	var legs = [], total = 0;
	for (var i = 0; i < route.length - 1; i++) { var d = dist(route[i], route[i + 1]); legs.push(d); total += d; }
	var t0 = Date.now() - 60000;     // starts a little after take-off
	function state() {
		// screenshots (shot.html) set window.FAKE_FLOWN_NM: the aircraft stays there
		var flown = (typeof window.FAKE_FLOWN_NM === "number" ? window.FAKE_FLOWN_NM : (Date.now() - t0) / 3600000 * GS * SPEEDUP) % total;
		var k = 0;
		while (k < legs.length - 1 && flown > legs[k]) { flown -= legs[k]; k++; }
		var f = flown / legs[k], a = route[k], b = route[k + 1];
		var done = 0;
		for (var j = 0; j < k; j++) done += legs[j];
		var frac = (done + flown) / total;
		var alt = frac < 0.2 ? 1500 + frac / 0.2 * 32500 : frac > 0.8 ? 34000 - (frac - 0.8) / 0.2 * 32500 : 34000;
		return {
			lat: a[0] + (b[0] - a[0]) * f, lon: a[1] + (b[1] - a[1]) * f, hdg: brg(a, b), alt: alt,
			vs: frac < 0.2 ? 2200 : frac > 0.8 ? -1800 : 0, frac: frac,
		};
	}
	var VALUES = {
		"PLANE LATITUDE": function (s) { return s.lat; },
		"PLANE LONGITUDE": function (s) { return s.lon; },
		"GROUND VELOCITY": function () { return GS; },
		"INDICATED ALTITUDE": function (s) { return s.alt; },
		"VERTICAL SPEED": function (s) { return s.vs; },
		"PLANE HEADING DEGREES TRUE": function (s) { return (s.hdg + 3) % 360; },
		"GPS GROUND TRUE TRACK": function (s) { return s.hdg; },
		"AMBIENT WIND DIRECTION": function () { return 250; },
		"AMBIENT WIND VELOCITY": function () { return 35; },
		"FUEL TOTAL QUANTITY WEIGHT": function (s) { return 15000 - s.frac * 6000; },
		"NUMBER OF ENGINES": function () { return 2; },
		"E:ZULU TIME": function () { var d = new Date(); return d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds(); },
		"SIM ON GROUND": function () { return 0; },
	};
	return {
		GetSimVarValue: function (name) {
			if (/^ENG FUEL FLOW PPH:/.test(name)) return 2600;
			var fn = VALUES[name];
			return fn ? fn(state()) : 0;
		},
	};
})();

// Fake traffic: Coherent.call("GET_AIR_TRAFFIC") like in the sim (alt in metres),
// some aircraft around the fake flight, one of them our own (the app must hide it).
/* exported Coherent, RegisterViewListener */
var RegisterViewListener = function (name, cb) {
	setTimeout(function () { if (cb) cb(); }, 0);
	return { trigger: function () {}, on: function () {} };
};
var Coherent = (function () {
	// fixed places along the route (not tied to the sped-up own aircraft, so their
	// ground speed comes out right): [lat, lon, altitude ft, heading, climb ft/min, callsign, nm/min]
	var OTHERS = [[48.33, 15.62, 34000, 80, 0], [48.20, 14.95, 36000, 250, 0], [48.32, 14.40, 30500, 200, -1500],
		[48.10, 13.85, 34800, 300, 1800], [48.25, 13.30, 25000, 90, 0], [47.90, 13.10, 38000, 30, 0], [48.05, 12.70, 33000, 260, 0],
		[48.30, 12.20, 12000, 100, -1200], [48.15, 16.20, 9000, 300, 2000],
		// parked at Vienna and Munich: the app must hide them
		[48.1130, 16.5650, 600, 120, 0, "", 0], [48.3560, 11.7790, 1487, 260, 0, "", 0]];
	var KT = 6;      // 6 nm per real minute = 360 kt
	var t0 = Date.now() - 30000;      // already flying for a while (the app shows aircraft that move)
	return {
		call: function (name) {
			if (name !== "GET_AIR_TRAFFIC") return Promise.reject(new Error("not faked: " + name));
			var lat = SimVar.GetSimVarValue("PLANE LATITUDE"), lon = SimVar.GetSimVarValue("PLANE LONGITUDE");
			var alt = SimVar.GetSimVarValue("INDICATED ALTITUDE"), hdg = SimVar.GetSimVarValue("PLANE HEADING DEGREES TRUE");
			var min = (Date.now() - t0) / 60000;      // traffic moves also in the store images
			var list = [{ uId: 1, lat: lat, lon: lon, alt: alt / 3.28084, heading: hdg }];      // our own aircraft
			OTHERS.forEach(function (o, i) {
				var a = o[3] * Math.PI / 180, v = o[6] !== undefined ? o[6] : KT;
				var x = { uId: 100 + i, lat: o[0] + Math.cos(a) * v * min / 60, lon: o[1] + Math.sin(a) * v * min / 60 / Math.cos(o[0] * Math.PI / 180),
					alt: (o[2] + o[4] * min) / 3.28084, heading: o[3] };
				if (o[5]) x.callsign = o[5];      // the real sim sends no callsign (seen in the sim): none set
				list.push(x);
			});
			return Promise.resolve(list);
		},
		trigger: function () {},
		on: function () {},
	};
})();
