import { describe, expect, it, vi } from "vitest";
import indexHtml from "../../index.html?raw";
import { DEFAULT_MEDIA_SETTINGS } from "../media/MediaDirector";
import { SaveRepository } from "../persistence/SaveRepository";
import { createStoryState, reduceStory } from "../story/StoryEngine";
import type { MapViewOptions } from "../map/MapView";
import type { PanoramaViewCallbacks } from "../panorama/types";
import { getChapter } from "../content";
import type { ChapterDefinition, StoryState, ViewAngle } from "../content";
import { AppShell, type AppShellOptions } from "./AppShell";

class FakeClassList {
  private readonly names = new Set<string>();
  add(name: string): void { this.names.add(name); }
  remove(name: string): void { this.names.delete(name); }
  toggle(name: string, force?: boolean): void {
    if (force ?? !this.names.has(name)) this.names.add(name);
    else this.names.delete(name);
  }
  contains(name: string): boolean { return this.names.has(name); }
}

class FakeElement {
  readonly classList = new FakeClassList();
  readonly dataset: Record<string, string> = {};
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Array<(event: unknown) => void>>();
  readonly ownerDocument: FakeDocument;
  hidden = false;
  disabled = false;
  inert = false;
  isConnected = true;
  visible = true;
  textContent = "";
  innerHTML = "";
  value = "";

  constructor(ownerDocument: FakeDocument) {
    this.ownerDocument = ownerDocument;
  }

  setAttribute(name: string, value: string): void { this.attributes.set(name, value); }
  getAttribute(name: string): string | null { return this.attributes.get(name) ?? null; }
  removeAttribute(name: string): void { this.attributes.delete(name); }
  addEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.set(type, [...(this.listeners.get(type) ?? []), listener]);
  }
  removeEventListener(type: string, listener: (event: unknown) => void): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((item) => item !== listener));
  }
  emit(type: string, event: unknown = {}): void {
    for (const listener of this.listeners.get(type) ?? []) listener(event);
  }
  closest(selector: string): FakeElement | null {
    return selector === "[data-action]" && this.dataset.action ? this : null;
  }
  focus(): void { this.ownerDocument.activeElement = this as unknown as HTMLElement; }
  getClientRects(): object[] { return this.visible ? [{}] : []; }
  querySelector(_selector: string): FakeElement | null { return null; }
  querySelectorAll(_selector: string): FakeElement[] { return []; }
}

class FakeDocument {
  readonly body = new FakeElement(this);
  readonly documentElement = new FakeElement(this);
  activeElement: HTMLElement | null = null;
  fullscreenElement: HTMLElement | null = null;
  defaultView = { addEventListener: vi.fn(), removeEventListener: vi.fn() };
  addEventListener(): void {}
  removeEventListener(): void {}
}

class FakeRoot extends FakeElement {
  private readonly elements = new Map<string, FakeElement>();
  override querySelector(selector: string): FakeElement {
    let element = this.elements.get(selector);
    if (!element) {
      element = new FakeElement(this.ownerDocument);
      const action = /^\[data-action="([^"]+)"\]$/.exec(selector)?.[1];
      if (action) element.dataset.action = action;
      this.elements.set(selector, element);
    }
    return element;
  }
  override querySelectorAll(): FakeElement[] { return []; }
}

function makeMedia() {
  let settings = { ...DEFAULT_MEDIA_SETTINGS };
  let subtitle = "";
  return {
    get settings() { return { ...settings }; },
    get subtitle() { return subtitle; },
    status: { audioAvailable: true, narrationActive: false },
    unlock: vi.fn(async () => undefined),
    setChapter: vi.fn((chapter: ChapterDefinition) => { subtitle = chapter.narration; }),
    setSettings: vi.fn((next: Partial<typeof settings>) => { settings = { ...settings, ...next }; }),
    playNarration: vi.fn(async () => undefined),
    stopNarration: vi.fn(),
    dispose: vi.fn(),
  };
}

function setup(saved?: { story: StoryState; mapView?: { x: number; y: number; scale: number } }) {
  const document = new FakeDocument();
  const root = new FakeRoot(document);
  const repository = new SaveRepository(null);
  if (saved) {
    repository.save({
      schemaVersion: 1,
      story: saved.story,
      settings: { ...DEFAULT_MEDIA_SETTINGS, largeText: true },
      mapView: saved.mapView ?? { x: 12, y: -8, scale: 2 },
      updatedAt: new Date().toISOString(),
    });
  }
  const media = makeMedia();
  let mapOptions: MapViewOptions | undefined;
  let panoramaCallbacks: PanoramaViewCallbacks | undefined;
  let archiveCallbacks: Parameters<NonNullable<AppShellOptions["createArchive"]>>[1] | undefined;
  const panorama = {
    setScene: vi.fn(async (_chapter: ChapterDefinition, _hotspots: unknown, _view?: ViewAngle) => undefined),
    getView: vi.fn(() => ({ yaw: 22, pitch: -3, hfov: 80 })),
    setView: vi.fn(),
    destroy: vi.fn(),
  };
  const archive = {
    openEvidence: vi.fn(),
    openArchive: vi.fn(),
    update: vi.fn(),
    close: vi.fn(),
    element: new FakeElement(document),
  };
  const shell = new AppShell(root as unknown as HTMLElement, {
    repository,
    media: media as never,
    refreshIcons: vi.fn(),
    createMap: (_container, options) => {
      mapOptions = options;
      return { render: vi.fn(), getView: vi.fn(() => ({ x: 0, y: 0, scale: 1 })), setView: vi.fn(), destroy: vi.fn() } as never;
    },
    createPanorama: (_container, callbacks) => {
      panoramaCallbacks = callbacks;
      return panorama as never;
    },
    createArchive: (_container, callbacks) => {
      archiveCallbacks = callbacks;
      return archive as never;
    },
  });
  const click = (action: string, dataset: Record<string, string> = {}) => {
    const target = new FakeElement(document);
    Object.assign(target.dataset, { action }, dataset);
    document.activeElement = target as unknown as HTMLElement;
    root.emit("click", { target });
    return target;
  };
  return { shell, root, document, repository, media, mapOptions: () => mapOptions!, panoramaCallbacks: () => panoramaCallbacks!, archiveCallbacks: () => archiveCallbacks!, panorama, archive, click };
}

describe("immersive entry contracts", () => {
  it("provides stable selectors for the Songkou browser gate", () => {
    const html = indexHtml;
    for (const selector of ["data-action=\"continue\"", "id=\"map-root\"", "id=\"panorama-root\"", "data-action=\"open-archive\"", "data-action=\"return-map\""]) {
      expect(html).toContain(selector);
    }
  });
});

describe("AppShell coordination", () => {
  it("runs Songkou selection, investigation, archive return and map progress through one save", async () => {
    const fixture = setup();
    fixture.click("start");
    fixture.mapOptions().onSelect("dock");
    fixture.mapOptions().onEnter("dock");
    await Promise.resolve();
    fixture.click("open-archive");
    expect(fixture.repository.load()?.story.chapters.dock.view).toEqual({ yaw: 22, pitch: -3, hfov: 80 });
    fixture.panoramaCallbacks().onHotspot("songkou-route");

    expect(fixture.panorama.setScene).toHaveBeenCalledWith(expect.objectContaining({ id: "dock" }), expect.anything(), undefined);
    expect(fixture.archive.openEvidence).toHaveBeenCalledWith("songkou-route", {
      chapterId: "dock",
      hotspotId: "songkou-route",
      hotspotProgress: { current: 1, total: 3 },
      nextStep: "返回场景，继续寻找下一处线索。",
    });
    expect(fixture.repository.load()?.story.chapters.dock).toMatchObject({ step: 1, investigated: ["songkou-route"], view: { yaw: 22, pitch: -3, hfov: 80 } });
    expect(fixture.mapOptions().getNodeProgress?.("dock")).toEqual({ current: 1, total: 3 });

    const narrationCalls = fixture.media.setChapter.mock.calls.length;
    fixture.click("return-map");
    expect(fixture.repository.load()?.story.view).toBe("map");
    expect(fixture.repository.load()?.story.chapters.dock.view).toEqual({ yaw: 22, pitch: -3, hfov: 80 });
    expect(fixture.media.setChapter).toHaveBeenCalledTimes(narrationCalls);
  });

  it("keeps subtitles on the current chapter across successive chapter changes", () => {
    const fixture = setup();
    fixture.click("start");
    fixture.mapOptions().onEnter("dock");
    expect(fixture.root.querySelector("#subtitle").textContent).toContain("本章调查进度 0/3");

    for (const hotspotId of ["songkou-route", "qiaopi-letter", "passage-ticket"]) {
      fixture.panoramaCallbacks().onHotspot(hotspotId);
    }
    fixture.click("choose-route", { route: "malaysia" });
    expect(fixture.root.querySelector("#scene-title").textContent).toBe(getChapter("malaysia")!.title);
    expect(fixture.root.querySelector("#scene-narration").textContent).toBe(getChapter("malaysia")!.narration);
    expect(fixture.root.querySelector("#subtitle").textContent).toContain("本章调查进度 0/5");

    fixture.click("return-map");
    fixture.mapOptions().onEnter("dock");
    expect(fixture.root.querySelector("#subtitle").textContent).toContain("本章调查进度");
  });

  it("shows narration subtitles only while narration is actively playing", () => {
    const fixture = setup();
    fixture.click("start");
    fixture.mapOptions().onEnter("dock");

    fixture.media.setSettings({ narrationEnabled: true });
    fixture.media.status.narrationActive = true;
    (fixture.shell as unknown as { syncMediaControls: () => void }).syncMediaControls();
    expect(fixture.root.querySelector("#subtitle").textContent).toBe(getChapter("dock")!.narration);

    fixture.media.status.narrationActive = false;
    (fixture.shell as unknown as { syncMediaControls: () => void }).syncMediaControls();
    expect(fixture.root.querySelector("#subtitle").textContent).toContain("本章调查进度 0/3");
  });

  it("separates hotspot investigation from the ancestral timeline sequence", () => {
    const fixture = setup();
    fixture.click("start");
    fixture.mapOptions().onEnter("ancestral");

    expect(fixture.root.querySelector("#scene-progress-label").textContent).toBe("热点调查");
    expect(fixture.root.querySelector("#scene-progress").textContent).toBe("0/5");
    expect(fixture.root.querySelector("#scene-extra-progress").textContent).toBe(" · 年代排序 0/3");
  });

  it("restores focus to the newly rendered hotspot after evidence closes", () => {
    const fixture = setup();
    fixture.click("start");
    fixture.mapOptions().onEnter("dock");
    fixture.click("open-evidence", { hotspotId: "songkou-route" });
    const context = fixture.archive.openEvidence.mock.calls[0][1];

    fixture.archiveCallbacks().onClose(context);
    const replacement = fixture.root.querySelector('[data-action="open-evidence"][data-hotspot-id="songkou-route"]');
    expect(fixture.document.activeElement).toBe(replacement as unknown as HTMLElement);
  });

  it("traps restart focus, makes the background inert, and restores the opener", () => {
    const fixture = setup();
    const opener = fixture.click("restart");
    const cancel = fixture.root.querySelector('[data-action="cancel-restart"]');
    const confirm = fixture.root.querySelector('[data-action="confirm-restart"]');
    const main = fixture.root.querySelector("#main-content");
    expect(fixture.document.activeElement).toBe(cancel as unknown as HTMLElement);
    expect(main.inert).toBe(true);

    fixture.root.emit("keydown", { key: "Tab", shiftKey: true, preventDefault: vi.fn() });
    expect(fixture.document.activeElement).toBe(confirm as unknown as HTMLElement);
    fixture.root.emit("keydown", { key: "Tab", shiftKey: false, preventDefault: vi.fn() });
    expect(fixture.document.activeElement).toBe(cancel as unknown as HTMLElement);

    fixture.root.emit("keydown", { key: "Escape", preventDefault: vi.fn() });
    expect(main.inert).toBe(false);
    expect(fixture.document.activeElement).toBe(opener as unknown as HTMLElement);
  });

  it("focuses the visible start button when a confirmed restart opener becomes hidden", () => {
    const fixture = setup();
    const finaleOpener = fixture.click("restart");
    finaleOpener.visible = false;
    fixture.click("confirm-restart");

    const start = fixture.root.querySelector('[data-action="start"]');
    expect(fixture.document.activeElement).toBe(start as unknown as HTMLElement);
  });

  it("coalesces map and volume writes while story actions and pagehide flush immediately", async () => {
    const fixture = setup();
    fixture.click("start");
    const writes = vi.spyOn(fixture.repository, "save");

    for (let index = 0; index < 20; index += 1) {
      fixture.mapOptions().onViewChange?.({ x: index * 2, y: -index, scale: 1.5 });
    }
    expect(writes).toHaveBeenCalledTimes(0);
    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(writes).toHaveBeenCalledTimes(1);

    for (let index = 0; index < 12; index += 1) {
      const target = new FakeElement(fixture.document);
      target.dataset.setting = "bgmVolume";
      target.value = String(index / 11);
      fixture.root.emit("input", { target });
    }
    const pagehide = fixture.document.defaultView.addEventListener.mock.calls.find(([type]) => type === "pagehide")?.[1] as () => void;
    pagehide();
    expect(writes).toHaveBeenCalledTimes(2);
    expect(fixture.repository.load()?.settings.bgmVolume).toBe(1);
    await new Promise((resolve) => setTimeout(resolve, 220));
    expect(writes).toHaveBeenCalledTimes(2);

    for (let index = 0; index < 5; index += 1) {
      fixture.mapOptions().onViewChange?.({ x: index, y: 0, scale: 2 });
    }
    fixture.mapOptions().onSelect("dock");
    expect(writes).toHaveBeenCalledTimes(3);
    expect(fixture.repository.load()?.story.selectedNode).toBe("dock");

    const target = new FakeElement(fixture.document);
    target.dataset.setting = "narrationVolume";
    target.value = "0.35";
    fixture.root.emit("input", { target });
    fixture.shell.destroy();
    expect(writes).toHaveBeenCalledTimes(4);
    expect(fixture.repository.load()?.settings.narrationVolume).toBe(0.35);
  });

  it("continues a saved scene with its panorama and settings, and confirms reset", async () => {
    const initial = reduceStory(createStoryState(), { type: "START" });
    const story = reduceStory(initial, { type: "ENTER_CHAPTER", chapterId: "dock" });
    story.chapters.dock.view = { yaw: 18, pitch: 2, hfov: 75 };
    const fixture = setup({ story });

    expect((fixture.root.querySelector('[data-action="continue"]') as FakeElement).hidden).toBe(false);
    fixture.click("toggle-mute");
    await vi.waitFor(() => expect(fixture.media.setSettings).toHaveBeenCalledWith({ muted: true }));
    expect(fixture.repository.load()?.story.currentChapter).toBe("dock");
    fixture.click("continue");
    await Promise.resolve();
    expect(fixture.panorama.setScene).toHaveBeenCalledWith(expect.objectContaining({ id: "dock" }), expect.anything(), story.chapters.dock.view);
    expect(fixture.document.body.classList.contains("large-text")).toBe(true);

    fixture.click("restart");
    expect((fixture.root.querySelector("#restart-confirmation") as FakeElement).hidden).toBe(false);
    expect(fixture.repository.load()).not.toBeNull();
    fixture.click("confirm-restart");
    expect(fixture.repository.load()).toBeNull();
    expect((fixture.root.querySelector('[data-action="continue"]') as FakeElement).hidden).toBe(true);
  });
});
