import type { InferAttributes } from 'sequelize';
import { Change, Event } from '../models';
import type { Site } from '../models/site.model';
import type { ChangeAction, ChangeKind, Results, Variant } from '../types';
import { AppError } from '../utils/errors';
import type { CreateChangeInput, UpdateChangeInput } from '../validators/schemas';
import * as flagsmith from './flagsmith.service';
import * as results from './results.service';
import * as siteService from './site.service';

export type ChangeWithResults = InferAttributes<Change> & { results: Results | null };

// Push the change into Flagsmith.
async function trySync(change: Change, site: Site): Promise<Change> {
  try {
    const ids = await flagsmith.syncChange(change, site);
    if (ids) Object.assign(change, ids);
    // A running test also gets an experiment, so Flagsmith counts its results.
    if (change.kind === 'test') {
      change.flagsmithExperimentId = await flagsmith.syncExperiment(change);
    }
    change.syncError = null;
  } catch (err) {
    const message = (err as Error).message;
    console.error(`[flagsmith] sync failed for change ${change.id}: ${message}`);
    change.syncError = message.slice(0, 500);
  }
  await change.save();
  return change;
}

async function withResults(change: Change): Promise<ChangeWithResults> {
  const json: InferAttributes<Change> = change.toJSON();
  return { ...json, results: change.kind === 'test' ? await results.compute(change) : null };
}

async function getOwned(userId: string, id: string): Promise<{ change: Change; site: Site }> {
  const change = await Change.findByPk(id);
  if (!change) throw new AppError(404, 'Change not found.');
  const site = await siteService.getOwned(userId, change.siteId);
  return { change, site };
}

export async function listForSite(userId: string, siteId: string): Promise<ChangeWithResults[]> {
  await siteService.getOwned(userId, siteId);
  const changes = await Change.findAll({ where: { siteId }, order: [['createdAt', 'DESC']] });
  return Promise.all(changes.map(withResults));
}

// The columns a change sets from the request, shared by create and replace.
function fieldsFrom(data: CreateChangeInput) {
  return {
    name: data.name,
    kind: data.kind,
    action: data.action,
    target: data.action === 'banner' ? null : data.target ?? null,
    value: data.value || null,
    options: data.options || {},
    audience: data.audience || {},
    splitPercent: data.splitPercent ?? 50,
    goalSelector: data.kind === 'test' ? data.goalSelector || data.target || null : null,
    fallbackText: data.fallbackText || null,
  };
}

export async function create(site: Site, data: CreateChangeInput): Promise<ChangeWithResults> {
  const change = await Change.create({ siteId: site.id, ...fieldsFrom(data), status: 'running' });
  await trySync(change, site);
  return withResults(change);
}

// The in-page editor owns one element at a time: saving a change on an element that already has a
// running change updates that change, so the dashboard and Flagsmith keep one entry per element.
// Older duplicates (from before this rule) are removed. A running test is left alone because it has
// results; the editor shows the message below instead. Finished changes are history and are never
// touched, so a change on that element after a test finishes adds a new row next to the old test.
export async function createOrReplaceLive(site: Site, data: CreateChangeInput): Promise<ChangeWithResults> {
  const target = data.action === 'banner' ? null : data.target ?? null;
  const matches = await Change.findAll({ where: { siteId: site.id, target }, order: [['createdAt', 'DESC']] });
  const running = matches.filter((c) => c.status === 'running');
  if (running.some((c) => c.kind === 'test')) {
    throw new AppError(
      409,
      'This part already has a test. Finish or delete that test in your dashboard, then change this part again.'
    );
  }
  const [keep, ...dupes] = running;
  if (!keep) return create(site, data);

  keep.set({ ...fieldsFrom(data), status: 'running', winner: null });
  await keep.save();
  await trySync(keep, site);
  for (const dupe of dupes) await remove(site.userId, dupe.id);
  return withResults(keep);
}

export interface LiveChangeSummary {
  id: string;
  target: string | null;
  name: string;
  kind: ChangeKind;
  action: ChangeAction;
}

export async function listLiveForSite(site: Site): Promise<LiveChangeSummary[]> {
  const changes = await Change.findAll({
    where: { siteId: site.id, status: 'running' },
    order: [['createdAt', 'DESC']],
  });
  return changes.map((c) => ({ id: c.id, target: c.target, name: c.name, kind: c.kind, action: c.action }));
}

export async function get(userId: string, id: string): Promise<ChangeWithResults> {
  const { change } = await getOwned(userId, id);
  return withResults(change);
}

export async function update(userId: string, id: string, patch: UpdateChangeInput): Promise<ChangeWithResults> {
  const { change, site } = await getOwned(userId, id);
  if (change.status === 'completed') throw new AppError(400, 'This change is finished. Create a new one to test again.');
  change.set(patch);
  await change.save();
  await trySync(change, site);
  return withResults(change);
}

export async function setStatus(userId: string, id: string, status: 'running' | 'paused'): Promise<ChangeWithResults> {
  const { change, site } = await getOwned(userId, id);
  if (change.status === 'completed') throw new AppError(400, 'This change is finished.');
  change.status = status;
  await change.save();
  await trySync(change, site);
  return withResults(change);
}

export async function rollout(userId: string, id: string, winner: Variant): Promise<ChangeWithResults> {
  const { change, site } = await getOwned(userId, id);
  change.status = 'completed';
  change.winner = winner;
  await change.save();
  await trySync(change, site);
  return withResults(change);
}

export async function resync(userId: string, id: string): Promise<ChangeWithResults> {
  const { change, site } = await getOwned(userId, id);
  await trySync(change, site);
  return withResults(change);
}

export async function remove(userId: string, id: string): Promise<void> {
  const { change } = await getOwned(userId, id);
  await flagsmith.removeChange(change);
  await Event.destroy({ where: { changeId: change.id } });
  await change.destroy();
}
