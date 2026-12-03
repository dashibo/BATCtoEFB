BATCtoEFB Link  (part of BATCtoEFB, optional)
=============================================

BATCtoEFB Link puts the whole BATCtoEFB app - ATC log, actions, FREQ, SETUP,
and the MAP and TAXI pages - on your phone, tablet or a browser. You can work
BeyondATC from there. You do not need it for the tablet app in the sim.

START IT
- By hand: double-click BATCtoEFB-Link.exe (this folder). A window shows a
  QR code; scan it with the phone or tablet (same Wi-Fi as this PC). The QR
  code is also on the "Map / Taxi" page of the tablet app in the sim.
- With the sim: double-click Install-Autostart.cmd once. From the next sim
  start, the sim starts BATCtoEFB Link (in the notification area next to the
  clock) and it closes with the sim. Remove-Autostart.cmd takes that out
  again. Run Install-Autostart.cmd again if you move the package folder.

FIRST TIME
- Click "Allow devices" in the window (Windows asks for permission once:
  firewall rule for the home network only). The rule belongs to the folder
  BATCtoEFB Link runs from: after moving or copying the package (e.g. into
  Community) click "Allow devices" again. Until then the "Map / Taxi" page
  of the tablet app says "Phones and tablets cannot connect".
- Your Wi-Fi must be a "Private" network in Windows.
- The browser warns about the certificate once: Advanced - Proceed. That is
  expected (your own PC, nothing leaves the home network). The plain http
  address works as well, but then the screen of the device may switch off.

GOOD TO KNOW
- At most 3 devices at a time. A fourth one sends the one connected longest
  off; that one shows RECONNECT. "Disconnect all" (window, or the Map / Taxi
  page of the tablet app) disconnects all of them.
- The SimBrief Pilot ID for the MAP route: Settings in the window.
- Updating BATCtoEFB: close the sim and BATCtoEFB Link first (else Windows
  cannot replace BATCtoEFB-Link.exe).
- Settings and the log file: %APPDATA%\BATCtoEFB-Link
