// BATCtoEFB airport module (MSFS 2024 standalone WASM module, modules\BatcAirport.wasm).
//
// The EFB app (JavaScript) cannot read the taxiway layout of an airport; SimConnect
// can. This module asks the sim for one airport (runways, taxi points, taxi paths,
// taxi names, parking spots) and sends it to the app over the CommBus as JSON.
// It is the same data BeyondATC uses for its airport overlay.
//
// CommBus events (all text). The app asks, the module answers every question with ONE
// message. Nothing is sent in bursts: while the sim is paused the page does not take
// CommBus messages, they pile up and are all replayed on unpause - a burst of 100
// messages per (repeated) request could freeze the sim then.
//   app -> module  "BATCtoEFB_Ping"        ""            -> "BATCtoEFB_Pong" "<version>"
//   app -> module  "BATCtoEFB_GetAirport"  "<ICAO>"      -> "BATCtoEFB_Airport" "<ICAO>|0|<parts>|"
//                                          ("<ICAO>!" loads it again even when it is in memory)
//                                          error:           "BATCtoEFB_Airport" "<ICAO>|0|0|{"icao":..,"error":".."}"
//   app -> module  "BATCtoEFB_GetPart"     "<ICAO>|<k>"  -> "BATCtoEFB_Airport" "<ICAO>|<k>|<parts>|<json piece>"   (k = 1 .. parts)
// The module keeps the last airport in memory, so asking again costs no new request to the sim.
// The JSON of all parts put together:
//   {"icao":"LOWW","name":"...","lat":..,"lon":..,"alt":..,
//    "rwy":[[lat,lon,heading,length,width,pNum,pDes,sNum,sDes],...],
//    "pt":[[type,orientation,biasX,biasZ],...],
//    "pk":[[type,name,number,heading,radius,biasX,biasZ],...],
//    "pa":[[type,width,runwayNumber,runwayDesignator,start,end,nameIndex],...],
//    "nm":["A","B",...]}
//   or {"icao":"XXXX","error":"..."} when the sim does not know the airport.
//
// Build: tools\build-wasm.ps1 (clang of the MSFS 2024 SDK, C:\MSFS 2024 SDK\WASM).

#include <MSFS/MSFS.h>
#include <MSFS/MSFS_WindowsTypes.h>
#include <MSFS/MSFS_CommBus.h>
#include <SimConnect.h>
#include <stdio.h>
#include <string.h>
#include <string>
#include <vector>

#define MODULE_VERSION "1.3.0"
#define PART_CHARS 30000
#define MAX_ITEMS 200000     // more points / paths than any airport has: a bad index is ignored

static HANDLE g_sim = 0;

enum { DEF_AIRPORT = 1 };
enum { REQ_BASE = 100 };

#pragma pack(push, 1)
struct Airport {
	double lat, lon, alt;
	char name[32];
	int nRunways, nPoints, nParkings, nPaths, nNames;
};
struct Runway {
	double lat, lon, alt;
	float heading, length, width;
	int pNum, pDes, sNum, sDes;
};
struct TaxiPoint {
	int type, orientation;
	float biasX, biasZ;
};
struct TaxiParking {
	int type, name;
	unsigned int number;
	float heading, radius, biasX, biasZ;
};
struct TaxiPath {
	int type;
	float width;
	int rwyNum, rwyDes, start, end;
	unsigned int nameIndex;
};
struct TaxiName {
	char name[32];
};
#pragma pack(pop)

// one request at a time; a new ICAO replaces the one being loaded
struct Load {
	bool busy = false, gotAirport = false;
	unsigned int reqId = 0;
	DWORD sendId = 0;          // SimConnect packet of the request (to match an exception)
	std::string icao;
	Airport ap;
	std::vector<Runway> rwy;
	std::vector<TaxiPoint> pt;
	std::vector<TaxiParking> pk;
	std::vector<TaxiPath> pa;
	std::vector<std::string> nm;
};
static Load g_load;
static unsigned int g_nextReq = REQ_BASE;
static std::string g_queued;     // ICAO asked for while another one loads

// the last airports, each cut into parts the app fetches one by one (a few of them:
// departure and destination, and a second view of the tablet may ask for another one)
#define KEEP_AIRPORTS 4
struct Ready {
	std::string icao;
	std::vector<std::string> parts;
};
static std::vector<Ready> g_ready;      // newest last

static const Ready* findReady(const std::string& icao) {
	for (size_t i = 0; i < g_ready.size(); i++) if (g_ready[i].icao == icao) return &g_ready[i];
	return nullptr;
}

static void num(std::string& s, double v, int decimals) {
	char b[48];
	if (!(v == v) || v > 1e12 || v < -1e12) v = 0;     // NaN, infinite: no valid JSON number
	snprintf(b, sizeof b, "%.*f", decimals, v);
	s += b;
}
static void inum(std::string& s, long long v) {
	char b[32];
	snprintf(b, sizeof b, "%lld", v);
	s += b;
}
// JSON string with plain ASCII only (the app is ASCII anyway)
static void str(std::string& s, const char* p, size_t max) {
	s += '"';
	for (size_t i = 0; i < max && p[i]; i++) {
		unsigned char c = (unsigned char)p[i];
		if (c == '"' || c == '\\') { s += '\\'; s += (char)c; }
		else if (c >= 32 && c < 127) s += (char)c;
		else s += ' ';
	}
	s += '"';
}

// one message: "<ICAO>|<part>|<parts>|<text>"
static void sendMsg(const std::string& icao, size_t part, size_t parts, const std::string& text) {
	std::string msg = icao + "|" + std::to_string(part) + "|" + std::to_string(parts) + "|" + text;
	fsCommBusCall("BATCtoEFB_Airport", msg.c_str(), (unsigned int)msg.size() + 1, FsCommBusBroadcast_JS);
}

// "the airport is loaded, fetch its parts"
static void sendHeader(const Ready& r) {
	sendMsg(r.icao, 0, r.parts.size(), "");
}

static void sendError(const std::string& icao, const char* text) {
	std::string j = "{\"icao\":";
	str(j, icao.c_str(), 8);
	j += ",\"error\":";
	str(j, text, 200);
	j += "}";
	sendMsg(icao, 0, 0, j);
}

static void sendAirport() {
	Load& L = g_load;
	std::string j;
	j.reserve(64 + L.pt.size() * 28 + L.pa.size() * 34 + L.pk.size() * 44);
	j += "{\"icao\":"; str(j, L.icao.c_str(), 8);
	j += ",\"name\":"; str(j, L.ap.name, 32);
	j += ",\"lat\":"; num(j, L.ap.lat, 7);
	j += ",\"lon\":"; num(j, L.ap.lon, 7);
	j += ",\"alt\":"; num(j, L.ap.alt, 1);
	j += ",\"rwy\":[";
	for (size_t i = 0; i < L.rwy.size(); i++) {
		const Runway& r = L.rwy[i];
		if (i) j += ',';
		j += '['; num(j, r.lat, 7); j += ','; num(j, r.lon, 7); j += ','; num(j, r.heading, 2); j += ','; num(j, r.length, 1);
		j += ','; num(j, r.width, 1); j += ','; inum(j, r.pNum); j += ','; inum(j, r.pDes); j += ','; inum(j, r.sNum); j += ','; inum(j, r.sDes); j += ']';
	}
	j += "],\"pt\":[";
	for (size_t i = 0; i < L.pt.size(); i++) {
		const TaxiPoint& p = L.pt[i];
		if (i) j += ',';
		j += '['; inum(j, p.type); j += ','; inum(j, p.orientation); j += ','; num(j, p.biasX, 1); j += ','; num(j, p.biasZ, 1); j += ']';
	}
	j += "],\"pk\":[";
	for (size_t i = 0; i < L.pk.size(); i++) {
		const TaxiParking& p = L.pk[i];
		if (i) j += ',';
		j += '['; inum(j, p.type); j += ','; inum(j, p.name); j += ','; inum(j, p.number); j += ','; num(j, p.heading, 1);
		j += ','; num(j, p.radius, 1); j += ','; num(j, p.biasX, 1); j += ','; num(j, p.biasZ, 1); j += ']';
	}
	j += "],\"pa\":[";
	for (size_t i = 0; i < L.pa.size(); i++) {
		const TaxiPath& p = L.pa[i];
		if (i) j += ',';
		j += '['; inum(j, p.type); j += ','; num(j, p.width, 1); j += ','; inum(j, p.rwyNum); j += ','; inum(j, p.rwyDes);
		j += ','; inum(j, p.start); j += ','; inum(j, p.end); j += ','; inum(j, p.nameIndex); j += ']';
	}
	j += "],\"nm\":[";
	for (size_t i = 0; i < L.nm.size(); i++) {
		if (i) j += ',';
		str(j, L.nm[i].c_str(), 32);
	}
	j += "]}";
	// keep it, cut into parts; the app fetches them one by one
	for (size_t i = 0; i < g_ready.size(); i++) if (g_ready[i].icao == L.icao) { g_ready.erase(g_ready.begin() + i); break; }
	if (g_ready.size() >= KEEP_AIRPORTS) g_ready.erase(g_ready.begin());
	Ready r;
	r.icao = L.icao;
	for (size_t at = 0; at < j.size(); at += PART_CHARS) r.parts.push_back(j.substr(at, PART_CHARS));
	g_ready.push_back(r);
	sendHeader(g_ready.back());
}

// "force": load again even when this airport is in memory (RELOAD in the app)
static void startLoad(const std::string& icao, bool force) {
	if (!g_sim) { sendError(icao, "SimConnect is not open"); return; }
	const Ready* have = force ? nullptr : findReady(icao);
	if (have && !have->parts.empty()) { sendHeader(*have); return; }
	if (g_load.busy) {
		// The app asks again only after it gave up waiting (seconds later). Asking for the
		// airport that is loading, or for the one that waits behind it, means the running
		// request never came back: drop it (its late data has another id) and start anew.
		if (icao != g_load.icao && icao != g_queued) { g_queued = icao; return; }
		g_queued.clear();
	}
	g_load = Load();
	g_load.busy = true;
	g_load.icao = icao;
	g_load.reqId = g_nextReq++;
	HRESULT hr = SimConnect_RequestFacilityData(g_sim, DEF_AIRPORT, g_load.reqId, icao.c_str(), "");
	if (hr != S_OK) { g_load = Load(); sendError(icao, "request failed"); return; }
	SimConnect_GetLastSentPacketID(g_sim, &g_load.sendId);
}

static void nextQueued() {
	if (g_queued.empty()) return;
	std::string q = g_queued;
	g_queued.clear();
	startLoad(q, false);
}

template <typename T> static void put(std::vector<T>& v, DWORD index, DWORD listSize, const void* data) {
	if (index >= MAX_ITEMS || listSize > MAX_ITEMS) return;
	if (listSize && v.size() < listSize) v.resize(listSize);
	if (index >= v.size()) v.resize(index + 1);
	memcpy(&v[index], data, sizeof(T));
}

static void CALLBACK dispatch(SIMCONNECT_RECV* p, DWORD cb, void* ctx) {
	switch (p->dwID) {
	case SIMCONNECT_RECV_ID_FACILITY_DATA: {
		SIMCONNECT_RECV_FACILITY_DATA* f = (SIMCONNECT_RECV_FACILITY_DATA*)p;
		if (!g_load.busy || f->UserRequestId != g_load.reqId) break;
		const void* d = &f->Data;
		switch (f->Type) {
		case SIMCONNECT_FACILITY_DATA_AIRPORT: memcpy(&g_load.ap, d, sizeof(Airport)); g_load.gotAirport = true; break;
		case SIMCONNECT_FACILITY_DATA_RUNWAY: put(g_load.rwy, f->ItemIndex, f->ListSize, d); break;
		case SIMCONNECT_FACILITY_DATA_TAXI_POINT: put(g_load.pt, f->ItemIndex, f->ListSize, d); break;
		case SIMCONNECT_FACILITY_DATA_TAXI_PARKING: put(g_load.pk, f->ItemIndex, f->ListSize, d); break;
		case SIMCONNECT_FACILITY_DATA_TAXI_PATH: put(g_load.pa, f->ItemIndex, f->ListSize, d); break;
		case SIMCONNECT_FACILITY_DATA_TAXI_NAME: {
			const TaxiName* n = (const TaxiName*)d;
			DWORD i = f->ItemIndex;
			if (i >= MAX_ITEMS) break;
			if (g_load.nm.size() <= i) g_load.nm.resize(i + 1);
			g_load.nm[i] = std::string(n->name, strnlen(n->name, 32));
			break;
		}
		default: break;
		}
		break;
	}
	case SIMCONNECT_RECV_ID_FACILITY_DATA_END: {
		SIMCONNECT_RECV_FACILITY_DATA_END* e = (SIMCONNECT_RECV_FACILITY_DATA_END*)p;
		if (!g_load.busy || e->RequestId != g_load.reqId) break;
		g_load.busy = false;
		if (g_load.gotAirport) sendAirport();
		else sendError(g_load.icao, "airport not found in the sim");
		g_load = Load();
		nextQueued();
		break;
	}
	case SIMCONNECT_RECV_ID_EXCEPTION: {
		// the sim refused OUR request (unknown ICAO ...): answer so the app does not wait.
		// Other exceptions (a field of the definition the sim does not know) are not ours.
		SIMCONNECT_RECV_EXCEPTION* x = (SIMCONNECT_RECV_EXCEPTION*)p;
		if (g_load.busy && g_load.sendId && x->dwSendID == g_load.sendId) {
			std::string icao = g_load.icao;
			g_load = Load();
			sendError(icao, "the sim refused the request");
			nextQueued();
		}
		break;
	}
	default: break;
	}
}

static void onPing(const char* buf, unsigned int size, void* ctx) {
	fsCommBusCall("BATCtoEFB_Pong", MODULE_VERSION, (unsigned int)strlen(MODULE_VERSION) + 1, FsCommBusBroadcast_JS);
}

// the ICAO at the start of a message (letters and digits, upper case); "at" ends up behind it
static std::string readIcao(const char* buf, unsigned int size, unsigned int& at) {
	std::string icao;
	for (at = 0; buf && at < size && buf[at] && icao.size() < 8; at++) {
		char c = buf[at];
		if (c >= 'a' && c <= 'z') c = (char)(c - 32);
		if (!((c >= 'A' && c <= 'Z') || (c >= '0' && c <= '9'))) break;
		icao += c;
	}
	return icao;
}

// "<ICAO>" or "<ICAO>!" (load again)
static void onGetAirport(const char* buf, unsigned int size, void* ctx) {
	unsigned int at = 0;
	std::string icao = readIcao(buf, size, at);
	if (icao.size() < 3) return;
	startLoad(icao, at < size && buf[at] == '!');
}

// "<ICAO>|<k>": one part of the airport in memory
static void onGetPart(const char* buf, unsigned int size, void* ctx) {
	unsigned int at = 0;
	std::string icao = readIcao(buf, size, at);
	if (icao.size() < 3 || at >= size || buf[at] != '|') return;
	size_t k = 0;
	for (at++; at < size && buf[at] >= '0' && buf[at] <= '9' && k < 100000; at++) k = k * 10 + (size_t)(buf[at] - '0');
	const Ready* r = findReady(icao);
	if (!r || k < 1 || k > r->parts.size()) { sendError(icao, "airport not in memory, ask again"); return; }
	sendMsg(icao, k, r->parts.size(), r->parts[k - 1]);
}

static void addDef(const char* field) { SimConnect_AddToFacilityDefinition(g_sim, DEF_AIRPORT, field); }

static void defineAirport() {
	// the order here is the order of the fields in the structs above
	const char* fields[] = {
		"OPEN AIRPORT", "LATITUDE", "LONGITUDE", "ALTITUDE", "NAME",
		"N_RUNWAYS", "N_TAXI_POINTS", "N_TAXI_PARKINGS", "N_TAXI_PATHS", "N_TAXI_NAMES",
		"OPEN RUNWAY", "LATITUDE", "LONGITUDE", "ALTITUDE", "HEADING", "LENGTH", "WIDTH",
		"PRIMARY_NUMBER", "PRIMARY_DESIGNATOR", "SECONDARY_NUMBER", "SECONDARY_DESIGNATOR", "CLOSE RUNWAY",
		"OPEN TAXI_POINT", "TYPE", "ORIENTATION", "BIAS_X", "BIAS_Z", "CLOSE TAXI_POINT",
		"OPEN TAXI_PARKING", "TYPE", "NAME", "NUMBER", "HEADING", "RADIUS", "BIAS_X", "BIAS_Z", "CLOSE TAXI_PARKING",
		"OPEN TAXI_PATH", "TYPE", "WIDTH", "RUNWAY_NUMBER", "RUNWAY_DESIGNATOR", "START", "END", "NAME_INDEX", "CLOSE TAXI_PATH",
		"OPEN TAXI_NAME", "NAME", "CLOSE TAXI_NAME",
		"CLOSE AIRPORT",
	};
	for (size_t i = 0; i < sizeof fields / sizeof fields[0]; i++) addDef(fields[i]);
}

extern "C" MSFS_CALLBACK void module_init(void) {
	g_sim = 0;
	if (SimConnect_Open(&g_sim, "BATCtoEFB Airport", NULL, 0, 0, 0) != S_OK) {
		fprintf(stderr, "BATCtoEFB: could not open SimConnect\n");
		g_sim = 0;
	} else {
		defineAirport();
		SimConnect_CallDispatch(g_sim, dispatch, NULL);
	}
	fsCommBusRegister("BATCtoEFB_Ping", onPing, nullptr);
	fsCommBusRegister("BATCtoEFB_GetAirport", onGetAirport, nullptr);
	fsCommBusRegister("BATCtoEFB_GetPart", onGetPart, nullptr);
	onPing(nullptr, 0, nullptr);     // tell an app that is already open
}

extern "C" MSFS_CALLBACK void module_deinit(void) {
	fsCommBusUnregisterAll();
	if (g_sim) SimConnect_Close(g_sim);
	g_sim = 0;
}
