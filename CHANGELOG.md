# Changelog

All notable changes to BATCtoEFB.

## [2.0.0] - unreleased
### Added
- BusTie-Link replaces BATCtoEFB Link: one Windows program with one icon in the notification area, one autostart with the sim, one firewall rule and one place for updates. The setup installs it.
- Head line of the app: Sim and BATC in colour with a pulsing dot - green connected, amber loading, red not connected.
- Ko-fi card on the SETTINGS page; on the EFB tablet as a QR code to scan with your phone.
### Changed
- Coming from 1.4 / 1.5: the setup removes the old BATCtoEFB Link; BusTie-Link takes over its settings, certificate, recorded flights and map tiles. Your devices keep their address.
- Updates in the BusTie-Link window; the SETTINGS page shows a quiet note when a new version is out (never a popup).
- The SETUP page is now called SETTINGS (German: EINSTELLUNGEN).
- The MAP / TAXI page of the tablet app only says to use BusTie-Link (its QR code or link), as the address can change there.

## [1.5.1] - 2026-12-06
### Changed
- The installer knows when it is an update: it shows the installed version, keeps your choices (autostart, shortcuts, update check), closes a running BATCtoEFB Link and starts it again, and removes a second copy in another Community folder.
- While the sim runs, the installer waits with a note and goes on when the sim has closed.

## [1.5.0] - 2026-12-06
### Added
- Installer `BATCtoEFB-Setup.exe`: finds the Community folder of the Store or Steam version, installs or updates the package, optional autostart of BATCtoEFB Link with the sim, Start menu and desktop shortcut, uninstall in Windows "Apps".
- Updates in BATCtoEFB Link (off until you switch it on): checks once a day, downloads the new setup, checks it and installs it after the sim has closed.
- "Support on Ko-fi" in the Link window, the installer and SETUP.

## [1.4.0] - 2026-12-03
### Added
- BATCtoEFB Link: the whole app on your phone, tablet or browser on your home network - ATC log, actions, FREQ, SETUP, MAP and TAXI. Connect with a QR code, up to 3 devices, work BeyondATC from there or set it to view only.
- MAP: VFR chart (open flightmaps, Europe) on a terrain map, terrain and obstacles coloured against your altitude, IFR HI / LO charts from the sim's navigation data, one chart at a time, a FILTER column for every layer.
- Airports, heliports and helipads of the sim, METAR dots, rain radar, wind arrow; tap the map for airport info, obstacle heights or bearing and distance; NEAREST airports, GLIDE RANGE, TRAFFIC alert.
- BRIEF page: SimBrief briefing, flight times, stopwatch and countdown, notes, flight log with GPX / KML download and replay.
- German user interface (SETUP > Language).
- Notes when phones and tablets are blocked (firewall, network set to Public).
### Changed
- MAP and TAXI moved from the tablet to BATCtoEFB Link, so nothing heavy is drawn in the sim (VR).
- BeyondATC is found within 2 seconds of its start.
