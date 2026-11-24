# package-windows.ps1
# Builds the Windows installer for Ludus Collector.
#
#   cd collector
#   powershell -ExecutionPolicy Bypass -File .\package-windows.ps1
#
# The build runs in a local folder on C: rather than where the repo sits:
# npm and the native better-sqlite3 build misbehave on a network drive, and the
# packaging step needs administrator rights for symlinks. The finished .exe is
# copied back into collector\release\ when it is done.

$ErrorActionPreference = "Stop"

$SourceCollector   = $PSScriptRoot                      # this script's own folder
$OutputDir         = Join-Path $PSScriptRoot "release"
$LocalWorkDir      = "C:\ludus-collector-build"
$LogFile           = "$LocalWorkDir\build.log"

# --- Step 1: Copy the source to a local working folder (standard user) ---
Write-Host "=== Step 1: Copying source to $LocalWorkDir ===" -ForegroundColor Cyan

if (Test-Path $LocalWorkDir) {
    Write-Host "Removing existing local work directory..."
    Remove-Item -Recurse -Force $LocalWorkDir
}

New-Item -ItemType Directory -Path $LocalWorkDir -Force | Out-Null
Write-Host "Copying $SourceCollector -> $LocalWorkDir ..."
Copy-Item -Recurse -Path "$SourceCollector\*" -Destination $LocalWorkDir -Exclude @("node_modules", "release", "dist")
Write-Host "Copy complete." -ForegroundColor Green

# --- Step 2: Build and package as Administrator ---
Write-Host ""
Write-Host "=== Step 2: Building and packaging (elevated) ===" -ForegroundColor Cyan
Write-Host "Build log: $LogFile"

$buildScript = @"
`$ErrorActionPreference = 'Continue'
Set-Location '$LocalWorkDir'

Write-Output 'Installing dependencies...'
cmd /c "npm install 2>&1" | Tee-Object -FilePath '$LogFile'
if (`$LASTEXITCODE -ne 0) { Write-Output 'npm install failed'; Read-Host 'Press Enter to close'; exit 1 }

Write-Output 'Building...'
cmd /c "npm run build 2>&1" | Tee-Object -Append -FilePath '$LogFile'
if (`$LASTEXITCODE -ne 0) { Write-Output 'npm run build failed'; Read-Host 'Press Enter to close'; exit 1 }

Write-Output 'Packaging...'
cmd /c "npm run package 2>&1" | Tee-Object -Append -FilePath '$LogFile'
if (`$LASTEXITCODE -ne 0) { Write-Output 'npm run package failed'; Read-Host 'Press Enter to close'; exit 1 }

Write-Output 'Build and package complete.'
exit 0
"@

$encodedCommand = [Convert]::ToBase64String(
    [System.Text.Encoding]::Unicode.GetBytes($buildScript)
)

$proc = Start-Process powershell.exe `
    -ArgumentList "-NoProfile", "-ExecutionPolicy", "Bypass", "-EncodedCommand", $encodedCommand `
    -Verb RunAs `
    -Wait `
    -PassThru

if ($proc.ExitCode -ne 0) {
    Write-Host "Elevated build failed. Check log: $LogFile" -ForegroundColor Red
    if (Test-Path $LogFile) {
        Write-Host "--- Last 20 lines of build log ---" -ForegroundColor Yellow
        Get-Content $LogFile -Tail 20
    }
    exit 1
}

Write-Host "Elevated build completed successfully." -ForegroundColor Green

# --- Step 3: Copy the installer back into the repo (standard user) ---
Write-Host ""
Write-Host "=== Step 3: Copying the installer to $OutputDir ===" -ForegroundColor Cyan

$releaseDir = "$LocalWorkDir\release"
$exeFile    = Get-ChildItem -Path $releaseDir -Filter "*.exe" | Select-Object -First 1

if (-not $exeFile) {
    Write-Host "ERROR: No .exe found in $releaseDir" -ForegroundColor Red
    exit 1
}

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir -Force | Out-Null
}

$destPath = Join-Path $OutputDir $exeFile.Name
Write-Host "Copying $($exeFile.FullName) -> $destPath ..."
Copy-Item -Path $exeFile.FullName -Destination $destPath -Force
Write-Host ""
Write-Host "Done. The installer is at:" -ForegroundColor Green
Write-Host "  $destPath" -ForegroundColor Green
Write-Host "Attach it to the GitHub release, or hand it over as it is." -ForegroundColor Green
