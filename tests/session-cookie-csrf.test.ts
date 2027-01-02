import { describe, it, expect } from 'vitest'
import { buildSessionCookie } from '@/lib/session-cookie'
import { checkSameOrigin } from '@/lib/csrf'
import { shouldReuseSession } from '@/lib/session-reuse'

describe('session cookie attributes', () => {
  it('production (Pi Browser iframe): SameSite=None; Secure; Partitioned', () => {
    const c = buildSessionCookie('abc', 604800, { production: true, hostHeader: 'anas.example.com' })
    expect(c).toContain('pi_sid=abc')
    expect(c).toContain('SameSite=None')
    expect(c).toContain('Secure')
    expect(c).toContain('Partitioned')
    expect(c).toContain('HttpOnly')
    expect(c).toContain('Path=/')
    expect(c).toContain('Max-Age=604800')
    expect(c).not.toContain('SameSite=Lax')
  })

  it('logout clearing cookie carries the same cross-site attributes', () => {
    const c = buildSessionCookie('', 0, { production: true, hostHeader: 'anas.example.com' })
    expect(c).toContain('pi_sid=;')
    expect(c).toContain('SameSite=None')
    expect(c).toContain('Secure')
    expect(c).toContain('Partitioned')
    expect(c).toContain('Max-Age=0')
  })

  it('local development: SameSite=Lax without Secure/Partitioned', () => {
    for (const hostHeader of ['localhost:3000', '127.0.0.1:3000']) {
      const c = buildSessionCookie('abc', 60, { production: true, hostHeader })
      expect(c).toContain('SameSite=Lax')
      expect(c).not.toContain('Secure')
      expect(c).not.toContain('Partitioned')
    }
    const dev = buildSessionCookie('abc', 60, { production: false, hostHeader: 'anas.example.com' })
    expect(dev).toContain('SameSite=Lax')
    expect(dev).not.toContain('Secure')
  })
})

function req(headers: Record<string, string>) {
  return new Request('https://anas.example.com/api/orders', { method: 'POST', headers })
}

describe('CSRF origin check (compensates SameSite=None)', () => {
  it('allows same-host Origin (our page inside Pi Browser iframe)', () => {
    expect(checkSameOrigin(req({ host: 'anas.example.com', origin: 'https://anas.example.com' })).ok).toBe(true)
  })

  it('rejects a foreign Origin even though the cookie would be sent', () => {
    const r = checkSameOrigin(req({ host: 'anas.example.com', origin: 'https://evil.example' }))
    expect(r.ok).toBe(false)
    expect(r.reason).toBe('foreign_origin')
  })

  it('falls back to Referer when Origin is absent', () => {
    expect(checkSameOrigin(req({ host: 'anas.example.com', referer: 'https://anas.example.com/profile' })).ok).toBe(true)
    expect(checkSameOrigin(req({ host: 'anas.example.com', referer: 'https://evil.example/x' })).ok).toBe(false)
  })

  it('accepts x-forwarded-host when a proxy presents a different Host', () => {
    expect(checkSameOrigin(req({ host: 'internal.vercel.app', 'x-forwarded-host': 'anas.example.com', origin: 'https://anas.example.com' })).ok).toBe(true)
    expect(checkSameOrigin(req({ host: 'internal.vercel.app', 'x-forwarded-host': 'anas.example.com, proxy.example', origin: 'https://anas.example.com' })).ok).toBe(true)
    expect(checkSameOrigin(req({ host: 'internal.vercel.app', 'x-forwarded-host': 'anas.example.com', origin: 'https://evil.example' })).ok).toBe(false)
  })

  it('rejects missing Origin+Referer unless Sec-Fetch-Site proves same-origin', () => {
    expect(checkSameOrigin(req({ host: 'anas.example.com' })).ok).toBe(false)
    expect(checkSameOrigin(req({ host: 'anas.example.com', 'sec-fetch-site': 'same-origin' })).ok).toBe(true)
    expect(checkSameOrigin(req({ host: 'anas.example.com', 'sec-fetch-site': 'cross-site' })).ok).toBe(false)
  })
})

describe('session reuse decision', () => {
  it('reuses only the same Pi user session', () => {
    expect(shouldReuseSession({ uid: 'u1', username: 'a' }, 'u1')).toBe(true)
    expect(shouldReuseSession({ uid: 'u2', username: 'b' }, 'u1')).toBe(false)
    expect(shouldReuseSession(null, 'u1')).toBe(false)
    expect(shouldReuseSession({}, 'u1')).toBe(false)
    // Unknown Pi uid must never reuse an existing session (another person
    // on the same device would inherit it).
    expect(shouldReuseSession({ uid: 'u1' }, null)).toBe(false)
    expect(shouldReuseSession({ uid: 'u1' }, undefined)).toBe(false)
    expect(shouldReuseSession({ uid: 'u1' }, '')).toBe(false)
  })
})
