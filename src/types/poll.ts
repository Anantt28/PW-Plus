export type SpeedProfile = "ultra-fast" | "balanced" | "accurate";

export type BridgeSource = "playwright" | "userscript" | "console" | "simulator";

export type SelectorPresetId = "pw-live" | "pw-app-web" | "generic-quiz" | "custom";

export interface SelectorConfig {
  presetId: SelectorPresetId;
  name: string;
  pollContainerSelector: string;
  questionSelector: string;
  optionSelector: string;
  submitButtonSelector: string;
  videoAreaSelector: string;
  captureScreenshotFallback: boolean;
  autoClickEnabled: boolean;
  clickDelayMs: number;
}

export interface SolvePollRequest {
  question?: string;
  options: string[];
  imageBase64?: string;
  imageMimeType?: string;
  speedProfile?: SpeedProfile;
  sessionId?: string;
  source?: BridgeSource;
  detectMs?: number;
}

export interface SolvePollResponse {
  id: string;
  timestamp: string;
  question: string;
  options: string[];
  optionIndex: number;
  optionLabel: string;
  confidence: number;
  reasoning: string;
  solveMs: number;
  detectMs: number;
  totalMs: number;
  modelUsed: string;
  source: BridgeSource;
  hadImage: boolean;
}

export interface AgentHeartbeat {
  sessionId: string;
  agentType: BridgeSource;
  pageTitle: string;
  pageUrl: string;
  browserInfo: string;
  lastSeenAt: string;
}

export interface SessionSnapshot {
  sessionId: string;
  heartbeat: AgentHeartbeat | null;
  history: SolvePollResponse[];
}
