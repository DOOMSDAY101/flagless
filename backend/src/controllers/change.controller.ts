import { currentUser } from '../middleware/auth';
import * as changeService from '../services/change.service';
import * as siteService from '../services/site.service';
import { asyncHandler } from '../utils/errors';
import type { CreateChangeInput, RolloutInput, UpdateChangeInput } from '../validators/schemas';

export const list = asyncHandler(async (req, res) => {
  res.json({ changes: await changeService.listForSite(currentUser(req).id, req.params.siteId) });
});

export const create = asyncHandler(async (req, res) => {
  const site = await siteService.getOwned(currentUser(req).id, req.params.siteId);
  res.status(201).json({ change: await changeService.create(site, req.body as CreateChangeInput) });
});

export const get = asyncHandler(async (req, res) => {
  const change = await changeService.get(currentUser(req).id, req.params.id);
  res.json({ change, results: change.results });
});

export const update = asyncHandler(async (req, res) => {
  res.json({ change: await changeService.update(currentUser(req).id, req.params.id, req.body as UpdateChangeInput) });
});

export const pause = asyncHandler(async (req, res) => {
  res.json({ change: await changeService.setStatus(currentUser(req).id, req.params.id, 'paused') });
});

export const resume = asyncHandler(async (req, res) => {
  res.json({ change: await changeService.setStatus(currentUser(req).id, req.params.id, 'running') });
});

export const rollout = asyncHandler(async (req, res) => {
  const { winner } = req.body as RolloutInput;
  res.json({ change: await changeService.rollout(currentUser(req).id, req.params.id, winner) });
});

export const resync = asyncHandler(async (req, res) => {
  res.json({ change: await changeService.resync(currentUser(req).id, req.params.id) });
});

export const remove = asyncHandler(async (req, res) => {
  await changeService.remove(currentUser(req).id, req.params.id);
  res.json({ ok: true });
});
