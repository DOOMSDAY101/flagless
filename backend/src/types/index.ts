// Types shared across the backend.

export type ChangeKind = 'everyone' | 'test' | 'audience';
export type ChangeAction = 'text' | 'color' | 'hide' | 'show' | 'banner';
export type ChangeStatus = 'running' | 'paused' | 'completed';
export type Variant = 'A' | 'B';
export type EventType = 'exposure' | 'goal';

export interface Audience {
  device?: 'mobile' | 'desktop';
  visitor?: 'new' | 'returning';
  language?: string;
}

// Extra settings for an action: color {prop}, banner {link, bg, color}.
export interface ActionOptions {
  prop?: string;
  link?: string;
  bg?: string;
  color?: string;
  [key: string]: unknown;
}

// Facts the snippet sends about a visitor. Also sent to Flagsmith as traits.
export interface Traits {
  device?: string;
  visitor?: string;
  language?: string;
}

// What is stored in a Flagsmith flag value.
export interface FlagInstruction {
  variant: Variant;
  action?: ChangeAction;
  target?: string | null;
  value?: string | null;
  options?: ActionOptions;
}

// What the snippet receives for one change.
export interface EvaluatedInstruction {
  changeId: string;
  variant: Variant;
  apply: boolean;
  testing: boolean;
  action: ChangeAction;
  target: string | null;
  value: string | null;
  options: ActionOptions;
  fallbackText: string | null;
  goalSelector: string | null;
}

export interface EvaluationResult {
  engine: 'flagsmith' | 'flagsmith-error';
  instructions: EvaluatedInstruction[];
}

export interface ArmResults {
  visitors: number;
  conversions: number;
  rate: number;
}

export type Verdict = 'collecting' | 'b_wins' | 'a_wins' | 'unclear';

// Results are counted by Flagsmith. Until it has numbers, results are null.
export type ResultsSource = 'flagsmith';

export interface Results {
  source: ResultsSource;
  A: ArmResults;
  B: ArmResults;
  totalVisitors: number;
  probabilityBBetter: number;
  verdict: Verdict;
}

export type ReleaseAction = 'created' | 'edited' | 'paused' | 'resumed' | 'rolled_out' | 'restored' | 'deleted';
export type ReleaseSource = 'dashboard' | 'editor';

export interface ChangeSnapshot {
  name: string;
  kind: ChangeKind;
  action: ChangeAction;
  target: string | null;
  value: string | null;
  options: ActionOptions;
  audience: Audience;
  splitPercent: number;
  goalSelector: string | null;
  status: ChangeStatus;
  winner: Variant | null;
}

export interface SiteDTO {
  id: string;
  name: string;
  url: string;
  siteKey: string;
  verified: boolean;
  lastSeenAt: Date | null;
  createdAt: Date;
  snippet: string;
  changeCount?: number;
}

export interface FlagsmithIds {
  flagsmithFeatureId: number;
  flagsmithOptionId: number | null;
  flagsmithFeatureName: string;
  flagsmithSegmentId: number | null;
  flagsmithExperimentId: number | null;
}
