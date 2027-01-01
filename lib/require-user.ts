import 'server-only'
import { getCurrentUser } from './get-current-user'
import { getDbUserByPiUid } from './db'

// Returns the database user row, or null when there is no session, no matching
// user row, or the account is not active (suspended users must not act).
export async function requireDbUser() {
  const sessionUser: any = await getCurrentUser()
  if (!sessionUser) return null
  const piUid = String(sessionUser.uid || sessionUser.id || '')
  if (!piUid) return null
  const dbUser: any = await getDbUserByPiUid(piUid)
  if (!dbUser) return null
  if (dbUser.status && dbUser.status !== 'active') return null
  return dbUser
}
