// Shapes returned by the Flagless API. Kept in sync by hand with backend/src/types.

export type ChangeKind = 'everyone' | 'test' | 'audience';
export type ChangeAction = 'text' | 'color' | 'hide' | 'show' | 'banner';
export type ChangeStatus = 'running' | 'paused' | 'completed';
export type Variant = 'A' | 'B';
export type Verdict = 'collecting' | 'b_wins' | 'a_wins' | 'unclear';

export interface User {
  id: string;
  email: string;
  name: string | null;
}

export interface Site {
  id: string;
  name: string;
  url: string;
  siteKey: string;
  verified: boolean;
  lastSeenAt: string | null;
  createdAt: string;
  snippet: string;
  changeCount?: number;
}

export interface Audience {
  device?: 'mobile' | 'desktop';
  visitor?: 'new' | 'returning';
  language?: string;
}

export interface ActionOptions {
  prop?: string;
  link?: string;
  bg?: string;
  color?: string;
}

export interface ArmResults {
  visitors: number;
  conversions: number;
  rate: number;
}

export type ResultsSource = 'flagsmith';

export interface Results {
  source: ResultsSource;
  A: ArmResults;
  B: ArmResults;
  totalVisitors: number;
  probabilityBBetter: number;
  verdict: Verdict;
}

export interface Change {
  id: string;
  siteId: string;
  name: string;
  kind: ChangeKind;
  action: ChangeAction;
  target: string | null;
  value: string | null;
  options: ActionOptions;
  audience: Audience;
  splitPercent: number;
  goalSelector: string | null;
  fallbackText: string | null;
  status: ChangeStatus;
  winner: Variant | null;
  syncError: string | null;
  createdAt: string;
  results: Results | null;
}

// Body for creating a change (dashboard form or API).
export interface ChangeInput {
  name: string;
  kind: ChangeKind;
  action: ChangeAction;
  target: string | null;
  value: string | null;
  options: ActionOptions;
  audience: Audience;
  splitPercent: number;
  goalSelector: string | null;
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

export interface Release {
  id: string;
  siteId: string;
  changeId: string;
  changeName: string;
  action: ReleaseAction;
  source: ReleaseSource;
  note: string | null;
  before: ChangeSnapshot | null;
  after: ChangeSnapshot | null;
  createdAt: string;
  actor: { id: string; email: string } | null;
}

