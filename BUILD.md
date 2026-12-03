# BATCtoEFB – Quellcode & Build

EFB-Tablet-App für MSFS 2024 mit allen Funktionen des BeyondATC Toolbars 3.1.
Neu aufgebaut nach `EFB-APP-VORLAGE.md`. Wie der Toolbar ist sie ein Client
der BeyondATC-App: WebSocket auf `ws://127.0.0.1:41716` mit Textzeilen.
Für die TAXI-Seite liegt ein kleines Standalone-WASM-Modul im Paket
(`modules\BatcAirport.wasm`), das den Flughafen aus der Sim liest.

| | |
|---|---|
| App-Klasse / Anzeigename | `BATCtoEFB` |
| Paket | `kobiwaldi-batctoefb` |
| CSS-Präfix | `bx` |
| Vorschau | Port 8768, Fake-BeyondATC auf 41718 |

```
build.ps1                  baut alles, füllt build\ (Release)
src/efb/BatcToEfb.js       EFB-Hülle (App + AppView), BootMode HOT
src/efb/efb.css            Rahmen im Tablet (64 px oben, volle Breite)
src/ui/Batc.js             das Fenster (Seiten, Regionen, Overlays)
src/ui/Batc.css            Style TechLog-Dark
src/ui/proto.js            Protokoll: reine Parser, ASCII-Umwandlung
src/ui/link.js             WebSocket: Neuverbinden, Keep-alive, Watchdog
src/ui/geo.js              MAP: Entfernung, Kurs, Wind, Routenfortschritt, SimBrief-OFP
src/ui/map.js              MAP: SimVars lesen, Vektorkarte in Ebenen (bg/tr/tf/fg)
src/ui/basemap.js          MAP: Hintergrund Land/Seen/Grenzen (Natural Earth)
src/ui/taxi.js             TAXI: Modul-Link (CommBus), Flughafen, Freigabe, Route, Karte in Ebenen
src/ui/draw.js             Zeichen-Helfer für MAP und TAXI (Linie = EIN Polygon, ganze Pixel)
src/wasm/BatcAirport.cpp   Flughafen-Modul (SimConnect Facility-Daten -> CommBus)
src/data/basemap.json      Natural Earth 1:50m vereinfacht (von make-basemap.js)
src/data/places.json       Städte (1:50m) und große Flughäfen (1:10m), von make-basemap.js
src/icons/                 App-Icon (Tower) und Thumbnail-SVG
tools/build-efb.js         esbuild-Bundle ins Paket
tools/make-layout.ps1      layout.json + total_package_size + Version
tools/make-thumbnail.ps1   SVG -> Thumbnail.jpg per Edge headless
tools/make-basemap.js      Natural-Earth-GeoJSON -> src/data/basemap.json (von Hand)
tools/naturalearth/        Natural-Earth-Rohdaten (nur für make-basemap.js)
tools/build-wasm.ps1       baut das Modul mit clang/wasm-ld des SDK
tools/make-batc-airport.js BeyondATCs Flughafen-Cache -> Testdaten im Modul-Format
tools/test-data/           Flughäfen für den Selbsttest (RJTT echt aus der Sim)
tools/test-core.js         Selbsttest (ASCII, Parser, alle Seiten, Zeichenlast)
tools/make-shots.ps1       7 Store-Bilder 1920x1080 -> shots\ (Edge headless)
tools/preview/             Browser-Vorschau + Fake-BeyondATC, shot.html für die Bilder
kobiwaldi-batctoefb/       Paket-Ordner (manifest.json von Hand)
build/                     Paket + README (Kopie für den Community-Ordner)
release/BATCtoEFB-<ver>/   dasselbe für den Upload - diesen Ordner zippen
shots/                     Store-Bilder für flightsim.to
flightsim-to-description.md  Beschreibung für flightsim.to (englisch)
archive/1.1.0-with-map-taxi/  Stand 1.1.0 (MAP/TAXI mit breiten Bändern, alte Zeichnung)
archive/1.2.0-no-map-taxi/    Stand 1.2.0 (nur ATC, FREQ, SETUP)
```

## Bauen

```powershell
.\build.ps1 -Version 1.3.0
```

Braucht das MSFS 2024 SDK mit Samples (`C:\MSFS 2024 SDK` oder
`$env:MSFS2024_SDK`), Node.js und Edge. `build\kobiwaldi-batctoefb` kommt 1:1
in den Community-Ordner (`D:\MS_Community\Community`), danach die Sim neu
starten.

## Veröffentlichen (flightsim.to)

1. `.\build.ps1 -Version x.y.z` (vorher Changelog in der README ergänzen).
2. Den Ordner `release\BATCtoEFB-x.y.z` zippen (Paket `kobiwaldi-batctoefb` +
   README) und hochladen.
3. Bilder: `node tools\preview\serve.js` starten, dann `.\tools\make-shots.ps1`
   → `shots\BATCtoEFB-1-atc.png` … `-7-taxi.png` (1920×1080). Die Szenen
   stehen in `tools\preview\shot-entry.js`. Dort werden die BeyondATC-Nachrichten
   direkt eingespeist, ohne Verbindung. Das Flugzeug steht fest
   (`window.FAKE_FLOWN_NM`), damit die Bilder immer gleich aussehen. Die
   TAXI-Szene lädt die echten RJTT-Daten aus `tools\test-data\airport-rjtt-sim.json`
   und legt die Ansicht von Hand fest (Modus "free").
4. Text: `flightsim-to-description.md` (Kurzbeschreibung, Beschreibung,
   Changelog, Tags, Reihenfolge der Bilder).

## Testen ohne Sim

```powershell
node tools\preview\fake-batc.js
node tools\preview\serve.js
```

- http://127.0.0.1:8768/ – Fake-BeyondATC (Flug LOWW–EDDM). Unter dem Tablet
  gibt es Knöpfe für Hauptmenü, Laden, Turnaround, Rückfrage, Warnung,
  Fehler, Traffic, CPDLC, Queued, Mute und Verbindungsabbruch.
- http://127.0.0.1:8768/?port=41716 – echte BeyondATC-App. **Achtung:** Klicks
  wirken im laufenden Flug.
- `node tools\test-core.js` – Selbsttest. Er läuft auch bei jedem Build.

## Aufbau des Fensters

- **Seiten ATC | FREQ | MAP | SETUP** im Kopf, rechts davon QUIT FLIGHT (mit
  Rückfrage).
  - **Alle Seiten sind einspaltig** (seit 0.2.0, Wunsch des Nutzers).
  - **ATC** von oben nach unten:
    1. Radios in einer Zeile: COM1 | COM2 | CALL (seit 1.0.0, Wunsch des Nutzers)
    2. ATIS in einer Zeile: Platz-Umschalter, Frequenz (COM1/COM2), Station,
       INFO-Buchstabe. Darunter der D-ATIS-Text, auf 2 Zeilen begrenzt
       (`max-height`, Coherent kennt kein line-clamp); Tippen klappt ihn auf (`atis-more`). Bis zur Hälfte der Strecke
       vom Abflugplatz, danach vom Zielplatz.
    3. Info-Boxen (Taxi to runway, via …) einzeilig: kurzer Titel (`BOX_SHORT`,
       z. B. SQWK, ALT, GND) und Wert nebeneinander, bis 6 pro Zeile, voller
       Titel als Hover-Tipp. Eigene Klassen `bx-ib*`, weil `bx-chip*` die
       Infoleiste der MAP-Seite ist. Mehrzeilige Werte mit „ - “ in einer Zeile.
    4. Zwei Spalten (seit 0.3.3, Wunsch des Nutzers): links der ATC-Log (58 %),
       rechts die Actions (42 %). Beide reichen bis zum unteren Rand (mindestens
       10 Zeilen), die Actions-Karte bekommt per Skript die Höhe der Log-Karte.
       Bei vielen Actions scrollt nur die Liste. So sind die Actions immer
       ohne Scrollen sichtbar.
  - **ATC-Log-Scrollleiste** (seit 0.2.1): Die Log-Box hat `overflow:
    hidden` und daneben eine eigene Leiste mit Pfeilen, Griff und Klick in die
    Leiste. Das Mausrad (`wheel` bzw. `mousewheel` in Coherent) scrollt über
    dem Log nur den Log, die Seite nicht.
  - **ATC-Log, neueste oben** (1.0.0, Wunsch des Nutzers): umgekehrte
    Reihenfolge, die neueste Nachricht hat einen hellen Rahmen und „NEW“
    (`.latest`, `.bx-mnew`). Links Datum, darunter Uhrzeit (PC-Ortszeit beim
    Eingang, `entry.at` in `addLog`). Nach einem Neuverbinden schickt BeyondATC
    den Log neu, die Einträge bekommen dann diese Zeit. Kein automatisches
    Scrollen mehr (Nutzerwunsch): Steht der Log oben, bleibt er oben, sonst
    bleibt die Position. Die früheren 5-s-Rücksprünge (0.3.4 Log, 1.0.0 Seite)
    sind entfernt.
  - **FREQ**: pro Typ eine Zeile mit Bezeichnung und Stationen nebeneinander,
    spaltenweise ausgerichtet. 1 bis 4 pro Zeile, je nach Breite (etwa 15 em
    pro Station). Unter jeder Frequenz steht der Name, darunter CPDLC bzw. „RWY 11/29“ (seit 0.2.2 untereinander).
    Der D-ATIS-Text steht auf ATC, deshalb werden `datis` und `frequencies`
    auch auf der ATC-Seite angefordert.
  - **SETUP**: oben die Options (Auto Respond, Auto Tune, Log-Filter), seit
    0.2.1 nicht mehr auf ATC. Darunter das SimBrief-Feld (seit 0.3.0).
  - **MAP** (seit 0.3.0):
    - Oben die Infoleiste: GS, ALT/VS, HDG/TRK, Wind mit Gegen- und
      Seitenwindanteil, UTC, nächster Wegpunkt, Restdistanz, ETE/ETA,
      Treibstoff jetzt und geschätzt am Ziel.
    - Darunter die Steuerung (PLANE/ROUTE, Zoom 5–640 NM, RELOAD) und die
      Karte bis zum unteren Rand. Norden oben. Seit 0.4.1 zoomt auch das
      Mausrad über der Karte (eine Stufe pro Raste, höchstens alle 180 ms;
      die Seite scrollt dabei nicht).
    - **Ländernamen** (seit 0.4.1) aus `ne_50m_admin_0_countries`: Name
      (ASCII), Beschriftungspunkt `LABEL_X/Y`, `MIN_LABEL`, `LABELRANK` und
      die Ausdehnung des Landesteils mit dem Beschriftungspunkt (in
      `basemap.json` unter `labels`). Ein Name erscheint ab seiner
      `MIN_LABEL`-Zoomstufe (Webkarten-Zoom aus dem Maßstab, +0,7) und nur,
      wenn das Land auf dem Bildschirm mindestens 60 % so groß ist wie der
      Name. So stehen bei 640 NM keine Zwergstaaten (Natural Earth gibt Monaco
      dieselbe Stufe wie Slowenien). Wichtigere Länder zuerst, überlappende
      Namen fallen weg, höchstens 40.
    - **Verkehr** (seit 0.5.0, Schalter TRAFFIC, Standard an): BeyondATC
      liefert keine Positionen, setzt seinen KI-Verkehr aber in die Sim. Die
      App fragt einmal pro Sekunde (nur bei offener MAP-Seite)
      `Coherent.call("GET_AIR_TRAFFIC")` ab →
      `[{uId, lat, lon, alt (Meter), heading}]`. Vorher wird wie im Headwind
      A330 die Verkehrsanzeige gebunden: `RegisterViewListener("JS_LISTENER_MAPS")`
      → `trigger("JS_BIND_BINGMAP", "traffic", 0)`. Antwortet die Sim nicht
      innerhalb von 1,5 s, steht „No traffic data from the sim“ auf der Karte.
    - Darstellung: kleine pinke Flugzeuge (#ff6ec7) nach Kurs gedreht. Daneben
      Rufzeichen, falls die Sim eins mitschickt (`callsign`, `atcId`, `name`;
      bekannt sind nur uId/lat/lon/alt/heading) und Höhe (FL ab 18.000 ft).
      Mehr will der Nutzer nicht (0.5.1; Höhendifferenz, Trend und GS aus
      0.5.0 wieder entfernt). Innerhalb 1.000 ft steht die Beschriftung fett. Das eigene Flugzeug (gleiche
      Position, < 300 ft) wird ausgelassen. Höchstens 120 Symbole und
      40 Beschriftungen.
    - Vorschau: `tools/preview/fake-sim.js` stellt `Coherent.call` und
      `RegisterViewListener` nach (9 Flugzeuge entlang der Route, zwei mit
      Rufzeichen, plus das eigene).
    - **Ebenen-Schalter** (seit 0.6.0, Zeile SHOW unter der Steuerung, alle
      gespeichert): TRAFFIC, TRAIL, TOD, ATC, PLAN, PLACES, METAR, PROFILE.
      Dazu N UP / TRK UP in der ersten Zeile.
    - **TRAIL**: Position, wenn mehr als 0,25 NM seit dem letzten Punkt, nur in
      der Luft, höchstens 3.000 Punkte (sonst jeder zweite). Wird jede Sekunde
      gelesen, solange die App sichtbar ist (jede Seite, `sampleFlight`), nicht
      bei geschlossenem Tablet (Vorlage: Abfragen nur bei offener App). Neu
      bei `Wipe:`.
    - **TOD**: Kasten in der Infoleiste. Entfernung entlang der Route bis zum
      Navlog-Punkt `TOD`, Zeit über die GS. Danach „passed“, ohne TOD im Plan
      „not in plan“.
    - **ATC**: oben rechts COM1/COM2 aus `Facility`/`Com2` von BeyondATC.
    - **PLAN**: `parseOfp` liest je Fix `altitude_feet` und `time_total`, dazu
      `times.sched_off` und den Ausweichplatz. Basis ist der von der App
      erkannte Start (am Boden → in der Luft), sonst `sched_off`. An den Fixes
      vor uns stehen Planhöhe und Planzeit (UTC). Im Kasten NEXT WPT steht
      früher/später als geplant („+3 min“ orange, „-2 min“/„on time“ grün).
    - **TRK UP**: Drehung um den Kurs in der Projektion (keine SVG-Transforms).
      Das Flugzeug sitzt bei 62 % der Höhe. Oben links zeigt ein Pfeil nach
      Norden. Nur im Modus PLANE.
    - **PLACES**: `places.json` aus `ne_50m_populated_places_simple` (1.251
      Städte, `min_zoom`) und `ne_10m_airports` (884 mit ICAO, Zoom =
      scalerank + 2,5). Je höchstens 30, nicht über anderen Namen, keine
      Flughäfen der Route.
    - **METAR**: `https://metar.vatsim.net/<ICAO>` (Text, schickt
      `Access-Control-Allow-Origin: *`) für Abflug, Ziel, Ausweichplatz aus dem
      OFP, sonst `Progress` von BeyondATC. Beim Öffnen von MAP und alle 10 min.
      Unten links auf der Karte. SIGMETs gibt es nur beim NOAA ohne diesen
      Header, deshalb auf Wunsch des Nutzers weggelassen.
    - **PROFILE**: Streifen unter der Karte (6,5 Zeilen hoch): Planhöhen über
      der Distanz (Fläche plus Linie), TOC/TOD/Plätze beschriftet, das
      Flugzeug als Dreieck bei (Gesamtstrecke - DTG, aktuelle Höhe).
    - Vorschau: `serve.js` liefert `/fake-metar/<ICAO>`, der Fake-OFP hat Zeiten,
      Höhen, Startzeit und Ausweichplatz.
    - **Hintergrund** (seit 0.4.0): Land, Seen und Ländergrenzen aus Natural
      Earth 1:50m (Public Domain). Idee aus dem UTL Ride Advisor: Dort malt die
      UTL-Desktop-App das Kartenbild aus Natural Earth und liefert es über
      127.0.0.1:47645 als Bild. Wir haben keinen solchen Dienst und zeichnen
      selbst. `tools/make-basemap.js` vereinfacht die GeoJSON-Dateien aus
      `tools/naturalearth/` (Douglas-Peucker 0,015°, etwa 0,9 NM) und schreibt
      sie in 1/100° delta-kodiert nach `src/data/basemap.json` (415 KB, rund
      61.000 Punkte). Gezeichnet wird nur, was im Ausschnitt liegt. Punkte
      näher als 1,5 px fallen weg. Land und Seen sind evenodd-Pfade, Grenzen
      schmale Vierecke in einem Pfad. Bei 640 NM ist das Kartenbild etwa
      150 KB groß. Rohdaten von github.com/nvkelso/natural-earth-vector
      (`geojson/ne_50m_land`, `ne_50m_lakes`,
      `ne_50m_admin_0_boundary_lines_land`).
    - Die Karte ist ein SVG nur aus gefüllten Flächen: Linien als schmale
      Polygone, Ringe als evenodd-Pfade, keine Strokes, keine SVG-Transforms.
      Beschriftungen sind HTML darüber. Die Größe steht inline, weil die
      Icon-Regel `.bx-main svg` sonst 1 em erzwingt.
    - Die Route kommt von SimBrief (`xml.fetcher.php?userid|username=…&json=1`):
      Abflug, `navlog.fix` ohne `apt`, Ziel. Geladen wird beim Start und
      beim Öffnen von MAP (falls noch keiner da ist) sowie mit RELOAD.
    - Passt der OFP nicht zu `Progress` von BeyondATC, warnt die Seite.
    - SimVars werden einmal pro Sekunde gelesen, nur solange MAP offen ist:
      `PLANE LATITUDE/LONGITUDE`, `GROUND VELOCITY`, `INDICATED ALTITUDE`,
      `VERTICAL SPEED`, `PLANE HEADING DEGREES TRUE`, `GPS GROUND TRUE TRACK`,
      `AMBIENT WIND DIRECTION/VELOCITY`, `FUEL TOTAL QUANTITY WEIGHT`,
      `ENG FUEL FLOW PPH:n`, `E:ZULU TIME`, `SIM ON GROUND`.
    - Navigraph geht nicht: Die Verbindung gehört der BeyondATC-App, und das
      Tablet hat keinen Zugang dazu.
  - **Textfeld** (SimBrief-ID) mit Fokus-Behandlung nach Vorlage: Während
    der Eingabe wird nicht neu gezeichnet (`pendingRender`), FOCUS/UNFOCUS_INPUT_FIELD,
    Fokus wird bei Klick daneben freigegeben, `SetInputTextFromOS`.
- **Hover-Infos** wie im Toolbar: Attribut `data-tip`. Erscheinen nach 0,4 s
  unter dem Element bzw. darüber, wenn unten kein Platz ist. Texte wie im
  Toolbar.
- **Zustände statt Inhalt**: nicht verbunden, Hauptmenü (Start IFR/VFR bzw.
  „Log into BeyondATC“), Laden mit Balken.
- **Overlays** in dieser Reihenfolge: Fehler/Warnung (`AppError`), Rückfrage
  (`Prompt`), Quit-Bestätigung, Auswahlliste (Stimmen).
- **Regionen**: Jede Region wird nur ersetzt, wenn sich ihr HTML ändert.
  Dadurch gehen keine Klicks verloren. Nachrichten werden in einem Rutsch nach
  60 ms gerendert.
- **Hintergrund**: Mit `AppBootMode.HOT` entsteht das Fenster beim Start des
  EFB, und die Verbindung läuft auch bei geschlossener App. Gerendert wird nur,
  solange die App sichtbar ist (`show(true/false)` aus onOpen, onResume,
  onPause und onClose). Die Größe wird höchstens einmal pro Sekunde geprüft.

## Protokoll (Toolbar 3.1)

Fenster → App: `atc_log`, `ping`, `frequencies`, `datis`, `settings`,
`set_action: <Text>`, `set_autotune: true|false`,
`set_autorespond: true|false`, `set_frequency: 118.100`,
`set_frequency_com2: 118.100`, `set_setting: {"key":…,"value":…}`,
`play_sample: autoRespond|controller|traffic`,
`start_flight: IFR|VFR_SIMBRIEF|VFR_MSFS`, `quit_to_menu`, `turnaround`,
`ack_error`, `prompt_reply:<id>:yes|no`.

App → Fenster:

- Log: `ATC`, `ATCTraffic`, `Player`, `Traffic`, `CPDLC_ATC`, `CPDLC_Pilot`
- Radios und Callsign: `Facility: Name|Frequenz`,
  `Com2: {label, frequency, monitor}`, `RadioMute: {com1, com2}`,
  `Callsign: {full, shortForm}`
- Actions und Funk: `Actions: [a¬b¬]`, `AutoTune`, `AutoRespond`,
  `CommsState: {mode, text}`
- Ablauf: `LoadState: {stage, text, pct, vfr, loggedIn}`, `Wipe:`,
  `Prompt: {id, title, text, yesLabel, noLabel}`,
  `AppError: {text, fatal}`
- Frequenzen und Infos: `Progress: {from, to, pct}`,
  `InfoBoxes: [{title, info}]`, `Frequencies: [...]` (mit Komma vor `]`),
  `DATIS: ICAO|Buchstabe|Text` … `DATIS_END:`
- Sonstiges: `Settings: {...}`, `Pong:`

Nicht genutzt werden, wie im Toolbar: `ToolbarVersion`, `HideActions`,
`CPDLCCode`, `QueuedAction` und `Donut`.

### Abweichungen vom Toolbar

- **Nur `127.0.0.1`.** Der Toolbar probiert abwechselnd auch `localhost`
  (Regel 9 der Vorlage).
- **Filter wirken lokal.** Show Traffic und Show CPDLC blenden Zeilen aus,
  statt den Log neu anzufordern.
- **Log beim Neuverbinden:** Was in den ersten 2,5 s nach `atc_log` kommt,
  ersetzt den Log. Bei einem Verbindungsabbruch bleibt der alte Log lesbar.
- **Stepper statt Schieberegler.** Die Lautstärke geht in 5er-Schritten, die
  Dichten von 0 bis 10. Gesendet wird 0,5 s nach dem letzten Tippen.
- **Echo-Schutz:** Wurde eine Einstellung hier geändert, wird das Echo der
  App 2,5 s lang ignoriert. 3 s nach der Änderung holt die App die
  Einstellungen neu. So springt ein Wert, den BeyondATC ablehnt, wieder
  zurück (Taxi Arrows gehen erst nach einer Taxi Clearance an).
- **Taxi Arrows immer sichtbar** (seit 0.1.2, Wunsch des Nutzers). Der
  Toolbar blendet die Zeile aus, solange BeyondATC `simIs2024: false` meldet.
  Das meldet BeyondATC, bis es die Sim erkannt hat, und die App verbindet sich
  schon beim Start des EFB. In 0.1.0 fehlte die Zeile deshalb.
- **Settings neu anfordern:** bei jedem Öffnen der App und wenn ein Flug bereit
  ist, damit alle Werte aktuell sind.
- **Taxi Arrows starten OFF** (seit 0.3.2, Wunsch des Nutzers): Nach jeder
  (Neu-)Verbindung, nach `Wipe:` und wenn ein Flug bereit wird, schaltet die App
  Taxi Arrows einmal aktiv auf OFF, falls BeyondATC ON meldet. Grund: Im Sim
  stand der Schalter beim Öffnen auf ON, vermutlich aus einem früheren Flug,
  weil BeyondATC bzw. die App nicht neu gestartet war. Eine frisch gestartete
  BeyondATC-App meldet OFF. Danach schaltet nur der Pilot ein, und BeyondATC
  nimmt das erst nach einer Taxi Clearance an.

## Stand

- Selbsttest grün, Browser-Vorschau mit Fake-BeyondATC geprüft: alle Seiten,
  Overlays, Zustände, Neuverbinden, schmales Layout.
- **In der Sim bestätigt (0.1.0, 30.11.2026)**:
  - Verbindung im Hintergrund mit BootMode HOT
  - Darstellung ohne Kästchen
  - Klicks auf Actions und Frequenzen
- **In der Sim bestätigt (0.1.1)**: Taxi Arrows erscheinen.
- **0.1.2**: Taxi Arrows immer sichtbar; ohne Taxi Clearance springt der
  Schalter auf OFF zurück. In der Vorschau geprüft.
- **0.2.0**: alle Seiten einspaltig, ATIS-Karte auf der ATC-Seite,
  Hover-Infos. In der Vorschau geprüft.
- **0.2.1**: ATIS und Info-Boxen kompakt nebeneinander, Options auf SETUP,
  FREQ-Zeilen mit Name/CPDLC/RWY unter der Frequenz, eigene Scrollleiste am
  ATC-Log. In der Vorschau geprüft.
- **0.3.0**: MAP-Seite (Vektorkarte, SimBrief-Route, Infoleiste) und
  SimBrief-Feld auf SETUP. In der Vorschau geprüft (Fake-OFP
  `tools/preview/fake-ofp.json`, simulierter Flug `tools/preview/fake-sim.js`),
  in der Sim noch nicht.
- **0.3.1**: Actions unter dem ATC-Log; der Log endet über den Actions.
- **0.3.2**: Taxi Arrows bei jedem Flugbeginn und nach jeder Verbindung OFF;
  frische Settings bei jedem Öffnen. In der Vorschau geprüft (Fake startet mit
  ON).
- **0.3.3**: ATC-Log und Actions nebeneinander (zwei Spalten). In der Vorschau
  geprüft (auch 14 Actions und 700 px Breite).
- **0.3.4**: ATC-Log springt 5 s nach dem letzten Scrollen zum neuesten Eintrag.
  In der Vorschau geprüft, in der Sim noch nicht. Die Vorschau ruft jetzt
  `show(true)` auf wie das EFB beim Öffnen; vorher lief dort der
  Sekundentakt nicht.
- **0.4.0**: MAP-Hintergrund mit Land, Seen und Ländergrenzen (Natural Earth
  1:50m). In der Vorschau geprüft (Österreich bei 80 NM, Europa bei 640 NM).
- **0.4.1**: Ländernamen auf der Karte, Zoom mit dem Mausrad. In der Vorschau
  geprüft.
- **0.5.0**: Verkehr aus der Sim auf der Karte (pink, mit Höhe, Differenz,
  GS, Rufzeichen falls vorhanden). In der Vorschau mit Fake-Verkehr geprüft.
  In der Sim ungetestet, auch ob `GET_AIR_TRAFFIC` in einer 2024-EFB-App
  überhaupt antwortet.
- **0.5.1**: Verkehrsbeschriftung nur Rufzeichen (falls vorhanden) und Höhe.
- **0.6.0**: Karten-Ebenen mit Schaltern: Spur, TOD, ATC-Station, Plan/Ist,
  Städte/Flughäfen, METAR (VATSIM), Vertikalprofil; dazu Track-up. In der
  Vorschau geprüft, in der Sim noch nicht.
- **0.6.1**: ATC-Meldungen an mich (`ATC:`) im Log fett, hellblau (#a8d8ff), mit
  dunkelblauem Grund und blauem Balken links. ATC an anderen Verkehr bleibt grau.
- **1.0.0** (01.12.2026): erste Veröffentlichung (Stand 0.6.1). Nach dem
  Sim-Test (Verkehr kommt an, aber ohne Rufzeichen) beschriftet die App Verkehr
  mit „AI“ über dem Flight Level (immer dreistellig: FL068). Fake-Verkehr ohne
  Rufzeichen, Store-Bilder neu. Version bleibt 1.0.0, weil noch nicht
  veröffentlicht.
  Weiter nach dem Sim-Test, alles noch in 1.0.0:
  - **EFB-Icon-Leiste unten:** Sie liegt über der App wie die Statusleiste
    oben und hat den letzten Funkspruch verdeckt. Deshalb unten 48 px Abstand (erst 80 px, laut Sim-Screenshot zu viel: die Leiste ist etwa 40 px hoch)
    (`efb.css`: `.bx-scroll`, `.bx-ovl`, `.bx-toast`). `layout()` rechnet mit dem
    tatsächlichen Abstand unten (`getComputedStyle`) statt mit festen 24 px.
  - **ATC-Seite nach unten** (`pageReturn`) gab es kurz, auf Wunsch des
    Nutzers wieder entfernt, ebenso der Log-Rücksprung. Stattdessen steht die
    neueste Nachricht oben.
  - **Parkender Verkehr ausgeblendet:** Die Sim liefert keine Höhe über Grund.
    Ein Flugzeug, das sich in 8 s weniger als 0,01 NM (rund 20 m) bewegt hat,
    gilt als parkend (`movingTraffic`). Neue Flugzeuge erscheinen, sobald sie
    sich bewegt haben. Rollende bleiben sichtbar.
  - Vorschau und Store-Bilder zeigen die Icon-Leiste. Der Fake-Verkehr hat
    zwei Parker (Wien, München) und bewegt sich auch auf den Bildern.
  - **Verkehr von BeyondATC (Port 41717):** BeyondATC hört außer auf 41716
    (Toolbar) auch auf **41717**. Dort schickt es per WebSocket die Daten seiner
    Traffic Map, ohne dass man etwas senden muss: `{type: "aircraft-update",
    playerDepAirport, playerArrAirport, simTime, aircraft: [...]}`, dazwischen
    leere Nachrichten. Je Flugzeug: `callsign, lat, lon, heading, alt` (ft),
    `speed, groundspeed, type, state` (Parked/Taxi/Flight/Player), `icaoFrom,
    icaoTo, timeFrom, timeTo, livery, tailNumber, inSim` (false = Radio Only),
    `onGround, isPlayer, atDestination, sid, star, depRunway, arrRunway,
    category, freq, freqName, freqType, status, statusDetails`. Gelesen am
    01.12.2026 mit BeyondATC 1.9.
    Die App verbindet sich nur bei offener MAP-Seite und eingeschaltetem
    TRAFFIC (`BatcLink` mit `ping: false`). Ohne Player und Parked; am Boden
    nur, wenn GS > 1 kt. Pink in der Sim, lila Radio Only (#b77ee0), dazu eine
    Legende. Beschriftung: Rufzeichen, FL und Route. Kommt 20 s keine
    Nachricht, nimmt die App wieder `GET_AIR_TRAFFIC` aus der Sim.
    Fake: `fake-batc.js` liefert den Feed auf Port + 1 (41719), die Store-Bilder
    speisen ihn direkt ein.
    Achtung: Die Vorlage nennt 41717 als Port des alten Fake-BATC. Das ist
    überholt, 41717 gehört BeyondATC selbst. Paket-Titel ohne
  „(Beta)“, README mit „Requirements“ und Changelog, 6 Store-Bilder,
  Beschreibung für flightsim.to, Release-Ordner.
- **1.1.0 (01.12.2026): neue TAXI-Seite.** Design nach
  `shots\taxi-design-preview.png` (vom Nutzer abgenommen).
  - **Flughafen aus der Sim:** EFB-JavaScript kommt nicht an die Rollwege
    (JS_LISTENER_FACILITY liefert nur Runways, Frequenzen, Verfahren). Deshalb
    liegt im Paket ein Standalone-WASM-Modul `modules\BatcAirport.wasm`
    (Quelle `src\wasm\BatcAirport.cpp`). Es fragt per SimConnect-Facility-API
    einen Flughafen ab (AIRPORT, RUNWAY, TAXI_POINT, TAXI_PARKING, TAXI_PATH,
    TAXI_NAME - dieselben Daten, aus denen BeyondATC sein Overlay zeichnet) und
    schickt sie als JSON über den CommBus (`fsCommBusCall`, nur an JS) an die
    App, in Teilen zu 8000 Zeichen: `ICAO|Teil|Teile|JSON`.
    CommBus-Ereignisse: `BATCtoEFB_Ping` -> `BATCtoEFB_Pong` (Version),
    `BATCtoEFB_GetAirport` (ICAO) -> `BATCtoEFB_Airport`.
  - **WASM bauen:** `tools\build-wasm.ps1` mit clang/wasm-ld aus
    `C:\MSFS 2024 SDK\WASM` (kein Visual Studio nötig), Ausgabe
    `obj\wasm\BatcAirport.wasm`; `build.ps1` ruft es auf und kopiert das Modul
    nach `kobiwaldi-batctoefb\modules\`. Exporte wie beim SDK-Beispiel
    StandaloneModule (module_init/deinit, malloc/free, mallinfo, mchunkit_*,
    get_pages_state, mark_decommit_pages).
  - **App (`src\ui\taxi.js`):** `AirportLink` (CommBus, Teile zusammensetzen,
    8 s Timeout), `buildAirport` (Netz in Metern ab Flughafen-Referenzpunkt).
    Welche Achse BIAS_X/BIAS_Z ist, sagt das SDK nur ungenau
    ("longitudinal/latitudinal"); die App probiert 8 Lesarten und nimmt die,
    bei der die Runway-Pfade auf den Runways liegen.
  - **Route:** BeyondATCs eigene Route ist nicht lesbar (weder 41716 noch
    41717). Die App nimmt die Freigabe aus den Info-Boxen TAXI TO RUNWAY /
    TAXI VIA, sonst aus der letzten ATC-Meldung mit "taxi ... via"
    (Buchstabieralphabet wird umgesetzt, "Bravo 6" -> B6). Dijkstra über
    (Knoten, erledigte Via-Rollwege): Rollwege der Freigabe billig, namenlose
    Verbinder und Parkpfade etwas teurer, fremde Rollwege viel teurer (so gibt
    es auch dann eine Route, wenn ein Name in der Szenerie fehlt - die App
    meldet ihn). Ziel: Hold-Short-Punkt an der Runway, nahe der Schwelle des
    Startendes. Weicht das Flugzeug > 70 m ab, neue Route (höchstens alle 5 s).
  - **Flughafen-Wahl:** Abflug/Ziel von BeyondATC (Progress), sonst SimBrief;
    der geladene Flughafen innerhalb 15 km vom Flugzeug.
  - **Verkehr:** aus dem BeyondATC-Feed (41717), auf TAXI auch parkende
    (`parseFeedGround`, Wunsch des Nutzers), ohne Player und Radio Only.
  - **Zeichnen:** zwei Ebenen (Hintergrund = Flughafen, ändert sich nur mit
    der Ansicht; Vordergrund = Route, Flugzeuge, Beschriftung). In PLANE
    springt die Mitte in Schritten und TRK UP in 10-Grad-Schritten, damit der
    Hintergrund nicht jede Sekunde neu kommt. Rollwege zu Linien
    zusammengefasst (RJTT: 7040 Pfade -> 1333 Linien, ca. 215 KB).
  - **Tests:** `tools\make-test-airport.js` macht aus dem OSM-Ausschnitt von
    Haneda (`tools\preview\fake-osm-rjtt.json`) Testdaten im Format des
    Moduls (`tools\test-data\airport-rjtt.json`, Achsen absichtlich
    vertauscht). Selbsttest 208 Prüfungen grün. In der Browser-Vorschau
    erscheint die Seite mit dem Hinweis, dass das Modul nicht antwortet
    (kein Sim) - ohne Fehler in der Konsole.
  - **In der Sim ungetestet:** ob der Sim das Modul lädt, ob der CommBus
    zwischen Modul und EFB-App ankommt, die Achsen-Lesart, die Teilgröße,
    die Leistung bei großen Flughäfen.
  - **Erster Sim-Test (01.12.2026, RJTT, Screenshot des Nutzers):** Modul lädt,
    CommBus kommt an, Achsen-Lesart stimmt, Route sieht aus wie bei BeyondATC.
    Rückmeldungen und Änderungen danach:
    - BeyondATC zeigt die Haltepunkte an Runway-Kreuzungen. In RJTT sind sie in
      der Sim als HOLD_SHORT_NO_DRAW (Typ 5/6) markiert; die App ließ sie weg.
      Jetzt werden alle Hold-Short-Typen gezeichnet.
    - Die Route stoppt am Haltepunkt vor einer zu kreuzenden Runway
      (`findCrossings`, `routeStop`), Rest gedimmt, Schild "HOLD SHORT 16R/34L",
      NEXT/TO HOLD bis dorthin. Weiter erst nach "cross runway 34L" in der
      Freigabe oder einer späteren ATC-Meldung (`parseCrossings`). Entlang einer
      Runway rollen ist für die Route jetzt teurer (6x + 40 m).
    - Leistung: Flughafen, Route und Beschriftung als Hintergrund im Cache
      (`bgCache`, neu nur bei anderer Ansicht/Route); jede Sekunde nur der
      gefahrene Teil, Flugzeuge, Verkehr (RJTT: ca. 0,5 ms und 11-14 KB je
      Sekunde, Hintergrund ca. 220 KB bleibt stehen).
    - Karte mit der Maus ziehen: beim Ziehen werden nur die zwei Ebenen per CSS
      verschoben (kein Neuzeichnen), beim Loslassen einmal neu um die neue Mitte
      (`panView`), Modus "free" (folgt dem Flugzeug nicht mehr). ROUTE, PLANE,
      ALL holen sie zurück; Zoom im freien Modus um die Mitte.
    - Selbsttest 224 Prüfungen grün; Ziehen und Kreuzungs-Stopp in der
      Browser-Vorschau geprüft (Haneda-Testdaten über die Konsole eingespeist).
      In der Sim noch nicht.
  - **Rückmeldung (02.12.2026): "Route stimmt manchmal nicht mit BATC überein".**
    Ursachen in BeyondATCs Log (`%USERPROFILE%\AppData\LocalLow\Skirmish Mode
    Games, Inc\BeyondATC\Player.log`, Zeilen `[Instruction]`) gefunden, echte
    Freigaben aus RJTT:
    - "taxi to holding point D1, runway 05, via ... D, cross runway 04": den
      Haltepunkt D1 kannte die App nicht, die Route endete an irgendeinem
      Haltepunkt der 05 (D4). Jetzt: `parseClearance` liefert `hp`, D1 wird
      letzter Via-Rollweg, Ziel nur Haltepunkte auf D1.
    - "taxi via V, P9, L9, hold short of runway 34L": "runway 34L" wurde als
      Startbahn gelesen. Jetzt `hold`: Route endet am Hold-Short-Punkt der 34L
      am Ende des letzten Via-Rollwegs (Box "HOLD SHORT RWY 34L", Schild auf
      der Karte).
    - "via L2 cross runway 34L, taxi to holding point D1, runway 05, via L2,
      A3, A, R, D": nahm die erste Via-Liste (nur L2) und 34L als Startbahn.
      Jetzt: Runway nach "cross" zählt nicht, die längste Via-Liste gilt.
    - Ankunft "taxi to stand B2 via ...": Ziel ist der Stand (Parkplatz-Name
      GATE_A-Z 12-37 + Nummer, `label` in `buildAirport`).
    - `parseRunway` nimmt keine Zahl direkt hinter einem Buchstaben ("D1" ist
      nicht Runway 01).
    - BeyondATCs Boxen heißen laut seinen Programm-Texten "Taxi to Runway",
      "Taxi to Gate/Ramp/Cargo", "Taxi Via", "Hold Short", "Cross Runway";
      "Hold Short" und "Cross Runway" werden jetzt gelesen (Inhalt der Boxen
      noch nicht gesehen, nur Titel).
    - Test mit echten Sim-Daten: BeyondATC speichert die Flughäfen aus der Sim
      in `...\BeyondATC\GeneratedAirports\XXXX.json`;
      `tools\make-batc-airport.js` macht daraus das Format unseres Moduls
      (`tools\test-data\airport-rjtt-sim.json`). Selbsttest prüft damit die
      echten Freigaben an den Positionen aus dem Log. 241 Prüfungen grün.
      In der Sim noch nicht geprüft.
- **1.2.0 (03.12.2026): MAP und TAXI vorübergehend entfernt** (Wunsch des
  Nutzers). Anlass: ein Nutzer auf flightsim.to (almeida81) meldete, dass die
  Sim in VR erst lief und dann einfror. Stand liegt in
  `archive\1.2.0-no-map-taxi\`.
- **1.3.0 (03.12.2026): MAP und TAXI wieder drin, leicht gebaut** (Wunsch des
  Nutzers: Code prüfen, Rollwege und Route als einfache Linien, Logik prüfen,
  VR-Themen prüfen).
  - **Was zu VR-Freezes bekannt ist** (Recherche, Quellen im Chat-Verlauf):
    - CommBus: SU6 (1.8.14.0) behob "rare random deadlocks when using the
      CommBus API". SDK, bekannte Probleme: Bei pausierter Sim verarbeitet JS
      keine CommBus-Nachrichten; sie stauen sich und werden beim Fortsetzen
      abgespielt, "which may lead to a freeze if there are multiple events in
      the queue".
    - WebSocket (Dev-Forum, 2020): fehlgeschlagene Verbindungen wurden nicht
      aufgeräumt, `close()` dauerte bis 2,5 s, "stutters and freezes".
    - Working Title: alles JS läuft im CoherentGTUI-Thread; große
      DOM-Ersetzungen, Repaints und Müll je Tick sind zu vermeiden.
    - Text-Eingabe: FOCUS/UNFOCUS_INPUT_FIELD müssen paarweise kommen; in VR
      blockiert ein fokussiertes Feld alle Bedienelemente.
    - Kein Bericht, der eine Dritt-EFB-App sicher mit einem harten Freeze in VR
      verbindet; harte VR-Hänger ganz ohne Add-on sind häufig (SU2/SU3, SU6).
  - **Gefundene eigene Schwachstellen und was geändert wurde:**
    - *Stau bei Pause:* 1.1.0 fragte einen nicht geladenen Flughafen alle 30 s
      neu an, das Modul schickte je Anfrage den ganzen Flughafen in bis zu 130
      Nachrichten auf einmal; ohne Antwort ging alle 5 s ein Ping raus (je ein
      Pong). Bei pausierter Sim staut sich das. **Neu:** Frage-Antwort
      (`BATCtoEFB_GetAirport` → Kopf `ICAO|0|<Teile>|`, `BATCtoEFB_GetPart
      ICAO|k` → Teil k; 30 000 Zeichen je Teil, RJTT 7 Teile). Die App fragt
      den nächsten Teil erst, wenn der vorige da ist. Das Modul behält den
      letzten Flughafen (erneute Anfrage kostet keine Sim-Anfrage; RELOAD
      schickt `ICAO!`). Fehlversuche: 30 s, 1, 2, 4, 5 min; Ping 5, 10, 20, 40,
      80 s. Ein Flughafen nach dem anderen, der Zielflughafen erst, wenn das
      Flugzeug nicht (mehr) am Startflughafen ist.
    - *Modul:* Exception nur noch für die eigene Anfrage (Send-ID), Index-Grenze
      in `put()`, hängende Anfrage wird bei erneuter Frage verworfen.
    - *WebSocket:* ohne BeyondATC alle 2 s ein neuer Socket, die ganze Sitzung
      lang (BootMode HOT). **Neu:** 2, 4, 8, 15, 30 s; `wake()` versucht sofort,
      wenn die App geöffnet wird.
    - *Zeichenlast:* MAP ersetzte jede Sekunde 100-180 KB SVG, TAXI 42 KB
      Vordergrund und in ROUTE/ALL bei rollendem Flugzeug oft auch den
      Hintergrund (das Flugzeug war Teil des Ausschnitts). **Neu:** siehe
      nächster Punkt.
    - *Verkehrs-Feed:* jede Nachricht wurde geparst. **Neu:** nur die neueste,
      höchstens einmal pro Sekunde (`onFeed`/`readFeed`); `GET_AIR_TRAFFIC` nur
      alle 2 s.
    - *Fokus:* `show(false)` gibt den Fokus des Textfelds frei;
      `releaseFocus()` sendet UNFOCUS auch ohne Blur-Ereignis.
  - **Zeichnen (`src\ui\draw.js`, `taxi.js`, `map.js`, `basemap.js`):**
    - Eine Linie ist EIN Polygon entlang der Punkte (`ribbon`), nicht ein
      Viereck je Stück plus Kreise; Punkte auf einer Geraden fallen weg
      (`simplify`); ganze Pixel. Alle Polygone gleich herum (sonst schneiden
      sich kreuzende Linien Löcher). Bei Kehren über ~120° wird geteilt.
    - TAXI: Rollwege feste 3 px, Route 5 px, Verkehr als Pfeilspitzen (alle
      einer Farbe in einem Pfad), keine Richtungspfeile mehr. Rollweg-Stücke
      werden zu langen Linien verbunden (`buildChains`: auch geradeaus über
      Kreuzungen, bis 40°). RJTT ganzer Flughafen: 142 KB → 27 KB.
    - Ebenen: TAXI `taxibg` (Flughafen, Route, Namen; Cache), `taxitf`
      (Verkehr), `taxifg` (gefahrener Teil, eigenes Flugzeug, ca. 0,5 KB),
      `taxiovl` (Legende, Hinweise). MAP `mapbg` (Land, Grenzen, Namen, Route,
      Wegpunkte; Cache), `maptr` (Spur, alle 20 Punkte), `maptf` (Verkehr),
      `mapfg` (Ringe, neueste Spur, Flugzeug, ca. 1 KB), `mapovl`.
    - PLANE folgt nicht mehr jede Sekunde: Die Ansicht bleibt stehen, bis das
      Flugzeug 0,3 × Range (TAXI) bzw. 0,2 × Range (MAP, Mitte etwas voraus) von
      der Mitte weg ist; Track-up dreht erst ab 8° (TAXI) bzw. 4° (MAP).
      ROUTE/ALL hängen nicht mehr am Flugzeug.
    - MAP: Land wird auf das Bild beschnitten (alles außerhalb auf einen Rahmen
      geschoben), ein Kontinent kostet nur noch seine Küste im Bild. Bei 40 NM:
      130 KB je Sekunde → Hintergrund 2-4 KB im Cache.
    - Ringe: Mitte und Radius zuerst auf ganze Pixel, sonst verziehen sich die
      Halbkreise (war in der ersten Fassung sichtbar als dicker Ring).
  - **Gemessen in der Vorschau:** TAXI im Stand: 0 Ersetzungen in 6 s; beim
    Rollen (PLANE) 0,5 KB Karte + 1 KB Infozeile je Sekunde. MAP, 30 s Flug mit
    420 kt: Hintergrund 0-mal ersetzt, je Sekunde ca. 2-3 KB.
  - **Unabhängige Logik-Prüfung (Subagent, 15 Befunde, keine Endlosschleife):**
    behoben und im Selbsttest festgehalten (Abschnitt "Findings of the code
    review"):
    1. Teile-Abruf: jede ankommende Nachricht löste eine neue Frage aus; bei
       zwei Tablet-Ansichten (Antworten gehen per Broadcast an alle) verdoppelten
       sich die Fragen je Teil. Jetzt `job.want`: nur genau das erfragte Teil
       zählt, alles andere wird ohne neue Frage verworfen; ein zweiter Kopf
       startet keinen zweiten Abruf.
    2. Karte ziehen: ohne `mouseup` (Zeiger verlässt das Tablet) blieb
       `taxiDrag` stehen. Jetzt Ende auch bei `buttons === 0`, `mouseleave`,
       `blur`, `mousePressOutsideView` und `show(false)` (`endDrags`).
    3. Neue Route nach Abweichung nahm die ganze Via-Liste (führte zurück zum
       ersten Rollweg). Jetzt `t.viaAt` (wie weit in der Freigabe) und
       `clr.via.slice(viaAt)`; neu gerechnet wird nur, wenn sich Freigabe,
       nächster Netzpunkt oder `viaAt` ändern (`t.routeSig`).
    4. Antwort nach Pause ohne wartenden Auftrag: `AirportLink.heard`, die
       Seite fragt dann sofort neu statt nach dem Backoff.
    5. Freigabe aus dem Log: nur Zeilen, die wirklich etwas ergeben; "cleared
       for take-off / to land" beendet die Suche (keine Route der Abflug-Freigabe
       am Zielflughafen).
    6. Kreuzungsfreigaben nach Platz im Log statt nach Zeit (Historie kommt mit
       gleicher Zeit); ohne Freigabezeile ab der letzten Start-/Landefreigabe.
    7. Ende der Freigabe nicht in der Szenerie: Hinweis in der Infozeile
       (`route.kind` leer).
    8. `projectNm` über 180° Länge, ROUTE-Ausschnitt ebenso; Rundflug: am
       Start gilt das erste Leg.
    9. Parser: Runway nur aus dem Bezeichner direkt hinter "runway"; "vacate
       runway X" ist kein Ziel; Via-Liste endet bei "to stand/gate", "give way",
       "cross"; Zahl wird nur ohne Komma an den Namen gehängt; Wörter wie WAY
       sind keine Rollwege; "taxi to stand" löscht rwy/hp.
    10. Modul: bis zu 4 Flughäfen im Speicher, "not in memory" → App fragt bis
        zu zweimal neu; `num()` fängt unendliche Werte ab. Nicht umgesetzt:
        Größenprüfung vor `memcpy` (das bestätigte Verhalten in der Sim sollte
        nicht durch eine ungetestete Annahme über `dwSize` gefährdet werden).
    11. `getJson`/`getText` mit eigenem Zeitgeber (sbBusy/metarBusy bleiben
        nicht hängen).
    12. Sim-Verkehr (`GET_AIR_TRAFFIC`) erst, wenn der Feed 3 s schweigt; nach
        drei Fehlversuchen nur noch alle 10 s.
    13. `link.js`: `connect()` löscht den wartenden Retry; eine Verbindung, die
        sofort wieder schließt, zählt als Fehlversuch (kein 2-s-Kreislauf mit
        Log- und Settings-Abruf).
    14. Flughafenwahl: der nächste geladene innerhalb 15 km; der nächste der
        Liste wird erst geladen, wenn wir mehr als 6 km weg sind.
  - Selbsttest: 322 Prüfungen grün.
  - **Zweite Rückmeldung zu 1.1.0 (03.12.2026, "Bosh"): Absturz zum Desktop beim
    Bewegen und Zoomen der TAXI-Karte.** Nachgerechnet: bei 0,15 m/px (kleinste
    Zoomstufe im freien Modus) und weggezogener Karte entstanden in Haneda
    Koordinaten bis 65 000 px (Bild 1235 × 470) - in 1.1.0 und in der ersten
    1.3.0. Die Sim muss solche Flächen trotzdem zerlegen und rastern; das passt
    zum Absturz (nicht bewiesen, kein Absturzbericht).
    **Behoben:** `draw.js` hat `clipBox`, `clipSeg` (Liang-Barsky), `clipLine`,
    `clippedRibbon`; `bar()` nimmt einen Rahmen. TAXI: Rollwege, Spuren,
    Startbahnen (Breite höchstens 200 px), Route, gefahrener Teil werden auf das
    Bild + 40 px beschnitten, Ring am Haltepunkt und eigenes Flugzeug nur im
    Bild. MAP: Route, aktives Leg, Spur, Grenzen (`linePath`) ebenso, Land war
    schon beschnitten. Selbsttest prüft 231 TAXI-Ansichten (alle Zoomstufen,
    weit verschoben, gedreht) und alle MAP-Reichweiten: nichts mehr als 300 px
    außerhalb (Kreisbögen: nur der Endpunkt zählt). 328 Prüfungen grün.
  - **Vorschau:** Port 8768 war durch die Vorschau eines anderen Projekts
    belegt; `node tools\preview\serve.js 8778` und
    `.\tools\make-shots.ps1 -Port 8778` gehen genauso.
  - In der Sim und in VR noch nicht getestet.
