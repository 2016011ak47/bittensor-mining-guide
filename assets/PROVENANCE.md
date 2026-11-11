# 样本素材来源记录

- 记录 ID：`sample-assets`
- 制作日期：2026-11-10，宗祠全景增补于 2026-11-11
- 用途：首轮沉浸式 Web 课件的单组接口样本；仅对应松口码头场景，不批量制作其他章节素材。
- 性质：全部图像均为**场景示意／艺术复原**，不是历史照片、测绘全景或某一历史时刻的精确重建。建筑、船只、人物和地形仅用于交互与氛围验证，不可作为史实细节证据。
- 工具：Node.js 22.14.0 确定性脚本；FFmpeg 8.1.1（MJPEG 与 libmp3lame 编码）；Chrome Headless（宗祠 SVG 场景落为 PNG）。
- 来源：原创程序绘制与合成，未使用第三方图片、录音、生成式服务或网络资源。
- 修改：无外部原素材；生成后未做人工修饰。图像色彩、构图与声音均为脚本直接生成。
- 授权：脚本及生成素材以 [CC0 1.0 Universal](https://creativecommons.org/publicdomain/zero/1.0/) 发布，可自由复制、修改与使用。
- 密钥与隐私：脚本不读取环境变量、配置文件或 API key，不发起网络请求。

## 生成文件

| 文件 | 内容与规格 | 修改／生成说明 |
| --- | --- | --- |
| `panoramas/ancestral-hall.svg` / `panoramas/ancestral-hall.png` | 2048 × 1024、2:1 宗祠内景示意全景 | 原创矢量绘制香案、族谱柜、木梁与灯笼，用于第一幕“宗祠里的迁徙线”；PNG 为 SVG 的无损截图副本 |
| `panoramas/songkou-sample.jpg` | 2048 × 1024、2:1、JPEG 松口示意全景 | 程序绘制晨雾、梅江、沿岸骑楼、木码头和篷船；FFmpeg 质量 3 编码 |
| `illustrations/songkou-preview.svg` | 1200 × 675 静态矢量预览 | 与同主题场景配套的原创矢量插画，画面内标明“场景示意”“艺术复原·非历史照片” |
| `audio/bgm/songkou-sample.mp3` | 24 秒、32 kHz、双声道、96 kbps MP3 样本 BGM | 固定种子与整周期频率合成五声音阶旋律、低音和轻声环境纹理；无语音、无旁白 |

## 复现

```bash
node scripts/asset-build/generate-sample-assets.mjs
node scripts/asset-build/verify-sample-assets.mjs
```

脚本只生成上述一张全景、一张预览和一条样本 BGM；不生成其他章节素材或旁白文件。
