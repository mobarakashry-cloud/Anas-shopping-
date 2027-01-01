import { NextResponse } from 'next/server'
import { getSession } from '@/lib/pi-session'
import { dbConfigured, getUserRole } from '@/lib/db'

export async function GET(req: Request) {
  try {
    const cookie = req.headers.get('cookie') || ''
    const match = cookie.match(/(?:^|; )pi_sid=([^;]+)/)
    const sid = match?.[1]
    if (!sid) return NextResponse.json({ user: null })

    const session = await getSession(sid)
    if (!session) return NextResponse.json({ user: null })

    const user = session.user || session
    const piUid = user?.uid || user?.id
    if (piUid && dbConfigured()) {
      try {
        user.role = await getUserRole(String(piUid))
      } catch (e) {
        user.role = 'user'
      }
    }
    return NextResponse.json({ user })
  } catch (err) {
    return NextResponse.json({ user: null }, { status: 500 })
  }
}
