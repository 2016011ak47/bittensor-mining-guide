import { archiveEvidenceIds } from "./evidence";
import type { ChapterDefinition, OccupationDefinition, RouteId } from "./types";

// 场景图使用 Bittensor 官方文档仓库的架构图（latent-to/developer-docs，MIT 许可）
const sCore = "/bittensor-mining-guide/assets/scenes/scene-01-core.jpg";
const sSubnet = "/bittensor-mining-guide/assets/scenes/scene-02-subnet.jpg";
const sMiner = "/bittensor-mining-guide/assets/scenes/scene-03-miner.jpg";
const sValidator = "/bittensor-mining-guide/assets/scenes/scene-04-validator.jpg";
const sEmission = "/bittensor-mining-guide/assets/scenes/scene-05-emission.jpg";
const sFinale = "/bittensor-mining-guide/assets/scenes/scene-05-emission.jpg";
const sArchive = "/bittensor-mining-guide/assets/scenes/scene-05-emission.jpg";

export const chapters: ChapterDefinition[] = [
  {
    id: "core",
    eyebrow: "第一幕 · 主链大厅",
    title: "一台机器与一条链",
    period: "Subtensor · 网络层",
    narration:
      "你站在 Bittensor 的主链大厅。这里不生产 AI 结果，只做三件事：登记参与者、接收权重、发行代币。要弄清挖矿，先要分清主链与子网——主链是账本，子网才是干活的市场。",
    prompt: "点亮大厅里的三处线索：Subtensor、TAO 与子网 owner，弄清楚谁在管规则。",
    mapNodeId: "core",
    panoramaAsset: sCore,
    previewAsset: sCore,
    initialView: { yaw: 0, pitch: 0, hfov: 96 },
    hotspotIds: ["core-subtensor", "core-tao", "core-owner"],
    completion: { type: "investigate", required: ["core-subtensor", "core-tao", "core-owner"] },
  },
  {
    id: "subnet",
    eyebrow: "第二幕 · 子网集群",
    title: "netuid 与它的市场",
    period: "子网 · 独立激励市场",
    narration:
      "走进子网集群，每个舱体是一张 netuid。每个子网自己定义矿工要交什么、验证者怎么打分、奖励怎么分。链不规定任务，任务写在子网代码里——这是 Bittensor 与「跑显卡挖矿」最大的区别。",
    prompt: "找到 netuid、子网机制与 immunity 三条线索，然后选择你的角色。",
    mapNodeId: "subnet",
    panoramaAsset: sSubnet,
    previewAsset: sSubnet,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: ["sn-netuid", "sn-mechanism", "sn-immunity"],
    completion: { type: "investigate", required: ["sn-netuid", "sn-mechanism", "sn-immunity"] },
  },
  {
    id: "miner",
    eyebrow: "第三幕甲 · 矿工线",
    title: "注册、接活、别被淘汰",
    period: "Miner · 贡献者",
    narration:
      "你选择做矿工。注册要付浮动的燃烧费，hotkey 是你的工牌，axon 是验证者找你的门牌。产出不好就会被淘汰——链不区分矿工和验证者，赚得最少的人先出局。",
    prompt: "调查注册燃烧、hotkey、axon 与淘汰机制，走完矿工的第一天。",
    mapNodeId: "miner",
    panoramaAsset: sMiner,
    previewAsset: sMiner,
    initialView: { yaw: -30, pitch: 0, hfov: 90 },
    hotspotIds: ["mi-register", "mi-hotkey", "mi-axon", "mi-evict"],
    completion: { type: "investigate", required: ["mi-register", "mi-hotkey", "mi-axon", "mi-evict"] },
  },
  {
    id: "validation",
    eyebrow: "第三幕乙 · 验证者线",
    title: "打分也是门手艺",
    period: "Validator · 评估者",
    narration:
      "你选择做验证者。质押够多才拿到许可证，每个 tempo 要把对矿工的打分提交上链。Yuma 会把你的评分和别人的评分按质押加权汇总——你的收益取决于你和共识的一致程度，而不是「你觉得自己判断对了」。",
    prompt: "调查 validator permit、set_weights、质押加权与 Yuma，理解打分的经济后果。",
    mapNodeId: "validation",
    panoramaAsset: sValidator,
    previewAsset: sValidator,
    initialView: { yaw: 30, pitch: 0, hfov: 90 },
    hotspotIds: ["va-permit", "va-weights", "va-stake", "va-yuma"],
    completion: { type: "investigate", required: ["va-permit", "va-weights", "va-stake", "va-yuma"] },
  },
  {
    id: "emission",
    eyebrow: "第四幕 · 排放舱",
    title: "每个 tempo 都在分钱",
    period: "Emissions · alpha 与 AMM",
    narration:
      "最后你来到排放舱。每个 tempo，子网把累积的 alpha 拆成 burn、recycle、owner、validator、miner 五份。V440 之后注册子网的成本降向交易费——入口更便宜，但点位只是起点，不是收入流。",
    prompt: "调查 tempo、per-tempo split、alpha/AMM 与 V440，看懂收益从哪来。",
    mapNodeId: "emission",
    panoramaAsset: sEmission,
    previewAsset: sEmission,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: ["em-tempo", "em-split", "em-alpha", "em-v440"],
    completion: { type: "investigate", required: ["em-tempo", "em-split", "em-alpha", "em-v440"] },
  },
  {
    id: "archive",
    eyebrow: "第五幕 · 核验",
    title: "把说法放回证据",
    period: "现在 · 真假档案室",
    narration:
      "一路走来，你听到不少关于挖矿的说法。有的是官方文档原文，有的只是社区实践，有的只是合理推断。把它们分开，你才算真的懂了——这也是判断一个子网值不值得进的方法。",
    prompt: "把五张说法卡分进三个抽屉：官方文档 / 社区实践 / 合理推断。",
    mapNodeId: "archive",
    panoramaAsset: sArchive,
    previewAsset: sArchive,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: [],
    completion: { type: "classify", required: [...archiveEvidenceIds] },
  },
  {
    id: "finale",
    eyebrow: "尾声 · 下一步",
    title: "你已经是能上桌的人",
    period: "从理解到参与",
    narration:
      "你走完了主链、子网、角色与排放。真正的下一步不是背名词，而是选一个子网、读它的机制代码、跑一遍 btcli。Bittensor 的门槛从来不是概念，而是「第一次注册」。",
    prompt: "带走你的结论，也可以回到子网集群走另一条角色线。",
    mapNodeId: "finale",
    panoramaAsset: sFinale,
    previewAsset: sFinale,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: [],
    completion: { type: "read", required: [] },
  },
];

export const occupations: Record<RouteId, OccupationDefinition[]> = {
  miner: [
    {
      id: "model-miner",
      title: "模型矿工",
      description: "自建或微调模型，按子网要求返回推理结果。",
      outcome: "你理解了矿工的核心竞争是「在同一任务上做得更准更快」，而不是硬件暴力。",
      sourceIds: ["S3"],
    },
    {
      id: "data-miner",
      title: "数据/存储矿工",
      description: "提供子网需要的数据或存储资源。",
      outcome: "你发现不同子网的资源需求差异很大，选子网比优化模型更影响收益。",
      sourceIds: ["S3"],
    },
  ],
  validation: [
    {
      id: "strict-validator",
      title: "严格验证者",
      description: "严格按 rubric 打分，只给少数优秀矿工高分。",
      outcome: "你看到评分分布对排放的影响：太严可能偏离共识，收益反而下降。",
      sourceIds: ["S6"],
    },
    {
      id: "consensus-validator",
      title: "共识验证者",
      description: "参考人类抽检与多数验证者的判断来校准自己的评分。",
      outcome: "你理解了「与共识一致」和「判断正确」之间的张力——这正是子网设计要解决的问题。",
      sourceIds: ["S6", "S7"],
    },
  ],
};


