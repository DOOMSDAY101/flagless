// Plain-language descriptions. The UI never shows developer words.
import type { Change, Results } from './types';

export function describeWhat(c: Pick<Change, 'action' | 'value' | 'options'>): string {
  switch (c.action) {
    case 'text':
      return `Change the text to \u201c${c.value}\u201d`;
    case 'color':
      return `Change the ${c.options?.prop === 'color' ? 'text' : 'background'} color to ${c.value}`;
    case 'hide':
      return 'Hide it';
    case 'show':
      return 'Show it';
    case 'banner':
      return `Show a banner: \u201c${c.value}\u201d`;
    default:
      return c.action;
  }
}

export function describeWho(c: Pick<Change, 'kind' | 'audience' | 'splitPercent'>): string {
  const a = c.audience || {};
  const parts: string[] = [];
  if (a.device) parts.push(a.device === 'mobile' ? 'phones' : 'computers');
  if (a.visitor) parts.push(a.visitor === 'new' ? 'first-time visitors' : 'returning visitors');
  if (a.language) parts.push(`browser language ${a.language}`);
  const who = parts.length ? `Only ${parts.join(', ')}` : 'Everyone';
  if (c.kind === 'test') return `Test: ${c.splitPercent}% see the new version${parts.length ? `. ${who}` : ''}`;
  return who;
}

export function statusLabel(c: Pick<Change, 'status' | 'winner'>): string {
  if (c.status === 'running') return 'Live';
  if (c.status === 'paused') return 'Paused';
  return c.winner === 'B' ? 'Finished: new version' : 'Finished: original';
}

export function verdictCopy(r: Results | null): string {
  if (!r) return '';
  const pct = Math.round(r.probabilityBBetter * 100);
  switch (r.verdict) {
    case 'collecting':
      return `Collecting visitors. ${r.totalVisitors} so far. We will show an answer once there is enough to go on.`;
    case 'b_wins':
      return `The new version is very likely better. ${pct}% sure.`;
    case 'a_wins':
      return `The original is very likely better. ${100 - pct}% sure.`;
    default:
      return `No clear winner yet. The new version is ${pct}% likely to be better.`;
  }
}

export const percent = (n: number): string => `${(n * 100).toFixed(1)}%`;

// Results are counted by Flagsmith; there is no local fallback.
export function sourceNote(): string {
  return 'Counted by Flagsmith.';
}

export function describeRelease(r: Pick<import('./types').Release, 'action' | 'before' | 'after'>): string {
  switch (r.action) {
    case 'created':
      return 'Went live.';
    case 'paused':
      return 'Paused.';
    case 'resumed':
      return 'Resumed.';
    case 'deleted':
      return 'Deleted.';
    case 'rolled_out':
      if (r.after?.winner === 'B') return 'Rolled out the new version to everyone.';
      if (r.after?.winner === 'A') return 'Kept the original.';
      return 'Finished.';
    case 'restored':
      return 'Restored an earlier version.';
    case 'edited': {
      const b = r.before;
      const a = r.after;
      if (!b || !a) return 'Edited the details.';
      if (b.value !== a.value) {
        if (a.action === 'color') return `Changed the color from “${b.value ?? ''}” to “${a.value ?? ''}”.`;
        if (a.action === 'banner') return `Changed the banner message to “${a.value ?? ''}”.`;
        return `Changed the text from “${b.value ?? ''}” to “${a.value ?? ''}”.`;
      }
      if (b.name !== a.name) return `Renamed to “${a.name}”.`;
      if (JSON.stringify(b.audience) !== JSON.stringify(a.audience) || b.splitPercent !== a.splitPercent) {
        if (b.splitPercent !== a.splitPercent && JSON.stringify(b.audience) === JSON.stringify(a.audience)) {
          return `Changed the split to ${a.splitPercent}% seeing the new version.`;
        }
        return 'Changed who sees it.';
      }
      if (b.goalSelector !== a.goalSelector) return 'Changed what counts as a win.';
      return 'Edited the details.';
    }
    default:
      return 'Updated.';
  }
}
