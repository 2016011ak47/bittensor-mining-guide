# 生成 Bittensor 场景图（Seedream 5.0 pro，扁平等距插画风）
$ErrorActionPreference = 'Stop'
$line = Get-Content "$env:USERPROFILE\Desktop\key.txt" | Where-Object { $_ -match '^ark-' } | Select-Object -First 1
$k = ($line -split "\s+")[0]
$outDir = 'D:\DeepSeekherners\bittensor-guide\assets\scenes'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$style = "flat vector isometric illustration, educational infographic style, dark teal (#0f2a24) background, antique gold (#c9a227) and warm cream accents, clean geometric shapes, subtle grain, no text, no letters, no numbers, no watermark, 16:9 wide composition"

$items = @(
  @{ file = "scene-01-core.jpg"; prompt = "Isometric cutaway of a vast underground main-chain hall: a long dark stone platform with golden chain links floating above it, ledger slabs standing in rows, glowing node pillars, a single beam of light from above. $style" },
  @{ file = "scene-02-subnet.jpg"; prompt = "Isometric cluster of hexagonal subnet pods floating over a dark river of light, each pod a small market stall with glowing lines connecting pods to a central hub, tiny validator and miner figures as simple silhouettes. $style" },
  @{ file = "scene-03-miner.jpg"; prompt = "Isometric miner workbench: racks of humming servers, copper pipes, a drafting table with glowing screens showing abstract block patterns, a stool, tools on a pegboard, warm workshop lamp. $style" },
  @{ file = "scene-04-validator.jpg"; prompt = "Isometric validator control room: a curved desk facing a wall of glowing ranking panels, a large golden balance scale, red warning lamps, cables routing like rivers, a high-backed chair. $style" },
  @{ file = "scene-05-emission.jpg"; prompt = "Isometric emission chamber: five great stone valves pouring streams of golden particles into five separate channels, floating coin tokens, a large clock face, soft light shafts from above. $style" }
)

foreach ($it in $items) {
  $out = Join-Path $outDir $it.file
  if (Test-Path $out) { "SKIP $($it.file)"; continue }
  $body = @{ model = 'doubao-seedream-5-0-pro-260628'; prompt = $it.prompt; size = '2560x1440'; response_format = 'b64_json'; watermark = $false } | ConvertTo-Json -Compress
  try {
    $resp = Invoke-WebRequest -Uri 'https://ark.cn-beijing.volces.com/api/v3/images/generations' -Method POST -Headers @{ Authorization = "Bearer $k" } -ContentType 'application/json' -Body $body -TimeoutSec 300
    $j = $resp.Content | ConvertFrom-Json
    if ($j.data[0].b64_json) {
      [IO.File]::WriteAllBytes($out, [Convert]::FromBase64String($j.data[0].b64_json))
      "OK $($it.file) $([math]::Round((Get-Item $out).Length/1KB))KB"
    } elseif ($j.data[0].url) {
      Invoke-WebRequest -Uri $j.data[0].url -OutFile $out -TimeoutSec 120
      "OK $($it.file) (url) $([math]::Round((Get-Item $out).Length/1KB))KB"
    } else { "UNEXPECTED $($it.file): $($resp.Content.Substring(0, [Math]::Min(200, $resp.Content.Length)))" }
  } catch {
    $msg = ''; if ($_.ErrorDetails) { $msg = $_.ErrorDetails.Message } else { $msg = $_.Exception.Message }
    "FAIL $($it.file): $msg"
  }
}