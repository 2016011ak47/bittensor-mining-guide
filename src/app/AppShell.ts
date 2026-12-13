import {
  Archive,
  BookOpen,
  Captions,
  Check,
  ChevronRight,
  FileText,
  Home,
  Landmark,
  MapPinned,
  Maximize2,
  Music2,
  Pickaxe,
  Play,
  RotateCcw,
  ScrollText,
  Ship,
  Speech,
  Type,
  Volume2,
  VolumeX,
  createIcons,
} from "lucide";
import samplePanoramaUrl from "../../assets/panoramas/songkou-sample.jpg?url";
import samplePreviewUrl from "../../assets/illustrations/songkou-preview.svg?url";
import dEcosystem from "../../assets/diagrams/Bittensor-ecosystem-top-level.svg?url";
import dBlocks from "../../assets/diagrams/building-blocks-first.svg?url";
import dKeys from "../../assets/diagrams/coldkey-hotkey-pairing.svg?url";
import dIncentive from "../../assets/diagrams/components-of-incentive-mechanism.svg?url";
import dBlock from "../../assets/diagrams/bittensor-block-diagram.svg?url";
import dSubnet from "../../assets/diagrams/2-prompting-subnet-high-level.svg?url";
import dCommit from "../../assets/diagrams/commit-reveal-v4.svg?url";

const diagramUrls: Record<string, string> = {
  "assets/diagrams/Bittensor-ecosystem-top-level.svg": dEcosystem,
  "assets/diagrams/building-blocks-first.svg": dBlocks,
  "assets/diagrams/coldkey-hotkey-pairing.svg": dKeys,
  "assets/diagrams/components-of-incentive-mechanism.svg": dIncentive,
  "assets/diagrams/bittensor-block-diagram.svg": dBlock,
  "assets/diagrams/2-prompting-subnet-high-level.svg": dSubnet,
  "assets/diagrams/commit-reveal-v4.svg": dCommit,
};
import { ArchivePanel } from "../archive/ArchivePanel";
import {
  archiveEvidenceIds,
  expectedCategories,
  getChapter,
  getChapterHotspots,
  getEvidence,
  getHotspot,
  mapNodes,
  occupations,
  routes,
  type ChapterDefinition,
  type ChapterId,
  type EvidenceKind,
  type HotspotDefinition,
  type RouteId,
  type StoryAction,
  type StoryState,
} from "../content";
import { MapView, type MapNodeProgress, type MapViewOptions } from "../map/MapView";
import { MediaDirector } from "../media/MediaDirector";
import type { MediaSettings } from "../media/types";
import { PanoramaView } from "../panorama/PanoramaView";
import type { PanoramaViewCallbacks } from "../panorama/types";
import { SaveRepository, type SaveData } from "../persistence/SaveRepository";
import { createStoryState, getJourneyEvidenceIds, getNodeStatus, reduceStory } from "../story/StoryEngine";

const iconSet = {
  Archive,
  BookOpen,
  Captions,
  Check,
  ChevronRight,
  FileText,
  Home,
  Landmark,
  MapPinned,
  Maximize2,
  Music2,
  Pickaxe,
  Play,
  RotateCcw,
  ScrollText,
  Ship,
  Speech,
  Type,
  Volume2,
  VolumeX,
};

const hotspotIcons: Record<HotspotDefinition["icon"], string> = {
  scroll: "scroll-text",
  home: "home",
  ship: "ship",
  pickaxe: "pickaxe",
  landmark: "landmark",
  file: "file-text",
};

const evidenceLabels: Record<EvidenceKind, string> = {
  source: "官方文档",
  context: "社区实践",
  inference: "合理推断",
};

interface ArchiveContext {
  chapterId: ChapterId | null;
  hotspotId?: string;
  archiveTrigger?: "global" | "scene";
  hotspotProgress?: { current: number; total: number };
  nextStep?: string;
}

export interface AppShellOptions {
  repository?: SaveRepository;
  media?: MediaDirector;
  refreshIcons?: () => void;
  createMap?: (container: HTMLElement, options: MapViewOptions) => MapView;
  createPanorama?: (container: HTMLElement, callbacks: PanoramaViewCallbacks) => PanoramaView;
  createArchive?: (
    container: HTMLElement,
    callbacks: ConstructorParameters<typeof ArchivePanel<ArchiveContext>>[1],
  ) => ArchivePanel<ArchiveContext>;
}

export class AppShell {
  private state: StoryState = createStoryState();
  private readonly repository: SaveRepository;
  private readonly media: MediaDirector;
  private readonly map: MapView;
  private readonly panoramaFactory: NonNullable<AppShellOptions["createPanorama"]>;
  private panorama: PanoramaView;
  private readonly archive: ArchivePanel<ArchiveContext>;
  private readonly refreshIcons: () => void;
  private readonly document: Document;
  private readonly window: Window | null;
  private saved: SaveData | null;
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private saveTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingSave = false;
  private restartFocus: HTMLElement | null = null;

  constructor(private readonly root: HTMLElement, options: AppShellOptions = {}) {
    this.document = root.ownerDocument;
    this.window = this.document.defaultView;
    this.repository = options.repository ?? new SaveRepository();
    this.saved = this.repository.load();
    this.media = options.media ?? new MediaDirector({
      settings: this.saved?.settings,
      onStatusChange: () => this.syncMediaControls(),
    });
    if (this.saved) this.media.setSettings(this.saved.settings);
    this.refreshIcons = options.refreshIcons ?? (() => createIcons({ icons: iconSet }));

    const createMap = options.createMap ?? ((container: HTMLElement, mapOptions: MapViewOptions) => new MapView(container, mapOptions));
    this.map = createMap(this.element("#map-root"), {
      getNodeStatus: (nodeId) => getNodeStatus(this.state, nodeId),
      getSelectedNodeId: () => this.state.selectedNode,
      getNodeProgress: (nodeId) => this.nodeProgress(nodeId),
      onSelect: (nodeId) => this.dispatch({ type: "SELECT_NODE", nodeId }),
      onEnter: (nodeId) => this.enterNode(nodeId),
      onViewChange: () => this.scheduleSave(),
      initialView: this.saved?.mapView,
    });

    this.panoramaFactory = options.createPanorama ?? ((container, callbacks) => new PanoramaView(container, callbacks));
    this.panorama = this.makePanorama(this.panoramaFactory);
    const createArchive = options.createArchive ?? ((container: HTMLElement, callbacks: ConstructorParameters<typeof ArchivePanel<ArchiveContext>>[1]) => new ArchivePanel(container, callbacks));
    this.archive = createArchive(this.element("#archive-root"), {
      onAction: (action) => {
        this.dispatch(action);
        this.archive.update(this.state);
        this.syncArchiveMode();
        this.root.querySelector<HTMLElement>(`[data-action="classify"][data-evidence-id="${action.evidenceId}"][data-category="${action.category}"]`)?.focus();
      },
      onClose: (context) => {
        this.saveCurrentView();
        this.render();
        this.restoreArchiveFocus(context);
      },
    });

    this.root.addEventListener("click", this.handleClick);
    this.root.addEventListener("input", this.handleInput);
    this.root.addEventListener("keydown", this.handleKeydown);
    this.window?.addEventListener("pagehide", this.handlePageHide);
    this.document.addEventListener("fullscreenchange", this.handleFullscreenChange);
    this.applySettings();
    this.render();
  }

  destroy(): void {
    this.saveCurrentView();
    this.flushSave();
    this.root.removeEventListener("click", this.handleClick);
    this.root.removeEventListener("input", this.handleInput);
    this.root.removeEventListener("keydown", this.handleKeydown);
    this.window?.removeEventListener("pagehide", this.handlePageHide);
    this.document.removeEventListener("fullscreenchange", this.handleFullscreenChange);
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.archive.close();
    this.map.destroy();
    this.panorama.destroy();
    this.media.dispose();
  }

  private makePanorama(
    factory: AppShellOptions["createPanorama"] = (container, callbacks) => new PanoramaView(container, callbacks),
  ): PanoramaView {
    return factory(this.element("#panorama-root"), {
      onHotspot: (hotspotId) => this.openHotspot(hotspotId),
      onFallback: () => this.showToast("全景不可用，已切换静态预览；热点清单仍可完成调查。"),
    });
  }

  private readonly handleClick = (event: Event): void => {
    const target = event.target as Element | null;
    const control = target?.closest<HTMLElement>("[data-action]");
    if (!control) return;
    const action = control.dataset.action;

    switch (action) {
      case "start":
        if (this.saved) this.openRestartConfirmation();
        else this.start();
        break;
      case "continue":
        this.continueSaved();
        break;
      case "return-map":
        this.dispatch({ type: "RETURN_MAP" });
        break;
      case "open-evidence":
        if (control.dataset.hotspotId) this.openHotspot(control.dataset.hotspotId);
        break;
      case "open-archive":
        this.openArchive();
        break;
      case "sequence":
        if (control.dataset.hotspotId) {
          const hotspotId = control.dataset.hotspotId;
          this.dispatch({ type: "SEQUENCE", hotspotId });
          this.restoreSequenceFocus(hotspotId);
        }
        break;
      case "choose-route":
        if (control.dataset.route === "miner" || control.dataset.route === "validation") {
          this.dispatch({ type: "CHOOSE_ROUTE", route: control.dataset.route });
          this.element("#scene-title").focus();
        }
        break;
      case "choose-occupation": {
        const route = control.dataset.route;
        const occupationId = control.dataset.occupationId;
        if ((route === "miner" || route === "validation") && occupationId) {
          this.dispatch({ type: "CHOOSE_OCCUPATION", route, occupationId });
          this.root.querySelector<HTMLElement>(`[data-action="choose-occupation"][data-route="${route}"][data-occupation-id="${occupationId}"]`)?.focus();
        }
        break;
      }
      case "show-finale":
        this.dispatch({ type: "SHOW_FINALE" });
        break;
      case "toggle-bgm":
        void this.updateMedia({ bgmEnabled: !this.media.settings.bgmEnabled });
        break;
      case "toggle-narration":
        void this.updateMedia({ narrationEnabled: !this.media.settings.narrationEnabled });
        break;
      case "toggle-mute":
        void this.updateMedia({ muted: !this.media.settings.muted });
        break;
      case "toggle-subtitles":
        this.updateMedia({ subtitles: !this.media.settings.subtitles });
        break;
      case "toggle-large-text":
        this.updateMedia({ largeText: !this.media.settings.largeText });
        break;
      case "fullscreen":
        void this.toggleFullscreen();
        break;
      case "restart":
        this.openRestartConfirmation();
        break;
      case "cancel-restart":
        this.closeRestartConfirmation();
        break;
      case "confirm-restart":
        this.restart();
        break;
    }
  };

  private readonly handleInput = (event: Event): void => {
    const target = event.target as HTMLInputElement | null;
    if (!target) return;
    const setting = target.dataset.setting;
    if (setting !== "bgmVolume" && setting !== "narrationVolume") return;
    this.media.setSettings({ [setting]: Number(target.value) });
    this.applySettings();
    this.scheduleSave();
  };

  private readonly handleKeydown = (event: KeyboardEvent): void => {
    if (this.element("#restart-confirmation").hidden) return;
    if (event.key === "Escape") {
      event.preventDefault();
      this.closeRestartConfirmation();
      return;
    }
    if (event.key !== "Tab") return;
    const cancel = this.element<HTMLButtonElement>('[data-action="cancel-restart"]');
    const confirm = this.element<HTMLButtonElement>('[data-action="confirm-restart"]');
    const active = this.document.activeElement;
    if (event.shiftKey && active !== confirm) {
      event.preventDefault();
      confirm.focus();
    } else if (!event.shiftKey && active !== cancel) {
      event.preventDefault();
      cancel.focus();
    }
  };

  private readonly handlePageHide = (): void => {
    this.saveCurrentView();
    this.flushSave();
  };

  private readonly handleFullscreenChange = (): void => {
    const button = this.element<HTMLButtonElement>('[data-action="fullscreen"]');
    const active = Boolean(this.document.fullscreenElement);
    button.setAttribute("aria-pressed", String(active));
    button.setAttribute("aria-label", active ? "退出全屏" : "进入全屏");
  };

  private start(): void {
    void this.unlockMedia();
    this.dispatch({ type: "START" });
  }

  private continueSaved(): void {
    if (!this.saved) return;
    const saved = this.saved;
    this.saved = null;
    this.state = saved.story;
    this.media.setSettings(saved.settings);
    this.map.setView(saved.mapView);
    this.applySettings();
    this.render();
    this.enterCurrentView(false);
    void this.unlockMedia();
    this.save();
  }

  private enterNode(nodeId: string): void {
    const node = mapNodes.find((item) => item.id === nodeId);
    if (node?.chapterId) {
      this.dispatch({ type: "ENTER_CHAPTER", chapterId: node.chapterId });
      if (this.state.view === "scene") this.element("#scene-title").focus();
    }
  }

  private dispatch(action: StoryAction): void {
    if (action.type === "RETURN_MAP" || action.type === "CHOOSE_ROUTE" || action.type === "SHOW_FINALE") {
      this.saveCurrentView();
    }
    const previous = this.state;
    const next = reduceStory(previous, action);
    if (next === previous) {
      this.map.render();
      return;
    }
    this.state = next;
    this.archive.update(this.state);
    if (previous.view !== next.view || previous.currentChapter !== next.currentChapter) {
      this.enterCurrentView(true);
    }
    this.render();
    this.save();
  }

  private enterCurrentView(allowNarration: boolean): void {
    const chapter = this.state.currentChapter ? getChapter(this.state.currentChapter) : undefined;
    if (!chapter) {
      this.media.stopNarration();
      return;
    }
    if (this.state.view === "scene") {
      const savedView = this.state.chapters[chapter.id].view;
      const sceneChapter = {
        ...chapter,
        panoramaAsset: diagramUrls[chapter.panoramaAsset] ?? (chapter.panoramaAsset === "assets/panoramas/songkou-sample.jpg" ? samplePanoramaUrl : chapter.panoramaAsset),
        previewAsset: diagramUrls[chapter.previewAsset] ?? (chapter.previewAsset === "assets/illustrations/songkou-preview.svg" ? samplePreviewUrl : chapter.previewAsset),
      };
      void this.panorama.setScene(sceneChapter, [...getChapterHotspots(chapter.id)], savedView).catch(() => {
        this.showToast("场景未能载入，请使用热点清单继续。");
      });
    }
    if (allowNarration) this.media.setChapter(chapter);
  }

  private openHotspot(hotspotId: string): void {
    const hotspot = getHotspot(hotspotId);
    if (!hotspot || this.state.view !== "scene" || hotspot.chapterId !== this.state.currentChapter) return;
    this.saveCurrentView();
    this.dispatch({ type: "INVESTIGATE", hotspotId });
    const chapter = this.state.currentChapter ? getChapter(this.state.currentChapter) : undefined;
    const investigated = chapter ? this.state.chapters[chapter.id].investigated.length : 0;
    const hotspotTotal = chapter?.hotspotIds.length ?? 0;
    this.archive.openEvidence(hotspot.evidenceId, {
      chapterId: this.state.currentChapter,
      hotspotId,
      hotspotProgress: { current: investigated, total: hotspotTotal },
      nextStep: investigated < hotspotTotal
        ? "返回场景，继续寻找下一处线索。"
        : "热点已收齐；返回场景完成本章的排序或路线任务。",
    });
    this.syncArchiveMode();
  }

  private openArchive(): void {
    if (this.state.view === "intro") return;
    const active = this.document.activeElement as HTMLElement | null;
    const archiveTrigger = active?.closest("#scene-task") ? "scene" : "global";
    this.saveCurrentView();
    this.archive.openArchive(this.state, { chapterId: this.state.currentChapter, archiveTrigger });
    this.syncArchiveMode();
  }

  private restoreArchiveFocus(context: ArchiveContext): void {
    if (context.hotspotId) {
      this.root.querySelector<HTMLElement>(`[data-action="open-evidence"][data-hotspot-id="${context.hotspotId}"]`)?.focus();
    } else if (context.archiveTrigger === "scene") {
      this.root.querySelector<HTMLElement>('#scene-task [data-action="open-archive"]')?.focus();
    } else {
      this.root.querySelector<HTMLElement>('.global-controls [data-action="open-archive"]')?.focus();
    }
  }

  private restoreSequenceFocus(hotspotId: string): void {
    const same = this.root.querySelector<HTMLElement>(`[data-action="sequence"][data-hotspot-id="${hotspotId}"]:not([disabled])`);
    const next = same
      ?? this.root.querySelector<HTMLElement>('[data-action="sequence"]:not([disabled])')
      ?? this.root.querySelector<HTMLElement>('#scene-task [data-action="return-map"]');
    next?.focus();
  }

  private syncArchiveMode(): void {
    const canClassify = this.state.view === "scene" && this.state.currentChapter === "archive";
    this.archive.element.querySelectorAll<HTMLButtonElement>('[data-action="classify"]').forEach((button) => {
      button.disabled = !canClassify;
      if (!canClassify) button.title = "进入档案室后可进行分类";
      else button.removeAttribute("title");
    });
  }

  private saveCurrentView(): void {
    if (this.state.view !== "scene" || !this.state.currentChapter) return;
    const view = this.panorama.getView();
    if (!view) return;
    const previous = this.state.chapters[this.state.currentChapter].view;
    if (previous && previous.yaw === view.yaw && previous.pitch === view.pitch && previous.hfov === view.hfov) return;
    this.state = reduceStory(this.state, {
      type: "SET_VIEW",
      chapterId: this.state.currentChapter,
      view,
    });
    this.save();
  }

  private scheduleSave(): void {
    this.pendingSave = true;
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.flushSave(), 200);
  }

  private flushSave(): void {
    if (!this.pendingSave) return;
    this.save();
  }

  private save(): void {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = null;
    this.pendingSave = false;
    if (this.state.view === "intro" && !this.saved) return;
    const data: SaveData = {
      schemaVersion: 1,
      story: this.state.view === "intro" && this.saved ? this.saved.story : this.state,
      settings: { ...this.media.settings },
      mapView: this.map.getView(),
      updatedAt: new Date().toISOString(),
    };
    try {
      this.repository.save(data);
    } catch {
      // The current in-memory session remains usable when storage is unavailable.
    }
    this.saved = data;
    this.syncStorageStatus();
  }

  private async unlockMedia(): Promise<void> {
    try {
      await this.media.unlock();
      if (!this.media.status.audioAvailable) {
        this.showToast("音频未能播放；完整字幕与全部交互仍可使用。");
      }
    } catch {
      this.showToast("音频未能播放；完整字幕与全部交互仍可使用。");
    }
    this.syncMediaControls();
  }

  private async updateMedia(settings: Partial<MediaSettings>): Promise<void> {
    await this.unlockMedia();
    this.media.setSettings(settings);
    this.applySettings();
    this.save();
  }

  private applySettings(): void {
    this.document.body.classList.toggle("large-text", this.media.settings.largeText);
    this.syncMediaControls();
  }

  private syncMediaControls(): void {
    const settings = this.media.settings;
    this.syncToggle("toggle-bgm", settings.bgmEnabled, settings.bgmEnabled ? "关闭背景音乐" : "开启背景音乐");
    this.syncToggle("toggle-narration", settings.narrationEnabled, settings.narrationEnabled ? "关闭旁白" : "开启旁白");
    this.syncToggle("toggle-mute", settings.muted, settings.muted ? "取消静音" : "静音");
    this.syncToggle("toggle-subtitles", settings.subtitles, settings.subtitles ? "隐藏字幕" : "显示字幕");
    this.syncToggle("toggle-large-text", settings.largeText, settings.largeText ? "关闭大字模式" : "开启大字模式");
    const bgmVolume = this.element<HTMLInputElement>('[data-setting="bgmVolume"]');
    const narrationVolume = this.element<HTMLInputElement>('[data-setting="narrationVolume"]');
    bgmVolume.value = String(settings.bgmVolume);
    narrationVolume.value = String(settings.narrationVolume);
    const subtitle = this.element("#subtitle");
    subtitle.hidden = !settings.subtitles || this.state.view === "intro" || this.state.view === "map";
    if (this.media.subtitle && settings.narrationEnabled && this.media.status.narrationActive) {
      subtitle.textContent = this.media.subtitle;
    } else if (this.state.currentChapter) {
      const chapter = getChapter(this.state.currentChapter);
      const hotspotCount = chapter ? getChapterHotspots(chapter.id).length : 0;
      const investigated = chapter ? this.state.chapters[chapter.id].investigated.length : 0;
      subtitle.textContent = hotspotCount > 0
        ? `本章调查进度 ${investigated}/${hotspotCount}：${chapter?.prompt ?? ""}`
        : chapter?.prompt ?? "";
    } else {
      subtitle.textContent = "";
    }
  }

  private syncToggle(action: string, pressed: boolean, label: string): void {
    const button = this.element<HTMLButtonElement>(`[data-action="${action}"]`);
    button.setAttribute("aria-pressed", String(pressed));
    button.setAttribute("aria-label", label);
  }

  private render(): void {
    this.root.dataset.view = this.state.view;
    for (const view of ["intro", "map", "scene", "finale"] as const) {
      this.element(`#${view}-view`).hidden = this.state.view !== view;
    }
    this.element('[data-action="continue"]').hidden = !this.saved;
    this.element<HTMLButtonElement>('[data-action="return-map"]').disabled = this.state.view === "intro" || this.state.view === "map";
    this.element<HTMLButtonElement>('[data-action="open-archive"]').disabled = this.state.view === "intro";
    this.element("#evidence-count").textContent = String(getJourneyEvidenceIds(this.state).length);
    this.map.render();

    if (this.state.currentChapter) {
      const chapter = getChapter(this.state.currentChapter);
      if (chapter) this.renderChapter(chapter);
    }
    if (this.state.view === "finale") this.renderFinale();
    this.syncMediaControls();
    this.syncStorageStatus();
    this.refreshIcons();
  }

  private renderChapter(chapter: ChapterDefinition): void {
    this.element("#scene-eyebrow").textContent = chapter.eyebrow;
    this.element("#scene-title").textContent = chapter.title;
    this.element("#scene-period").textContent = chapter.period;
    this.element("#scene-narration").textContent = chapter.narration;
    this.element("#scene-prompt").textContent = chapter.prompt;
    const progress = this.chapterProgress(chapter);
    const investigated = this.state.chapters[chapter.id].investigated.length;
    const hotspotTotal = chapter.hotspotIds.length;
    this.element("#scene-progress-label").textContent = hotspotTotal > 0 ? "热点调查" : "证据分类";
    this.element("#scene-progress").textContent = hotspotTotal > 0
      ? `${investigated}/${hotspotTotal}`
      : `${progress.current}/${progress.total}`;
    this.element("#scene-extra-progress").textContent = chapter.completion.type === "sequence"
      ? ` · 年代排序 ${this.state.order.length}/${chapter.completion.required.length}`
      : "";
    this.element("#scene-task").innerHTML = this.renderTask(chapter);
  }

  private renderTask(chapter: ChapterDefinition): string {
    const hotspots = getChapterHotspots(chapter.id);
    const progress = this.state.chapters[chapter.id];
    const hotspotBlock = hotspots.length > 0 ? `
      <section class="task-section" aria-labelledby="hotspot-list-title">
        <div class="task-heading"><h3 id="hotspot-list-title">概念热点</h3><span>${progress.investigated.length}/${hotspots.length}</span></div>
          <p>拖动场景寻找发光标记，或直接用下方清单打开概念卡。${chapter.id === "core" ? "清单按场景位置排列，不代表时间顺序。" : ""}</p>
        <div class="scene-hotspot-list">
          ${hotspots.map((hotspot) => {
            const investigated = progress.investigated.includes(hotspot.id);
            const item = getEvidence(hotspot.evidenceId);
            return `<button type="button" class="scene-hotspot ${investigated ? "investigated" : ""}" data-action="open-evidence" data-hotspot-id="${hotspot.id}" aria-pressed="${investigated}">
              <i data-lucide="${hotspotIcons[hotspot.icon]}" aria-hidden="true"></i>
              <span><strong>${escapeHtml(hotspot.label)}</strong><small>${escapeHtml(item?.summary ?? "")}</small></span>
              <i data-lucide="${investigated ? "check" : "chevron-right"}" aria-hidden="true"></i>
            </button>`;
          }).join("")}
        </div>
      </section>` : "";

    switch (chapter.completion.type) {
      case "sequence":
        return hotspotBlock + this.renderSequence(chapter);
      case "route":
        return hotspotBlock + this.renderRoutes();
      case "investigate":
        return hotspotBlock + (progress.complete ? this.renderRoutes() : `<p class="task-note">收齐三处概念后，可选择矿工线或验证者线。</p>`);
      case "occupation":
        return this.renderOccupations(chapter.id as RouteId) + hotspotBlock + (progress.complete ? `<button class="primary-button" type="button" data-action="return-map">返回地图，进入排放舱<i data-lucide="chevron-right" aria-hidden="true"></i></button>` : "");
      case "classify": {
        const correct = archiveEvidenceIds.filter((id) => this.state.categories[id] === expectedCategories[id]).length;
        return `<section class="task-section"><h3>五张说法分类</h3><p>本路线已收集 ${getJourneyEvidenceIds(this.state).length} 张概念卡；分类区另附 2 张另一路线对照卡，不要求先完成双路线。已正确分类 ${correct}/${archiveEvidenceIds.length}。</p><button class="primary-button" type="button" data-action="open-archive"><i data-lucide="archive" aria-hidden="true"></i>打开真假档案室分类</button>${progress.complete ? `<button class="primary-button" type="button" data-action="show-finale">形成结论<i data-lucide="chevron-right" aria-hidden="true"></i></button>` : ""}</section>`;
      }
      case "read":
        return "";
    }
  }

  private renderSequence(chapter: ChapterDefinition): string {
    const progress = this.state.chapters[chapter.id];
    if (progress.investigated.length < chapter.hotspotIds.length) {
      return `<p class="task-note">先调查五处线索，再把三项有年代锚点的迁徙叙事按时间先后排序。姓源传说与后世方志俗谚保留为宗族记忆，不参与年代排序。</p>`;
    }
    const required = chapter.completion.required;
    return `<section class="task-section" aria-labelledby="sequence-title">
      <div class="task-heading"><h3 id="sequence-title">梅州迁徙时间线</h3><span>${this.state.order.length}/${required.length}</span></div>
      <p>只排列有时代锚点的三项。顺序错误会退回重排，不扣除已收档案。</p>
      <div class="sequence-list">${required.map((id) => {
        const index = this.state.order.indexOf(id);
        return `<button type="button" data-action="sequence" data-hotspot-id="${id}" class="${index >= 0 ? "placed" : ""}" ${index >= 0 ? "disabled" : ""}><span>${index >= 0 ? index + 1 : "·"}</span>${escapeHtml(getEvidence(getHotspot(id)?.evidenceId ?? "")?.title ?? id)}</button>`;
      }).join("")}</div>
      ${progress.complete ? `<p class="task-success"><i data-lucide="check" aria-hidden="true"></i>时间线完成。返回地图后可重游松口或进入海外章节。</p><button class="secondary-button" type="button" data-action="return-map">返回迁徙地图</button>` : ""}
    </section>`;
  }

  private renderRoutes(): string {
    return `<section class="task-section" aria-labelledby="route-title"><h3 id="route-title">选择你的角色线</h3><p>矿工线看「注册、接活、别被淘汰」；验证者线看「质押、打分、与共识一致」。两条线都源自官方文档，选一条深挖，另一条可随时回来重游。</p><div class="route-grid">${routes.map((route) => {
      const id = route.id as RouteId;
      const chapter = getChapter(id)!;
      return `<button type="button" class="route-card ${this.state.completedRoutes.includes(id) ? "complete" : ""}" data-action="choose-route" data-route="${id}"><i data-lucide="${id === "miner" ? "pickaxe" : "landmark"}" aria-hidden="true"></i><strong>${chapter.title}</strong><span>${escapeHtml(chapter.prompt)}</span><small>${evidenceLabels[route.evidenceStatus]} · 来源 ${route.sourceIds.join("、")}${this.state.completedRoutes.includes(id) ? " · 已完成，可重游" : ""}</small></button>`;
    }).join("")}</div></section>`;
  }

  private renderOccupations(route: RouteId): string {
    const selected = this.state.choices[`occupation-${route}`];
    const chosen = occupations[route].find((item) => item.id === selected);
    return `<section class="task-section" aria-labelledby="occupation-title"><h3 id="occupation-title">选择你的角色</h3><p>角色选择会写入档案与结局，但不会改变链上的真实规则；它只用来帮你从不同视角理解同一套机制。</p><div class="occupation-grid">${occupations[route].map((occupation) => `<button type="button" data-action="choose-occupation" data-route="${route}" data-occupation-id="${occupation.id}" class="occupation-card ${selected === occupation.id ? "selected" : ""}" aria-pressed="${selected === occupation.id}"><strong>${escapeHtml(occupation.title)}</strong><span>${escapeHtml(occupation.description)}</span></button>`).join("")}</div>${chosen ? `<p class="task-note">${escapeHtml(chosen.outcome)}</p>` : ""}</section>`;
  }

  private renderFinale(): void {
    const chapter = getChapter("finale")!;
    const selectedRoutes = [...new Set([...this.state.completedRoutes, ...(this.state.route ? [this.state.route] : [])])];
    const currentRoute = this.state.route ?? selectedRoutes.at(-1) ?? null;
    const routeNames = currentRoute ? (currentRoute === "miner" ? "矿工线" : "验证者线") : "尚未选择路线";
    const occupationSummary = currentRoute ? [currentRoute].map((route) => {
      const selected = this.state.choices[`occupation-${route}`];
      return occupations[route].find((item) => item.id === selected)?.title;
    }).filter((title): title is string => Boolean(title)).join("、") || "尚未选择营生" : "尚未选择营生";
    const comparisonRoutes = selectedRoutes.filter((route) => route !== currentRoute);
    const comparisonText = comparisonRoutes.length > 0
      ? `未并入本次个人年表的对照路线：${comparisonRoutes.map((route) => route === "miner" ? "矿工线" : "验证者线").join("、")}。`
      : "尚未体验另一路线。";
    this.element("#finale-content").innerHTML = `<article class="finale-card"><p class="eyebrow">${chapter.eyebrow}</p><h2>${chapter.title}</h2><p>${chapter.narration}</p><ol class="migration-timeline"><li><time>第 1 站</time><div><strong>主链与代币</strong><span>Subtensor 负责登记、权重与发行；TAO 是计价单位。</span></div></li><li><time>第 2 站</time><div><strong>子网与机制</strong><span>netuid 标识独立市场，任务由子网代码定义。</span></div></li><li><time>第 3 站</time><div><strong>你的角色线：${routeNames}</strong><span>角色：${occupationSummary}。这条路线只记录本次探索。</span></div></li><li><time>第 4 站</time><div><strong>排放与定价</strong><span>每个 tempo 分五份；alpha 与 AMM 决定子网价值。</span></div></li><li><time>下一站</time><div><strong>选一个子网，跑一遍 btcli</strong><span>理解只是开始，第一次注册才是真正的门槛。</span></div></li></ol><p>本次路线收集 ${getJourneyEvidenceIds(this.state).length} 张概念卡；档案室另附 2 张跨路线对照卡。${comparisonText}回看这份记录：哪些说法来自官方文档，哪些只是社区实践或合理推断？</p><div class="button-row"><button class="secondary-button" type="button" data-action="return-map"><i data-lucide="map-pinned" aria-hidden="true"></i>回地图重游另一条路线</button><button class="text-button" type="button" data-action="restart"><i data-lucide="rotate-ccw" aria-hidden="true"></i>确认后重新开始</button></div></article>`;
  }

  private nodeProgress(nodeId: string): MapNodeProgress {
    const node = mapNodes.find((item) => item.id === nodeId);
    return node?.chapterId ? this.chapterProgress(getChapter(node.chapterId)!) : { current: 0, total: 0 };
  }

  private chapterProgress(chapter: ChapterDefinition): MapNodeProgress {
    const progress = this.state.chapters[chapter.id];
    switch (chapter.completion.type) {
      case "sequence":
        return { current: progress.investigated.length + this.state.order.length, total: chapter.hotspotIds.length + chapter.completion.required.length };
      case "occupation":
        return { current: progress.investigated.length + (this.state.choices[`occupation-${chapter.id}`] ? 1 : 0), total: chapter.hotspotIds.length + 1 };
      case "classify":
        return { current: archiveEvidenceIds.filter((id) => this.state.categories[id] === expectedCategories[id]).length, total: archiveEvidenceIds.length };
      case "read":
        return { current: progress.complete ? 1 : 0, total: 1 };
      default:
        return { current: progress.investigated.length, total: chapter.completion.required.length };
    }
  }

  private openRestartConfirmation(): void {
    const dialog = this.element("#restart-confirmation");
    this.restartFocus = this.document.activeElement as HTMLElement | null;
    this.setRestartBackgroundInert(true);
    dialog.hidden = false;
    this.element<HTMLButtonElement>('[data-action="cancel-restart"]').focus();
  }

  private closeRestartConfirmation(): void {
    this.element("#restart-confirmation").hidden = true;
    this.setRestartBackgroundInert(false);
    if (this.restartFocus?.isConnected && this.restartFocus.getClientRects().length > 0) {
      this.restartFocus.focus();
    } else {
      this.element<HTMLButtonElement>('[data-action="start"]').focus();
    }
    this.restartFocus = null;
  }

  private setRestartBackgroundInert(inert: boolean): void {
    for (const selector of [".skip-link", ".app-header", "#main-content", "#archive-root"]) {
      this.element(selector).inert = inert;
    }
  }

  private restart(): void {
    this.archive.close();
    this.media.stopNarration();
    this.repository.clear();
    this.saved = null;
    this.state = createStoryState();
    this.map.setView({ x: 0, y: 0, scale: 1 });
    this.panorama.destroy();
    this.panorama = this.makePanorama(this.panoramaFactory);
    this.render();
    this.closeRestartConfirmation();
    this.showToast(this.repository.isPersistent ? "已安全重开，旧进度已清除。" : "已重开；本次进度仅保留在当前会话。");
  }

  private async toggleFullscreen(): Promise<void> {
    try {
      if (this.document.fullscreenElement) {
        await this.document.exitFullscreen?.();
      } else if (this.root.requestFullscreen) {
        await this.root.requestFullscreen();
      } else {
        throw new Error("Fullscreen unavailable");
      }
    } catch {
      this.showToast("浏览器未允许全屏；全窗口布局不影响任何剧情操作。");
    }
  }

  private syncStorageStatus(): void {
    this.element("#storage-status").textContent = this.repository.isPersistent ? "进度自动保存在本机" : "存储不可用，进度仅保留在本次会话";
  }

  private showToast(message: string): void {
    const toast = this.element("#toast");
    toast.textContent = message;
    toast.classList.add("show");
    if (this.toastTimer) clearTimeout(this.toastTimer);
    this.toastTimer = setTimeout(() => toast.classList.remove("show"), 3600);
  }

  private element<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.root.querySelector<T>(selector);
    if (!element) throw new Error(`Missing app element: ${selector}`);
    return element;
  }
}

function escapeHtml(value: string): string {
  return value
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#39;");
}



