import { NextResponse } from 'next/server';
import type { NextRequest } from 'next/server';

// Quick guard: no session cookie, no dashboard. The pages also handle expired sessions on their own.
export function middleware(req: NextRequest) {
  const cookie = process.env.COOKIE_NAME || 'fl_session';
  if (!req.cookies.get(cookie)) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/dashboard/:path*', '/sites/:path*'] };
