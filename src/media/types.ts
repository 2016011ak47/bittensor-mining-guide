export interface MediaSettings {
  bgmEnabled: boolean;
  narrationEnabled: boolean;
  muted: boolean;
  subtitles: boolean;
  bgmVolume: number;
  narrationVolume: number;
  largeText: boolean;
}

export interface MediaStatus {
  audioAvailable: boolean;
  narrationActive: boolean;
  persistenceMessage?: string;
}

export interface MediaDirectorOptions {
  bgmSrc?: string;
  settings?: Partial<MediaSettings>;
  createAudio?: () => HTMLAudioElement;
  onStatusChange?: (status: Readonly<MediaStatus>) => void;
}
