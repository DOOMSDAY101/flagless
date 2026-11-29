const BACKEND = (process.env.BACKEND_URL || 'http://localhost:4000').replace(/\/$/, '');

/** @type {import('next').NextConfig} */
module.exports = {
  reactStrictMode: true,
  // The dashboard talks to the Node API through this proxy, so the session cookie stays first-party.
  async rewrites() {
    return [{ source: '/api/:path*', destination: `${BACKEND}/api/:path*` }];
  },
};
