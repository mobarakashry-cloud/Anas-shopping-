// CSRF compensation for the SameSite=None session cookie (see
// lib/session-cookie.ts). With SameSite=None the browser will attach the
// session cookie to cross-site requests, so every state-changing API must
// verify the request really came from our own pages.
//
// Rule: the Origin header (falling back to Referer) must name the same host
// as the request's Host header. A foreign Origin/Referer is rejected.
//
// Missing Origin AND Referer: rejected, unless Sec-Fetch-Site says
// "same-origin". Reasoning: every legitimate client of these APIs is our own
// page doing a same-origin fetch inside Pi Browser (Chromium-based) or a
// normal browser, and browsers always send Origin on POST/PATCH/DELETE
// fetches; Sec-Fetch-Site is a second browser-supplied signal for the same
// fact. A request with neither signal is not our page (curl, a cross-site
// form in an old engine, a script), and accepting it would reopen exactly
// the CSRF hole SameSite=None creates. If Pi Browser is ever observed
// stripping both headers, revisit this with evidence, not by assumption.
export type OriginCheck = { ok: boolean; reason: string }

function hostOf(urlValue: string | null): string | null {
  if (!urlValue) return null
  try {
    return new URL(urlValue).host.toLowerCase()
  } catch {
    return null
  }
}

export function checkSameOrigin(req: Request): OriginCheck {
  const host = (req.headers.get('host') || '').toLowerCase()
  if (!host) return { ok: false, reason: 'missing_host' }

  const originHost = hostOf(req.headers.get('origin'))
  if (originHost) {
    return originHost === host
      ? { ok: true, reason: 'origin_match' }
      : { ok: false, reason: 'foreign_origin' }
  }

  const refererHost = hostOf(req.headers.get('referer'))
  if (refererHost) {
    return refererHost === host
      ? { ok: true, reason: 'referer_match' }
      : { ok: false, reason: 'foreign_referer' }
  }

  const secFetchSite = (req.headers.get('sec-fetch-site') || '').toLowerCase()
  if (secFetchSite === 'same-origin') return { ok: true, reason: 'sec_fetch_same_origin' }

  return { ok: false, reason: 'missing_origin' }
}
