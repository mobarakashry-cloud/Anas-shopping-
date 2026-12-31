import { cookies } from 'next/headers'
import { getSession } from './pi-session'
import { dbConfigured, getUserRole } from './db'

export async function getCurrentUser() {
  try {
    const cookieStore = await cookies()
    const sid = cookieStore.get('pi_sid')?.value
    if (!sid) return null
    const session = await getSession(sid)
    const user = session?.user || session || null
    if (!user) return null
    // Role is read from the database on every request, never trusted from the
    // session payload, so a demotion takes effect immediately.
    const piUid = user.uid || user.id
    if (piUid && dbConfigured()) {
      try {
        user.role = await getUserRole(String(piUid))
      } catch (e) {
        user.role = 'user'
      }
    }
    return user
  } catch (e) {
    return null
  }
}
