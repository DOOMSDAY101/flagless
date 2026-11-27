import { currentUser } from '../middleware/auth';
import * as siteService from '../services/site.service';
import { asyncHandler } from '../utils/errors';
import type { CreateSiteInput } from '../validators/schemas';

export const list = asyncHandler(async (req, res) => {
  res.json({ sites: await siteService.list(currentUser(req).id) });
});

export const create = asyncHandler(async (req, res) => {
  res.status(201).json({ site: await siteService.create(currentUser(req).id, req.body as CreateSiteInput) });
});

export const get = asyncHandler(async (req, res) => {
  res.json({ site: await siteService.get(currentUser(req).id, req.params.id) });
});

export const remove = asyncHandler(async (req, res) => {
  await siteService.remove(currentUser(req).id, req.params.id);
  res.json({ ok: true });
});

export const editLink = asyncHandler(async (req, res) => {
  const site = await siteService.getOwned(currentUser(req).id, req.params.id);
  res.json(siteService.createEditLink(site));
});
