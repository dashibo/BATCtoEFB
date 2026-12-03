// BATCtoEFB - German user interface (SETUP > Language). The window builds its HTML in English;
// translateHtml() puts the German text into the finished HTML: the text between the tags and the
// tooltips (data-tip) and placeholders, by the dictionary below, else by the patterns (texts with
// numbers). What BeyondATC sends (ATC messages, actions, its settings) stays as it is, so do the
// usual aviation words (ATC, ATIS, METAR, RWY, FL, TOD, NM ...).

var DE = {
	// pages, head
	"ATC": "ATC", "Freq": "Freq", "Map": "Karte", "Taxi": "Taxi", "Brief": "Brief", "Setup": "Setup", "Map / Taxi": "Karte / Taxi",
	"Radios, ATIS, actions and the ATC log": "Funk, ATIS, Aktionen und ATC-Log",
	"Frequencies of departure and destination": "Frequenzen von Start- und Zielflughafen",
	"Map with your position and the SimBrief route": "Karte mit deiner Position und der SimBrief-Route",
	"Airport map with your taxi route": "Flughafenkarte mit deinem Rollweg",
	"SimBrief briefing, flight times, stopwatch, notes and your recorded flights": "SimBrief-Briefing, Flugzeiten, Stoppuhr, Notizen und deine aufgezeichneten Fl\u00fcge",
	"MAP, TAXI and the whole app on your phone, tablet or browser (BATCtoEFB Link)": "KARTE, TAXI und die ganze App auf Handy, Tablet oder im Browser (BATCtoEFB Link)",
	"Settings": "Einstellungen", "QUIT FLIGHT": "FLUG BEENDEN", "Quit to main menu": "Zur\u00fcck ins Hauptmen\u00fc",
	"Connected": "Verbunden", "Connected - main menu": "Verbunden - Hauptmen\u00fc", "Not connected - start the BeyondATC app": "Nicht verbunden - starte die BeyondATC-App",
	"Not connected to BATCtoEFB Link - is it running on the sim PC?": "Keine Verbindung zu BATCtoEFB Link - l\u00e4uft er auf dem Sim-PC?",
	"Connecting...": "Verbinde ...", "BeyondATC loading": "BeyondATC l\u00e4dt", "Live": "Live", "Disconnected": "Getrennt",
	"SCREEN OFF": "BILDSCHIRM AUS", "SCREEN (https only)": "BILDSCHIRM (nur https)", "SCREEN ON": "BILDSCHIRM AN", "FULL SCREEN": "VOLLBILD", "RECONNECT": "NEU VERBINDEN",
	"Full screen on or off": "Vollbild an oder aus", "Keep the screen of this device on while the page is open (https only)": "Bildschirm dieses Ger\u00e4ts anlassen, solange die Seite offen ist (nur https)",
	"Connect this device again (the device connected longest is sent off if two are connected)": "Dieses Ger\u00e4t neu verbinden (sind schon zwei verbunden, fliegt das am l\u00e4ngsten verbundene raus)",
	"Another device connected (at most 3 at a time).": "Ein anderes Ger\u00e4t hat sich verbunden (h\u00f6chstens 3 gleichzeitig).",
	"BATCtoEFB Link closed the connection.": "BATCtoEFB Link hat die Verbindung beendet.",
	// state
	"BeyondATC not connected": "BeyondATC nicht verbunden", "Start the BeyondATC app on the sim PC. This page connects by itself.": "Starte die BeyondATC-App auf dem Sim-PC. Diese Seite verbindet sich von selbst.",
	"Start the BeyondATC app on this PC. The tablet connects by itself.": "Starte die BeyondATC-App auf diesem PC. Das Tablet verbindet sich von selbst.",
	"Waiting for BATCtoEFB Link on the sim PC ...": "Warte auf BATCtoEFB Link auf dem Sim-PC ...",
	"Good to know": "Gut zu wissen", "BeyondATC main menu": "BeyondATC-Hauptmen\u00fc", "Log into BeyondATC to start a flight.": "Melde dich bei BeyondATC an, um einen Flug zu starten.",
	"Start a flight": "Flug starten", "Loading Flight...": "Flug wird geladen ...", "Starting Turnaround...": "Turnaround startet ...",
	"Flight complete. A turnaround prepares the next leg.": "Flug beendet. Ein Turnaround bereitet die n\u00e4chste Strecke vor.",
	"START TURNAROUND": "TURNAROUND STARTEN", "Start the next leg from here (BeyondATC turnaround)": "Die n\u00e4chste Strecke von hier starten (BeyondATC-Turnaround)",
	"Keep flying": "Weiterfliegen", "Yes": "Ja", "No": "Nein",
	"Return to the BeyondATC main menu? Your current flight will end.": "Zur\u00fcck ins BeyondATC-Hauptmen\u00fc? Dein aktueller Flug endet.",
	"End the flight: BeyondATC goes back to its main menu": "Flug beenden: BeyondATC geht zur\u00fcck ins Hauptmen\u00fc",
	// ATC page
	"Actions": "Aktionen", "No actions": "Keine Aktionen", "ATC log": "ATC-Log", "No messages to show": "Keine Meldungen",
	"Scroll the ATC log up": "ATC-Log nach oben", "Scroll the ATC log down": "ATC-Log nach unten",
	"Your callsign": "Dein Rufzeichen", "Callsign": "Rufzeichen", "No Station Tuned": "Keine Station gerastet",
	"Show the whole ATIS": "Ganze ATIS zeigen", "Show less": "Weniger zeigen", "ATIS information letter": "ATIS-Kennbuchstabe",
	"Auto Respond": "Auto-Antwort", "Auto Tune Radio": "Funk auto rasten", "Your co-pilot answers ATC": "Dein Copilot antwortet ATC",
	"Your co-pilot tunes the radio on handoffs": "Dein Copilot rastet bei \u00dcbergaben die Frequenz",
	"Allow your co-pilot to respond to ATC": "Copilot darf ATC antworten", "Allow your co-pilot to tune the radio on frequency handoffs": "Copilot darf bei \u00dcbergaben die Frequenz rasten",
	"Not connected to BeyondATC.": "Nicht mit BeyondATC verbunden.", "The actions have changed - try again.": "Die Aktionen haben sich ge\u00e4ndert - bitte nochmal.",
	"Muted": "Stumm", "Monitor Only": "Nur h\u00f6ren", "Monitor & Transmit": "H\u00f6ren & senden",
	// FREQ page
	"Frequencies": "Frequenzen", "Tune COM1": "COM1 rasten", "Tune COM2": "COM2 rasten", "No frequencies at this airport": "Keine Frequenzen an diesem Platz",
	"No frequencies to show": "Keine Frequenzen", "Frequencies of the departure airport": "Frequenzen des Startflughafens", "Frequencies of the destination airport": "Frequenzen des Zielflughafens",
	"Ask BeyondATC for the frequencies again": "BeyondATC nochmal nach den Frequenzen fragen", "Frequencies requested": "Frequenzen angefragt",
	"Runways of this station": "Pisten dieser Station",
	// SETUP
	"This tablet app": "Diese Tablet-App", "Text size": "Textgr\u00f6\u00dfe", "Text size of this app": "Textgr\u00f6\u00dfe dieser App", "Language": "Sprache",
	"Language of this app (BeyondATC's own texts stay English)": "Sprache dieser App (die Texte von BeyondATC bleiben englisch)",
	"BeyondATC settings": "BeyondATC-Einstellungen", "Waiting for the settings from BeyondATC...": "Warte auf die Einstellungen von BeyondATC ...",
	"The settings appear here when BeyondATC is connected.": "Die Einstellungen erscheinen hier, sobald BeyondATC verbunden ist.",
	"Options": "Optionen", "Audio": "Audio", "Traffic": "Verkehr", "Choose from the list": "Aus der Liste w\u00e4hlen", "Not available now": "Gerade nicht verf\u00fcgbar",
	"Play voice sample": "Stimmprobe abspielen", "Playing voice sample": "Stimmprobe l\u00e4uft", "Close the list, nothing changed": "Liste schlie\u00dfen, nichts ge\u00e4ndert",
	"Off - tap to switch it on": "Aus - antippen zum Einschalten", "On - tap to switch it off": "An - antippen zum Ausschalten",
	"BeyondATC sent no choices for this setting.": "BeyondATC hat f\u00fcr diese Einstellung keine Auswahl geschickt.",
	"SIMBRIEF PILOT ID OR USERNAME": "SIMBRIEF PILOT-ID ODER BENUTZERNAME", "SimBrief - route for the MAP page": "SimBrief - Route f\u00fcr die KARTE",
	"Enter your SimBrief Pilot ID first.": "Gib zuerst deine SimBrief-Pilot-ID ein.",
	"The SimBrief Pilot ID is set in BATCtoEFB Link > Settings on the sim PC.": "Die SimBrief-Pilot-ID stellst du im BATCtoEFB Link > Settings auf dem Sim-PC ein.",
	"DISCONNECT ALL": "ALLE TRENNEN", "Disconnect all phones, tablets and browsers from BATCtoEFB Link": "Alle Handys, Tablets und Browser von BATCtoEFB Link trennen",
	// MAP controls
	"Plane": "Flugzeug", "Route": "Route", "Follow the aircraft": "Dem Flugzeug folgen", "Show the whole route": "Die ganze Route zeigen",
	"Zoom in (or mouse wheel over the map)": "Hineinzoomen (oder Mausrad \u00fcber der Karte)", "Zoom out (or mouse wheel over the map)": "Herauszoomen (oder Mausrad \u00fcber der Karte)",
	"Track up: the map turns with your track (PLANE mode). Off: north up": "Track up: die Karte dreht sich mit deinem Kurs (FLUGZEUG). Aus: Norden oben",
	"Load your latest SimBrief flight plan": "Deinen neuesten SimBrief-Flugplan laden", "Load your latest SimBrief flight plan again": "Deinen neuesten SimBrief-Flugplan neu laden",
	"Open SETUP to enter your SimBrief Pilot ID": "SETUP \u00f6ffnen und die SimBrief-Pilot-ID eingeben",
	"Enter your SimBrief Pilot ID on SETUP to see the route.": "Gib auf SETUP deine SimBrief-Pilot-ID ein, um die Route zu sehen.",
	"Loading from SimBrief...": "Lade von SimBrief ...", "No SimBrief plan loaded.": "Kein SimBrief-Plan geladen.",
	"SHOW": "ZEIGEN", "Trail": "Spur", "Plan": "Plan", "Places": "Orte", "Profile": "Profil",
	"Your flown track": "Deine geflogene Spur", "Distance and time to the top of descent": "Entfernung und Zeit bis zum Sinkflugbeginn",
	"The ATC station you are talking to (COM1 / COM2)": "Die ATC-Station, mit der du sprichst (COM1 / COM2)",
	"Planned level and time at the waypoints; early or late at the next one": "Geplante H\u00f6he und Zeit an den Wegpunkten; fr\u00fch oder sp\u00e4t am n\u00e4chsten",
	"Cities and big airports": "St\u00e4dte und gro\u00dfe Flugh\u00e4fen", "Weather at departure, destination and alternate (VATSIM METAR)": "Wetter an Start, Ziel und Ausweichflughafen (VATSIM-METAR)",
	"Vertical profile of the route under the map": "H\u00f6henprofil der Route unter der Karte",
	"BeyondATC traffic with callsign and route: pink in the sim, purple radio only (without BeyondATC: the AI aircraft of the sim)": "BeyondATC-Verkehr mit Rufzeichen und Route: pink in der Sim, lila nur im Funk (ohne BeyondATC: die KI-Flugzeuge der Sim)",
	"No position yet. The map shows your aircraft when the sim runs, and the route once a SimBrief plan is loaded.": "Noch keine Position. Die Karte zeigt dein Flugzeug, sobald die Sim l\u00e4uft, und die Route, sobald ein SimBrief-Plan geladen ist.",
	"No aircraft position (not in the sim)": "Keine Flugzeugposition (nicht in der Sim)", "No traffic data": "Keine Verkehrsdaten",
	"IN SIM": "IN SIM", "RADIO ONLY": "NUR FUNK", "ON GROUND": "AM BODEN", "&gt;1000 FT BELOW": "&gt;1000 FT DARUNTER", "&lt;1000 FT": "&lt;1000 FT", "&lt;100 FT / ABOVE": "&lt;100 FT / DAR\u00dcBER",
	"TERRAIN AHEAD": "GEL\u00c4NDE VORAUS", "TERRAIN 10 NM": "GEL\u00c4NDE 10 NM", "passed": "vorbei", "loading": "l\u00e4dt", "no METAR": "kein METAR",
	"ALT / VS": "H\u00d6HE / VS", "HDG / TRK": "HDG / TRK", "WIND / HEAD-X": "WIND / GEGEN-QUER", "NEXT WPT": "N\u00c4CHSTER WPT", "DEST / DTG": "ZIEL / REST",
	"ETE / ETA": "ETE / ETA", "FUEL / AT DEST": "KRAFTSTOFF / AM ZIEL",
	// FILTER column
	"FILTER": "FILTER", "CHART": "KARTE", "VFR": "VFR", "Terrain": "Gel\u00e4nde", "IFR HI": "IFR HI", "IFR LO": "IFR LO", "DETAIL": "DETAIL",
	"LOW": "WENIG", "NORM": "NORMAL", "HIGH": "VIEL", "OBSTACLES": "HINDERNISSE", "AIRPORTS": "FLUGPL\u00c4TZE", "WEATHER": "WETTER", "TOOLS": "WERKZEUGE", "MAP": "KARTE",
	"Chart overlay": "Kartenauflage", "Height colours": "H\u00f6henfarben", "Relief": "Relief",
	"Airways": "Airways", "Airway names": "Airway-Namen", "Fixes": "Fixes", "Fix names": "Fix-Namen",
	"Obstacles": "Hindernisse", "Wind turbines": "Windr\u00e4der", "Power lines": "Stromleitungen", "Cable cars": "Seilbahnen", "Masts / towers": "Masten / T\u00fcrme",
	"Airports": "Flugpl\u00e4tze", "Heliports / helipads": "Heliports / Helipads", "METAR dots": "METAR-Punkte", "Rain radar": "Regenradar", "Wind": "Wind",
	"Tap info / measure": "Antippen / messen", "Nearest": "N\u00e4chste", "with heliports": "mit Heliports", "Glide range": "Gleitbereich",
	"Traffic alert": "Verkehrswarnung", "Traffic list": "Verkehrsliste", "Waypoint names": "Wegpunkt-Namen",
	"open flightmaps: airspaces, airfields, frequencies, reporting points (off: the terrain map only)": "open flightmaps: Luftr\u00e4ume, Flugpl\u00e4tze, Frequenzen, Meldepunkte (aus: nur die Gel\u00e4ndekarte)",
	"Terrain tinted by height like a paper chart (off: plain land)": "Gel\u00e4nde nach H\u00f6he eingef\u00e4rbt wie auf der Papierkarte (aus: einfarbig)",
	"Hill shading (VFR and TERRAIN)": "Schummerung (VFR und GEL\u00c4NDE)",
	"VFR chart: less detail, bigger text (one zoom level coarser)": "VFR-Karte: weniger Details, gr\u00f6\u00dfere Schrift (eine Zoomstufe gr\u00f6ber)",
	"VFR chart: normal detail for the range": "VFR-Karte: normale Details f\u00fcr den Bereich",
	"VFR chart: more detail, smaller text (one zoom level finer)": "VFR-Karte: mehr Details, kleinere Schrift (eine Zoomstufe feiner)",
	"Airway lines": "Airway-Linien", "Airway name and minimum altitude in boxes": "Airway-Name und Mindesth\u00f6he in K\u00e4stchen",
	"VORs with ident and frequency": "VORs mit Kennung und Frequenz", "NDBs with ident and frequency (IFR LO)": "NDBs mit Kennung und Frequenz (IFR LO)",
	"Waypoints on the airways (triangles)": "Wegpunkte auf den Airways (Dreiecke)", "Names of the waypoints when zoomed in": "Namen der Wegpunkte beim Hineinzoomen",
	"Your SimBrief route in magenta with its waypoints": "Deine SimBrief-Route in Magenta mit ihren Wegpunkten", "Names of the waypoints of your route": "Namen der Wegpunkte deiner Route",
	"Wind turbines (OpenStreetMap, BAZL): 150 m when the height is not known": "Windr\u00e4der (OpenStreetMap, BAZL): 150 m, wenn die H\u00f6he nicht bekannt ist",
	"High voltage lines and railway wires - height by voltage when not known": "Hochspannungsleitungen und Bahnoberleitungen - H\u00f6he nach Spannung, wenn nicht bekannt",
	"Cable cars, gondolas, chair lifts, goods ropes - deadly in the valleys": "Seilbahnen, Gondeln, Sessellifte, Materialseile - t\u00f6dlich in den T\u00e4lern",
	"Masts, towers, chimneys, cranes, buildings (30 m and higher; far out only 100 m and higher)": "Masten, T\u00fcrme, Schornsteine, Kr\u00e4ne, Geb\u00e4ude (ab 30 m; weit herausgezoomt erst ab 100 m)",
	"Obstacles coloured against your altitude like TERRAIN: grey more than 1000 ft below you, yellow within 1000 ft, red within 100 ft or higher - 40 NM range or less (lines 25 NM)": "Hindernisse nach deiner H\u00f6he gef\u00e4rbt wie GEL\u00c4NDE: grau mehr als 1000 ft unter dir, gelb innerhalb 1000 ft, rot innerhalb 100 ft oder h\u00f6her - bis 40 NM (Leitungen 25 NM)",
	"Airports of the sim: filled ring = hard runway, the line = the longest runway; runways to scale when close": "Flugpl\u00e4tze der Sim: gef\u00fcllter Ring = feste Piste, die Linie = l\u00e4ngste Piste; nah herangezoomt die Pisten ma\u00dfst\u00e4blich",
	"Heliports of the sim (H in a ring), helipads at airports when close": "Heliports der Sim (H im Ring), nah herangezoomt die Helipads an Flugpl\u00e4tzen",
	"Real-world METAR at the airports: green VFR, blue MVFR, red IFR, magenta LIFR (aviationweather.gov) - the sim's weather is the same only with live weather": "Echte METARs an den Flugpl\u00e4tzen: gr\u00fcn VFR, blau MVFR, rot IFR, magenta LIFR (aviationweather.gov) - das Wetter der Sim ist nur mit Live-Wetter dasselbe",
	"Real-world rain radar (RainViewer), the newest picture (every 10 minutes)": "Echtes Regenradar (RainViewer), das neueste Bild (alle 10 Minuten)",
	"The wind of the sim, bottom right of the map": "Der Wind der Sim, unten rechts auf der Karte",
	"Tap the map: the airport (runways, frequencies, METAR), heliport or obstacle there, or a place - with the line, bearing, distance and time from you": "Karte antippen: Flugplatz (Pisten, Frequenzen, METAR), Heliport oder Hindernis dort, oder ein Ort - mit Linie, Kurs, Entfernung und Zeit von dir",
	"The nearest airports, tap one for the line and the info; a tick: within your glide range": "Die n\u00e4chsten Flugpl\u00e4tze, antippen f\u00fcr Linie und Infos; ein Haken: im Gleitbereich",
	"How far you glide at the glide ratio, with the wind, staying 500 ft above the terrain": "Wie weit du mit der Gleitzahl kommst, mit Wind, 500 ft \u00fcber dem Gel\u00e4nde",
	"TRAFFIC when an aircraft in the sim is within 3 NM and 1000 ft (close: 1.5 NM and 600 ft)": "TRAFFIC, wenn ein Flugzeug in der Sim innerhalb 3 NM und 1000 ft ist (nah: 1,5 NM und 600 ft)",
	"The traffic around you, nearest first, with the height difference": "Der Verkehr um dich, der n\u00e4chste zuerst, mit H\u00f6henunterschied",
	"NEAREST also lists heliports (helicopters)": "N\u00c4CHSTE zeigt auch Heliports (Hubschrauber)", "NEAREST: every runway": "N\u00c4CHSTE: jede Pistenl\u00e4nge",
	"Worse glide (a steeper descent)": "Schlechteres Gleiten (steiler)", "Better glide (glider: 30 - 40, light aircraft about 10, airliner about 15 - 18)": "Besseres Gleiten (Segelflug 30 - 40, Kleinflugzeug etwa 10, Verkehrsflugzeug etwa 15 - 18)",
	"Everything is switched off - use the buttons above.": "Alles ist ausgeschaltet - nutze die Kn\u00f6pfe oben.",
	// map tools
	"NEAREST": "N\u00c4CHSTE", "TRAFFIC": "VERKEHR", "No traffic": "Kein Verkehr", "No position": "Keine Position", "Reading the airports from the sim ...": "Lese die Flugpl\u00e4tze aus der Sim ...",
	"Within your glide range": "Im Gleitbereich", "Close (and the line)": "Schlie\u00dfen (mit der Linie)", "Place": "Ort", "Obstacle": "Hindernis",
	"Wind turbine": "Windrad", "Mast": "Mast", "Tower": "Turm", "Chimney": "Schornstein", "Crane": "Kran", "Building": "Geb\u00e4ude", "Bridge": "Br\u00fccke",
	"1 helipad": "1 Helipad", "(estimated)": "(gesch\u00e4tzt)", "(ground + height)": "(Boden + H\u00f6he)", "(soft)": "(weich)",
	"Obstacles: OpenStreetMap contributors (ODbL), BAZL": "Hindernisse: OpenStreetMap-Mitwirkende (ODbL), BAZL",
	"IFR: navigation data of the simulator": "IFR: Navigationsdaten der Sim", "IFR: zoom in": "IFR: hineinzoomen",
	// BRIEF page
	"Flight": "Flug", "Times": "Zeiten", "Stopwatch": "Stoppuhr", "Notes": "Notizen", "Log": "Flugbuch",
	"The SimBrief plan: route, levels, times, fuel, weights, weather": "Der SimBrief-Plan: Route, H\u00f6hen, Zeiten, Kraftstoff, Gewichte, Wetter",
	"Block off, take-off, landing, block on - seen in the sim": "Off-Block, Start, Landung, On-Block - aus der Sim",
	"Stopwatch with laps and a countdown": "Stoppuhr mit Zwischenzeiten und Countdown", "A notepad for clearance, ATIS, QNH ... (kept on this device)": "Notizblock f\u00fcr Freigabe, ATIS, QNH ... (bleibt auf diesem Ger\u00e4t)",
	"Your recorded flights: GPX / KML for other programs, replay on the map": "Deine aufgezeichneten Fl\u00fcge: GPX / KML f\u00fcr andere Programme, Wiedergabe auf der Karte",
	"FLIGHT": "FLUG", "TIMES": "ZEITEN", "STOPWATCH": "STOPPUHR", "NOTES": "NOTIZEN", "LOG": "FLUGBUCH", "PLAN": "PLAN", "TIMES (PLAN)": "ZEITEN (PLAN)", "FUEL": "KRAFTSTOFF", "WEIGHTS": "GEWICHTE",
	"WEATHER (SIMBRIEF)": "WETTER (SIMBRIEF)", "COUNTDOWN": "COUNTDOWN", "LOAD SIMBRIEF": "SIMBRIEF LADEN", "RELOAD": "NEU LADEN", "LOAD": "LADEN",
	"Cruise": "Reiseflug", "Cost index": "Cost Index", "Distance": "Entfernung", "Avg wind": "Mittl. Wind", "Dep runway": "Startpiste", "Arr runway": "Landepiste",
	"Alternate": "Ausweichflughafen", "Out": "Out", "Off": "Off", "On": "On", "In": "In", "Enroute": "Flugzeit", "Endurance": "Reichweite",
	"Ramp": "Rampe", "Trip": "Trip", "Contingency": "Reserve (Contingency)", "Reserve": "Reserve", "Extra": "Extra", "Min take-off": "Min. Start", "Take-off": "Start", "Landing": "Landung",
	"Passengers": "Passagiere", "Payload": "Zuladung", "Block off": "Off-Block", "Block on": "On-Block", "Block time": "Blockzeit", "Air time": "Flugzeit",
	"Seen in the sim while this page is open (UTC of the sim).": "Aus der Sim, solange die Seite offen ist (UTC der Sim).",
	"Start the times again": "Zeiten neu beginnen", "RESET": "ZUR\u00dcCK", "START": "START", "STOP": "STOPP", "LAP": "ZWISCHENZEIT", "CLEAR": "L\u00d6SCHEN", "REFRESH": "AKTUALISIEREN", "OFF": "AUS",
	"Start the stopwatch": "Stoppuhr starten", "Stop the stopwatch": "Stoppuhr anhalten", "Note the time (lap)": "Zwischenzeit merken", "Stopwatch back to zero": "Stoppuhr auf null",
	"Stop the countdown": "Countdown beenden", "Clear the notepad": "Notizblock leeren", "Read the list again": "Liste neu lesen",
	"Clearance, ATIS, QNH, squawk, taxi ...": "Freigabe, ATIS, QNH, Squawk, Taxi ...",
	"No flights recorded yet. BATCtoEFB Link records every flight by itself.": "Noch keine Fl\u00fcge aufgezeichnet. BATCtoEFB Link zeichnet jeden Flug selbst auf.",
	"Loading ...": "Lade ...", "Download the track as GPX (LittleNavMap, Garmin, ...)": "Spur als GPX laden (LittleNavMap, Garmin, ...)",
	"Download the track as KML (Google Earth, 3D)": "Spur als KML laden (Google Earth, 3D)", "Replay this flight on the map": "Diesen Flug auf der Karte abspielen",
	"REPLAY": "WIEDERGABE", "PLAY": "ABSPIELEN", "PAUSE": "PAUSE", "CLOSE": "SCHLIESSEN", "Play": "Abspielen", "Pause": "Pause",
	"End the replay: back to the live aircraft": "Wiedergabe beenden: zur\u00fcck zum Live-Flugzeug", "This flight cannot be read.": "Dieser Flug l\u00e4sst sich nicht lesen.",
	// TAXI page
	"ROUTE": "ROUTE", "NAMES": "NAMEN", "HOLD SHORT": "HALTEPUNKTE", "GATES": "GATES", "YOU": "DU", "AI TRAFFIC": "KI-VERKEHR", "PARKED": "GEPARKT",
	"Your taxi route, worked out from the taxi clearance of BeyondATC": "Dein Rollweg, ermittelt aus der Rollfreigabe von BeyondATC", "Names of the taxiways": "Namen der Rollwege",
	"Hold short lines in front of the runways": "Haltelinien vor den Pisten", "Aircraft of BeyondATC on the ground, parked and taxiing": "BeyondATC-Flugzeuge am Boden, geparkt und rollend",
	"Parking spots and their lanes": "Parkpositionen und ihre Zufahrten", "Show the whole airport": "Den ganzen Flughafen zeigen",
	"Show the whole taxi route (drag the map to move it by hand)": "Den ganzen Rollweg zeigen (Karte ziehen zum Verschieben)",
	"Load the airport layout from the sim again": "Den Flughafenplan neu aus der Sim laden", "Loading the airport layout from the sim...": "Lade den Flughafenplan aus der Sim ...",
	"Route: worked out by the app from the ATC taxi clearance": "Route: von der App aus der ATC-Rollfreigabe ermittelt",
	"No taxi clearance yet - request taxi on the ATC page. The route appears here with the clearance.": "Noch keine Rollfreigabe - frag auf der ATC-Seite nach Taxi. Die Route erscheint hier mit der Freigabe.",
	"No route found for this clearance in the sim layout": "F\u00fcr diese Freigabe keine Route im Flughafenplan der Sim gefunden",
	"Moved by hand - ROUTE, PLANE or ALL to go back": "Von Hand verschoben - ROUTE, FLUGZEUG oder ALLES zum Zur\u00fcckkehren",
	"No aircraft position": "Keine Flugzeugposition", "TAXI TO": "ROLLEN ZU", "TAXI VIA": "\u00dcBER", "TO HOLD": "BIS HALTEPUNKT",
};

// texts with numbers or names: [pattern, German] (in this order, the first that fits)
var PATTERNS = [
	[/^VFR chart: overview above (\d+) NM$/, "VFR-Karte: \u00dcbersicht \u00fcber $1 NM"],
	[/^VFR chart: zoom in \((\d+) NM or less\)$/, "VFR-Karte: hineinzoomen ($1 NM oder weniger)"],
	[/^Obstacles: (\d+) NM range or less$/, "Hindernisse: bis $1 NM"],
	[/^Obstacles: loading \((\d+)\)$/, "Hindernisse: l\u00e4dt ($1)"],
	[/^Airports: reading them from the sim \((\d+)\)$/, "Flugpl\u00e4tze: lese sie aus der Sim ($1)"],
	[/^IFR: reading the navigation data from the sim \((\d+)\)$/, "IFR: lese die Navigationsdaten aus der Sim ($1)"],
	[/^IFR (HI|LO): (\d+) NM range or less$/, "IFR $1: bis $2 NM"],
	[/^Radar (\d+) min old$/, "Radar $1 min alt"],
	[/^Up to (\d+) NM as chosen, above: overview$/, "Bis $1 NM wie gew\u00e4hlt, dar\u00fcber \u00dcbersicht"],
	[/^Elevation (.+) ft$/, "Platzh\u00f6he $1 ft"],
	[/^(\d+) helipads$/, "$1 Helipads"],
	[/^Height (\d+) ft( \(estimated\))?$/, function (m, a, b) { return "H\u00f6he " + a + " ft" + (b ? " (gesch\u00e4tzt)" : ""); }],
	[/^Top (.+) ft( \(ground \+ height\))?$/, function (m, a, b) { return "Spitze " + a + " ft" + (b ? " (Boden + H\u00f6he)" : ""); }],
	[/^(.+) ft below you$/, "$1 ft unter dir"], [/^(.+) ft ABOVE you$/, "$1 ft \u00dcBER dir"],
	[/^Ground (.+) ft$/, "Boden $1 ft"],
	[/^RWY (\S+) - (.+) ft \(soft\)$/, "RWY $1 - $2 ft (weich)"],
	[/^Tune COM1 to (.+)$/, "COM1 rasten auf $1"],
	[/^Wind of the sim: from (\d+)\u00b0 at (\d+) kt$/, "Wind der Sim: aus $1\u00b0 mit $2 kt"],
	[/^Countdown (\d+) min \(a holding leg, a timed approach \.\.\.\)$/, "Countdown $1 min (Warteschleife, gestoppter Anflug ...)"],
	[/^Countdown (\d+) min: time is up$/, "Countdown $1 min: Zeit ist um"],
	[/^(\d) MIN$/, "$1 MIN"],
	[/^Speed x(\d+)$/, "Tempo x$1"], [/^Jump to (\d+) %$/, "Springe zu $1 %"],
	[/^NEAREST: runways of (\d+) ft and longer$/, "N\u00c4CHSTE: Pisten ab $1 ft"],
	[/^(.+) - RWY (\S+) (.+) ft( soft)? - show the line and the info$/, function (m, n, r, l, s) { return n + " - RWY " + r + " " + l + " ft" + (s ? " weich" : "") + " - Linie und Infos zeigen"; }],
	[/^(.+) - heliport - show the line and the info$/, "$1 - Heliport - Linie und Infos zeigen"],
	[/^(Hide|Show) the FILTER column: what the map shows \(chart, VFR detail, IFR, route, traffic \.\.\.\)$/, function (m, a) { return "FILTER-Spalte " + (a === "Hide" ? "ausblenden" : "einblenden") + ": was die Karte zeigt (Karte, VFR-Detail, IFR, Route, Verkehr ...)"; }],
	[/^(.+) - one chart at a time$/, function (m, a) { return tr(a) + " - immer nur eine Karte"; }],
	[/^Say it to ATC: (.+)$/, "Zu ATC sagen: $1"],
	[/^Answer BeyondATC: (.+)$/, "BeyondATC antworten: $1"],
	[/^Choose: (.+)$/, "W\u00e4hlen: $1"],
	[/^BATCtoEFB Link is looking for BeyondATC on (.+) \(every 2 seconds\)$/, "BATCtoEFB Link sucht BeyondATC auf $1 (alle 2 Sekunden)"],
	[/^Looking for BeyondATC on (.+)$/, "Suche BeyondATC auf $1"],
	[/^Connected - (.+)$/, "Verbunden - $1"],
	[/^SimBrief plan (\S+) - (\S+) is not the BeyondATC flight (\S+) - (\S+)\. Reload it\?$/, "SimBrief-Plan $1 - $2 ist nicht der BeyondATC-Flug $3 - $4. Neu laden?"],
	[/^SimBrief plan loaded: (.+)$/, "SimBrief-Plan geladen: $1"],
	[/^Traffic - (\d+) aircraft$/, "Verkehr - $1 Flugzeuge"],
	[/^(.+) - (\d+) aircraft$/, function (m, a, n) { return tr(a) + " - " + n + " Flugzeuge"; }],
];

function tr(s) {
	if (!s) return s;
	var lead = s.match(/^\s*/)[0], tail = s.match(/\s*$/)[0], t = s.trim();
	if (!t) return s;
	if (Object.prototype.hasOwnProperty.call(DE, t)) return lead + DE[t] + tail;
	for (var i = 0; i < PATTERNS.length; i++) {
		if (PATTERNS[i][0].test(t)) return lead + t.replace(PATTERNS[i][0], PATTERNS[i][1]) + tail;
	}
	return s;
}

// the finished HTML of a region in German (attributes data-tip / placeholder and the texts)
export function translateHtml(html) {
	if (!html) return html;
	return html.replace(/(data-tip="|placeholder=")([^"]*)"/g, function (m, a, t) { return a + tr(t) + '"'; })
		.replace(/>([^<>]+)</g, function (m, t) { return ">" + tr(t) + "<"; });
}

export function translateText(s) { return tr(s); }

// regions not translated: the maps (big drawings, names of places) and BeyondATC's ATC log
export var NO_TRANSLATE = { log: 1, mapbg: 1, maprt: 1, maptr: 1, maptf: 1, mapfg: 1, taxibg: 1, taxitf: 1, taxifg: 1 };
