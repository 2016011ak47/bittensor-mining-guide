import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ChapterDefinition, ChapterId, HotspotDefinition, ViewAngle } from "../content/types";
import { PannellumAdapter } from "./PannellumAdapter";
import { PanoramaView } from "./PanoramaView";
import type { PannellumLoader, PannellumViewer, PannellumViewerConfig } from "./types";

class FakePanoramaImage {
  onload: ((event: Event) => void) | null = null;
  onerror: ((event: Event) => void) | null = null;
  readonly naturalWidth = 2048;
  readonly naturalHeight = 1024;
  private currentSrc = "";

  set src(value: string) {
    this.currentSrc = value;
    queueMicrotask(() => {
      const eventType = value.includes("invalid") || value.includes("missing") ? "error" : "load";
      const event = new Event(eventType);
      if (eventType === "error") this.onerror?.(event);
      else this.onload?.(event);
    });
  }

  async decode(): Promise<void> {
    if (this.currentSrc.includes("decode-failure")) throw new Error("Image decode failed");
  }
}

beforeEach(() => {
  vi.stubGlobal("Image", FakePanoramaImage);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

type FakeListener = (event: Event) => void;

class FakeElement {
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, Set<FakeListener>>();
  parentElement: FakeElement | null = null;
  textContent = "";
  className = "";
  src = "";
  alt = "";
  type = "";

  constructor(readonly tagName: string, readonly ownerDocument: FakeDocument) {}

  append(...nodes: FakeElement[]): void {
    for (const node of nodes) {
      node.parentElement = this;
      this.children.push(node);
    }
  }

  replaceChildren(...nodes: FakeElement[]): void {
    for (const child of this.children) child.parentElement = null;
    this.children.length = 0;
    this.append(...nodes);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  addEventListener(type: string, listener: FakeListener): void {
    const listeners = this.listeners.get(type) ?? new Set<FakeListener>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: FakeListener): void {
    this.listeners.get(type)?.delete(listener);
  }

  click(): void {
    this.dispatchEvent({ target: this } as unknown as Event);
  }

  dispatchEvent(event: Event): void {
    for (const listener of this.listeners.get(event.type ?? "click") ?? []) listener(event);
    this.parentElement?.dispatchEvent(event);
  }

  closest(selector: string): FakeElement | null {
    const attribute = selector.match(/^\[([^\]]+)\]$/)?.[1];
    if (!attribute) return null;
    let current: FakeElement | null = this;
    while (current) {
      if (current.attributes.has(attribute)) return current;
      current = current.parentElement;
    }
    return null;
  }
}

class FakeDocument {
  createElement(tagName: string): FakeElement {
    return new FakeElement(tagName, this);
  }
}

class FakeViewer {
  readonly handlers = new Map<string, Set<(payload?: unknown) => void>>();
  destroyed = false;
  private yaw: number;
  private pitch: number;
  private hfov: number;

  constructor(readonly config: PannellumViewerConfig) {
    this.yaw = config.yaw ?? 0;
    this.pitch = config.pitch ?? 0;
    this.hfov = config.hfov ?? 100;
  }

  getYaw(): number { return this.yaw; }
  getPitch(): number { return this.pitch; }
  getHfov(): number { return this.hfov; }
  setYaw(value: number): void { this.yaw = value; }
  setPitch(value: number): void { this.pitch = value; }
  setHfov(value: number): void { this.hfov = value; }

  on(type: string, handler: (payload?: unknown) => void): void {
    const handlers = this.handlers.get(type) ?? new Set<(payload?: unknown) => void>();
    handlers.add(handler);
    this.handlers.set(type, handlers);
  }

  off(type: string, handler: (payload?: unknown) => void): void {
    this.handlers.get(type)?.delete(handler);
  }

  emit(type: string, payload?: unknown): void {
    for (const handler of this.handlers.get(type) ?? []) handler(payload);
  }

  destroy(): void {
    this.destroyed = true;
    this.handlers.clear();
  }
}

function createRoot(): { root: HTMLElement; fakeRoot: FakeElement } {
  const document = new FakeDocument();
  const fakeRoot = document.createElement("div");
  return { root: fakeRoot as unknown as HTMLElement, fakeRoot };
}

function createChapter(id: ChapterId = "dock"): ChapterDefinition {
  return {
    id,
    title: id === "dock" ? "松口码头" : "海外场景",
    eyebrow: "第二幕",
    period: "近现代",
    narration: "章节叙述",
    prompt: "调查热点",
    mapNodeId: id,
    panoramaAsset: "assets/panoramas/songkou-sample.jpg",
    previewAsset: "assets/illustrations/songkou-preview.svg",
    initialView: { yaw: 12, pitch: -3, hfov: 90 },
    hotspotIds: ["songkou-route"],
    completion: { type: "investigate", required: ["songkou-route"] },
  };
}

function createHotspot(id = "songkou-route", chapterId: ChapterId = "dock"): HotspotDefinition {
  return {
    id,
    chapterId,
    yaw: -45,
    pitch: 4,
    label: "水路",
    icon: "ship",
    evidenceId: id,
  };
}

function createLoader(viewers: FakeViewer[]): PannellumLoader {
  return async () => (_container: HTMLElement, config: PannellumViewerConfig) => {
    const viewer = new FakeViewer(config);
    viewers.push(viewer);
    return viewer as unknown as PannellumViewer;
  };
}

function descendants(element: FakeElement): FakeElement[] {
  return element.children.flatMap((child) => [child, ...descendants(child)]);
}

function visibleText(element: FakeElement): string {
  return [element.textContent, ...element.children.map(visibleText)].join(" ");
}

const initialView: ViewAngle = { yaw: 12, pitch: -3, hfov: 90 };

function adapterOptions(
  root: HTMLElement,
  overrides: Partial<Parameters<typeof PannellumAdapter.create>[0]> = {},
): Parameters<typeof PannellumAdapter.create>[0] {
  return {
    container: root,
    panorama: "assets/panoramas/songkou-sample.jpg",
    initialView,
    hotspots: [createHotspot()],
    onHotspot: vi.fn(),
    onFallback: vi.fn(),
    ...overrides,
  };
}

describe("PannellumAdapter", () => {
  it("configures a local equirectangular panorama and emits only hotspot ids", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const onHotspot = vi.fn();
    const onFallback = vi.fn();
    const adapter = await PannellumAdapter.create(
      adapterOptions(root, { onHotspot, onFallback }),
      createLoader(viewers),
    );

    expect(adapter).not.toBeNull();
    expect(viewers).toHaveLength(1);
    expect(viewers[0].config).toMatchObject({
      type: "equirectangular",
      panorama: "assets/panoramas/songkou-sample.jpg",
      autoLoad: true,
      showZoomCtrl: false,
      yaw: 12,
      pitch: -3,
      hfov: 90,
    });
    expect(viewers[0].config.hotSpots).toHaveLength(1);
    expect(viewers[0].config.hotSpots?.[0]).toMatchObject({
      id: "songkou-route",
      yaw: -45,
      pitch: 4,
      text: "水路",
    });

    viewers[0].config.hotSpots?.[0].clickHandlerFunc({} as Event);
    expect(onHotspot).toHaveBeenCalledWith("songkou-route");
    expect(onFallback).not.toHaveBeenCalled();
  });

  it("reads and writes yaw, pitch and hfov as one view", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const adapter = await PannellumAdapter.create(adapterOptions(root), createLoader(viewers));
    const nextView = { yaw: 132.5, pitch: -18.25, hfov: 62 };

    adapter?.setView(nextView);

    expect(viewers[0].getYaw()).toBe(132.5);
    expect(viewers[0].getPitch()).toBe(-18.25);
    expect(viewers[0].getHfov()).toBe(62);
    expect(adapter?.getView()).toEqual(nextView);
    expect(adapter?.getView()).not.toBe(nextView);
  });

  it.each([
    "data:image/jpeg;base64,invalid",
    "file:///definitely-missing-panorama.jpg",
  ])("rejects an unreadable panorama before creating the viewer: %s", async (panorama) => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const onFallback = vi.fn();

    const adapter = await PannellumAdapter.create(
      adapterOptions(root, { panorama, onFallback }),
      createLoader(viewers),
    );

    expect(adapter).toBeNull();
    expect(viewers).toHaveLength(0);
    expect(onFallback).toHaveBeenCalledWith(expect.any(Error));
  });

  it("rejects a decode failure before creating the viewer", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const onFallback = vi.fn();

    const adapter = await PannellumAdapter.create(
      adapterOptions(root, { panorama: "decode-failure.jpg", onFallback }),
      createLoader(viewers),
    );

    expect(adapter).toBeNull();
    expect(viewers).toHaveLength(0);
    expect(onFallback).toHaveBeenCalledWith(expect.any(Error));
  });

  it("falls back when the viewer constructor fails", async () => {
    const { root } = createRoot();
    const onFallback = vi.fn();
    const failure = new Error("WebGL unavailable");
    const loader: PannellumLoader = async () => () => { throw failure; };

    const adapter = await PannellumAdapter.create(adapterOptions(root, { onFallback }), loader);

    expect(adapter).toBeNull();
    expect(onFallback).toHaveBeenCalledWith(failure);
  });

  it("falls back when the panorama asset emits an error", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const onFallback = vi.fn();
    const adapter = await PannellumAdapter.create(
      adapterOptions(root, { onFallback }),
      createLoader(viewers),
    );
    const failure = new Error("Image decode failed");

    viewers[0].emit("error", failure);

    expect(onFallback).toHaveBeenCalledWith(failure);
    expect(viewers[0].destroyed).toBe(true);
    expect(adapter?.getView()).toEqual(initialView);
    viewers[0].emit("error", failure);
    expect(onFallback).toHaveBeenCalledTimes(1);
  });

  it("destroys the viewer and detaches its event handlers once", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const adapter = await PannellumAdapter.create(adapterOptions(root), createLoader(viewers));

    adapter?.destroy();
    adapter?.destroy();

    expect(viewers[0].destroyed).toBe(true);
    expect(viewers[0].handlers.size).toBe(0);
  });
});

describe("PanoramaView", () => {
  it.each([
    "data:image/jpeg;base64,invalid",
    "file:///definitely-missing-panorama.jpg",
  ])("keeps the static hotspot workflow available for asset failure: %s", async (panoramaAsset) => {
    const { root, fakeRoot } = createRoot();
    const viewers: FakeViewer[] = [];
    const onHotspot = vi.fn();
    const onFallback = vi.fn();
    const view = new PanoramaView(root, { onHotspot, onFallback }, createLoader(viewers));

    await view.setScene({ ...createChapter(), panoramaAsset }, [createHotspot()]);

    expect(viewers).toHaveLength(0);
    expect(visibleText(fakeRoot)).toContain("场景示意");
    expect(visibleText(fakeRoot)).toContain("艺术复原");
    const buttons = descendants(fakeRoot).filter((element) => element.getAttribute("data-hotspot-id"));
    expect(buttons).toHaveLength(1);
    buttons[0].click();
    expect(onHotspot).toHaveBeenCalledWith("songkou-route");
    expect(onFallback).toHaveBeenCalledWith("dock", expect.any(Error));
    view.destroy();
  });

  it("shows a labelled static preview and equivalent HTML hotspots on WebGL failure", async () => {
    const { root, fakeRoot } = createRoot();
    const onHotspot = vi.fn();
    const onFallback = vi.fn();
    const view = new PanoramaView(root, { onHotspot, onFallback }, async () => {
      throw new Error("No WebGL");
    });

    await view.setScene(createChapter(), [createHotspot()]);

    expect(visibleText(fakeRoot)).toContain("场景示意");
    expect(visibleText(fakeRoot)).toContain("艺术复原");
    const image = descendants(fakeRoot).find((element) => element.tagName === "img");
    expect(image?.src).toBe("assets/illustrations/songkou-preview.svg");
    const buttons = descendants(fakeRoot).filter((element) => element.getAttribute("data-hotspot-id"));
    expect(buttons.map((button) => button.getAttribute("data-hotspot-id"))).toEqual(["songkou-route"]);

    buttons[0].click();
    expect(onHotspot).toHaveBeenCalledWith("songkou-route");
    expect(onFallback).toHaveBeenCalledWith("dock", expect.any(Error));
  });

  it("saves the old scene view and restores it when returning", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const view = new PanoramaView(root, { onHotspot: vi.fn() }, createLoader(viewers));

    await view.setScene(createChapter("dock"), [createHotspot()]);
    viewers[0].setYaw(88);
    viewers[0].setPitch(9);
    viewers[0].setHfov(55);
    await view.setScene(createChapter("malaysia"), [createHotspot("perak-tin", "malaysia")]);

    expect(viewers[0].destroyed).toBe(true);
    expect(viewers[1].config.yaw).toBe(12);
    expect(view.getView()).toEqual(initialView);

    await view.setScene(createChapter("dock"), [createHotspot()]);

    expect(viewers[2].config).toMatchObject({ yaw: 88, pitch: 9, hfov: 55 });
    expect(view.getView()).toEqual({ yaw: 88, pitch: 9, hfov: 55 });
  });

  it("uses an explicitly supplied saved view before the chapter initial view", async () => {
    const { root } = createRoot();
    const viewers: FakeViewer[] = [];
    const view = new PanoramaView(root, { onHotspot: vi.fn() }, createLoader(viewers));
    const savedView = { yaw: -120, pitch: 22, hfov: 48 };

    await view.setScene(createChapter(), [createHotspot()], savedView);

    expect(viewers[0].config).toMatchObject(savedView);
    view.setView({ yaw: 1, pitch: 2, hfov: 3 });
    expect(view.getView()).toEqual({ yaw: 1, pitch: 2, hfov: 3 });
  });

  it("cleans up repeated mounts, fallback listeners and late asynchronous mounts", async () => {
    const { root, fakeRoot } = createRoot();
    let resolveLoader: ((factory: Awaited<ReturnType<PannellumLoader>>) => void) | undefined;
    const loader: PannellumLoader = () => new Promise((resolve) => { resolveLoader = resolve; });
    const view = new PanoramaView(root, { onHotspot: vi.fn() }, loader);
    const pending = view.setScene(createChapter(), [createHotspot()]);

    await vi.waitFor(() => { expect(resolveLoader).toBeDefined(); });
    view.destroy();
    const viewers: FakeViewer[] = [];
    resolveLoader?.(((_container: HTMLElement, config: PannellumViewerConfig) => {
      const viewer = new FakeViewer(config);
      viewers.push(viewer);
      return viewer as unknown as PannellumViewer;
    }) as Awaited<ReturnType<PannellumLoader>>);
    await pending;

    expect(viewers).toHaveLength(1);
    expect(viewers[0].destroyed).toBe(true);
    expect(fakeRoot.children).toHaveLength(0);
    expect(fakeRoot.listeners.get("click")?.size ?? 0).toBe(0);
  });
});
