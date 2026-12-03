// BATCtoEFB - BeyondATC as a tablet app for MSFS 2024. Icon: src/icons/batc-efb.svg.
//
// Shows src/ui/Batc.js (bundled in) inside the EFB. Built by
// tools/build-efb.js into kobiwaldi-batctoefb/html_ui/efb_ui/efb_apps/BATCtoEFB/.
//
// Boot mode HOT: the window is created when the EFB starts, so the connection
// to the BeyondATC app runs in the background (ATC log, prompts) even while the
// tablet shows another app. Rendering checks run only while the app is open.
//
// The app class name is the EFB's internal app name, so it must stay
// "BATCtoEFB" (no spaces) - esbuild keeps names.

import { App, AppBootMode, AppSuspendMode, AppView, Efb } from "@efb/efb-api";
import { FSComponent } from "@microsoft/msfs-sdk";
import { BatcUi } from "../ui/Batc.js";
import "../ui/page-link.js";      // the MAP / TAXI page with the QR code of BATCtoEFB Link (only while it runs)

/* global BASE_URL - defined by tools/build-efb.js */

class BatcView extends AppView {
	constructor(props) {
		super(props);
		this.hostRef = FSComponent.createRef();
		this.ui = null;
	}

	render() {
		return FSComponent.buildComponent("div", { class: "bx-efb", ref: this.hostRef },
			FSComponent.buildComponent("section", { class: "bx-host" }));
	}

	onAfterRender(node) {
		super.onAfterRender(node);
		this.ui = new BatcUi(this.hostRef.instance.querySelector(".bx-host"), { efb: true });
		this.ui.start();            // connection to BeyondATC (stays open in the background)
	}

	// screen updates only while the app is on screen
	onOpen() { if (this.ui) this.ui.show(true); }
	onResume() { if (this.ui) this.ui.show(true); }
	onPause() { if (this.ui) this.ui.show(false); }
	onClose() { if (this.ui) this.ui.show(false); }

	destroy() {
		if (this.ui) this.ui.stop();
		super.destroy();
	}
}

class BATCtoEFB extends App {
	constructor() {
		super();
		this.BootMode = AppBootMode.HOT;
		this.SuspendMode = AppSuspendMode.SLEEP;
	}

	get name() {
		return "BATCtoEFB";
	}

	get icon() {
		return BASE_URL + "/Assets/app-icon.svg";
	}

	async install() {
		Efb.loadCss(BASE_URL + "/BATCtoEFB.css");
	}

	// visible for every aircraft
	get compatibleAircraftModels() {
		return undefined;
	}

	render() {
		return FSComponent.buildComponent(BatcView, { bus: this.bus });
	}
}

Efb.use(BATCtoEFB);
