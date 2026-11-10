import {
  chapters,
  evidence,
  getHotspot,
  mapNodes,
  occupations,
  type ChapterId,
  type ChapterProgress,
  type EvidenceKind,
  type RouteId,
  type StoryState,
  type ViewAngle,
} from "../content";
import { createStoryState } from "../story/StoryEngine";

export const SAVE_KEY = "guzhou-duhai.save.v1";
export const BACKUP_KEY = "guzhou-duhai.save.backup";

export interface MediaSettings {
  bgmEnabled: boolean;
  narrationEnabled: boolean;
  muted: boolean;
  subtitles: boolean;
  bgmVolume: number;
  narrationVolume: number;
  largeText: boolean;
}

export interface MapView {
  x: number;
  y: number;
  scale: number;
}

export interface SaveData {
  schemaVersion: 1;
  story: StoryState;
  settings: MediaSettings;
  mapView: MapView;
  updatedAt: string;
}

type UnknownRecord = Record<string, unknown>;

const chapterIds = chapters.map((chapter) => chapter.id);
const routeIds: readonly RouteId[] = ["malaysia", "australia"];
const evidenceKinds: readonly EvidenceKind[] = ["source", "context", "inference"];
const topViews: readonly StoryState["view"][] = ["intro", "map", "scene", "finale"];

function isRecord(value: unknown): value is UnknownRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isChapterId(value: unknown): value is ChapterId {
  return typeof value === "string" && chapterIds.includes(value as ChapterId);
}

function isRouteId(value: unknown): value is RouteId {
  return typeof value === "string" && routeIds.includes(value as RouteId);
}

function parseViewAngle(value: unknown): ViewAngle | null {
  if (!isRecord(value) || !isFiniteNumber(value.yaw) || !isFiniteNumber(value.pitch) ||
      !isFiniteNumber(value.hfov) || value.hfov <= 0) return null;
  return { yaw: value.yaw, pitch: value.pitch, hfov: value.hfov };
}

function parseChapterProgress(value: unknown, chapterId: ChapterId): ChapterProgress | null {
  if (!isRecord(value) || !Array.isArray(value.investigated) ||
      !Number.isInteger(value.step) || (value.step as number) < 0 ||
      typeof value.complete !== "boolean") return null;

  const investigated: string[] = [];
  for (const id of value.investigated) {
    const hotspot = typeof id === "string" ? getHotspot(id) : undefined;
    if (!hotspot || hotspot.chapterId !== chapterId) return null;
    investigated.push(id as string);
  }

  const progress: ChapterProgress = {
    investigated,
    step: value.step as number,
    complete: value.complete,
  };
  if (value.view !== undefined) {
    const view = parseViewAngle(value.view);
    if (!view) return null;
    progress.view = view;
  }
  return progress;
}

function parseKnownStringArray(value: unknown, isKnown: (id: string) => boolean): string[] | null {
  if (!Array.isArray(value)) return null;
  const result: string[] = [];
  for (const id of value) {
    if (typeof id !== "string" || !isKnown(id)) return null;
    result.push(id);
  }
  return result;
}

function parseChoices(value: unknown): Record<string, string> | null {
  if (!isRecord(value)) return null;
  const entries: [string, string][] = [];
  if (value.route !== undefined) {
    if (!isRouteId(value.route)) return null;
    entries.push(["route", value.route]);
  }
  for (const route of routeIds) {
    const key = `occupation-${route}`;
    const choice = value[key];
    if (choice === undefined) continue;
    if (typeof choice !== "string" || !occupations[route].some((occupation) => occupation.id === choice)) return null;
    entries.push([key, choice]);
  }
  return Object.fromEntries(entries);
}

function parseCategories(value: unknown): Record<string, EvidenceKind> | null {
  if (!isRecord(value)) return null;
  const entries: [string, EvidenceKind][] = [];
  for (const item of evidence) {
    const category = value[item.id];
    if (category === undefined) continue;
    if (typeof category !== "string" || !evidenceKinds.includes(category as EvidenceKind)) return null;
    entries.push([item.id, category as EvidenceKind]);
  }
  return Object.fromEntries(entries);
}

function parseStory(value: unknown): StoryState | null {
  if (!isRecord(value) || !topViews.includes(value.view as StoryState["view"])) return null;
  if (value.currentChapter !== null && !isChapterId(value.currentChapter)) return null;
  if (value.selectedNode !== null &&
      (typeof value.selectedNode !== "string" || !mapNodes.some((node) => node.id === value.selectedNode))) return null;
  if (!isRecord(value.chapters)) return null;

  const chapterProgress = {} as Record<ChapterId, ChapterProgress>;
  for (const chapter of chapters) {
    const progress = parseChapterProgress(value.chapters[chapter.id], chapter.id);
    if (!progress) return null;
    chapterProgress[chapter.id] = progress;
  }

  const knownEvidence = (id: string) => evidence.some((item) => item.id === id);
  const collected = parseKnownStringArray(value.evidence, knownEvidence);
  const completedRoutes = parseKnownStringArray(value.completedRoutes, (id) => isRouteId(id));
  const order = parseKnownStringArray(value.order, (id) => Boolean(getHotspot(id)));
  const choices = parseChoices(value.choices);
  const categories = parseCategories(value.categories);
  if (!collected || !completedRoutes || !order || !choices || !categories) return null;
  if (value.route !== null && !isRouteId(value.route)) return null;

  return {
    view: value.view as StoryState["view"],
    currentChapter: value.currentChapter as ChapterId | null,
    selectedNode: value.selectedNode as string | null,
    chapters: chapterProgress,
    evidence: collected,
    route: value.route as RouteId | null,
    completedRoutes: completedRoutes as RouteId[],
    choices,
    categories,
    order,
  };
}

function parseSettings(value: unknown): MediaSettings | null {
  if (!isRecord(value) || typeof value.bgmEnabled !== "boolean" ||
      typeof value.narrationEnabled !== "boolean" || typeof value.muted !== "boolean" ||
      typeof value.subtitles !== "boolean" || typeof value.largeText !== "boolean" ||
      !isFiniteNumber(value.bgmVolume) || value.bgmVolume < 0 || value.bgmVolume > 1 ||
      !isFiniteNumber(value.narrationVolume) || value.narrationVolume < 0 || value.narrationVolume > 1) return null;

  return {
    bgmEnabled: value.bgmEnabled,
    narrationEnabled: value.narrationEnabled,
    muted: value.muted,
    subtitles: value.subtitles,
    bgmVolume: value.bgmVolume,
    narrationVolume: value.narrationVolume,
    largeText: value.largeText,
  };
}

function parseMapView(value: unknown): MapView | null {
  if (!isRecord(value) || !isFiniteNumber(value.x) || !isFiniteNumber(value.y) ||
      !isFiniteNumber(value.scale) || value.scale < 1 || value.scale > 4) return null;
  return { x: value.x, y: value.y, scale: value.scale };
}

function parseEnvelope(value: unknown): SaveData | null {
  if (!isRecord(value)) return null;
  const story = parseStory(value.story);
  const settings = parseSettings(value.settings);
  const mapView = parseMapView(value.mapView);
  if (!story || !settings || !mapView || typeof value.updatedAt !== "string") return null;
  return { schemaVersion: 1, story, settings, mapView, updatedAt: value.updatedAt };
}

function migrateV0(value: UnknownRecord): SaveData | null {
  if (value.story !== undefined) return parseEnvelope(value);

  if (!isChapterId(value.currentChapter) && value.currentChapter !== null) return null;
  if (!isRecord(value.chapterStates)) return null;
  const story = createStoryState();
  story.view = value.currentChapter === "finale" ? "finale" : value.currentChapter === null ? "map" : "scene";
  story.currentChapter = value.currentChapter;

  for (const chapter of chapters) {
    const legacyProgress = value.chapterStates[chapter.id];
    if (legacyProgress === undefined) continue;
    const progress = parseChapterProgress(legacyProgress, chapter.id);
    if (!progress) return null;
    story.chapters[chapter.id] = progress;
  }

  const collected = parseKnownStringArray(value.evidence, (id) => evidence.some((item) => item.id === id));
  const choices = parseChoices(value.choices);
  const settings = parseSettings(value.settings);
  const mapView = value.mapView === undefined ? { x: 0, y: 0, scale: 1 } : parseMapView(value.mapView);
  if (!collected || !choices || !settings || !mapView || typeof value.updatedAt !== "string") return null;
  story.evidence = collected;
  story.choices = choices;

  return { schemaVersion: 1, story, settings, mapView, updatedAt: value.updatedAt };
}

function defaultStorage(): Storage | null {
  try {
    return typeof globalThis.localStorage === "undefined" ? null : globalThis.localStorage;
  } catch {
    return null;
  }
}

export class SaveRepository {
  private memory: SaveData | null = null;
  private persistent: boolean;
  private ignorePersistent = false;

  constructor(private readonly storage: Storage | null = defaultStorage()) {
    this.persistent = storage !== null;
  }

  get isPersistent(): boolean {
    return this.persistent;
  }

  load(): SaveData | null {
    if (this.ignorePersistent) return this.cloneMemory();
    if (!this.storage) return this.cloneMemory();

    let raw: string | null;
    try {
      raw = this.storage.getItem(SAVE_KEY);
    } catch {
      this.persistent = false;
      return this.cloneMemory();
    }

    if (raw === null) return this.cloneMemory();

    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      this.backupAndReset(raw);
      return this.cloneMemory();
    }

    if (isRecord(parsed) && parsed.schemaVersion === 0) {
      const migrated = migrateV0(parsed);
      if (migrated) {
        this.memory = migrated;
        this.write(migrated);
        return this.cloneMemory();
      }
    } else if (isRecord(parsed) && parsed.schemaVersion === 1) {
      const loaded = parseEnvelope(parsed);
      if (loaded) {
        this.memory = loaded;
        return this.cloneMemory();
      }
    }

    this.backupAndReset(raw);
    return this.cloneMemory();
  }

  save(data: SaveData): boolean {
    if (!isRecord(data) || data.schemaVersion !== 1) throw new TypeError("Invalid save data");
    const clean = parseEnvelope(data);
    if (!clean) throw new TypeError("Invalid save data");
    this.memory = clean;
    this.ignorePersistent = false;
    return this.write(clean);
  }

  clear(): void {
    this.memory = null;
    this.ignorePersistent = true;
    if (!this.storage) {
      this.persistent = false;
      return;
    }

    try {
      this.storage.removeItem(SAVE_KEY);
      this.storage.removeItem(BACKUP_KEY);
      this.persistent = true;
    } catch {
      this.persistent = false;
    }
  }

  private write(data: SaveData): boolean {
    if (!this.storage) {
      this.persistent = false;
      this.ignorePersistent = true;
      return false;
    }

    try {
      this.storage.setItem(SAVE_KEY, JSON.stringify(data));
      this.persistent = true;
      this.ignorePersistent = false;
      return true;
    } catch {
      this.persistent = false;
      this.ignorePersistent = true;
      return false;
    }
  }

  private backupAndReset(raw: string): void {
    if (!this.storage) return;
    try {
      this.storage.setItem(BACKUP_KEY, raw);
      this.storage.removeItem(SAVE_KEY);
    } catch {
      this.persistent = false;
    }
  }

  private cloneMemory(): SaveData | null {
    return this.memory ? parseEnvelope(this.memory) : null;
  }
}
