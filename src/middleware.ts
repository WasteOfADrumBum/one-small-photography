import { defineMiddleware } from 'astro:middleware';
import { getSessionUser } from '@/lib/auth';

const MUTATING = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

/**
 * Sent with every page the server renders: no framing (clickjacking), no MIME sniffing.
 * The CSP also blocks plugins, <base> hijacking and forms posting off-site, which would
 * limit the damage if markup ever slipped through. Scripts are restricted by the CSP
 * Astro writes into each page as a <meta> tag (security.csp in astro.config.mjs), because
 * only Astro knows the hashes of its own scripts; a <meta> CSP can't set frame-ancestors,
 * so that part stays here.
 */
export const SECURITY_HEADERS = {
  'Content-Security-Policy':
    "frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'",
  'X-Frame-Options': 'DENY',
  'X-Content-Type-Options': 'nosniff',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
} as const;

/** One policy holding both sets of directives; ours wins where both name the same one. */
export function mergeCsp(existing: string, ours: string): string {
  const name = (d: string) => d.trim().split(/\s+/)[0]?.toLowerCase();
  const mine = new Set(ours.split(';').map(name));
  const kept = existing
    .split(';')
    .map((d) => d.trim())
    .filter((d) => d && !mine.has(name(d)));
  return [...kept, ours].join('; ');
}

const isProtected = (path: string) =>
  path === '/admin' || path.startsWith('/admin/') || path.startsWith('/api/admin/');

export const onRequest = defineMiddleware(async (context, next) => {
  context.locals.user = null;
  // Prerendered pages have no request cookies; only on-demand routes need a user.
  if (context.isPrerendered) return next();

  const { pathname } = context.url;

  // CSRF: Astro checks Origin for form posts; JSON API calls get the same check here.
  if (pathname.startsWith('/api/') && MUTATING.has(context.request.method)) {
    const origin = context.request.headers.get('origin');
    if (origin !== context.url.origin) return new Response('Forbidden', { status: 403 });
  }

  if (isProtected(pathname) || pathname.startsWith('/img/')) {
    context.locals.user = await getSessionUser(context.cookies);
  }

  if (isProtected(pathname) && !context.locals.user) {
    if (pathname.startsWith('/api/')) return new Response('Unauthorized', { status: 401 });
    return context.redirect(`/login?next=${encodeURIComponent(pathname)}`);
  }

  const response = await next();
  try {
    for (const [name, value] of Object.entries(SECURITY_HEADERS)) {
      // If Astro ever sends its script policy as a header instead of a <meta> tag, keep it.
      const existing = name === 'Content-Security-Policy' ? response.headers.get(name) : null;
      response.headers.set(name, existing ? mergeCsp(existing, value) : value);
    }
    if (isProtected(pathname)) response.headers.set('Cache-Control', 'private, no-store');
  } catch {
    // Some responses (redirects made with Response.redirect) have read-only headers.
  }
  return response;
});
