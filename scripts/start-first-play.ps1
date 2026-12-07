# Opens the locally served production build under a separate origin on a USB phone.
param([string]$Serial, [int]$ServerPort = 4173)
$ErrorActionPreference = 'Stop'
$adb = (Get-Command adb -ErrorAction SilentlyContinue).Source
if (-not $adb) { $adb = Join-Path $env:LOCALAPPDATA 'Android\Sdk\platform-tools\adb.exe' }
$device = @()
if ($Serial) { $device = @('-s', $Serial) }

$page = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$ServerPort/" -TimeoutSec 5
$hubStyles = Invoke-WebRequest -UseBasicParsing -Uri "http://127.0.0.1:$ServerPort/css/play-hub.css" -TimeoutSec 5
if ($page.Content -notmatch 'id="hub"' -or $hubStyles.Content -notmatch '\.hub-game-choice\b') {
    throw 'Der lokale Server liefert nicht die erwartete Spielauswahl.'
}

# Let adb reserve a free device port atomically; concurrent sessions keep their own origin.
$port = & $adb @device reverse tcp:0 "tcp:$ServerPort"
if ($LASTEXITCODE -ne 0 -or "$port" -notmatch '^\d+$') { throw 'USB-Verbindung und Geraeteauswahl pruefen.' }
$url = "http://127.0.0.1:$port/"
& $adb @device shell am start -W -a android.intent.action.VIEW -d $url -p com.android.chrome
if ($LASTEXITCODE -ne 0) {
    & $adb @device reverse --remove "tcp:$port"
    throw 'Chrome konnte nicht geoeffnet werden.'
}
Write-Output "Spielstart: $url"
