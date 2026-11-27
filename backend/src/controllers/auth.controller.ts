import type { CookieOptions, Response } from 'express';
import env from '../config/env';
import { currentUser } from '../middleware/auth';
import * as authService from '../services/auth.service';
import { asyncHandler } from '../utils/errors';
import type { LoginInput, SignupInput } from '../validators/schemas';
import type { User } from '../models/user.model';

const cookieOptions = (): CookieOptions => ({
  httpOnly: true,
  secure: env.cookie.secure,
  sameSite: env.cookie.sameSite,
  domain: env.cookie.domain,
  maxAge: env.cookie.maxAgeMs,
  path: '/',
});

const startSession = (res: Response, user: User): void => {
  res.cookie(env.cookie.name, authService.signSession(user), cookieOptions());
};

export const signup = asyncHandler(async (req, res) => {
  const user = await authService.signup(req.body as SignupInput);
  startSession(res, user);
  res.status(201).json({ user: authService.publicUser(user) });
});

export const login = asyncHandler(async (req, res) => {
  const user = await authService.login(req.body as LoginInput);
  startSession(res, user);
  res.json({ user: authService.publicUser(user) });
});

export const logout = asyncHandler(async (_req, res) => {
  const { maxAge: _maxAge, ...opts } = cookieOptions();
  res.clearCookie(env.cookie.name, opts);
  res.json({ ok: true });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ user: authService.publicUser(currentUser(req)) });
});
