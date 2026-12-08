import { z } from 'zod';

const email = z.string().trim().toLowerCase().email('Enter a valid email address');
const password = z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password is too long');

export const signup = z.object({ email, password, name: z.string().trim().max(120).optional() });
export const login = z.object({ email, password: z.string().min(1, 'Enter your password') });

export const createSite = z.object({
  name: z.string().trim().min(1, 'Give your site a name').max(120),
  url: z.string().trim().min(3, 'Enter your site address').max(500),
});

const audience = z
  .object({
    device: z.enum(['mobile', 'desktop']).optional(),
    visitor: z.enum(['new', 'returning']).optional(),
    language: z.string().trim().max(10).optional(),
  })
  .default({});

const note = z.string().trim().max(200).optional();

const changeBase = z.object({
  name: z.string().trim().min(1).max(160),
  kind: z.enum(['everyone', 'test', 'audience']),
  action: z.enum(['text', 'color', 'hide', 'show', 'banner']),
  target: z.string().trim().max(1000).nullish(),
  value: z.string().trim().max(500).nullish(),
  options: z.record(z.any()).default({}),
  audience,
  splitPercent: z.number().int().min(5).max(95).default(50),
  goalSelector: z.string().trim().max(1000).nullish(),
  fallbackText: z.string().trim().max(200).nullish(),
  note,
});

export const createChange = changeBase.superRefine((c, ctx) => {
  if (c.action !== 'banner' && !c.target) {
    ctx.addIssue({ code: 'custom', path: ['target'], message: 'Pick the element you want to change' });
  }
  if (['text', 'color', 'banner'].includes(c.action) && !c.value) {
    ctx.addIssue({ code: 'custom', path: ['value'], message: 'Enter the new value' });
  }
  if (c.kind === 'test' && c.action !== 'banner' && !(c.goalSelector || c.target)) {
    ctx.addIssue({ code: 'custom', path: ['goalSelector'], message: 'Choose what counts as a win' });
  }
  if (c.kind === 'test' && c.action === 'banner' && !c.goalSelector) {
    ctx.addIssue({ code: 'custom', path: ['goalSelector'], message: 'Choose what counts as a win' });
  }
});

export const updateChange = z
  .object({
    name: z.string().trim().min(1).max(160),
    value: z.string().trim().max(500).nullable(),
    options: z.record(z.any()),
    audience,
    splitPercent: z.number().int().min(5).max(95),
    goalSelector: z.string().trim().max(1000).nullable(),
    note,
  })
  .partial();

export const rollout = z.object({ winner: z.enum(['A', 'B']), note });

export const restore = z.object({ releaseId: z.string().uuid(), note });

export const noteBody = z.preprocess((v) => v ?? {}, z.object({ note }));

export const listReleases = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).default(0),
  before: z.string().uuid().optional(),
  changeId: z.string().uuid().optional(),
  q: z.string().trim().max(120).optional(),
  action: z.enum(['created', 'edited', 'paused', 'resumed', 'rolled_out', 'restored', 'deleted']).optional(),
});

export const evaluate = z.object({
  site: z.string().min(1).max(64),
  visitorId: z.string().min(6).max(64),
  traits: z
    .object({
      device: z.string().max(20).optional(),
      visitor: z.string().max(20).optional(),
      language: z.string().max(10).optional(),
    })
    .default({}),
});

export const event = z.object({
  site: z.string().min(1).max(64),
  changeId: z.string().uuid(),
  visitorId: z.string().min(6).max(64),
  variant: z.enum(['A', 'B']),
  type: z.enum(['exposure', 'goal']),
});

export type SignupInput = z.infer<typeof signup>;
export type LoginInput = z.infer<typeof login>;
export type CreateSiteInput = z.infer<typeof createSite>;
export type CreateChangeInput = z.infer<typeof createChange>;
export type UpdateChangeInput = z.infer<typeof updateChange>;
export type RolloutInput = z.infer<typeof rollout>;
export type RestoreInput = z.infer<typeof restore>;
export type ListReleasesInput = z.infer<typeof listReleases>;
export type EvaluateInput = z.infer<typeof evaluate>;
export type EventInput = z.infer<typeof event>;
