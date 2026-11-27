import { Change } from '../models';
import type { Site } from '../models/site.model';
import type { EvaluatedInstruction, EvaluationResult, FlagInstruction, Traits } from '../types';
import { featureName, hasAudience } from '../utils/instruction';
import * as flagsmith from './flagsmith.service';

function parseFlagValue(value: unknown): FlagInstruction | null {
  try {
    const parsed = (typeof value === 'string' ? JSON.parse(value) : value) as FlagInstruction | null;
    return parsed && (parsed.variant === 'A' || parsed.variant === 'B') ? parsed : null;
  } catch {
    return null;
  }
}

// Decide what one visitor should see on one site. Flagsmith owns the decision:
// the flag's on/off and value say which version (if any) is applied.
export async function evaluate(
  site: Site,
  { visitorId, traits }: { visitorId: string; traits: Traits }
): Promise<EvaluationResult> {
  const changes = await Change.findAll({
    where: { siteId: site.id, status: ['running', 'completed'] },
    // Oldest first, so when two changes touch the same element the newest one is applied last and wins.
    order: [['createdAt', 'ASC']],
  });
  const candidates = changes.filter(
    (c) =>
      (c.status === 'running' || (c.status === 'completed' && c.winner === 'B')) &&
      // An audience change needs its segment, or Flagsmith would serve it to everyone.
      !(hasAudience(c.audience) && !c.flagsmithSegmentId)
  );

  let flags: Record<string, flagsmith.IdentityFlag> = {};
  if (candidates.length) {
    try {
      flags = await flagsmith.getIdentityFlags(visitorId, traits);
    } catch (err) {
      console.error(`[engine] Flagsmith evaluation failed: ${(err as Error).message}`);
      return { engine: 'flagsmith-error', instructions: [] };
    }
  }

  const instructions: EvaluatedInstruction[] = [];
  for (const c of candidates) {
    const f = flags[featureName(c, site)];
    if (!f || !f.enabled) continue;
    const fromFlag = parseFlagValue(f.value);
    if (!fromFlag) continue;
    const variant = fromFlag.variant;

    // The flag carries the full instruction for version B; otherwise use our stored copy.
    const useFlag = variant === 'B' && Boolean(fromFlag.action);
    instructions.push({
      changeId: c.id,
      variant,
      apply: variant === 'B',
      testing: c.kind === 'test' && c.status === 'running',
      action: useFlag && fromFlag?.action ? fromFlag.action : c.action,
      target: (useFlag ? fromFlag?.target : null) || c.target || null,
      value: (useFlag ? fromFlag?.value : undefined) ?? c.value ?? null,
      options: (useFlag ? fromFlag?.options : undefined) || c.options || {},
      fallbackText: c.fallbackText ?? null,
      goalSelector: c.kind === 'test' && c.status === 'running' ? c.goalSelector || c.target || null : null,
    });
  }

  return { engine: 'flagsmith', instructions };
}
