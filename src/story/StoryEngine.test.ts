import { describe, expect, it } from "vitest";
import {
  archiveEvidenceIds,
  chapters,
  expectedCategories,
  getChapter,
  occupations,
  type RouteId,
  type StoryAction,
  type StoryState,
} from "../content";
import { createStoryState, getJourneyEvidenceIds, getNodeStatus, reduceStory } from "./StoryEngine";

function dispatch(state: StoryState, ...actions: StoryAction[]): StoryState {
  return actions.reduce(reduceStory, state);
}

function startedState(): StoryState {
  return dispatch(createStoryState(), { type: "START" });
}

function enteredState(chapterId: StoryState["currentChapter"] & string): StoryState {
  return dispatch(startedState(), { type: "ENTER_CHAPTER", chapterId: chapterId as never });
}

function completeDock(): StoryState {
  return dispatch(
    enteredState("dock"),
    { type: "INVESTIGATE", hotspotId: "songkou-route" },
    { type: "INVESTIGATE", hotspotId: "qiaopi-letter" },
    { type: "INVESTIGATE", hotspotId: "passage-ticket" },
  );
}

function enterRoute(route: RouteId): StoryState {
  return dispatch(completeDock(), { type: "CHOOSE_ROUTE", route });
}

function completeRoute(route: RouteId): StoryState {
  const chapter = getChapter(route);
  if (!chapter) throw new Error(`Missing ${route} chapter`);
  const actions: StoryAction[] = chapter.hotspotIds.map((hotspotId) => ({
    type: "INVESTIGATE",
    hotspotId,
  }));
  return dispatch(
    enterRoute(route),
    { type: "CHOOSE_OCCUPATION", route, occupationId: occupations[route][0].id },
    ...actions,
  );
}

function completeArchive(): StoryState {
  return dispatch(
    dispatch(completeRoute("malaysia"), { type: "RETURN_MAP" }, { type: "ENTER_CHAPTER", chapterId: "archive" }),
    ...archiveEvidenceIds.map((evidenceId): StoryAction => ({
      type: "CATEGORIZE",
      evidenceId,
      category: expectedCategories[evidenceId],
    })),
  );
}

describe("createStoryState", () => {
  it("starts at intro with empty progress for every chapter", () => {
    const state = createStoryState();

    expect(state).toEqual({
      view: "intro",
      currentChapter: null,
      selectedNode: null,
      chapters: Object.fromEntries(chapters.map((chapter) => [
        chapter.id,
        { investigated: [], step: 0, complete: false },
      ])),
      evidence: [],
      route: null,
      completedRoutes: [],
      choices: {},
      categories: {},
      order: [],
    });
  });
});

describe("navigation and node status", () => {
  it("starts on the map with only Meizhou and Songkou available", () => {
    const state = startedState();

    expect(state.view).toBe("map");
    expect(getNodeStatus(state, "ancestral")).toBe("available");
    expect(getNodeStatus(state, "dock")).toBe("available");
    expect(getNodeStatus(state, "malaysia")).toBe("locked");
    expect(getNodeStatus(state, "australia")).toBe("locked");
    expect(getNodeStatus(state, "archive")).toBe("locked");
    expect(getNodeStatus(state, "finale")).toBe("locked");
  });

  it("selects a node for preview without entering its chapter", () => {
    const state = dispatch(startedState(), { type: "SELECT_NODE", nodeId: "dock" });

    expect(state.view).toBe("map");
    expect(state.currentChapter).toBeNull();
    expect(state.selectedNode).toBe("dock");
    expect(getNodeStatus(state, "dock")).toBe("current");
    expect(state.chapters.dock.investigated).toEqual([]);
  });

  it("enters an available chapter and returns without losing progress", () => {
    const entered = enteredState("dock");
    const investigated = dispatch(entered, { type: "INVESTIGATE", hotspotId: "songkou-route" });
    const returned = dispatch(investigated, { type: "RETURN_MAP" });

    expect(entered).toMatchObject({ view: "scene", currentChapter: "dock", selectedNode: "dock" });
    expect(getNodeStatus(entered, "dock")).toBe("current");
    expect(returned).toMatchObject({ view: "map", currentChapter: null, selectedNode: "dock" });
    expect(returned.chapters.dock.investigated).toEqual(["songkou-route"]);
    expect(returned.evidence).toEqual(["songkou-route"]);
  });

  it("marks completed chapters complete and reports unknown nodes as locked", () => {
    const state = dispatch(completeDock(), { type: "RETURN_MAP" });

    expect(getNodeStatus(state, "dock")).toBe("complete");
    expect(getNodeStatus(state, "malaysia")).toBe("available");
    expect(getNodeStatus(state, "australia")).toBe("available");
    expect(getNodeStatus(state, "missing")).toBe("locked");
  });
});

describe("investigation", () => {
  it("completes Songkou only after all three hotspots", () => {
    const entered = enteredState("dock");
    const first = dispatch(entered, { type: "INVESTIGATE", hotspotId: "songkou-route" });
    const second = dispatch(first, { type: "INVESTIGATE", hotspotId: "qiaopi-letter" });
    const third = dispatch(second, { type: "INVESTIGATE", hotspotId: "passage-ticket" });

    expect(first.chapters.dock).toMatchObject({ investigated: ["songkou-route"], step: 1, complete: false });
    expect(second.chapters.dock).toMatchObject({ step: 2, complete: false });
    expect(third.chapters.dock).toMatchObject({
      investigated: ["songkou-route", "qiaopi-letter", "passage-ticket"],
      step: 3,
      complete: true,
    });
    expect(third.evidence).toEqual(["songkou-route", "qiaopi-letter", "passage-ticket"]);
    expect(entered.chapters.dock.investigated).toEqual([]);
  });

  it("does not count a repeated investigation twice", () => {
    const investigated = dispatch(enteredState("dock"), { type: "INVESTIGATE", hotspotId: "songkou-route" });
    const repeated = dispatch(investigated, { type: "INVESTIGATE", hotspotId: "songkou-route" });

    expect(repeated).toBe(investigated);
    expect(repeated.chapters.dock.investigated).toEqual(["songkou-route"]);
    expect(repeated.evidence).toEqual(["songkou-route"]);
  });
});

describe("ancestral timeline", () => {
  it("clears an incorrect sequence while retaining investigated evidence", () => {
    const entered = enteredState("ancestral");
    const investigated = dispatch(
      entered,
      ...getChapter("ancestral")!.hotspotIds.map((hotspotId): StoryAction => ({ type: "INVESTIGATE", hotspotId })),
    );
    const started = dispatch(investigated, { type: "SEQUENCE", hotspotId: "yunying-chain" });
    const incorrect = dispatch(started, { type: "SEQUENCE", hotspotId: "chengzhi-jinshi" });

    expect(started.order).toEqual(["yunying-chain"]);
    expect(started.chapters.ancestral.step).toBe(1);
    expect(incorrect.order).toEqual([]);
    expect(incorrect.chapters.ancestral).toMatchObject({ step: 0, complete: false });
    expect(incorrect.chapters.ancestral.investigated).toHaveLength(5);
    expect(incorrect.evidence).toHaveLength(5);
  });

  it("completes the chapter after investigation and the three anchored sequence", () => {
    const entered = enteredState("ancestral");
    const state = dispatch(
      entered,
      ...getChapter("ancestral")!.hotspotIds.map((hotspotId): StoryAction => ({ type: "INVESTIGATE", hotspotId })),
      ...["yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"].map((hotspotId): StoryAction => ({
        type: "SEQUENCE",
        hotspotId,
      })),
    );

    expect(state.order).toEqual(["yunying-chain", "yanshou-meizhou", "chengzhi-jinshi"]);
    expect(state.chapters.ancestral).toMatchObject({ step: 3, complete: true });
  });
});

describe.each<RouteId>(["malaysia", "australia"])("%s route", (route) => {
  it("requires an occupation and all five hotspots to complete", () => {
    const entered = enterRoute(route);
    const occupation = dispatch(entered, {
      type: "CHOOSE_OCCUPATION",
      route,
      occupationId: occupations[route][0].id,
    });
    const partial = dispatch(
      occupation,
      ...getChapter(route)!.hotspotIds.slice(0, 4).map((hotspotId): StoryAction => ({ type: "INVESTIGATE", hotspotId })),
    );
    const complete = dispatch(partial, {
      type: "INVESTIGATE",
      hotspotId: getChapter(route)!.hotspotIds[4],
    });

    expect(entered).toMatchObject({ view: "scene", currentChapter: route, route, selectedNode: route });
    expect(entered.choices.route).toBe(route);
    expect(occupation.choices[`occupation-${route}`]).toBe(occupations[route][0].id);
    expect(partial.chapters[route].complete).toBe(false);
    expect(partial.completedRoutes).toEqual([]);
    expect(complete.chapters[route]).toMatchObject({ step: 5, complete: true });
    expect(complete.completedRoutes).toEqual([route]);
    expect(getNodeStatus(complete, "archive")).toBe("available");
  });
});

describe("route replay", () => {
  it("preserves both routes, occupations, evidence, and completion when replaying", () => {
    const malaysia = completeRoute("malaysia");
    const australia = dispatch(
      malaysia,
      { type: "RETURN_MAP" },
      { type: "ENTER_CHAPTER", chapterId: "dock" },
      { type: "CHOOSE_ROUTE", route: "australia" },
      { type: "CHOOSE_OCCUPATION", route: "australia", occupationId: "workshop" },
      ...getChapter("australia")!.hotspotIds.map((hotspotId): StoryAction => ({ type: "INVESTIGATE", hotspotId })),
    );
    const replayed = dispatch(
      australia,
      { type: "RETURN_MAP" },
      { type: "ENTER_CHAPTER", chapterId: "malaysia" },
    );

    expect(australia.route).toBe("australia");
    expect(australia.completedRoutes).toEqual(["malaysia", "australia"]);
    expect(australia.choices["occupation-malaysia"]).toBe("mine");
    expect(australia.choices["occupation-australia"]).toBe("workshop");
    expect(australia.chapters.malaysia.complete).toBe(true);
    expect(australia.chapters.australia.complete).toBe(true);
    expect(australia.evidence).toHaveLength(13);
    expect(replayed.route).toBe("malaysia");
    expect(replayed.completedRoutes).toEqual(["malaysia", "australia"]);
    expect(replayed.chapters.malaysia.investigated).toHaveLength(5);
  });
});

describe("route-scoped evidence count", () => {
  it("counts only ancestral, Songkou and the current overseas route", () => {
    const state = createStoryState();
    state.evidence = [
      "meizhou-gazetteer",
      "origin-legend",
      "yunying-chain",
      "yanshou-meizhou",
      "chengzhi-jinshi",
      "songkou-route",
      "qiaopi-letter",
      "passage-ticket",
      "kedah-branch",
      "perak-tin",
      "seremban-war",
      "tin-rubber-economy",
      "clan-network",
      "gu-australia",
      "gold-rush",
      "customs-file",
      "little-bourke",
      "transnational-life",
    ];
    state.route = "australia";

    const scoped = getJourneyEvidenceIds(state);
    expect(scoped).toHaveLength(13);
    expect(scoped).toContain("gu-australia");
    expect(scoped).not.toContain("perak-tin");
    expect(scoped).not.toContain("tin-rubber-economy");
  });
});

describe("archive and finale", () => {
  it("unlocks the finale only after all six cards are correctly categorized", () => {
    const entered = dispatch(
      completeRoute("australia"),
      { type: "RETURN_MAP" },
      { type: "ENTER_CHAPTER", chapterId: "archive" },
    );
    const incorrect = dispatch(entered, { type: "CATEGORIZE", evidenceId: "yunying-chain", category: "context" });
    const partial = dispatch(
      incorrect,
      ...archiveEvidenceIds.slice(1).map((evidenceId): StoryAction => ({
        type: "CATEGORIZE",
        evidenceId,
        category: expectedCategories[evidenceId],
      })),
    );
    const complete = dispatch(partial, { type: "CATEGORIZE", evidenceId: "yunying-chain", category: "source" });

    expect(incorrect.chapters.archive.complete).toBe(false);
    expect(partial.categories["yunying-chain"]).toBe("context");
    expect(partial.chapters.archive.complete).toBe(false);
    expect(getNodeStatus(partial, "finale")).toBe("locked");
    expect(complete.categories).toEqual(expectedCategories);
    expect(complete.chapters.archive).toMatchObject({ step: 6, complete: true });
    expect(getNodeStatus(complete, "finale")).toBe("available");
  });

  it("shows and completes the finale without discarding the journey", () => {
    const archive = completeArchive();
    const finale = dispatch(archive, { type: "SHOW_FINALE" });

    expect(finale).toMatchObject({
      view: "finale",
      currentChapter: "finale",
      selectedNode: "finale",
      route: "malaysia",
      completedRoutes: ["malaysia"],
    });
    expect(finale.chapters.finale.complete).toBe(true);
    expect(finale.chapters.archive.complete).toBe(true);
    expect(finale.categories).toEqual(expectedCategories);
    expect(getNodeStatus(finale, "finale")).toBe("complete");
  });
});

describe("view, reset, and invalid actions", () => {
  it("stores a detached view angle only for the current chapter", () => {
    const entered = enteredState("dock");
    const view = { yaw: 12, pitch: -4, hfov: 75 };
    const changed = dispatch(entered, { type: "SET_VIEW", chapterId: "dock", view });
    view.yaw = 99;

    expect(changed.chapters.dock.view).toEqual({ yaw: 12, pitch: -4, hfov: 75 });
    expect(entered.chapters.dock.view).toBeUndefined();
    expect(dispatch(changed, { type: "SET_VIEW", chapterId: "ancestral", view })).toBe(changed);
  });

  it("resets every part of the story", () => {
    const reset = dispatch(completeArchive(), { type: "RESET" });

    expect(reset).toEqual(createStoryState());
    expect(reset).not.toBe(createStoryState());
  });

  it("leaves unknown hotspots, cross-chapter hotspots, and locked navigation unchanged", () => {
    const started = startedState();
    const dock = enteredState("dock");

    expect(dispatch(started, { type: "SELECT_NODE", nodeId: "missing" })).toBe(started);
    expect(dispatch(started, { type: "ENTER_CHAPTER", chapterId: "malaysia" })).toBe(started);
    expect(dispatch(started, { type: "SHOW_FINALE" })).toBe(started);
    expect(dispatch(dock, { type: "INVESTIGATE", hotspotId: "missing" })).toBe(dock);
    expect(dispatch(dock, { type: "INVESTIGATE", hotspotId: "perak-tin" })).toBe(dock);
    expect(dispatch(dock, { type: "CHOOSE_ROUTE", route: "malaysia" })).toBe(dock);
  });

  it("rejects invalid occupations, categories, and out-of-context actions", () => {
    const route = enterRoute("malaysia");
    const archive = dispatch(completeRoute("malaysia"), { type: "RETURN_MAP" }, { type: "ENTER_CHAPTER", chapterId: "archive" });

    expect(dispatch(route, { type: "CHOOSE_OCCUPATION", route: "australia", occupationId: "garden" })).toBe(route);
    expect(dispatch(route, { type: "CHOOSE_OCCUPATION", route: "malaysia", occupationId: "missing" })).toBe(route);
    expect(dispatch(archive, { type: "CATEGORIZE", evidenceId: "missing", category: "source" })).toBe(archive);
    expect(dispatch(archive, { type: "CATEGORIZE", evidenceId: "yunying-chain", category: "invalid" as never })).toBe(archive);
    expect(dispatch(route, { type: "SEQUENCE", hotspotId: "origin-legend" })).toBe(route);
    expect(dispatch(route, { type: "INVESTIGATE", hotspotId: "kedah-branch" }, { type: "RETURN_MAP" }, { type: "INVESTIGATE", hotspotId: "perak-tin" })).toMatchObject({
      view: "map",
      chapters: expect.objectContaining({ malaysia: expect.objectContaining({ investigated: ["kedah-branch"] }) }),
    });
    const restarted = startedState();
    expect(dispatch(restarted, { type: "START" })).toBe(restarted);
  });
});
