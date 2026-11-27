import 'dotenv/config';

const bool = (v: string | undefined, d = false): boolean =>
  v === undefined || v === '' ? d : ['1', 'true', 'yes'].includes(v.toLowerCase());

function required(name: string): string {
  const v = process.env[name];
  if (!v) {
    console.error(`Missing required environment variable ${name}. Check backend/.env`);
    process.exit(1);
  }
  return v;
}

type SameSite = 'lax' | 'strict' | 'none';

const sessionDays = parseInt(process.env.SESSION_DAYS || '7', 10);

const env = {
  nodeEnv: process.env.NODE_ENV || 'development',
  port: parseInt(process.env.PORT || '4000', 10),

  databaseUrl: required('DATABASE_URL'),
  databaseSsl: bool(process.env.DATABASE_SSL),

  jwtSecret: required('JWT_SECRET'),
  sessionDays,
  jwtExpiresIn: `${sessionDays}d`,
  editTokenSecret: required('EDIT_TOKEN_SECRET'),
  editTokenExpiresIn: process.env.EDIT_TOKEN_EXPIRES_IN || '30m',
  editSessionMaxHours: parseFloat(process.env.EDIT_SESSION_MAX_HOURS || '8'),

  cookie: {
    name: process.env.COOKIE_NAME || 'fl_session',
    secure: bool(process.env.COOKIE_SECURE),
    sameSite: (process.env.COOKIE_SAMESITE || 'lax') as SameSite,
    domain: process.env.COOKIE_DOMAIN || undefined,
    maxAgeMs: sessionDays * 24 * 60 * 60 * 1000,
  },

  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/$/, ''),
  publicApiUrl: (process.env.PUBLIC_API_URL || 'http://localhost:4000').replace(/\/$/, ''),

  flagsmith: {
    apiUrl: required('FLAGSMITH_API_URL').replace(/\/$/, ''),
    adminToken: required('FLAGSMITH_ADMIN_TOKEN'),
    adminScheme: process.env.FLAGSMITH_ADMIN_AUTH_SCHEME || 'Api-Key',
    projectId: required('FLAGSMITH_PROJECT_ID'),
    environmentKey: required('FLAGSMITH_ENVIRONMENT_KEY'),
  },
};

export default env;
