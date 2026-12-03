// Store images: the real window with fixed test data, one scene per image (?scene=...).
// No BeyondATC connection: the BeyondATC messages are fed in directly, so every image
// looks the same. When everything is in place the page title becomes "READY".
import { BatcUi } from "../../src/ui/pages-maps.js";     // the window with MAP and TAXI
import { routeProgress } from "../../src/ui/geo.js";
import { buildAirport, taxiRoute, parseClearance, airportXY } from "../../src/ui/taxi.js";

var SCENES = {
	atc: {
		head: 'BeyondATC<br>on your <span>EFB tablet</span>',
		points: ["Radios, ATIS and clearances at a glance", "Tap an action to talk to ATC", "ATC log - calls to you stand out", "Connects in the background, no toolbar window needed"],
		page: "atc",
	},
	map: {
		head: 'Moving map<br>with <span>BeyondATC traffic</span>',
		points: ["Your SimBrief route and position", "BeyondATC traffic with callsign and route", "Wind, TOD, ETA and fuel at a glance", "Vertical profile, METAR, cities and borders"],
		page: "map", map: { mode: "plane", range: 40 }, flown: 112,
	},
	trackup: {
		head: 'Track up and<br><span>plan vs. actual</span>',
		points: ["The map turns with your track", "Planned level and time at the waypoints", "Early or late at the next waypoint", "Every layer on or off with one tap"],
		page: "map", map: { mode: "plane", range: 40, trackUp: true, profile: false },
	},
	freq: {
		head: 'All frequencies,<br><span>one tap to tune</span>',
		points: ["Departure and destination by station type", "Tap to tune COM1, or COM2 next to it", "Runways and CPDLC logon codes", "D-ATIS on the ATC page"],
		page: "freq",
	},
	setup: {
		head: 'All toolbar<br><span>settings</span>',
		points: ["Auto respond, auto tune, log filters", "Voices, volume and AI traffic density", "Your SimBrief Pilot ID for the map", "Text size for the tablet"],
		page: "setup",
	},
	prompt: {
		head: 'Never miss a<br><span>question from ATC</span>',
		points: ["Yes / no questions and warnings from BeyondATC", "Start IFR or VFR flights from the tablet", "Quit a flight with one tap", "Hover help on every button"],
		page: "atc", prompt: true,
	},
	taxi: {
		head: 'Your taxi route<br>on the <span>sim\'s airport</span>',
		points: ["Airport layout straight from the sim - add-ons too", "Route from the BeyondATC taxi clearance", "Hold short lines, stops before runway crossings", "BeyondATC ground traffic, drag and zoom the map"],
		page: "taxi", taxi: true,
	},
};

// TAXI scene: Tokyo Haneda with the sim's own taxi network (tools/test-data/airport-rjtt-sim.json),
// the aircraft a little way out of its stand, the clearance BeyondATC gave there
var TAXI_CLR = "Austrian 51, taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D.";
var TAXI_START = [35.5662, 139.7718];
var M_LAT = 111320;
function toLatLon(ap, p) { return { lat: ap.lat + p.y / M_LAT, lon: ap.lon + p.x / (M_LAT * Math.cos(ap.lat * Math.PI / 180)) }; }

function taxiScene(ui, ap, raw) {
	ui.apLink = { module: "1.1.0", ping: function () {}, timeouts: function () {},
		get: function (icao, done) { done(icao === "RJTT" ? null : "airport not found in the sim", icao === "RJTT" ? ap : null); } };
	ui.onMessage("Callsign: " + JSON.stringify({ full: "Austrian 51", shortForm: "AUA51" }));
	ui.onMessage("Facility: Tokyo Ground|121.625");
	ui.onMessage("Progress: " + JSON.stringify({ from: "RJTT", to: "LOWW", pct: 0 }));
	ui.onMessage("InfoBoxes: " + JSON.stringify([{ title: "Squawk", info: "4716" }, { title: "Taxi to Runway", info: "05" },
		{ title: "Taxi Via", info: "Q1, T14, B14, R, J, E, D" }]));
	ui.onMessage("Player: Tokyo Ground, Austrian 51, request taxi.");
	ui.onMessage("ATC: " + TAXI_CLR);
	ui.onMessage("Player: Taxi to holding point D1, runway 05, via Q1, T14, B14, R, J, E, D, Austrian 51.");
	// the aircraft: 150 m along the route, heading along it
	var c = parseClearance(TAXI_CLR);
	var r = taxiRoute(ap, airportXY(ap, TAXI_START[0], TAXI_START[1]), c.via, c.rwy, c);
	var i = 1;
	while (i < r.cum.length - 1 && r.cum[i] < 150) i++;
	var a = ap.nodes[r.nodes[i - 1]], b = ap.nodes[r.nodes[i]];
	var me = toLatLon(ap, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
	var hdg = (Math.atan2(b.x - a.x, b.y - a.y) * 180 / Math.PI + 360) % 360;
	var V = { "PLANE LATITUDE": me.lat, "PLANE LONGITUDE": me.lon, "GROUND VELOCITY": 14, "INDICATED ALTITUDE": 20, "VERTICAL SPEED": 0,
		"PLANE HEADING DEGREES TRUE": hdg, "GPS GROUND TRUE TRACK": hdg, "AMBIENT WIND DIRECTION": 40, "AMBIENT WIND VELOCITY": 8,
		"FUEL TOTAL QUANTITY WEIGHT": 98000, "NUMBER OF ENGINES": 2, "SIM ON GROUND": 1 };
	window.SimVar = { GetSimVarValue: function (n) {
		if (n === "E:ZULU TIME") { var d = new Date(); return d.getUTCHours() * 3600 + d.getUTCMinutes() * 60 + d.getUTCSeconds(); }
		return V[n] || 0;
	} };
	// BeyondATC ground traffic: parked at stands near us, two taxiing on the route ahead
	var cs = ["ANA844", "JAL39", "ANA968", "SKY41", "APJ859", "JAL641", "ANA8428", "ADO23", "SFJ77", "JAL501", "ANA247", "JAL120"];
	var base = raw.pt.length;
	var parks = ap.nodes.map(function (n, ix) { return { n: n, ix: ix }; }).filter(function (p) { return p.n.park; }).map(function (p) {
		var n = p.n;
		return { n: n, hdg: Number(raw.pk[p.ix - base][3]) || 0, d: Math.sqrt((n.x - a.x) * (n.x - a.x) + (n.y - a.y) * (n.y - a.y)) };
	}).filter(function (p) { return p.d > 80 && p.d < 700; }).sort(function (x, y) { return x.d - y.d; });
	var list = [];
	for (var k = 0; k < parks.length && list.length < 9; k += 2) {
		var q = toLatLon(ap, parks[k].n);
		list.push({ callsign: cs[list.length], lat: q.lat, lon: q.lon, heading: parks[k].hdg, state: "Parked", onGround: true, inSim: true, groundspeed: 0 });
	}
	[Math.min(r.nodes.length - 2, i + 14), Math.min(r.nodes.length - 2, i + 30)].forEach(function (j, m) {
		var p = ap.nodes[r.nodes[j]], p2 = ap.nodes[r.nodes[j + 1]], q = toLatLon(ap, p);
		list.push({ callsign: cs[9 + m], lat: q.lat, lon: q.lon, heading: (Math.atan2(p2.x - p.x, p2.y - p.y) * 180 / Math.PI + 360) % 360,
			state: "Taxi", onGround: true, inSim: true, groundspeed: 12 });
	});
	ui.onFeed(JSON.stringify({ type: "aircraft-update", aircraft: list }));
	// the view a little ahead into the airport (moved by hand), not centred on the aircraft at the shore
	var h = 1;
	while (h < r.cum.length - 1 && r.cum[h] < r.cum[i] + 800) h++;
	var ctr = ap.nodes[r.nodes[h]];
	ui.taxiMode = "free";
	ui.taxiView = { cx: ctr.x - 80, cy: ctr.y + 10, mpp: 1.55, rot: 0 };
}

var FREQ = [
	["LOWW", "Vienna Schwechat", "122.955", "Vienna Information", "ATIS", "", ""],
	["LOWW", "Vienna Schwechat", "121.830", "Vienna Delivery", "Clearance", "", "LOWW"],
	["LOWW", "Vienna Schwechat", "121.605", "Vienna Apron", "Ground", "", ""],
	["LOWW", "Vienna Schwechat", "121.780", "Vienna Ground", "Ground", "", ""],
	["LOWW", "Vienna Schwechat", "119.405", "Vienna Tower", "Tower", "11 29", ""],
	["LOWW", "Vienna Schwechat", "123.805", "Vienna Tower", "Tower", "16 34", ""],
	["LOWW", "Vienna Schwechat", "124.555", "Vienna Radar", "ApproachDeparture", "", ""],
	["EDDM", "Munich", "123.130", "Muenchen Information", "ATIS", "", ""],
	["EDDM", "Munich", "121.780", "Muenchen Ground", "Ground", "", ""],
	["EDDM", "Munich", "118.705", "Muenchen Tower", "Tower", "08L 26R", ""],
	["EDDM", "Munich", "127.955", "Muenchen Approach", "Approach", "", ""],
	["", "", "134.355", "Wien Radar", "Center", "", ""],
	["", "", "129.105", "Langen Radar", "Center", "", ""],
].map(function (f) { return { airport: f[0], airportName: f[1], frequency: f[2], name: f[3], type: f[4], stationType: "", runways: f[5], cpdlcLogonCode: f[6] }; });

var SETTINGS = {
	simIs2024: true, taxiArrowsShown: false, voiceVolume: 80, uiSounds: true, dynamicVoiceOn: false, dynamicVoiceGender: 0,
	voiceGenderOptions: [{ value: "0", label: "Any" }, { value: "1", label: "Female" }, { value: "2", label: "Male" }],
	autoRespondVoice: 2, autoRespondVoiceOptions: ["US Male", "US Female", "UK Male", "UK Female", "AU Male"],
	premiumUnits: 48250, premiumUnitsMax: 100000, controllerVoice: "Premium", trafficVoice: "Local",
	voiceQualityOptions: [{ value: "Off", label: "Off (No Cost)" }, { value: "Local", label: "Local (No Cost)" }, { value: "Premium", label: "Premium (Higher Cost)" }],
	trafficOn: true, parkedDensity: 6, departuresDensity: 5, arrivalsDensity: 5, enrouteDensity: 3,
	navigraphLinked: true, navigraphUltimate: true, navigraphLiveTraffic: false,
};

var MESSAGES = [
	"LoadState: " + JSON.stringify({ stage: "ready", text: "", pct: -1, vfr: true, loggedIn: true }),
	"Callsign: " + JSON.stringify({ full: "Austrian 7 Kilo Echo", shortForm: "AUA7KE" }),
	"Facility: Wien Radar|134.355",
	"Com2: " + JSON.stringify({ label: "Vienna Information", frequency: "122.955", monitor: true }),
	"RadioMute: " + JSON.stringify({ com1: false, com2: false }),
	"AutoTune: true", "AutoRespond: false",
	"InfoBoxes: " + JSON.stringify([{ title: "Squawk", info: "4621" }, { title: "Cleared", info: "FL340<br>direct ABNUD" }, { title: "Next", info: "Muenchen Radar 129.100" }]),
	"Progress: " + JSON.stringify({ from: "LOWW", to: "EDDM", pct: 46 }),
	"CommsState: " + JSON.stringify({ mode: "ready", text: "" }),
	"Actions: [Request Descent¬Request Direct¬Request Higher¬Request Lower¬Request Weather..¬]",
	"ATC: Austrian 7 Kilo Echo, radar contact, climb flight level 340.",
	"Player: Climb flight level 340, Austrian 7 Kilo Echo.",
	"ATCTraffic: Lufthansa 2 Tango Alpha, descend flight level 250.",
	"Traffic: Descend flight level 250, Lufthansa 2 Tango Alpha.",
	"CPDLC_ATC: PROCEED DIRECT ABNUD",
	"Player: Request direct ABNUD, Austrian 7 Kilo Echo.",
	"ATC: Austrian 7 Kilo Echo, proceed direct ABNUD, contact Wien Radar 134.355.",
	"Player: Direct ABNUD, Wien Radar 134.355, Austrian 7 Kilo Echo.",
	"ATC: Austrian 7 Kilo Echo, Wien Radar, identified. Maintain flight level 340.",
	"Frequencies: " + JSON.stringify(FREQ),
	"DATIS: LOWW|B|VIENNA INFORMATION BRAVO. RUNWAY 29 FOR DEPARTURE, RUNWAY 34 FOR ARRIVAL. WIND 280 DEGREES 8 KNOTS. CAVOK. TEMPERATURE 12, DEW POINT 4. QNH 1018.",
	"DATIS: EDDM|K|MUENCHEN INFORMATION KILO. RUNWAYS 26L AND 26R IN USE. WIND 250 DEGREES 12 KNOTS. FEW 3500. TEMPERATURE 9, DEW POINT 3. QNH 1016.",
	"DATIS_END:",
	"Settings: " + JSON.stringify(SETTINGS),
];

window.addEventListener("load", function () {
	var name = (location.search.match(/scene=([a-z]+)/) || [])[1] || "atc";
	var sc = SCENES[name] || SCENES.atc;
	if (!sc.taxi) return start(sc, null);
	fetch("/tools/test-data/airport-rjtt-sim.json").then(function (r) { return r.json(); }).then(function (raw) { start(sc, buildAirport(raw), raw); });
});

function start(sc, taxiAp, taxiRaw) {
	if (sc.flown) window.FAKE_FLOWN_NM = sc.flown;
	document.getElementById("head").innerHTML = sc.head;
	document.getElementById("points").innerHTML = sc.points.map(function (p) { return "<li>" + p + "</li>"; }).join("");

	var ui = new BatcUi(document.getElementById("efb"), { efb: true, visible: true,
		simbriefUrl: "/tools/preview/fake-ofp.json", metarUrl: "/fake-metar/" });
	window.batc = ui;
	var s = ui.settings;
	s.font = "M"; s.simbriefId = "123456";
	if (sc.map) {
		ui.mapMode = sc.map.mode; ui.mapRange = sc.map.range; s.mapTrackUp = !!sc.map.trackUp;
		if (sc.map.profile === false) s.mapProfile = false;
	}
	// a connection without a socket: the messages are fed in directly
	ui.onOpen();
	MESSAGES.forEach(function (m) { ui.onMessage(m); });
	ui.page = sc.page;
	// flown track from the take-off to the aircraft
	var at = window.FAKE_FLOWN_NM;
	for (var d = 2; d < at; d += 3) {
		window.FAKE_FLOWN_NM = d;
		ui.trail.push({ lat: SimVar.GetSimVarValue("PLANE LATITUDE"), lon: SimVar.GetSimVarValue("PLANE LONGITUDE") });
	}
	window.FAKE_FLOWN_NM = at;
	ui.loadSimBrief(true);
	ui.feed.start = function () {};      // no socket: the traffic feed is fed in below
	ui.show(true);
	// BeyondATC traffic feed (port 41717): in the sim (pink) and radio only (purple)
	var FEED = [
		["DLH2TA", 48.36, 15.40, 34000, 80, "EDDF", "LOWW", true], ["BAW8ML", 48.30, 14.30, 30500, 200, "EGLL", "LIRF", true],
		["AUA131", 48.16, 14.62, 36000, 250, "LOWW", "LFPG", false], ["SWR29W", 48.02, 13.70, 34800, 300, "LIMC", "EKCH", false],
		["RYR4TK", 48.28, 13.20, 25000, 90, "EGSS", "LOWW", true], ["THY1SV", 47.86, 13.12, 38000, 30, "LTFM", "EDDH", true],
		["EWG7KP", 48.30, 12.26, 12000, 100, "EDDK", "LOWW", true], ["AUA411", 48.113, 16.565, 600, 120, "LOWW", "LIRF", true, "Parked"],
	];
	ui.onFeed(JSON.stringify({ type: "aircraft-update", aircraft: FEED.map(function (a) {
		return { callsign: a[0], lat: a[1], lon: a[2], alt: a[3], heading: a[4], icaoFrom: a[5], icaoTo: a[6], inSim: a[7],
			state: a[8] || "Flight", onGround: !!a[8], groundspeed: a[8] ? 0 : 450, isPlayer: false };
	}) }));
	if (taxiAp) taxiScene(ui, taxiAp, taxiRaw);
	if (sc.prompt) {
		ui.onMessage("Prompt: " + JSON.stringify({ id: "p1", title: "Descent", text: "Muenchen Radar asks: can you accept a descent to flight level 240 now?", yesLabel: "Accept", noLabel: "Unable" }));
	}
	setTimeout(function () {
		ui.sim = ui.sampleFlight();
		if (taxiAp) ui.pollTaxi();
		// take-off time so that we are 2 minutes late at the next waypoint
		var p = ui.ofp && ui.sim ? routeProgress(ui.ofp.fixes, ui.sim.lat, ui.sim.lon) : null;
		if (p) ui.takeoffZulu = ui.sim.zulu + p.nextDist / ui.sim.gs * 3600 - ui.ofp.fixes[p.next].t - 125;
		ui.render();
		setTimeout(function () { ui.render(); document.title = "READY"; }, 2500);
	}, 1500);
}
