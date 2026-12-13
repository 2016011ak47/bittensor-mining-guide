import type { ChapterDefinition, ChapterId, HotspotDefinition, ViewAngle } from "../content/types";
import { PannellumAdapter } from "./PannellumAdapter";
import type { PannellumLoader, PanoramaViewCallbacks } from "./types";

export class PanoramaView {
  private readonly root: HTMLElement;
  private readonly stage: HTMLElement;
  private readonly savedViews = new Map<ChapterId, ViewAngle>();
  private adapter: PannellumAdapter | null = null;
  private chapter: ChapterDefinition | null = null;
  private hotspots: HotspotDefinition[] = [];
  private currentView: ViewAngle | null = null;
  private generation = 0;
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
    private readonly loadViewer?: PannellumLoader,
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
    const generation = ++this.generation;
    this.saveCurrentView();
    this.adapter?.destroy();
    this.adapter = null;
    this.chapter = chapter;
    this.hotspots = hotspots;
    this.currentView = { ...(savedView ?? this.savedViews.get(chapter.id) ?? chapter.initialView) };

    const viewerHost = this.root.ownerDocument.createElement("div");
    viewerHost.className = "pannellum-host";
    this.stage.replaceChildren(viewerHost);

    // 架构图模式：官方 SVG 架构图不是全景图，直接渲染为静态图 + 等价热点清单
    const pano = chapter.panoramaAsset.toLowerCase();
    if (pano.includes("svg")) {
      this.showFallback(chapter, this.hotspots, "diagram");
      return;
    }

    const adapter = await PannellumAdapter.create({
      container: viewerHost,
      panorama: chapter.panoramaAsset,
      initialView: this.currentView,
      hotspots,
      onHotspot: this.callbacks.onHotspot,
      onFallback: (error) => {
        if (this.destroyed || generation !== this.generation) return;
        this.adapter = null;
        this.showFallback(chapter, this.hotspots);
        this.callbacks.onFallback?.(chapter.id, error);
      },
    }, this.loadViewer);

    if (this.destroyed || generation !== this.generation) {
      adapter?.destroy();
      return;
    }
    this.adapter = adapter;
  }

  getView(): ViewAngle | null {
    const view = this.adapter?.getView() ?? this.currentView;
    return view ? { ...view } : null;
  }

  setView(view: ViewAngle): void {
    if (this.destroyed || !this.chapter) return;
    this.currentView = { ...view };
    this.adapter?.setView(view);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.saveCurrentView();
    this.destroyed = true;
    ++this.generation;
    this.adapter?.destroy();
    this.adapter = null;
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

  private showFallback(chapter: ChapterDefinition, hotspots: HotspotDefinition[], mode: "diagram" | "fallback" = "fallback"): void {
    const document = this.root.ownerDocument;
    const figure = document.createElement("figure");
    figure.className = "panorama-fallback";

    const image = document.createElement("img");
    image.src = chapter.previewAsset;
    image.alt = mode === "diagram"
      ? `${chapter.title}：Bittensor 官方架构图`
      : `${chapter.title}静态预览，场景示意，艺术复原`;
    const caption = document.createElement("figcaption");
    caption.textContent = mode === "diagram" ? "Bittensor 官方架构图 · 来源：developer-docs" : "场景示意 · 艺术复原";
    const explanation = document.createElement("p");
    explanation.textContent = mode === "diagram"
      ? "这是官方文档仓库中的架构图，不是全景照片。请通过下方清单打开概念卡。"
      : "全景不可用，已显示静态预览。可通过等价热点清单继续调查。";
    figure.append(image, caption, explanation);

    const list = document.createElement("ul");
    list.className = "panorama-hotspot-list";
    list.setAttribute("aria-label", `${chapter.title}热点清单`);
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
