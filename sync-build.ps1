# sync-build.ps1 -- Sources\*.twin -> TbAi.twinproj -> win32+win64 DLLs -> installed.
# The .twinproj embeds its sources: editing Sources\*.twin alone changes nothing
# until `impexp import` puts them back into the project.
param(
    [string]$Arch = "both",
    [switch]$SkipInstall,
    [Alias("SkipBuild")]
    [switch]$SyncOnly,
    [string]$Ide = "",
    [string]$ScriptsDir = ""
)

$ErrorActionPreference = "Stop"
$repoRoot = $PSScriptRoot
$node = if (Test-Path -LiteralPath "D:\ProgramFiles\nodejs\node.exe") {
    "D:\ProgramFiles\nodejs\node.exe"
} else {
    $nodeCmd = Get-Command node -ErrorAction SilentlyContinue
    if ($nodeCmd) { $nodeCmd.Source } else { "" }
}
if (-not $node -or -not (Test-Path -LiteralPath $node -PathType Leaf)) {
    throw "Node.js executable not found (checked D:\ProgramFiles\nodejs\node.exe and PATH)."
}

$scripts = $ScriptsDir
if (-not $scripts) {
    foreach ($cand in @(
        "D:\tb\doc\scripts",
        (Join-Path $repoRoot ".scratch\tbdoc-harness-af163e\scripts"),
        "D:\Desktop\TbAi\.scratch\tbdoc-harness-af163e\scripts"
    )) {
        if (Test-Path -LiteralPath (Join-Path $cand "impexp.mjs") -PathType Leaf) {
            $scripts = $cand
            break
        }
    }
}
if (-not $scripts -or -not (Test-Path -LiteralPath (Join-Path $scripts "impexp.mjs") -PathType Leaf)) {
    throw "impexp.mjs not found (pass -ScriptsDir or check D:\tb\doc\scripts)."
}

$srcDir = Join-Path $repoRoot "TbAiAddin"
$proj = Join-Path $srcDir "TbAi.twinproj"
$sourcesDir = Join-Path $srcDir "Sources"
$settingsPath = Join-Path $srcDir "Settings"
$exp = Join-Path $env:TEMP "tbai-sync"
$addins = if ($env:APPDATA) {
    Join-Path $env:APPDATA "twinBASIC\addins"
} else {
    "C:\Users\Administrator\AppData\Roaming\twinBASIC\addins"
}

$ideExe = $Ide
if (-not $SyncOnly) {
    if (-not $ideExe) {
        $candidates = Get-ChildItem "D:\Desktop\twinBASIC_IDE_BETA_*\twinBASIC.exe" -ErrorAction SilentlyContinue |
            Sort-Object {
                if ($_.Directory.Name -match 'BETA_(\d+)$') { [int]$Matches[1] } else { 0 }
            } -Descending
        if ($candidates -and $candidates.Count -gt 0) {
            $ideExe = $candidates[0].FullName
        }
    }
    if (-not $ideExe -or -not (Test-Path -LiteralPath $ideExe -PathType Leaf)) {
        throw "No twinBASIC IDE executable found (pass -Ide or check D:\Desktop\twinBASIC_IDE_BETA_*)."
    }
    Write-Host "ide: $ideExe"
}

# 1. The project, exported into a folder that mirrors it exactly.
& $node (Join-Path $scripts "impexp.mjs") export $proj $exp --overwrite | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Export failed with exit code $LASTEXITCODE" }

# 1a. Generated mirrors must be regenerated before the copy below, and the
#     result must match the authored source line for line. The form bridge
#     (FormBridge.js -> mFormBridgeScript.twin) is authored as a .js file and
#     compiled from its .twin mirror: editing the .js alone silently ships the
#     OLD bridge (this happened twice: 0.4.11 and 0.4.12).
$gen = ""
foreach ($cand in @(
    (Join-Path $repoRoot ".scratch\theme-probe"),
    "D:\Desktop\TbAi\.scratch\theme-probe"
)) {
    if (Test-Path -LiteralPath $cand -PathType Container) {
        $gen = $cand
        break
    }
}
if ($gen) {
    & $node (Join-Path $gen "implement-form-030.mjs") --generate | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Form bridge mirror generation failed with exit code $LASTEXITCODE" }
    & $node (Join-Path $gen "implement-images-043.mjs") --generate | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Image normalizer mirror generation failed with exit code $LASTEXITCODE" }
    & $node (Join-Path $gen "audit-mirror-sync-0415.mjs") | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Generated mirrors are out of sync with their sources" }
    & $node (Join-Path $gen "check-embedded-044.mjs") | Out-Null
    if ($LASTEXITCODE -ne 0) { throw "Embedded mirror check failed" }
} else {
    Write-Host "WARNING: .scratch\theme-probe not found; skipping mirror regeneration and importing committed Sources\*.twin directly"
}

# 2. This folder's Sources, replaced by what was just edited.
$twinFiles = Get-ChildItem -LiteralPath $sourcesDir -Filter "*.twin" -File
if (-not $twinFiles -or $twinFiles.Count -eq 0) {
    throw "No .twin source files found in $sourcesDir"
}
$expSourcesDir = Join-Path $exp "Sources"
New-Item -ItemType Directory -Path $expSourcesDir -Force | Out-Null
$twinFiles | Copy-Item -Destination $expSourcesDir -Force

# 2a. Explicitly retire the old pane-layout modules from the exported container.
# Merely deleting Sources files would otherwise leave embedded stale copies.
foreach ($name in @('mPaneLayoutScript.twin', 'mPaneLayoutStore.twin')) {
    if (-not (Test-Path -LiteralPath (Join-Path $sourcesDir $name))) {
        $stale = Join-Path $expSourcesDir $name
        if (Test-Path -LiteralPath $stale) {
            if ((Split-Path -Parent $stale) -ne $expSourcesDir) { throw 'Unexpected retired source target' }
            Remove-Item -LiteralPath $stale
        }
    }
}

# 2b. Settings carries the version, so it has to travel with the sources or the
#     project keeps the version it was last imported with (0.1.1) forever.
Copy-Item -LiteralPath $settingsPath -Destination (Join-Path $exp "Settings") -Force

# 3. Back into the project.
& $node (Join-Path $scripts "impexp.mjs") import $proj $exp --overwrite | Select-Object -Last 2
if ($LASTEXITCODE -ne 0) { throw "Import failed with exit code $LASTEXITCODE" }

# 4. The version, so a build can be matched to its CHANGELOG entry.
$settings = Get-Content -LiteralPath $settingsPath -Raw | ConvertFrom-Json
$version = "$($settings.'project.versionMajor').$($settings.'project.versionMinor').$($settings.'project.versionRevision')"
$changelog = Join-Path $srcDir "CHANGELOG.md"
if (-not (Test-Path -LiteralPath $changelog)) {
    Write-Host "WARNING: $changelog is missing; every version needs an entry there"
} elseif (-not (Select-String -Path $changelog -Pattern "^## $([regex]::Escape($version)) " -Quiet)) {
    Write-Host "WARNING: CHANGELOG.md has no '## $version' entry"
}
Write-Host "version: $version"
Write-Host "synced $($twinFiles.Count) .twin file(s) and Settings into $proj"

if ($SyncOnly) {
    return
}

# 5. One architecture at a time: both builds share a slot folder that the next
#    build empties, so each DLL is copied out before the next build starts.
$arches = if ($Arch -eq "both") { @("win32", "win64") } else { @($Arch) }
foreach ($a in $arches) {
    $out = ""
    $buildExitCode = 1
    for ($attempt = 1; $attempt -le 3; $attempt++) {
        $prevEap = $ErrorActionPreference
        $ErrorActionPreference = "Continue"
        $out = & $node (Join-Path $scripts "tbbuild.mjs") $proj --ide $ideExe --arch $a --build --json 2>&1 | Out-String
        $buildExitCode = $LASTEXITCODE
        $ErrorActionPreference = $prevEap
        if ($buildExitCode -eq 0) { break }
        if ($attempt -lt 3 -and $out -match 'timeout: the build did not start') {
            Write-Host "Build start timed out for $a (attempt $attempt/3); retrying..."
            Start-Sleep -Seconds 2
            continue
        }
        break
    }
    if ($buildExitCode -ne 0) { Write-Host "BUILD FAILED for $a (exit $buildExitCode)"; Write-Host $out; exit 1 }
    try { $report = $out | ConvertFrom-Json -ErrorAction Stop } catch { Write-Host $out; throw "Build returned invalid JSON for $a" }
    if ($null -eq $report.errors -or $report.errors -ne 0 -or $report.warnings -ne 0) {
        Write-Host $out; throw "Build diagnostics are not clean for $a"
    }
    $dll = [string]$report.built
    if (-not $dll -or -not (Test-Path -LiteralPath $dll -PathType Leaf)) {
        Write-Host $out; throw "Build did not produce a DLL for $a"
    }
    $releaseDir = Join-Path (Join-Path $srcDir "Build") (Join-Path "release-$version" $a)
    New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
    $staged = Join-Path $releaseDir 'TbAi.dll'
    Copy-Item -LiteralPath $dll -Destination $staged -Force
    if ((Get-FileHash -LiteralPath $staged).Hash -ne (Get-FileHash -LiteralPath $dll).Hash) { throw 'Staged build mismatch' }
    if ($SkipInstall) {
        Write-Host "built $a : $staged"
    } else {
        Copy-Item -LiteralPath $staged -Destination (Join-Path $addins "$a\TbAi.dll") -Force
        $h = (Get-FileHash (Join-Path $addins "$a\TbAi.dll") -Algorithm SHA256).Hash.Substring(0, 12)
        Write-Host "installed $a : $h"
    }
}
