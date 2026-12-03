# BATCtoEFB - BeyondATC on the EFB

BATCtoEFB puts [BeyondATC](https://www.beyondatc.com) on the EFB tablet of Microsoft Flight Simulator 2024: ATC log, actions, radios, ATIS, frequencies and settings - everything the BeyondATC toolbar panel offers, without the toolbar window on your screen or in VR.

**BATCtoEFB Link** (optional, in the same package) is a small Windows program that puts the whole app - plus a moving **MAP**, a **TAXI** map and a **BRIEF** page - on up to 3 phones, tablets or browsers on your home network. You can work BeyondATC from there.

BATCtoEFB is a free add-on. It is not made by BeyondATC; you need the BeyondATC app itself, running on the same PC.

![ATC page](shots/BATCtoEFB-1-atc.png)

## Download and install

Get the zip from the [Releases](../../releases) page, unzip it and copy the folder `kobiwaldi-batctoefb` into your Community folder. Details, BATCtoEFB Link and the changelog: [README - BATCtoEFB.txt](README%20-%20BATCtoEFB.txt).

## Requirements

- Microsoft Flight Simulator 2024
- The BeyondATC app on the same PC (toolbar protocol 3.1)
- For BATCtoEFB Link: Windows 10 / 11 (64-bit), devices on the same network as the sim PC

## Building from source

Needs Node.js, the .NET 10 SDK and the MSFS 2024 SDK (for `SimConnect.dll`).

```powershell
npm install
.\build.ps1
```

`build.ps1` runs the self-test (`node tools/test-core.js`), builds the EFB app and BATCtoEFB Link and puts the package into `build\kobiwaldi-batctoefb` and `release\BATCtoEFB-<version>`. Developer notes (German): [BUILD.md](BUILD.md), [PLAN-ADDON.md](PLAN-ADDON.md).

| Folder | What |
| --- | --- |
| `src/ui`, `src/efb` | the app (EFB tablet and device page share it) |
| `src/web` | the device page of BATCtoEFB Link |
| `link/` | BATCtoEFB Link (C#, .NET 10) |
| `tools/` | build scripts, self-test, preview with fake BeyondATC / fake Link |

Map data: [Natural Earth](https://www.naturalearthdata.com) (public domain); test airport sample from [OpenStreetMap](https://www.openstreetmap.org/copyright) (ODbL).
