# 重新设计 Bittensor 场景图（深色科技风 · 等距 3D 插画 · 围绕赛题内容）
$ErrorActionPreference = 'Stop'
$line = Get-Content "$env:USERPROFILE\Desktop\key.txt" | Where-Object { $_ -match '^ark-' } | Select-Object -First 1
$k = ($line -split "\s+")[0]
$outDir = 'D:\DeepSeekherners\bittensor-guide\assets\scenes2'
New-Item -ItemType Directory -Force -Path $outDir | Out-Null

$style = "modern 3D isometric tech illustration for a Web3 AI product landing page, dark navy-black background (#0B0F14), glowing gold (#E8B84B) and cyan-teal (#39D0C4) accent lights, clean geometric forms, soft volumetric glow, subtle grid floor, cinematic depth of field, no text, no letters, no numbers, no logos, no watermark, widescreen 16:9"

$items = @(
  @{ file = "core.jpg"; prompt = "Isometric 3D scene of a decentralized blockchain network core: a central glowing ledger cube on a raised platform, connected by light trails to dozens of small node cubes arranged in a ring, holographic chain links floating above, particles drifting. $style" },
  @{ file = "subnet.jpg"; prompt = "Isometric 3D scene of many independent subnet modules: rows of hexagonal market pods with tiny merchant stalls inside, each pod has its own colored glow and a data pipe connecting to a shared backbone, small miner and validator avatars as simple geometric figures. $style" },
  @{ file = "miner.jpg"; prompt = "Isometric 3D scene of a miner workstation: racks of GPU servers with animated light strips, copper coolant pipes, a floating holographic dashboard showing inference output cards and latency graphs, a single operator chair, warm gold rim light against cool cyan ambient. $style" },
  @{ file = "validator.jpg"; prompt = "Isometric 3D scene of a validator command deck: a curved control console with floating ranking bar charts, a holographic balance scale weighing miner contributions, stake tokens stacked as glowing gold cylinders, red warning beacons, data cables routing across the floor. $style" },
  @{ file = "emission.jpg"; prompt = "Isometric 3D scene of an emission distribution engine: five large mechanical valves pouring streams of golden particles into five transparent channels labeled only by abstract icons, a huge clock mechanism above, alpha tokens floating like coins, light shafts from above. $style" }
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
      "OK $($it.file) (url)"
    } else { "UNEXPECTED $($it.file)" }
  } catch {
    $msg = ''; if ($_.ErrorDetails) { $msg = $_.ErrorDetails.Message } else { $msg = $_.Exception.Message }
    "FAIL $($it.file): $msg"
  }
}