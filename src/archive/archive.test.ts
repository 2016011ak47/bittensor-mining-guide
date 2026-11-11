import { describe, expect, it, vi } from "vitest";
import { sources } from "../content";
import type { StoryAction } from "../content";
import { ArchivePanel, type ArchiveState } from "./ArchivePanel";

type FakeEvent = {
  key?: string;
  target?: FakeElement;
  preventDefault: () => void;
};

type FakeListener = (event: FakeEvent) => void;

class FakeElement {
  readonly dataset: Record<string, string> = {};
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, FakeListener[]>();
  readonly ownerDocument: FakeDocument;
  hidden = false;
  innerHTML = "";
  focusCount = 0;
  private readonly queryResults = new Map<string, FakeElement>();

  constructor(ownerDocument: FakeDocument) {
    this.ownerDocument = ownerDocument;
  }

  append(child: FakeElement): void {
    this.children.push(child);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | undefined {
    return this.attributes.get(name);
  }

  addEventListener(type: string, listener: FakeListener): void {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: FakeListener): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((item) => item !== listener));
  }

  emit(type: string, event: Partial<FakeEvent> = {}): void {
    for (const listener of this.listeners.get(type) ?? []) {
      listener({ preventDefault: () => undefined, ...event });
    }
  }

  querySelector(selector: string): FakeElement | null {
    if (selector === "[data-archive-content]" || selector === "[data-action=\"close-archive\"]") {
      let result = this.queryResults.get(selector);
      if (!result) {
        result = new FakeElement(this.ownerDocument);
        if (selector.includes("close-archive")) result.dataset.action = "close-archive";
        this.queryResults.set(selector, result);
      }
      return result;
    }
    return null;
  }

  closest(selector: string): FakeElement | null {
    return selector === "[data-action]" && this.dataset.action ? this : null;
  }

  focus(): void {
    this.focusCount += 1;
    this.ownerDocument.activeElement = this;
  }
}

class FakeDocument {
  activeElement: FakeElement | null = null;

  createElement(): FakeElement {
    return new FakeElement(this);
  }
}

function emptyState(): ArchiveState {
  return {
    evidence: [],
    categories: {},
    route: null,
    completedRoutes: [],
    choices: {},
  };
}

function setup() {
  const document = new FakeDocument();
  const container = new FakeElement(document);
  const opener = new FakeElement(document);
  const onAction = vi.fn<(action: StoryAction) => void>();
  const onClose = vi.fn<(context: unknown) => void>();
  const panel = new ArchivePanel(
    container as unknown as HTMLElement,
    { onAction, onClose },
  );
  return { document, container, opener, onAction, onClose, panel };
}

function archiveHtml(panel: ArchivePanel): string {
  const content = panel.element.querySelector("[data-archive-content]");
  if (!content) throw new Error("Missing archive content");
  return content.innerHTML;
}

function clickClassification(panel: ArchivePanel, evidenceId: string, category: string): void {
  const target = new FakeElement(panel.element.ownerDocument as unknown as FakeDocument);
  target.dataset.action = "classify";
  target.dataset.evidenceId = evidenceId;
  target.dataset.category = category;
  (panel.element as unknown as FakeElement).emit("click", { target });
}

describe("ArchivePanel evidence and sources", () => {
  it("opens only the requested hotspot evidence with its level, people and complete source text", () => {
    const { panel } = setup();
    panel.openEvidence("yunying-chain", { chapter: "ancestral" });
    const html = archiveHtml(panel);

    expect(html).toContain("古云应与中唐至唐末南迁链");
    expect(html).toContain("文献记载·宗族记忆");
    expect(html).toContain("古云应");
    expect(html).toContain("S1");
    expect(html).toContain("S2");
    expect(html).toContain("客家姓氏故事·古：遍布全球20多个国家，超七成古姓人根在梅州");
    expect(html).toContain("广东省梅县区、梅江区古氏概况");
    expect(html).not.toContain("古其涌迁地与大霹雳锡湖");
    expect(html).not.toContain("S3");
  });

  it("puts the student-facing discovery, boundary and next action before folded research details", () => {
    const { panel } = setup();
    panel.openEvidence("meizhou-gazetteer", {
      chapter: "ancestral",
      hotspotProgress: { current: 1, total: 5 },
      nextStep: "返回场景，继续寻找下一处线索。",
    });
    const html = archiveHtml(panel);
    const detailsIndex = html.indexOf('<details class="evidence-research">');

    expect(html).toContain("你发现了什么");
    expect(html).toContain("它能说明");
    expect(html).toContain("别急着下结论");
    expect(html).toContain("调查进度 1/5");
    expect(html).toContain("返回场景继续调查");
    expect(detailsIndex).toBeGreaterThan(html.indexOf("返回场景继续调查"));
    expect(html.slice(detailsIndex)).toContain("南方+报道转引清光绪");
    expect(html.slice(detailsIndex)).toContain("http://static.nfapp.southcn.com");
  });

  it("keeps all three labels and every S1-S7 field as non-link text in the archive room", () => {
    const { panel } = setup();
    panel.openArchive(emptyState(), undefined);
    const html = archiveHtml(panel);

    for (const label of ["文献记载·宗族记忆", "时代背景", "合理推断"]) expect(html).toContain(label);
    for (const source of sources) {
      for (const value of Object.values(source)) expect(html).toContain(value);
    }
    expect(html).not.toContain("<a ");
    expect(html).not.toContain("href=");
    expect(html).toContain("外部来源仅以文本保留，阅读来源不是完成流程的条件");
  });

  it("shows a useful empty state for a missing evidence record", () => {
    const { panel } = setup();
    panel.openEvidence("missing", undefined);
    expect(archiveHtml(panel)).toContain("暂无可显示的档案");
    expect(archiveHtml(panel)).toContain("可以关闭档案并返回原场景继续调查");
  });

  it("separates real people, the composite protagonist and artistic reconstruction", () => {
    const { panel } = setup();
    panel.openArchive(emptyState(), undefined);
    const html = archiveHtml(panel);

    for (const name of ["古云应", "古延绶", "古成之", "古其涌", "古春荣", "古淡权", "古宝铮", "古泽瀛"]) {
      expect(html).toContain(name);
    }
    expect(html).toContain("真实人物与宗族名录");
    expect(html).toContain("古远舟（复合人物）");
    expect(html).toContain("不代表上述真实人物的经历");
    expect(html).toContain("场景示意/艺术复原");
    expect(html).toContain("不属于史料，不参与三级证据分类");
  });
});

describe("ArchivePanel classification and review", () => {
  it("marks only the unselected route cards as cross-route references", () => {
    const { panel } = setup();
    const state = emptyState();
    state.route = "malaysia";
    state.completedRoutes = ["malaysia"];
    panel.openArchive(state, undefined);
    const html = archiveHtml(panel);

    expect(html).toContain("另附 2 份对照档案");
    expect(html.match(/对照档案 · 本次路线未经过/g)).toHaveLength(2);
    expect(html).toContain('data-archive-card="gu-australia"');
    expect(html).toContain('data-archive-card="gold-rush"');
    expect(html).not.toContain('class="archive-card reference-card " data-archive-card="perak-tin"');
    expect(html).not.toContain('class="archive-card reference-card " data-archive-card="tin-rubber-economy"');
  });

  it("renders six cards and emits CATEGORIZE without mutating caller state", () => {
    const { panel, onAction } = setup();
    const state = emptyState();
    panel.openArchive(state, undefined);
    const html = archiveHtml(panel);

    expect(html.match(/data-archive-card=/g)).toHaveLength(6);
    for (const id of ["yunying-chain", "perak-tin", "gu-australia", "tin-rubber-economy", "gold-rush", "qiaopi-letter"]) {
      expect(html).toContain(`data-archive-card="${id}"`);
    }
    clickClassification(panel, "yunying-chain", "source");

    expect(onAction).toHaveBeenCalledWith({
      type: "CATEGORIZE",
      evidenceId: "yunying-chain",
      category: "source",
    });
    expect(state.categories).toEqual({});
  });

  it("shows current correct and incorrect classification results after caller updates", () => {
    const { panel } = setup();
    const state = emptyState();
    state.categories = { "yunying-chain": "source", "gold-rush": "inference" };
    panel.openArchive(state, undefined);
    const html = archiveHtml(panel);

    expect(html).toContain("当前判断：文献记载·宗族记忆");
    expect(html).toContain("分类正确");
    expect(html).toContain("当前判断：合理推断");
    expect(html).toContain("这张卡的判断不准确");
    expect(html).toContain("已正确判断 1/6");
  });

  it("reviews completed routes and builds the personal migration timeline without inventing real biographies", () => {
    const { panel } = setup();
    const state = emptyState();
    state.route = "malaysia";
    state.completedRoutes = ["malaysia", "australia"];
    state.choices = { "occupation-malaysia": "mine", "occupation-australia": "workshop" };
    panel.openArchive(state, undefined);
    const html = archiveHtml(panel);

    expect(html).toContain("路线回顾");
    expect(html).toContain("马来亚");
    expect(html).toContain("澳大利亚");
    expect(html).toContain("个人迁徙年表");
    expect(html).toContain("806—820");
    expect(html).toContain("古延绶入梅");
    expect(html).toContain("矿区劳工");
    expect(html).toContain("家具作坊");
    expect(html).toContain("复合叙事");
  });

  it("explains when no route has been completed", () => {
    const { panel } = setup();
    panel.openArchive(emptyState(), undefined);
    expect(archiveHtml(panel)).toContain("尚未完成海外路线");
  });
});

describe("ArchivePanel dialog lifecycle", () => {
  it("uses modal dialog semantics, moves focus inside and returns it with the exact caller context on close", () => {
    const { panel, opener, onAction, onClose } = setup();
    const context = {
      view: "scene",
      chapter: "dock",
      dialogueStep: 2,
      angle: { yaw: 12, pitch: -3, hfov: 75 },
    };
    opener.focus();

    panel.openEvidence("songkou-route", context);

    expect(panel.element.getAttribute("role")).toBe("dialog");
    expect(panel.element.getAttribute("aria-modal")).toBe("true");
    expect(panel.element.getAttribute("aria-labelledby")).toBe("archive-panel-title");
    expect(panel.element.hidden).toBe(false);
    expect(panel.element.ownerDocument.activeElement).toBe(panel.element.querySelector("[data-action=\"close-archive\"]"));

    (panel.element as unknown as FakeElement).emit("click", {
      target: panel.element.querySelector("[data-action=\"close-archive\"]") as unknown as FakeElement,
    });

    expect(onClose).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledWith(context);
    expect(onAction).not.toHaveBeenCalled();
    expect(context).toEqual({
      view: "scene",
      chapter: "dock",
      dialogueStep: 2,
      angle: { yaw: 12, pitch: -3, hfov: 75 },
    });
    expect(panel.element.hidden).toBe(true);
    expect(panel.element.ownerDocument.activeElement).toBe(opener);
  });

  it("closes on Escape and does not notify twice when already closed", () => {
    const { panel, opener, onClose } = setup();
    opener.focus();
    panel.openArchive(emptyState(), { view: "map" });
    (panel.element as unknown as FakeElement).emit("keydown", { key: "Escape" });

    expect(onClose).toHaveBeenCalledWith({ view: "map" });
    expect(panel.element.hidden).toBe(true);
    panel.close();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});
