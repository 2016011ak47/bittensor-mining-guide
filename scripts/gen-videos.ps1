# 图生视频：Bittensor 场景（Seedance 2.0 fast）
$ErrorActionPreference = 'Continue'
$line = Get-Content "$env:USERPROFILE\Desktop\key.txt" | Where-Object { $_ -match '^ark-' } | Select-Object -First 1
$k = ($line -split "\s+")[0]
$src = 'D:\DeepSeekherners\bittensor-guide\assets\scenes'
$vid = 'D:\DeepSeekherners\bittensor-guide\assets\scenes\video'
New-Item -ItemType Directory -Force -Path $vid | Out-Null

$jobs = @(
  @{ img = "scene-01-core.jpg";      out = "core.mp4";      prompt = "The golden chain links drift and glow softly, the ring lamps pulse gently, dust motes float in the beam of light, camera slowly pushes in" },
  @{ img = "scene-02-subnet.jpg";    out = "subnet.mp4";    prompt = "Hexagonal pods bob slightly, luminous connections pulse between pods, the river of light flows slowly, camera drifts gently right" },
  @{ img = "scene-03-miner.jpg";     out = "miner.mp4";     prompt = "Server lights blink slowly, copper pipes catch the warm light, dust motes drift, camera slowly pans across the workbench" },
  @{ img = "scene-04-validator.jpg"; out = "validator.mp4"; prompt = "Ranking panels ripple gently, the golden balance scale tilts slowly, red lamps blink, camera pushes in toward the desk" },
  @{ img = "scene-05-emission.jpg";  out = "emission.mp4";  prompt = "Golden particles pour and flow into the five channels, the clock hand moves slowly, light shafts shift, camera drifts gently" }
)

foreach ($j in $jobs) {
  $imgPath = Join-Path $src $j.img
  $outPath = Join-Path $vid $j.out
  if (Test-Path $outPath) { "SKIP $($j.out)"; continue }
  $b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($imgPath))
  $body = @{
    model = 'doubao-seedance-1-0-pro-fast-251015'
    content = @(
      @{ type = 'text'; text = $j.prompt },
      @{ type = 'image_url'; image_url = @{ url = "data:image/jpeg;base64,$b64" } }
    )
    ratio = '16:9'; duration = 5; resolution = '720p'; watermark = $false
  } | ConvertTo-Json -Compress -Depth 8
  try {
    $r = Invoke-WebRequest -Uri 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks' -Method POST -Headers @{ Authorization = "Bearer $k" } -ContentType 'application/json' -Body $body -TimeoutSec 120
    $id = ($r.Content | ConvertFrom-Json).id
    "TASK $($j.out) = $id"
    $done = $false
    for ($i = 0; $i -lt 90; $i++) {
      Start-Sleep -Seconds 4
      $s = Invoke-WebRequest -Uri ("https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks/" + $id) -Method GET -Headers @{ Authorization = "Bearer $k" } -TimeoutSec 60
      $j2 = $s.Content | ConvertFrom-Json
      if ($j2.status -eq 'succeeded') {
        $url = $j2.content.video_url
        Invoke-WebRequest -Uri $url -OutFile $outPath -TimeoutSec 300
        "OK $($j.out) $([math]::Round((Get-Item $outPath).Length/1KB))KB"
        $done = $true; break
      }
      if ($j2.status -eq 'failed') { "FAIL $($j.out) " + ($j2.error | ConvertTo-Json -Compress); $done = $true; break }
    }
    if (-not $done) { "TIMEOUT $($j.out)" }
  } catch {
    $msg = ''; if ($_.ErrorDetails) { $msg = $_.ErrorDetails.Message } else { $msg = $_.Exception.Message }
    "ERR $($j.out): $msg"
  }
}
"=== 完成 ==="
Get-ChildItem $vid -File | ForEach-Object { "$($_.Name)  $([math]::Round($_.Length/1KB))KB" }
