import {
  mapNodes,
  routes,
  type EvidenceKind,
  type MapNodeDefinition,
  type RouteDefinition,
} from "../content";

const SVG_NS = "http://www.w3.org/2000/svg";
const VIEW_WIDTH = 1000;
const VIEW_HEIGHT = 620;
const MIN_SCALE = 1;
const MAX_SCALE = 4;

export type MapNodeStatus = "locked" | "available" | "current" | "complete";

export interface MapViewport {
  x: number;
  y: number;
  scale: number;
}

export interface MapNodeProgress {
  current: number;
  total: number;
}

export interface MapViewOptions {
  nodes?: readonly MapNodeDefinition[];
  routes?: readonly RouteDefinition[];
  getNodeStatus: (nodeId: string) => MapNodeStatus;
  getSelectedNodeId: () => string | null;
  getNodeProgress?: (nodeId: string) => MapNodeProgress;
  onSelect: (nodeId: string) => void;
  onEnter: (nodeId: string) => void;
  onViewChange?: (view: MapViewport) => void;
  initialView?: MapViewport;
}

interface Point {
  x: number;
  y: number;
}

type Gesture =
  | { mode: "pan"; last: Point }
  | {
      mode: "pinch";
      distance: number;
      scale: number;
      worldX: number;
      worldY: number;
    };

const STATUS_LABELS: Record<MapNodeStatus, string> = {
  locked: "尚未解锁",
  available: "可以进入",
  current: "当前节点",
  complete: "已完成",
};

const EVIDENCE_LABELS: Record<EvidenceKind, string> = {
  source: "文献记载·宗族记忆",
  context: "时代背景",
  inference: "合理推断",
};

export class MapView {
  private readonly container: HTMLElement;
  private readonly document: Document;
  private readonly options: MapViewOptions;
  private readonly nodes: readonly MapNodeDefinition[];
  private readonly routes: readonly RouteDefinition[];
  private readonly root: HTMLElement;
  private readonly svg: SVGElement;
  private readonly mapLayer: SVGElement;
  private readonly preview: HTMLElement;
  private readonly nodeElements = new Map<string, SVGElement>();
  private readonly listElements = new Map<string, HTMLButtonElement>();
  private readonly progressElements = new Map<string, HTMLElement>();
  private readonly cleanups: Array<() => void> = [];
  private readonly pointers = new Map<number, Point>();
  private previewCleanup: (() => void) | null = null;
  private gesture: Gesture | null = null;
  private view: MapViewport;

  constructor(container: HTMLElement, options: MapViewOptions) {
    this.container = container;
    this.document = container.ownerDocument;
    this.options = options;
    this.nodes = options.nodes ?? mapNodes;
    this.routes = options.routes ?? routes;
    this.view = normalizeView(options.initialView ?? { x: 0, y: 0, scale: 1 });

    this.root = html(this.document, "div");
    setAttributes(this.root, { class: "migration-map", "data-map-view": "" });
    this.root.append(this.createHeading());

    const layout = html(this.document, "div");
    setAttributes(layout, { class: "migration-map-layout" });
    const mapPanel = html(this.document, "section");
    setAttributes(mapPanel, { class: "migration-map-canvas", "aria-label": "子网概念地图" });
    mapPanel.append(this.createControls());

    this.svg = svgElement(this.document, "svg");
    setAttributes(this.svg, {
      class: "migration-map-svg",
      viewBox: `0 0 ${VIEW_WIDTH} ${VIEW_HEIGHT}`,
      role: "group",
      "aria-label": "Bittensor 主链、子网、矿工与验证者概念示意图",
      "data-map-svg": "",
    });
    this.svg.style.touchAction = "none";
    this.mapLayer = svgElement(this.document, "g");
    setAttributes(this.mapLayer, { "data-map-layer": "" });
    this.svg.appendChild(this.mapLayer);
    this.createMapDrawing();
    mapPanel.appendChild(this.svg);
    mapPanel.appendChild(textElement(this.document, "p", "拖动地图，使用滚轮或双指缩放；也可使用缩放、平移按钮和下方节点列表。", "migration-map-instructions"));
    layout.appendChild(mapPanel);

    const sidebar = html(this.document, "div");
    setAttributes(sidebar, { class: "migration-map-sidebar" });
    this.preview = html(this.document, "aside");
    setAttributes(this.preview, { class: "migration-map-preview", "aria-live": "polite", "aria-label": "地点预览" });
    sidebar.append(this.preview, this.createLocationList());
    layout.appendChild(sidebar);
    this.root.append(layout, this.createEvidenceLegend(), this.createRouteNotes());
    this.container.appendChild(this.root);

    this.listen(this.svg, "pointerdown", (event) => this.onPointerDown(event as PointerEvent));
    this.listen(this.svg, "pointermove", (event) => this.onPointerMove(event as PointerEvent));
    this.listen(this.svg, "pointerup", (event) => this.onPointerEnd(event as PointerEvent));
    this.listen(this.svg, "pointercancel", (event) => this.onPointerEnd(event as PointerEvent));
    this.listen(this.svg, "wheel", (event) => this.onWheel(event as WheelEvent));
    this.applyView(false);
    this.render();
  }

  render(): void {
    for (const node of this.nodes) {
      const status = this.options.getNodeStatus(node.id);
      const progress = this.options.getNodeProgress?.(node.id);
      const nodeElement = this.nodeElements.get(node.id);
      const listElement = this.listElements.get(node.id);
      const progressElement = this.progressElements.get(node.id);
      nodeElement?.setAttribute("data-status", status);
      nodeElement?.setAttribute("aria-label", `${node.title}，${STATUS_LABELS[status]}`);
      if (listElement) {
        listElement.setAttribute("data-status", status);
        if (status === "current") listElement.setAttribute("aria-current", "location");
        else listElement.removeAttribute("aria-current");
      }
      if (progressElement) progressElement.textContent = formatProgress(progress, status);
    }
    this.renderPreview();
  }

  getView(): MapViewport {
    return { ...this.view };
  }

  setView(view: MapViewport): void {
    this.view = normalizeView(view);
    this.applyView();
  }

  destroy(): void {
    this.previewCleanup?.();
    this.previewCleanup = null;
    for (const cleanup of this.cleanups.splice(0)) cleanup();
    this.pointers.clear();
    this.gesture = null;
    this.container.replaceChildren();
  }

  private createHeading(): HTMLElement {
    const heading = html(this.document, "header");
    setAttributes(heading, { class: "migration-map-heading" });
    const copy = html(this.document, "div");
    copy.append(
      textElement(this.document, "h2", "概念地图"),
      textElement(this.document, "p", "选择节点查看来源等级与进度，再明确进入场景。地图不自行判断解锁。"),
    );
    heading.appendChild(copy);
    return heading;
  }

  private createControls(): HTMLElement {
    const controls = html(this.document, "div");
    setAttributes(controls, { class: "migration-map-controls", role: "group", "aria-label": "地图视角控制" });
    const buttons: Array<[string, string, string, () => void]> = [
      ["zoom-in", "放大地图", "放大", () => this.zoomAt({ x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 }, this.view.scale * 1.25)],
      ["zoom-out", "缩小地图", "缩小", () => this.zoomAt({ x: VIEW_WIDTH / 2, y: VIEW_HEIGHT / 2 }, this.view.scale / 1.25)],
      ["pan-left", "向左平移地图", "左移", () => this.panBy(80, 0)],
      ["pan-right", "向右平移地图", "右移", () => this.panBy(-80, 0)],
      ["pan-up", "向上平移地图", "上移", () => this.panBy(0, 80)],
      ["pan-down", "向下平移地图", "下移", () => this.panBy(0, -80)],
      ["reset-view", "复位地图视角", "复位", () => this.setView({ x: 0, y: 0, scale: 1 })],
    ];
    for (const [action, label, text, callback] of buttons) {
      const button = createButton(this.document, text, label);
      button.setAttribute("data-action", action);
      this.listen(button, "click", callback);
      controls.appendChild(button);
    }
    return controls;
  }

  private createMapDrawing(): void {
    const sea = svgElement(this.document, "rect");
    setAttributes(sea, { x: "0", y: "0", width: String(VIEW_WIDTH), height: String(VIEW_HEIGHT), fill: "#dbe9e7", "aria-hidden": "true" });
    const mainland = svgElement(this.document, "path");
    setAttributes(mainland, {
      d: "M40 45 H640 V205 C565 225 545 285 470 305 C405 325 395 375 330 390 C250 410 180 355 120 300 C70 255 40 185 40 45 Z",
      fill: "#e8dfc8",
      stroke: "#9b8c6c",
      "stroke-width": "2",
      "aria-hidden": "true",
    });
    const australia = svgElement(this.document, "path");
    setAttributes(australia, {
      d: "M690 390 C750 345 865 350 930 410 L945 525 C875 575 745 565 675 505 Z",
      fill: "#e8dfc8",
      stroke: "#9b8c6c",
      "stroke-width": "2",
      "aria-hidden": "true",
    });
    this.mapLayer.append(sea, mainland, australia);

    for (const route of this.routes) {
      const from = this.nodes.find((node) => node.id === route.fromNode);
      const to = this.nodes.find((node) => node.id === route.toNode);
      if (!from || !to) continue;
      const start = nodePoint(from);
      const end = nodePoint(to);
      const path = svgElement(this.document, "path");
      const attributes: Record<string, string> = {
        d: `M ${start.x} ${start.y} Q ${(start.x + end.x) / 2} ${Math.min(start.y, end.y) - 70} ${end.x} ${end.y}`,
        fill: "none",
        stroke: route.evidenceStatus === "source" ? "#315d50" : "#8b6b45",
        "stroke-width": "3",
        "data-route": route.id,
        "data-evidence": route.evidenceStatus,
        "aria-hidden": "true",
      };
      if (route.lineStyle === "dashed" || route.evidenceStatus !== "source") {
        attributes["stroke-dasharray"] = route.evidenceStatus === "inference" ? "10 10" : "14 7 3 7";
      }
      setAttributes(path, attributes);
      this.mapLayer.appendChild(path);
    }

    for (const node of this.nodes) {
      const point = nodePoint(node);
      const group = svgElement(this.document, "g");
      setAttributes(group, {
        transform: `translate(${point.x} ${point.y})`,
        role: "button",
        tabindex: "0",
        "data-node": node.id,
        class: "migration-map-node",
      });
      const halo = svgElement(this.document, "circle");
      setAttributes(halo, { r: "29", fill: "#f5edda", stroke: "#315d50", "stroke-width": "3", "aria-hidden": "true" });
      const center = svgElement(this.document, "circle");
      setAttributes(center, { r: "11", fill: "#a44b35", "aria-hidden": "true" });
      const label = svgElement(this.document, "text");
      label.textContent = node.title;
      setAttributes(label, { y: "50", "text-anchor": "middle", fill: "#243c35", "font-size": "22", "aria-hidden": "true" });
      group.append(halo, center, label);
      this.listen(group, "click", () => this.options.onSelect(node.id));
      this.listen(group, "keydown", (event) => {
        const keyboardEvent = event as KeyboardEvent;
        if (keyboardEvent.key === "Enter" || keyboardEvent.key === " ") {
          keyboardEvent.preventDefault();
          this.options.onSelect(node.id);
        }
      });
      this.nodeElements.set(node.id, group);
      this.mapLayer.appendChild(group);
    }
  }

  private createLocationList(): HTMLElement {
    const nav = html(this.document, "nav");
    setAttributes(nav, { class: "migration-map-locations", "aria-label": "等价节点列表" });
    nav.appendChild(textElement(this.document, "h3", "节点列表"));
    const list = html(this.document, "ul");
    for (const node of this.nodes) {
      const item = html(this.document, "li");
      const button = createButton(this.document, "", `预览${node.title}`);
      button.setAttribute("data-list-node", node.id);
      const copy = html(this.document, "span");
      copy.append(
        textElement(this.document, "strong", node.title),
        textElement(this.document, "small", node.period),
      );
      const progress = textElement(this.document, "span", "", "migration-map-progress");
      progress.setAttribute("data-progress", node.id);
      button.append(copy, progress);
      this.listen(button, "click", () => this.options.onSelect(node.id));
      item.appendChild(button);
      list.appendChild(item);
      this.listElements.set(node.id, button);
      this.progressElements.set(node.id, progress);
    }
    nav.appendChild(list);
    return nav;
  }

  private createEvidenceLegend(): HTMLElement {
    const section = html(this.document, "section");
    setAttributes(section, { class: "migration-map-legend", "aria-label": "路线证据图例" });
    section.appendChild(textElement(this.document, "h3", "路线证据图例"));
    const list = html(this.document, "ul");
    const entries: Array<[EvidenceKind, string]> = [
      ["source", "实线仅表示族谱等直接记录中的地点关系。"],
      ["context", "虚线表示时代背景中的通道，不是个人行程。"],
      ["inference", "虚线表示合理推断，仍须档案互证。"],
    ];
    for (const [kind, explanation] of entries) {
      const item = html(this.document, "li");
      item.setAttribute("data-legend-kind", kind);
      item.append(
        textElement(this.document, "strong", EVIDENCE_LABELS[kind]),
        textElement(this.document, "span", explanation),
      );
      list.appendChild(item);
    }
    section.append(
      list,
      textElement(this.document, "p", "虚线不证明任何个人的实际船期或路径；路线来源标号对应课程史料。"),
    );
    return section;
  }

  private createRouteNotes(): HTMLElement {
    const list = html(this.document, "ul");
    setAttributes(list, { class: "migration-map-route-notes", "aria-label": "路线来源说明" });
    for (const route of this.routes) {
      const from = this.nodes.find((node) => node.id === route.fromNode);
      const to = this.nodes.find((node) => node.id === route.toNode);
      if (!from || !to) continue;
      const item = html(this.document, "li");
      item.setAttribute("data-route-note", route.id);
      item.textContent = `${from.title} → ${to.title}：${EVIDENCE_LABELS[route.evidenceStatus]}；来源 ${route.sourceIds.join("、")}。`;
      list.appendChild(item);
    }
    return list;
  }

  private renderPreview(): void {
    this.previewCleanup?.();
    this.previewCleanup = null;
    this.preview.replaceChildren();
    const selectedId = this.options.getSelectedNodeId();
    const node = this.nodes.find((item) => item.id === selectedId);
    if (!node) {
      this.preview.append(
        textElement(this.document, "h3", "选择一个节点"),
        textElement(this.document, "p", "点选地图节点或节点列表后，这里会显示时期、进度与证据边界。选择本身不会进入场景。"),
      );
      return;
    }

    const status = this.options.getNodeStatus(node.id);
    const progress = this.options.getNodeProgress?.(node.id);
    const article = html(this.document, "article");
    article.setAttribute("data-preview-node", node.id);
    article.append(
      textElement(this.document, "p", STATUS_LABELS[status], "migration-map-preview-status"),
      textElement(this.document, "h3", node.title),
      textElement(this.document, "p", node.period, "migration-map-preview-period"),
      textElement(this.document, "p", node.previewText),
      textElement(this.document, "p", `证据边界：${node.evidenceStatus}`),
      textElement(this.document, "p", formatProgress(progress, status), "migration-map-preview-progress"),
    );
    const enter = createButton(this.document, status === "locked" ? "尚未解锁" : "进入场景", `进入${node.title}`);
    enter.setAttribute("data-action", "enter-chapter");
    enter.disabled = status === "locked";
    const onEnter = () => {
      if (!enter.disabled) this.options.onEnter(node.id);
    };
    enter.addEventListener("click", onEnter);
    this.previewCleanup = () => enter.removeEventListener("click", onEnter);
    article.appendChild(enter);
    this.preview.appendChild(article);
  }

  private onPointerDown(event: PointerEvent): void {
    const target = event.target as { closest?: (selector: string) => unknown } | null;
    if (target?.closest?.("[data-node]")) return;
    event.preventDefault();
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    this.svg.setPointerCapture(event.pointerId);
    this.beginGesture();
  }

  private onPointerMove(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) return;
    event.preventDefault();
    this.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
    if (this.gesture?.mode === "pinch" && this.pointers.size >= 2) {
      const [first, second] = [...this.pointers.values()];
      const midpoint = this.toSvgPoint({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 });
      const distance = Math.max(1, Math.hypot(second.x - first.x, second.y - first.y));
      const scale = clamp(this.gesture.scale * distance / this.gesture.distance, MIN_SCALE, MAX_SCALE);
      this.view = {
        x: midpoint.x - this.gesture.worldX * scale,
        y: midpoint.y - this.gesture.worldY * scale,
        scale,
      };
      this.applyView();
      return;
    }
    if (this.gesture?.mode === "pan" && this.pointers.size === 1) {
      const current = [...this.pointers.values()][0];
      const previous = this.toSvgPoint(this.gesture.last);
      const point = this.toSvgPoint(current);
      this.view = { ...this.view, x: this.view.x + point.x - previous.x, y: this.view.y + point.y - previous.y };
      this.gesture.last = current;
      this.applyView();
    }
  }

  private onPointerEnd(event: PointerEvent): void {
    if (!this.pointers.has(event.pointerId)) return;
    this.pointers.delete(event.pointerId);
    if (this.svg.hasPointerCapture(event.pointerId)) this.svg.releasePointerCapture(event.pointerId);
    this.beginGesture();
  }

  private beginGesture(): void {
    const points = [...this.pointers.values()];
    if (points.length >= 2) {
      const [first, second] = points;
      const midpoint = this.toSvgPoint({ x: (first.x + second.x) / 2, y: (first.y + second.y) / 2 });
      this.gesture = {
        mode: "pinch",
        distance: Math.max(1, Math.hypot(second.x - first.x, second.y - first.y)),
        scale: this.view.scale,
        worldX: (midpoint.x - this.view.x) / this.view.scale,
        worldY: (midpoint.y - this.view.y) / this.view.scale,
      };
    } else if (points.length === 1) {
      this.gesture = { mode: "pan", last: points[0] };
    } else {
      this.gesture = null;
    }
  }

  private onWheel(event: WheelEvent): void {
    event.preventDefault();
    this.zoomAt(this.toSvgPoint({ x: event.clientX, y: event.clientY }), this.view.scale * Math.exp(-event.deltaY * 0.0015));
  }

  private zoomAt(point: Point, requestedScale: number): void {
    const scale = clamp(requestedScale, MIN_SCALE, MAX_SCALE);
    const worldX = (point.x - this.view.x) / this.view.scale;
    const worldY = (point.y - this.view.y) / this.view.scale;
    this.view = { x: point.x - worldX * scale, y: point.y - worldY * scale, scale };
    this.applyView();
  }

  private panBy(x: number, y: number): void {
    this.view = { ...this.view, x: this.view.x + x, y: this.view.y + y };
    this.applyView();
  }

  private toSvgPoint(clientPoint: Point): Point {
    const rect = this.svg.getBoundingClientRect();
    return {
      x: (clientPoint.x - rect.left) * VIEW_WIDTH / (rect.width || VIEW_WIDTH),
      y: (clientPoint.y - rect.top) * VIEW_HEIGHT / (rect.height || VIEW_HEIGHT),
    };
  }

  private applyView(notify = true): void {
    this.mapLayer.setAttribute("transform", `translate(${this.view.x} ${this.view.y}) scale(${this.view.scale})`);
    this.svg.setAttribute("data-scale", String(this.view.scale));
    if (notify) this.options.onViewChange?.(this.getView());
  }

  private listen(target: Element, type: string, listener: EventListener): void {
    target.addEventListener(type, listener);
    this.cleanups.push(() => target.removeEventListener(type, listener));
  }
}

function normalizeView(view: MapViewport): MapViewport {
  return {
    x: Number.isFinite(view.x) ? view.x : 0,
    y: Number.isFinite(view.y) ? view.y : 0,
    scale: Number.isFinite(view.scale) ? clamp(view.scale, MIN_SCALE, MAX_SCALE) : 1,
  };
}

function nodePoint(node: MapNodeDefinition): Point {
  return { x: node.x * VIEW_WIDTH / 100, y: node.y * VIEW_HEIGHT / 100 };
}

function formatProgress(progress: MapNodeProgress | undefined, status: MapNodeStatus): string {
  if (progress && progress.total > 0) return `本轮进度 ${progress.current}/${progress.total}`;
  return status === "complete" ? "本章已完成" : "暂无分项进度";
}

function clamp(value: number, minimum: number, maximum: number): number {
  return Math.min(maximum, Math.max(minimum, value));
}

function html(document: Document, tagName: string): HTMLElement {
  return document.createElement(tagName);
}

function svgElement(document: Document, tagName: string): SVGElement {
  return document.createElementNS(SVG_NS, tagName);
}

function setAttributes(element: Element, attributes: Record<string, string>): void {
  for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
}

function textElement(document: Document, tagName: string, text: string, className?: string): HTMLElement {
  const element = html(document, tagName);
  element.textContent = text;
  if (className) element.setAttribute("class", className);
  return element;
}

function createButton(document: Document, text: string, label: string): HTMLButtonElement {
  const button = html(document, "button") as HTMLButtonElement;
  button.setAttribute("type", "button");
  button.setAttribute("aria-label", label);
  button.textContent = text;
  return button;
}

