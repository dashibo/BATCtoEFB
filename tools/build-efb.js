// Builds the EFB app into kobiwaldi-batctoefb/html_ui/efb_ui/efb_apps/BATCtoEFB/.
//   node tools/build-efb.js [path\to\MSFS 2024 SDK]
// Needs: npm install (esbuild) in the project root, and the SDK Samples
// (Samples\DevmodeProjects\EFB\PackageSources\efb_api).
"use strict";
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
const sdk = process.argv[2] || process.env.MSFS2024_SDK || "C:\\MSFS 2024 SDK";
const efbApi = path.join(sdk, "Samples", "DevmodeProjects", "EFB", "PackageSources", "efb_api", "dist", "index.js");
const appDir = "BATCtoEFB";
const outDir = path.join(root, "kobiwaldi-batctoefb", "html_ui", "efb_ui", "efb_apps", appDir);
const baseUrl = "coui://html_ui/efb_ui/efb_apps/" + appDir;
const version = process.env.APP_VERSION || "1.0.0";

if (!fs.existsSync(efbApi)) {
	console.error("efb_api not found: " + efbApi + "\nInstall the SDK Samples (SDK Installer -> Samples).");
	process.exit(1);
}

// msfs-sdk is provided by the sim as the global "msfssdk"; efb_api is bundled in.
const simGlobals = {
	name: "sim-globals",
	setup(build) {
		build.onResolve({ filter: /^@microsoft\/msfs-sdk$/ }, () => ({ path: "msfssdk", namespace: "sim-global" }));
		build.onLoad({ filter: /.*/, namespace: "sim-global" }, () => ({ contents: "module.exports = msfssdk;", loader: "js" }));
		build.onResolve({ filter: /^@efb\/efb-api$/ }, () => ({ path: efbApi }));
	},
};

fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(path.join(outDir, "Assets"), { recursive: true });

esbuild.build({
	entryPoints: [path.join(root, "src", "efb", "BatcToEfb.js")],
	outfile: path.join(outDir, appDir + ".js"),
	bundle: true,
	keepNames: true,          // the class name is the EFB's internal app name
	format: "iife",
	target: "es2017",
	charset: "ascii",         // non-ASCII in strings becomes \u escapes
	logLevel: "warning",
	define: { BASE_URL: JSON.stringify(baseUrl), APP_VERSION: JSON.stringify(version) },
	plugins: [simGlobals],
}).then(() => {
	const css = fs.readFileSync(path.join(root, "src", "ui", "Batc.css"), "utf8") +
		"\n" + fs.readFileSync(path.join(root, "src", "efb", "efb.css"), "utf8");
	fs.writeFileSync(path.join(outDir, appDir + ".css"), css);
	fs.copyFileSync(path.join(root, "src", "icons", "batc-efb.svg"), path.join(outDir, "Assets", "app-icon.svg"));
	console.log("EFB app built: " + path.relative(root, outDir));
}).catch(() => process.exit(1));
