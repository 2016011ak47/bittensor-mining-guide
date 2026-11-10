import { describe, expect, it } from "vitest";
import {
  archiveEvidenceIds,
  chapters,
  evidence,
  expectedCategories,
  getChapter,
  getChapterHotspots,
  getEvidence,
  getHotspot,
  getSource,
  hotspots,
  mapNodes,
  occupations,
  routes,
  sampleAssets,
  sources,
} from "./index";

const sourceSnapshot = [
  {
    id: "S1",
    short: "南方+",
    title: "客家姓氏故事·古：遍布全球20多个国家，超七成古姓人根在梅州",
    publisher: "南方+",
    date: "2019-11-21",
    url: "http://static.nfapp.southcn.com/content/201911/21/c2827054.html",
    note: "地方媒体对梅州古氏源流、堂号、人物与全球分布的采访报道。",
  },
  {
    id: "S2",
    short: "古小彬整理",
    title: "广东省梅县区、梅江区古氏概况",
    publisher: "搜狐 · 学研园",
    date: "2022-02-01",
    url: "https://www.sohu.com/a/520242480_120648436",
    note: "宗族谱系整理材料，列有迁往马来西亚、澳大利亚等地的人名和支系。",
  },
  {
    id: "S3",
    short: "新华社",
    title: "列国鉴·马来西亚：三大支柱助马来西亚华人文化传承",
    publisher: "新华网",
    date: "2024-06-18",
    url: "http://www.news.cn/world/20240618/02128f3a69704deb8b6da1c2f0aa1229/c.html",
    note: "介绍下南洋历史、早期锡矿与种植园劳动，以及华人社团、华校和媒体。",
  },
  {
    id: "S4",
    short: "中新网",
    title: "马来西亚侨领吴德芳：造一间华人历史教室",
    publisher: "中国新闻网",
    date: "2019-10-14",
    url: "https://www.chinanews.com/hr/2019/10-14/8978195.shtml",
    note: "以金山沟模型说明锡矿和橡胶园对早期马来西亚华人的重要性。",
  },
  {
    id: "S5",
    short: "澳大利亚国家档案馆",
    title: "Chinese-Australian Journeys: Records on Travel, Migration, and Settlement, 1860-1975",
    publisher: "National Archives of Australia",
    date: "2005",
    url: "https://www.naa.gov.au/help-your-research/research-guides/chinese-australian-journeys-records-travel-migration-and-settlement",
    note: "287页研究指南，记录淘金、农牧劳动、城市聚居、跨国旅行与移民限制。",
  },
  {
    id: "S6",
    short: "澳大利亚华人博物馆",
    title: "The Museum Collection",
    publisher: "Museum of Chinese Australian History",
    date: "2020，2026年更新",
    url: "https://www.chinesemuseum.com.au/allcollections",
    note: "馆藏涉及淘金、草药、家具制造、唐人街商业与华人家庭。",
  },
  {
    id: "S7",
    short: "澳大利亚国家档案馆",
    title: "Challenging stereotypes: Chinese migrant photographs",
    publisher: "National Archives of Australia",
    date: "2026-02-26",
    url: "https://www.naa.gov.au/blog/challenging-stereotypes-chinese-migrant-photographs",
    note: "说明照片、指印、豁免证件和白澳政策如何限制华人流动。",
  },
];

const evidenceSnapshot = [
  {
    id: "meizhou-gazetteer",
    title: "“未有梅州，先有杨古卜”",
    summary: "一句地方俗谚，说明古氏在梅州的地方记忆中扎根很早。",
    detail: "南方+报道转引清光绪《嘉应州志》的俗谚。它适合证明古氏进入梅州很早，但不能单独证明具体迁入年份，更不能替代族谱与档案互证。",
    kind: "source",
    sourceIds: ["S1"],
    personNames: [],
  },
  {
    id: "origin-legend",
    title: "古公亶父之后",
    summary: "古姓起源最常见的宗族叙述，来自族谱与姓氏文献传统。",
    detail: "报道列举四种姓源，其中较普遍者认为出自姬姓、为古公亶父之后。姓氏形成可能包含改姓、攀附与后世统谱，因此宜称为“宗族起源叙事”，不宜称为已证实的连续血缘。",
    kind: "inference",
    sourceIds: ["S1"],
    personNames: ["古公亶父"],
  },
  {
    id: "yunying-chain",
    title: "古云应与唐末南迁",
    summary: "河东平阳、洪州、赣州、南雄珠玑，构成族谱中的南迁链。",
    detail: "唐宪宗元和年间，古云应由进士官任洪州通判；族谱记载其后为避战乱南迁赣州，再至南雄珠玑沙水村。它是古氏家族南迁叙事的关键节点。",
    kind: "source",
    sourceIds: ["S1", "S2"],
    personNames: ["古云应"],
  },
  {
    id: "yanshou-meizhou",
    title: "古延绶留居梅州",
    summary: "曾任信安县令的古延绶在梅州开枝散叶，被尊为梅州古氏开基祖。",
    detail: "古小彬整理的谱系称，古延绶致仕后游梅州，见山水秀丽、人物淳雅而留居。报道与族谱材料对“开基祖”身份表述一致，但具体生活细节仍属于宗族记忆。",
    kind: "source",
    sourceIds: ["S1", "S2"],
    personNames: ["古延绶"],
  },
  {
    id: "chengzhi-jinshi",
    title: "988年，古成之登进士",
    summary: "古氏在宋代梅州留下清晰的文化记忆，地方文献以“岭南首第”称之。",
    detail: "古延绶之子古成之在宋端拱初年考中进士。地方报道以“岭南首第”称誉；不同地区对科举排序可能有不同口径，课堂更稳妥的表述是“梅州古氏引以为荣的宋初进士”。",
    kind: "source",
    sourceIds: ["S1", "S2"],
    personNames: ["古成之"],
  },
  {
    id: "songkou-route",
    title: "从松口驶向南海",
    summary: "梅江、韩江、汕头、香港与南洋港口，构成常见的出洋交通方向。",
    detail: "地方史叙述常把松口视作客家人下南洋的重要起点。梅州山区的出洋者通常先走水路至潮汕口岸，再转香港、新加坡或马来半岛。个体船期与港口仍需乘客名单等档案核实。",
    kind: "context",
    sourceIds: ["S3"],
    personNames: [],
  },
  {
    id: "qiaopi-letter",
    title: "侨批不是普通问候",
    summary: "一封信可能同时携带汇款、平安消息、婚丧消息和下一次返乡安排。",
    detail: "族谱显示梅县各支持续向海外迁移，也记录宗祠、祭祖与祖屋修缮。侨批反映的正是移民与家乡之间长期、双向的联系：人离开村庄，义务和关系并没有切断。",
    kind: "inference",
    sourceIds: ["S2", "S5"],
    personNames: [],
  },
  {
    id: "passage-ticket",
    title: "一张写着两个地名的旧票",
    summary: "马来亚和澳大利亚不是同一种迁移制度、同一种劳动市场。",
    detail: "马来亚有锡矿、种植园与庞大的华人宗亲网络；澳大利亚有淘金、农牧劳动，也有针对华人的入境限制。选择路线，不只是选择风景，也是选择制度环境。",
    kind: "context",
    sourceIds: ["S3", "S5"],
    personNames: [],
  },
  {
    id: "kedah-branch",
    title: "丙村古氏迁往吉打",
    summary: "33世古焕长、古伸长、古兴郎及34世古窗元、古汉元被记为迁往吉打埠。",
    detail: "这是族谱整理材料中的直接人名记录。它证明丙村古氏有迁往吉打的分支，但没有说明各人的职业、出发年份或在当地的家庭情况。",
    kind: "source",
    sourceIds: ["S2"],
    personNames: ["古焕长", "古伸长", "古兴郎", "古窗元", "古汉元"],
  },
  {
    id: "perak-tin",
    title: "古其涌与“大霹雳开锡湖”",
    summary: "目的地名称把一位梅县古氏移民与霹雳州锡矿开发地带连在一起。",
    detail: "族谱记35世古其涌自城北镇古田上村迁往马来西亚大霹雳开锡湖。它足以说明抵达地属于锡矿区，却没有说明他是矿工、承包商、商贩还是矿主。",
    kind: "source",
    sourceIds: ["S2"],
    personNames: ["古其涌"],
  },
  {
    id: "seremban-war",
    title: "古春荣一家的离散",
    summary: "族谱材料记古春荣迁往芙蓉后，全家在太平洋战争前被害，仅存幼女下落不明。",
    detail: "这是一段极沉重的家庭记忆，见于谱系整理材料。它提醒我们：迁移不是脱贫叙事，战争、治安与族群环境都可能让家庭突然中断。该说法尚待当地档案与口述史互证。",
    kind: "source",
    sourceIds: ["S2"],
    personNames: ["古春荣", "古富英"],
  },
  {
    id: "tin-rubber-economy",
    title: "第一桶金常常从体力劳动开始",
    summary: "新华网概括早期来马华人多在锡矿或种植园劳动，之后转向木材、橡胶、棕榈油等行业。",
    detail: "矿山模型“金山沟”和早期矿区照片说明，锡矿与橡胶园是理解马来西亚华人经济史的重要入口。古氏族谱中的吉打、霹雳、芙蓉等地点，也应放在这一经济结构中阅读。",
    kind: "context",
    sourceIds: ["S3", "S4"],
    personNames: [],
  },
  {
    id: "clan-network",
    title: "会馆、华校与华文媒体",
    summary: "移民不是孤立的个人；宗亲、同乡、学校与报纸共同维持社群。",
    detail: "新华社把华人社团、华文教育和华文媒体称为马来西亚华人文化传承的“三大支柱”。宗亲会与同乡会最初常以血缘、地域为纽带，也帮助新移民找工作、住宿和处理丧葬、救济。",
    kind: "context",
    sourceIds: ["S3"],
    personNames: [],
  },
  {
    id: "gu-australia",
    title: "三个迁澳姓名",
    summary: "族谱记古淡权、古宝铮与古泽瀛迁往澳大利亚，但没有留下职业与经历。",
    detail: "古小彬材料中，古淡权、古宝铮自城北镇古田迁澳；另一支的38世古泽瀛也迁往澳大利亚。为避免虚构真人履历，游戏把这三张卡作为姓名锚点，把其他场景标为时代背景。",
    kind: "source",
    sourceIds: ["S2"],
    personNames: ["古淡权", "古宝铮", "古泽瀛"],
  },
  {
    id: "gold-rush",
    title: "华人一度占殖民地人口3.3%",
    summary: "1850年代淘金热高峰，新南威尔士和维多利亚约有六万华人；1861年华人占澳洲殖民地人口约3.3%。",
    detail: "国家档案馆研究指南还记录了昆士兰Palmer River与北领地Pine Creek等金矿中的华人。不是每个人都去淘金，但金矿是理解澳大利亚早期华人分布的关键入口。",
    kind: "context",
    sourceIds: ["S5"],
    personNames: [],
  },
  {
    id: "customs-file",
    title: "照片、指纹与听写测试",
    summary: "白澳政策时期，华人出入境受到证件、照片和身份识别的严格监控。",
    detail: "国家档案馆指出，即使已入籍或在本地出生的华人，也可能需要豁免证件才能再入境；照片、手印与指纹被用于识别。1901年《移民限制法》后，制度进一步收紧。",
    kind: "source",
    sourceIds: ["S5", "S7"],
    personNames: [],
  },
  {
    id: "little-bourke",
    title: "家具、草药与餐馆",
    summary: "澳大利亚华人博物馆藏品保留家具制造、草药师、商铺与唐人街生活线索。",
    detail: "馆藏中可见T.C. Ching & Bros Furniture Manufacturers、19世纪末草药师、社区教堂和餐饮商业。它们不能直接证明某位古姓移民的职业，却能重建古淡权等人可能生活的城市环境。",
    kind: "context",
    sourceIds: ["S6"],
    personNames: ["古淡权"],
  },
  {
    id: "transnational-life",
    title: "迁徙不是永久切断",
    summary: "20世纪上半叶，澳大利亚华人与中国之间发生超过15万次跨境旅行。",
    detail: "国家档案馆研究指南指出，短期返乡、再入境、商人眷属临时居留与学生转居留长期存在。移民可能在澳大利亚工作多年，仍把家庭、墓地和祠堂留在梅州。",
    kind: "context",
    sourceIds: ["S5"],
    personNames: [],
  },
];

const hotspotSnapshot = [
  ["meizhou-gazetteer", "ancestral", -70, 8, "地方志", "scroll"],
  ["origin-legend", "ancestral", -35, 20, "姓源传说", "home"],
  ["yunying-chain", "ancestral", 0, 5, "南迁一世祖", "scroll"],
  ["yanshou-meizhou", "ancestral", 35, -5, "入梅开基", "landmark"],
  ["chengzhi-jinshi", "ancestral", 70, 10, "岭南首第", "landmark"],
  ["songkou-route", "dock", -45, 0, "水路", "ship"],
  ["qiaopi-letter", "dock", 0, -5, "家书", "scroll"],
  ["passage-ticket", "dock", 45, 0, "船票", "ship"],
  ["kedah-branch", "malaysia", -70, 10, "吉打名录", "scroll"],
  ["perak-tin", "malaysia", -35, -5, "霹雳锡湖", "pickaxe"],
  ["seremban-war", "malaysia", 0, 15, "芙蓉旧事", "file"],
  ["tin-rubber-economy", "malaysia", 35, 0, "矿山与胶园", "pickaxe"],
  ["clan-network", "malaysia", 70, -10, "宗亲网络", "landmark"],
  ["gu-australia", "australia", -70, 10, "澳洲支系", "scroll"],
  ["gold-rush", "australia", -35, -5, "金矿", "pickaxe"],
  ["customs-file", "australia", 0, 15, "海关档案", "file"],
  ["little-bourke", "australia", 35, 0, "唐人街", "landmark"],
  ["transnational-life", "australia", 70, -10, "跨国往返", "ship"],
];

const chapterSnapshot = [
  {
    id: "ancestral",
    eyebrow: "第一幕 · 入梅",
    title: "宗祠里的迁徙线",
    period: "唐末至宋初 · 河东、赣南与梅州",
    narration: "香火照亮族谱的边角。古姓的起源叙述、唐末南迁与宋代开基彼此相接。你要先辨认：哪些是族谱传统，哪些能作为确定的时间锚点。",
    prompt: "调查宗祠中的五处线索，再完成迁徙排序。",
    mapNodeId: "ancestral",
    hotspotIds: ["meizhou-gazetteer", "origin-legend", "yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"],
  },
  {
    id: "dock",
    eyebrow: "第二幕 · 出洋",
    title: "松口码头的水路",
    period: "近现代 · 梅江、韩江与南海",
    narration: "梅江水面泛着薄雾。族谱没有告诉你每一位先人怎样上船，却记下了无数个迁出村落与海外地名。现在，你必须决定第一站。",
    prompt: "调查行李与家书，选择马来亚或澳大利亚。",
    mapNodeId: "dock",
    hotspotIds: ["songkou-route", "qiaopi-letter", "passage-ticket"],
  },
  {
    id: "malaysia",
    eyebrow: "第三幕甲 · 南洋",
    title: "锡湖、橡胶与家书",
    period: "19世纪中叶以后 · 马来亚",
    narration: "船靠岸时，热带的潮气裹着锡米、橡胶和柴油的味道。古氏族谱记下吉打、霹雳、芙蓉、柔佛与吉隆坡；你将选择一个起点，但不要把时代背景误当成某个真人的完整履历。",
    prompt: "选择一份营生，调查五处场景，再读完一封没有寄出的家书。",
    mapNodeId: "malaysia",
    hotspotIds: ["kedah-branch", "perak-tin", "seremban-war", "tin-rubber-economy", "clan-network"],
  },
  {
    id: "australia",
    eyebrow: "第三幕乙 · 澳洲",
    title: "金矿、海关与唐人街",
    period: "1850年代以后 · 澳大利亚",
    narration: "澳大利亚的关卡并不只查行李，也查面孔、指纹与去留资格。族谱只留下古淡权、古宝铮、古泽瀛等迁澳姓名；你要借有据的华人史，理解他们可能面对的时代。",
    prompt: "通过海关检查，选择一份营生，调查五处场景。",
    mapNodeId: "australia",
    hotspotIds: ["gu-australia", "gold-rush", "customs-file", "little-bourke", "transnational-life"],
  },
  {
    id: "archive",
    eyebrow: "第四幕 · 核验",
    title: "把故事放回档案",
    period: "现在 · 史料抽屉",
    narration: "一盏冷白灯照在桌面上。你收集到的材料并不都属于同一证据层级。把它们分开，才能让游戏里的故事经得起追问。",
    prompt: "将六张材料卡分入三个抽屉。",
    mapNodeId: "archive",
    hotspotIds: [],
  },
  {
    id: "finale",
    eyebrow: "尾声 · 留一条回去的路",
    title: "迁徙不是一张单程票",
    period: "从梅州出发，在海两端生活",
    narration: "有人留在矿区，有人转入商号，有人在唐人街的后屋做木工。迁徙不是“离开故乡”的同义词，而是汇款、返乡、再入境、战争与家庭选择交织的一条长线。",
    prompt: "带走你的结论，也可以回到码头走另一条路线。",
    mapNodeId: "finale",
    hotspotIds: [],
  },
];

const occupationSnapshot = {
  malaysia: [
    {
      id: "mine",
      title: "矿区劳工",
      description: "从淘洗锡米或矿区杂工开始，工资不稳，却最接近族谱中的“大霹雳开锡湖”。",
      outcome: "你熟悉了矿区的班次与同乡网络，也开始明白“抵达锡矿”不等于“拥有锡矿”。",
      sourceIds: ["S2", "S3", "S4"],
    },
    {
      id: "plantation",
      title: "种植园工",
      description: "割胶、除草、运输，在热带天气中换取固定但微薄的收入。",
      outcome: "你把一部分工钱寄回梅州。橡胶园让你留下，但并没有立刻带来土地。",
      sourceIds: ["S3", "S4"],
    },
    {
      id: "shop",
      title: "杂货铺帮手",
      description: "替同乡看店、记账、送货，靠语言与宗亲网络接近城市商业。",
      outcome: "你学会在矿区、胶园与街市之间转手货物。小生意比采矿稳定，却同样依赖赊账与信任。",
      sourceIds: ["S3"],
    },
  ],
  australia: [
    {
      id: "garden",
      title: "菜园与农牧劳动",
      description: "在城郊菜园、牧场或农场做工，收入随季节与市场波动。",
      outcome: "你熟悉了土地与市场，但身份限制仍让每一次离境和回来都充满不确定。",
      sourceIds: ["S5"],
    },
    {
      id: "workshop",
      title: "家具作坊",
      description: "在唐人街附近学习木工、上漆与订单交付，把家乡手艺变成城市生意。",
      outcome: "作坊让你进入城市商业网络，也让你意识到华人社区需要自己的学校、社团与互助。",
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

describe("content integrity", () => {
  it("preserves all seven source records verbatim", () => {
    expect(sources).toEqual(sourceSnapshot);
    expect(new Set(sources.map((source) => source.id))).toEqual(new Set(["S1", "S2", "S3", "S4", "S5", "S6", "S7"]));
  });

  it("preserves all eighteen evidence records verbatim", () => {
    expect(evidence).toHaveLength(18);
    expect(evidence).toEqual(evidenceSnapshot);
    expect(new Set(evidence.map((item) => item.kind))).toEqual(new Set(["source", "context", "inference"]));
  });

  it("keeps every required real person attached to evidence", () => {
    const names = new Set(evidence.flatMap((item) => item.personNames));
    for (const name of ["古云应", "古延绶", "古成之", "古其涌", "古春荣", "古淡权", "古宝铮", "古泽瀛"]) {
      expect(names).toContain(name);
    }
  });

  it("preserves all hotspots and their panorama coordinates", () => {
    expect(hotspots).toHaveLength(18);
    expect(hotspots.map((hotspot) => [hotspot.id, hotspot.chapterId, hotspot.yaw, hotspot.pitch, hotspot.label, hotspot.icon])).toEqual(hotspotSnapshot);
    for (const hotspot of hotspots) {
      expect(hotspot.evidenceId).toBe(hotspot.id);
      expect(getEvidence(hotspot.evidenceId)).toBeDefined();
      expect(getChapterHotspots(hotspot.chapterId).map((item) => item.id)).toContain(hotspot.id);
    }
  });

  it("preserves all six occupations verbatim", () => {
    expect(occupations).toEqual(occupationSnapshot);
    expect(occupations.malaysia).toHaveLength(3);
    expect(occupations.australia).toHaveLength(3);
  });

  it("preserves all six chapter narratives and prompts", () => {
    expect(chapters.map(({ id, eyebrow, title, period, narration, prompt, mapNodeId, hotspotIds }) => ({
      id, eyebrow, title, period, narration, prompt, mapNodeId, hotspotIds,
    }))).toEqual(chapterSnapshot);
    for (const chapter of chapters) {
      expect(chapter.panoramaAsset).toBe("assets/panoramas/songkou-sample.jpg");
      expect(chapter.previewAsset).toBe("assets/illustrations/songkou-preview.svg");
      expect(chapter.narrationAsset).toBeUndefined();
      expect(mapNodes.map((node) => node.id)).toContain(chapter.mapNodeId);
    }
  });

  it("keeps Malaysia and Australia routes with explicit evidence boundaries", () => {
    expect(routes).toEqual([
      { id: "malaysia", fromNode: "dock", toNode: "malaysia", lineStyle: "dashed", evidenceStatus: "inference", sourceIds: ["S2", "S3"] },
      { id: "australia", fromNode: "dock", toNode: "australia", lineStyle: "dashed", evidenceStatus: "inference", sourceIds: ["S2", "S5"] },
    ]);
  });

  it("preserves all six archive classification answers", () => {
    expect(archiveEvidenceIds).toEqual(["yunying-chain", "perak-tin", "gu-australia", "tin-rubber-economy", "gold-rush", "qiaopi-letter"]);
    expect(expectedCategories).toEqual({
      "yunying-chain": "source",
      "perak-tin": "source",
      "gu-australia": "source",
      "tin-rubber-economy": "context",
      "gold-rush": "context",
      "qiaopi-letter": "inference",
    });
  });

  it("references only the single local sample asset set", () => {
    expect(sampleAssets).toEqual([
      { src: "assets/panoramas/songkou-sample.jpg", kind: "image", provenanceId: "sample-assets" },
      { src: "assets/illustrations/songkou-preview.svg", kind: "image", provenanceId: "sample-assets" },
      { src: "assets/audio/bgm/songkou-sample.mp3", kind: "audio", provenanceId: "sample-assets" },
    ]);
    expect(new Set(chapters.map((chapter) => chapter.panoramaAsset)).size).toBe(1);
    expect(sampleAssets.every((asset) => !asset.src.startsWith("http"))).toBe(true);
  });
});

describe("read-only content queries", () => {
  it("returns definitions by id and undefined for unknown ids", () => {
    expect(getChapter("dock")).toBe(chapters[1]);
    expect(getEvidence("perak-tin")).toBe(evidence[9]);
    expect(getHotspot("songkou-route")).toBe(hotspots[5]);
    expect(getSource("S7")).toBe(sources[6]);
    expect(getChapter("missing")).toBeUndefined();
    expect(getEvidence("missing")).toBeUndefined();
    expect(getHotspot("missing")).toBeUndefined();
    expect(getSource("missing")).toBeUndefined();
    expect(getChapterHotspots("missing")).toEqual([]);
  });

  it("freezes public definitions and nested references", () => {
    for (const definition of [...sources, ...chapters, ...mapNodes, ...routes, ...hotspots, ...evidence]) {
      expect(Object.isFrozen(definition)).toBe(true);
    }
    expect(Object.isFrozen(chapters[0].hotspotIds)).toBe(true);
    expect(Object.isFrozen(evidence[0].sourceIds)).toBe(true);
    expect(Object.isFrozen(occupations.malaysia)).toBe(true);
    expect(Object.isFrozen(expectedCategories)).toBe(true);
  });

  it("keeps every id reference resolvable", () => {
    for (const chapter of chapters) {
      expect(new Set(chapter.hotspotIds)).toEqual(new Set(getChapterHotspots(chapter.id).map((hotspot) => hotspot.id)));
    }
    for (const item of [...evidence, ...routes, ...occupations.malaysia, ...occupations.australia]) {
      for (const sourceId of item.sourceIds) expect(getSource(sourceId)).toBeDefined();
    }
    for (const route of routes) {
      expect(mapNodes.map((node) => node.id)).toContain(route.fromNode);
      expect(mapNodes.map((node) => node.id)).toContain(route.toNode);
    }
  });
});
