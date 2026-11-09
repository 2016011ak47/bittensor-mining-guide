import type { SceneId } from "../game/content";

interface AudioState {
  musicEnabled: boolean;
  narrationEnabled: boolean;
  volume: number;
  started: boolean;
}

interface SceneMode {
  root: number;
  scale: number[];
  tempo: number;
  droneRatio: number;
  noiseColor: number;
  noiseVolume: number;
}

const MODES: Record<SceneId, SceneMode> = {
  intro: {
    root: 146.83,
    scale: [0, 2, 4, 7, 9, 12],
    tempo: 900,
    droneRatio: 0.5,
    noiseColor: 900,
    noiseVolume: 0.01,
  },
  ancestral: {
    root: 146.83,
    scale: [0, 2, 4, 7, 9, 12, 14],
    tempo: 840,
    droneRatio: 0.5,
    noiseColor: 760,
    noiseVolume: 0.008,
  },
  dock: {
    root: 174.61,
    scale: [0, 2, 4, 7, 9, 12, 15],
    tempo: 720,
    droneRatio: 0.75,
    noiseColor: 1250,
    noiseVolume: 0.035,
  },
  malaysia: {
    root: 130.81,
    scale: [0, 2, 3, 7, 9, 10, 12],
    tempo: 610,
    droneRatio: 0.5,
    noiseColor: 420,
    noiseVolume: 0.017,
  },
  australia: {
    root: 164.81,
    scale: [0, 2, 4, 7, 9, 12, 14],
    tempo: 930,
    droneRatio: 0.75,
    noiseColor: 680,
    noiseVolume: 0.025,
  },
  archive: {
    root: 196,
    scale: [0, 2, 4, 7, 9, 12, 14],
    tempo: 1120,
    droneRatio: 0.5,
    noiseColor: 310,
    noiseVolume: 0.006,
  },
  finale: {
    root: 220,
    scale: [0, 2, 7, 9, 12, 14, 19],
    tempo: 1080,
    droneRatio: 0.5,
    noiseColor: 520,
    noiseVolume: 0.016,
  },
};

export class AudioDirector {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private ambienceBus: GainNode | null = null;
  private droneOscillators: OscillatorNode[] = [];
  private noiseSource: AudioBufferSourceNode | null = null;
  private noiseFilter: BiquadFilterNode | null = null;
  private scheduler: ReturnType<typeof setInterval> | null = null;
  private currentScene: SceneId = "intro";
  private nextNoteAt = 0;
  private step = 0;
  private state: AudioState = {
    musicEnabled: true,
    narrationEnabled: false,
    volume: 0.34,
    started: false,
  };

  get values(): Readonly<AudioState> {
    return this.state;
  }

  async initialize(): Promise<void> {
    if (!this.context) {
      this.context = new AudioContext({ latencyHint: "interactive" });
      this.buildGraph();
    }

    if (this.context.state === "suspended") {
      await this.context.resume();
    }

    if (!this.state.started) {
      this.state.started = true;
      this.master?.gain.setTargetAtTime(
        this.state.musicEnabled ? this.state.volume : 0,
        this.context.currentTime,
        0.35,
      );
      this.startDrone();
      this.startScheduler();
    }
  }

  setScene(scene: SceneId): void {
    if (scene === this.currentScene) {
      return;
    }
    this.currentScene = scene;
    this.step = 0;
    this.updateDrone();
    this.updateNoise();
    if (this.context) {
      this.nextNoteAt = this.context.currentTime + 0.35;
    }
  }

  setMusicEnabled(enabled: boolean): void {
    this.state.musicEnabled = enabled;
    if (!this.context || !this.master) {
      return;
    }
    const target = enabled ? this.state.volume : 0;
    this.master.gain.cancelScheduledValues(this.context.currentTime);
    this.master.gain.setTargetAtTime(target, this.context.currentTime, 0.22);
  }

  setNarrationEnabled(enabled: boolean): void {
    this.state.narrationEnabled = enabled;
    if (!enabled && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  setVolume(volume: number): void {
    this.state.volume = THREE_CLAMP(volume, 0, 1);
    if (!this.context || !this.master) {
      return;
    }
    const target = this.state.musicEnabled ? this.state.volume : 0;
    this.master.gain.setTargetAtTime(target, this.context.currentTime, 0.15);
  }

  speak(text: string): void {
    if (
      !this.state.narrationEnabled ||
      !("speechSynthesis" in window) ||
      !text.trim()
    ) {
      return;
    }

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = "zh-CN";
    utterance.rate = 0.9;
    utterance.pitch = 0.92;
    utterance.volume = 0.82;

    const voices = window.speechSynthesis.getVoices();
    const chineseVoice = voices.find(
      (voice) =>
        voice.lang.toLowerCase().startsWith("zh") &&
        /Xiaoxiao|Yunxi|Ting|Chinese|中文|普通话/i.test(voice.name),
    );
    if (chineseVoice) {
      utterance.voice = chineseVoice;
    }

    this.duckMusic(0.32, 0.5);
    utterance.onend = () => this.duckMusic(1, 0.7);
    utterance.onerror = () => this.duckMusic(1, 0.7);
    window.speechSynthesis.speak(utterance);
  }

  dispose(): void {
    if (this.scheduler) {
      clearInterval(this.scheduler);
      this.scheduler = null;
    }
    if ("speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
    this.droneOscillators.forEach((oscillator) => oscillator.stop());
    this.noiseSource?.stop();
    void this.context?.close();
    this.context = null;
  }

  private buildGraph(): void {
    if (!this.context) {
      return;
    }

    this.master = this.context.createGain();
    this.master.gain.value = 0;
    this.master.connect(this.context.destination);

    this.musicBus = this.context.createGain();
    this.musicBus.gain.value = 0.76;
    this.musicBus.connect(this.master);

    this.ambienceBus = this.context.createGain();
    this.ambienceBus.gain.value = 0.9;
    this.ambienceBus.connect(this.master);

    const delay = this.context.createDelay(1.2);
    delay.delayTime.value = 0.31;
    const feedback = this.context.createGain();
    feedback.gain.value = 0.24;
    const delayTone = this.context.createBiquadFilter();
    delayTone.type = "lowpass";
    delayTone.frequency.value = 1800;
    delay.connect(delayTone);
    delayTone.connect(feedback);
    feedback.connect(delay);
    delayTone.connect(this.musicBus);
    this.musicBus.connect(delay);

    this.buildNoise();
  }

  private buildNoise(): void {
    if (!this.context || !this.ambienceBus) {
      return;
    }
    const seconds = 3;
    const buffer = this.context.createBuffer(
      1,
      this.context.sampleRate * seconds,
      this.context.sampleRate,
    );
    const data = buffer.getChannelData(0);
    let brown = 0;
    for (let i = 0; i < data.length; i += 1) {
      const white = Math.random() * 2 - 1;
      brown = (brown + 0.018 * white) / 1.018;
      data[i] = brown * 3.5;
    }

    this.noiseFilter = this.context.createBiquadFilter();
    this.noiseFilter.type = "bandpass";
    this.noiseFilter.Q.value = 0.55;
    this.noiseSource = this.context.createBufferSource();
    this.noiseSource.buffer = buffer;
    this.noiseSource.loop = true;
    const gain = this.context.createGain();
    gain.gain.value = 1;
    this.noiseSource.connect(this.noiseFilter);
    this.noiseFilter.connect(gain);
    gain.connect(this.ambienceBus);
    this.noiseSource.start();
    this.updateNoise();
  }

  private startDrone(): void {
    if (!this.context || !this.musicBus || this.droneOscillators.length > 0) {
      return;
    }
    const mode = MODES[this.currentScene];
    const frequencies = [mode.root * mode.droneRatio, mode.root * 1.5];
    frequencies.forEach((frequency, index) => {
      if (!this.context || !this.musicBus) {
        return;
      }
      const oscillator = this.context.createOscillator();
      const gain = this.context.createGain();
      const filter = this.context.createBiquadFilter();
      oscillator.type = index === 0 ? "sine" : "triangle";
      oscillator.frequency.value = frequency;
      filter.type = "lowpass";
      filter.frequency.value = 420;
      gain.gain.value = index === 0 ? 0.06 : 0.018;
      oscillator.connect(filter);
      filter.connect(gain);
      gain.connect(this.musicBus);
      oscillator.start();
      this.droneOscillators.push(oscillator);
    });
  }

  private updateDrone(): void {
    if (!this.context) {
      return;
    }
    const mode = MODES[this.currentScene];
    const frequencies = [mode.root * mode.droneRatio, mode.root * 1.5];
    this.droneOscillators.forEach((oscillator, index) => {
      oscillator.frequency.setTargetAtTime(
        frequencies[index] ?? frequencies[0],
        this.context!.currentTime,
        1.2,
      );
    });
  }

  private updateNoise(): void {
    if (!this.context || !this.noiseFilter) {
      return;
    }
    const mode = MODES[this.currentScene];
    this.noiseFilter.frequency.setTargetAtTime(
      mode.noiseColor,
      this.context.currentTime,
      1.4,
    );
    if (this.ambienceBus) {
      this.ambienceBus.gain.setTargetAtTime(
        mode.noiseVolume,
        this.context.currentTime,
        1.4,
      );
    }
  }

  private startScheduler(): void {
    if (this.scheduler) {
      return;
    }
    this.nextNoteAt = (this.context?.currentTime ?? 0) + 0.5;
    this.scheduler = setInterval(() => this.scheduleAhead(), 180);
  }

  private scheduleAhead(): void {
    if (!this.context || this.context.state !== "running") {
      return;
    }
    const mode = MODES[this.currentScene];
    while (this.nextNoteAt < this.context.currentTime + 0.9) {
      if (this.step % 7 !== 3 && this.step % 11 !== 6) {
        const degree = mode.scale[this.step % mode.scale.length];
        const frequency = mode.root * 2 ** (degree / 12);
        this.pluck(frequency, this.nextNoteAt, this.step % 5 === 0);
      }
      if (
        (this.currentScene === "malaysia" && this.step % 4 === 2) ||
        (this.currentScene === "dock" && this.step % 6 === 4)
      ) {
        this.percussion(this.nextNoteAt);
      }
      this.nextNoteAt += mode.tempo / 1000;
      this.step += 1;
    }
  }

  private pluck(frequency: number, when: number, accent: boolean): void {
    if (!this.context || !this.musicBus) {
      return;
    }
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const filter = this.context.createBiquadFilter();
    oscillator.type = accent ? "triangle" : "sine";
    oscillator.frequency.setValueAtTime(frequency, when);
    filter.type = "lowpass";
    filter.frequency.setValueAtTime(2200, when);
    filter.frequency.exponentialRampToValueAtTime(480, when + 1.8);
    gain.gain.setValueAtTime(0.0001, when);
    gain.gain.exponentialRampToValueAtTime(accent ? 0.075 : 0.038, when + 0.018);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + (accent ? 2.5 : 1.7));
    oscillator.connect(filter);
    filter.connect(gain);
    gain.connect(this.musicBus);
    oscillator.start(when);
    oscillator.stop(when + 2.7);
  }

  private percussion(when: number): void {
    if (!this.context || !this.musicBus) {
      return;
    }
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, when);
    oscillator.frequency.exponentialRampToValueAtTime(260, when + 0.14);
    gain.gain.setValueAtTime(0.035, when);
    gain.gain.exponentialRampToValueAtTime(0.0001, when + 0.22);
    oscillator.connect(gain);
    gain.connect(this.musicBus);
    oscillator.start(when);
    oscillator.stop(when + 0.24);
  }

  private duckMusic(target: number, seconds: number): void {
    if (!this.context || !this.musicBus) {
      return;
    }
    this.musicBus.gain.cancelScheduledValues(this.context.currentTime);
    this.musicBus.gain.setTargetAtTime(target, this.context.currentTime, seconds);
  }
}

function THREE_CLAMP(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}
