# BATCtoEFB – Add-on „MAP & TAXI auf Tablet / Browser“: Bewertung und Plan

Stand: 03.12.2026. Noch nichts gebaut. Entscheidungen 1–4 stehen (unten), offen ist nur der Name.

## Ziel (Wunsch des Nutzers)

- MAP und TAXI wandern aus der EFB-App in ein **eigenes Add-on**.
- **Ohne Add-on:** BATCtoEFB ist die normale Version – ATC, FREQ, SETUP, ohne MAP und TAXI (wie 1.2.0).
- **Mit Add-on:** MAP und TAXI gibt es **nur auf anderen Geräten** (Tablet, Handy, Laptop) oder im Browser.
  In der EFB-App erscheint ein **QR-Code**; das Gerät scannt ihn und öffnet die Karte.
- Firewall, selbes Netz usw. beachten.

## Bewertung

### Warum es ein eigenes Windows-Programm sein muss

Ein Tablet im WLAN muss eine Adresse auf dem Sim-PC aufrufen können. Dazu braucht es einen
**Server, der im Heimnetz lauscht**. Das kann

- die **EFB-App nicht** (JavaScript in der Sim-Oberfläche Coherent GT: kann nur selbst Verbindungen
  aufbauen, wie zu BeyondATC, aber keine annehmen);
- ein **WASM-Modul nicht** (die Sandbox der Sim erlaubt nur HTTP-Anfragen nach außen, keine Server).

Also: ein kleines **Windows-Programm** auf dem Sim-PC („Begleit-App“). Das Add-on ist damit
kein Community-Paket, sondern ein Programm zum Starten (Zip mit `.exe`).

### Wer liest die Daten? – Empfehlung: die Begleit-App selbst

| Weg | Wie | Bewertung |
|---|---|---|
| **A (empfohlen)** | Begleit-App liest alles selbst: Sim über **SimConnect** (Position, Kurs, Wind, Treibstoff, KI-Verkehr, **Flughafen-Layout**), BeyondATC über seine Ports **41716** (Log, Freigaben, Infoboxen) und **41717** (Verkehr), SimBrief und METAR übers Internet. | In der Sim wird **nichts** mehr gezeichnet und **nichts** über den CommBus geschickt. Das WASM-Modul entfällt ganz (SimConnect von außen kann die Flughafendaten selbst anfordern). Funktioniert auch, wenn das Tablet in der Sim nie geöffnet wird. Am besten für VR. |
| B | Die EFB-App liest Sim-Daten und schickt sie an die Begleit-App; Flughafen weiter über das WASM-Modul. | Mehr Arbeit in der Sim, das Modul bleibt, und die Karte geht nur, solange die EFB-App läuft. Nicht empfohlen. |

Gerechnet und gezeichnet wird **auf dem Tablet** (im Browser des Geräts) – der Sim-PC liefert nur
Daten (ca. 1 KB pro Sekunde je Gerät, der Flughafen einmal ca. 200 KB). Für den Browser wird der
fertige Code aus 1.3.0 wiederverwendet: `taxi.js` (Freigabe lesen, Route, Kreuzungen),
`map.js`, `basemap.js`, `geo.js`, `draw.js` (Linien, Ebenen, Beschneiden). Das Flughafenformat
bleibt das des Moduls, `buildAirport` muss nichts ändern.

### Werkzeuge auf dem PC (geprüft)

- **.NET SDK 10** ist installiert, die Laufzeit-Pakete für eine **eigenständige** `.exe` liegen schon
  im NuGet-Cache (`win-x64` 10.0.15) – Bauen geht ohne Download.
- `Microsoft.FlightSimulator.SimConnect.dll` aus dem SDK ist für .NET Framework 4.6.1 (C++/CLI) und
  lädt nicht unter .NET 10. Darum wird die **native `SimConnect.dll`** direkt aufgerufen (P/Invoke,
  dieselben Funktionen wie im Modul: `AddToFacilityDefinition`, `RequestFacilityData`, dazu
  `RequestDataOnSimObject` für die Position). `SimConnect.dll` liegt der `.exe` bei
  (Weitergabe laut SDK-Lizenz vor dem Release prüfen).
- Kein Visual Studio / MSVC → kein Native AOT. Möglich: **eigenständige Einzeldatei** (keine
  Installation beim Nutzer, ca. 50–70 MB, komprimiert) oder **klein** (ca. 1–2 MB, braucht dann die
  .NET 10 Desktop Runtime von Microsoft). → Frage 1.

### Netz, Firewall, Sicherheit

- **Selbes Netz:** Gerät und PC im selben WLAN/LAN. Hindernisse: Windows-Netzprofil „Öffentlich“
  (Firewall-Regel greift nicht), Gäste-WLAN mit Client-Isolation, VPN auf PC oder Gerät,
  mehrere Netzwerkkarten (VPN, Hyper-V). Die Begleit-App wählt die richtige Adresse selbst
  (aktive Karte mit Gateway) und zeigt andere nur aufgeklappt.
- **Firewall:** Knopf „Geräte erlauben“ → **einmal Admin-Abfrage** (UAC), dann eine eng gefasste
  eingehende Regel: nur diese `.exe`, nur ihre Ports, nur Profil **Privat**, nur **lokales Subnetz**.
  Die App zeigt, ob die Regel da ist und ob das Netz „Öffentlich“ ist (mit Hinweis, wie man umstellt).
- **Ports:** nicht 8080/8081 – die belegt auf diesem PC schon die „BeyondATC Mobile Bridge“
  (ein fremdes Programm mit ähnlicher Idee, siehe unten). Vorschlag **41720** (http) und **41721**
  (https), nahe den BeyondATC-Ports. Belegt → klare Meldung, Port in den Einstellungen änderbar.
- **Nur lesen:** Die Geräte zeigen nur Karte und Rollweg; sie können BeyondATC nichts senden.
  Kein Passwort nötig, trotzdem nur im lokalen Netz erreichbar.
- **Bildschirm wach halten** (Wake Lock) erlauben Browser nur über **https**. Das heißt: ein eigenes
  Zertifikat (einmal erzeugt), beim ersten Aufruf einmal eine Zertifikatswarnung auf dem Gerät.
  → Frage 2.
- **Windows SmartScreen:** Eine nicht signierte `.exe` aus dem Internet zeigt beim ersten Start
  „Der Computer wurde geschützt“ → „Weitere Informationen“ → „Trotzdem ausführen“. Gehört in die README.

### Verhältnis zur EFB-App

- Die EFB-App fragt alle 10 s (nur wenn sie offen ist) `http://127.0.0.1:41720/api/info`.
  - **Keine Antwort:** alles wie in 1.2.0, kein Hinweis auf MAP/TAXI.
  - **Antwort:** Anzeige mit **QR-Code**, Adresse zum Abtippen, Zahl der verbundenen Geräte,
    Hinweis „selbes WLAN“. Den QR rechnet die Begleit-App; die EFB-App zeichnet ihn als eine Fläche
    (passt zu den Regeln der Sim: nur gefüllte Flächen). → Frage 3 (wo genau).
- Die EFB-App verliert MAP, TAXI, SimBrief-Feld, METAR, Verkehrs-Feed und das WASM-Modul (= Stand
  `archive\1.2.0-no-map-taxi\`), dazu kommt nur die QR-Anzeige. Paket ca. 260 KB.

### Was es schon gibt (zur Einordnung)

Auf dem PC liegt die **„BeyondATC Mobile Bridge“** (fremdes, geschlossenes Programm, v0.9.9): zeigt
ATC-Log, Aktionen, Frequenzen und eine Karte mit Rollweg im Handy-Browser, ebenfalls mit QR-Code,
Firewall-Knopf und https. Unser Add-on wird **eigenständig** gebaut (kein Code von dort, es ist
eine fertige `.exe`). Unterschied: nur MAP und TAXI, dafür mit unserer Freigabe-/Routen-Logik aus
1.3.0, und gekoppelt an BATCtoEFB (QR-Code im Tablet der Sim). Beide Programme können gleichzeitig
laufen (andere Ports).

## Aufbau des Add-ons

```
BATCtoEFB-Link (Arbeitsname, Windows-Programm, C# / .NET 10)
  Fenster: QR-Code, Adressen, verbundene Geräte, Ampeln (Sim, BeyondATC, Firewall, Netzprofil),
           Einstellungen (Ports, https, SimBrief-ID, minimiert starten, Infobereich)
  SimConnect (P/Invoke)  -> Position 2x/s, KI-Verkehr, Flughafen auf Anfrage (Format wie Modul 1.3.0)
  BeyondATC 41716/41717  -> Log, Infoboxen, Progress, Callsign, Verkehr (nur lesen)
  Internet               -> SimBrief-Plan, METAR (für die Geräte, die selbst wegen CORS nicht dürfen)
  HTTP(S)-Server         -> Geräte-Seite, /api/info, /api/qr, /api/airport/<ICAO>, WebSocket /ws
Geräte-Seite (Browser auf Tablet/Handy/PC)
  Reiter MAP | TAXI (am Boden in Flughafennähe automatisch TAXI), Vollbild, Wach halten,
  Ziehen mit dem Finger, Zwei-Finger-Zoom, Hoch- und Querformat, dunkles Design wie die App
EFB-App BATCtoEFB
  Stand 1.2.0 + QR-Anzeige, wenn die Begleit-App läuft
```

## Schritte

1. **Entscheidungen** (Fragen unten), Name festlegen.
2. **Begleit-App, Gerüst:** HTTP- und WebSocket-Server (eigene kleine Umsetzung auf `TcpListener`,
   braucht keine `netsh http urlacl`), Fenster mit QR-Code und Adressen, Firewall-Prüfung und -Knopf,
   Netzprofil-Prüfung. Test mit einem echten Handy im WLAN.
3. **BeyondATC-Anbindung** (41716 nur lesen, 41717 Feed) – Parser aus `proto.js` nach C# oder die
   rohen Zeilen an die Geräte durchreichen (einfacher, Parser bleibt in JS – Vorschlag).
4. **SimConnect per P/Invoke:** Position/Wind/Treibstoff, KI-Verkehr, Flughafen (dieselbe Definition
   wie `BatcAirport.cpp`). Test gegen `tools\test-data\airport-rjtt-sim.json`-Format.
5. **Geräte-Seite:** MAP und TAXI aus 1.3.0 übernehmen, Touch (Ziehen, Zwei-Finger-Zoom),
   Layout für Handy/Tablet, Verbindungsanzeige, automatisches Wiederverbinden.
6. **https + Wach halten**, Einstellungen, Infobereich, Einzelinstanz.
7. **EFB-App:** zurück auf 1.2.0 + QR-Anzeige; Selbsttest für die Erkennung (mit und ohne Begleit-App).
8. **Tests, Build, Doku:** Selbsttest für Geräte-Seite und Server-Protokoll, Build-Skript für die
   `.exe`, README (Firewall, Netzprofil, SmartScreen, Zertifikat), Store-Bilder, flightsim.to-Text.
9. **In der Sim testen** (der Nutzer): Erkennung in der EFB-App, QR scannen, MAP/TAXI auf dem Tablet.

## Entscheidungen (03.12.2026, Nutzer)

1. **Programmform:** eigenständige `.exe` (ca. 50–70 MB, nichts zu installieren).
2. **http + https:** beide Adressen, der QR-Code zeigt https (Bildschirm bleibt an, einmal
   Zertifikatswarnung); https in den Einstellungen abschaltbar.
3. **QR-Code in der EFB-App:** eigener Reiter „MAP / TAXI“, nur sichtbar, wenn die Begleit-App läuft.
4. **Veröffentlichung:** als **eigenes Add-on / eigener Release** (eigene flightsim.to-Seite),
   BATCtoEFB bleibt ein eigener Download.

5. **Name: „BATCtoEFB Link“** (Programm `BATCtoEFB-Link.exe`, Ordner `link\` in diesem Projekt).

## Stand

- **Schritt 2 (Gerüst) gebaut, 03.12.2026:** `link\` (C# / .NET 10, `link\build.ps1` → `link\out\BATCtoEFB-Link.exe`,
  47 MB, eigenständig, offline gebaut).
  - `WebServer.cs`: http 41720 + https 41721 (eigenes Zertifikat, `%APPDATA%\BATCtoEFB-Link\link-cert.pfx`, mit den
    IP-Adressen des PCs), WebSocket `/ws` (je Gerät eine Warteschlange, ein langsames Gerät bremst die anderen nicht),
    `/api/info` (für die EFB-App, mit CORS), `/api/qr`, nur GET, nur die eingebetteten Dateien der Seite.
  - `Qr.cs`: eigener QR-Encoder (Byte-Modus, Stufe M, Version 1–10). Geprüft mit dem unabhängigen Leser
    `tools\qr-check.js` (Formatbits, Reed-Solomon, Text zurück) – auch im Build.
  - `Net.cs`: Heimnetz-Adresse (Gateway, keine virtuellen Karten), Netzprofil (Privat/Öffentlich), Firewall-Regel
    prüfen und per Knopf (UAC) anlegen.
  - `MainForm.cs`: QR-Code, Adresse, Geräte, Firewall, Netz, BeyondATC, Sim; Einstellungen; Infobereich; nur eine Kopie.
  - Getestet auf diesem PC: `/api/info` und die Seite über http und https auf der LAN-Adresse, zwei Geräte gleichzeitig
    am WebSocket (je 1 Nachricht pro Sekunde). Mit einem echten Handy noch nicht (dafür „Allow devices“ klicken).
- Handy und Browser vom Nutzer geprüft: ok (03.12.2026).
- **Schritte 3–7 gebaut, 03.12.2026:**
  - `BatcClient.cs`: BeyondATC 41716 nur lesend (`atc_log` beim Verbinden, `ping` alle 20 s), behält Log (400) und das Neueste
    von Facility/Com2/Callsign/InfoBoxes/Progress/LoadState; 41717-Feed verschlankt, höchstens 1×/s an die Geräte.
    Echt getestet mit dem laufenden BeyondATC (ohne Flug).
  - `SimClient.cs`: SimConnect per P/Invoke (`SimConnect.dll` neben der `.exe`): eigenes Flugzeug 1×/s, Flughafen auf Anfrage
    (gleiche Felder und gleiches JSON wie das WASM-Modul). **Ohne laufende Sim nicht testbar – in der Sim noch nicht geprüft.**
  - API: `/api/airport/<ICAO>` (202 während des Ladens), `/api/simbrief` (ID in den Link-Einstellungen), `/api/metar/<ICAO>`.
  - `src\ui\Batc.js` aufgeteilt: Kern (ATC/FREQ/SETUP) + `src\ui\pages-maps.js` (MAP/TAXI, SimBrief, METAR, Feed) über Haken
    (`mapsInit`, `mapsTick` …). EFB-App lädt nur den Kern + `src\ui\page-link.js` (Reiter „MAP / TAXI“ mit QR, nur wenn
    `http://127.0.0.1:41720/api/info` antwortet, Abfrage alle 10 s nur bei offenem Tablet). EFB-Paket ohne `modules\`.
  - Geräte-Seite `src\web\` (`link-app.js`, `link.css`, `index.html`, gebaut mit `tools\build-link-web.js` nach `link\web\`):
    dasselbe Fenster mit MAP/TAXI, Daten vom Link (Sim, BeyondATC-Zeilen, Feed, Flughafen), nur lesen, Touch (ein Finger
    zieht TAXI, zwei Finger zoomen), schmale Bildschirme, Vollbild, „Bildschirm an“ (Wake Lock, nur https), automatisch
    TAXI am Boden / MAP in der Luft (außer von Hand gewählt in den letzten 2 min).
  - `tools\preview\fake-link.js`: Fake-Link für die Vorschau (Flugzeug rollt in Haneda auf echten Sim-Daten).
  - Geprüft: EFB-Vorschau zeigt den QR-Reiter mit dem echten Link; Geräte-Seite vom echten Link über die LAN-Adresse;
    MAP/TAXI mit Fake-Link auf Desktop- und Handygröße. Selbsttest 343 Prüfungen.
- **Ganze App auf dem Gerät (Wunsch des Nutzers, 03.12.2026):** „alles zusätzlich in die Weboberfläche – auch die ATC Logs,
  Settings usw.“
  - Geräte-Seite zeigt jetzt ATC, FREQ, MAP, TAXI, SETUP und **bedient BeyondATC**: Befehle gehen als
    `{"t":"cmd","text":"..."}` an den Link, der sie gegen eine Liste prüft (`Hub.OnDevice`: settings/datis/frequencies und
    set_action, turnaround, set_autorespond/autotune, start_flight, quit_to_menu, prompt_reply, ack_error,
    set_frequency(_com2), play_sample, set_setting) und an BeyondATC weitergibt (`BatcClient.Send`, eine Sendung zur Zeit).
    `atc_log` beantwortet der Link selbst mit seinem Log. Befehle stehen in `link.log`.
  - Link behält das Neueste jeder Art (auch Actions, Settings, Frequencies, AutoTune …; leeres Prompt/AppError löscht;
    „Wipe“ leert wie die App), neues Gerät bekommt das beim Verbinden, den Log auf `atc_log`.
  - Einstellung „Devices may control BeyondATC“ (Standard an; aus = nur anzeigen, Status „view only“).
  - Gerät schaltet die Taxi-Pfeile beim Verbinden **nicht** aus (Option `remote`), die EFB-App weiterhin.
  - Handy: COM1/COM2/CALL untereinander, ATIS-Zeile bricht um, Aktionen über dem Log, Log mit dem Finger scrollbar,
    keine Tooltips auf Touch. SimBrief-Karte auf dem Gerät ohne Eingabefeld (ID im Link).
  - Entwicklung: `BATCtoEFB-Link.exe --batc-port 41718 --web <link\web>` (gegen `tools\preview\fake-batc.js`, Seite aus dem
    Ordner). Geprüft: echter Link + Fake-BeyondATC – Request Taxi, Auto Respond, FREQ, SETUP auf Desktop- und Handygröße;
    TAXI mit Fake-Link. Selbsttest 350 Prüfungen.
- Vom Nutzer in der Sim bestätigt (03.12.2026): ganze App auf dem Gerät funktioniert.
- **Ein Addon statt zwei (Nutzer, 03.12.2026):** der Link liegt im EFB-Paket unter `kobiwaldi-batctoefb\Link\`
  (nicht in `layout.json`), der Nutzer entscheidet selbst. `.\build.ps1` baut beides (Link nach `obj\link-out`, dann ins
  Paket), Link-Version = Addon-Version. Autostart: `Link\Install-Autostart.cmd` / `Remove-Autostart.cmd` (exe.xml, Eintrag
  „BATCtoEFB Link“ mit `--sim`; Store + Steam; Sicherung; an Kopien der echten exe.xml getestet: einfügen, aktualisieren,
  entfernen = byte-gleich). `--sim`: startet im Infobereich, schließt bei SimConnect-Quit oder 1 min ohne Sim-Prozess.
- TAXI „airport not found“ in der Sim: Fehler beim Übertragen aus dem WASM-Modul (Datensatz des Flughafens kommt mit
  index -1 und wurde verworfen). Gefunden mit `BATCtoEFB-Link.exe --diag ICAO DATEI`. Behoben, in der Sim noch zu prüfen.
- Höchstens 2 Geräte (drittes wirft das älteste hinaus, Gerät zeigt RECONNECT), „Disconnect all“ im Fenster und im
  QR-Reiter (`/api/disconnect-all`, nur von 127.0.0.1). App-Logo: `src\icons\link-icon.svg` → `tools\make-link-icon.ps1`.
- Builds (Vorgabe des Nutzers: immer EFB-App und Link zusammen, nie in den Community-Ordner): `.\build.ps1` (oder
  `.\link\build.ps1`, das den Gesamt-Build startet) → `build\kobiwaldi-batctoefb` mit `Link\` (gleicher Stand, gleiche
  Version) und `release\BATCtoEFB-1.4.0`. Link starten aus `build\kobiwaldi-batctoefb\Link`. Kein `link\out` mehr
  (dort lief eine alte 0.1.0 – Ursache für „TAXI geht nicht, kein Icon, keine Begrenzung, kein Button“).
- **MAP Stufe 1+2 (Nutzer: „nur Europa, ohne Navigraph“, 03.12.2026):** VFR = open-flightmaps-Auflage (`aero`, z7–12,
  durchsichtig) auf heller Karte mit Höhenschichten + Schummerung; TERRAIN = Schummerung, in der Luft gelb ≤1000 ft
  unter dir, rot ≤100 ft / höher; „TERRAIN 10 NM“ in der Infoleiste; Gelände im Profil (ohne Plan: 20 NM geradeaus).
  Gezeichnet in `src\web\charts.js` auf ein Canvas zwischen Karte (`mapbg`) und Route (`maprt`, neu), in der
  Projektion der Karte (Kachel-Ecken, 4 Streifen). Kacheln über den Link: `/api/tiles/<ofm|dem>/z/x/y.png`
  (`link\src\Tiles.cs`, Platten-Cache `%LOCALAPPDATA%\BATCtoEFB-Link\tiles`, max. 800 MB). Höhen: Terrain Tiles auf
  AWS (terrarium). Geprüft: Fake-Link Szene `vfr` (Inntal) und echter Link mit laufender Sim (LOWI). Nicht verwendet:
  Navigraph (Freigabe + Abo nötig), Charts der Sim (nur in der Sim abrufbar).
- **Nutzerwünsche 03.12.2026 nachmittags:** TERRAIN-Farben gegen die eigene Höhe (grau ok, gelb Warnung, rot
  Kollision, grün am Boden; auch in Profilen, Routenprofil gegen geplante Höhe, 5 NM um Start/Ziel ohne Warnung);
  Tooltips an jedem Button (langes Drücken auf Touch, Test prüft es); Vollbild-Fix (Kachel-Grenze wächst mit der
  Kartengröße, sonst gröbere Zoomstufe; Speicher: Int16-Höhen, Bilder nur sichtbarer Kacheln; Canvas ≤ 15 MP);
  EFB sucht den Link auf 41720–41729 (Nutzer hat 41723); **IFR HI / IFR LO** aus den Navigationsdaten der Sim
  (`link\src\SimNav.cs`: RequestAllFacilities für Wegpunkte/VOR/NDB, je Gebiet 1°×1° Airways (ROUTE) je Wegpunkt,
  VOR und NDB, VOR-Typ/Name; `/api/nav/<lat>/<lon>`, Platten-Cache `%LOCALAPPDATA%\BATCtoEFB-Link\nav`, 30 Tage).
  In Europa sind die meisten Airways „BOTH“ – HI/LO unterscheiden sich v. a. durch VORs/NDBs, Mindesthöhe FL/ft,
  Reichweite 160/80 NM. Gemessen an der Sim: Listen 255.894 Wegpunkte in ~0,2 s, ein Gebiet ~0,3–1 s.
- **Nutzer 03.12.2026 abends:** nur **ein** Kartenmodus aktiv – VFR, TERRAIN, IFR HI, IFR LO schließen sich aus
  (`oneChart` in pages-maps.js; alte Einstellungen mit mehreren an: der erste bleibt). Eigene Route in allen Modi
  **magenta** mit Rand (dunkel, auf heller VFR-Karte weiß), aktiver Abschnitt breiter, geflogener Teil blass-magenta;
  Profil-Linie ebenfalls magenta. TAXI-Rollweg unverändert blau.
  **FILTER-Spalte** links neben der Karte (nur Gerät, `mapFiltHtml`, Knopf FILTER statt SHOW-Zeile; auf dem Handy über
  der Karte): CHART, VFR (Overlay, Höhenfarben, Relief, DETAIL LOW/NORM/HIGH = OFM-Zoom −1/0/+1), IFR (Airways, Namen,
  VOR, NDB, Fixes, Fix-Namen), MAP (Route, Wegpunkt-Namen, die alten Ebenen). VFR bis 150 NM im gewählten Detail,
  darüber Übersicht (OFM z7, 80 % deckend), bis ~300 NM. Einzelne VFR-Inhalte (Luftraumklassen, Flugplätze) sind
  nicht filterbar – OFM liefert eine Rastergrafik; dafür bräuchte es Vektordaten (OFMX/openAIP).
- **Nutzer 03.12.2026 abends: „alle Vorschläge hintereinander weg (aber immer filterbar)“** – umgesetzt:
  - Hindernisse: `link\src\Obstacles.cs` (`/api/obst/<lat>/<lon>`): OSM über Overpass (Leitungen, Windräder, Masten
    mit Höhe, Seilbahnen; eine Abfrage zur Zeit, 3 Runden, 90 Tage auf Platte `obst\osm_*`), BAZL-KMZ (12 MB, 410 MB KML,
    gestreamt, 204 391 Hindernisse in 5 s in `obst\ch_*` verteilt, 30 Tage). Gerät: `src\web\charts-extra.js`.
  - Flugplätze der Sim: `link\src\SimAirports.cs` (`/api/apt/<lat>/<lon>`): Weltliste (83 419, Eintrag 36 Byte) +
    Facility-Daten je Platz (Pisten, Frequenzen, Helipads). _EX1 mit Typ 'A' wird verweigert → einfache Anfrage ohne Region.
    Namen kommen von der Sim ohne Umlaute.
  - Wetter: `/api/wx/metar?bbox` (aviationweather.gov, 10 min), `/api/wx/radar` + `/api/tiles/rv/...` (RainViewer, z ≤ 7).
  - Werkzeuge: `src\ui\maps-tools.js` (Antippen/Messen, NÄCHSTE, Verkehrswarnung/-liste, Wind), Gleitkreis in charts-extra.
  - Flugbuch: `link\src\Flights.cs` (`/api/flights`, GPX/KML, 5-s-Punkte, neuer Flug nach 10 min Stand/Sprung, 50 Flüge).
  - BRIEF-Seite: `src\ui\pages-brief.js` (SimBrief-Briefing aus `ofpRaw`, Zeiten, Stoppuhr/Countdown, Notizen, Log, Wiedergabe).
  - Deutsch: `src\ui\i18n.js` (übersetzt das fertige HTML je Region, Wörterbuch + Muster; ATC-Log und Karten-SVG nicht).
  - Test-Modi: `--obst LAT LON DATEI`, `--apt LAT LON DATEI` (Umgebungsvariable BATC_APTDIAG=1: Listen-/Paket-Diagnose).
- Test-Modi der Exe: `--nav LAT LON DATEI`, `--navdiag DATEI [LAT LON]`, `--tile ofm/9/269/173 DATEI` (Kachel-Dienst), `--airport ICAO DATEI` (normaler Ladeweg gegen die laufende Sim; LOWI/EDLW geladen 03.12.2026),
  `--diag ICAO DATEI` (jedes Paket der Sim).
- **Offen:** Test des neuen Links in der Sim (TAXI, 2 Geräte, Disconnect all, Icon, Autostart), Store-Bilder für 1.4.0,
  Weitergabe von `SimConnect.dll` laut SDK-Lizenz prüfen.
