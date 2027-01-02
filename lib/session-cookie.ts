// Session cookie attributes.
//
// The app runs inside Pi Browser in a cross-site iframe, so a SameSite=Lax
// cookie is NOT sent back on iframe loads or fetches: login succeeded, but
// the header still showed "تسجيل الدخول" after refresh and every session API
// would have failed the same way. Production therefore uses
// SameSite=None; Secure, which is the standard attribute pair for a cookie
// that must travel in a cross-site iframe.
//
// Partitioned (CHIPS) is added in production: it is the standard Chromium
// mechanism for third-party/iframe cookies, requires Secure + SameSite=None
// + Path=/, and scopes the cookie to the top-level site (Pi Browser), which
// is exactly the context it is used in. Browsers that do not understand the
// attribute ignore it and fall back to plain SameSite=None behaviour. The
// clearing cookie on logout MUST carry the same attributes, otherwise the
// partitioned cookie is not cleared.
//
// Because SameSite=None removes the browser's built-in CSRF barrier, every
// state-changing API compensates with an Origin/Referer check (lib/csrf.ts).
//
// Local development over http://localhost cannot use SameSite=None (it
// requires Secure), so it keeps SameSite=Lax without Secure.
export function isLocalHost(hostHeader: string | null | undefined): boolean {
  const host = (hostHeader || '').toLowerCase()
  return host.includes('localhost') || host.includes('127.0.0.1')
}

export function buildSessionCookie(
  value: string,
  maxAgeSeconds: number,
  opts: { production: boolean; hostHeader?: string | null },
): string {
  const crossSite = opts.production && !isLocalHost(opts.hostHeader)
  if (crossSite) {
    return `pi_sid=${value}; Path=/; HttpOnly; SameSite=None; Secure; Partitioned; Max-Age=${maxAgeSeconds}`
  }
  return `pi_sid=${value}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSeconds}`
}

export function sessionCookieForRequest(
  req: Request,
  value: string,
  maxAgeSeconds: number,
): string {
  return buildSessionCookie(value, maxAgeSeconds, {
    production: process.env.NODE_ENV === 'production',
    hostHeader: req.headers.get('host'),
  })
}
