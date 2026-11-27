import { Router } from 'express';
import * as ctrl from '../controllers/public.controller';
import validate from '../middleware/validate';
import { requireEditToken } from '../middleware/auth';
import * as schemas from '../validators/schemas';

const router = Router();

/**
 * @openapi
 * /api/public/evaluate:
 *   post:
 *     tags: [Public (snippet)]
 *     summary: What should this visitor see?
 *     description: >
 *       Called by snippet.js on every page load. Marks the site as connected, asks Flagsmith
 *       which version this visitor gets, and returns the instructions to apply. Open to any origin.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [site, visitorId]
 *             properties:
 *               site: { type: string, description: The site key from the snippet }
 *               visitorId: { type: string }
 *               traits:
 *                 type: object
 *                 properties:
 *                   device: { type: string, enum: [mobile, desktop] }
 *                   visitor: { type: string, enum: [new, returning] }
 *                   language: { type: string }
 *     responses:
 *       200:
 *         description: Instructions for this visitor
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 engine: { type: string, enum: [flagsmith, flagsmith-error] }
 *                 instructions:
 *                   type: array
 *                   items:
 *                     type: object
 *                     properties:
 *                       changeId: { type: string }
 *                       variant: { type: string, enum: [A, B] }
 *                       apply: { type: boolean }
 *                       testing: { type: boolean }
 *                       action: { type: string }
 *                       target: { type: string }
 *                       value: { type: string }
 *                       goalSelector: { type: string, nullable: true }
 *       404: { description: Unknown site }
 */
router.post('/evaluate', validate(schemas.evaluate), ctrl.evaluate);

/**
 * @openapi
 * /api/public/events:
 *   post:
 *     tags: [Public (snippet)]
 *     summary: Record that a visitor saw a version (exposure) or reached the goal
 *     description: Counted once per visitor per test. Goals only count for visitors who were exposed.
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [site, changeId, visitorId, variant, type]
 *             properties:
 *               site: { type: string }
 *               changeId: { type: string, format: uuid }
 *               visitorId: { type: string }
 *               variant: { type: string, enum: [A, B] }
 *               type: { type: string, enum: [exposure, goal] }
 *     responses:
 *       200:
 *         description: Whether a new event was stored
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 recorded: { type: boolean }
 */
router.post('/events', validate(schemas.event), ctrl.event);

/**
 * @openapi
 * /api/public/edit/session:
 *   get:
 *     tags: [Public (editor)]
 *     summary: Check an edit token and get the site it belongs to
 *     description: >
 *       Returns the site and a refreshed token. The editor sends the token it was given on every
 *       call, so the session stays alive while it is being used, up to EDIT_SESSION_MAX_HOURS.
 *     security: [{ editToken: [] }]
 *     responses:
 *       200:
 *         description: Token is valid
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 site:
 *                   type: object
 *                   properties:
 *                     id: { type: string }
 *                     name: { type: string }
 *                 dashboardUrl: { type: string }
 *                 token: { type: string, description: A fresh token that keeps the session alive }
 *                 changes:
 *                   type: array
 *                   description: >
 *                     The site's running changes, so the editor can say when a part already has a
 *                     change or is in a test. Finished changes are not included.
 *                   items:
 *                     type: object
 *                     properties:
 *                       id: { type: string }
 *                       target: { type: string, nullable: true }
 *                       name: { type: string }
 *                       kind: { type: string, enum: [everyone, test, audience] }
 *                       action: { type: string, enum: [text, color, hide, show, banner] }
 *       401: { description: Token missing, invalid or expired }
 */
router.get('/edit/session', requireEditToken, ctrl.editSession);

/**
 * @openapi
 * /api/public/edit/changes:
 *   post:
 *     tags: [Public (editor)]
 *     summary: Save a change made in the in-page editor
 *     description: >
 *       Same as creating a change from the dashboard, authorised by the edit token instead of the
 *       session cookie. Saving on an element that already has a live change updates that change, so
 *       the dashboard keeps one entry per element; older duplicates are removed. A live test on that
 *       element is left alone and the request is refused. The response carries a refreshed token, so
 *       saving also keeps the session alive.
 *     security: [{ editToken: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ChangeInput' }
 *     responses:
 *       201:
 *         description: Change saved and live
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 change: { $ref: '#/components/schemas/Change' }
 *                 dashboardUrl: { type: string }
 *                 token: { type: string, description: A fresh token that keeps the session alive }
 *       401: { description: Edit token missing, invalid or expired }
 */
router.post('/edit/changes', requireEditToken, validate(schemas.createChange), ctrl.editCreateChange);

export default router;
