import type { AssetRef, MapNodeDefinition, RouteDefinition } from "./types";

export const mapNodes: MapNodeDefinition[] = [
  {
    id: "core",
    chapterId: "core",
    title: "主链大厅",
    period: "Subtensor",
    x: 20,
    y: 40,
    previewText: "登记参与者、接收权重、发行代币——主链是账本，不是任务市场。",
    evidenceStatus: "官方文档：网络层定义",
  },
  {
    id: "subnet",
    chapterId: "subnet",
    title: "子网集群",
    period: "netuid",
    x: 38,
    y: 28,
    previewText: "每个 netuid 是一个独立激励市场，任务与评分规则写在子网代码里。",
    evidenceStatus: "官方文档：子网机制",
  },
  {
    id: "miner",
    chapterId: "miner",
    title: "矿工工作台",
    period: "Miner",
    x: 58,
    y: 64,
    previewText: "注册燃烧、hotkey、axon 与淘汰——矿工的第一天。",
    evidenceStatus: "官方文档：挖矿指南",
  },
  {
    id: "validation",
    chapterId: "validation",
    title: "验证者控制台",
    period: "Validator",
    x: 76,
    y: 30,
    previewText: "validator permit、set_weights 与 Yuma：打分如何变成排放。",
    evidenceStatus: "开发者文档：验证者",
  },
  {
    id: "emission",
    chapterId: "emission",
    title: "排放分配舱",
    period: "Emissions",
    x: 80,
    y: 62,
    previewText: "每个 tempo 分五份，alpha 与 AMM 决定子网的经济价值。",
    evidenceStatus: "官方文档：排放与 dTAO",
  },
  {
    id: "archive",
    chapterId: "archive",
    title: "真假档案室",
    period: "核验",
    x: 52,
    y: 12,
    previewText: "官方文档 / 社区实践 / 合理推断——把说法放回证据。",
    evidenceStatus: "三级证据分类",
  },
  {
    id: "finale",
    chapterId: "finale",
    title: "下一步",
    period: "参与",
    x: 92,
    y: 46,
    previewText: "从理解到参与：选子网、读机制、跑 btcli。",
    evidenceStatus: "基于已读材料的回顾",
  },
];

export const routes: RouteDefinition[] = [
  {
    id: "miner",
    fromNode: "subnet",
    toNode: "miner",
    lineStyle: "dashed",
    evidenceStatus: "context",
    sourceIds: ["S3"],
  },
  {
    id: "validation",
    fromNode: "subnet",
    toNode: "validation",
    lineStyle: "dashed",
    evidenceStatus: "context",
    sourceIds: ["S6"],
  },
];

export const sampleAssets: AssetRef[] = [
  { src: "assets/panoramas/songkou-sample.jpg", kind: "image", provenanceId: "sample-assets" },
  { src: "assets/illustrations/songkou-preview.svg", kind: "image", provenanceId: "sample-assets" },
  { src: "assets/audio/bgm/songkou-sample.mp3", kind: "audio", provenanceId: "sample-assets" },
];
