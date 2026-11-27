// Shared helpers that describe a change to the snippet and to Flagsmith.
import type { Change } from '../models/change.model';
import type { Site } from '../models/site.model';
import type { Audience, FlagInstruction, Variant } from '../types';

// The "instruction" is plain data. It is stored as the Flagsmith flag value
// and applied in the visitor's browser by the snippet.
export function buildInstruction(change: Change, variant: Variant): FlagInstruction {
  if (variant === 'A') return { variant: 'A' };
  return {
    variant: 'B',
    action: change.action,
    target: change.target || null,
    value: change.value || null,
    options: change.options || {},
  };
}

// Flagsmith feature names: lowercase letters, numbers, underscores.
export function featureName(change: Change, site: Site): string {
  return `fl_${site.siteKey}_${change.id.replace(/-/g, '').slice(0, 8)}`;
}

// True when a change targets only some visitors. Flagsmith holds these as a
// segment, so it (not Flagless) decides who matches.
export function hasAudience(audience: Audience | null | undefined): boolean {
  if (!audience) return false;
  return Boolean(audience.device || audience.visitor || audience.language);
}
