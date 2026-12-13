import {
  archiveEvidenceIds,
  chapters,
  expectedCategories,
  getChapter,
  getHotspot,
  mapNodes,
  occupations,
  type ChapterDefinition,
  type ChapterId,
  type ChapterProgress,
  type EvidenceKind,
  type RouteId,
  type StoryAction,
  type StoryState,
} from "../content";
import type { NodeStatus } from "./types";

const routeIds: readonly RouteId[] = ["miner", "validation"];
const evidenceKinds: readonly EvidenceKind[] = ["source", "context", "inference"];

function isRoute(chapterId: ChapterId): chapterId is RouteId {
  return routeIds.includes(chapterId as RouteId);
}

function sequenceIds(chapter: ChapterDefinition): readonly string[] {
  return chapter.completion.required;
}

function chapterStep(state: StoryState, chapter: ChapterDefinition): number {
  switch (chapter.completion.type) {
    case "sequence":
      return state.order.length;
    case "classify":
      return chapter.completion.required.filter((id) => state.categories[id] === expectedCategories[id]).length;
    case "read":
      return state.chapters[chapter.id].complete ? 1 : 0;
    default:
      return state.chapters[chapter.id].investigated.length;
  }
}

function chapterComplete(state: StoryState, chapter: ChapterDefinition): boolean {
  const progress = state.chapters[chapter.id];
  const investigated = chapter.completion.required.every((id) => progress.investigated.includes(id));

  switch (chapter.completion.type) {
    case "investigate":
      return investigated;
    case "sequence": {
      const required = sequenceIds(chapter);
      const allHotspotsInvestigated = chapter.hotspotIds.every((id) => progress.investigated.includes(id));
      return allHotspotsInvestigated && state.order.length === required.length && required.every((id, index) => state.order[index] === id);
    }
    case "route":
      return investigated && state.route !== null;
    case "occupation":
      return investigated && Boolean(state.choices[`occupation-${chapter.id}`]);
    case "classify":
      return chapter.completion.required.every((id) => state.categories[id] === expectedCategories[id]);
    case "read":
      return true;
  }
}

function refreshChapter(state: StoryState, chapterId: ChapterId): StoryState {
  const chapter = getChapter(chapterId);
  if (!chapter) return state;

  const withProgress = {
    ...state,
    chapters: {
      ...state.chapters,
      [chapterId]: {
        ...state.chapters[chapterId],
        complete: chapterComplete(state, chapter),
      },
    },
  };
  withProgress.chapters[chapterId].step = chapterStep(withProgress, chapter);

  if (isRoute(chapterId) && withProgress.chapters[chapterId].complete && !state.completedRoutes.includes(chapterId)) {
    withProgress.completedRoutes = [...state.completedRoutes, chapterId];
  }
  return withProgress;
}

function isChapterUnlocked(state: StoryState, chapterId: ChapterId): boolean {
  if (state.view === "intro") return false;

  switch (chapterId) {
    case "core":
    case "subnet":
      return true;
    case "miner":
    case "validation":
      return state.chapters.subnet.complete;
    case "emission":
      return state.completedRoutes.length > 0;
    case "archive":
      return state.chapters.emission.complete;
    case "finale":
      return state.chapters.archive.complete;
  }
}

export function createStoryState(): StoryState {
  const chapterProgress = {} as Record<ChapterId, ChapterProgress>;
  for (const chapter of chapters) {
    chapterProgress[chapter.id] = { investigated: [], step: 0, complete: false };
  }

  return {
    view: "intro",
    currentChapter: null,
    selectedNode: null,
    chapters: chapterProgress,
    evidence: [],
    route: null,
    completedRoutes: [],
    choices: {},
    categories: {},
    order: [],
  };
}

export function reduceStory(state: StoryState, action: StoryAction): StoryState {
  switch (action.type) {
    case "RESET":
      return createStoryState();
    case "START":
      return state.view === "intro" ? { ...state, view: "map" } : state;
    case "SELECT_NODE": {
      if (state.view !== "map" || !mapNodes.some((node) => node.id === action.nodeId)) return state;
      return state.selectedNode === action.nodeId ? state : { ...state, selectedNode: action.nodeId };
    }
    case "ENTER_CHAPTER": {
      const chapter = getChapter(action.chapterId);
      if (state.view !== "map" || !chapter || !isChapterUnlocked(state, chapter.id)) return state;
      const entered = {
        ...state,
        view: chapter.id === "finale" ? "finale" as const : "scene" as const,
        currentChapter: chapter.id,
        selectedNode: chapter.mapNodeId,
        route: isRoute(chapter.id) ? chapter.id : state.route,
        choices: isRoute(chapter.id) ? { ...state.choices, route: chapter.id } : state.choices,
      };
      return chapter.completion.type === "read" ? refreshChapter(entered, chapter.id) : entered;
    }
    case "RETURN_MAP":
      if (state.view !== "scene" && state.view !== "finale") return state;
      return { ...state, view: "map", currentChapter: null };
    case "SHOW_FINALE": {
      if ((state.view !== "map" && state.view !== "scene") || !isChapterUnlocked(state, "finale")) return state;
      const finale = {
        ...state,
        view: "finale" as const,
        currentChapter: "finale" as const,
        selectedNode: "finale",
      };
      return refreshChapter(finale, "finale");
    }
    case "INVESTIGATE": {
      if (state.view !== "scene" || !state.currentChapter) return state;
      const chapter = getChapter(state.currentChapter);
      const hotspot = getHotspot(action.hotspotId);
      if (!chapter || !hotspot || hotspot.chapterId !== chapter.id || !chapter.hotspotIds.includes(hotspot.id)) return state;

      const progress = state.chapters[chapter.id];
      if (progress.investigated.includes(hotspot.id)) return state;
      const investigated = {
        ...state,
        chapters: {
          ...state.chapters,
          [chapter.id]: { ...progress, investigated: [...progress.investigated, hotspot.id] },
        },
        evidence: state.evidence.includes(hotspot.evidenceId) ? state.evidence : [...state.evidence, hotspot.evidenceId],
      };
      return refreshChapter(investigated, chapter.id);
    }
    case "SEQUENCE": {
      if (state.view !== "scene" || !state.currentChapter) return state;
      const chapter = getChapter(state.currentChapter);
      if (!chapter || chapter.completion.type !== "sequence") return state;
      const required = sequenceIds(chapter);
      if (!required.includes(action.hotspotId) || state.order.length >= required.length) return state;
      const order = action.hotspotId === required[state.order.length] ? [...state.order, action.hotspotId] : [];
      return refreshChapter({ ...state, order }, chapter.id);
    }
    case "CHOOSE_ROUTE": {
      if (state.view !== "scene" || state.currentChapter !== "subnet" || !state.chapters.subnet.complete || !getChapter(action.route)) return state;
      return {
        ...state,
        currentChapter: action.route,
        selectedNode: action.route,
        route: action.route,
        choices: { ...state.choices, route: action.route },
      };
    }
    case "CHOOSE_OCCUPATION": {
      if (
        state.view !== "scene"
        || state.currentChapter !== action.route
        || !isRoute(action.route)
        || !occupations[action.route].some((occupation) => occupation.id === action.occupationId)
      ) return state;
      const chosen = {
        ...state,
        choices: { ...state.choices, [`occupation-${action.route}`]: action.occupationId },
      };
      return refreshChapter(chosen, action.route);
    }
    case "CATEGORIZE": {
      if (
        state.view !== "scene"
        || state.currentChapter !== "archive"
        || !archiveEvidenceIds.includes(action.evidenceId as (typeof archiveEvidenceIds)[number])
        || !evidenceKinds.includes(action.category)
      ) return state;
      const categorized = {
        ...state,
        categories: { ...state.categories, [action.evidenceId]: action.category },
      };
      return refreshChapter(categorized, "archive");
    }
    case "SET_VIEW": {
      if (
        (state.view !== "scene" && state.view !== "finale")
        || state.currentChapter !== action.chapterId
        || !getChapter(action.chapterId)
      ) return state;
      const previous = state.chapters[action.chapterId];
      return {
        ...state,
        chapters: {
          ...state.chapters,
          [action.chapterId]: { ...previous, view: { ...action.view } },
        },
      };
    }
    default:
      return state;
  }
}

export function getNodeStatus(state: StoryState, nodeId: string): NodeStatus {
  const node = mapNodes.find((item) => item.id === nodeId);
  if (!node?.chapterId || !isChapterUnlocked(state, node.chapterId)) return "locked";
  if (state.chapters[node.chapterId].complete) return "complete";
  if (state.currentChapter === node.chapterId || state.selectedNode === node.id) return "current";
  return "available";
}

export function getJourneyEvidenceIds(state: Pick<StoryState, "evidence" | "route">): string[] {
  const chapterIds: ChapterId[] = ["core", "subnet"];
  if (state.route) chapterIds.push(state.route);
  const allowed = new Set<string>();
  for (const chapterId of chapterIds) {
    const chapter = getChapter(chapterId);
    for (const hotspotId of chapter?.hotspotIds ?? []) {
      const evidenceId = getHotspot(hotspotId)?.evidenceId;
      if (evidenceId) allowed.add(evidenceId);
    }
  }
  return state.evidence.filter((evidenceId) => allowed.has(evidenceId));
}

