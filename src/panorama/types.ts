import type { ChapterId, HotspotDefinition, ViewAngle } from "../content/types";

export interface PannellumHotspotConfig {
  id: string;
  yaw: number;
  pitch: number;
  text: string;
  clickHandlerFunc: (event: Event) => void;
}

export interface PannellumViewerConfig {
  type: "equirectangular";
  panorama: string;
  autoLoad: boolean;
  showZoomCtrl: boolean;
  yaw: number;
  pitch: number;
  hfov: number;
  hotSpots?: PannellumHotspotConfig[];
}

export interface PannellumViewer {
  getYaw(): number;
  getPitch(): number;
  getHfov(): number;
  setYaw(yaw: number, animationDuration?: number): void;
  setPitch(pitch: number, animationDuration?: number): void;
  setHfov(hfov: number, animationDuration?: number): void;
  on(type: string, handler: (payload?: unknown) => void): void;
  off(type: string, handler: (payload?: unknown) => void): void;
  destroy(): void;
}

export type PannellumViewerFactory = (
  container: HTMLElement,
  config: PannellumViewerConfig,
) => PannellumViewer;

export type PannellumLoader = () => Promise<PannellumViewerFactory>;

export interface PannellumAdapterOptions {
  container: HTMLElement;
  panorama: string;
  initialView: ViewAngle;
  hotspots: HotspotDefinition[];
  onHotspot: (hotspotId: string) => void;
  onFallback: (error: unknown) => void;
}

export interface PanoramaViewCallbacks {
  onHotspot: (hotspotId: string) => void;
  onFallback?: (chapterId: ChapterId, error: unknown) => void;
}
