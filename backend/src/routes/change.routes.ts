import { Router } from 'express';
import * as ctrl from '../controllers/change.controller';
import validate from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import * as schemas from '../validators/schemas';

const router = Router();

router.use(requireAuth);

/**
 * @openapi
 * /api/sites/{siteId}/changes:
 *   get:
 *     tags: [Changes]
 *     summary: List changes and tests for a site, with results for tests
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: siteId, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: Changes, newest first
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 changes:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Change' }
 */
router.get('/sites/:siteId/changes', ctrl.list);

/**
 * @openapi
 * /api/sites/{siteId}/changes:
 *   post:
 *     tags: [Changes]
 *     summary: Create a change or test by hand (the typed-selector fallback to the in-page editor)
 *     description: Creates the change, then creates or updates the matching Flagsmith feature.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: siteId, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema: { $ref: '#/components/schemas/ChangeInput' }
 *     responses:
 *       201:
 *         description: Change created and live
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 change: { $ref: '#/components/schemas/Change' }
 */
router.post('/sites/:siteId/changes', validate(schemas.createChange), ctrl.create);

/**
 * @openapi
 * /api/changes/{id}:
 *   get:
 *     tags: [Changes]
 *     summary: Get one change with test results
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: The change and, for tests, the results (visitors, wins, probability the new version is better)
 *       404: { description: Change not found }
 */
router.get('/changes/:id', ctrl.get);

/**
 * @openapi
 * /api/changes/{id}:
 *   patch:
 *     tags: [Changes]
 *     summary: Edit a change's value, audience or split
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               name: { type: string }
 *               value: { type: string }
 *               options: { type: object }
 *               audience: { $ref: '#/components/schemas/Audience' }
 *               splitPercent: { type: integer }
 *     responses:
 *       200: { description: Updated }
 */
router.patch('/changes/:id', validate(schemas.updateChange), ctrl.update);

/**
 * @openapi
 * /api/changes/{id}/pause:
 *   post:
 *     tags: [Changes]
 *     summary: Pause a change. Everyone sees the original again.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               note: { type: string, maxLength: 200 }
 *     responses:
 *       200: { description: Paused (the flag is switched off in Flagsmith) }
 */
router.post('/changes/:id/pause', validate(schemas.noteBody), ctrl.pause);

/**
 * @openapi
 * /api/changes/{id}/resume:
 *   post:
 *     tags: [Changes]
 *     summary: Resume a paused change
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             properties:
 *               note: { type: string, maxLength: 200 }
 *     responses:
 *       200: { description: Running again }
 */
router.post('/changes/:id/resume', validate(schemas.noteBody), ctrl.resume);

/**
 * @openapi
 * /api/changes/{id}/rollout:
 *   post:
 *     tags: [Changes]
 *     summary: Finish a test and use the winner for everyone
 *     description: winner B makes the new version permanent. winner A switches the change off and keeps the original.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [winner]
 *             properties:
 *               winner: { type: string, enum: [A, B] }
 *               note: { type: string, maxLength: 200 }
 *     responses:
 *       200: { description: Rolled out }
 */
router.post('/changes/:id/rollout', validate(schemas.rollout), ctrl.rollout);

/**
 * @openapi
 * /api/changes/{id}/restore:
 *   post:
 *     tags: [Changes]
 *     summary: Restore an earlier version of a change
 *     description: Copies the saved version into the live change, syncs it, and records a new history entry. Finished changes cannot be restored.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [releaseId]
 *             properties:
 *               releaseId: { type: string, format: uuid }
 *               note: { type: string, maxLength: 200 }
 *     responses:
 *       200: { description: Restored }
 *       400: { description: Cannot restore this version }
 *       404: { description: Change or version not found }
 */
router.post('/changes/:id/restore', validate(schemas.restore), ctrl.restore);

/**
 * @openapi
 * /api/changes/{id}/resync:
 *   post:
 *     tags: [Changes]
 *     summary: Retry pushing this change to Flagsmith
 *     description: Use this after fixing your Flagsmith settings if a change shows a sync error.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Synced (check syncError on the response) }
 *       400: { description: Flagsmith is not enabled }
 */
router.post('/changes/:id/resync', ctrl.resync);

/**
 * @openapi
 * /api/changes/{id}:
 *   delete:
 *     tags: [Changes]
 *     summary: Delete a change and its Flagsmith feature
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Deleted }
 */
router.delete('/changes/:id', ctrl.remove);

export default router;
