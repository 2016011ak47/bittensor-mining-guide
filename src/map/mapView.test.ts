import { describe, expect, it } from "vitest";
import { mapNodes, routes, type RouteDefinition } from "../content";
import { MapView, type MapNodeStatus, type MapViewOptions } from "./MapView";

type EventProperties = Record<string, unknown>;

class FakeElement {
  readonly children: FakeElement[] = [];
  readonly attributes = new Map<string, string>();
  readonly listeners = new Map<string, EventListener[]>();
  readonly style: Record<string, string> = {};
  readonly capturedPointers = new Set<number>();
  parentElement: FakeElement | null = null;
  disabled = false;
  private ownText = "";

  constructor(
    readonly ownerDocument: FakeDocument,
    readonly tagName: string,
    readonly namespaceURI = "http://www.w3.org/1999/xhtml",
  ) {}

  get textContent(): string {
    return this.ownText + this.children.map((child) => child.textContent).join("");
  }

  set textContent(value: string) {
    this.children.length = 0;
    this.ownText = value;
  }

  append(...children: FakeElement[]): void {
    for (const child of children) {
      child.parentElement = this;
      this.children.push(child);
    }
  }

  appendChild(child: FakeElement): FakeElement {
    this.append(child);
    return child;
  }

  replaceChildren(...children: FakeElement[]): void {
    for (const child of this.children) child.parentElement = null;
    this.children.length = 0;
    this.ownText = "";
    this.append(...children);
  }

  setAttribute(name: string, value: string): void {
    this.attributes.set(name, value);
  }

  getAttribute(name: string): string | null {
    return this.attributes.get(name) ?? null;
  }

  removeAttribute(name: string): void {
    this.attributes.delete(name);
  }

  addEventListener(type: string, listener: EventListener): void {
    const listeners = this.listeners.get(type) ?? [];
    listeners.push(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: EventListener): void {
    this.listeners.set(type, (this.listeners.get(type) ?? []).filter((item) => item !== listener));
  }

  dispatchEvent(event: Event): boolean {
    const fakeEvent = event as Event & { target: FakeElement; currentTarget: FakeElement };
    fakeEvent.target = this;
    fakeEvent.currentTarget = this;
    for (const listener of [...(this.listeners.get(event.type) ?? [])]) listener(event);
    return !event.defaultPrevented;
  }

  closest(selector: string): FakeElement | null {
    const match = /^\[data-([a-z-]+)\]$/.exec(selector);
    if (!match) return null;
    let current: FakeElement | null = this;
    while (current) {
      if (current.getAttribute(`data-${match[1]}`) !== null) return current;
      current = current.parentElement;
    }
    return null;
  }

  setPointerCapture(pointerId: number): void {
    this.capturedPointers.add(pointerId);
  }

  releasePointerCapture(pointerId: number): void {
    this.capturedPointers.delete(pointerId);
  }

  hasPointerCapture(pointerId: number): boolean {
    return this.capturedPointers.has(pointerId);
  }

  getBoundingClientRect(): DOMRect {
    return { left: 0, top: 0, width: 1000, height: 620, right: 1000, bottom: 620, x: 0, y: 0, toJSON: () => ({}) };
  }

  click(): void {
    if (!this.disabled) fire(this, "click");
  }
}

class FakeDocument {
  createElement(tagName: string): FakeElement {
    return new FakeElement(this, tagName);
  }

  createElementNS(namespaceURI: string, tagName: string): FakeElement {
    return new FakeElement(this, tagName, namespaceURI);
  }
}

function fire(target: FakeElement, type: string, properties: EventProperties = {}): Event {
  const event = {
    type,
    defaultPrevented: false,
    preventDefault(this: { defaultPrevented: boolean }) {
      this.defaultPrevented = true;
    },
    ...properties,
  } as unknown as Event;
  target.dispatchEvent(event);
  return event;
}

function descendants(root: FakeElement): FakeElement[] {
  return root.children.flatMap((child) => [child, ...descendants(child)]);
}

function allByData(root: FakeElement, name: string): FakeElement[] {
  return descendants(root).filter((element) => element.getAttribute(`data-${name}`) !== null);
}

function byData(root: FakeElement, name: string, value: string): FakeElement {
  const element = allByData(root, name).find((item) => item.getAttribute(`data-${name}`) === value);
  if (!element) throw new Error(`Missing [data-${name}="${value}"]`);
  return element;
}

function byTag(root: FakeElement, tagName: string): FakeElement[] {
  return descendants(root).filter((element) => element.tagName === tagName);
}

interface MapFixture {
  container: FakeElement;
  map: MapView;
  selected: string[];
  entered: string[];
  setSelected(nodeId: string | null): void;
  setStatus(nodeId: string, status: MapNodeStatus): void;
}

function makeMap(overrides: Partial<MapViewOptions> = {}): MapFixture {
  const document = new FakeDocument();
  const container = document.createElement("div");
  const selected: string[] = [];
  const entered: string[] = [];
  let selectedNode: string | null = null;
  const statuses = new Map<string, MapNodeStatus>(mapNodes.map((node) => [node.id, "available"]));
  const map = new MapView(container as unknown as HTMLElement, {
    getNodeStatus: (nodeId) => statuses.get(nodeId) ?? "locked",
    getSelectedNodeId: () => selectedNode,
    getNodeProgress: (nodeId) => nodeId === "dock" ? { current: 2, total: 3 } : { current: 0, total: 0 },
    onSelect: (nodeId) => selected.push(nodeId),
    onEnter: (nodeId) => entered.push(nodeId),
    ...overrides,
  });
  return {
    container,
    map,
    selected,
    entered,
    setSelected: (nodeId) => {
      selectedNode = nodeId;
    },
    setStatus: (nodeId, status) => statuses.set(nodeId, status),
  };
}

describe("MapView content and caller-owned state", () => {
  it("renders the six local SVG places and an identical keyboard location list", () => {
    const { container } = makeMap();
    const svgIds = allByData(container, "node").map((node) => node.getAttribute("data-node"));
    const listIds = allByData(container, "list-node").map((node) => node.getAttribute("data-list-node"));
    expect(svgIds).toEqual(mapNodes.map((node) => node.id));
    expect(listIds).toEqual(svgIds);
    expect(container.textContent).toContain("梅州宗祠");
    expect(container.textContent).toContain("松口码头");
    expect(container.textContent).toContain("马来亚");
    expect(container.textContent).toContain("澳大利亚");
    expect(container.textContent).toContain("档案室");
    expect(byTag(container, "svg")).toHaveLength(1);
    expect(byTag(container, "image")).toHaveLength(0);
    expect(byTag(container, "script")).toHaveLength(0);
  });

  it("creates every drawing and node label in the SVG namespace", () => {
    const { container } = makeMap();
    const svg = byTag(container, "svg")[0];
    for (const element of [svg, ...descendants(svg)]) {
      expect(element.namespaceURI).toBe("http://www.w3.org/2000/svg");
    }
  });

  it("only previews on node activation and never enters implicitly", () => {
    const { container, selected, entered } = makeMap();
    byData(container, "node", "dock").click();
    expect(selected).toEqual(["dock"]);
    expect(entered).toEqual([]);
    expect(allByData(container, "preview-node")).toHaveLength(0);
  });

  it("renders the caller-selected preview and enters only from its explicit button", () => {
    const fixture = makeMap();
    fixture.setSelected("dock");
    fixture.map.render();
    const preview = byData(fixture.container, "preview-node", "dock");
    expect(preview.textContent).toContain("近现代");
    expect(preview.textContent).toContain("本轮进度 2/3");
    expect(preview.textContent).toContain("时代通道；个体行程需另证");
    byData(preview, "action", "enter-chapter").click();
    expect(fixture.entered).toEqual(["dock"]);
    expect(fixture.selected).toEqual([]);
  });

  it("uses supplied statuses without deriving unlocks and disables locked entry", () => {
    const fixture = makeMap();
    fixture.setStatus("ancestral", "complete");
    fixture.setStatus("dock", "current");
    fixture.setStatus("archive", "locked");
    fixture.map.render();
    expect(byData(fixture.container, "node", "ancestral").getAttribute("data-status")).toBe("complete");
    expect(byData(fixture.container, "list-node", "dock").getAttribute("data-status")).toBe("current");
    fixture.setSelected("archive");
    fixture.map.render();
    const enter = byData(fixture.container, "action", "enter-chapter");
    expect(enter.disabled).toBe(true);
    expect(enter.textContent).toContain("尚未解锁");
    enter.click();
    expect(fixture.entered).toEqual([]);
  });

  it("updates list progress and preview progress from the caller on render", () => {
    let progress = { current: 1, total: 3 };
    const fixture = makeMap({ getNodeProgress: () => progress });
    expect(byData(fixture.container, "progress", "dock").textContent).toContain("1/3");
    progress = { current: 3, total: 3 };
    fixture.setSelected("dock");
    fixture.map.render();
    expect(byData(fixture.container, "progress", "dock").textContent).toContain("3/3");
    expect(byData(fixture.container, "preview-node", "dock").textContent).toContain("本轮进度 3/3");
  });
});

describe("MapView route evidence boundaries", () => {
  it("keeps contracted routes dashed, labelled as inference and accompanied by sources", () => {
    const { container } = makeMap();
    for (const route of routes) {
      const path = byData(container, "route", route.id);
      expect(path.getAttribute("data-evidence")).toBe("inference");
      expect(path.getAttribute("stroke-dasharray")).not.toBeNull();
      expect(container.textContent).toContain(route.sourceIds.join("、"));
    }
    expect(container.textContent).toContain("虚线不证明任何个人的实际船期或路径");
  });

  it("renders all three evidence levels and reserves solid lines for direct records", () => {
    const gradedRoutes: RouteDefinition[] = [
      { id: "malaysia", fromNode: "ancestral", toNode: "dock", lineStyle: "solid", evidenceStatus: "source", sourceIds: ["S1"] },
      { id: "australia", fromNode: "dock", toNode: "australia", lineStyle: "dashed", evidenceStatus: "context", sourceIds: ["S5"] },
      { id: "inference-example", fromNode: "dock", toNode: "malaysia", lineStyle: "dashed", evidenceStatus: "inference", sourceIds: ["S2"] },
    ];
    const { container } = makeMap({ routes: gradedRoutes });
    expect(byData(container, "route", "malaysia").getAttribute("stroke-dasharray")).toBeNull();
    expect(byData(container, "route", "australia").getAttribute("stroke-dasharray")).not.toBeNull();
    expect(byData(container, "route", "inference-example").getAttribute("stroke-dasharray")).not.toBeNull();
    expect(allByData(container, "legend-kind").map((item) => item.getAttribute("data-legend-kind"))).toEqual(["source", "context", "inference"]);
  });
});

describe("MapView equivalent navigation and viewport controls", () => {
  it("activates SVG nodes with Enter or Space and list buttons with a click", () => {
    const { container, selected } = makeMap();
    fire(byData(container, "node", "ancestral"), "keydown", { key: "Enter" });
    fire(byData(container, "node", "dock"), "keydown", { key: " " });
    byData(container, "list-node", "malaysia").click();
    expect(selected).toEqual(["ancestral", "dock", "malaysia"]);
  });

  it("provides zoom buttons with a 1–4 range and a reset control", () => {
    const fixture = makeMap();
    for (let index = 0; index < 8; index += 1) byData(fixture.container, "action", "zoom-in").click();
    expect(fixture.map.getView().scale).toBe(4);
    for (let index = 0; index < 12; index += 1) byData(fixture.container, "action", "zoom-out").click();
    expect(fixture.map.getView().scale).toBe(1);
    byData(fixture.container, "action", "zoom-in").click();
    byData(fixture.container, "action", "pan-left").click();
    expect(fixture.map.getView().x).toBeLessThan(0);
    byData(fixture.container, "action", "reset-view").click();
    expect(fixture.map.getView()).toEqual({ x: 0, y: 0, scale: 1 });
  });

  it("zooms with the wheel and reports view changes", () => {
    const views: unknown[] = [];
    const fixture = makeMap({ onViewChange: (view) => views.push(view) });
    const svg = byTag(fixture.container, "svg")[0];
    const event = fire(svg, "wheel", { deltaY: -120, clientX: 500, clientY: 310 });
    expect(event.defaultPrevented).toBe(true);
    expect(fixture.map.getView().scale).toBeGreaterThan(1);
    expect(views).toHaveLength(1);
  });

  it("pans with Pointer Events and pointer capture", () => {
    const fixture = makeMap();
    const svg = byTag(fixture.container, "svg")[0];
    fire(svg, "pointerdown", { pointerId: 1, clientX: 100, clientY: 100, pointerType: "touch" });
    fire(svg, "pointermove", { pointerId: 1, clientX: 160, clientY: 140, pointerType: "touch" });
    fire(svg, "pointerup", { pointerId: 1, clientX: 160, clientY: 140, pointerType: "touch" });
    expect(fixture.map.getView()).toEqual({ x: 60, y: 40, scale: 1 });
    expect(svg.capturedPointers.size).toBe(0);
  });

  it("pinches with two pointers and remains within the zoom limits", () => {
    const fixture = makeMap();
    const svg = byTag(fixture.container, "svg")[0];
    fire(svg, "pointerdown", { pointerId: 1, clientX: 100, clientY: 100, pointerType: "touch" });
    fire(svg, "pointerdown", { pointerId: 2, clientX: 200, clientY: 100, pointerType: "touch" });
    fire(svg, "pointermove", { pointerId: 2, clientX: 300, clientY: 100, pointerType: "touch" });
    expect(fixture.map.getView().scale).toBe(2);
    fire(svg, "pointermove", { pointerId: 2, clientX: 1100, clientY: 100, pointerType: "touch" });
    expect(fixture.map.getView().scale).toBe(4);
    fire(svg, "pointercancel", { pointerId: 2, clientX: 1100, clientY: 100, pointerType: "touch" });
    fire(svg, "pointerup", { pointerId: 1, clientX: 100, clientY: 100, pointerType: "touch" });
    expect(svg.capturedPointers.size).toBe(0);
  });

  it("restores a supplied viewport and removes its DOM on destroy", () => {
    const fixture = makeMap({ initialView: { x: 25, y: -10, scale: 2 } });
    expect(fixture.map.getView()).toEqual({ x: 25, y: -10, scale: 2 });
    fixture.map.setView({ x: 0, y: 0, scale: 99 });
    expect(fixture.map.getView().scale).toBe(4);
    fixture.map.destroy();
    expect(fixture.container.children).toHaveLength(0);
  });
});
