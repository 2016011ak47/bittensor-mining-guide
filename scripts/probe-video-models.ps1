# 探测哪些视频模型可用（创建任务后立即报告，不等待完成）
$ErrorActionPreference = 'Continue'
$line = Get-Content "$env:USERPROFILE\Desktop\key.txt" | Where-Object { $_ -match '^ark-' } | Select-Object -First 1
$k = ($line -split "\s+")[0]
$img = 'D:\DeepSeekherners\bittensor-guide\assets\scenes\scene-01-core.jpg'
$b64 = [Convert]::ToBase64String([IO.File]::ReadAllBytes($img))
$models = @(
  'doubao-seedance-2-5-flash-261115',
  'doubao-seedance-2-5-260628',
  'doubao-seedance-2-0-mini-260615',
  'doubao-seedance-2-0-260128',
  'doubao-seedance-1-0-lite-i2v-250428',
  'doubao-seedance-1-0-pro-250528',
  'doubao-seedance-1-0-pro-fast-251015'
)
foreach ($m in $models) {
  $body = @{
    model = $m
    content = @(@{ type = 'text'; text = 'gentle camera push in' }, @{ type = 'image_url'; image_url = @{ url = "data:image/jpeg;base64,$b64" } })
    ratio = '16:9'; duration = 5; resolution = '720p'; watermark = $false
  } | ConvertTo-Json -Compress -Depth 8
  try {
    $r = Invoke-WebRequest -Uri 'https://ark.cn-beijing.volces.com/api/v3/contents/generations/tasks' -Method POST -Headers @{ Authorization = "Bearer $k" } -ContentType 'application/json' -Body $body -TimeoutSec 60
    $j = $r.Content | ConvertFrom-Json
    "✅ $m -> task $($j.id)"
  } catch {
    $msg = ''; if ($_.ErrorDetails) { $msg = $_.ErrorDetails.Message } else { $msg = $_.Exception.Message }
    $short = $msg -replace '\s+', ' '
    "❌ $m -> $($short.Substring(0, [Math]::Min(150, $short.Length)))"
  }
}