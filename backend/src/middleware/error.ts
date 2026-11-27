import type { ErrorRequestHandler, RequestHandler } from 'express';
import { AppError } from '../utils/errors';

export const notFound: RequestHandler = (req, _res, next) => {
  next(new AppError(404, `Route not found: ${req.method} ${req.originalUrl}`));
};

interface HttpLikeError extends Error {
  status?: number;
  type?: string;
  details?: unknown;
}

export const errorHandler: ErrorRequestHandler = (err: HttpLikeError, _req, res, _next) => {
  let status = err.status || 500;
  let message = err.message || 'Something went wrong';

  if (err.name === 'SequelizeUniqueConstraintError') {
    status = 409;
    message = 'That already exists.';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Request body is not valid JSON.';
  }

  if (status >= 500) {
    console.error(err);
    if (!err.status) message = 'Something went wrong on our side.';
  }

  res.status(status).json({ error: { message, details: err.details } });
};
