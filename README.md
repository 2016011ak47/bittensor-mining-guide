# Bittensor Mining 模拟器（Gamified Mining Guide）

> 参赛项目：Proof of Intelligence: AI Ideathon（赛道二：工具与基础设施 · 游戏化 Bittensor Mining 指南）
> 作者：赖衡（单人）
> 在线体验：https://2016011ak47.github.io/bittensor-mining-guide/

一个**游戏化、交互式**的 Bittensor 挖矿学习体验：用五个场景、二十张概念卡和一次真假分类挑战，把「子网怎么运转、矿工怎么赚钱、验证者怎么打分、排放怎么分」走一遍。

## 为什么做这个

Bittensor 的上手门槛不在概念，而在**第一次跑通**：btcli、netuid、hotkey、权重、Yuma、alpha、AMM——名词太多，文档太散。新人需要的是「走一遍」，不是再读一遍白皮书。

本项目的做法：把官方文档拆成**可点、可查、可验证**的交互流程，每个概念都标注**来源等级**（官方文档 / 社区实践 / 合理推断），让学习者在 20 分钟内建立正确的心理模型。

## 游戏化机制（六种玩法）

| 玩法 | 对应交互 | 在学习里的作用 |
|---|---|---|
| **调查（investigate）** | 在场景中点开热区，收集概念卡 | 把名词和场景绑定，建立空间记忆 |
| **路线（route）** | 选矿工线或验证者线 | 同一套机制，两个视角 |
| **角色（occupation）** | 选具体的角色卡 | 把抽象角色落到具体处境 |
| **分类（classify）** | 把 5 条说法分进「官方文档/社区实践/合理推断」 | 训练判断信息可信度 |
| **进度（save）** | localStorage 自动保存 | 可中断、可继续 |
| **档案（archive）** | 随时打开概念卡核对来源 | 学习即查证 |

## 内容结构（5 个场景）

1. **主链大厅**：Subtensor 是账本，TAO 是计价单位，owner 定义机制
2. **子网集群**：netuid、子网机制、immunity
3. **矿工线**：注册燃烧、hotkey、axon、淘汰
4. **验证者线**：validator permit、set_weights、质押加权、Yuma
5. **排放舱**：tempo、per-tempo split、alpha/AMM、V440
6. **真假档案室**：5 条说法分类挑战
7. **结局**：你的学习路线 + 下一步（选子网、跑 btcli）

## 技术实现

- **Vite + TypeScript**，零运行时依赖（除 UI/全景库），构建产物是**单个 HTML 文件**（723 KB），可离线打开
- 模块化架构：`content/`（内容数据）与 `story/`（状态机）分离，改内容不动逻辑
- 无障碍：键盘可操作、列表等价入口、字幕、大字模式、全屏
- 部署：GitHub Pages（`docs/` 目录，纯静态）

```
src/
  content/     # 章节、地图节点、概念卡、来源（纯数据）
  story/       # 状态机：解锁、调查、路线、分类
  map/         # SVG 概念地图
  panorama/    # 场景视图（Pannellum 适配器 + 降级）
  archive/     # 概念档案面板
  media/       # BGM / 旁白 / 字幕
  persistence/ # localStorage 存档
  app/         # AppShell 集成
```

## 本地运行

```bash
npm install
npm run dev      # 开发
npm run build    # 构建单文件（dist/index.html）
```

## 素材与来源

- **场景图**：Bittensor 官方文档仓库 [latent-to/developer-docs](https://github.com/latent-to/developer-docs) 的架构图（`static/img/docs/*.svg`，MIT 许可）：
  - `Bittensor-ecosystem-top-level.svg`（生态总览）
  - `building-blocks-first.svg`（构建模块）
  - `coldkey-hotkey-pairing.svg`（密钥配对）
  - `components-of-incentive-mechanism.svg`（激励机制组件）
  - `bittensor-block-diagram.svg`（区块图）
  - `2-prompting-subnet-high-level.svg`（子网高层图）
  - `commit-reveal-v4.svg`（commit-reveal）
- **概念内容**：Bittensor 官方文档（network / emissions / mining / burn / V440）与开发者文档，逐条标注在概念卡内
- **工程骨架**：改造自作者此前的交互课件《古舟渡海》（客家史），沿用其游戏化状态机与无障碍设计

## 已知边界（诚实说明）

- 未连接 Bittensor 测试网（下一版：btcli 注册 + 真实权重提交）
- 场景为 2D 概念图 + 静态示意，非 360° 实景
- 内容为教学简化，具体参数以官方文档为准

