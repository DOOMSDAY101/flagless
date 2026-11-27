import { Change, Event, Site } from '../models';
import type { Variant } from '../types';
import type { EventInput } from '../validators/schemas';
import * as flagsmith from './flagsmith.service';

// Also tell Flagsmith, so its Experimentation pipeline counts the test. Best
// effort: the local row is what the app reads, so this never fails the request.
function forward(change: Change, visitorId: string, type: 'exposure' | 'goal', variant: Variant): void {
  if (!change.flagsmithExperimentId || !change.flagsmithFeatureName) return;
  const timestamp = Date.now();
  const event =
    type === 'exposure'
      ? { event: flagsmith.experimentEvents.exposure, feature_name: change.flagsmithFeatureName, identifier: visitorId, value: flagsmith.variantKey(variant), timestamp }
      : { event: flagsmith.experimentEvents.goal, feature_name: change.flagsmithFeatureName, identifier: visitorId, value: '1', timestamp };
  void flagsmith.sendExperimentEvents([event]).catch((err) => {
    console.error(`[flagsmith] could not send ${type} for change ${change.id}: ${(err as Error).message}`);
  });
}

// Record that a visitor saw a version, or reached the goal. Idempotent per visitor.
export async function record({ site: siteKey, changeId, visitorId, variant, type }: EventInput): Promise<{ recorded: boolean }> {
  const site = await Site.findOne({ where: { siteKey } });
  if (!site) return { recorded: false };
  const change = await Change.findOne({ where: { id: changeId, siteId: site.id } });
  if (!change || change.kind !== 'test' || change.status !== 'running') return { recorded: false };

  if (type === 'exposure') {
    const [, created] = await Event.findOrCreate({
      where: { changeId, visitorId, type: 'exposure' },
      defaults: { changeId, visitorId, type: 'exposure', siteId: site.id, variant },
    });
    if (created) forward(change, visitorId, 'exposure', variant);
    return { recorded: created };
  }

  // A goal only counts for a visitor who was exposed, and uses the version they saw.
  const exposure = await Event.findOne({ where: { changeId, visitorId, type: 'exposure' } });
  if (!exposure) return { recorded: false };
  const [, created] = await Event.findOrCreate({
    where: { changeId, visitorId, type: 'goal' },
    defaults: { changeId, visitorId, type: 'goal', siteId: site.id, variant: exposure.variant },
  });
  if (created) forward(change, visitorId, 'goal', exposure.variant);
  return { recorded: created };
}
