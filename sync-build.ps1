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

function Get-NormalizedTextHash {
    param([string]$Path)
    $raw = Get-Content -LiteralPath $Path -Raw -Encoding UTF8
    if ($null -eq $raw) { $raw = "" }
    $norm = ($raw.TrimStart([char]0xFEFF) -replace "`r`n", "`n") -replace "`r", "`n"
    $bytes = [System.Text.Encoding]::UTF8.GetBytes($norm)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        return ([System.BitConverter]::ToString($sha.ComputeHash($bytes)) -replace '-', '')
    } finally {
        $sha.Dispose()
    }
}

function Assert-JsMirrorInSync {
    param(
        [string]$TwinPath,
        [string[]]$JsPaths
    )
    if (-not (Test-Path -LiteralPath $TwinPath -PathType Leaf)) {
        throw "Generated mirror missing: $TwinPath"
    }
    $twinRaw = (Get-Content -LiteralPath $TwinPath -Raw -Encoding UTF8) -replace "`r`n", "`n"
    $twinLines = New-Object System.Collections.Generic.List[string]
    foreach ($line in ($twinRaw -split "`n")) {
        if ($line -match '^\s*js\s*=\s*js\s*&\s*"(.*)"\s*&\s*vbLf\s*$') {
            $twinLines.Add(($Matches[1] -replace '""', '"'))
        }
    }
    $jsParts = New-Object System.Collections.Generic.List[string]
    foreach ($jp in $JsPaths) {
        if (-not (Test-Path -LiteralPath $jp -PathType Leaf)) {
            throw "Authoring JS source missing: $jp"
        }
        $jsParts.Add(((Get-Content -LiteralPath $jp -Raw -Encoding UTF8) -replace "`r`n", "`n"))
    }
    $expected = $jsParts -join "`n"
    $actual = $twinLines -join "`n"
    if ($actual -ne $expected) {
        $jsNames = ($JsPaths | ForEach-Object { Split-Path -Leaf $_ }) -join " + "
        $twinName = Split-Path -Leaf $TwinPath
        throw "JS mirror out of sync: $twinName does not match $jsNames. Regenerate the .twin mirror before building."
    }
}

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
$verifyExp = Join-Path $env:TEMP "tbai-verify"
$addins = if ($env:APPDATA) {
    Join-Path $env:APPDATA "twinBASIC\addins"
} else {
    "C:\Users\Administrator\AppData\Roaming\twinBASIC\addins"
}

# Guard against stray .twin files placed directly under TbAiAddin\ instead of Sources\.
$strayTwins = Get-ChildItem -LiteralPath $srcDir -Filter "*.twin" -File -ErrorAction SilentlyContinue
if ($strayTwins -and $strayTwins.Count -gt 0) {
    $names = ($strayTwins | ForEach-Object { $_.Name }) -join ", "
    throw "Found stray .twin file(s) directly under $srcDir ($names). Move edits into $sourcesDir so they are not missed by the build."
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

# 1. Export the project into a clean temporary folder that mirrors it exactly.
if (Test-Path -LiteralPath $exp) {
    Remove-Item -LiteralPath $exp -Recurse -Force
}
& $node (Join-Path $scripts "impexp.mjs") export $proj $exp --overwrite | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Export failed with exit code $LASTEXITCODE" }

# 1a. Generated mirrors must be regenerated before the copy below, and the
#     result must match the authored source line for line. The JS bridges
#     (FormBridge.js, PanePin.js, ImageNormalize.js + ImageNormalizeBridge.js)
#     are authored as .js files and compiled from their .twin mirrors: editing
#     the .js alone silently ships the OLD bridge.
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
    foreach ($genStep in @(
        @{ Script = "implement-form-030.mjs"; Label = "Form bridge mirror generation" },
        @{ Script = "implement-images-043.mjs"; Label = "Image normalizer mirror generation" },
        @{ Script = "implement-pane-pin-041.mjs"; Label = "Pane pin mirror generation" }
    )) {
        $scriptPath = Join-Path $gen $genStep.Script
        if (Test-Path -LiteralPath $scriptPath -PathType Leaf) {
            & $node $scriptPath --generate | Out-Null
            if ($LASTEXITCODE -ne 0) { throw "$($genStep.Label) failed with exit code $LASTEXITCODE" }
        }
    }
    $auditPath = Join-Path $gen "audit-mirror-sync-0415.mjs"
    if (Test-Path -LiteralPath $auditPath -PathType Leaf) {
        & $node $auditPath | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Generated mirrors are out of sync with their sources" }
    }
    $embedCheckPath = Join-Path $gen "check-embedded-044.mjs"
    if (Test-Path -LiteralPath $embedCheckPath -PathType Leaf) {
        & $node $embedCheckPath | Out-Null
        if ($LASTEXITCODE -ne 0) { throw "Embedded mirror check failed" }
    }
} else {
    Write-Host "WARNING: .scratch\theme-probe not found; skipping mirror regeneration and running built-in JS mirror verification"
}

# Built-in mirror verification (always runs, even without .scratch\theme-probe).
Assert-JsMirrorInSync -TwinPath (Join-Path $sourcesDir "mFormBridgeScript.twin") -JsPaths @(
    (Join-Path $sourcesDir "FormBridge.js")
)
Assert-JsMirrorInSync -TwinPath (Join-Path $sourcesDir "mPanePinScript.twin") -JsPaths @(
    (Join-Path $sourcesDir "PanePin.js")
)
Assert-JsMirrorInSync -TwinPath (Join-Path $sourcesDir "mImageNormalizeScript.twin") -JsPaths @(
    (Join-Path $sourcesDir "ImageNormalize.js"),
    (Join-Path $sourcesDir "ImageNormalizeBridge.js")
)

# 2. Mirror Sources\*.twin into the exported container (full sync: add/update/retire).
$twinFiles = Get-ChildItem -LiteralPath $sourcesDir -Filter "*.twin" -File
if (-not $twinFiles -or $twinFiles.Count -eq 0) {
    throw "No .twin source files found in $sourcesDir"
}
$expSourcesDir = Join-Path $exp "Sources"
New-Item -ItemType Directory -Path $expSourcesDir -Force | Out-Null

$sourceTwinSet = @{}
foreach ($tf in $twinFiles) {
    $sourceTwinSet[$tf.Name.ToLowerInvariant()] = $true
}
foreach ($existing in (Get-ChildItem -LiteralPath $expSourcesDir -Filter "*.twin" -File -ErrorAction SilentlyContinue)) {
    if (-not $sourceTwinSet.ContainsKey($existing.Name.ToLowerInvariant())) {
        Remove-Item -LiteralPath $existing.FullName -Force
        Write-Host "retired: $($existing.Name)"
    }
}
$twinFiles | Copy-Item -Destination $expSourcesDir -Force

# 2b. Settings carries the version, so it has to travel with the sources or the
#     project keeps the version it was last imported with forever.
if (-not (Test-Path -LiteralPath $settingsPath -PathType Leaf)) {
    throw "Settings file missing: $settingsPath"
}
Copy-Item -LiteralPath $settingsPath -Destination (Join-Path $exp "Settings") -Force

# 3. Import back into TbAi.twinproj.
& $node (Join-Path $scripts "impexp.mjs") import $proj $exp --overwrite | Select-Object -Last 2
if ($LASTEXITCODE -ne 0) { throw "Import failed with exit code $LASTEXITCODE" }

# 3a. Post-import round-trip verification: re-export TbAi.twinproj and prove
#     every .twin source and Settings inside the container match disk exactly.
if (Test-Path -LiteralPath $verifyExp) {
    Remove-Item -LiteralPath $verifyExp -Recurse -Force
}
& $node (Join-Path $scripts "impexp.mjs") export $proj $verifyExp --overwrite | Out-Null
if ($LASTEXITCODE -ne 0) { throw "Post-import verify export failed with exit code $LASTEXITCODE" }

$verifySourcesDir = Join-Path $verifyExp "Sources"
$verifyTwins = Get-ChildItem -LiteralPath $verifySourcesDir -Filter "*.twin" -File -ErrorAction SilentlyContinue
$diskNames = @($twinFiles | ForEach-Object { $_.Name } | Sort-Object)
$projNames = @($verifyTwins | ForEach-Object { $_.Name } | Sort-Object)
if (($diskNames -join "|") -ne ($projNames -join "|")) {
    throw "Post-import verification failed: .twin file list mismatch (disk=$($diskNames.Count), twinproj=$($projNames.Count))."
}
foreach ($tf in $twinFiles) {
    $projTwinPath = Join-Path $verifySourcesDir $tf.Name
    if ((Get-NormalizedTextHash -Path $tf.FullName) -ne (Get-NormalizedTextHash -Path $projTwinPath)) {
        throw "Post-import verification failed: Sources\$($tf.Name) inside TbAi.twinproj does not match disk."
    }
}
$diskSettingsJson = (Get-Content -LiteralPath $settingsPath -Raw -Encoding UTF8 | ConvertFrom-Json | ConvertTo-Json -Depth 10 -Compress)
$projSettingsJson = (Get-Content -LiteralPath (Join-Path $verifyExp "Settings") -Raw -Encoding UTF8 | ConvertFrom-Json | ConvertTo-Json -Depth 10 -Compress)
if ($diskSettingsJson -ne $projSettingsJson) {
    throw "Post-import verification failed: Settings inside TbAi.twinproj does not match disk."
}
Remove-Item -LiteralPath $verifyExp -Recurse -Force

# 4. The version, so a build can be matched to its CHANGELOG entry.
$settings = Get-Content -LiteralPath $settingsPath -Raw -Encoding UTF8 | ConvertFrom-Json
$version = "$($settings.'project.versionMajor').$($settings.'project.versionMinor').$($settings.'project.versionRevision')"
$changelog = Join-Path $srcDir "CHANGELOG.md"
if (-not (Test-Path -LiteralPath $changelog)) {
    Write-Host "WARNING: $changelog is missing; every version needs an entry there"
} elseif (-not (Select-String -Path $changelog -Pattern "^## $([regex]::Escape($version)) " -Quiet)) {
    Write-Host "WARNING: CHANGELOG.md has no '## $version' entry"
}
Write-Host "version: $version"
Write-Host "verified sync: $($twinFiles.Count) .twin file(s) and Settings in $proj"

if ($SyncOnly) {
    return
}

# 5. One architecture at a time: both builds share a slot folder that the next
#    build empties, so each DLL is copied out before the next build starts.
$arches = if ($Arch -eq "both") { @("win32", "win64") } else { @($Arch) }
foreach ($a in $arches) {
    $buildStartUtc = [DateTime]::UtcNow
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
    if ((Get-Item -LiteralPath $dll).LastWriteTimeUtc -lt $buildStartUtc.AddSeconds(-2)) {
        throw "Build output $dll appears stale (LastWriteTimeUtc older than build start $buildStartUtc)."
    }
    $releaseDir = Join-Path (Join-Path $srcDir "Build") (Join-Path "release-$version" $a)
    New-Item -ItemType Directory -Path $releaseDir -Force | Out-Null
    $staged = Join-Path $releaseDir 'TbAi.dll'
    Copy-Item -LiteralPath $dll -Destination $staged -Force
    $stagedHash = (Get-FileHash -LiteralPath $staged -Algorithm SHA256).Hash
    if ($stagedHash -ne (Get-FileHash -LiteralPath $dll -Algorithm SHA256).Hash) { throw 'Staged build mismatch' }
    if ($SkipInstall) {
        Write-Host "built $a : $staged ($($stagedHash.Substring(0, 12)))"
    } else {
        $installDir = Join-Path $addins $a
        New-Item -ItemType Directory -Path $installDir -Force | Out-Null
        $installedDll = Join-Path $installDir "TbAi.dll"
        try {
            Copy-Item -LiteralPath $staged -Destination $installedDll -Force
        } catch {
            throw "Failed to overwrite $installedDll (is twinBASIC IDE still running and locking the DLL?): $_"
        }
        $installedHash = (Get-FileHash -LiteralPath $installedDll -Algorithm SHA256).Hash
        if ($installedHash -ne $stagedHash) {
            throw "Installed DLL hash mismatch for $a ($installedDll)"
        }
        Write-Host "installed $a : $($installedHash.Substring(0, 12))"
    }
}

if (-not $SkipInstall) {
    $runningIde = Get-Process -Name "twinBASIC" -ErrorAction SilentlyContinue
    if ($runningIde) {
        Write-Host "NOTE: twinBASIC IDE is currently running; restart the IDE to load the newly installed TbAi.dll."
    }
}
