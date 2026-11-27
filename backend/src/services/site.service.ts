import crypto from 'crypto';
import jwt, { SignOptions } from 'jsonwebtoken';
import { col, fn } from 'sequelize';
import env from '../config/env';
import { Change, Site } from '../models';
import type { SiteDTO } from '../types';
import { AppError } from '../utils/errors';
import type { CreateSiteInput } from '../validators/schemas';
import * as flagsmith from './flagsmith.service';

function normalizeUrl(input: string): string {
  let raw = input.trim();
  if (!/^https?:\/\//i.test(raw)) {
    const isLocal = /^(localhost|127\.0\.0\.1)(:|\/|$)/i.test(raw);
    raw = `${isLocal ? 'http' : 'https'}://${raw}`;
  }
  let u: URL;
  try {
    u = new URL(raw);
  } catch {
    throw new AppError(400, 'That site address does not look right. Try something like mysite.webflow.io');
  }
  if (!u.hostname.includes('.') && u.hostname !== 'localhost') {
    throw new AppError(400, 'That site address does not look right. Try something like mysite.webflow.io');
  }
  return u.toString().replace(/\/$/, '');
}

const snippetFor = (site: Site): string =>
  `<script src="${env.publicApiUrl}/snippet.js" data-site="${site.siteKey}"></script>`;

export function serialize(site: Site, extra: Partial<SiteDTO> = {}): SiteDTO {
  return {
    id: site.id,
    name: site.name,
    url: site.url,
    siteKey: site.siteKey,
    verified: Boolean(site.verifiedAt),
    lastSeenAt: site.lastSeenAt ?? null,
    createdAt: site.createdAt,
    snippet: snippetFor(site),
    ...extra,
  };
}

export async function create(userId: string, { name, url }: CreateSiteInput): Promise<SiteDTO> {
  const site = await Site.create({
    userId,
    name,
    url: normalizeUrl(url),
    siteKey: crypto.randomBytes(5).toString('hex'),
  });
  return serialize(site);
}

export async function list(userId: string): Promise<SiteDTO[]> {
  const sites = await Site.findAll({ where: { userId }, order: [['createdAt', 'DESC']] });
  const counts = sites.length
    ? ((await Change.findAll({
        where: { siteId: sites.map((s) => s.id) },
        attributes: ['siteId', [fn('COUNT', col('id')), 'n']],
        group: ['siteId'],
        raw: true,
      })) as unknown as Array<{ siteId: string; n: string }>)
    : [];
  const byId = Object.fromEntries(counts.map((c) => [c.siteId, Number(c.n)]));
  return sites.map((s) => serialize(s, { changeCount: byId[s.id] || 0 }));
}

export async function getOwned(userId: string, id: string): Promise<Site> {
  const site = await Site.findOne({ where: { id, userId } });
  if (!site) throw new AppError(404, 'Site not found.');
  return site;
}

export async function get(userId: string, id: string): Promise<SiteDTO> {
  return serialize(await getOwned(userId, id));
}

export async function remove(userId: string, id: string): Promise<void> {
  const site = await getOwned(userId, id);
  const changes = await Change.findAll({ where: { siteId: site.id } });
  for (const c of changes) await flagsmith.removeChange(c);
  await site.destroy();
}

// Called every time the snippet loads on the site. This is what "Verify" waits for.
export async function touch(site: Site): Promise<void> {
  const now = new Date();
  site.lastSeenAt = now;
  if (!site.verifiedAt) site.verifiedAt = now;
  await site.save();
}

// Signs an edit token. startedAt is carried in the token so the session can be refreshed
// without extending past the EDIT_SESSION_MAX_HOURS cap.
export function signEditToken(site: Site, startedAt: number = Date.now()): string {
  return jwt.sign(
    { typ: 'edit', siteId: site.id, userId: site.userId, startedAt },
    env.editTokenSecret,
    { expiresIn: env.editTokenExpiresIn } as SignOptions
  );
}

export function createEditLink(site: Site): { url: string; expiresIn: string } {
  const token = signEditToken(site);
  const url = new URL(site.url);
  url.searchParams.set('flagless_edit', token);
  return { url: url.toString(), expiresIn: env.editTokenExpiresIn };
}
