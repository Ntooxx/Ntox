param([string]$OutDir = $PSScriptRoot)
$ErrorActionPreference = 'Continue'
$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..\..')).Path
$out = $OutDir
New-Item -ItemType Directory -Force -Path $out | Out-Null
Set-Location $repo

$commands = @(
  @{ id = 'verify-all';   cmd = 'npm'; args = @('run', 'verify:all') },
  @{ id = 'typecheck';    cmd = 'npm'; args = @('run', 'typecheck') },
  @{ id = 'test';         cmd = 'npm'; args = @('run', 'test') },
  @{ id = 'harness-test'; cmd = 'npm'; args = @('run', 'harness:test') },
  @{ id = 'size-budget';  cmd = 'npm'; args = @('run', 'size:budget') }
)

$env:FORCE_COLOR = '0'
$results = @()
foreach ($c in $commands) {
  $log = Join-Path $out ($c.id + '.log')
  $started = Get-Date
  $native = & $c.cmd @($c.args) 2>&1
  $code = $LASTEXITCODE
  $elapsed = [math]::Round(((Get-Date) - $started).TotalSeconds, 2)
  $native | Out-File -FilePath $log -Encoding utf8
  $results += [ordered]@{
    id = $c.id
    command = ($c.cmd + ' ' + ($c.args -join ' '))
    exitCode = $code
    seconds = $elapsed
    log = (Split-Path $log -Leaf)
    sha256 = (Get-FileHash $log -Algorithm SHA256).Hash.ToLowerInvariant()
  }
  Write-Output ("[{0}] exit={1} seconds={2} -> {3}" -f $c.id, $code, $elapsed, (Split-Path $log -Leaf))
}

$manifest = [ordered]@{
  recordedAt = (Get-Date).ToUniversalTime().ToString('o')
  commit = (& git rev-parse HEAD).Trim()
  branch = (& git branch --show-current).Trim()
  node = (& node --version).Trim()
  npm = (& npm --version).Trim()
  os = [System.Environment]::OSVersion.VersionString
  environment = 'FORCE_COLOR=0; no live provider keys required by these five commands'
  results = $results
}
$manifest | ConvertTo-Json -Depth 6 | Out-File -FilePath (Join-Path $out 'manifest.json') -Encoding utf8
Write-Output ("manifest -> " + (Join-Path $out 'manifest.json'))
