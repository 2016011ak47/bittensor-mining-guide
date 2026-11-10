# 古舟渡海 Immersive Web Tower Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 将《古舟渡海》完整迁移为保留全部史料、人物、三级证据和两条海外路线的 Pannellum 单文件离线历史课件。

**Architecture:** `src/content/` 提供只读内容和冻结契约；纯 TypeScript 剧情、存档与媒体模块不操作场景渲染；地图、Pannellum 和档案通过事件连接，唯一集成点为 AppShell。M8 先实现并实测松口纵切，再在同一工作包接通其余章节；M9 最后删除 Three.js、旧合成音频并执行单 HTML 离线验收。

**Tech Stack:** TypeScript、Vite、Vitest、Pannellum、原生 SVG/Pointer Events、HTML Audio、localStorage、Chrome DevTools Protocol smoke。

---

## 文件地图与固定契约

### 新建/修改文件

- M0：`src/content/types.ts`（共享类型）、`sources.ts`（S1–S7 原文迁移）、`evidence.ts`（18 个热点史料与三级证据）、`chapters.ts`（章节和素材引用）、`map.ts`（节点与路线）、`index.ts`（只读查询）、`content.test.ts`（完整性测试）。
- M1：`src/story/types.ts`、`StoryEngine.ts`、`StoryEngine.test.ts`；不修改 DOM 或旧 `src/game/state.ts`。
- M2：`src/panorama/types.ts`、`PannellumAdapter.ts`、`PanoramaView.ts`、`panorama.test.ts`；只新增 `pannellum` 依赖。
- M3：`src/map/MapView.ts`、`mapView.test.ts`；原生 SVG 地图与预览。
- M4：`src/archive/ArchivePanel.ts`、`archive.test.ts`；档案卡、分类、来源和焦点返回。
- M5：`src/persistence/SaveRepository.ts`、`SaveRepository.test.ts`；`schemaVersion: 1`、校验、迁移、安全重置和内存降级。
- M6：`assets/panoramas/songkou-sample.jpg`、`assets/illustrations/songkou-preview.svg`、`assets/audio/bgm/songkou-sample.mp3`、`assets/provenance/sample-assets.json`、`scripts/asset-build/create-sample-assets.mjs`；一张全景、一条 BGM，旁白只留清单接口。
- M7：`src/media/types.ts`、`MediaDirector.ts`、`MediaDirector.test.ts`；本地 BGM、旁白接口、字幕和降级。
- M8：`src/app/AppShell.ts`、`src/main.ts`、`src/styles/tokens.css`、`layout.css`、`components.css`、`src/styles.css`、`index.html`、`README.md`；唯一入口接线，先松口后全章节。
- M9：`scripts/offline-smoke.mjs`、重写 `scripts/smoke.mjs` 与 `browser-smoke.mjs`、更新 `scripts/copy-singlefile.mjs`、`vite.config.ts`、`package.json`、`package-lock.json`；删除 `src/three/`、`src/audio/`、`src/game/` 和 Three 依赖。

### M0 冻结的类型签名

```ts
export type ChapterId = "ancestral" | "dock" | "malaysia" | "australia" | "archive" | "finale";
export type TopView = "intro" | "map" | "scene" | "finale";
export type RouteId = "malaysia" | "australia";
export type EvidenceKind = "source" | "context" | "inference";
export interface ViewAngle { yaw: number; pitch: number; hfov: number }
export interface AssetRef { src: string; kind: "image" | "audio"; provenanceId: string }
export interface ChapterDefinition {
  id: ChapterId; title: string; eyebrow: string; period: string;
  narration: string; prompt: string; mapNodeId: string;
  panoramaAsset: string; previewAsset: string; narrationAsset?: string;
  initialView: ViewAngle; hotspotIds: string[];
  completion: { type: "investigate" | "sequence" | "route" | "occupation" | "classify" | "read"; required: string[] };
}
export interface MapNodeDefinition {
  id: string; chapterId?: ChapterId; title: string; period: string;
  x: number; y: number; previewText: string; evidenceStatus: string;
}
export interface RouteDefinition {
  id: string; fromNode: string; toNode: string; lineStyle: "solid" | "dashed";
  evidenceStatus: EvidenceKind; sourceIds: string[];
}
export interface HotspotDefinition {
  id: string; chapterId: ChapterId; yaw: number; pitch: number; label: string;
  icon: "scroll" | "home" | "ship" | "pickaxe" | "landmark" | "file";
  evidenceId: string;
}
export interface EvidenceDefinition {
  id: string; title: string; summary: string; detail: string;
  kind: EvidenceKind; sourceIds: string[]; personNames: string[];
}
export interface ChapterProgress {
  investigated: string[]; step: number; complete: boolean; view?: ViewAngle;
}
export interface StoryState {
  view: TopView; currentChapter: ChapterId | null; selectedNode: string | null;
  chapters: Record<ChapterId, ChapterProgress>; evidence: string[];
  route: RouteId | null; completedRoutes: RouteId[];
  choices: Record<string, string>; categories: Record<string, EvidenceKind>;
  order: string[];
}
export type StoryAction =
  | { type: "START" } | { type: "SELECT_NODE"; nodeId: string }
  | { type: "ENTER_CHAPTER"; chapterId: ChapterId }
  | { type: "INVESTIGATE"; hotspotId: string }
  | { type: "SEQUENCE"; hotspotId: string }
  | { type: "CHOOSE_ROUTE"; route: RouteId }
  | { type: "CHOOSE_OCCUPATION"; route: RouteId; occupationId: string }
  | { type: "CATEGORIZE"; evidenceId: string; category: EvidenceKind }
  | { type: "SET_VIEW"; chapterId: ChapterId; view: ViewAngle }
  | { type: "RETURN_MAP" } | { type: "SHOW_FINALE" } | { type: "RESET" };
```

`StoryEngine` 导出 `createStoryState()`、`reduceStory(state, action)`、`getNodeStatus(state, nodeId)`；地图只消费 `locked | available | current | complete`。素材路径均指向 M6 的本地样本，档案和尾声可复用预览图，不新增批量素材。

## M0：内容与共享契约

**Files:** 上述 `src/content/*`；保留 `src/game/content.ts` 直至 M9。

- [ ] 先写 `content.test.ts`，断言 7 个来源、18 个证据、真实姓名 `古云应/古延绶/古成之/古其涌/古春荣/古淡权/古宝铮/古泽瀛`、两条路线、三种证据类型和六个分类答案完整存在。
- [ ] 运行 `npx vitest run src/content/content.test.ts`，预期因模块不存在而失败。
- [ ] 将 `src/game/content.ts` 的 S1–S7、18 个热点正文、6 个职业、章节叙述、分类答案逐项迁移；不压缩或改写史料结论。将旧 `position` 改成松口三点 `songkou-route(-45,0)`、`qiaopi-letter(0,-5)`、`passage-ticket(45,0)`，其他章节使用分散的合法 yaw/pitch。
- [ ] 在 `index.ts` 提供 `getChapter`、`getEvidence`、`getHotspot`、`getSource`、`getChapterHotspots`、`occupations`、`expectedCategories`，所有查询返回定义或 `undefined`。
- [ ] 运行 `npx vitest run src/content/content.test.ts && npx tsc --noEmit`，预期通过；提交 `feat: freeze immersive content contracts`。

## M1：纯剧情状态机

**Files:** `src/story/types.ts`、`StoryEngine.ts`、`StoryEngine.test.ts`。

- [ ] 写失败测试：初始 `intro`；`START` 到地图；节点选择只预览；进入松口；重复调查不重复计数；三热点后松口完成；返回地图保留进度；梅州排序错误清空；路线与职业分别保留；两条路线均可重游；六卡全部分类正确后解锁结局；未知热点和无效动作不变。
- [ ] 实现 `createStoryState` 为所有章节建立空进度；`reduceStory` 使用不可变更新，仅接受当前章热点，完成条件由 M0 数据驱动。
- [ ] 实现解锁：开场后梅州与松口可进入；松口完成后两条海外路线可进入；任一海外章节完成可进档案室；分类完成可进入结局。地图导航不覆盖已选路线或已调查证据。
- [ ] 运行 `npx vitest run src/story/StoryEngine.test.ts && npx tsc --noEmit`；提交 `feat: add data-driven story engine`。

## M2：Pannellum 全景与静态降级

**Files:** `src/panorama/*`、`package.json`、`package-lock.json`。

- [ ] 添加公开 released 版 `pannellum`，不添加 Three；运行 `npm install pannellum@2.5.6 --save` 并确认 lockfile 只含该新增运行依赖及其必要传递依赖。
- [ ] 写适配器测试：WebGL/构造器失败时回调 `onFallback`；热点只发出 ID；`setView/getView` 保留 yaw/pitch/hfov；重复挂载和 `destroy()` 不残留监听器。
- [ ] `PannellumAdapter` 动态调用本地打包的 Pannellum，配置 `type: "equirectangular"`、`autoLoad: true`、`showZoomCtrl: false`，业务热点使用 `createHotSpot` 的 `clickHandlerFunc`；捕获构造/加载失败，不用在线 URL。
- [ ] `PanoramaView` 渲染容器、明确标注“场景示意/艺术复原”的静态预览降级和等价 HTML 热点清单；场景切换时保存旧视角并恢复目标视角。
- [ ] 运行 `npx vitest run src/panorama/panorama.test.ts && npm run build`；提交 `feat: add offline panorama adapter`。

## M3：SVG 迁徙地图

**Files:** `src/map/MapView.ts`、`mapView.test.ts`。

- [ ] 写失败测试：节点点击仅回调 `onSelect`；进入按钮回调 `onEnter`；状态来自传入的 `getNodeStatus`；路线按 `source/context/inference` 显示图例；等价列表与 SVG 节点一致。
- [ ] 用内联 SVG 绘制梅州、松口、马来亚、澳大利亚、档案室及路线；不请求瓦片。实线仅用于直接记录，时代通道用虚线并附来源说明。
- [ ] 用 Pointer Events + pointer capture 实现拖动，Wheel 和双指距离实现缩放；限制缩放 1–4，按钮提供等价缩放；预览含时期、进度和明确进入按钮。
- [ ] 运行 `npx vitest run src/map/mapView.test.ts && npx tsc --noEmit`；提交 `feat: add accessible migration map`。

## M4：档案与证据分类

**Files:** `src/archive/ArchivePanel.ts`、`archive.test.ts`。

- [ ] 写失败测试：三级标签和 S1–S7 来源完整；打开热点档案只显示对应证据；分类发出动作而不直接改状态；关闭回调保留调用方上下文；无证据时有可理解空态。
- [ ] 实现 dialog 语义、Escape/关闭按钮、焦点进入与返回；真实人物档案与复合人物说明分开展示；外部来源仅显示文本，不用运行时链接触发网络。
- [ ] 档案室呈现六卡分类、当前结果、路线回顾和个人迁徙年表；AI/程序示意图只标“场景示意/艺术复原”，不进入史料分类。
- [ ] 运行 `npx vitest run src/archive/archive.test.ts && npx tsc --noEmit`；提交 `feat: add evidence archive panel`。

## M5：版本化存档

**Files:** `src/persistence/SaveRepository.ts`、`SaveRepository.test.ts`。

- [ ] 写失败测试：合法 v1 往返；刷新后恢复当前视图、章节证据、路线、分类、视角和设置；损坏 JSON、错误字段和未知版本安全回退；localStorage 读写抛错时内存会话仍可玩；重置只删除本课件 key。
- [ ] 定义 `SaveData { schemaVersion: 1, story: StoryState, settings: MediaSettings, mapView: {x,y,scale}, updatedAt: string }`，存储 key 固定为 `guzhou-duhai.save.v1`；白名单重建对象，不直接信任 parsed 数据。
- [ ] 提供 `load()`、`save(data)`、`clear()`、`isPersistent`；旧 v0 若存在先迁移可验证字段，否则保留原值备份到 `guzhou-duhai.save.backup` 后使用新状态。
- [ ] 运行 `npx vitest run src/persistence/SaveRepository.test.ts && npx tsc --noEmit`；提交 `feat: add versioned local saves`。

## M6：仅一份离线样本素材

**Files:** M6 文件地图列出的素材、来源记录与本地制作脚本。

- [ ] 脚本用本地确定性绘制生成 2:1 松口艺术全景、静态 SVG 预览和一条短循环样本 BGM；不调用 AI API、不读取环境密钥、不生成其他章节素材。若无图像编码库，使用项目已有工具或标准库生成合法 PNG/JPEG，不新增未声明依赖。
- [ ] 全景控制在 2 MB 内，BGM 使用压缩音频；`sample-assets.json` 记录工具、日期、用途、人工修改和授权，明确全部画面为“场景示意/艺术复原”。
- [ ] 内容清单只引用一张全景和一条 BGM；`narrationAsset` 暂缺，由 M7 使用完整字幕接口，不伪造旁白音频。
- [ ] 运行 `node scripts/asset-build/create-sample-assets.mjs`，检查文件可解码且尺寸/大小符合约束；提交 `chore: add single offline sample asset set`。

## M7：媒体运行与字幕

**Files:** `src/media/*`。

- [ ] 写失败测试：用户手势前不播放；BGM 与旁白独立音量、总静音、字幕开关；同章不叠播；切章停旧旁白；音频 reject 时保留字幕并报告降级；无旁白素材不调用 speechSynthesis。
- [ ] 定义 `MediaSettings { bgmEnabled, narrationEnabled, muted, subtitles, bgmVolume, narrationVolume, largeText }` 与 `MediaStatus { audioAvailable, persistenceMessage? }`。
- [ ] `MediaDirector` 使用两个 HTMLAudioElement，本地 `src` 由构建内联；提供 `unlock()`、`setChapter()`、`setSettings()`、`playNarration(asset, subtitle)`、`stopNarration()`、`dispose()`；短淡入淡出，旁白时降低 BGM。
- [ ] 每条章节叙述始终有完整字幕；样本 BGM 可复用于章节，缺失旁白时仅字幕；删除浏览器语音路径由 M9 完成。
- [ ] 运行 `npx vitest run src/media/MediaDirector.test.ts && npx tsc --noEmit`；提交 `feat: add local media director`。

## M8：AppShell 松口纵切与全章节迁移

**Files:** `src/app/AppShell.ts`、`src/main.ts`、`src/styles/*`、`src/styles.css`、`index.html`、`README.md`。

- [ ] 先写浏览器 smoke 所需的稳定选择器：`[data-node="dock"]`、`[data-action="enter-chapter"]`、`#panorama-root`、`[data-hotspot-id]`、`[data-action="open-archive"]`、`[data-action="close-archive"]`、`[data-action="return-map"]`、`[data-progress="dock"]`、`[data-action="continue"]`。
- [ ] 实现 `intro/map/scene/finale` 视图协调、统一动作分发、自动保存、继续/确认重开、地图/档案/声音/全屏控制。AppShell 不复制状态机内部规则；档案打开返回不重播旁白，全景视角通过 StoryState 保存。
- [ ] **松口闸门：** 仅启用地图到松口的交互路径，实测“节点→预览→可拖动全景→三个史料热点→档案打开返回→地图进度→刷新恢复”；接样本 BGM 和旁白字幕接口。记录桌面 1440×900、手机 390×844、WebGL/音频/存储降级结果。
- [ ] 松口闭环通过后，在同一 mission 启用梅州时间线、松口路线选择、马来亚/澳大利亚职业与五热点、档案室六卡分类、两条路线重游和结局年表；所有内容来自 M0，不另造真人履历。
- [ ] 视觉延续宣纸、墨绿、朱砂、海水蓝、铜金，Lucide 功能图标；场景优先于装饰卡片，热点有默认/悬停/焦点/已调查状态，支持大字、减少动态、键盘和手机。
- [ ] 更新 README 为 Pannellum 单 HTML 使用与开发说明，删除“Three.js/程序音乐/浏览器语音”描述。
- [ ] 运行 `npm test && npm run build`，以及当前 smoke 的松口闭环与全路线浏览器检查；提交 `feat: integrate immersive offline courseware`。

## M9：清除旧实现、单文件与最终离线验收

**Files:** M9 文件地图；删除 `src/three/**`、`src/audio/**`、`src/game/**`，更新构建配置与依赖锁。

- [ ] 删除 Three 场景、旧程序合成音频和旧状态入口；执行 `npm uninstall three @types/three`，检查 `npm ls three @types/three` 无安装项，源码与最终 HTML 不含 Three 运行路径。
- [ ] 保留 `vite-plugin-singlefile` 和 `assetsInlineLimit: 100_000_000`；确保 Pannellum CSS、JS、全景、预览、BGM 全内联，无运行时 `fetch`、外部字体、在线来源链接自动请求或 API key。
- [ ] 重写 `smoke.mjs`：通过 `file://` 打开根目录最终 HTML，记录所有 `Network.requestWillBeSent`，只接受初始 `file:` 和 `data:`/`blob:`；完整跑松口刷新闭环、马来西亚路线、澳大利亚路线、档案分类和结局。
- [ ] 增加降级用例：禁用 WebGL、强制 audio play reject、localStorage 抛错；分别完成热点调查且控制台无未处理异常。1440×900 与 390×844 断言 `document.documentElement.scrollWidth <= innerWidth`，并截取最终验收图到 `artifacts/`。
- [ ] 执行 `npm test && npm run build && node scripts/browser-smoke.mjs "$(pwd)/古舟渡海_交互课件.html"`；预期测试全绿、构建成功、两条路线与松口刷新闭环通过、零运行时网络请求。
- [ ] 检查最终 HTML 小于 30 MB、单张全景小于 2 MB；提交 `test: verify fully offline immersive release`。

## Tower 执行与审查顺序

1. M0 先完成规格审查和质量审查并合并。
2. M1、M2、M3、M4、M6 并行；M5 依赖 M1，M7 依赖 M0 与 M6。每个 mission 都由独立 reviewer 先做规格符合性审查，再做代码质量/测试审查；修复后重新审查，只有 clean + merge 才合并。
3. M8 在 M1–M5、M7 合并后启动；worker 必须先报告松口闸门实测，再扩展其余章节，仍由同一独立分支完成两阶段审查。
4. M9 在 M8 合并后启动，最终删除旧实现并执行全部验收。
5. Tower 只通过 TowerMerge/TowerRebase 集成，不手工执行 Git 合并；最终报告每个 mission 的提交、测试和未解决项。

## 假设

- 用户已批准两份现有设计/架构文档，并明确要求计划后直接执行，因此不再设置确认等待点。
- 首张全景和 BGM 均为本地样本而非正式批量 AI 素材；正式旁白暂不生成，但完整字幕和本地音频接口必须可验收。
- 其余章节复用同一张明确标注的艺术示意全景及不同视角，不批量制作素材；这不减少任何史料、剧情或路线。
- 外部来源在成品中作为可阅读文本保留，点击不成为完成流程或运行时的网络依赖。
