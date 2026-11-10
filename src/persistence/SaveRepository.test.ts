import { describe, expect, it } from "vitest";
import { createStoryState, reduceStory } from "../story/StoryEngine";
import {
  BACKUP_KEY,
  SAVE_KEY,
  SaveRepository,
  type MediaSettings,
  type SaveData,
} from "./SaveRepository";

class FakeStorage implements Storage {
  private values = new Map<string, string>();
  failReads = false;
  failWrites = false;
  failRemovals = false;

  get length(): number {
    return this.values.size;
  }

  clear(): void {
    this.values.clear();
  }

  getItem(key: string): string | null {
    if (this.failReads) throw new Error("Storage read blocked");
    return this.values.get(key) ?? null;
  }

  key(index: number): string | null {
    return [...this.values.keys()][index] ?? null;
  }

  removeItem(key: string): void {
    if (this.failRemovals) throw new Error("Storage removal blocked");
    this.values.delete(key);
  }

  setItem(key: string, value: string): void {
    if (this.failWrites) throw new Error("Storage write blocked");
    this.values.set(key, value);
  }
}

const settings: MediaSettings = {
  bgmEnabled: true,
  narrationEnabled: false,
  muted: false,
  subtitles: true,
  bgmVolume: 0.45,
  narrationVolume: 0.8,
  largeText: true,
};

function sampleSave(): SaveData {
  const story = createStoryState();
  story.view = "scene";
  story.currentChapter = "dock";
  story.selectedNode = "dock";
  story.chapters.dock = {
    investigated: ["songkou-route", "qiaopi-letter"],
    step: 2,
    complete: false,
    view: { yaw: 23.5, pitch: -7, hfov: 82 },
  };
  story.evidence = ["songkou-route", "qiaopi-letter"];
  story.route = "malaysia";
  story.completedRoutes = ["malaysia"];
  story.choices = { "occupation-malaysia": "mine" };
  story.categories = { "songkou-route": "source", "qiaopi-letter": "context" };
  story.order = ["origin-legend"];

  return {
    schemaVersion: 1,
    story,
    settings: { ...settings },
    mapView: { x: 18.25, y: -42.5, scale: 2.4 },
    updatedAt: "2026-11-10T12:34:56.000Z",
  };
}

function routeChosenSave(): SaveData {
  let story = reduceStory(createStoryState(), { type: "START" });
  story = reduceStory(story, { type: "ENTER_CHAPTER", chapterId: "dock" });
  for (const hotspotId of ["songkou-route", "qiaopi-letter", "passage-ticket"]) {
    story = reduceStory(story, { type: "INVESTIGATE", hotspotId });
  }
  story = reduceStory(story, { type: "CHOOSE_ROUTE", route: "malaysia" });
  return { ...sampleSave(), story };
}

describe("SaveRepository v1", () => {
  it("round-trips story progress, views, map position and media settings", () => {
    const storage = new FakeStorage();
    const data = sampleSave();
    const repository = new SaveRepository(storage);

    expect(repository.save(data)).toBe(true);
    expect(new SaveRepository(storage).load()).toEqual(data);
    expect(repository.isPersistent).toBe(true);
    expect(SAVE_KEY).toBe("guzhou-duhai.save.v1");
  });

  it("round-trips choices.route from a real CHOOSE_ROUTE state across instances", () => {
    const storage = new FakeStorage();
    const data = routeChosenSave();

    expect(data.story.choices.route).toBe("malaysia");
    expect(new SaveRepository(storage).save(data)).toBe(true);
    expect(new SaveRepository(storage).load()).toEqual(data);
  });

  it.each(["singapore", 42])("rejects an invalid choices.route value: %s", (route) => {
    const storage = new FakeStorage();
    const data = sampleSave();
    const raw = JSON.stringify({
      ...data,
      story: { ...data.story, choices: { ...data.story.choices, route } },
    });
    storage.setItem(SAVE_KEY, raw);

    expect(new SaveRepository(storage).load()).toBeNull();
    expect(storage.getItem(BACKUP_KEY)).toBe(raw);
  });

  it("rebuilds a whitelist and never serializes DOM or player extras", () => {
    const storage = new FakeStorage();
    const player = { element: {} as unknown };
    player.element = player;
    const data = {
      ...sampleSave(),
      player,
      story: { ...sampleSave().story, domNode: player, unexpected: "drop" },
      settings: { ...settings, audioElement: player },
    } as SaveData;
    const repository = new SaveRepository(storage);

    expect(() => repository.save(data)).not.toThrow();
    const raw = storage.getItem(SAVE_KEY)!;
    expect(raw).not.toContain("player");
    expect(raw).not.toContain("domNode");
    expect(raw).not.toContain("unexpected");
    expect(raw).not.toContain("audioElement");
    expect(repository.load()).toEqual(sampleSave());
  });

  it("returns defensive copies instead of mutable parsed or in-memory objects", () => {
    const repository = new SaveRepository(new FakeStorage());
    const data = sampleSave();
    repository.save(data);

    data.story.chapters.dock.investigated.push("passage-ticket");
    const first = repository.load()!;
    first.mapView.x = 999;
    first.settings.subtitles = false;

    expect(repository.load()).toEqual(sampleSave());
  });

  it.each([
    ["damaged JSON", "{not-json"],
    ["an unknown version", JSON.stringify({ ...sampleSave(), schemaVersion: 99 })],
    ["an invalid story field", JSON.stringify({
      ...sampleSave(),
      story: { ...sampleSave().story, evidence: "not-an-array" },
    })],
  ])("backs up and safely resets %s", (_label, raw) => {
    const storage = new FakeStorage();
    storage.setItem(SAVE_KEY, raw);
    storage.setItem("another-course", "keep");
    const repository = new SaveRepository(storage);

    expect(repository.load()).toBeNull();
    expect(storage.getItem(BACKUP_KEY)).toBe(raw);
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(storage.getItem("another-course")).toBe("keep");
  });

  it("preserves the original save when its safety backup cannot be written", () => {
    const storage = new FakeStorage();
    storage.setItem(SAVE_KEY, "{broken");
    storage.failWrites = true;
    const repository = new SaveRepository(storage);

    expect(repository.load()).toBeNull();
    expect(storage.getItem(SAVE_KEY)).toBe("{broken");
    expect(repository.isPersistent).toBe(false);
  });
});

describe("SaveRepository v0 migration", () => {
  it("migrates a structurally valid v0 envelope", () => {
    const storage = new FakeStorage();
    const legacy = { ...sampleSave(), schemaVersion: 0 };
    storage.setItem(SAVE_KEY, JSON.stringify(legacy));

    expect(new SaveRepository(storage).load()).toEqual(sampleSave());
  });

  it("migrates verified fields from the original top-level v0 shape", () => {
    const storage = new FakeStorage();
    const current = sampleSave();
    const choices = { ...current.story.choices, route: "australia" };
    storage.setItem(SAVE_KEY, JSON.stringify({
      schemaVersion: 0,
      currentChapter: "dock",
      chapterStates: { dock: current.story.chapters.dock },
      evidence: current.story.evidence,
      choices,
      settings: current.settings,
      mapView: current.mapView,
      updatedAt: current.updatedAt,
    }));

    const migrated = new SaveRepository(storage).load();
    expect(migrated).toMatchObject({
      schemaVersion: 1,
      settings: current.settings,
      mapView: current.mapView,
      updatedAt: current.updatedAt,
      story: {
        view: "scene",
        currentChapter: "dock",
        chapters: { dock: current.story.chapters.dock },
        evidence: current.story.evidence,
        choices,
      },
    });
    expect(migrated?.story.chapters.ancestral).toEqual({ investigated: [], step: 0, complete: false });
  });

  it("backs up an unverifiable v0 save instead of trusting partial values", () => {
    const storage = new FakeStorage();
    const raw = JSON.stringify({ schemaVersion: 0, settings: { muted: "yes" } });
    storage.setItem(SAVE_KEY, raw);

    expect(new SaveRepository(storage).load()).toBeNull();
    expect(storage.getItem(BACKUP_KEY)).toBe(raw);
  });
});

describe("SaveRepository degradation and reset", () => {
  it("keeps a playable in-memory session when writes fail", () => {
    const storage = new FakeStorage();
    storage.failWrites = true;
    const repository = new SaveRepository(storage);
    const data = sampleSave();

    expect(repository.save(data)).toBe(false);
    expect(repository.isPersistent).toBe(false);
    expect(repository.load()).toEqual(data);
  });

  it("keeps the newest memory save ahead of an older persistent value after a write failure", () => {
    const storage = new FakeStorage();
    const oldData = { ...sampleSave(), mapView: { x: 0, y: 0, scale: 1 }, updatedAt: "old" };
    const newData = { ...sampleSave(), mapView: { x: 9, y: 4, scale: 2 }, updatedAt: "new" };
    storage.setItem(SAVE_KEY, JSON.stringify(oldData));
    const repository = new SaveRepository(storage);
    expect(repository.load()).toEqual(oldData);

    storage.failWrites = true;
    expect(repository.save(newData)).toBe(false);
    expect(repository.isPersistent).toBe(false);
    expect(repository.load()).toEqual(newData);

    storage.failWrites = false;
    expect(repository.save(newData)).toBe(true);
    expect(repository.isPersistent).toBe(true);
    expect(repository.load()).toEqual(newData);
    expect(new SaveRepository(storage).load()).toEqual(newData);
  });

  it("keeps the current in-memory session when reads fail", () => {
    const storage = new FakeStorage();
    const repository = new SaveRepository(storage);
    const data = sampleSave();
    repository.save(data);
    storage.failReads = true;

    expect(repository.load()).toEqual(data);
    expect(repository.isPersistent).toBe(false);
  });

  it("works without a storage backend and reports the degraded state", () => {
    const repository = new SaveRepository(null);
    const data = sampleSave();

    expect(repository.isPersistent).toBe(false);
    expect(repository.save(data)).toBe(false);
    expect(repository.load()).toEqual(data);
  });

  it("clears only this course's data and also clears the memory session", () => {
    const storage = new FakeStorage();
    const repository = new SaveRepository(storage);
    repository.save(sampleSave());
    storage.setItem("another-course", "keep");
    storage.setItem("user-preferences", "keep-too");

    repository.clear();

    expect(repository.load()).toBeNull();
    expect(storage.getItem(SAVE_KEY)).toBeNull();
    expect(storage.getItem("another-course")).toBe("keep");
    expect(storage.getItem("user-preferences")).toBe("keep-too");
  });

  it("clears memory even when persistent removal fails", () => {
    const storage = new FakeStorage();
    const repository = new SaveRepository(storage);
    repository.save(sampleSave());
    storage.failRemovals = true;

    expect(() => repository.clear()).not.toThrow();
    storage.failRemovals = false;
    expect(repository.load()).toBeNull();
    expect(repository.isPersistent).toBe(false);
  });
});
