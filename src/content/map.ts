import type { AssetRef, MapNodeDefinition, RouteDefinition } from "./types";

export const mapNodes: MapNodeDefinition[] = [
  {
    id: "ancestral",
    chapterId: "ancestral",
    title: "梅州宗祠",
    period: "唐末至宋初",
    x: 24,
    y: 32,
    previewText: "从地方俗谚、姓源叙事和南迁谱系辨认古氏入梅的时间锚点。",
    evidenceStatus: "族谱与地方文献互证",
  },
  {
    id: "dock",
    chapterId: "dock",
    title: "松口码头",
    period: "近现代",
    x: 36,
    y: 48,
    previewText: "从地方史线索辨认可能的出洋方向，再选择南洋或澳洲分支；具体口岸与船期未详。",
    evidenceStatus: "时代通道；个体行程需另证",
  },
  {
    id: "malaysia",
    chapterId: "malaysia",
    title: "马来亚",
    period: "19世纪中叶以后",
    x: 48,
    y: 76,
    previewText: "阅读吉打、霹雳、芙蓉等地名录，理解锡矿、胶园与宗亲网络。",
    evidenceStatus: "族谱明确记载迁往地点；今地名与历史地名已区分",
  },
  {
    id: "australia",
    chapterId: "australia",
    title: "澳大利亚",
    period: "1850年代以后",
    x: 82,
    y: 80,
    previewText: "以三个迁澳姓名为锚点，阅读淘金、移民限制与唐人街历史。",
    evidenceStatus: "族谱明确记载迁往澳大利亚；个人职业与经历未详",
  },
  {
    id: "archive",
    chapterId: "archive",
    title: "档案室",
    period: "现在",
    x: 62,
    y: 24,
    previewText: "把族谱/文献记载、时代背景与合理推断分开，核验故事中的证据边界。",
    evidenceStatus: "三级证据分类",
  },
  {
    id: "finale",
    chapterId: "finale",
    title: "迁徙年表",
    period: "从梅州出发，在海两端生活",
    x: 82,
    y: 42,
    previewText: "回顾所选路线，理解汇款、返乡与再入境构成的跨国生活。",
    evidenceStatus: "基于已读材料的路线回顾",
  },
];

export const routes: RouteDefinition[] = [
  {
    id: "malaysia",
    fromNode: "dock",
    toNode: "malaysia",
    lineStyle: "dashed",
    evidenceStatus: "inference",
    sourceIds: ["S2", "S3"],
  },
  {
    id: "australia",
    fromNode: "dock",
    toNode: "australia",
    lineStyle: "dashed",
    evidenceStatus: "inference",
    sourceIds: ["S2", "S5"],
  },
];

export const sampleAssets: AssetRef[] = [
  {
    src: "assets/panoramas/ancestral-hall.png",
    kind: "image",
    provenanceId: "sample-assets",
  },
  {
    src: "assets/panoramas/songkou-sample.jpg",
    kind: "image",
    provenanceId: "sample-assets",
  },
  {
    src: "assets/illustrations/songkou-preview.svg",
    kind: "image",
    provenanceId: "sample-assets",
  },
  {
    src: "assets/audio/bgm/songkou-sample.mp3",
    kind: "audio",
    provenanceId: "sample-assets",
  },
];
