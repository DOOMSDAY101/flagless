import { Op } from 'sequelize';
import type { Transaction, WhereOptions } from 'sequelize';
import { Change, Release, User } from '../models';
import type { Change as ChangeModel } from '../models/change.model';
import type { ChangeSnapshot, ReleaseAction, ReleaseSource } from '../types';
import { AppError } from '../utils/errors';
import type { ListReleasesInput } from '../validators/schemas';
import * as siteService from './site.service';

export interface Actor {
  userId: string;
  source: ReleaseSource;
}

interface RecordInput {
  siteId: string;
  changeId: string;
  changeName: string;
  action: ReleaseAction;
  actor: Actor;
  before: ChangeSnapshot | null;
  after: ChangeSnapshot | null;
  note?: string | null;
  transaction: Transaction;
}

export interface ReleaseItem {
  id: string;
  siteId: string;
  changeId: string;
  changeName: string;
  action: ReleaseAction;
  source: ReleaseSource;
  note: string | null;
  before: ChangeSnapshot | null;
  after: ChangeSnapshot | null;
  createdAt: Date;
  actor: { id: string; email: string } | null;
}

export function snapshot(change: ChangeModel): ChangeSnapshot {
  return {
    name: change.name,
    kind: change.kind,
    action: change.action,
    target: change.target,
    value: change.value,
    options: change.options || {},
    audience: change.audience || {},
    splitPercent: change.splitPercent,
    goalSelector: change.goalSelector,
    status: change.status,
    winner: change.winner,
  };
}

export function sameSnapshot(a: ChangeSnapshot, b: ChangeSnapshot): boolean {
  return JSON.stringify(a) === JSON.stringify(b);
}

export async function record(input: RecordInput): Promise<void> {
  const note = input.note?.trim() || null;
  await Release.create(
    {
      siteId: input.siteId,
      changeId: input.changeId,
      changeName: input.changeName,
      action: input.action,
      actorUserId: input.actor.userId,
      source: input.actor.source,
      before: input.before,
      after: input.after,
      note: note ? note.slice(0, 200) : null,
    },
    { transaction: input.transaction }
  );
}

function serialize(release: Release): ReleaseItem {
  const actor = (release as Release & { actor?: User | null }).actor;
  return {
    id: release.id,
    siteId: release.siteId,
    changeId: release.changeId,
    changeName: release.changeName,
    action: release.action,
    source: release.source,
    note: release.note,
    before: release.before,
    after: release.after,
    createdAt: release.createdAt,
    actor: actor ? { id: actor.id, email: actor.email } : null,
  };
}

async function list(where: { siteId: string; changeId?: string }, query: ListReleasesInput): Promise<{ releases: ReleaseItem[]; total: number }> {
  const and: WhereOptions[] = [{ siteId: where.siteId }];
  if (where.changeId) and.push({ changeId: where.changeId });
  if (query.action) and.push({ action: query.action });
  if (query.q && query.q.trim()) {
    const like = `%${query.q.trim().replace(/[%_\\]/g, '\\$&')}%`;
    and.push({ [Op.or]: [{ changeName: { [Op.iLike]: like } }, { note: { [Op.iLike]: like } }] } as WhereOptions);
  }
  if (query.before) {
    const cursor = await Release.findByPk(query.before);
    if (!cursor || cursor.siteId !== where.siteId) throw new AppError(400, 'Unknown page cursor.');
    and.push({ createdAt: { [Op.lt]: cursor.createdAt } });
  }

  const whereClause = { [Op.and]: and } as WhereOptions;
  const [rows, total] = await Promise.all([
    Release.findAll({
      where: whereClause,
      include: [{ model: User, as: 'actor', attributes: ['id', 'email'] }],
      order: [['createdAt', 'DESC']],
      limit: query.limit,
      offset: query.offset,
    }),
    Release.count({ where: whereClause }),
  ]);
  return { releases: rows.map(serialize), total };
}

export async function listForSite(userId: string, siteId: string, query: ListReleasesInput): Promise<{ releases: ReleaseItem[]; total: number }> {
  await siteService.getOwned(userId, siteId);
  return list({ siteId, changeId: query.changeId }, query);
}

export async function listForChange(userId: string, changeId: string, query: ListReleasesInput): Promise<{ releases: ReleaseItem[]; total: number }> {
  const change = await Change.findByPk(changeId);
  if (!change) throw new AppError(404, 'Change not found.');
  await siteService.getOwned(userId, change.siteId);
  return list({ siteId: change.siteId, changeId }, query);
}

export async function findOwnedRelease(userId: string, changeId: string, releaseId: string): Promise<Release> {
  const change = await Change.findByPk(changeId);
  if (!change) throw new AppError(404, 'Change not found.');
  await siteService.getOwned(userId, change.siteId);
  const release = await Release.findOne({ where: { id: releaseId, changeId, siteId: change.siteId } });
  if (!release) throw new AppError(404, 'Version not found.');
  return release;
}
