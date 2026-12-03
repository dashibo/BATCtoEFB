# Builds the airport module src\wasm\BatcAirport.cpp -> obj\wasm\BatcAirport.wasm
# with the clang / wasm-ld of the MSFS 2024 SDK (no Visual Studio needed).
# Usage: powershell -ExecutionPolicy Bypass -File tools\build-wasm.ps1 [-Sdk "C:\MSFS 2024 SDK"]
param([string]$Sdk = $(if ($env:MSFS2024_SDK) { $env:MSFS2024_SDK } else { 'C:\MSFS 2024 SDK' }))
$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$wasm = Join-Path $Sdk 'WASM'
$clang = Join-Path $wasm 'llvm\bin\clang-cl.exe'
$ld = Join-Path $wasm 'llvm\bin\wasm-ld.exe'
if (-not (Test-Path $clang)) { throw "MSFS 2024 SDK WASM tools not found: $clang" }
$sys = Join-Path $wasm 'wasi-sysroot'
$lib = Join-Path $sys 'lib\wasm32-wasi'
$out = Join-Path $root 'obj\wasm'
New-Item -ItemType Directory -Force $out | Out-Null
$obj = Join-Path $out 'BatcAirport.o'
$target = Join-Path $out 'BatcAirport.wasm'
if (Test-Path $target) { Remove-Item $target -Force }

$cflags = @('--driver-mode=g++', '--target=wasm32-unknown-wasi', '--sysroot', $sys,
	'-D_MSFS_WASM=1', '-D__wasi__', '-D_LIBCPP_HAS_NO_THREADS', '-D_LIBCPP_NO_EXCEPTIONS',
	'-D_STRING_H_CPLUSPLUS_98_CONFORMANCE_', '-D_WCHAR_H_CPLUSPLUS_98_CONFORMANCE_',
	'-mthread-model', 'single', '-fno-exceptions', '-fms-extensions', '-fvisibility=hidden', '-std=c++17', '-O2',
	'-ffunction-sections', '-fdata-sections',
	'-Wall', '-Wno-unused-parameter', '-Wno-unused-command-line-argument', '-Wno-ignored-attributes', '-Wno-macro-redefined',
	'-I', (Join-Path $wasm 'include'), '-I', (Join-Path $Sdk 'SimConnect SDK\include'),
	'-c', (Join-Path $root 'src\wasm\BatcAirport.cpp'), '-o', $obj)
& $clang @cflags
if ($LASTEXITCODE -ne 0) { throw 'compile failed' }

# exports like the SDK sample modules (memory functions the sim uses)
$lflags = @('--no-entry', '--allow-undefined', '-L', $lib, $obj, (Join-Path $wasm 'WasmVersions\MSFS_WasmVersions.a'),
	'-lc++', '-lc++abi', '-lc', (Join-Path $lib 'libclang_rt.builtins-wasm32.a'),
	'--export=module_init', '--export=module_deinit', '--export=__wasm_call_ctors', '--export=malloc', '--export=free', '--export=mallinfo',
	'--export=mchunkit_begin', '--export=mchunkit_next', '--export=get_pages_state', '--export=mark_decommit_pages',
	'--export-table', '--gc-sections', '--strip-debug', '-O2', '-o', $target)
& $ld @lflags
if ($LASTEXITCODE -ne 0) { throw 'link failed' }
Write-Host ("WASM module: " + $target + " (" + (Get-Item $target).Length + " bytes)")
