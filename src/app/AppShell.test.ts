import { describe, expect, it, vi } from "vitest";
import indexHtml from "../../index.html?raw";
import { DEFAULT_MEDIA_SETTINGS } from "../media/MediaDirector";
import { SaveRepository } from "../persistence/SaveRepository";
import { createStoryState, reduceStory } from "../story/StoryEngine";
import type { MapViewOptions } from "../map/MapView";
import type { PanoramaViewCallbacks } from "../panorama/types";
import type { ChapterDefinition, StoryState, ViewAngle } from "../content";
import { AppShell } from "./AppShell";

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
  return {
    get settings() { return { ...settings }; },
    status: { audioAvailable: true },
    subtitle: "完整章节字幕",
    unlock: vi.fn(async () => undefined),
    setChapter: vi.fn(),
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
    createArchive: () => archive as never,
  });
  const click = (action: string) => {
    const target = new FakeElement(document);
    target.dataset.action = action;
    root.emit("click", { target });
  };
  return { shell, root, document, repository, media, mapOptions: () => mapOptions!, panoramaCallbacks: () => panoramaCallbacks!, panorama, archive, click };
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
    expect(fixture.archive.openEvidence).toHaveBeenCalledWith("songkou-route", { chapterId: "dock" });
    expect(fixture.repository.load()?.story.chapters.dock).toMatchObject({ step: 1, investigated: ["songkou-route"], view: { yaw: 22, pitch: -3, hfov: 80 } });
    expect(fixture.mapOptions().getNodeProgress?.("dock")).toEqual({ current: 1, total: 3 });

    const narrationCalls = fixture.media.setChapter.mock.calls.length;
    fixture.click("return-map");
    expect(fixture.repository.load()?.story.view).toBe("map");
    expect(fixture.repository.load()?.story.chapters.dock.view).toEqual({ yaw: 22, pitch: -3, hfov: 80 });
    expect(fixture.media.setChapter).toHaveBeenCalledTimes(narrationCalls);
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
