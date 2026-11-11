import { archiveEvidenceIds } from "./evidence";
import type { ChapterDefinition, OccupationDefinition, RouteId } from "./types";

const panoramaAsset = "assets/panoramas/songkou-sample.jpg";
const ancestralPanoramaAsset = "assets/panoramas/ancestral-hall.png";
const previewAsset = "assets/illustrations/songkou-preview.svg";

export const chapters: ChapterDefinition[] = [
  {
    id: "ancestral",
    eyebrow: "第一幕 · 入梅",
    title: "宗祠里的迁徙线",
    period: "唐中后期至宋初 · 河东、赣南与梅州",
    narration: "香火照亮族谱的边角。姓源传说、后世方志记忆与中唐以后的南迁叙事彼此相接。你要先辨认：哪些只能作为宗族记忆，哪些拥有可用于排序的时间锚点。",
    prompt: "调查宗祠中的五处线索，再把三项有年代锚点的迁徙叙事排序。",
    mapNodeId: "ancestral",
    panoramaAsset: ancestralPanoramaAsset,
    previewAsset,
    initialView: { yaw: 0, pitch: 0, hfov: 96 },
    hotspotIds: ["meizhou-gazetteer", "origin-legend", "yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"],
    completion: {
      type: "sequence",
      required: ["yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"],
    },
  },
  {
    id: "dock",
    eyebrow: "第二幕 · 出洋",
    title: "松口码头的水路",
    period: "近现代 · 梅江、韩江与南海",
    narration: "梅江水面泛着薄雾。族谱没有告诉你每一位先人怎样上船，却记下了迁出村落与海外地名。场景中的内河木帆船只是示意；远洋行程通常还需在沿海口岸转轮船，具体口岸与船期未详。",
    prompt: "调查水路、家书与船票，选择马来亚或澳大利亚。",
    mapNodeId: "dock",
    panoramaAsset,
    previewAsset,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: ["songkou-route", "qiaopi-letter", "passage-ticket"],
    completion: {
      type: "investigate",
      required: ["songkou-route", "qiaopi-letter", "passage-ticket"],
    },
  },
  {
    id: "malaysia",
    eyebrow: "第三幕甲 · 南洋",
    title: "锡湖、橡胶与宗亲网络",
    period: "19世纪中叶以后 · 马来亚",
    narration: "船靠岸时，热带的潮气裹着锡米、橡胶和柴油的味道。古氏族谱记下吉打、霹雳、芙蓉、柔佛与吉隆坡；你将选择一个起点，但不要把时代背景误当成某个真人的完整履历。",
    prompt: "选择一份营生，调查五处场景，理解宗亲网络和家庭联系。",
    mapNodeId: "malaysia",
    panoramaAsset,
    previewAsset,
    initialView: { yaw: -30, pitch: 0, hfov: 90 },
    hotspotIds: ["kedah-branch", "perak-tin", "seremban-war", "tin-rubber-economy", "clan-network"],
    completion: {
      type: "occupation",
      required: ["kedah-branch", "perak-tin", "seremban-war", "tin-rubber-economy", "clan-network"],
    },
  },
  {
    id: "australia",
    eyebrow: "第三幕乙 · 澳洲",
    title: "金矿、海关与唐人街",
    period: "1850年代以后 · 澳大利亚",
    narration: "澳大利亚的关卡并不只查行李，也查面孔、指纹与去留资格。族谱只留下古淡权、古宝铮、古泽瀛等迁澳姓名；你要借有据的华人史，理解他们可能面对的时代。",
    prompt: "通过海关检查，选择一份营生，调查五处场景。",
    mapNodeId: "australia",
    panoramaAsset,
    previewAsset,
    initialView: { yaw: 30, pitch: 0, hfov: 90 },
    hotspotIds: ["gu-australia", "gold-rush", "customs-file", "little-bourke", "transnational-life"],
    completion: {
      type: "occupation",
      required: ["gu-australia", "gold-rush", "customs-file", "little-bourke", "transnational-life"],
    },
  },
  {
    id: "archive",
    eyebrow: "第四幕 · 核验",
    title: "把故事放回档案",
    period: "现在 · 史料抽屉",
    narration: "一盏冷白灯照在桌面上。你收集到的材料并不都属于同一证据层级。把它们分开，才能让游戏里的故事经得起追问。",
    prompt: "将六张材料卡分入三个抽屉。",
    mapNodeId: "archive",
    panoramaAsset,
    previewAsset,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: [],
    completion: { type: "classify", required: [...archiveEvidenceIds] },
  },
  {
    id: "finale",
    eyebrow: "尾声 · 留一条回去的路",
    title: "迁徙不是一张单程票",
    period: "从梅州出发，在海两端生活",
    narration: "有人留在矿区，有人转入商号，有人在唐人街的后屋做木工。迁徙不是“离开故乡”的同义词，而是可能的汇款、返乡、再入境、战争与家庭选择交织的一条长线。",
    prompt: "带走你的结论，也可以回到码头走另一条路线。",
    mapNodeId: "finale",
    panoramaAsset,
    previewAsset,
    initialView: { yaw: 0, pitch: 0, hfov: 90 },
    hotspotIds: [],
    completion: { type: "read", required: [] },
  },
];

export const occupations: Record<RouteId, OccupationDefinition[]> = {
  malaysia: [
    {
      id: "mine",
      title: "矿区劳工",
      description: "这条分支把人物放进族谱地名“大霹雳开锡湖”所提示的锡矿区域；它不代表古其涌本人的职业。",
      outcome: "你熟悉了矿区的班次与同乡网络，也开始明白“抵达锡矿”不等于“拥有锡矿”。矿工、承包商、商贩和矿主是不同处境。",
      sourceIds: ["S2", "S3", "S4"],
    },
    {
      id: "plantation",
      title: "种植园工",
      description: "割胶、除草、运输，在热带天气中换取固定但微薄的收入。",
      outcome: "若劳动有结余，复合人物可能通过同乡或侨批渠道汇款；本课没有古家的具体汇款记录。橡胶园让部分人留下，却没有立刻带来土地。",
      sourceIds: ["S3", "S4"],
    },
    {
      id: "shop",
      title: "杂货铺帮手（合理推断）",
      description: "这是复合人物的合理推断支线：同乡网络可能帮助新客进入街市看店、记账或送货，但本课没有古家经营杂货铺的直接证据。",
      outcome: "你尝试借宗亲与同乡关系进入城市商业，也看到赊账与信任如何运作。这条分支不证明任何古姓人物开过杂货铺，也不能断言其收入一定优于矿区或胶园。",
      sourceIds: ["S3"],
    },
  ],
  australia: [
    {
      id: "garden",
      title: "菜园与农牧劳动",
      description: "在城郊菜园、牧场或农场做工，收入随季节与市场波动。",
      outcome: "你熟悉了土地与市场。在白澳政策时期，缺乏居留证明或非本地出生者往往面临更大的离境与再入境不确定性。",
      sourceIds: ["S5"],
    },
    {
      id: "workshop",
      title: "家具作坊",
      description: "在唐人街附近学习木工、上漆与订单交付，把家乡手艺变成城市生意。",
      outcome: "作坊让你进入城市商业网络，也让你看到华人社区的社团、教堂、宗亲与互助网络。",
      sourceIds: ["S5", "S6"],
    },
    {
      id: "herbalist",
      title: "草药铺学徒",
      description: "辨认药材、接待同乡顾客，在正式医疗资源之外提供熟悉的照护方式。",
      outcome: "草药铺既是生意，也是知识网络。店里的语言、账本和药柜共同保存了移民生活的细节。",
      sourceIds: ["S6"],
    },
  ],
};
