export type ChapterId = "core" | "subnet" | "miner" | "validation" | "emission" | "archive" | "finale";
export type TopView = "intro" | "map" | "scene" | "finale";
export type RouteId = "miner" | "validation";
export type EvidenceKind = "source" | "context" | "inference";

export interface ViewAngle {
  yaw: number;
  pitch: number;
  hfov: number;
}

export interface AssetRef {
  src: string;
  kind: "image" | "audio";
  provenanceId: string;
}

export interface ChapterDefinition {
  id: ChapterId;
  title: string;
  eyebrow: string;
  period: string;
  narration: string;
  prompt: string;
  mapNodeId: string;
  panoramaAsset: string;
  previewAsset: string;
  narrationAsset?: string;
  initialView: ViewAngle;
  hotspotIds: string[];
  completion: {
    type: "investigate" | "sequence" | "route" | "occupation" | "classify" | "read";
    required: string[];
  };
}

export interface MapNodeDefinition {
  id: string;
  chapterId?: ChapterId;
  title: string;
  period: string;
  x: number;
  y: number;
  previewText: string;
  evidenceStatus: string;
}

export interface RouteDefinition {
  id: string;
  fromNode: string;
  toNode: string;
  lineStyle: "solid" | "dashed";
  evidenceStatus: EvidenceKind;
  sourceIds: string[];
}

export interface HotspotDefinition {
  id: string;
  chapterId: ChapterId;
  yaw: number;
  pitch: number;
  label: string;
  icon: "scroll" | "home" | "ship" | "pickaxe" | "landmark" | "file";
  evidenceId: string;
}

export interface EvidenceDefinition {
  id: string;
  title: string;
  summary: string;
  detail: string;
  kind: EvidenceKind;
  verificationNote?: string;
  classificationRationale?: string;
  sourceIds: string[];
  personNames: string[];
}

export interface SourceDefinition {
  id: string;
  short: string;
  title: string;
  publisher: string;
  date: string;
  url: string;
  note: string;
}

export interface OccupationDefinition {
  id: string;
  title: string;
  description: string;
  outcome: string;
  sourceIds: string[];
}

export interface ChapterProgress {
  investigated: string[];
  step: number;
  complete: boolean;
  view?: ViewAngle;
}

export interface StoryState {
  view: TopView;
  currentChapter: ChapterId | null;
  selectedNode: string | null;
  chapters: Record<ChapterId, ChapterProgress>;
  evidence: string[];
  route: RouteId | null;
  completedRoutes: RouteId[];
  choices: Record<string, string>;
  categories: Record<string, EvidenceKind>;
  order: string[];
}

export type StoryAction =
  | { type: "START" }
  | { type: "SELECT_NODE"; nodeId: string }
  | { type: "ENTER_CHAPTER"; chapterId: ChapterId }
  | { type: "INVESTIGATE"; hotspotId: string }
  | { type: "SEQUENCE"; hotspotId: string }
  | { type: "CHOOSE_ROUTE"; route: RouteId }
  | { type: "CHOOSE_OCCUPATION"; route: RouteId; occupationId: string }
  | { type: "CATEGORIZE"; evidenceId: string; category: EvidenceKind }
  | { type: "SET_VIEW"; chapterId: ChapterId; view: ViewAngle }
  | { type: "RETURN_MAP" }
  | { type: "SHOW_FINALE" }
  | { type: "RESET" };
