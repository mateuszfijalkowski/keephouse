# Screenshot from the tablet into tablet\shots\<name>.png, plus the activity in front.
param([Parameter(Mandatory)][string]$Name, [string]$Serial = $env:ANDROID_SERIAL)
if (-not $Serial) { $Serial = (adb get-serialno).Trim() }   # the only device connected
$out = Join-Path (Split-Path $PSScriptRoot -Parent) "shots\$Name.png"
New-Item -ItemType Directory -Force (Split-Path $out) | Out-Null
adb -s $Serial shell screencap -p /sdcard/_shot.png 2>&1 | Out-Null
adb -s $Serial pull /sdcard/_shot.png $out 2>&1 | Out-Null
adb -s $Serial shell rm /sdcard/_shot.png
adb -s $Serial shell "dumpsys activity activities | grep -E 'mResumedActivity' | head -1"
$out
