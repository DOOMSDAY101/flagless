import { Router } from 'express';
import * as ctrl from '../controllers/site.controller';
import validate from '../middleware/validate';
import { requireAuth } from '../middleware/auth';
import * as schemas from '../validators/schemas';

const router = Router();

router.use(requireAuth);

/**
 * @openapi
 * /api/sites:
 *   get:
 *     tags: [Sites]
 *     summary: List your sites
 *     security: [{ cookieAuth: [] }]
 *     responses:
 *       200:
 *         description: Your sites, newest first
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 sites:
 *                   type: array
 *                   items: { $ref: '#/components/schemas/Site' }
 */
router.get('/', ctrl.list);

/**
 * @openapi
 * /api/sites:
 *   post:
 *     tags: [Sites]
 *     summary: Add a site and get its snippet
 *     security: [{ cookieAuth: [] }]
 *     requestBody:
 *       required: true
 *       content:
 *         application/json:
 *           schema:
 *             type: object
 *             required: [name, url]
 *             properties:
 *               name: { type: string, example: Client landing page }
 *               url: { type: string, example: mysite.webflow.io }
 *     responses:
 *       201:
 *         description: Site created. The response includes the one-line snippet to paste into the site.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 site: { $ref: '#/components/schemas/Site' }
 */
router.post('/', validate(schemas.createSite), ctrl.create);

/**
 * @openapi
 * /api/sites/{id}:
 *   get:
 *     tags: [Sites]
 *     summary: Get one site (poll this to see whether the snippet is connected)
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: The site. verified becomes true once the snippet has loaded on a page.
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 site: { $ref: '#/components/schemas/Site' }
 *       404: { description: Site not found }
 */
router.get('/:id', ctrl.get);

/**
 * @openapi
 * /api/sites/{id}:
 *   delete:
 *     tags: [Sites]
 *     summary: Delete a site, its changes and their flags
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200: { description: Deleted }
 *       404: { description: Site not found }
 */
router.delete('/:id', ctrl.remove);

/**
 * @openapi
 * /api/sites/{id}/edit-link:
 *   post:
 *     tags: [Sites]
 *     summary: Get a short-lived link that opens the site in edit mode
 *     description: >
 *       The link is the site's own URL plus a flagless_edit token. The snippet already on the page shows
 *       the editor toolbar when it sees the token. The session is refreshed while the editor is used, so it
 *       does not expire mid-edit; it is capped in total by EDIT_SESSION_MAX_HOURS.
 *     security: [{ cookieAuth: [] }]
 *     parameters:
 *       - { in: path, name: id, required: true, schema: { type: string, format: uuid } }
 *     responses:
 *       200:
 *         description: The edit link
 *         content:
 *           application/json:
 *             schema:
 *               type: object
 *               properties:
 *                 url: { type: string }
 *                 expiresIn: { type: string, example: 30m }
 */
router.post('/:id/edit-link', ctrl.editLink);

export default router;
