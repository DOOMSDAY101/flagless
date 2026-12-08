import env from '../config/env';
import { Site } from '../models';
import { currentSite } from '../middleware/auth';
import * as changeService from '../services/change.service';
import * as engineService from '../services/engine.service';
import * as eventService from '../services/event.service';
import * as siteService from '../services/site.service';
import { AppError, asyncHandler } from '../utils/errors';
import type { CreateChangeInput, EvaluateInput, EventInput } from '../validators/schemas';

// Called by the snippet on every page load of a customer's site.
export const evaluate = asyncHandler(async (req, res) => {
  const { site: siteKey, visitorId, traits } = req.body as EvaluateInput;
  const site = await Site.findOne({ where: { siteKey } });
  if (!site) throw new AppError(404, 'Unknown site.');

  await siteService.touch(site);
  const result = await engineService.evaluate(site, { visitorId, traits });

  res.set('Cache-Control', 'no-store');
  res.json(result);
});

// Exposure and goal events from the snippet.
export const event = asyncHandler(async (req, res) => {
  res.json(await eventService.record(req.body as EventInput));
});

// Edit mode: confirm the token is valid and tell the toolbar who it is editing for.
// The response carries a refreshed token so the session stays alive while it is used.
export const editSession = asyncHandler(async (req, res) => {
  const site = currentSite(req);
  res.json({
    site: { id: site.id, name: site.name },
    dashboardUrl: `${env.frontendUrl}/sites/${site.id}`,
    token: siteService.signEditToken(site, req.editStartedAt),
    changes: await changeService.listLiveForSite(site),
  });
});

// Edit mode: save a change the owner just made on their own page.
// Saving on an element that already has a live change updates that change instead of adding a second.
export const editCreateChange = asyncHandler(async (req, res) => {
  const site = currentSite(req);
  const change = await changeService.createOrReplaceLive(site, req.body as CreateChangeInput, { userId: site.userId, source: 'editor' });
  res.status(201).json({
    change,
    dashboardUrl: `${env.frontendUrl}/sites/${site.id}/changes/${change.id}`,
    token: siteService.signEditToken(site, req.editStartedAt),
  });
});
