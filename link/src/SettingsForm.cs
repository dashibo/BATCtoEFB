// Settings of BATCtoEFB Link.
using System;
using System.Drawing;
using System.Windows.Forms;

namespace BatcLink
{
	public class SettingsForm : Form
	{
		readonly Config cfg;
		readonly NumericUpDown http = new NumericUpDown(), https = new NumericUpDown();
		readonly CheckBox httpsOn = new CheckBox(), minimized = new CheckBox(), toTray = new CheckBox(), control = new CheckBox();
		readonly TextBox simbrief = new TextBox();

		public SettingsForm(Config c)
		{
			cfg = c;
			Text = "BATCtoEFB Link - Settings";
			FormBorderStyle = FormBorderStyle.FixedDialog;
			MaximizeBox = false; MinimizeBox = false;
			StartPosition = FormStartPosition.CenterParent;
			ClientSize = new Size(470, 360);
			Font = new Font("Segoe UI", 10f);
			int y = 18;
			// the tablet app in the sim looks for the Link on these http ports only
			Controls.Add(new Label { Text = "41720 - 41729: the tablet app in the sim finds the Link", Location = new Point(268, y - 2), Size = new Size(195, 36), ForeColor = Color.DimGray, Font = new Font("Segoe UI", 8.5f) });
			Row("Port (http)", http, ref y); Num(http, c.HttpPort);
			Row("Port (https)", https, ref y); Num(https, c.HttpsPort);
			Check(httpsOn, "https - lets the device keep its screen on (it shows a certificate warning once)", c.HttpsEnabled, ref y);
			Check(minimized, "Start minimized", c.StartMinimized, ref y);
			Check(toTray, "Minimize to the notification area (next to the clock)", c.MinimizeToTray, ref y);
			Check(control, "Devices may control BeyondATC (off: they only show it)", c.DevicesControl, ref y);
			Row("SimBrief Pilot ID", simbrief, ref y); simbrief.Text = c.SimbriefId; simbrief.Width = 200;
			Controls.Add(new Label { Text = "For the route on the MAP (the same ID as in BeyondATC: SimBrief > Account > Pilot ID).", Location = new Point(18, y), Size = new Size(440, 40), ForeColor = Color.DimGray });
			var ok = new Button { Text = "Save", DialogResult = DialogResult.OK, Location = new Point(270, 315), Size = new Size(90, 30) };
			var cancel = new Button { Text = "Cancel", DialogResult = DialogResult.Cancel, Location = new Point(368, 315), Size = new Size(90, 30) };
			ok.Click += (s, e) => Apply();
			Controls.Add(ok); Controls.Add(cancel);
			AcceptButton = ok; CancelButton = cancel;
		}

		void Row(string label, Control ctl, ref int y)
		{
			Controls.Add(new Label { Text = label, Location = new Point(18, y + 3), Size = new Size(140, 22) });
			ctl.Location = new Point(160, y);
			ctl.Width = 100;
			Controls.Add(ctl);
			y += 34;
		}

		static void Num(NumericUpDown n, int v)
		{
			n.Minimum = 1024; n.Maximum = 65535; n.Value = Math.Max(1024, Math.Min(65535, v));
		}

		void Check(CheckBox b, string t, bool v, ref int y)
		{
			b.Text = t; b.Checked = v; b.Location = new Point(18, y); b.Size = new Size(440, 26);
			Controls.Add(b);
			y += 30;
		}

		void Apply()
		{
			int h = (int)http.Value, s = (int)https.Value;
			if (h == s) s = h + 1;
			cfg.HttpPort = h;
			cfg.HttpsPort = s;
			cfg.HttpsEnabled = httpsOn.Checked;
			cfg.StartMinimized = minimized.Checked;
			cfg.MinimizeToTray = toTray.Checked;
			cfg.SimbriefId = simbrief.Text.Trim();
			cfg.DevicesControl = control.Checked;
		}
	}
}
