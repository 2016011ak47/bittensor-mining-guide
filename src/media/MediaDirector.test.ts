import { afterEach, describe, expect, it, vi } from "vitest";
import { getChapter } from "../content";
import { MediaDirector } from "./MediaDirector";
import type { MediaSettings } from "./types";

class FakeAudio {
  src = "";
  volume = 1;
  loop = false;
  preload = "";
  paused = true;
  currentTime = 0;
  playCalls = 0;
  pauseCalls = 0;
  playError: Error | null = null;
  private listeners = new Map<string, Set<() => void>>();

  play(): Promise<void> {
    this.playCalls += 1;
    if (this.playError) return Promise.reject(this.playError);
    this.paused = false;
    return Promise.resolve();
  }

  pause(): void {
    this.pauseCalls += 1;
    this.paused = true;
  }

  addEventListener(type: string, listener: () => void): void {
    const listeners = this.listeners.get(type) ?? new Set<() => void>();
    listeners.add(listener);
    this.listeners.set(type, listeners);
  }

  removeEventListener(type: string, listener: () => void): void {
    this.listeners.get(type)?.delete(listener);
  }

  dispatch(type: string): void {
    this.listeners.get(type)?.forEach((listener) => listener());
  }

  removeAttribute(name: string): void {
    if (name === "src") this.src = "";
  }
}

function createDirector(settings?: Partial<MediaSettings>) {
  const elements: FakeAudio[] = [];
  const director = new MediaDirector({
    bgmSrc: "assets/audio/bgm/songkou-sample.mp3",
    settings: { narrationEnabled: true, ...settings },
    createAudio: () => {
      const element = new FakeAudio();
      elements.push(element);
      return element as unknown as HTMLAudioElement;
    },
  });
  return { director, elements, bgm: elements[0], narration: elements[1] };
}

function dockWithNarration(asset = "assets/audio/narration/dock.mp3") {
  return { ...getChapter("dock")!, narrationAsset: asset };
}

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("MediaDirector autoplay and local assets", () => {
  it("does not play before unlock, then starts the local BGM and queued narration", async () => {
    const { director, bgm, narration } = createDirector();
    director.setChapter(dockWithNarration());

    expect(bgm.playCalls).toBe(0);
    expect(narration.playCalls).toBe(0);
    expect(director.subtitle).toBe(getChapter("dock")!.narration);

    await director.unlock();

    expect(bgm.src).toBe("assets/audio/bgm/songkou-sample.mp3");
    expect(bgm.loop).toBe(true);
    expect(bgm.playCalls).toBe(1);
    expect(narration.src).toBe("assets/audio/narration/dock.mp3");
    expect(narration.playCalls).toBe(1);
  });

  it("does not turn missing narration into a fake subtitle and never uses browser speech", async () => {
    const speak = vi.fn();
    vi.stubGlobal("speechSynthesis", { speak });
    const { director, narration } = createDirector();
    await director.unlock();

    director.setChapter(getChapter("dock")!);
    await director.playNarration(undefined, getChapter("dock")!.narration);

    expect(director.subtitle).toBe("");
    expect(director.status.audioAvailable).toBe(true);
    expect(narration.playCalls).toBe(0);
    expect(speak).not.toHaveBeenCalled();
  });
});

describe("MediaDirector settings", () => {
  it("reads restored settings and applies independent volumes, mute and subtitle visibility", async () => {
    const { director, bgm, narration } = createDirector({
      bgmVolume: 0.4,
      narrationVolume: 0.7,
      subtitles: false,
      largeText: true,
    });
    director.setChapter(dockWithNarration());
    await director.unlock();

    expect(director.settings).toMatchObject({
      bgmEnabled: true,
      narrationEnabled: true,
      muted: false,
      subtitles: false,
      bgmVolume: 0.4,
      narrationVolume: 0.7,
      largeText: true,
    });
    expect(bgm.volume).toBeCloseTo(0.4 * 0.35);
    expect(narration.volume).toBeCloseTo(0.7);
    expect(director.subtitle).toBe(getChapter("dock")!.narration);

    director.setSettings({ muted: true });
    expect(bgm.volume).toBe(0);
    expect(narration.volume).toBe(0);

    director.setSettings({ muted: false, bgmEnabled: false, narrationVolume: 0.25 });
    expect(bgm.volume).toBe(0);
    expect(bgm.paused).toBe(true);
    expect(narration.volume).toBeCloseTo(0.25);
    expect(director.settings.subtitles).toBe(false);
  });

  it("stops narration when disabled without clearing its subtitle", async () => {
    const { director, narration } = createDirector();
    director.setChapter(dockWithNarration());
    await director.unlock();

    director.setSettings({ narrationEnabled: false });

    expect(narration.paused).toBe(true);
    expect(director.subtitle).toBe(getChapter("dock")!.narration);
  });
});

describe("MediaDirector chapter transitions", () => {
  it("does not replay or overlap media when the same chapter is rendered again", async () => {
    const { director, bgm, narration } = createDirector();
    const chapter = dockWithNarration();
    director.setChapter(chapter);
    await director.unlock();
    const narrationPauses = narration.pauseCalls;

    director.setChapter({ ...chapter });

    expect(bgm.playCalls).toBe(1);
    expect(narration.playCalls).toBe(1);
    expect(narration.pauseCalls).toBe(narrationPauses);
  });

  it("stops old narration, ducks new narration and briefly fades BGM on chapter changes", async () => {
    vi.useFakeTimers();
    const { director, bgm, narration } = createDirector();
    director.setChapter(dockWithNarration("dock.mp3"));
    await director.unlock();
    const next = { ...getChapter("malaysia")!, narrationAsset: "malaysia.mp3" };

    director.setChapter(next);

    expect(narration.pauseCalls).toBeGreaterThan(0);
    expect(narration.src).toBe("malaysia.mp3");
    expect(narration.playCalls).toBe(2);
    expect(director.subtitle).toBe(next.narration);
    vi.advanceTimersByTime(80);
    expect(bgm.volume).toBe(0);
    vi.advanceTimersByTime(80);
    expect(bgm.volume).toBeCloseTo(0.6 * 0.35);
  });

  it("restores BGM volume when narration ends or is stopped", async () => {
    const { director, bgm, narration } = createDirector();
    director.setChapter(dockWithNarration());
    await director.unlock();
    expect(bgm.volume).toBeCloseTo(0.6 * 0.35);
    expect(director.status.narrationActive).toBe(true);

    narration.dispatch("ended");
    expect(bgm.volume).toBeCloseTo(0.6);
    expect(director.status.narrationActive).toBe(false);

    await director.playNarration("dock.mp3", "完整字幕");
    expect(bgm.volume).toBeCloseTo(0.6 * 0.35);
    expect(director.status.narrationActive).toBe(true);
    director.stopNarration();
    expect(bgm.volume).toBeCloseTo(0.6);
    expect(director.status.narrationActive).toBe(false);
    expect(director.subtitle).toBe("完整字幕");
  });
});

describe("MediaDirector status notifications", () => {
  it("notifies the shell when narration starts and ends", async () => {
    const statuses: boolean[] = [];
    const elements: FakeAudio[] = [];
    const director = new MediaDirector({
      settings: { narrationEnabled: true },
      onStatusChange: (status) => statuses.push(status.narrationActive),
      createAudio: () => {
        const element = new FakeAudio();
        elements.push(element);
        return element as unknown as HTMLAudioElement;
      },
    });
    const narration = elements[1];
    director.setChapter(dockWithNarration());
    await director.unlock();
    narration.dispatch("ended");

    expect(statuses).toContain(true);
    expect(statuses.at(-1)).toBe(false);
  });
});

describe("MediaDirector degradation and cleanup", () => {
  it("reports rejected playback while retaining subtitles and resolving normally", async () => {
    const { director, bgm, narration } = createDirector();
    bgm.playError = new Error("NotAllowedError");
    narration.playError = new Error("NotSupportedError");
    director.setChapter(dockWithNarration());

    await expect(director.unlock()).resolves.toBeUndefined();

    expect(director.status.audioAvailable).toBe(false);
    expect(director.subtitle).toBe(getChapter("dock")!.narration);
    expect(director.settings.narrationEnabled).toBe(true);
  });

  it("keeps subtitles available when a later narration request fails", async () => {
    const { director, narration } = createDirector();
    await director.unlock();
    narration.playError = new Error("Decode failed");

    await expect(director.playNarration("broken.mp3", "音频缺失时的完整剧情字幕")).resolves.toBeUndefined();

    expect(director.status.audioAvailable).toBe(false);
    expect(director.subtitle).toBe("音频缺失时的完整剧情字幕");
  });

  it("disposes both audio elements and ignores later playback requests", async () => {
    const { director, bgm, narration } = createDirector();
    director.setChapter(dockWithNarration());
    await director.unlock();

    director.dispose();
    director.setChapter({ ...getChapter("finale")!, narrationAsset: "finale.mp3" });
    await director.unlock();

    expect(bgm.paused).toBe(true);
    expect(narration.paused).toBe(true);
    expect(bgm.src).toBe("");
    expect(narration.src).toBe("");
    expect(bgm.playCalls).toBe(1);
    expect(narration.playCalls).toBe(1);
  });
});
