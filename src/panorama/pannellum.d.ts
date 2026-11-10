declare module "pannellum" {
  import type { PannellumViewer, PannellumViewerConfig } from "./types";

  export function viewer(container: HTMLElement, config: PannellumViewerConfig): PannellumViewer;

  const pannellum: {
    viewer: typeof viewer;
  };

  export default pannellum;
}
