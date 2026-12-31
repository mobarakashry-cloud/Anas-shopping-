// Server-only Supabase PostgREST access. No key is ever sent to the client.
const url = () => (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
export const dbConfigured = () => Boolean(url() && key())
async function rest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${url()}/rest/v1/${path}`, { ...init, headers: { apikey: key(), Authorization: `Bearer ${key()}`, 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } })
  if (!res.ok) throw new Error(`DB ${res.status}`)
  const text = await res.text(); return text ? JSON.parse(text) : null
}
export async function upsertUserRole(piUid: string, username?: string) {
  if (!dbConfigured()) return { id: null as string | null, role: 'user' }
  const rows = await rest('users?on_conflict=pi_uid', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ pi_uid: piUid, pi_username: username || null, updated_at: new Date().toISOString() }) })
  return { id: rows?.[0]?.id || null, role: rows?.[0]?.role || 'user' }
}
export async function getUserRole(piUid: string) {
  if (!dbConfigured()) return 'user'
  const rows = await rest(`users?pi_uid=eq.${encodeURIComponent(piUid)}&select=role`)
  return rows?.[0]?.role || 'user'
}
export async function dbCreateSession(tokenHash: string, payload: any, ttl: number, userId?: string | null) {
  await rest('sessions', { method: 'POST', body: JSON.stringify({ token_hash: tokenHash, user_id: userId || null, payload, expires_at: new Date(Date.now() + ttl * 1000).toISOString() }) })
}
export async function dbGetSession(tokenHash: string) {
  const rows = await rest(`sessions?token_hash=eq.${encodeURIComponent(tokenHash)}&revoked_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=payload`)
  return rows?.[0]?.payload || null
}
export async function dbDestroySession(tokenHash: string) {
  await rest(`sessions?token_hash=eq.${encodeURIComponent(tokenHash)}`, { method: 'PATCH', body: JSON.stringify({ revoked_at: new Date().toISOString() }) })
}
