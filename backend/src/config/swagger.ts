import path from 'path';
import swaggerJsdoc from 'swagger-jsdoc';
import env from './env';

const routesDir = path.resolve(__dirname, '../routes').split(path.sep).join('/');

const swaggerSpec = swaggerJsdoc({
  definition: {
    openapi: '3.0.3',
    info: {
      title: 'Flagless API',
      version: '1.0.0',
      description:
        'Backend for Flagless: manage sites, changes and tests. Dashboard routes use the session cookie. ' +
        "Public routes are called by the Flagless snippet running in visitors' browsers and by the in-page editor.",
    },
    servers: [{ url: env.publicApiUrl }],
    components: {
      securitySchemes: {
        cookieAuth: { type: 'apiKey', in: 'cookie', name: env.cookie.name },
        editToken: { type: 'http', scheme: 'bearer', description: 'Short-lived edit token from POST /api/sites/{id}/edit-link' },
      },
      schemas: {
        Error: {
          type: 'object',
          properties: { error: { type: 'object', properties: { message: { type: 'string' }, details: {} } } },
        },
        User: {
          type: 'object',
          properties: { id: { type: 'string', format: 'uuid' }, email: { type: 'string' }, name: { type: 'string', nullable: true } },
        },
        Audience: {
          type: 'object',
          properties: {
            device: { type: 'string', enum: ['mobile', 'desktop'] },
            visitor: { type: 'string', enum: ['new', 'returning'] },
            language: { type: 'string', example: 'en' },
          },
        },
        ChangeInput: {
          type: 'object',
          required: ['name', 'kind', 'action'],
          properties: {
            name: { type: 'string' },
            kind: { type: 'string', enum: ['everyone', 'test', 'audience'] },
            action: { type: 'string', enum: ['text', 'color', 'hide', 'show', 'banner'] },
            target: { type: 'string', description: 'CSS selector of the element (not needed for banner)' },
            value: { type: 'string', description: 'New text, a color, or the banner message' },
            options: { type: 'object', description: 'color: {prop: "background-color"|"color"}; banner: {link, bg}' },
            audience: { $ref: '#/components/schemas/Audience' },
            splitPercent: { type: 'integer', minimum: 5, maximum: 95, description: 'Percent of visitors who see the new version (tests)' },
            goalSelector: { type: 'string', description: 'A click on this element counts as a win (tests)' },
            fallbackText: { type: 'string' },
          },
        },
        Change: {
          allOf: [
            { $ref: '#/components/schemas/ChangeInput' },
            {
              type: 'object',
              properties: {
                id: { type: 'string', format: 'uuid' },
                siteId: { type: 'string', format: 'uuid' },
                status: { type: 'string', enum: ['running', 'paused', 'completed'] },
                winner: { type: 'string', enum: ['A', 'B'], nullable: true },
                syncError: { type: 'string', nullable: true },
              },
            },
          ],
        },
        Release: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            siteId: { type: 'string', format: 'uuid' },
            changeId: { type: 'string', format: 'uuid' },
            changeName: { type: 'string' },
            action: { type: 'string', enum: ['created', 'edited', 'paused', 'resumed', 'rolled_out', 'restored', 'deleted'] },
            source: { type: 'string', enum: ['dashboard', 'editor'] },
            note: { type: 'string', nullable: true },
            before: { type: 'object', nullable: true },
            after: { type: 'object', nullable: true },
            createdAt: { type: 'string', format: 'date-time' },
            actor: {
              type: 'object',
              nullable: true,
              properties: {
                id: { type: 'string', format: 'uuid' },
                email: { type: 'string' },
              },
            },
          },
        },
        Site: {
          type: 'object',
          properties: {
            id: { type: 'string', format: 'uuid' },
            name: { type: 'string' },
            url: { type: 'string' },
            siteKey: { type: 'string' },
            verified: { type: 'boolean' },
            lastSeenAt: { type: 'string', format: 'date-time', nullable: true },
            snippet: { type: 'string' },
          },
        },
      },
    },
  },
  // .ts when running from source (tsx), .js when running the compiled build
  apis: [`${routesDir}/*.ts`, `${routesDir}/*.js`],
});

export default swaggerSpec;
