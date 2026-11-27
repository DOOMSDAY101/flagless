import path from 'path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import morgan from 'morgan';
import swaggerUi from 'swagger-ui-express';

import env from './config/env';
import swaggerSpec from './config/swagger';
import { errorHandler, notFound } from './middleware/error';
import routes from './routes';

const app = express();

app.use(morgan('dev'));
app.use(helmet({ contentSecurityPolicy: false, crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(express.json({ type: ['application/json', 'text/plain'], limit: '100kb' }));
app.use(cookieParser());

// Public routes are called from customers' websites, so they accept any origin (no cookies).
// Everything else is only for the dashboard.
const publicCors = cors({ origin: '*', allowedHeaders: ['Content-Type', 'Authorization'], maxAge: 600 });
const dashboardCors = cors({ origin: env.frontendUrl, credentials: true });
app.use((req, res, next) => (req.path.startsWith('/api/public') ? publicCors : dashboardCors)(req, res, next));

app.get('/health', (_req, res) => {
  res.json({ ok: true });
});

// snippet.ts is compiled to backend/public/snippet.js by `npm run build:snippet`.
// This path works both from src/ (tsx) and from dist/ (compiled build).
const snippetPath = path.resolve(__dirname, '../public/snippet.js');
app.get('/snippet.js', (_req, res) => {
  res.type('application/javascript');
  res.set('Cache-Control', 'no-cache');
  res.sendFile(snippetPath);
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec, { customSiteTitle: 'Flagless API' }));
app.use('/api', routes);

app.use(notFound);
app.use(errorHandler);

export default app;
