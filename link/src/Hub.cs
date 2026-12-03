// The core of BATCtoEFB Link: settings, server, addresses, the data sources (BeyondATC,
// the sim, SimBrief, METAR) and what the devices and the EFB app get.
//
// To the devices (WebSocket /ws, JSON text messages):
//   {"t":"state", ...}                        once a second: link, sim (own aircraft), connections
//   {"t":"batc","lines":["ATC: ...", ...]}    BeyondATC's own text lines (a new device first gets
//                                              the newest of each kind; the log on "atc_log")
//   {"t":"feed","m":{...aircraft-update...}}  BeyondATC's traffic, at most once a second
// From the devices: {"t":"cmd","text":"..."} - the app's requests and commands for BeyondATC,
// checked against a list (OnDevice); commands only while "devices may control" is on.
// API: /api/info, /api/qr, /api/airport/<ICAO>[?force=1], /api/simbrief, /api/metar/<ICAO>,
//      /api/tiles/<ofm|dem>/<z>/<x>/<y>.png (Tiles.cs: VFR overlay and elevation, kept on disk),
//      /api/nav/<lat>/<lon> (SimNav.cs: airways, VOR, NDB of a 1 x 1 degree cell, for the IFR charts),
//      /api/apt/<lat>/<lon> (SimAirports.cs: airports with runways, frequencies, helipads),
//      /api/obst/<lat>/<lon> (Obstacles.cs: wind turbines, power lines, cable cars, masts),
//      /api/wx/metar?bbox=s,w,n,e (METARs with flight category, aviationweather.gov),
//      /api/wx/radar (the newest rain radar frames of RainViewer; tiles: /api/tiles/rv/...),
//      /api/flights[/<id>.json|.gpx|.kml] (Flights.cs: the recorded flights)
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Net.Http;
using System.Security.Cryptography.X509Certificates;
using System.Text.Json;
using System.Threading;

namespace BatcLink
{
	public class Hub
	{
		public static readonly string Version = typeof(Hub).Assembly.GetName().Version.ToString(3);
		public Config Cfg;
		public readonly WebServer Server = new WebServer();
		public readonly BatcClient Batc = new BatcClient();
		public readonly SimClient Sim = new SimClient();
		public List<LanAddress> Addrs = new List<LanAddress>();
		X509Certificate2 cert;
		Tiles tiles;
		Obstacles obstacles;
		public readonly Flights Recorder = new Flights();
		Timer tick;
		public event Action Changed = () => { };
		readonly object logLock = new object();
		readonly string logFile = Path.Combine(Config.Folder, "link.log");
		static readonly HttpClient http = new HttpClient { Timeout = TimeSpan.FromSeconds(20) };
		readonly Dictionary<string, Tuple<string, DateTime>> webCache = new Dictionary<string, Tuple<string, DateTime>>();

		public string SimState
		{
			get
			{
				if (Sim.Problem.Length > 0) return Sim.Problem;
				if (!Sim.Connected) return "not connected";
				return Sim.Aircraft != null ? "connected" : "connected - no aircraft yet";
			}
		}

		public string BatcState
		{
			get
			{
				if (!Batc.Connected) return "not connected";
				return Batc.FeedConnected ? "connected" : "connected (no traffic feed)";
			}
		}

		public void Start()
		{
			Cfg = Config.Load();
			Server.Log = Log;
			Server.Info = InfoJson;
			Server.Api = Api;
			Server.Hello = Hello;
			Batc.Log = Log;
			Server.OnText = OnDevice;
			tiles = new Tiles(Version) { Log = Log };
			Server.Tiles = tiles.Get;
			tiles.Trim();
			obstacles = new Obstacles(Version) { Log = Log };
			Recorder.Log = Log;
			Recorder.Route = BatcRoute;
			if (http.DefaultRequestHeaders.UserAgent.Count == 0) http.DefaultRequestHeaders.UserAgent.ParseAdd("BATCtoEFB-Link/" + Version);
			Batc.OnLine = line => Server.Broadcast(BatcJson(new[] { line }));
			Sim.Log = Log;
			Restart();
			Batc.Start();
			Sim.Start();
			tick = new Timer(_ => Tick(), null, 1000, 1000);
		}

		// started by the sim (exe.xml, "--sim"): close again when the sim is gone - at once when
		// it says so, else (it crashed) after a minute without SimConnect and without its process
		public bool WithSim;
		// can phones and tablets get in? ok / blocked (firewall rule missing or for another
		// folder) / public (network set to Public) / none (no network); "" until the window checked
		public string NetState = "";
		// the build id of the device page (link\web\build.txt): an open page of another build
		// loads itself again
		public static string WebBuild
		{
			get { var b = WebServer.Resource("/build.txt"); return b == null ? "" : System.Text.Encoding.ASCII.GetString(b).Trim(); }
		}
		public event Action SimEnded = () => { };
		readonly DateTime started = DateTime.Now;
		DateTime simSeen = DateTime.Now;
		int ticks;
		bool ended;

		static readonly string[] SIM_PROCESSES = { "FlightSimulator2024", "FlightSimulator" };

		static bool SimProcessRuns()
		{
			foreach (var n in SIM_PROCESSES)
			{
				var p = System.Diagnostics.Process.GetProcessesByName(n);
				bool any = p.Length > 0;
				foreach (var x in p) x.Dispose();
				if (any) return true;
			}
			return false;
		}

		void CheckSimEnded()
		{
			if (!WithSim || ended) return;
			if (Sim.Quit) { ended = true; Log("the simulator closed: BATCtoEFB Link closes too"); SimEnded(); return; }
			if (++ticks % 10 != 0) return;                       // the process list: every 10 s
			if (Sim.Connected || SimProcessRuns()) { simSeen = DateTime.Now; return; }
			if ((DateTime.Now - started).TotalSeconds > 120 && (DateTime.Now - simSeen).TotalSeconds > 60)
			{
				ended = true;
				Log("the simulator is not running any more: BATCtoEFB Link closes");
				SimEnded();
			}
		}

		void Tick()
		{
			try
			{
				CheckSimEnded();
				var ac = Sim.Aircraft;
				Recorder.Tick(ac != null && (DateTime.Now - ac.At).TotalSeconds < 5 ? ac : null);
				Server.Broadcast(StateJson());
				string feed = Batc.TakeFeed();
				if (feed != null && Server.Devices > 0) Server.Broadcast("{\"t\":\"feed\",\"m\":" + feed + "}");
				Changed();
			}
			catch (Exception e) { Log("tick: " + e.Message); }
		}

		// a new device: the state and the newest line of each kind (the log comes when the
		// device asks with "atc_log", like the app asks BeyondATC)
		string Hello()
		{
			return "[" + StateJson() + "," + BatcJson(Batc.Latest()) + "]";
		}

		static string BatcJson(IEnumerable<string> lines)
		{
			return JsonSerializer.Serialize(new Dictionary<string, object> { ["t"] = "batc", ["lines"] = lines });
		}

		// what a device may ask BeyondATC: the requests of the app ...
		static readonly HashSet<string> ASK = new HashSet<string> { "settings", "datis", "frequencies" };
		// ... and its commands (exact, or the start of the text)
		static readonly HashSet<string> DO = new HashSet<string> { "turnaround", "quit_to_menu", "ack_error" };
		static readonly string[] DO_START = { "set_action: ", "set_autorespond: ", "set_autotune: ", "start_flight: ", "prompt_reply:",
			"set_frequency: ", "set_frequency_com2: ", "play_sample: ", "set_setting: " };

		// a message from a device: {"t":"cmd","text":"set_action: ..."}
		void OnDevice(WsClient c, string json)
		{
			if (json.Length > 4096) return;
			string text;
			try
			{
				using (var doc = JsonDocument.Parse(json))
				{
					var r = doc.RootElement;
					JsonElement t, x;
					if (r.ValueKind != JsonValueKind.Object || !r.TryGetProperty("t", out t) || t.GetString() != "cmd") return;
					if (!r.TryGetProperty("text", out x) || x.ValueKind != JsonValueKind.String) return;
					text = x.GetString();
				}
			}
			catch { return; }
			if (text.IndexOf('\n') >= 0 || text.IndexOf('\r') >= 0) return;
			// the log: the Link has it (BeyondATC sent it to the Link when it connected)
			if (text == "atc_log") { Server.SendTo(c, BatcJson(Batc.History())); return; }
			bool ask = ASK.Contains(text);
			bool act = DO.Contains(text) || DO_START.Any(p => text.StartsWith(p, StringComparison.Ordinal));
			if (!ask && !act) { Log("device: unknown command dropped: " + Short(text)); return; }
			if (act && !Cfg.DevicesControl) return;          // view only (BATCtoEFB Link > Settings)
			if (act) Log("device " + c.Remote + ": " + Short(text));
			Batc.Send(text);
		}

		// BeyondATC's flight (its "Progress" line): [from, to] or null
		string[] BatcRoute()
		{
			foreach (var l in Batc.Latest())
			{
				if (!l.StartsWith("Progress:")) continue;
				try
				{
					using (var d = JsonDocument.Parse(l.Substring(9)))
					{
						JsonElement f, t;
						var r = d.RootElement;
						string a = r.TryGetProperty("from", out f) && f.ValueKind == JsonValueKind.String ? f.GetString() : "";
						string b = r.TryGetProperty("to", out t) && t.ValueKind == JsonValueKind.String ? t.GetString() : "";
						return new[] { a, b };
					}
				}
				catch { return null; }
			}
			return null;
		}

		static string Short(string s) { return s.Length > 120 ? s.Substring(0, 120) + "..." : s; }

		// (re)start the server with the current settings and addresses
		public void Restart()
		{
			Addrs = Net.Addresses();
			if (Cfg.HttpsEnabled && cert == null) cert = Net.Certificate(Addrs, Log);
			Server.Start(Cfg.HttpPort, Cfg.HttpsEnabled ? Cfg.HttpsPort : 0, Cfg.HttpsEnabled ? cert : null);
			lock (webCache) webCache.Clear();
			Changed();
		}

		public void RefreshAddresses()
		{
			var now = Net.Addresses();
			string a = string.Join(",", now.Select(x => x.Ip)), b = string.Join(",", Addrs.Select(x => x.Ip));
			if (a != b)
			{
				Addrs = now;
				// a new address of this PC: the certificate must name it
				if (Cfg.HttpsEnabled) { var c = Net.Certificate(Addrs, Log); if (c != null) { cert = c; Server.Start(Cfg.HttpPort, Cfg.HttpsPort, cert); } }
				Changed();
			}
		}

		public void Stop()
		{
			tick?.Dispose();
			Batc.Stop();
			Sim.Stop();
			Server.Stop();
		}

		// the address for the QR code: https when on, on the home network address
		public string MainUrl
		{
			get
			{
				var p = Addrs.FirstOrDefault(a => a.Primary);
				string ip = p != null ? p.Ip : "127.0.0.1";
				return Cfg.HttpsEnabled && cert != null ? "https://" + ip + ":" + Cfg.HttpsPort + "/" : "http://" + ip + ":" + Cfg.HttpPort + "/";
			}
		}

		public string PlainUrl
		{
			get
			{
				var p = Addrs.FirstOrDefault(a => a.Primary);
				return "http://" + (p != null ? p.Ip : "127.0.0.1") + ":" + Cfg.HttpPort + "/";
			}
		}

		// ---- API ------------------------------------------------------------------------------------
		string InfoJson()
		{
			var o = new Dictionary<string, object>
			{
				["app"] = "BATCtoEFB Link",
				["version"] = Version,
				["url"] = MainUrl,
				["plain"] = PlainUrl,
				["others"] = Addrs.Where(a => !a.Primary).Select(a => a.Ip).ToArray(),
				["https"] = Cfg.HttpsEnabled && cert != null,
				["devices"] = Server.Devices,
				["sim"] = SimState,
				["batc"] = BatcState,
				["network"] = NetState,
				["build"] = WebBuild,
			};
			return JsonSerializer.Serialize(o);
		}

		ApiResult Api(string path)
		{
			string query = "";
			int q = path.IndexOf('?');
			if (q >= 0) { query = path.Substring(q + 1); path = path.Substring(0, q); }
			if (path == "/api/qr")
			{
				string url = MainUrl;
				return ApiResult.Json(JsonSerializer.Serialize(new Dictionary<string, object> { ["url"] = url, ["rows"] = Qr.Rows(Qr.Encode(url)) }));
			}
			if (path.StartsWith("/api/airport/"))
			{
				string j = Sim.Airport(path.Substring(13), query.Contains("force=1"));
				// "" = it is being loaded: ask again in a moment
				return j.Length == 0 ? new ApiResult { Code = 202, Body = "{\"loading\":true}" } : ApiResult.Json(j);
			}
			if (path.StartsWith("/api/nav/"))
			{
				// IFR charts: a cell of 1 x 1 degree of the sim's navigation data ("" = it is being read)
				var c = path.Substring(9).Split('/');
				int la, lo;
				if (c.Length != 2 || !int.TryParse(c[0], out la) || !int.TryParse(c[1], out lo)) return null;
				string j = Sim.NavCell(la, lo);
				return j.Length == 0 ? new ApiResult { Code = 202, Body = "{\"loading\":true}" } : ApiResult.Json(j);
			}
			if (path.StartsWith("/api/apt/") || path.StartsWith("/api/obst/"))
			{
				// airports of the sim / obstacles of a cell of 1 x 1 degree ("" = it is being read)
				bool apt = path.StartsWith("/api/apt/");
				var c = path.Substring(apt ? 9 : 10).Split('/');
				int la, lo;
				if (c.Length != 2 || !int.TryParse(c[0], out la) || !int.TryParse(c[1], out lo)) return null;
				string j = apt ? Sim.AptCell(la, lo) : obstacles.Cell(la, lo);
				return j.Length == 0 ? new ApiResult { Code = 202, Body = "{\"loading\":true}" } : ApiResult.Json(j);
			}
			if (path == "/api/wx/metar")
			{
				// METARs of an area (the map), with flight category: s,w,n,e in whole degrees
				var b = (query.StartsWith("bbox=") ? query.Substring(5) : "").Split(',');
				int s, w, n, e;
				if (b.Length != 4 || !int.TryParse(b[0], out s) || !int.TryParse(b[1], out w) || !int.TryParse(b[2], out n) || !int.TryParse(b[3], out e)) return null;
				if (n <= s || e <= w || n - s > 12 || e - w > 16) return null;
				return Web("https://aviationweather.gov/api/data/metar?bbox=" + s + "," + w + "," + n + "," + e + "&format=json", 600, true);
			}
			if (path == "/api/flights" || path.StartsWith("/api/flights/")) return Recorder.Api(path);
			if (path == "/api/wx/radar") return Web("https://api.rainviewer.com/public/weather-maps.json", 300, true);
			if (path == "/api/simbrief")
			{
				string id = (Cfg.SimbriefId ?? "").Trim();
				if (id.Length == 0) return new ApiResult { Code = 404, Body = "{\"fetch\":{\"status\":\"No SimBrief Pilot ID - set it in BATCtoEFB Link > Settings\"}}" };
				string url = "https://www.simbrief.com/api/xml.fetcher.php?" + (id.All(char.IsDigit) ? "userid=" : "username=") + Uri.EscapeDataString(id) + "&json=1";
				return Web(url, 60, true);
			}
			if (path.StartsWith("/api/metar/"))
			{
				string icao = path.Substring(11).ToUpperInvariant();
				if (icao.Length != 4 || !icao.All(char.IsLetterOrDigit)) return ApiResult.Text("", 404);
				return Web("https://metar.vatsim.net/" + icao, 300, false);
			}
			return null;
		}

		// a web request for the devices (they may not ask other sites themselves), kept for a while
		ApiResult Web(string url, int keepSeconds, bool json)
		{
			lock (webCache)
			{
				Tuple<string, DateTime> c;
				if (webCache.TryGetValue(url, out c) && (DateTime.Now - c.Item2).TotalSeconds < keepSeconds)
					return json ? ApiResult.Json(c.Item1) : ApiResult.Text(c.Item1);
			}
			try
			{
				var body = http.GetStringAsync(url).GetAwaiter().GetResult();
				lock (webCache) webCache[url] = Tuple.Create(body, DateTime.Now);
				return json ? ApiResult.Json(body) : ApiResult.Text(body);
			}
			catch (Exception e)
			{
				Log("web " + url + ": " + e.Message);
				return json ? new ApiResult { Code = 502, Body = "{\"fetch\":{\"status\":\"not reachable\"}}" } : ApiResult.Text("", 502);
			}
		}

		// what every device gets once a second
		string StateJson()
		{
			var a = Sim.Aircraft;
			object sim = null;
			if (a != null && (DateTime.Now - a.At).TotalSeconds < 5)
				sim = new Dictionary<string, object>
				{
					["lat"] = a.Lat, ["lon"] = a.Lon, ["gs"] = a.Gs, ["alt"] = a.Alt, ["vs"] = a.Vs, ["hdg"] = a.Hdg, ["trk"] = a.Trk,
					["windDir"] = a.WindDir, ["windKt"] = a.WindKt, ["fuelLb"] = a.FuelLb, ["flowPph"] = a.FlowPph, ["zulu"] = a.Zulu, ["onGround"] = a.OnGround,
				};
			var o = new Dictionary<string, object>
			{
				["t"] = "state",
				["link"] = Version,
				["build"] = WebBuild,
				["time"] = DateTimeOffset.UtcNow.ToUnixTimeMilliseconds(),
				["simState"] = SimState,
				["batcState"] = BatcState,
				["batc"] = Batc.Connected,
				["batcPort"] = Batc.Port,
				["sim"] = sim,
				["devices"] = Server.Devices,
				["simbrief"] = (Cfg.SimbriefId ?? "").Trim().Length > 0,
				["control"] = Cfg.DevicesControl,
			};
			return JsonSerializer.Serialize(o);
		}

		public void Log(string s)
		{
			lock (logLock)
			{
				try
				{
					Directory.CreateDirectory(Config.Folder);
					if (File.Exists(logFile) && new FileInfo(logFile).Length > 512 * 1024) File.Delete(logFile);
					File.AppendAllText(logFile, DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " " + s + Environment.NewLine);
				}
				catch { }
			}
		}
	}
}
