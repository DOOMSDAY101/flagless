import type { Request } from 'express';
import jwt from 'jsonwebtoken';
import env from '../config/env';
import { Site, User } from '../models';
import { AppError, asyncHandler } from '../utils/errors';

interface SessionPayload {
  sub: string;
}
interface EditPayload {
  typ: string;
  siteId: string;
  userId: string;
  startedAt?: number;
}

function readSessionToken(req: Request): string | null {
  const fromCookie = req.cookies?.[env.cookie.name] as string | undefined;
  if (fromCookie) return fromCookie;
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

// Dashboard routes: JWT stored in an httpOnly cookie.
export const requireAuth = asyncHandler(async (req, _res, next) => {
  const token = readSessionToken(req);
  if (!token) throw new AppError(401, 'Please sign in.');
  let payload: SessionPayload;
  try {
    payload = jwt.verify(token, env.jwtSecret) as unknown as SessionPayload;
  } catch {
    throw new AppError(401, 'Your session has expired. Please sign in again.');
  }
  const user = await User.findByPk(payload.sub);
  if (!user) throw new AppError(401, 'Your session has expired. Please sign in again.');
  req.user = user;
  next();
});

// In-page editor routes: short-lived edit token (Bearer) tied to one site.
export const requireEditToken = asyncHandler(async (req, _res, next) => {
  const h = req.headers.authorization || '';
  if (!h.startsWith('Bearer ')) throw new AppError(401, 'Missing edit token.');
  let payload: EditPayload;
  try {
    payload = jwt.verify(h.slice(7), env.editTokenSecret) as unknown as EditPayload;
  } catch {
    throw new AppError(401, 'This edit link is invalid or has expired. Open a new one from your dashboard.');
  }
  if (payload.typ !== 'edit') throw new AppError(401, 'Invalid edit token.');
  if (typeof payload.startedAt === 'number' && Date.now() - payload.startedAt > env.editSessionMaxHours * 3600000) {
    throw new AppError(401, 'This editing session has reached its time limit. Open it again from your dashboard.');
  }
  const site = await Site.findByPk(payload.siteId);
  if (!site || site.userId !== payload.userId) throw new AppError(401, 'Invalid edit token.');
  req.site = site;
  // Old tokens carry no startedAt, so treat them as just started.
  req.editStartedAt = typeof payload.startedAt === 'number' ? payload.startedAt : Date.now();
  next();
});

// Typed accessors for handlers that sit behind the middleware above.
export function currentUser(req: Request): User {
  if (!req.user) throw new AppError(401, 'Please sign in.');
  return req.user;
}
export function currentSite(req: Request): Site {
  if (!req.site) throw new AppError(401, 'Missing edit token.');
  return req.site;
}
