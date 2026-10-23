# Disable packages on the Huawei MediaPad T5 one at a time with `pm disable-user --user 0`, verifying each against
# `pm list packages -d -u`. Every package that ends up disabled is appended to backup\disabled-by-us.txt (read by restore.ps1).
param([Parameter(Mandatory)][string[]]$Packages, [string]$Serial = $env:ANDROID_SERIAL)
if (-not $Serial) { $Serial = (adb get-serialno).Trim() }   # the only device connected
$root = Split-Path $PSScriptRoot -Parent
$log = Join-Path $root 'backup\disabled-by-us.txt'
New-Item -ItemType Directory -Force (Split-Path $log) | Out-Null

# Never touched: Android core, Google Play, and what EMUI needs to boot, charge, pair and type.
$protected = '^(android|com\.android\.(systemui|shell|phone|settings|vending|bluetooth|providers\..*|inputdevices|externalstorage|packageinstaller|permissioncontroller|chrome)|com\.google\.android\.(gms|gsf|packageinstaller|permissioncontroller|ext\.services|ext\.shared|webview)|com\.huawei\.(systemmanager|systemserver|powergenie|iaware|android\.launcher|android\.internal\.app|android\.hsf|android\.pushagent|hwid|bluetooth|trustagent|motionservice|hwstartupguide|ohos\.inputmethod|android\.hwouc|hiview|camera)|com\.touchtype\.swiftkey)$'

foreach ($p in $Packages) {
    if ($p -match $protected) { Write-Warning "$p is protected - skipped"; continue }
    $out = adb -s $Serial shell pm disable-user --user 0 $p 2>&1
    $disabled = adb -s $Serial shell pm list packages -d -u 2>&1
    if ($disabled -contains "package:$p") {
        if (-not ((Test-Path $log) -and (Select-String -Path $log -SimpleMatch -Pattern $p -Quiet))) { Add-Content $log $p }
        Write-Host "OK   $p"
    } else {
        Write-Host "FAIL $p  ->  $out"
    }
}
