import { currentUser } from '../middleware/auth';
import * as changeService from '../services/change.service';
import * as siteService from '../services/site.service';
import { asyncHandler } from '../utils/errors';
import type { CreateChangeInput, RestoreInput, RolloutInput, UpdateChangeInput } from '../validators/schemas';

export const list = asyncHandler(async (req, res) => {
  res.json({ changes: await changeService.listForSite(currentUser(req).id, req.params.siteId) });
});

export const create = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  const site = await siteService.getOwned(user.id, req.params.siteId);
  const data = req.body as CreateChangeInput;
  res.status(201).json({ change: await changeService.create(site, data, { userId: user.id, source: 'dashboard' }) });
});

export const get = asyncHandler(async (req, res) => {
  const change = await changeService.get(currentUser(req).id, req.params.id);
  res.json({ change, results: change.results });
});

export const update = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  res.json({ change: await changeService.update(user.id, req.params.id, req.body as UpdateChangeInput, { userId: user.id, source: 'dashboard' }) });
});

export const pause = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  const note = (req.body as { note?: string })?.note;
  res.json({ change: await changeService.setStatus(user.id, req.params.id, 'paused', { userId: user.id, source: 'dashboard' }, note) });
});

export const resume = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  const note = (req.body as { note?: string })?.note;
  res.json({ change: await changeService.setStatus(user.id, req.params.id, 'running', { userId: user.id, source: 'dashboard' }, note) });
});

export const rollout = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  const { winner, note } = req.body as RolloutInput;
  res.json({ change: await changeService.rollout(user.id, req.params.id, winner, { userId: user.id, source: 'dashboard' }, note) });
});

export const restore = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  const { releaseId, note } = req.body as RestoreInput;
  res.json({ change: await changeService.restore(user.id, req.params.id, releaseId, { userId: user.id, source: 'dashboard' }, note) });
});

export const resync = asyncHandler(async (req, res) => {
  res.json({ change: await changeService.resync(currentUser(req).id, req.params.id) });
});

export const remove = asyncHandler(async (req, res) => {
  const user = currentUser(req);
  await changeService.remove(user.id, req.params.id, { userId: user.id, source: 'dashboard' });
  res.json({ ok: true });
});
