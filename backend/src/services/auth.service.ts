import bcrypt from 'bcryptjs';
import jwt, { SignOptions } from 'jsonwebtoken';
import env from '../config/env';
import { User } from '../models';
import { AppError } from '../utils/errors';
import type { LoginInput, SignupInput } from '../validators/schemas';

export interface PublicUser {
  id: string;
  email: string;
  name: string | null;
}

export const publicUser = (u: User): PublicUser => ({ id: u.id, email: u.email, name: u.name });

export async function signup({ email, password, name }: SignupInput): Promise<User> {
  const existing = await User.findOne({ where: { email } });
  if (existing) throw new AppError(409, 'An account with this email already exists. Try signing in.');
  const passwordHash = await bcrypt.hash(password, 12);
  return User.create({ email, passwordHash, name: name || null });
}

export async function login({ email, password }: LoginInput): Promise<User> {
  const user = await User.findOne({ where: { email } });
  const ok = user !== null && (await bcrypt.compare(password, user.passwordHash));
  if (!user || !ok) throw new AppError(401, 'Email or password is incorrect.');
  return user;
}

export function signSession(user: User): string {
  return jwt.sign({ sub: user.id }, env.jwtSecret, { expiresIn: env.jwtExpiresIn } as SignOptions);
}
