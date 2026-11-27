import type { RequestHandler } from 'express';
import type { ZodTypeAny } from 'zod';
import { AppError } from '../utils/errors';

// Validates req.body against a zod schema and replaces it with the parsed, typed value.
const validate =
  (schema: ZodTypeAny): RequestHandler =>
  (req, _res, next) => {
    const parsed = schema.safeParse(req.body);
    if (!parsed.success) {
      const details = parsed.error.issues.map((i) => ({ field: i.path.join('.'), message: i.message }));
      const first = details[0];
      return next(new AppError(400, first ? `${first.field || 'body'}: ${first.message}` : 'Invalid request', details));
    }
    req.body = parsed.data;
    next();
  };

export default validate;
