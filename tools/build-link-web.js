// Builds the device page of BATCtoEFB Link into link\web\ (embedded into the .exe):
//   index.html, app.js (src\web\link-app.js: the whole window with MAP and TAXI), app.css,
//   app.webmanifest and icon-*.png (home screen / browser tab), build.txt (the build id: the
//   Link sends it, a page of another build loads itself again)
//   node tools/build-link-web.js
"use strict";
const fs = require("fs");
const path = require("path");
const esbuild = require("esbuild");

const root = path.resolve(__dirname, "..");
const out = path.join(root, "link", "web");
const version = process.env.APP_VERSION || "link";
// new with every build: an open page notices that the Link was updated
const build = version + "-" + Date.now().toString(36);

fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });
esbuild.build({
	entryPoints: [path.join(root, "src", "web", "link-app.js")],
	outfile: path.join(out, "app.js"),
	bundle: true,
	format: "iife",
	target: "es2017",
	charset: "ascii",
	minify: true,
	logLevel: "warning",
	define: { APP_VERSION: JSON.stringify(version), LINK_BUILD: JSON.stringify(build) },
}).then(() => {
	const css = fs.readFileSync(path.join(root, "src", "ui", "Batc.css"), "utf8") + "\n" + fs.readFileSync(path.join(root, "src", "web", "link.css"), "utf8");
	fs.writeFileSync(path.join(out, "app.css"), css);
	fs.writeFileSync(path.join(out, "build.txt"), build);
	// the page, the web app manifest and the icons (made by tools\make-link-icon.ps1)
	for (const f of fs.readdirSync(path.join(root, "src", "web"))) {
		if (/^(index\.html|app\.webmanifest|icon-\d+\.png)$/.test(f)) fs.copyFileSync(path.join(root, "src", "web", f), path.join(out, f));
	}
	const kb = (f) => Math.round(fs.statSync(path.join(out, f)).size / 1024) + " KB";
	console.log("device page built: link\\web (app.js " + kb("app.js") + ", app.css " + kb("app.css") + ", build " + build + ")");
}).catch(() => process.exit(1));
