import { currentUser } from '../middleware/auth';
import * as releaseService from '../services/release.service';
import { AppError, asyncHandler } from '../utils/errors';
import { listReleases } from '../validators/schemas';

function parseListQuery(query: unknown) {
  const parsed = listReleases.safeParse(query);
  if (!parsed.success) {
    const first = parsed.error.issues[0];
    throw new AppError(400, first ? `${first.path.join('.') || 'query'}: ${first.message}` : 'Invalid request');
  }
  return parsed.data;
}

export const listForSite = asyncHandler(async (req, res) => {
  const q = parseListQuery(req.query);
  res.json(await releaseService.listForSite(currentUser(req).id, req.params.siteId, q));
});

export const listForChange = asyncHandler(async (req, res) => {
  const q = parseListQuery(req.query);
  res.json(await releaseService.listForChange(currentUser(req).id, req.params.id, q));
});
