// BeyondATC for BATCtoEFB Link:
//   41716 (the toolbar's port): every line BeyondATC sends goes on to the devices; the ATC log
//          and the newest line of each kind are kept for devices that come later. On connect
//          "atc_log" asks for the history, like the toolbar does; "ping" every 20 s keeps it
//          alive. Commands from the devices (Hub checks them) go out with Send().
//   41717 (BeyondATC's traffic feed): only the newest message is kept, slimmed down to what
//          the map uses, and handed on at most once a second.
// The devices get the same text lines BeyondATC sends; a device that comes later gets the
// lines kept so far (the log and the newest of each kind).
using System;
using System.Collections.Generic;
using System.IO;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Threading;
using System.Threading.Tasks;

namespace BatcLink
{
	public class BatcClient
	{
		static readonly HashSet<string> LOG = new HashSet<string> { "ATC", "ATCTraffic", "Player", "Traffic", "CPDLC_ATC", "CPDLC_Pilot" };
		// the newest line of these kinds is kept (what the app shows); DATIS comes on request
		static readonly HashSet<string> KEEP = new HashSet<string> { "Facility", "Com2", "RadioMute", "Callsign", "Actions", "AutoTune", "AutoRespond",
			"CommsState", "InfoBoxes", "Frequencies", "Progress", "Settings", "LoadState", "AppError", "Prompt" };
		// a new flight ("Wipe") clears these, like the app does
		static readonly string[] WIPED = { "Facility", "Com2", "Callsign", "Actions", "CommsState", "InfoBoxes", "Frequencies", "Progress", "Prompt", "LoadState" };
		const int LOG_MAX = 400;
		public const int RETRY_MS = 2000;                 // BeyondATC not there: next try

		readonly LinkedList<string> log = new LinkedList<string>();
		readonly Dictionary<string, string> latest = new Dictionary<string, string>();
		readonly object gate = new object();
		volatile bool running;
		public volatile bool Connected, FeedConnected;
		public Action<string> OnLine = l => { };        // a line for the devices
		public Action<string> Log = s => { };
		string feedNewest;                                // slimmed feed message waiting to go out
		public DateTime FeedAt = DateTime.MinValue;
		public int Port = 41716;                          // BeyondATC (another one only for development)
		ClientWebSocket main;                             // the 41716 connection while open
		readonly SemaphoreSlim sendGate = new SemaphoreSlim(1, 1);   // one send at a time

		public void Start()
		{
			running = true;
			Task.Run(() => Loop("ws://127.0.0.1:" + Port, false));
			Task.Run(() => Loop("ws://127.0.0.1:41717", true));
		}

		public void Stop() { running = false; }

		// the newest line of each kind: what a new device gets first
		public List<string> Latest()
		{
			lock (gate) return new List<string>(latest.Values);
		}

		// the ATC log kept so far: the answer to a device's "atc_log"
		public List<string> History()
		{
			lock (gate) return new List<string>(log);
		}

		// a command for BeyondATC (false when not connected)
		public bool Send(string text)
		{
			var ws = main;
			if (ws == null || ws.State != WebSocketState.Open) return false;
			Task.Run(async () =>
			{
				if (!await sendGate.WaitAsync(5000)) return;
				try { if (ws.State == WebSocketState.Open) await Send(ws, text); }
				catch (Exception e) { Log("send to BeyondATC: " + e.Message); }
				finally { sendGate.Release(); }
			});
			return true;
		}

		// the newest traffic message, once (null when nothing new)
		public string TakeFeed()
		{
			lock (gate) { var f = feedNewest; feedNewest = null; return f; }
		}

		async Task Loop(string url, bool feed)
		{
			int fails = 0;
			while (running)
			{
				using (var ws = new ClientWebSocket())
				{
					try
					{
						ws.Options.KeepAliveInterval = TimeSpan.FromSeconds(20);
						using (var cts = new CancellationTokenSource(5000))
							await ws.ConnectAsync(new Uri(url), cts.Token);
						fails = 0;
						if (feed) FeedConnected = true; else Connected = true;
						Log("BeyondATC " + (feed ? "traffic feed" : "connected") + " (" + url + ")");
						if (!feed)
						{
							// the history comes again with "atc_log": the log starts over
							lock (gate) { log.Clear(); latest.Remove("Prompt"); latest.Remove("AppError"); }
							main = ws;
							await sendGate.WaitAsync();
							try { await Send(ws, "atc_log"); } finally { sendGate.Release(); }
						}
						await Receive(ws, feed);
					}
					catch (Exception e)
					{
						if (fails == 0) Log("BeyondATC " + url + ": " + e.Message);
					}
					finally
					{
						if (feed) FeedConnected = false; else { Connected = false; main = null; }
					}
				}
				// BeyondATC not there: try again every 2 s - a refused connection on this PC costs
				// nothing, and the pilot sees BeyondATC at once when it starts (it was up to 30 s)
				fails++;
				await Task.Delay(RETRY_MS);
			}
		}

		static async Task Send(ClientWebSocket ws, string text)
		{
			var b = Encoding.UTF8.GetBytes(text);
			await ws.SendAsync(new ArraySegment<byte>(b), WebSocketMessageType.Text, true, CancellationToken.None);
		}

		async Task Receive(ClientWebSocket ws, bool feed)
		{
			var buf = new byte[65536];
			var ms = new MemoryStream();
			if (!feed)
				_ = Task.Run(async () =>
				{
					// keep-alive while waiting for messages (one send and one receive may run at once)
					while (running && ws.State == WebSocketState.Open)
					{
						await Task.Delay(20000);
						if (!await sendGate.WaitAsync(5000)) continue;
						try { if (ws.State == WebSocketState.Open) await Send(ws, "ping"); }
						catch { return; }
						finally { sendGate.Release(); }
					}
				});
			while (running && ws.State == WebSocketState.Open)
			{
				WebSocketReceiveResult r;
				using (var cts = new CancellationTokenSource(feed ? 30000 : 70000))
					r = await ws.ReceiveAsync(new ArraySegment<byte>(buf), cts.Token);
				if (r.MessageType == WebSocketMessageType.Close) return;
				ms.Write(buf, 0, r.Count);
				if (ms.Length > 8 * 1024 * 1024) { ms.SetLength(0); continue; }     // nonsense: drop
				if (!r.EndOfMessage) continue;
				string text = Encoding.UTF8.GetString(ms.GetBuffer(), 0, (int)ms.Length);
				ms.SetLength(0);
				if (feed) OnFeed(text); else OnMessage(text);
			}
		}

		void OnMessage(string line)
		{
			int c = line.IndexOf(':');
			string type = c > 0 ? line.Substring(0, c) : line.Trim();
			if (type == "Pong") return;
			lock (gate)
			{
				if (type == "Wipe") { log.Clear(); foreach (var k in WIPED) latest.Remove(k); }
				else if (LOG.Contains(type)) { log.AddLast(line); while (log.Count > LOG_MAX) log.RemoveFirst(); }
				else if (KEEP.Contains(type))
				{
					// an empty Prompt / AppError clears it
					if ((type == "Prompt" || type == "AppError") && line.Substring(c + 1).Trim().Length == 0) latest.Remove(type);
					else latest[type] = line;
				}
			}
			OnLine(line);
		}

		// keep what the map uses of every aircraft; empty keep-alive messages are skipped
		void OnFeed(string text)
		{
			if (text.Length < 3 || text.IndexOf("aircraft", StringComparison.Ordinal) < 0) return;
			try
			{
				using (var doc = JsonDocument.Parse(text))
				{
					var root = doc.RootElement;
					JsonElement list;
					if (!root.TryGetProperty("aircraft", out list) || list.ValueKind != JsonValueKind.Array) return;
					var keep = new[] { "callsign", "tailNumber", "lat", "lon", "alt", "heading", "groundspeed", "state", "inSim", "onGround", "isPlayer", "icaoFrom", "icaoTo" };
					var outList = new List<Dictionary<string, object>>();
					foreach (var a in list.EnumerateArray())
					{
						if (a.ValueKind != JsonValueKind.Object) continue;
						var d = new Dictionary<string, object>();
						foreach (var k in keep)
						{
							JsonElement v;
							if (!a.TryGetProperty(k, out v)) continue;
							switch (v.ValueKind)
							{
								case JsonValueKind.Number: d[k] = v.GetDouble(); break;
								case JsonValueKind.String: d[k] = v.GetString(); break;
								case JsonValueKind.True: d[k] = true; break;
								case JsonValueKind.False: d[k] = false; break;
							}
						}
						outList.Add(d);
					}
					string slim = JsonSerializer.Serialize(new Dictionary<string, object> { ["type"] = "aircraft-update", ["aircraft"] = outList });
					lock (gate) { feedNewest = slim; FeedAt = DateTime.Now; }
				}
			}
			catch { /* not JSON */ }
		}
	}
}
