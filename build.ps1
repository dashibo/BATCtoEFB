# Builds the BATCtoEFB app and fills build\ with everything to ship:
#   build\kobiwaldi-batctoefb\     -> the Community package (EFB app; BATCtoEFB Link in Link\)
#   build\README - BATCtoEFB.txt
# and the same in release\BATCtoEFB-<version>\ - zip that folder for the upload.
# Intermediate files go to obj\. Store images: tools\make-shots.ps1.
#   .\build.ps1                      # SDK from $env:MSFS2024_SDK or C:\MSFS 2024 SDK
#   .\build.ps1 -Sdk "D:\MSFS 2024 SDK" -Version 0.1.1
# Needs the SDK Samples (efb_api), Node.js and Microsoft Edge (thumbnail).
param(
	[string]$Sdk = $(if ($env:MSFS2024_SDK) { $env:MSFS2024_SDK } else { 'C:\MSFS 2024 SDK' }),
	[string]$Version = '1.4.0'
)
$ErrorActionPreference = 'Stop'
$Sdk = $Sdk.TrimEnd('\')
$here = $PSScriptRoot
$package = Join-Path $here 'kobiwaldi-batctoefb'
$dist = Join-Path $here 'build'
$readme = Join-Path $here 'README - BATCtoEFB.txt'
# BATCtoEFB Link started from build\, release\ or the package keeps its .exe locked: stop before
# anything is deleted (else build\ would be left half replaced)
$busy = Get-Process BATCtoEFB-Link -ErrorAction SilentlyContinue | Where-Object { $_.Path -and $_.Path.StartsWith($here, [StringComparison]::OrdinalIgnoreCase) }
if ($busy) { throw "BATCtoEFB Link runs from $($busy[0].Path) - close it, then build again." }
New-Item -ItemType Directory -Force (Join-Path $here 'obj') | Out-Null

# Thumbnail from src\icons\batc-thumbnail.svg (the EFB icon is copied by build-efb.js)
& (Join-Path $here 'tools\make-thumbnail.ps1')

# PS 5.1: stderr of native tools counts as an error -> Continue around node
$ErrorActionPreference = 'Continue'
if (-not (Test-Path (Join-Path $here 'node_modules\esbuild'))) {
	Push-Location $here; npm install --no-fund --no-audit; Pop-Location
}
& node (Join-Path $here 'tools\test-core.js')
if ($LASTEXITCODE -ne 0) { throw "self-test failed ($LASTEXITCODE)" }

Write-Host "Building EFB app..."
$env:APP_VERSION = $Version
& node (Join-Path $here 'tools\build-efb.js') $Sdk
if ($LASTEXITCODE -ne 0) { throw "EFB build failed ($LASTEXITCODE)" }

$ErrorActionPreference = 'Stop'
# No sim module in the EFB package any more: MAP and TAXI live in BATCtoEFB Link, which reads
# the airport over SimConnect itself. A modules folder left from 1.1.0 / 1.3.0 goes.
$modules = Join-Path $package 'modules'
if (Test-Path $modules) { Remove-Item $modules -Recurse -Force -Confirm:$false }

# BATCtoEFB Link (optional Windows program) in <package>\Link, not part of layout.json:
# the .exe, SimConnect.dll, the autostart scripts and its short README (link\build.ps1 puts them
# there); build\ and release\ below get the same package, so EFB app and Link always match
Write-Host "Building BATCtoEFB Link..."
& (Join-Path $here 'link\build.ps1') -Version $Version -NoTest -Inner

& (Join-Path $here 'tools\make-layout.ps1') -Package $package -Version $Version

# build\: exactly what gets shipped - the package folder and the README
if (Test-Path $dist) { Remove-Item $dist -Recurse -Force -Confirm:$false }
New-Item -ItemType Directory -Force $dist | Out-Null
Copy-Item $package -Destination (Join-Path $dist 'kobiwaldi-batctoefb') -Recurse
Copy-Item $readme -Destination $dist

# release\BATCtoEFB-<version>\: the same, named for the upload - zip this folder
$rel = Join-Path $here ('release\BATCtoEFB-' + $Version)
if (Test-Path $rel) { Remove-Item $rel -Recurse -Force -Confirm:$false }
New-Item -ItemType Directory -Force $rel | Out-Null
Copy-Item (Join-Path $dist '*') -Destination $rel -Recurse
Write-Host "Done: version $Version"
Get-ChildItem $rel -Recurse -File | ForEach-Object { "  release\BATCtoEFB-$Version\" + $_.FullName.Substring($rel.Length + 1) }
