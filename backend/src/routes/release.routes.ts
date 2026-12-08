import { Router } from 'express';
import * as ctrl from '../controllers/release.controller';
import { requireAuth } from '../middleware/auth';

const router = Router();

router.use(requireAuth);

/**
 * @openapi
 * /api/sites/{siteId}/releases:
 *   get:
 *     tags: [Releases]
 *     summary: List history for a site
 *     description: Newest first. Use `before` with a release id to load the next page.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: siteId, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, minimum: 0, default: 0 } }
 *       - { in: query, name: before, schema: { type: string, format: uuid }, description: Return entries older than this release id }
 *       - { in: query, name: changeId, schema: { type: string, format: uuid }, description: Only show history for this change }
 *       - { in: query, name: q, schema: { type: string }, description: Search by name or note }
 *       - { in: query, name: action, schema: { type: string, enum: [created, edited, paused, resumed, rolled_out, restored, deleted] }, description: Filter by action }
 *     responses:
 *       200:
 *         description: History entries
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 releases:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Release' }
 *                 total:
 *                   type: integer
 *       404: { description: Site not found }
 */
router.get('/sites/:siteId/releases', ctrl.listForSite);

/**
 * @openapi
 * /api/changes/{id}/releases:
 *   get:
 *     tags: [Releases]
 *     summary: List history for one change
 *     description: Newest first. Use `before` with a release id to load the next page.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *       - { in: query, name: limit, schema: { type: integer, minimum: 1, maximum: 100, default: 20 } }
 *       - { in: query, name: offset, schema: { type: integer, minimum: 0, default: 0 } }
 *       - { in: query, name: before, schema: { type: string, format: uuid }, description: Return entries older than this release id }
 *       - { in: query, name: q, schema: { type: string }, description: Search by name or note }
 *       - { in: query, name: action, schema: { type: string, enum: [created, edited, paused, resumed, rolled_out, restored, deleted] }, description: Filter by action }
 *     responses:
 *       200:
 *         description: History entries
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 releases:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Release' }
 *                 total:
 *                   type: integer
 *       404: { description: Change not found }
 */
router.get('/changes/:id/releases', ctrl.listForChange);

export default router;
