import "pannellum/build/pannellum.css";
import type { ViewAngle } from "../content/types";
import type {
  PannellumAdapterOptions,
  PannellumLoader,
  PannellumViewer,
  PannellumViewerConfig,
  PannellumViewerFactory,
} from "./types";

const loadLocalPannellum: PannellumLoader = async () => {
  await import("pannellum");
  const factory = (window as Window & { pannellum?: { viewer: PannellumViewerFactory } }).pannellum?.viewer;
  if (typeof factory !== "function") throw new Error("本地 Pannellum 查看器不可用");
  return factory;
};

function preloadPanorama(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    const cleanup = (): void => {
      image.onload = null;
      image.onerror = null;
    };
    const fail = (error?: unknown): void => {
      cleanup();
      reject(error instanceof Error ? error : new Error("全景素材加载或解码失败"));
    };

    image.onload = () => {
      Promise.resolve()
        .then(() => image.decode())
        .then(() => {
          if (image.naturalWidth <= 0 || image.naturalHeight <= 0) {
            fail(new Error("全景素材尺寸无效"));
            return;
          }
          cleanup();
          resolve();
        })
        .catch(fail);
    };
    image.onerror = () => fail();
    image.src = src;
  });
}

export class PannellumAdapter {
  private viewer: PannellumViewer | null;
  private view: ViewAngle;
  private destroyed = false;
  private fallenBack = false;

  private readonly handleError = (error?: unknown): void => {
    this.fallback(error ?? new Error("全景素材加载失败"));
  };

  private constructor(
    private readonly options: PannellumAdapterOptions,
    viewer: PannellumViewer,
  ) {
    this.viewer = viewer;
    this.view = { ...options.initialView };
    viewer.on("error", this.handleError);
  }

  static async create(
    options: PannellumAdapterOptions,
    loadViewer: PannellumLoader = loadLocalPannellum,
  ): Promise<PannellumAdapter | null> {
    try {
      await preloadPanorama(options.panorama);
      const viewerFactory = await loadViewer();
      const config: PannellumViewerConfig = {
        type: "equirectangular",
        panorama: options.panorama,
        autoLoad: true,
        showZoomCtrl: false,
        yaw: options.initialView.yaw,
        pitch: options.initialView.pitch,
        hfov: options.initialView.hfov,
        hotSpots: options.hotspots.map((hotspot) => ({
          id: hotspot.id,
          yaw: hotspot.yaw,
          pitch: hotspot.pitch,
          text: hotspot.label,
          clickHandlerFunc: () => options.onHotspot(hotspot.id),
        })),
      };
      const viewer = viewerFactory(options.container, config);
      return new PannellumAdapter(options, viewer);
    } catch (error) {
      options.onFallback(error);
      return null;
    }
  }

  getView(): ViewAngle {
    if (this.viewer) {
      this.view = {
        yaw: this.viewer.getYaw(),
        pitch: this.viewer.getPitch(),
        hfov: this.viewer.getHfov(),
      };
    }
    return { ...this.view };
  }

  setView(view: ViewAngle): void {
    if (this.destroyed) return;
    this.view = { ...view };
    this.viewer?.setYaw(view.yaw, 0);
    this.viewer?.setPitch(view.pitch, 0);
    this.viewer?.setHfov(view.hfov, 0);
  }

  destroy(): void {
    if (this.destroyed) return;
    this.destroyed = true;
    this.disposeViewer();
  }

  private fallback(error: unknown): void {
    if (this.destroyed || this.fallenBack) return;
    this.fallenBack = true;
    this.getView();
    this.disposeViewer();
    this.options.onFallback(error);
  }

  private disposeViewer(): void {
    if (!this.viewer) return;
    this.viewer.off("error", this.handleError);
    this.viewer.destroy();
    this.viewer = null;
  }
}
