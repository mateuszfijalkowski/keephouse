# Copies the backups to this PC (backups\ is git-ignored): every weekly KV snapshot not downloaded yet, plus a fresh
# full SQL export of the database. Run now and then, or from Task Scheduler.
#   powershell -ExecutionPolicy Bypass -File tools\backup-pull.ps1
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path $PSScriptRoot -Parent)
# The KV namespace and the database come from cron\wrangler.toml, your own (git-ignored) copy of the example.
$conf = Get-Content 'cron\wrangler.toml' -Raw
$ns = [regex]::Match($conf, '(?ms)\[\[kv_namespaces\]\].*?^id\s*=\s*"([^"]+)"').Groups[1].Value
$db = [regex]::Match($conf, '(?m)^database_name\s*=\s*"([^"]+)"').Groups[1].Value
if (-not $ns -or -not $db) { throw 'cron\wrangler.toml: no KV namespace id or database_name' }
$dir = 'backups\kv'
New-Item -ItemType Directory -Force $dir | Out-Null

$keys = @((npx wrangler kv key list --namespace-id $ns --remote --prefix snapshot/ 2>$null | ConvertFrom-Json) | ForEach-Object { $_.name } | Where-Object { $_ })
foreach ($k in $keys) {
    $out = Join-Path $dir ($k -replace '^snapshot/', '')
    if (Test-Path $out) { continue }
    npx wrangler kv key get $k --namespace-id $ns --remote --text 2>$null | Set-Content -Encoding utf8 $out
    Write-Host "snapshot: $out"
}
Write-Host "$($keys.Count) snapshot(s) in Cloudflare, all in $dir"

$sql = "backups\$db-$(Get-Date -Format 'yyyyMMdd-HHmm').sql"
npx wrangler d1 export $db --remote --output $sql 2>&1 | Out-Null
Write-Host "full export: $sql ($((Get-Item $sql).Length) bytes)"
