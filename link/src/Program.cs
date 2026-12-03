// BATCtoEFB Link - start. One copy only: starting it again brings the window up.
//   BATCtoEFB-Link.exe            normal start
//   BATCtoEFB-Link.exe --qr TEXT FILE   writes the QR code of TEXT as rows of 0/1 (self-test)
//   BATCtoEFB-Link.exe --sim            started by the sim (exe.xml, Install-Autostart.cmd): starts in
//                                       the notification area and closes when the sim closes
//   BATCtoEFB-Link.exe --diag ICAO FILE one airport request, every packet of the sim into FILE
//   BATCtoEFB-Link.exe --batc-port N    BeyondATC on port N instead of 41716 (development)
//   BATCtoEFB-Link.exe --web DIR        the device page from DIR instead of from the exe (development)
using System;
using System.Threading;
using System.Windows.Forms;

namespace BatcLink
{
	static class Program
	{
		[STAThread]
		static int Main(string[] args)
		{
			if (args.Length >= 3 && args[0] == "--qr")
			{
				// self-test: the QR code of TEXT as rows of 0/1 into FILE
				System.IO.File.WriteAllLines(args[2], Qr.Rows(Qr.Encode(args[1])));
				return 0;
			}
			if (args.Length >= 3 && args[0] == "--diag")
			{
				// diagnosis: one airport request with an own SimConnect connection, every packet into FILE
				SimClient.Diag(args[1].ToUpperInvariant(), args[2]);
				// and whether the log folder can be written
				try { System.IO.File.AppendAllText(System.IO.Path.Combine(Config.Folder, "link.log"), DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss") + " diag " + args[1] + Environment.NewLine); }
				catch (Exception e) { System.IO.File.AppendAllText(args[2], "log write failed: " + e + Environment.NewLine); }
				return 0;
			}
			if (args.Length >= 2 && args[0] == "--navdiag")
			{
				// diagnosis: the sim's navigation data lists and the airways near Innsbruck into FILE
				SimClient.NavDiag(args[1], args.Length > 3 ? int.Parse(args[2]) : 47, args.Length > 3 ? int.Parse(args[3]) : 11);
				return 0;
			}
			if (args.Length >= 4 && (args[0] == "--nav" || args[0] == "--apt"))
			{
				// self-test against a running sim: cell LAT LON through the normal code (lists, airways), notes into FILE
				var sim = new SimClient();
				var notes = new System.Collections.Generic.List<string>();
				sim.Log = s => notes.Add(DateTime.Now.ToString("HH:mm:ss.fff") + " " + s);
				sim.Start();
				var t0 = DateTime.Now;
				while (!sim.Connected && (DateTime.Now - t0).TotalSeconds < 15) Thread.Sleep(200);
				string j = "";
				while ((DateTime.Now - t0).TotalSeconds < 90)
				{
					j = args[0] == "--apt" ? sim.AptCell(int.Parse(args[1]), int.Parse(args[2])) : sim.NavCell(int.Parse(args[1]), int.Parse(args[2]));
					if (j.Length > 0) break;
					Thread.Sleep(200);
				}
				sim.Stop();
				notes.Add("after " + (DateTime.Now - t0).TotalMilliseconds.ToString("F0") + " ms: " + (j.Length > 600 ? j.Substring(0, 600) + "... (" + j.Length + " chars)" : j));
				System.IO.File.WriteAllLines(args[3], notes);
				return 0;
			}
			if (args.Length >= 4 && args[0] == "--obst")
			{
				// self-test of the obstacles: cell LAT LON (OpenStreetMap, in Switzerland also BAZL), notes into FILE
				var ob = new Obstacles(Hub.Version);
				var notes = new System.Collections.Generic.List<string>();
				ob.Log = s => notes.Add(DateTime.Now.ToString("HH:mm:ss.fff") + " " + s);
				var t0 = DateTime.Now;
				string j = "";
				while ((DateTime.Now - t0).TotalSeconds < 600)
				{
					j = ob.Cell(int.Parse(args[1]), int.Parse(args[2]));
					if (j.Length > 0) break;
					Thread.Sleep(500);
				}
				notes.Add("after " + (DateTime.Now - t0).TotalMilliseconds.ToString("F0") + " ms: " + (j.Length > 600 ? j.Substring(0, 600) + "... (" + j.Length + " chars)" : j));
				System.IO.File.WriteAllLines(args[3], notes);
				return 0;
			}
			if (args.Length >= 3 && args[0] == "--tile")
			{
				// self-test of the tile service: "ofm/9/269/173" twice (the second time from the disk), notes into FILE
				var tl = new Tiles(Hub.Version);
				var notes = new System.Collections.Generic.List<string>();
				tl.Log = s => notes.Add(s);
				foreach (var n in new[] { 1, 2 })
				{
					var sw = System.Diagnostics.Stopwatch.StartNew();
					var r = tl.Get("/api/tiles/" + args[1] + ".png").GetAwaiter().GetResult();
					notes.Add(n + ": " + (r == null ? "null (unknown or out of range)" : r.Code + " " + r.Type + " " + (r.Bytes != null ? r.Bytes.Length + " bytes" : r.Body) + " " + r.Cache) + " in " + sw.ElapsedMilliseconds + " ms");
				}
				System.IO.File.WriteAllLines(args[2], notes);
				return 0;
			}
			if (args.Length >= 3 && args[0] == "--airport")
			{
				// self-test against a running sim: the airport through the normal loading code, the JSON into FILE
				var sim = new SimClient();
				var lines = new System.Collections.Generic.List<string>();
				sim.Log = s => lines.Add(DateTime.Now.ToString("HH:mm:ss.fff") + " " + s);
				sim.Start();
				string j = "", icao = args[1].ToUpperInvariant();
				var t0 = DateTime.Now;
				while (!sim.Connected && (DateTime.Now - t0).TotalSeconds < 15) Thread.Sleep(200);     // SimConnect up
				while ((DateTime.Now - t0).TotalSeconds < 60)
				{
					j = sim.Airport(icao, false);                 // "" while it loads
					if (j.Length > 0) break;
					Thread.Sleep(300);
				}
				sim.Stop();
				lines.Add("result: " + (j.Length > 300 ? j.Substring(0, 300) + "... (" + j.Length + " chars)" : j));
				System.IO.File.WriteAllLines(args[2], lines);
				return 0;
			}
			bool first;
			using (var mutex = new Mutex(true, "Local\\BATCtoEFB-Link", out first))
			using (var show = new EventWaitHandle(false, EventResetMode.AutoReset, "Local\\BATCtoEFB-Link-Show"))
			{
				bool withSim = Array.IndexOf(args, "--sim") >= 0;
				// already running: show it (a start by the sim leaves the running one as it is)
				if (!first) { if (!withSim) show.Set(); return 0; }
				Application.SetHighDpiMode(HighDpiMode.SystemAware);
				Application.EnableVisualStyles();
				Application.SetCompatibleTextRenderingDefault(false);
				var hub = new Hub();
				// development: another BeyondATC port (tools\preview\fake-batc.js listens on 41718)
				int bp = Array.IndexOf(args, "--batc-port");
				if (bp >= 0 && bp + 1 < args.Length && int.TryParse(args[bp + 1], out int port)) hub.Batc.Port = port;
				// development: the device page from a folder instead of from the exe
				int wf = Array.IndexOf(args, "--web");
				if (wf >= 0 && wf + 1 < args.Length && System.IO.Directory.Exists(args[wf + 1])) WebServer.WebFolder = System.IO.Path.GetFullPath(args[wf + 1]);
				Application.ThreadException += (s, e) => hub.Log("error: " + e.Exception);
				AppDomain.CurrentDomain.UnhandledException += (s, e) => hub.Log("fatal: " + e.ExceptionObject);
				hub.WithSim = withSim;
				hub.Start();
				var form = new MainForm(hub);
				// a second start: bring this window up
				var t = new Thread(() => { while (show.WaitOne()) form.BringUp(); }) { IsBackground = true };
				t.Start();
				Application.Run(form);
				hub.Stop();
				return 0;
			}
		}
	}
}
