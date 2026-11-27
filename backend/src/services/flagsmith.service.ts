// All Flagsmith calls live here.
//
// IMPORTANT: the Admin API request shapes below follow Flagsmith's public API as
// documented at the time of writing. Check them against YOUR instance's Swagger
// page (usually <FLAGSMITH_API_URL>/api/v1/docs/) and adjust if your version differs.
// See docs/FLAGSMITH_SETUP.md.
import env from '../config/env';
import type { Change } from '../models/change.model';
import type { Site } from '../models/site.model';
import type { Audience, FlagsmithIds, Traits, Variant } from '../types';
import { AppError } from '../utils/errors';
import { buildInstruction, featureName, hasAudience } from '../utils/instruction';

const cfg = env.flagsmith;
const base = (): string => `${cfg.apiUrl}/api/v1`;

// Variant keys Flagsmith uses to attribute exposures to a version. Control's key
// is reserved; the treatment key is ours and must match the mv-option's key.
const CONTROL_KEY = 'control';
const VARIANT_B_KEY = 'variant_b';
// The event a "what counts as a win" metric is built from, and the reserved
// exposure event Flagsmith expects.
const GOAL_EVENT = 'flagless_goal';
const EXPOSURE_EVENT = '$flag_exposure';
const METRIC_NAME = 'Flagless: goal reached';

// The value Flagsmith matches an exposure against. Must be the variant key.
export function variantKey(variant: Variant): string {
  return variant === 'A' ? CONTROL_KEY : VARIANT_B_KEY;
}

export const experimentEvents = { exposure: EXPOSURE_EVENT, goal: GOAL_EVENT };

interface FlagsmithFeature {
  id: number;
}
interface FlagsmithMvOption {
  id: number;
}
interface MultivariateStateValue {
  id?: number;
  multivariate_feature_option: number;
  percentage_allocation: number;
}
interface FeatureSegmentRef {
  id: number;
  segment: number;
}
interface FeatureSegmentEntry {
  id: number;
  segment: number;
}
interface FeatureState {
  id: number;
  feature?: number;
  environment?: number;
  enabled?: boolean;
  feature_state_value?: unknown;
  // The base-state list returns the segment override's id; the create response
  // returns the object. Either way a truthy value means "this is an override".
  feature_segment?: FeatureSegmentRef | number | null;
  multivariate_feature_state_values?: MultivariateStateValue[];
}
interface FeatureStateList {
  results?: FeatureState[];
}
interface FlagsmithSegment {
  id: number;
  name: string;
}
interface FlagsmithMetric {
  id: number;
  name: string;
}
interface FlagsmithExperiment {
  id: number;
  name: string;
  status?: string;
}
interface IdentityResponse {
  flags?: Array<{ feature: { name: string }; feature_state_value: unknown; enabled: boolean }>;
}

export interface IdentityFlag {
  enabled: boolean;
  value: unknown;
}

// One event for the Experimentation pipeline.
export interface ExperimentEvent {
  event: string;
  feature_name?: string;
  identifier: string;
  value: string;
  timestamp: number;
}

interface VariantStats {
  n: number;
  sum: number;
  sum_squares: number;
}
interface MetricResult {
  metric_id: number;
  variants: Record<string, VariantStats>;
  inference: Record<string, { chance_to_win: number } | null>;
}
interface ResultsSummary {
  metrics: MetricResult[];
}
interface ComputationState {
  is_final: boolean;
  refresh_requested_at: string | null;
}
interface ExperimentResultsPayload extends ComputationState {
  payload: ResultsSummary | null;
}

interface ExperimentNumber {
  visitors: number;
  conversions: number;
}
export interface ExperimentNumbers {
  A: ExperimentNumber;
  B: ExperimentNumber;
  chanceBBetter: number;
}

// Whether Flagsmith could give us numbers, and if not, why (so the UI can say so).
export type ExperimentRead =
  | { ok: true; numbers: ExperimentNumbers }
  | { ok: false; reason: 'not-linked' | 'not-started' | 'error' };

async function http<T>(method: string, url: string, opts: { headers?: Record<string, string>; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json', ...opts.headers },
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
  } catch (err) {
    const e = err as Error & { cause?: { code?: string } };
    throw new AppError(502, `Could not reach Flagsmith at ${cfg.apiUrl} (${e.cause?.code || e.message})`);
  }
  const text = await res.text();
  let data: unknown = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = text;
  }
  if (!res.ok) {
    const detail = typeof data === 'string' ? data.slice(0, 300) : JSON.stringify(data);
    throw new AppError(502, `Flagsmith ${method} ${url.replace(cfg.apiUrl, '')} failed (${res.status}): ${detail}`, {
      upstreamStatus: res.status,
    });
  }
  return data as T;
}

const admin = <T>(method: string, path: string, body?: unknown): Promise<T> =>
  http<T>(method, `${base()}${path}`, { headers: { Authorization: `${cfg.adminScheme} ${cfg.adminToken}` }, body });

// A delete that returns 404 has already done its job: the thing is gone.
function isNotFound(err: unknown): boolean {
  return err instanceof AppError && (err.details as { upstreamStatus?: number } | undefined)?.upstreamStatus === 404;
}

const envPath = (path: string): string => `/environments/${cfg.environmentKey}${path}`;

function listOf<T>(found: T[] | { results?: T[] }): T[] {
  return Array.isArray(found) ? found : found.results || [];
}

// Rules that make a Flagsmith segment match the change's audience. Every set
// filter must match (ALL).
function segmentRules(audience: Audience): Array<{ type: string; conditions: Array<{ operator: string; property: string; value: string }> }> {
  const conditions: Array<{ operator: string; property: string; value: string }> = [];
  if (audience.device) conditions.push({ operator: 'EQUAL', property: 'device', value: audience.device });
  if (audience.visitor) conditions.push({ operator: 'EQUAL', property: 'visitor', value: audience.visitor });
  if (audience.language) conditions.push({ operator: 'EQUAL', property: 'language', value: audience.language });
  return [{ type: 'ALL', conditions }];
}

// Create or update the segment that holds a change's audience. Returns its id,
// or null when the change is for everyone.
// `attachedId` is the segment the live override currently uses. Prefer it over the stored id:
// editing an audience must change the rules on the gate that is live, not create another segment
// while the old rules keep deciding who sees the change.
async function syncSegment(change: Change, site: Site, attachedId: number | null): Promise<number | null> {
  const name = `${featureName(change, site)}_seg`;
  const description = `Flagless: who sees ${change.name}`;
  const segmentId = attachedId ?? change.flagsmithSegmentId;
  if (!hasAudience(change.audience)) {
    if (segmentId) {
      try {
        await admin('DELETE', `/projects/${cfg.projectId}/segments/${segmentId}/`);
      } catch (err) {
        if (!isNotFound(err)) {
          console.error(`[flagsmith] could not delete segment ${segmentId}: ${(err as Error).message}`);
        }
      }
    }
    return null;
  }
  const rules = segmentRules(change.audience);
  if (segmentId) {
    await admin('PATCH', `/projects/${cfg.projectId}/segments/${segmentId}/`, { name, description, rules });
    return segmentId;
  }
  const segment = await admin<FlagsmithSegment>('POST', `/projects/${cfg.projectId}/segments/`, { name, description, rules });
  return segment.id;
}

// The environment feature-state list hides segment overrides, so find the change's
// override through the list that does include them. A Flagless feature has at most
// one override (its segment is deleted with the change), so it is the state that
// carries a feature_segment. Returns the override's id, or null if there is none.
async function findSegmentOverride(environmentId: number | undefined, featureId: string | number): Promise<number | null> {
  if (!environmentId) return null;
  const found = await admin<FeatureStateList | FeatureState[]>(
    'GET',
    `/features/featurestates/?environment=${environmentId}&feature=${featureId}`
  );
  const override = listOf(found).find((s) => s.feature_segment && Number(s.feature) === Number(featureId));
  return override ? override.id : null;
}

// An override's `feature_segment` is a FeatureSegment id, not a segment id. Resolve
// the real segment so audience edits update the rules of the gate that is live.
async function attachedSegmentId(environmentId: number | undefined, featureId: string | number): Promise<number | null> {
  if (!environmentId) return null;
  try {
    const found = await admin<FeatureSegmentEntry[] | { results?: FeatureSegmentEntry[] }>(
      'GET', `/features/feature-segments/?environment=${environmentId}&feature=${featureId}`
    );
    const first = listOf(found)[0];
    return first ? Number(first.segment) : null;
  } catch {
    // Older Flagsmith builds may not expose this list; the stored id still works.
    return null;
  }
}

// Create or update the Flagsmith feature that backs a change.
// Returns the ids to store on the Change row.
export async function syncChange(change: Change, site: Site): Promise<FlagsmithIds | null> {
  const name = featureName(change, site);
  const isTest = change.kind === 'test';
  const live = change.status === 'running';
  const rolledOutB = change.status === 'completed' && change.winner === 'B';
  const serving = live || rolledOutB;
  // While a change is live and targets some visitors, the base flag stays off and
  // Flagsmith turns it on only for the matching segment.
  const gated = hasAudience(change.audience);
  const baseEnabled = serving && !(gated && live);

  const variantB = JSON.stringify(buildInstruction(change, 'B'));
  const control = JSON.stringify(buildInstruction(change, 'A'));

  let featureId = change.flagsmithFeatureId;
  let optionId = change.flagsmithOptionId ?? null;

  if (!featureId) {
    const feature = await admin<FlagsmithFeature>('POST', `/projects/${cfg.projectId}/features/`, {
      name,
      description: `Flagless: ${change.name}`,
      type: isTest ? 'MULTIVARIATE' : 'STANDARD',
      initial_value: isTest ? control : variantB,
      default_enabled: false,
    });
    featureId = feature.id;

    if (isTest) {
      const option = await admin<FlagsmithMvOption>('POST', `/projects/${cfg.projectId}/features/${featureId}/mv-options/`, {
        // The serializer wants the feature in the body too, not just the URL.
        feature: featureId,
        type: 'unicode',
        string_value: variantB,
        default_percentage_allocation: change.splitPercent,
        // The key is what Flagsmith matches exposures against; without it the
        // treatment's exposures are dropped.
        key: VARIANT_B_KEY,
      });
      optionId = option.id;
    }
  } else if (isTest && optionId) {
    // Tests created before keys existed: add one, best effort.
    try {
      await admin('PATCH', `/projects/${cfg.projectId}/features/${featureId}/mv-options/${optionId}/`, {
        feature: featureId,
        default_percentage_allocation: change.splitPercent,
        key: VARIANT_B_KEY,
      });
    } catch (err) {
      console.error(`[flagsmith] could not set key on mv-option ${optionId}: ${(err as Error).message}`);
    }
  }

  // Update the feature state in the environment the visitor lookup reads from.
  const found = await admin<FeatureStateList | FeatureState[]>('GET', envPath(`/featurestates/?feature=${featureId}`));
  const states = listOf(found);
  // The base state is the one without a segment; segment overrides carry one.
  const state = states.find((s) => !s.feature_segment);
  if (!state) throw new AppError(502, `Flagsmith returned no feature state for feature ${featureId}`);

  const gatedSegmentId = await attachedSegmentId(state.environment, featureId);
  const segmentId = await syncSegment(change, site, gatedSegmentId);

  const patch: Record<string, unknown> = { enabled: baseEnabled };
  if (isTest) {
    patch.feature_state_value = rolledOutB ? variantB : control;
    const pct = rolledOutB ? 0 : change.splitPercent;
    const existing = state.multivariate_feature_state_values || [];
    const has = existing.some((v) => v.multivariate_feature_option === optionId);
    patch.multivariate_feature_state_values = has
      ? existing.map((v) => (v.multivariate_feature_option === optionId ? { ...v, percentage_allocation: pct } : v))
      : [...existing, { multivariate_feature_option: optionId, percentage_allocation: pct }];
  } else {
    patch.feature_state_value = variantB;
  }
  await admin('PATCH', envPath(`/featurestates/${state.id}/`), patch);

  // A plain change that targets some visitors is served by a segment override.
  if (!isTest && segmentId) {
    const existingId = await findSegmentOverride(state.environment, featureId);
    if (existingId) {
      // This endpoint (unlike the base one) wants the value as a typed object.
      // It also needs the environment in the body: Flagsmith's view only puts it
      // in the serializer context for the base-state routes, so a segment-override
      // PATCH without it fails with a 500 (KeyError: 'environment').
      await admin('PATCH', `/features/featurestates/${existingId}/`, {
        enabled: serving,
        environment: state.environment,
        feature_state_value: { type: 'unicode', string_value: variantB },
      });
    } else {
      await admin('POST', envPath(`/features/${featureId}/create-segment-override/`), {
        enabled: serving,
        feature_state_value: { type: 'unicode', string_value: variantB },
        feature_segment: { segment: segmentId },
      });
    }
  }

  return {
    flagsmithFeatureId: featureId,
    flagsmithOptionId: optionId,
    flagsmithFeatureName: name,
    flagsmithSegmentId: segmentId,
    flagsmithExperimentId: change.flagsmithExperimentId,
  };
}

// The metric and experiment that make Flagsmith count a test. One shared metric
// per environment; one experiment per feature.
async function ensureGoalMetric(): Promise<number> {
  const found = await admin<FlagsmithMetric[] | { results?: FlagsmithMetric[] }>(
    'GET',
    envPath('/experiment-metrics/')
  );
  const existing = listOf(found).find((m) => m.name === METRIC_NAME);
  if (existing) return existing.id;
  const metric = await admin<FlagsmithMetric>('POST', envPath('/experiment-metrics/'), {
    name: METRIC_NAME,
    description: 'Someone reached what counts as a win in a Flagless test.',
    aggregation: 'occurrence',
    direction: 'up',
    definition: { version: 1, event: GOAL_EVENT },
  });
  return metric.id;
}

// The rollout Flagsmith should serve for this test. It mirrors the change's
// state so pausing or finishing the change also changes what visitors see.
function rolloutBody(change: Change) {
  const live = change.status === 'running';
  const rolledOutB = change.status === 'completed' && change.winner === 'B';
  const serving = live || rolledOutB;
  const value = rolledOutB ? buildInstruction(change, 'B') : buildInstruction(change, 'A');
  return {
    enabled: serving,
    rollout_percentage: 100,
    // The experiment API uses the flag vocabulary (string/integer/boolean),
    // not the legacy feature-state one (unicode/int/bool).
    feature_state_value: { type: 'string', value: JSON.stringify(value) },
    multivariate_feature_state_values: change.flagsmithOptionId
      ? [{ multivariate_feature_option: change.flagsmithOptionId, percentage_allocation: rolledOutB ? 0 : change.splitPercent }]
      : [],
    ...(hasAudience(change.audience) && change.flagsmithSegmentId
      ? { audience: { match: 'all', segment_ids: [change.flagsmithSegmentId] } }
      : {}),
  };
}

// Create the experiment for a running test, then start it.
async function createExperiment(change: Change): Promise<number> {
  const metricId = await ensureGoalMetric();
  const experiment = await admin<FlagsmithExperiment>('POST', envPath('/experiments/'), {
    feature: change.flagsmithFeatureId,
    name: `Flagless: ${change.name}`,
    hypothesis: `Does the new version of ${change.name} do better?`,
    metrics: [{ metric: metricId, expected_direction: 'increase' }],
    experiment_rollout: rolloutBody(change),
  });
  await admin('POST', envPath(`/experiments/${experiment.id}/start/`));
  return experiment.id;
}

// Keep the test's experiment (results) in step with the change.
export async function syncExperiment(change: Change): Promise<number | null> {
  if (change.kind !== 'test') return change.flagsmithExperimentId;
  if (!change.flagsmithFeatureId) return null;

  if (!change.flagsmithExperimentId) {
    if (change.status !== 'running') return null;
    return createExperiment(change);
  }

  const id = change.flagsmithExperimentId;
  const current = await admin<FlagsmithExperiment>('GET', envPath(`/experiments/${id}/`));

  // A completed experiment cannot be re-targeted, and its result is frozen.
  if (current.status !== 'completed') {
    await admin('PATCH', envPath(`/experiments/${id}/rollout/`), rolloutBody(change));
  }
  if (change.status === 'completed' && current.status !== 'completed') {
    await admin('POST', envPath(`/experiments/${id}/complete/`));
  } else if (change.status === 'running' && current.status !== 'running') {
    await admin('POST', envPath(`/experiments/${id}/start/`));
  } else if (change.status === 'paused' && current.status === 'running') {
    await admin('POST', envPath(`/experiments/${id}/pause/`));
  }
  return id;
}

// Send exposures and goals to Flagsmith's Experimentation pipeline.
export async function sendExperimentEvents(events: ExperimentEvent[]): Promise<void> {
  if (!events.length) return;
  await http('POST', `${base()}/events/`, {
    headers: { 'X-Environment-Key': cfg.environmentKey },
    body: { events },
  });
}

// Flagsmith only recomputes a test's snapshot when asked, and gates repeats to
// one per 5 minutes using its own `refresh_requested_at` clock. Ask only when
// that clock is ready, so the numbers keep up without earning a 429.
const REFRESH_MIN_INTERVAL_MS = 5 * 60 * 1000;

async function requestRefresh(refreshPath: string, state: ComputationState | null | undefined): Promise<void> {
  if (state?.is_final) return;
  const lastAsked = state?.refresh_requested_at ? Date.parse(state.refresh_requested_at) : 0;
  if (Date.now() - lastAsked < REFRESH_MIN_INTERVAL_MS) return;
  try {
    await admin('POST', refreshPath);
  } catch {
    // throttled, not started, or final — the next read will pick it up
  }
}

// The enrollment snapshot behind the experiment's exposure chart is refreshed
// on its own clock. Best effort: never let it affect the results we return.
async function refreshExposures(experimentId: number): Promise<void> {
  try {
    const path = envPath(`/experiments/${experimentId}/exposures/`);
    const res = await admin<{ exposures: ComputationState | null }>('GET', path);
    await requestRefresh(`${path}refresh/`, res.exposures);
  } catch (err) {
    console.error(`[flagsmith] could not refresh exposures for experiment ${experimentId}: ${(err as Error).message}`);
  }
}

// Read a test's numbers back from Flagsmith. `reason` explains why there are no
// numbers yet; the dashboard waits instead of counting locally.
export async function getExperimentResults(change: Change): Promise<ExperimentRead> {
  const experimentId = change.flagsmithExperimentId;
  if (!experimentId) return { ok: false, reason: 'not-linked' };
  const path = envPath(`/experiments/${experimentId}/results/`);
  try {
    const res = await admin<{ results: ExperimentResultsPayload | null }>('GET', path);
    const numbers = res.results?.payload ? mapNumbers(res.results.payload) : null;
    // Nudge both snapshots before returning, or they freeze at the first reading.
    await requestRefresh(`${path}refresh/`, res.results);
    await refreshExposures(experimentId);
    if (numbers) return { ok: true, numbers };
    return { ok: false, reason: 'not-started' };
  } catch (err) {
    console.error(`[flagsmith] could not read results for change ${change.id}: ${(err as Error).message}`);
    return { ok: false, reason: 'error' };
  }
}

function mapNumbers(payload: ResultsSummary): ExperimentNumbers | null {
  const metric = payload.metrics?.[0];
  if (!metric) return null;
  const control = metric.variants?.[CONTROL_KEY];
  const treatment = metric.variants?.[VARIANT_B_KEY];
  if (!control || !treatment) return null;
  return {
    A: { visitors: control.n, conversions: Math.round(control.sum) },
    B: { visitors: treatment.n, conversions: Math.round(treatment.sum) },
    chanceBBetter: metric.inference?.[VARIANT_B_KEY]?.chance_to_win ?? 0.5,
  };
}

export async function removeChange(change: Change): Promise<void> {
  if (change.flagsmithSegmentId) {
    try {
      await admin('DELETE', `/projects/${cfg.projectId}/segments/${change.flagsmithSegmentId}/`);
    } catch (err) {
      if (!isNotFound(err)) {
        console.error(`[flagsmith] could not delete segment ${change.flagsmithSegmentId}: ${(err as Error).message}`);
      }
    }
  }
  if (!change.flagsmithFeatureId) return;
  try {
    await admin('DELETE', `/projects/${cfg.projectId}/features/${change.flagsmithFeatureId}/`);
  } catch (err) {
    console.error(`[flagsmith] could not delete feature ${change.flagsmithFeatureId}: ${(err as Error).message}`);
  }
}

// Ask Flagsmith what this visitor should see. Uses the client-side environment key.
export async function getIdentityFlags(visitorId: string, traits: Traits): Promise<Record<string, IdentityFlag>> {
  const data = await http<IdentityResponse>('POST', `${base()}/identities/`, {
    headers: { 'X-Environment-Key': cfg.environmentKey },
    body: {
      identifier: visitorId,
      traits: Object.entries(traits || {})
        .filter(([, v]) => v !== undefined && v !== '')
        .map(([trait_key, trait_value]) => ({ trait_key, trait_value })),
    },
  });
  const map: Record<string, IdentityFlag> = {};
  for (const f of data.flags || []) {
    map[f.feature.name] = { enabled: f.enabled, value: f.feature_state_value };
  }
  return map;
}
