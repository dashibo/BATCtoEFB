// Preview entry: the real window, connected to the fake BeyondATC app
// (tools/preview/fake-batc.js, port 41718) or, with ?port=41716, to the real one.
import { BatcUi } from "../../src/ui/Batc.js";
import "../../src/ui/page-link.js";

window.addEventListener("load", function () {
	var m = /[?&]port=(\d+)/.exec(location.search);
	var port = m ? Number(m[1]) : 41718;
	// fake SimBrief plan with the fake app; the real SimBrief with the real BeyondATC
	var ui = new BatcUi(document.getElementById("efb"), { efb: true, port: port, visible: true,
		simbriefUrl: port === 41718 ? "/tools/preview/fake-ofp.json" : "",
		metarUrl: port === 41718 ? "/fake-metar/" : "",
		feedPort: port === 41718 ? 41719 : 41717 });
	ui.start();
	ui.show(true);      // like onOpen in the EFB: starts the 1 s tick (map, log return)
	window.batc = ui;
	window.fakePort = port;
	if (port !== 41718) {
		var label = document.querySelector(".label");
		label.textContent = "EFB app (tablet screen) - REAL BeyondATC app on port " + port + ": clicks act on it!";
		label.style.color = "#f0c890";
	}
});
