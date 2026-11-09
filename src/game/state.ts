import {
  archiveEvidenceIds,
  getHotspot,
  type EvidenceCategory,
  type Route,
  type SceneId,
} from "./content";

export interface GameState {
  scene: SceneId;
  route: Route | null;
  evidence: string[];
  categories: Record<string, EvidenceCategory>;
  choices: Record<string, string>;
  order: string[];
  started: boolean;
  completedRoutes: Route[];
}

export function createGameState(): GameState {
  return {
    scene: "intro",
    route: null,
    evidence: [],
    categories: {},
    choices: {},
    order: [],
    started: false,
    completedRoutes: [],
  };
}

export function startGame(state: GameState): GameState {
  return {
    ...state,
    scene: "ancestral",
    started: true,
  };
}

export function inspect(state: GameState, hotspotId: string): GameState {
  if (!getHotspot(hotspotId) || state.evidence.includes(hotspotId)) {
    return state;
  }

  return {
    ...state,
    evidence: [...state.evidence, hotspotId],
  };
}

export function selectRoute(
  state: GameState,
  route: Route,
  fromScene: SceneId = "dock",
): GameState {
  return {
    ...state,
    route,
    scene: route,
    choices: {
      ...state.choices,
      route,
    },
    completedRoutes:
      fromScene === route && !state.completedRoutes.includes(route)
        ? [...state.completedRoutes, route]
        : state.completedRoutes,
  };
}

export function chooseOccupation(
  state: GameState,
  route: Route,
  occupationId: string,
): GameState {
  return {
    ...state,
    choices: {
      ...state.choices,
      [`occupation-${route}`]: occupationId,
    },
  };
}

export function setSequence(state: GameState, sequence: string[]): GameState {
  return {
    ...state,
    order: sequence,
  };
}

export function categorizeEvidence(
  state: GameState,
  evidenceId: string,
  category: EvidenceCategory,
): GameState {
  if (!archiveEvidenceIds.includes(evidenceId as (typeof archiveEvidenceIds)[number])) {
    return state;
  }

  return {
    ...state,
    categories: {
      ...state.categories,
      [evidenceId]: category,
    },
  };
}

export function goToScene(state: GameState, scene: SceneId): GameState {
  const completedRoutes = [...state.completedRoutes];
  if (
    (state.scene === "malaysia" || state.scene === "australia") &&
    !completedRoutes.includes(state.scene)
  ) {
    completedRoutes.push(state.scene);
  }

  return {
    ...state,
    scene,
    completedRoutes,
  };
}

export function resetGame(): GameState {
  return createGameState();
}

