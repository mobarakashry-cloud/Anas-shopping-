import { cookies } from 'next/headers'
import { getSession } from './pi-session'
import { dbConfigured, getUserRole } from './db'

export async function getCurrentUser() {
  // Log the failing stage (never the cookie value) instead of swallowing
  // every error silently: a missing cookie inside the Pi Browser iframe and
  // a dead DB session look identical from the header otherwise.
  let stage = 'read_cookie'
  try {
    const cookieStore = await cookies()
    const sid = cookieStore.get('pi_sid')?.value
    if (!sid) return null
    stage = 'get_session'
    const session = await getSession(sid)
    const user = session?.user || session || null
    if (!user) return null
    // Role is read from the database on every request, never trusted from the
    // session payload, so a demotion takes effect immediately.
    const piUid = user.uid || user.id
    if (piUid && dbConfigured()) {
      stage = 'get_user_role'
      try {
        user.role = await getUserRole(String(piUid))
      } catch (e) {
        console.error('getCurrentUser role lookup failed', { stage, error: e instanceof Error ? e.message : String(e) })
        user.role = 'user'
      }
    }
    return user
  } catch (e) {
    console.error('getCurrentUser failed', { stage, error: e instanceof Error ? e.message : String(e) })
    return null
  }
}
