import type { ChapterDefinition, ChapterId, HotspotDefinition, ViewAngle } from "../content/types";
import type { PannellumLoader, PanoramaViewCallbacks } from "./types";

/**
 * 场景视图：本项目使用概念插画与官方架构图（非全景照片），
 * 因此直接用静态图 + 等价热点清单渲染，不加载 Pannellum。
 * 保留 setView / getView 接口，以兼容存档中的视角字段。
 */
export class PanoramaView {
  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly savedViews = new Map<ChapterId, ViewAngle>();
  private chapter: ChapterDefinition | null = null;
  private hotspots: HotspotDefinition[] = [];
  private currentView: ViewAngle | null = null;
  private destroyed = false;

  private readonly handleClick = (event: Event): void => {
    const target = event.target as HTMLElement | null;
    const button = target?.closest?.("[data-hotspot-id]");
    const hotspotId = button?.getAttribute("data-hotspot-id");
    if (hotspotId) this.callbacks.onHotspot(hotspotId);
  };

  constructor(
    private readonly container: HTMLElement,
    private readonly callbacks: PanoramaViewCallbacks,
    _loadViewer?: PannellumLoader,
  ) {
    const document = container.ownerDocument;
    this.root = document.createElement("section");
    this.root.className = "panorama-view";
    this.stage = document.createElement("div");
    this.stage.className = "panorama-stage";
    this.root.append(this.stage);
    this.root.addEventListener("click", this.handleClick);
    container.append(this.root);
  }

  async setScene(
    chapter: ChapterDefinition,
    hotspots: HotspotDefinition[],
    savedView?: ViewAngle,
  ): Promise<void> {
    if (this.destroyed) return;
    this.saveCurrentView();
    this.chapter = chapter;
    this.hotspots = hotspots;
    this.currentView = { ...(savedView ?? this.savedViews.get(chapter.id) ?? chapter.initialView) };

    const viewerHost = this.root.ownerDocument.createElement("div");
    viewerHost.className = "pannellum-host";
    this.stage.replaceChildren(viewerHost);

    const isDiagram = chapter.panoramaAsset.toLowerCase().includes("svg");
    this.showFallback(chapter, this.hotspots, isDiagram ? "diagram" : "scene");
  }

  getView(): ViewAngle | null {
    const view = this.currentView;
    return view ? { ...view } : null;
  }

  setView(view: ViewAngle): void {
    if (this.destroyed || !this.chapter) return;
    this.currentView = { ...view };
  }

  destroy(): void {
    if (this.destroyed) return;
    this.saveCurrentView();
    this.destroyed = true;
    this.root.removeEventListener("click", this.handleClick);
    this.container.replaceChildren();
    this.chapter = null;
    this.hotspots = [];
  }

  private saveCurrentView(): void {
    if (!this.chapter) return;
    const view = this.getView();
    if (view) this.savedViews.set(this.chapter.id, view);
  }

  private showFallback(chapter: ChapterDefinition, hotspots: HotspotDefinition[], mode: "diagram" | "fallback" | "scene" = "fallback"): void {
    const document = this.root.ownerDocument;
    const figure = document.createElement("figure");
    figure.className = "panorama-fallback";

    const image = document.createElement("img");
    image.src = chapter.previewAsset;
    image.alt = mode === "diagram"
      ? `${chapter.title}：Bittensor 官方架构图`
      : `${chapter.title}：概念场景插画（非实拍）`;
    const caption = document.createElement("figcaption");
    caption.textContent = mode === "diagram" ? "Bittensor 官方架构图 · 来源：developer-docs" : "概念场景 · AI 插画（非实拍）";
    const explanation = document.createElement("p");
    explanation.textContent = mode === "diagram"
      ? "这是官方文档仓库中的架构图，不是全景照片。请通过下方清单打开概念卡。"
      : "这是概念示意插画，不是实拍场景。请通过下方清单打开概念卡，每张卡都标注了官方文档来源。";
    figure.append(image, caption, explanation);

    const list = document.createElement("ul");
    list.className = "panorama-hotspot-list";
    list.setAttribute("aria-label", `${chapter.title}概念清单`);
    for (const hotspot of hotspots) {
      const item = document.createElement("li");
      const button = document.createElement("button");
      button.type = "button";
      button.setAttribute("data-hotspot-id", hotspot.id);
      button.textContent = hotspot.label;
      item.append(button);
      list.append(item);
    }

    this.stage.replaceChildren(figure, list);
  }
}

