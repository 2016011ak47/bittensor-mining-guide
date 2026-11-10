import { chapters as chapterDefinitions, occupations as occupationDefinitions } from "./chapters";
import {
  archiveEvidenceIds as archiveIds,
  evidence as evidenceDefinitions,
  expectedCategories as categoryAnswers,
  hotspots as hotspotDefinitions,
} from "./evidence";
import {
  mapNodes as nodeDefinitions,
  routes as routeDefinitions,
  sampleAssets as assetDefinitions,
} from "./map";
import { sources as sourceDefinitions } from "./sources";
import type {
  AssetRef,
  ChapterDefinition,
  EvidenceDefinition,
  EvidenceKind,
  HotspotDefinition,
  MapNodeDefinition,
  OccupationDefinition,
  RouteDefinition,
  RouteId,
  SourceDefinition,
} from "./types";

export type * from "./types";

function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const nested of Object.values(value as unknown as Record<string, unknown>)) {
      deepFreeze(nested);
    }
    Object.freeze(value);
  }
  return value;
}

export const sources: readonly SourceDefinition[] = deepFreeze(sourceDefinitions);
export const chapters: readonly ChapterDefinition[] = deepFreeze(chapterDefinitions);
export const mapNodes: readonly MapNodeDefinition[] = deepFreeze(nodeDefinitions);
export const routes: readonly RouteDefinition[] = deepFreeze(routeDefinitions);
export const hotspots: readonly HotspotDefinition[] = deepFreeze(hotspotDefinitions);
export const evidence: readonly EvidenceDefinition[] = deepFreeze(evidenceDefinitions);
export const archiveEvidenceIds: readonly string[] = deepFreeze(archiveIds);
export const expectedCategories: Readonly<Record<string, EvidenceKind>> = deepFreeze(categoryAnswers);
export const occupations: Readonly<Record<RouteId, readonly OccupationDefinition[]>> = deepFreeze(occupationDefinitions);
export const sampleAssets: readonly AssetRef[] = deepFreeze(assetDefinitions);

export function getChapter(id: string): ChapterDefinition | undefined {
  return chapters.find((chapter) => chapter.id === id);
}

export function getEvidence(id: string): EvidenceDefinition | undefined {
  return evidence.find((item) => item.id === id);
}

export function getHotspot(id: string): HotspotDefinition | undefined {
  return hotspots.find((hotspot) => hotspot.id === id);
}

export function getSource(id: string): SourceDefinition | undefined {
  return sources.find((source) => source.id === id);
}

export function getChapterHotspots(chapterId: string): readonly HotspotDefinition[] {
  return Object.freeze(hotspots.filter((hotspot) => hotspot.chapterId === chapterId));
}
