BATCtoEFB  -  1.4.0  (Microsoft Flight Simulator 2024)
By kobiwaldi

WHAT IT DOES
------------
BATCtoEFB puts BeyondATC on the EFB tablet in your cockpit. You get
everything the BeyondATC toolbar panel offers - ATC log, actions, radios,
frequencies and settings - as an app on the tablet, so you do not need the
toolbar window on your screen or in VR.
With BATCtoEFB Link (in the same package, optional) the whole app - with a
moving MAP and a TAXI map on top - is also on your phone, tablet or in a
browser, and you can work BeyondATC from there.
BATCtoEFB is a free add-on. It is not made by BeyondATC; you need the
BeyondATC app itself, running on the same PC.

REQUIREMENTS
------------
- Microsoft Flight Simulator 2024, up to date.
- The BeyondATC app on the same PC (made for its toolbar protocol 3.1).
- For BATCtoEFB Link: Windows 10 / 11 (64-bit); a phone, tablet or PC on
  the same Wi-Fi / network as the sim PC.
- For the MAP route: a free SimBrief account (simbrief.com).
- Internet access for SimBrief and METAR (optional).

INSTALL
-------
1. Close the sim (and BATCtoEFB Link if it runs).
2. Unzip. Copy the folder "kobiwaldi-batctoefb" into your Community folder:
   MS Store / Game Pass:
   C:\Users\<you>\AppData\Local\Packages\Microsoft.Limitless_8wekyb3d8bbwe\LocalCache\Packages\Community
   Steam:
   C:\Users\<you>\AppData\Roaming\Microsoft Flight Simulator 2024\Packages\Community
3. Start the sim and the BeyondATC app.
4. Open the EFB tablet in the cockpit. "BATCtoEFB" is in the app list.
5. Optional - BATCtoEFB Link (phone / tablet / browser): see below.
Updating: close the sim and BATCtoEFB Link, delete the old
"kobiwaldi-batctoefb" folder, then copy the new one. If you use the
autostart of BATCtoEFB Link and the Community folder stays the same,
nothing else to do.

THE TABLET APP
--------------
1. Start the BeyondATC app. The tablet connects by itself (green dot at the
   top). If BeyondATC is at its main menu, start an IFR or VFR flight right
   from the tablet.
2. ATC page, from top to bottom:
   - RADIOS in one line: what COM1 and COM2 are tuned to, MUTED / MON /
     MON+TX, and your callsign.
   - ATIS: the D-ATIS text of your departure (until half way) or
     destination, with the ATIS frequency to tune. Tap the other airport to
     switch. The text shows two lines; tap it to read all of it.
   - The boxes below show what BeyondATC wants you to know (squawk,
     clearance, taxi to runway, taxi via ...), up to 6 in one line.
   - Below that, side by side:
     ATC LOG (left): everything said on the frequency, newest on top and
     framed with a NEW mark. Each message shows the date and, below it,
     the time it came in (your PC's clock).
     ATC calls to you stand out in bold light blue.
     It has its own scroll bar (arrows, drag the bar, or the mouse wheel
     over the log), so the page around it stays where it is.
     ACTIONS (right): tap a request to say it. While BeyondATC talks or
     waits for a reply, the actions are hidden and the status is shown
     instead. A long list scrolls by itself.
3. FREQ page: the stations of your departure and destination, one line per
   type (Clearance, Ground, Tower ...). Tap the blue frequency to tune COM1,
   or COM2 next to it. The station name, CPDLC logon and runways are right
   under the frequency.
4. SETUP page:
   - OPTIONS: Auto Respond, Auto Tune Radio, show or hide traffic and CPDLC
     messages in the log.
   - BeyondATC settings (taxi arrows, volume, voices, AI traffic) and the
     text size of the tablet app.
5. MAP / TAXI page: appears while BATCtoEFB Link runs on the PC. It shows
   the QR code to scan with your phone or tablet, the address, how many
   devices are connected, and DISCONNECT ALL.
6. QUIT FLIGHT (top right) ends the flight and returns BeyondATC to its main
   menu - you are asked first.
7. Hold the mouse over a button or switch for a moment to see what it does
   (on a phone or tablet with BATCtoEFB Link: press and hold it).

BATCTOEFB LINK - THE APP ON YOUR PHONE, TABLET OR BROWSER (OPTIONAL)
-------------------------------------------------------------------
BATCtoEFB Link is a small Windows program in the package folder:
kobiwaldi-batctoefb\Link\BATCtoEFB-Link.exe. It is not needed for the
tablet app. While it runs, the whole app - ATC, FREQ, MAP, TAXI, SETUP - is
on up to 3 devices on your home network, and you can work BeyondATC from
there (actions, frequencies, settings), together with the tablet in the sim.
The maps are drawn on the device, not in the sim.

Start it:
- By hand: double-click BATCtoEFB-Link.exe. A window shows a QR code.
- With the sim: double-click Install-Autostart.cmd (same folder) once.
  From the next sim start the sim starts BATCtoEFB Link in the notification
  area (next to the clock), and it closes with the sim. Remove-Autostart.cmd
  takes that out again. Run Install-Autostart.cmd again if you move the
  package to another Community folder. (It adds one entry to the sim's
  exe.xml; a backup of exe.xml is made first.)

Connect a device:
1. The first time, click "Allow devices" in the BATCtoEFB Link window
   (Windows asks for permission: a firewall rule for this program, home
   network only). Your Wi-Fi must be a "Private" network in Windows.
2. Scan the QR code - in the window, or on the MAP / TAXI page of the
   tablet app - with the phone or tablet. Or type the address into a
   browser. The device must be on the same Wi-Fi / network as the sim PC.
3. The first time the browser warns about the certificate: Advanced -
   Proceed. That is expected (your own PC, nothing leaves the home
   network). https lets the device keep its screen on (SCREEN ON, bottom
   right); the plain http address works as well.
4. Tip: "Add to home screen" in the browser gives you an app icon.

On the device:
- The same pages as the tablet app. On a phone the radios are one under the
  other and the actions above the log; swipe the log with one finger.
- On the ground the device switches to TAXI, in the air to MAP (unless you
  picked a page yourself in the last two minutes).
- At most 3 devices at a time. A fourth one sends the one connected longest
  off; that one shows RECONNECT. DISCONNECT ALL (window or tablet app)
  disconnects all of them.
- "Devices may control BeyondATC" in the Settings of the window: switch it
  off and the devices only show (view only).
- The SimBrief Pilot ID for the MAP route is set in the Settings of the
  window (the same ID as in BeyondATC: SimBrief > Account > Pilot ID).

MAP page: a simple map with your aircraft and the route of your SimBrief
   flight plan (flown part grey, active leg magenta). PLANE follows the
   aircraft (zoom with - and +, the mouse wheel or two fingers), ROUTE
   shows the whole route. Country names appear as you zoom in. Above the
   map: ground speed, altitude and vertical speed, heading and track, wind
   with head/tail and crosswind part, UTC, next waypoint, distance to go,
   ETE/ETA and fuel now and estimated at the destination.
   TRAFFIC shows the traffic of BeyondATC - the same as its Traffic Map:
   pink aircraft are in the sim, purple ones BeyondATC flies on the radio
   only. Each one shows its callsign, flight level (FL068 = 6,800 ft) and
   route (EDDF-LOWW). Within 1000 ft of you the label is bold. Parked
   aircraft are left out.
   N UP / TRK UP: north up, or the map turns with your track.
   SHOW switches each layer on or off (on the device: the FILTER column left
   of the map, see below):
     TRAFFIC  the AI traffic (see above)
     TRAIL    your flown track
     TOD      distance and time to the top of descent (info bar)
     ATC      the station on COM1 / COM2 (top right of the map)
     PLAN     planned level and time at the waypoints ahead, and at the
              next waypoint whether you are early or late
     PLACES   cities and big airports
     METAR    real-world METAR of departure, destination and alternate
     PROFILE  vertical profile of the route under the map
     VFR      a VFR chart: the open flightmaps overlay (airspaces with
              their limits, airfields, frequencies, reporting points -
              Europe, where open flightmaps has data) on a light map with
              the terrain tinted by height. In the detail you choose up to
              150 NM range, above an overview (open flightmaps' coarsest
              level), up to 300 NM.
     TERRAIN  the terrain coloured against your altitude, so you see at a
              glance whether you can fly along: grey - more than 1000 ft
              below you, fine; yellow - within 1000 ft below you, warning;
              red - within 100 ft below you or higher, collision danger;
              green - you are on the ground. The info bar shows TERRAIN
              10 NM (the highest ground in the next 10 NM along your track
              and how far below you it is), the profile shows the ground
              under the route in the same colours against the planned
              altitude - or, without a SimBrief plan, the ground straight
              ahead (20 NM) against your altitude.
     IFR HI   IFR high chart from the sim's own navigation data (what the
              FMS uses): airways for high levels (jet and both) with name
              and minimum altitude as FL, high altitude VORs with
              frequency, fixes. 160 NM range or less.
     IFR LO   IFR low chart: airways for low levels (victor and both) with
              minimum altitude in ft, all VORs and NDBs with frequency,
              fix names when zoomed in. 80 NM range or less.
              In the sim's data most airways in Europe are for both
              levels, so both charts show many of the same airways.
     Only one of VFR, TERRAIN, IFR HI and IFR LO is on at a time: switching
     one on switches the other three off.
   Your SimBrief route is magenta in every mode, on a dark rim (white on the
   VFR chart) so it stands out from charts and airspaces; the active leg is
   wider, the part already flown darker and thinner.
   FILTER (device page): a column left of the map with what the map shows -
     CHART    VFR, TERRAIN, IFR HI, IFR LO (one at a time)
     VFR      chart overlay (off: the terrain map only), height colours,
              relief, and the DETAIL of the VFR chart: LOW (less, bigger
              text), NORM, HIGH (more, smaller text)
     IFR      airways, airway names, VOR, NDB, fixes, fix names
     OBSTACLES wind turbines, power lines, cable cars, masts / towers -
              coloured against your altitude like TERRAIN (grey, yellow
              within 1000 ft, red within 100 ft or higher), 40 NM range or
              less (lines 25 NM); the top in ft when close. From
              OpenStreetMap (all of Europe; a wind turbine without a height
              counts as 150 m, a power line by its voltage) and, for
              Switzerland and Liechtenstein, the official BAZL data. The
              highest obstacle near your track counts in TERRAIN 10 NM.
     AIRPORTS airports of the sim (filled ring: hard runway, the line: the
              longest runway; runways to scale when close), heliports (H in
              a ring) and helipads
     WEATHER  METAR dots (real-world METAR at the airports: green VFR, blue
              MVFR, red IFR, magenta LIFR), rain radar (RainViewer, the
              newest picture), the wind of the sim as an arrow
     TOOLS    tap info / measure: tap the map for the airport there
              (runways, frequencies to tune COM1, METAR), a heliport, an
              obstacle, or a place - with a line, bearing, distance and time
              from you; NEAREST: the nearest airports (with heliports, a
              minimum runway) - a tick: within your glide range; GLIDE
              RANGE: how far you glide at the glide ratio (- / +), with the
              wind, 500 ft above the terrain; TRAFFIC ALERT: an aircraft in
              the sim within 3 NM and 1000 ft (red within 1.5 NM and
              600 ft); TRAFFIC LIST: the traffic around you, nearest first
     MAP      route, waypoint names, traffic, trail, TOD, ATC, plan,
              places, METAR, profile
   The FILTER button hides or shows the column (on a phone it lies over the
   map). The VFR chart is a picture from open flightmaps: its airspaces,
   airfields and frequencies come as one layer, so DETAIL sets how much of
   it shows, not each kind on its own.
   VFR, TERRAIN, OBSTACLES and WEATHER need internet on the sim PC:
   BATCtoEFB Link fetches the chart and height tiles once and keeps them
   (%LOCALAPPDATA%\BATCtoEFB-Link\tiles, at most about 800 MB), the
   obstacles of an area of 1 x 1 degree once for 90 days (...\obst; the
   first time OpenStreetMap can take a minute). The airports come from the
   sim (...\nav, 30 days). IFR reads the sim (no
   internet), an area of 1 x 1 degree takes about a second the first time
   and is kept for 30 days (%LOCALAPPDATA%\BATCtoEFB-Link\nav). The heights
   are real-world data; the sim's terrain can differ a little. Not for real
   navigation.
BRIEF page (device page): the cards FLIGHT (the SimBrief plan: route,
   levels, planned times, fuel, weights, weather), TIMES (block off,
   take-off, landing, block on seen in the sim; block and air time),
   STOPWATCH (with laps, and a countdown of 1 - 10 minutes), NOTES (a
   notepad, kept on the device) and LOG: every flight BATCtoEFB Link
   recorded by itself (%LOCALAPPDATA%\BATCtoEFB-Link\flights, the last 50)
   - GPX and KML to download (LittleNavMap, Google Earth ...) and REPLAY on
   the map (play / pause, x1 / x10 / x60, jump). The buttons at the top
   switch each card on or off.
LANGUAGE: SETUP > Language - English or Deutsch (this app; what BeyondATC
   sends stays as it is).
TAXI page: a simple line map of the airport you are at (departure or
   destination of the flight): runways as bars, taxiways as thin lines with
   their names, hold short lines in yellow, and the aircraft of BeyondATC on
   the ground as arrow heads (blue: taxiing, darker blue: parked). Parking
   spots and their lanes appear when you zoom in. Your aircraft is orange.
   When BeyondATC gives you a taxi clearance, the app draws your route as a
   blue line up to the hold short line (yellow ring) and shows above the map:
   the clearance, TAXI TO (holding point and runway, or the stand; HOLD
   SHORT when ATC told you to hold short of a runway), VIA (taxiways, the
   one you are on in bright blue, the next one lighter), NEXT (the next
   turn and how far) and TO HOLD (distance and time left).
   If the route crosses a runway, it stops at the hold short line in front
   of it (HOLD SHORT 16R/34L) until ATC clears you to cross; the rest of the
   route is shown dim.
   ROUTE shows the whole route, PLANE follows your aircraft, ALL the whole
   airport. Drag the map with the mouse or one finger, zoom with - and +,
   the wheel or two fingers; ROUTE, PLANE or ALL bring it back. N UP /
   TRK UP like on MAP. SHOW switches the route, the taxiway names, hold
   short lines, traffic and the parking spots on or off. RELOAD loads the
   airport again.

GOOD TO KNOW
------------
- The tablet stays connected in the background. The ATC log and questions
  from BeyondATC (yes / no) are waiting when you open the app.
- You can use the toolbar panel, the tablet and the devices at the same
  time.
- Show Taxi Arrows is OFF at the start of every flight. Switch it on
  yourself; BeyondATC accepts it only after you got a taxi clearance and
  turns it back off after a moment before that. A device joining later
  leaves it as it is.
- Some settings are only in the BeyondATC app itself (account,
  hotkeys).
- Add-on aircraft with their own tablet (PMDG, Fenix ...) still have the
  default EFB of the sim; BATCtoEFB is in that one.
- BeyondATC has to run on the same PC as the sim (port 41716). While it is
  not running the tablet looks for it less and less often (up to every
  30 seconds); opening the app on the tablet makes it look at once.
- VR: the tablet app has no maps any more - nothing is drawn in the sim
  but the text pages. MAP and TAXI are drawn on your device.
- BATCtoEFB Link uses the ports 41720 (http) and 41721 (https); change them
  in its Settings if another program uses them. Settings and the log file:
  %APPDATA%\BATCtoEFB-Link.
- The MAP route comes from SimBrief (simbrief.com, your latest plan). The
  map shows land, lakes, country borders and names, cities and big
  airports (no terrain). ETE, ETA and fuel at the destination are
  estimates from your ground speed and fuel flow. If you filed a new plan,
  press RELOAD on the MAP page.
- Traffic comes from BeyondATC (local port 41717).
- METAR comes from VATSIM (metar.vatsim.net, real-world reports). With the
  sim's live weather they match roughly; with other weather they do not.
- TAXI: the airport layout comes from the sim itself (the same data
  BeyondATC uses), read by BATCtoEFB Link over SimConnect. So it matches
  your scenery, also add-on airports. The route is worked out by the app
  from BeyondATC's taxi clearance - BeyondATC's own route cannot be read.
  It follows the taxiways of the clearance in order and ends where the
  clearance says: at the named holding point ("holding point D1, runway
  05"), at the hold short line ("hold short of runway 34L"), or at the
  stand of an arrival ("taxi to stand B2"). If a taxiway of the clearance
  is not in your scenery, the app says so and takes the nearest way.

CHANGELOG
---------
1.4.0 (2026-12-03)
- New: BATCtoEFB Link (optional, in the package folder "Link"). A small
  Windows program that puts the whole app on your phone, tablet or a
  browser on your home network - ATC log, actions, FREQ, SETUP, and the
  MAP and TAXI pages:
  - Connect with the QR code (in its window, or on the new MAP / TAXI page
    of the tablet app, which appears while BATCtoEFB Link runs).
  - Work BeyondATC from the device: actions, frequencies, settings, flight
    start and quit. Can be set to view only.
  - Made for phones too: touch (swipe the log, drag and pinch the maps),
    full screen, keep the screen on, home screen icon. TAXI on the ground,
    MAP in the air by itself.
  - At most 3 devices at a time; a fourth one sends the oldest off.
    DISCONNECT ALL in the window and on the tablet.
  - Starts with the sim if you want: Install-Autostart.cmd (adds it to the
    sim's exe.xml, in the notification area, closes with the sim).
    Remove-Autostart.cmd takes it out again.
  - Reads the airport layout for TAXI from the sim over SimConnect, with
    a firewall check, network check and its own certificate for https.
  - MAP on the device: new VFR chart (open flightmaps, Europe) on a terrain
    map tinted by height; TERRAIN coloured against your altitude (grey
    fine, yellow warning, red collision danger, green on the ground),
    TERRAIN 10 NM in the info bar, terrain in the profile (or the ground
    straight ahead without a plan); IFR HI and IFR LO charts from the sim's
    navigation data (airways with minimum altitudes, VORs, NDBs, fixes).
    Chart and height tiles are fetched once by the Link and kept on the
    sim PC.
  - Every button has a tooltip; on a touch screen press and hold it.
  - Finds BeyondATC within 2 seconds of its start (it waited up to 30 s);
    the page finds the Link again within 3 s, at once when it is shown.
  - Only one chart at a time (VFR, TERRAIN, IFR HI, IFR LO); your route in
    magenta in every mode, with a rim so it stands out.
  - FILTER column left of the map: chart, VFR overlay / height colours /
    relief / detail (LOW, NORM, HIGH), IFR airways, names, VOR, NDB,
    fixes, and the map layers. VFR chart in full detail up to 150 NM,
    above an overview.
  - OBSTACLES (OpenStreetMap, BAZL): wind turbines, power lines, cable
    cars, masts - coloured against your altitude, also in TERRAIN 10 NM.
  - Airports, heliports and helipads of the sim; METAR dots, rain radar,
    wind arrow.
  - Tap the map: airport info (runways, frequencies to tune, METAR),
    obstacles, a line with bearing, distance and time. NEAREST airports,
    GLIDE RANGE, TRAFFIC alert and list.
  - BRIEF page: SimBrief briefing, flight times, stopwatch / countdown,
    notes, and the flight log - every flight recorded by the Link, GPX /
    KML download and replay on the map.
  - German user interface (SETUP > Language).
  - Tells you when phones and tablets are blocked (Windows firewall rule
    missing, e.g. after moving the package, or the network set to Public):
    on the MAP / TAXI page of the tablet app and as a notification of the
    Link in the notification area.
  - A page left open on a device loads itself again after BATCtoEFB Link
    was updated, so it never runs an old version.
- The tablet app has no MAP and TAXI pages any more: they moved to
  BATCtoEFB Link, so nothing heavy is drawn in the sim (VR). The airport
  module (modules/BatcAirport.wasm) is gone from the package.
- SETUP of the tablet app says where MAP and TAXI are while BATCtoEFB Link
  is not running.

1.3.0 (2026-12-03)
- MAP and TAXI are back, rebuilt to be light on the sim (a user reported a
  freeze of the sim in VR, another one a crash to desktop while moving and
  zooming the taxi map):
  - Every line, runway and route is cut to the edge of the picture before
    it goes to the sim. Zoomed in and dragged, the old version handed the
    sim shapes reaching tens of thousands of pixels past the edge - the
    likely cause of the crash.
  - TAXI: taxiways and the route are plain thin lines, traffic is drawn as
    arrow heads. The airport picture is about a fifth of its old size.
  - Both maps are drawn in layers. The background is drawn again only when
    the view changes; per second only your aircraft and traffic that moved
    (about 1 KB instead of 40 - 130 KB every second).
  - PLANE view: the map stays put and jumps on, instead of sliding every
    second.
  - The airport module answers one question at a time instead of sending
    the whole airport at once (messages could pile up while the sim was
    paused), and a failed airport is asked again less and less often.
  - While BeyondATC is not running, the tablet looks for it less often.
  - The text field (SimBrief ID) gives the keyboard back to the sim also
    when the tablet is closed while typing.
- TAXI: the destination airport is loaded only when you are not at the
  departure airport any more.
- TAXI fixes:
  - After you left the route, the new route goes on from the taxiway you
    are on (it could lead back to the first taxiway of the clearance).
  - The taxi clearance of the departure no longer draws a route at the
    destination: a take-off or landing clearance ends it.
  - "Cross runway ..." only counts when it was said after the current
    clearance; "cross runway 04, continue taxi" is no longer taken for
    a new clearance.
  - More clearance wordings are read correctly (a runway you vacate is no
    target, "... to stand 12" is not part of the taxiway list).
  - The page says so when the end of the clearance (runway or stand) is
    not in the sim scenery.
  - A map drag that ends outside the tablet no longer leaves the map
    hanging on the pointer.
- MAP fixes: routes across 180 degrees longitude, round trips (same
  departure and destination).

1.2.0 (2026-12-03)
- MAP and TAXI removed for the time being (VR freeze report).

1.1.0 (2026-12-02)
- New TAXI page: airport map from the sim with your taxi route from the
  BeyondATC clearance, hold short lines, next turn, distance to the hold
  short line, and BeyondATC traffic on the ground (parked and taxiing).
  The route ends at the holding point, hold short line or stand of the
  clearance and stops at runway crossings until ATC clears them. The map
  can be dragged with the mouse.

1.0.0 (2026-12-01)
- Initial release.

LICENCE
-------
Freeware - No Redistribution. Free to use; please do not re-upload it
anywhere. Share the original link instead.
BeyondATC is a product of its own developers; BATCtoEFB is not affiliated
with them.
BATCtoEFB Link contains SimConnect.dll from the Microsoft Flight Simulator
2024 SDK (Microsoft).
Map data: Natural Earth (naturalearthdata.com), public domain.
VFR chart: open flightmaps (openflightmaps.org), under the OFMA General
Users' License.
Terrain: Terrain Tiles on AWS by Mapzen (data: USGS and others, see
github.com/tilezen/joerd/blob/master/docs/attribution.md).
Weather: METAR via VATSIM (metar.vatsim.net); METAR dots: Aviation Weather
Center (aviationweather.gov); rain radar: RainViewer (rainviewer.com).
Obstacles: OpenStreetMap contributors (openstreetmap.org/copyright, ODbL),
fetched with the Overpass API; Switzerland and Liechtenstein: air
navigation obstacle data of the Federal Office of Civil Aviation FOCA /
BAZL (opendata.swiss).
