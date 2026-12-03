# BATCtoEFB - BeyondATC on the EFB

## Short description (one line)

BeyondATC on your MSFS 2024 EFB tablet - ATC log, actions, radios, frequencies, settings - and with BATCtoEFB Link the whole app plus a moving map and a taxi map on your phone, tablet or browser.

---

## Description

**BATCtoEFB** is a functional **application for the MSFS 2024 EFB tablet** (Community package with its own JavaScript / HTML app, installed like any other EFB app). It connects to the **BeyondATC** app on your PC, just like the BeyondATC toolbar panel does, and brings everything the toolbar offers onto the tablet in your cockpit. No floating toolbar window on your screen or in VR - just open the app on the tablet.

New in 1.4.0: **BATCtoEFB Link**, in the same package and optional - the whole app with a **moving MAP** and a **TAXI map** on your **phone, tablet or browser**, connected with a QR code. You can work BeyondATC from there.

The tablet stays connected in the background: the ATC log and questions from BeyondATC are waiting for you when you open the app.

### ATC page
- **Radios** in one line: what COM1 and COM2 are tuned to, with MUTED, MON and MON+TX, and your callsign.
- **ATIS:** the D-ATIS text of your departure (until half way) or destination, with the ATIS frequency - tap to tune COM1 or COM2. Two lines of text, tap to read all.
- **Info boxes from BeyondATC:** squawk, clearance, taxi to runway, taxi via and more, up to 6 side by side.
- **ATC log** with its own scroll bar: everything said on the frequency, **newest on top and marked NEW**, each with date and time. **ATC calls to you stand out in bold light blue.**
- **Actions** right next to the log: tap a request to say it. While BeyondATC talks or waits for a reply, the status is shown instead.
- **Questions and warnings** from BeyondATC (yes / no) as a clear overlay. Start an IFR or VFR flight from the tablet, quit a flight with one tap.

### FREQ page
- The stations of your departure and destination, one line per type (Clearance, Ground, Tower, Approach ...).
- Tap the blue frequency to tune COM1, or COM2 next to it.
- Station name, CPDLC logon code and runways right under each frequency.

### SETUP page
- **Options:** Auto Respond, Auto Tune Radio, show or hide traffic and CPDLC messages in the log.
- **BeyondATC settings:** taxi arrows, voice volume, UI sounds, co-pilot voice (with voice samples), voice quality, premium characters, AI traffic and densities, Navigraph live traffic.
- The **text size** of the app. Hover help on every button, like in the toolbar.

### BATCtoEFB Link - the app on your phone, tablet or browser (optional)
A small Windows program in the package folder (`Link\BATCtoEFB-Link.exe`). You do not need it for the tablet app. While it runs:
- **The whole app on up to 3 devices** on your home network: ATC log and actions, FREQ, SETUP - plus **MAP** and **TAXI**. Work BeyondATC from the device (or set it to view only). A fourth device sends the oldest off; **DISCONNECT ALL** in the window and on the tablet.
- **Connect with the QR code** - in its window, or on the new **MAP / TAXI** page of the tablet app, which appears while BATCtoEFB Link runs.
- **Made for phones:** touch (swipe the log, drag and pinch the maps), full screen, keep the screen on, home screen icon. TAXI on the ground, MAP in the air by itself.
- **Starts with the sim if you want:** double-click `Install-Autostart.cmd` once - the sim then starts it in the notification area and it closes with the sim. `Remove-Autostart.cmd` takes it out again.
- **Easy setup:** firewall button (home network only), network check, its own certificate for https.
- The maps are drawn on your device, not in the sim - nice for VR.

### MAP page (BATCtoEFB Link)
- A moving map with your aircraft and the route of your **SimBrief** flight plan (flown part grey, active leg magenta), on a background with land, water, lakes, country borders and names.
- **PLANE** follows your aircraft, **ROUTE** shows the whole flight. **North up** or **track up**.
- **Info bar:** ground speed, altitude and vertical speed, heading and track, wind with head/tail and crosswind part, UTC, next waypoint, distance to go, ETE / ETA and fuel now and estimated at the destination.
- **Layers, each with its own switch:**
  - **TRAFFIC:** the traffic of BeyondATC, like its Traffic Map: pink in the sim, purple radio only, each with callsign, flight level and route (parked aircraft are left out)
  - **TRAIL:** your flown track
  - **TOD:** distance and time to the top of descent
  - **ATC:** the station on COM1 / COM2
  - **PLAN:** planned level and time at the waypoints ahead, and whether you are early or late at the next one
  - **PLACES:** cities and big airports
  - **METAR:** real-world METAR of departure, destination and alternate
  - **PROFILE:** vertical profile of the route with your position
  - **VFR:** a VFR chart - the **open flightmaps** overlay (airspaces with limits, airfields, frequencies, reporting points; Europe) on a light map with the terrain tinted by height
  - **TERRAIN:** the terrain coloured against your altitude - **grey fine, yellow within 1000 ft below you, red within 100 ft or higher, green on the ground**; **TERRAIN 10 NM** in the info bar; the terrain in the profile, or without a plan the ground straight ahead
  - **IFR HI / IFR LO:** IFR high and low charts from the **sim's own navigation data** (what your FMS uses): airways with minimum altitude, VORs and NDBs with frequencies, fixes
  - One chart at a time: switching VFR, TERRAIN, IFR HI or IFR LO on switches the others off
  - **FILTER column** left of the map: choose what the map shows - VFR overlay, height colours, relief and the **VFR detail (LOW / NORM / HIGH)**, IFR airways, names, VORs, NDBs, fixes, and every map layer. The VFR chart shows in full detail up to 150 NM, above as an overview
  - Your route is **magenta** in every mode, on a rim so it stands out from charts and airspaces
  - **OBSTACLES:** wind turbines, power lines, cable cars and masts (OpenStreetMap for Europe, the official **BAZL** data for Switzerland) - coloured against your altitude like TERRAIN, and counted in TERRAIN 10 NM
  - **Airports, heliports and helipads** of the sim; **METAR dots** by flight category, **rain radar**, the wind as an arrow
  - **Tap the map:** airport info with runways, frequencies (tune COM1) and METAR, obstacle heights, or a line with bearing, distance and time
  - **NEAREST** airports (with heliports, minimum runway), **GLIDE RANGE** with wind and terrain, **TRAFFIC alert** (like TCAS) and a traffic list - everything on or off in the FILTER column

### BRIEF page (BATCtoEFB Link)
- The **SimBrief briefing** on one page: route, levels, planned times, fuel, weights, weather
- **Flight times** seen in the sim (block off, take-off, landing, block on), a **stopwatch** with laps and a **countdown**
- A **notepad** for clearance, ATIS, QNH ...
- **Flight log:** BATCtoEFB Link records every flight by itself - download it as **GPX / KML** (LittleNavMap, Google Earth) or **replay** it on the map
- Interface in **English or German** (SETUP > Language)
- Chart and height tiles are fetched once by BATCtoEFB Link and kept on the sim PC (internet needed the first time).

### TAXI page (BATCtoEFB Link)
- A clean line map of the airport you are at, **straight from the sim** (the same data BeyondATC uses for its airport overlay): runways, taxiways as thin lines with their names, hold short lines, and parking spots when you zoom in - it matches your scenery, add-on airports too.
- With a **taxi clearance from BeyondATC** your route is drawn over the sim's taxi network: along the taxiways of the clearance in their order, to where the clearance ends - the **named holding point** ("holding point D1, runway 05"), a **hold short line** ("hold short of runway 34L") or, after landing, **your stand**.
- **Runway crossings:** the route stops at the hold short line in front of a runway to cross (HOLD SHORT 16R/34L) and goes on once ATC clears you to cross; the rest of the route is shown dim.
- Above the map: the clearance, TAXI TO, the taxiways (the one you are on highlighted), the next turn, and distance and time to the hold short line.
- **BeyondATC traffic on the ground**, taxiing and parked, as arrow heads with callsigns.
- ROUTE, PLANE and ALL views, north up or track up, each layer with its own switch. Drag and zoom with the mouse or your fingers.
- The route is worked out by the app from the clearance (BeyondATC does not share its own route line), so small differences between two junctions are possible.

### Requirements
- Microsoft Flight Simulator 2024 (EFB tablet), up to date.
- The **BeyondATC** app running on the same PC (made for the BeyondATC toolbar protocol 3.1).
- For BATCtoEFB Link: Windows 10 / 11 (64-bit) and a phone, tablet or PC on the same Wi-Fi / network.
- For the map route: a free **SimBrief** account (Pilot ID entered once in BATCtoEFB Link).
- Internet access for SimBrief and METAR (optional - everything else works offline).

### Package contents
A standard MSFS 2024 Community package (`kobiwaldi-batctoefb`):
- `manifest.json`, `layout.json`
- `html_ui/efb_ui/efb_apps/BATCtoEFB/`: the EFB application (JavaScript, CSS, app icon), built with the MSFS 2024 EFB API
- `ContentInfo/kobiwaldi-batctoefb/Thumbnail.jpg`
- `Link/`: BATCtoEFB Link (optional Windows program, not loaded by the sim): `BATCtoEFB-Link.exe`, `SimConnect.dll`, `Install-Autostart.cmd`, `Remove-Autostart.cmd`, `README-Link.txt`

### Installation
1. Close the sim.
2. Copy the folder `kobiwaldi-batctoefb` into your MSFS 2024 **Community** folder.
3. Start the sim and the BeyondATC app.
4. Open the EFB tablet in the cockpit - BATCtoEFB is in the app list.
5. Optional: start `Link\BATCtoEFB-Link.exe` (or double-click `Link\Install-Autostart.cmd` once to start it with the sim), click "Allow devices" the first time, scan the QR code.

**Updating:** close the sim and BATCtoEFB Link, delete the old `kobiwaldi-batctoefb` folder first, then copy the new one.

### Good to know
- You can use the BeyondATC toolbar panel, the tablet and the devices at the same time.
- Some settings live only in the BeyondATC app itself (account, hotkeys).
- Traffic comes straight from BeyondATC (local connection, like its own Traffic Map).
- METAR comes from VATSIM (real-world reports); with the sim's live weather they match roughly.
- Map data: Natural Earth (public domain). VFR chart: open flightmaps (openflightmaps.org). Terrain: Terrain Tiles on AWS by Mapzen (USGS and others). Real-world data - the sim's terrain can differ a little; not for real navigation.
- The browser warns about the certificate of BATCtoEFB Link once (your own PC) - Advanced, Proceed.

### Notes
- For flight simulation only.
- BATCtoEFB is an independent add-on and is **not affiliated with BeyondATC**. You need the BeyondATC app.

Feedback and suggestions are welcome in the comments!

---

## Changelog

**1.4.0** - New: BATCtoEFB Link - the whole app with MAP and TAXI on your phone, tablet or browser
- **BATCtoEFB Link** (optional, package folder `Link`): a small Windows program that puts the whole app on up to 3 devices on your home network - ATC log, actions, FREQ, SETUP, MAP and TAXI. Work BeyondATC from the device, or set it to view only.
- Connect with the QR code: in its window, or on the new MAP / TAXI page of the tablet app (appears while BATCtoEFB Link runs).
- Made for phones: touch, full screen, keep the screen on, home screen icon; TAXI on the ground and MAP in the air by itself.
- At most 3 devices; a fourth one sends the oldest off. DISCONNECT ALL in the window and on the tablet.
- Starts with the sim if you want: `Install-Autostart.cmd` (sim's exe.xml, notification area, closes with the sim); `Remove-Autostart.cmd` takes it out again.
- Reads the airport layout for TAXI from the sim over SimConnect; firewall and network checks, own certificate for https.
- MAP on the device: **VFR chart** (open flightmaps, Europe) on a terrain map; **TERRAIN** coloured against your altitude (grey / yellow / red, green on the ground), TERRAIN 10 NM in the info bar and the terrain in the profile; **IFR HI and IFR LO** charts from the sim's navigation data.
- Every button has a tooltip (press and hold on a touch screen).
- The tablet app no longer draws MAP and TAXI (they moved to BATCtoEFB Link - nothing heavy in the sim, good for VR). The airport module `modules/BatcAirport.wasm` is gone from the package.

**1.3.0** - MAP and TAXI are back, rebuilt to be light on the sim (after a report of a sim freeze in VR and one of a crash to desktop while moving and zooming the taxi map)
- Every line, runway and route is cut to the edge of the picture before it goes to the sim. Zoomed in and dragged, the old version handed the sim shapes reaching tens of thousands of pixels past the edge - the likely cause of the crash.
- TAXI: taxiways and the route are plain thin lines, traffic is drawn as arrow heads - the airport picture is about a fifth of its old size.
- Both maps are drawn in layers: the background only when the view changes, per second only your aircraft and traffic that moved (about 1 KB instead of 40 - 130 KB every second).
- PLANE view: the map stays put and jumps on, instead of sliding every second.
- The airport module answers one question at a time instead of sending a whole airport in one burst (messages could pile up while the sim was paused); a failed airport is asked again less and less often.
- While BeyondATC is not running, the tablet looks for it less often (and at once when you open the app).
- The destination airport is loaded only when you are no longer at the departure airport.
- The SimBrief text field gives the keyboard back to the sim also when the tablet is closed while typing.
- TAXI fixes: after leaving the route the new route goes on from the taxiway you are on; the departure's taxi clearance no longer draws a route at the destination; "cross runway" only counts after the current clearance; more clearance wordings are read correctly; the page says so when the end of a clearance is not in the sim scenery; a map drag that ends outside the tablet no longer hangs.
- MAP fixes: routes across 180 degrees longitude and round trips.

**1.2.0** - MAP and TAXI removed for the time being (VR freeze report).

**1.1.0**
- New TAXI page: airport map straight from the sim (also add-on airports) with your taxi route from the BeyondATC clearance.
- The route ends at the named holding point, the hold short line or your stand, as the clearance says.
- Stops at runway crossings until ATC clears you to cross.
- Hold short lines, next turn, distance and time to the hold short line.
- BeyondATC traffic on the ground, parked and taxiing, with callsigns.
- Drag and zoom the map with the mouse.
- New file in the package: `modules/BatcAirport.wasm` (reads the airport layout from the sim).

**1.0.0** - Initial release.

---

## Suggested tags
EFB, ATC, BeyondATC, Tablet, VR, Moving Map, Taxi, SimBrief, Traffic, Frequencies, Companion App, Mobile, Tools, Utilities, MSFS 2024

---

## Screenshots (in this order)
1. `BATCtoEFB-1-atc.png` - ATC page: radios, ATIS, ATC log and actions
2. `BATCtoEFB-2-map.png` - moving map with route, BeyondATC traffic (callsign, level, route), METAR and vertical profile
3. `BATCtoEFB-3-trackup.png` - track up with planned levels and times
4. `BATCtoEFB-4-freq.png` - frequencies of departure and destination
5. `BATCtoEFB-5-setup.png` - options and BeyondATC settings
6. `BATCtoEFB-6-prompt.png` - a question from BeyondATC on the tablet
7. `BATCtoEFB-7-taxi.png` - TAXI page at Tokyo Haneda: line map with the taxi route, a runway crossing and ground traffic

(For 1.4.0, new pictures of the BATCtoEFB Link window, the QR page on the tablet and the app on a phone would show the new part best; images 2, 3 and 7 now show pages of BATCtoEFB Link.)
