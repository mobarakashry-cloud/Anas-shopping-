import { NextResponse } from 'next/server'
import { destroySession } from '@/lib/pi-session'
import { sessionCookieForRequest } from '@/lib/session-cookie'
import { checkSameOrigin } from '@/lib/csrf'

export async function POST(req: Request) {
  try {
  if (!checkSameOrigin(req).ok) return NextResponse.json({ error: 'forbidden origin' }, { status: 403 })
    const cookie = req.headers.get('cookie') || ''
    const match = cookie.match(/(?:^|; )pi_sid=([^;]+)/)
    const sid = match?.[1]
    if (sid) await destroySession(sid)

    // Clearing cookie must carry the same attributes as the login cookie
    // (SameSite=None; Secure; Partitioned in production) or the partitioned
    // cookie survives logout.
    const cleared = sessionCookieForRequest(req, '', 0)
    return NextResponse.json({ ok: true }, { headers: { 'Set-Cookie': cleared } })
  } catch (err) {
    return NextResponse.json({ ok: false }, { status: 500 })
  }
}
