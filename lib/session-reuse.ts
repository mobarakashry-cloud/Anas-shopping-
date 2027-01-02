// Decide whether an existing server session can be reused instead of POSTing
// a fresh Pi login (which created a new DB session row on every page load).
// Reuse only when /api/auth/me returns a user AND it is the same Pi user who
// just authenticated in the SDK; a different user must go through login so
// the session is replaced, never silently kept.
export function shouldReuseSession(meUser: any, piUid: string | null | undefined): boolean {
  if (!meUser) return false
  const meUid = String(meUser.uid ?? meUser.id ?? '')
  if (!meUid) return false
  if (!piUid) return false // unknown Pi user: never reuse another session
  return meUid === String(piUid)
}
