# 探测当前可用的视频/图像模型（真实创建任务验证）
$ErrorActionPreference = 'Continue'
$line = Get-Content "$env:USERPROFILE\Desktop\key.txt" | Where-Object { $_ -match '^ark-' } | Select-Object -First 1
$k = ($line -split "\s+")[0]
$img = 'D:\DeepSeekherners\bittensor-guide\assets\scenes\scene-01-core.jpg'
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($img))

$videoModels = @(
  'doubao-seedance-2-5-260628',
  'doubao-seedance-2-5-flash-261115',
  'doubao-seedance-2-0-260128',
  'doubao-seedance-2-0-fast-260128',
  'doubao-seedance-2-0-mini-260615',
  'doubao-seedance-1-0-pro-fast-251015'
)
"=== 视频模型 ==="
foreach ($m in $videoModels) {
  $body = @{ model = $m; content = @(@{ type = 'text'; text = 'slow push in' }, @{ type = 'image_url'; image_url = @{ url = "data:image/jpeg;base64,$b64" } }); ratio = '16:9'; duration = 5; resolution = '720p'; watermark = $false } | ConvertTo-Json -Compress -Depth 8
  try {
    $r = Invoke-WebRequest -Uri 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks' -Method POST -Headers @{ Authorization = "Bearer $k" } -ContentType 'application/json' -Body $body -TimeoutSec 60
    $j = $r.Content | ConvertFrom-Json
    "OK   $m  task=$($j.id)"
  } catch {
    $msg = ''; if ($_.ErrorDetails) { $msg = $_.ErrorDetails.Message } else { $msg = $_.Exception.Message }
    $short = ($msg -replace '\s+', ' ')
    "FAIL $m  $($short.Substring(0, [Math]::Min(110, $short.Length)))"
  }
}
"=== 图像模型（快速探测）==="
$imgModels = @('doubao-seedream-5-5-261028','doubao-seedream-5-0-pro-260628','doubao-seedream-5-0-260128')
foreach ($m in $imgModels) {
  $body = @{ model = $m; prompt = 'a small gold coin on dark teal background'; size = '1024x1024'; response_format = 'b64_json'; watermark = $false } | ConvertTo-Json -Compress
  try {
    $r = Invoke-WebRequest -Uri 'https://ark.cn-beijing.volces.com/api/v3/images/generations' -Method POST -Headers @{ Authorization = "Bearer $k" } -ContentType 'application/json' -Body $body -TimeoutSec 120
    "OK   $m"
  } catch {
    $msg = ''; if ($_.ErrorDetails) { $msg = $_.ErrorDetails.Message } else { $msg = $_.Exception.Message }
    $short = ($msg -replace '\s+', ' ')
    "FAIL $m  $($short.Substring(0, [Math]::Min(110, $short.Length)))"
  }
}