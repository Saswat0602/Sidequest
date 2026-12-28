# Midnight Apex 3D — Batch 3D Car Optimizer (Windows PowerShell)
param(
  [string]$RawDir = "",
  [string]$OutDir = ""
)

$ErrorActionPreference = "Stop"
$ScriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$RepoRoot = (Resolve-Path (Join-Path $ScriptDir "..\..")).Path
$RosterPath = Join-Path $ScriptDir "cars-43-roster.json"

if ([string]::IsNullOrWhiteSpace($RawDir)) { $RawDir = Join-Path $RepoRoot "raw-downloads" }
if ([string]::IsNullOrWhiteSpace($OutDir)) { $OutDir = Join-Path $RepoRoot "static\models\cars" }
$DefaultRatio = "0.22"
$SizeThresholdBytes = 12582912

New-Item -ItemType Directory -Force -Path $OutDir | Out-Null
$files = Get-ChildItem -Path $RawDir -Filter "*.glb"
if ($files.Count -eq 0) {
  Write-Host "No .glb files found in $RawDir." -ForegroundColor Yellow
  exit 1
}

$roster = Get-Content -Path $RosterPath -Raw | ConvertFrom-Json
$allEntries = @($roster.cars) + @($roster.police)

foreach ($f in $files) {
  $out = Join-Path $OutDir $f.Name
  $mb = [math]::Round($f.Length / 1MB, 2)
  $entry = $allEntries | Where-Object { $_.file -eq $f.Name } | Select-Object -First 1
  $needsSimplify = ($null -ne $entry -and $entry.needsSimplify -eq $true) -or ($f.Length -gt $SizeThresholdBytes)
  $ratio = if ($null -ne $entry -and $null -ne $entry.simplifyRatio) { [string]$entry.simplifyRatio } else { $DefaultRatio }

  Write-Host "Processing $($f.Name) ($mb MB)..." -ForegroundColor Cyan
  $inputFile = $f.FullName
  $tmpMr = ""
  $hasSpecGloss = node -e "const fs=require('fs');const b=fs.readFileSync(process.argv[1]);const l=b.readUInt32LE(12);const g=JSON.parse(b.slice(20,20+l).toString('utf8'));console.log(Array.isArray(g.extensionsUsed)&&g.extensionsUsed.includes('KHR_materials_pbrSpecularGlossiness')?'1':'0')" "$($f.FullName)"
  if ($hasSpecGloss -eq "1") {
    $tmpMr = Join-Path $env:TEMP ("ma-mr-" + [guid]::NewGuid().ToString() + ".glb")
    npx --yes @gltf-transform/cli metalrough "$($f.FullName)" "$tmpMr"
    $inputFile = $tmpMr
  }

  $commonArgs = @(
    "--palette", "false",
    "--join", "false",
    "--flatten", "false",
    "--instance", "false",
    "--prune-solid-textures", "false",
    "--compress", "draco",
    "--texture-compress", "webp",
    "--texture-size", "1024"
  )
  if ($needsSimplify) {
    npx --yes @gltf-transform/cli optimize "$inputFile" "$out" @commonArgs --simplify true --simplify-ratio "$ratio" --simplify-error 0.002
  } else {
    npx --yes @gltf-transform/cli optimize "$inputFile" "$out" @commonArgs --simplify false
  }
  if ($tmpMr -and (Test-Path $tmpMr)) { Remove-Item -Force $tmpMr }
}

Write-Host "Done! Run: node scripts/midnight-apex/verify-roster.mjs" -ForegroundColor Green
