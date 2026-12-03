// BeyondATC toolbar protocol - pure functions (no DOM, no sim), tested by
// tools/test-core.js.
//
// The BeyondATC app serves its toolbar on ws://127.0.0.1:41716. Messages are
// text lines "Type: body". The EFB app speaks the same protocol as the
// BeyondATC Toolbar 3.1 (beyondatc_toolbar.js).
//
// Window -> app: atc_log, ping, frequencies, datis, settings,
//   set_action: <text>, set_autotune: true|false, set_autorespond: true|false,
//   set_frequency: 118.100, set_frequency_com2: 118.100,
//   set_setting: {"key":..,"value":..}, play_sample: autoRespond|controller|traffic,
//   start_flight: IFR|VFR_SIMBRIEF|VFR_MSFS, quit_to_menu, turnaround, ack_error,
//   prompt_reply:<id>:yes|no
//
// App -> window: see BatcUi.prototype.onMessage in Batc.js.

// ---- Text ---------------------------------------------------------------------------

// The sim's fonts have no glyphs outside ASCII: convert what the app sends.
var MAP = {
	"\u2022": "-", "\u00b7": "-", "\u2013": "-", "\u2014": "-", "\u2212": "-", "\u00ac": "-",
	"\u2018": "'", "\u2019": "'", "\u201a": "'", "\u201c": "\"", "\u201d": "\"", "\u201e": "\"",
	"\u2026": "...", "\u00b0": " deg", "\u00a0": " ", "\u2192": "->", "\u2190": "<-",
	"\u00e4": "ae", "\u00f6": "oe", "\u00fc": "ue", "\u00c4": "Ae", "\u00d6": "Oe", "\u00dc": "Ue", "\u00df": "ss",
	"\u00e6": "ae", "\u00c6": "AE", "\u00f8": "o", "\u00d8": "O", "\u00e5": "a", "\u00c5": "A",
	"\u0142": "l", "\u0141": "L", "\u00f0": "d", "\u00fe": "th",
};

export function ascii(s) {
	s = s == null ? "" : String(s);
	if (/^[\x20-\x7e\n]*$/.test(s)) return s;
	var out = "";
	for (var i = 0; i < s.length; i++) {
		var c = s.charAt(i), code = s.charCodeAt(i);
		if (code === 10) { out += "\n"; continue; }
		if (code === 13) continue;
		if (code === 9) { out += " "; continue; }
		if (code >= 0x20 && code <= 0x7e) { out += c; continue; }
		if (MAP[c] !== undefined) { out += MAP[c]; continue; }
		var base = "";
		try { base = c.normalize ? c.normalize("NFD").replace(/[^\x20-\x7e]/g, "") : ""; } catch (e) { base = ""; }
		out += base;
	}
	return out;
}

export function esc(s) {
	return ascii(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// attribute value that keeps the original text (sent back to the app unchanged)
export function attr(s) {
	return String(s == null ? "" : s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function thousands(n) {
	return String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

// ---- Messages -------------------------------------------------------------------------

// "ATC: Speedbird 1, climb" -> { type: "ATC", body: "Speedbird 1, climb" }
export function splitMessage(raw) {
	var s = String(raw == null ? "" : raw);
	var i = s.indexOf(":");
	if (i <= 0) return { type: s.trim(), body: "" };
	var body = s.substring(i + 1);
	if (body.charAt(0) === " ") body = body.substring(1);
	return { type: s.substring(0, i), body: body };
}

export function parseJson(body) {
	var s = String(body == null ? "" : body).trim();
	if (s === "") return null;
	try { return JSON.parse(s); } catch (e) { return undefined; }
}

// ATC log lines. filter: which "show" option hides the line.
var LOG_KINDS = {
	ATC: { kind: "atc", tag: "ATC", filter: "" },
	ATCTraffic: { kind: "atc-tfc", tag: "ATC", filter: "traffic" },
	Player: { kind: "you", tag: "YOU", filter: "" },
	Traffic: { kind: "tfc", tag: "TFC", filter: "traffic" },
	CPDLC_ATC: { kind: "cpdlc", tag: "CPDLC", filter: "cpdlc" },
	CPDLC_Pilot: { kind: "cpdlc-you", tag: "CPDLC", filter: "cpdlc" },
};

export function logEntry(type, body) {
	var k = LOG_KINDS[type];
	if (!k) return null;
	return { kind: k.kind, tag: k.tag, filter: k.filter, text: String(body || "") };
}

export function logVisible(entry, showTraffic, showCpdlc) {
	if (entry.filter === "traffic") return !!showTraffic;
	if (entry.filter === "cpdlc") return !!showCpdlc;
	return true;
}

// "[Request taxi\u00acRequest IFR clearance\u00ac]" -> ["Request taxi", "Request IFR clearance"]
export function parseActions(body) {
	var s = String(body == null ? "" : body).trim();
	if (s.charAt(0) === "[") s = s.substring(1);
	if (s.charAt(s.length - 1) === "]") s = s.substring(0, s.length - 1);
	var sep = "\u00ac";
	var parts = s.indexOf(sep) >= 0 ? s.split(sep) : s.split(",");
	return parts.map(function (a) { return a.trim(); }).filter(function (a) { return a !== ""; });
}

var STATE_NAMES = ["Radio Off", "Nothing Tuned", "No Station Tuned", "No BeyondATC Connection"];

// "Frankfurt Tower|119.900" -> { name, freq, state }
export function parseFacility(body) {
	var parts = String(body == null ? "" : body).split("|");
	var name = (parts[0] || "").trim();
	var freq = (parts.length > 1 ? parts[1] : "").trim();
	var state = !freq || STATE_NAMES.indexOf(name) >= 0;
	return { name: name, freq: state ? "" : freq, state: state };
}

// {"label":"Langen Radar","frequency":"123.455","monitor":true} -> object or null
export function parseCom2(body) {
	var o = parseJson(body);
	if (!o || typeof o !== "object" || !o.label || String(o.label).trim() === "") return null;
	return { label: String(o.label), frequency: o.frequency ? String(o.frequency) : "", monitor: !!o.monitor };
}

// [{title, info}] - info lines are separated by <br>
export function parseInfoBoxes(body) {
	var a = parseJson(body);
	if (!Array.isArray(a)) return [];
	return a.map(function (b) {
		var lines = String((b && b.info) || "").split(/<br\s*\/?>/gi).map(function (l) { return l.trim(); })
			.filter(function (l) { return l.length > 0; });
		return { title: String((b && b.title) || ""), lines: lines };
	});
}

export function parseLoadState(body) {
	var o = parseJson(body);
	if (!o || typeof o !== "object") return { stage: "ready", text: "", pct: -1, vfr: false, loggedIn: true };
	return {
		stage: o.stage || "ready",
		text: o.text || "",
		pct: typeof o.pct === "number" ? o.pct : -1,
		vfr: !!o.vfr,
		loggedIn: o.loggedIn !== false,
	};
}

// "EDDF|B|Frankfurt information Bravo ..." -> { icao, letter, text }
export function parseDatis(body) {
	var p = String(body == null ? "" : body).split("|");
	return { icao: p[0] || "", letter: p[1] || "", text: p.length > 2 ? p.slice(2).join("|") : "" };
}

// Comms state: while BeyondATC is busy (speaking, waiting, queued ...) the
// toolbar hides the actions.
export function commsBusy(mode) {
	return !!mode && mode !== "ready" && mode !== "traffic";
}

export function commsCaption(mode) {
	switch (mode) {
		case "queued": return "QUEUED REQUEST";
		case "speaking": return "SPEAKING";
		case "awaiting": return "AWAITING REPLY";
		case "processing": return "PROCESSING";
		case "traffic": return "FREQUENCY BUSY";
		default: return String(mode || "").toUpperCase();
	}
}

// ---- Frequencies ----------------------------------------------------------------------

export var FREQ_ORDER = ["ATIS", "AWOS", "UNICOM", "Information", "Radio", "FlightService", "Clearance", "Ground",
	"Tower", "ApproachDeparture", "Approach", "Departure"];

var AWOS_NAMES = { ASOS: "ASOS", AWS: "AWIS", AWI: "AWIB" };

function awosTitle(items) {
	var name = null, mixed = false;
	items.forEach(function (it) {
		var n = AWOS_NAMES[it.stationType] || "AWOS";
		if (name === null) name = n; else if (name !== n) mixed = true;
	});
	return mixed ? "AWOS" : name || "AWOS";
}

export function freqTitle(type, items) {
	if (type === "ApproachDeparture") return "TRACON";
	if (type === "FlightService") return "FSS";
	if (type === "AWOS") return awosTitle(items || []);
	return type;
}

function freqItem(r) {
	return {
		frequency: String(r.frequency || ""),
		name: String(r.name || ""),
		stationType: r.stationType || "",
		cpdlc: r.cpdlcLogonCode && String(r.cpdlcLogonCode).trim() !== "" ? String(r.cpdlcLogonCode).trim() : "",
		runways: r.runways && String(r.runways).trim() !== "" ? String(r.runways).trim().split(/\s+/) : [],
	};
}

// Frequencies: [{airport, airportName, frequency, name, type, stationType, runways, cpdlcLogonCode}]
// -> { airports: [{ icao, name, groups: [{ type, title, items }] }], center: [], vfr: [] } or null
export function parseFrequencies(body) {
	var list;
	try { list = JSON.parse(String(body == null ? "" : body).replace(",]", "]")); } catch (e) { return null; }
	if (!Array.isArray(list)) return null;
	var byKey = {}, order = [], center = [], vfr = [];
	list.forEach(function (r) {
		if (!r) return;
		if (r.type === "Center") { center.push(freqItem(r)); return; }
		if (r.type === "VFR") { vfr.push(freqItem(r)); return; }
		var key = (r.airport || "") + "|" + (r.airportName || "");
		if (!byKey[key]) { byKey[key] = { icao: r.airport || "", name: r.airportName || "", types: {} }; order.push(key); }
		if (r.type === "None" || !r.type) return;
		var t = byKey[key].types;
		if (!t[r.type]) t[r.type] = [];
		if (!t[r.type].some(function (x) { return x.frequency === String(r.frequency || ""); })) t[r.type].push(freqItem(r));
	});
	var airports = order.map(function (key) {
		var ap = byKey[key];
		var types = FREQ_ORDER.filter(function (t) { return ap.types[t]; });
		Object.keys(ap.types).forEach(function (t) { if (types.indexOf(t) < 0) types.push(t); });
		return {
			icao: ap.icao, name: ap.name,
			groups: types.map(function (t) { return { type: t, title: freqTitle(t, ap.types[t]), items: ap.types[t] }; }),
		};
	});
	return { airports: airports, center: center, vfr: vfr };
}
