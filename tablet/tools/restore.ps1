# Undo the tablet debloat: re-enable every package in backup\disabled-by-us.txt (or only the ones given with -Only).
# Needs USB debugging on (Ustawienia > System > Opcje programisty) and the tablet connected.
#   powershell -ExecutionPolicy Bypass -File tools\restore.ps1
#   powershell -ExecutionPolicy Bypass -File tools\restore.ps1 -Only com.huawei.android.totemweather
param([string]$Serial = $env:ANDROID_SERIAL, [string[]]$Only)
if (-not $Serial) { $Serial = (adb get-serialno).Trim() }   # the only device connected
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'backup\disabled-by-us.txt'
$pkgs = if ($Only) { $Only } elseif (Test-Path $log) { Get-Content $log | Where-Object { $_.Trim() } } else { @() }
foreach ($p in $pkgs) {
    # one pm command per shell call
    Write-Host "$p -> $(adb -s $Serial shell pm enable --user 0 $p 2>&1)"
}
Write-Host "`nStill disabled:"
adb -s $Serial shell pm list packages -d
Write-Host "Restart the tablet (adb -s $Serial reboot) to finish."
