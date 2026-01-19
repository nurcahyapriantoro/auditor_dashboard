import { NextRequest, NextResponse } from 'next/server';

const AUTH_ENABLED = (process.env.NEXT_PUBLIC_AUTH_ENABLED || 'false').toLowerCase() === 'true';

export function middleware(req: NextRequest) {
  if (!AUTH_ENABLED) return NextResponse.next();

  const { pathname, search } = req.nextUrl;

  // Root always starts at login (avoid looping back to '/').
  if (pathname === '/') {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', '/dashboard');
    return NextResponse.redirect(url);
  }

  // Allow the login page and Next internals.
  if (
    pathname.startsWith('/login') ||
    pathname.startsWith('/_next') ||
    pathname.startsWith('/favicon') ||
    pathname.startsWith('/uploads')
  ) {
    return NextResponse.next();
  }

  // UX-only guard cookie (backend cookie is on API domain).
  const hasUxCookie = req.cookies.get('acc_logged_in')?.value === '1';
  if (!hasUxCookie) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.searchParams.set('next', pathname + search);
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/((?!api).*)'],
};
