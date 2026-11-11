import type { ChapterDefinition } from "../content";
import sampleBgmSrc from "../../assets/audio/bgm/songkou-sample.mp3?url";
import type { MediaDirectorOptions, MediaSettings, MediaStatus } from "./types";

export const DEFAULT_MEDIA_SETTINGS: Readonly<MediaSettings> = Object.freeze({
  bgmEnabled: true,
  narrationEnabled: false,
  muted: false,
  subtitles: true,
  bgmVolume: 0.6,
  narrationVolume: 0.8,
  largeText: false,
});

const NARRATION_DUCK_RATIO = 0.35;
const FADE_INTERVAL_MS = 40;
const FADE_STEPS = 4;

export class MediaDirector {
  private readonly bgm: HTMLAudioElement | null;
  private readonly narration: HTMLAudioElement | null;
  private readonly onStatusChange?: (status: Readonly<MediaStatus>) => void;
  private settingsState: MediaSettings;
  private statusState: MediaStatus;
  private subtitleText = "";
  private currentChapterId: string | null = null;
  private currentNarrationAsset: string | undefined;
  private unlocked = false;
  private disposed = false;
  private narrationRequested = false;
  private narrationGeneration = 0;
  private narrationDucking = false;
  private bgmFade = 1;
  private fadeTimer: ReturnType<typeof setInterval> | null = null;

  constructor(options: MediaDirectorOptions = {}) {
    this.settingsState = normalizeSettings({ ...DEFAULT_MEDIA_SETTINGS, ...options.settings });
    const createAudio = options.createAudio ?? (() => new Audio());
    let bgm: HTMLAudioElement | null = null;
    let narration: HTMLAudioElement | null = null;
    try {
      bgm = createAudio();
      narration = createAudio();
    } catch {
      bgm = null;
      narration = null;
    }
    this.bgm = bgm;
    this.narration = narration;
    this.onStatusChange = options.onStatusChange;
    this.statusState = {
      audioAvailable: Boolean(bgm && narration),
      narrationActive: false,
    };

    if (this.bgm) {
      this.bgm.src = options.bgmSrc ?? sampleBgmSrc;
      this.bgm.loop = true;
      this.bgm.preload = "auto";
    }
    if (this.narration) {
      this.narration.preload = "auto";
      this.narration.addEventListener("ended", this.onNarrationEnded);
      this.narration.addEventListener("error", this.onNarrationError);
    }
    this.applyVolumes();
  }

  get settings(): Readonly<MediaSettings> {
    return { ...this.settingsState };
  }

  get status(): Readonly<MediaStatus> {
    return { ...this.statusState };
  }

  get subtitle(): string {
    return this.subtitleText;
  }

  async unlock(): Promise<void> {
    if (this.disposed) return;
    this.unlocked = true;
    this.updateStatus({ audioAvailable: Boolean(this.bgm && this.narration) });
    await this.startBgm();
    if (this.narrationRequested && this.currentNarrationAsset && this.settingsState.narrationEnabled) {
      await this.startNarration(this.narrationGeneration);
    }
  }

  setChapter(chapter: ChapterDefinition): void {
    if (this.disposed || chapter.id === this.currentChapterId) return;
    const changingChapter = this.currentChapterId !== null;
    this.currentChapterId = chapter.id;
    if (changingChapter) this.transitionBgm();
    void this.playNarration(chapter.narrationAsset, chapter.narration);
  }

  setSettings(settings: Partial<MediaSettings>): void {
    if (this.disposed) return;
    const narrationWasEnabled = this.settingsState.narrationEnabled;
    this.settingsState = normalizeSettings({ ...this.settingsState, ...settings });
    this.applyVolumes();
    if (!this.unlocked) return;

    if (this.settingsState.bgmEnabled) {
      void this.startBgm();
    } else {
      this.bgm?.pause();
    }

    if (!this.settingsState.narrationEnabled && narrationWasEnabled) {
      this.stopNarration();
    } else if (this.settingsState.narrationEnabled && !narrationWasEnabled && this.currentNarrationAsset) {
      void this.playNarration(this.currentNarrationAsset, this.subtitleText);
    }
  }

  async playNarration(asset: string | undefined, subtitle: string): Promise<void> {
    if (this.disposed) return;
    this.haltNarration();
    this.currentNarrationAsset = asset;
    this.subtitleText = asset ? subtitle : "";
    this.narrationRequested = Boolean(asset) && this.settingsState.narrationEnabled;
    if (!asset || !this.settingsState.narrationEnabled || !this.unlocked) return;
    await this.startNarration(this.narrationGeneration);
  }

  stopNarration(): void {
    this.haltNarration();
  }

  dispose(): void {
    if (this.disposed) return;
    this.haltNarration();
    this.disposed = true;
    this.unlocked = false;
    this.clearFade();
    this.bgm?.pause();
    if (this.narration) {
      this.narration.removeEventListener("ended", this.onNarrationEnded);
      this.narration.removeEventListener("error", this.onNarrationError);
      this.narration.removeAttribute("src");
    }
    this.bgm?.removeAttribute("src");
  }

  private async startBgm(): Promise<void> {
    if (!this.bgm || !this.unlocked || this.disposed || !this.settingsState.bgmEnabled || !this.bgm.paused) return;
    this.applyVolumes();
    try {
      await this.bgm.play();
    } catch {
      if (!this.disposed) this.updateStatus({ audioAvailable: false });
    }
  }

  private async startNarration(generation: number): Promise<void> {
    const asset = this.currentNarrationAsset;
    if (
      !this.narration
      || !asset
      || !this.unlocked
      || this.disposed
      || !this.settingsState.narrationEnabled
      || !this.narration.paused
    ) return;

    if (this.narration.src !== asset) this.narration.src = asset;
    this.narration.currentTime = 0;
    this.narrationRequested = true;
    this.narrationDucking = true;
    this.applyVolumes();
    try {
      await this.narration.play();
      if (generation !== this.narrationGeneration || this.disposed) return;
      this.updateStatus({ narrationActive: true });
    } catch {
      if (generation !== this.narrationGeneration || this.disposed) return;
      this.narrationRequested = false;
      this.narrationDucking = false;
      this.updateStatus({ audioAvailable: false, narrationActive: false });
      this.applyVolumes();
    }
  }

  private haltNarration(): void {
    this.narrationGeneration += 1;
    this.narrationRequested = false;
    this.narrationDucking = false;
    if (this.narration) {
      this.narration.pause();
      try {
        this.narration.currentTime = 0;
      } catch {
        // An unloaded audio element may reject seeks; stopping playback is sufficient.
      }
    }
    this.applyVolumes();
    this.updateStatus({ narrationActive: false });
  }

  private transitionBgm(): void {
    this.clearFade();
    if (!this.unlocked || !this.settingsState.bgmEnabled || !this.bgm) return;
    let step = 0;
    this.fadeTimer = setInterval(() => {
      step += 1;
      this.bgmFade = step <= FADE_STEPS / 2
        ? 1 - step / (FADE_STEPS / 2)
        : (step - FADE_STEPS / 2) / (FADE_STEPS / 2);
      this.applyVolumes();
      if (step === FADE_STEPS) this.clearFade();
    }, FADE_INTERVAL_MS);
  }

  private clearFade(): void {
    if (this.fadeTimer) clearInterval(this.fadeTimer);
    this.fadeTimer = null;
    if (this.disposed) this.bgmFade = 1;
  }

  private applyVolumes(): void {
    if (this.bgm) {
      const audible = this.settingsState.bgmEnabled && !this.settingsState.muted;
      const duck = this.narrationDucking ? NARRATION_DUCK_RATIO : 1;
      this.bgm.volume = audible ? this.settingsState.bgmVolume * duck * this.bgmFade : 0;
    }
    if (this.narration) {
      const audible = this.settingsState.narrationEnabled && !this.settingsState.muted;
      this.narration.volume = audible ? this.settingsState.narrationVolume : 0;
    }
  }

  private readonly onNarrationEnded = (): void => {
    if (this.disposed) return;
    this.narrationRequested = false;
    this.narrationDucking = false;
    this.applyVolumes();
    this.updateStatus({ narrationActive: false });
  };

  private readonly onNarrationError = (): void => {
    if (this.disposed) return;
    this.narrationRequested = false;
    this.narrationDucking = false;
    this.updateStatus({ audioAvailable: false, narrationActive: false });
    this.applyVolumes();
  };

  private updateStatus(patch: Partial<MediaStatus>): void {
    this.statusState = { ...this.statusState, ...patch };
    this.onStatusChange?.({ ...this.statusState });
  }
}

function normalizeSettings(settings: MediaSettings): MediaSettings {
  return {
    ...settings,
    bgmVolume: clampVolume(settings.bgmVolume),
    narrationVolume: clampVolume(settings.narrationVolume),
  };
}

function clampVolume(volume: number): number {
  return Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : 0;
}
