import 'server-only'
// Server-only Supabase PostgREST access. No key is ever sent to the client.
const url = () => (process.env.SUPABASE_URL || '').replace(/\/$/, '')
const key = () => process.env.SUPABASE_SERVICE_ROLE_KEY || ''
export const dbConfigured = () => Boolean(url() && key())
// New sb_secret_/sb_publishable_ keys are opaque, not JWTs: Supabase
// requires them on the apikey header only. Legacy service_role JWT keys
// are sent in both apikey and Authorization: Bearer.
export function supabaseAuthHeaders(k: string): Record<string, string> {
  return k.startsWith('sb_') ? { apikey: k } : { apikey: k, Authorization: `Bearer ${k}` }
}
export async function dbRest(path: string, init: RequestInit = {}) {
  const res = await fetch(`${url()}/rest/v1/${path}`, { ...init, headers: { ...supabaseAuthHeaders(key()), 'Content-Type': 'application/json', Prefer: 'return=representation', ...(init.headers || {}) } })
  if (!res.ok) {
    // Surface PostgREST status/code/message only (never the key or payload)
    // so server logs show why sign-in failed instead of a bare 500.
    // Code only: PostgREST message/detail can carry row values (e.g. a
    // pi_uid in a unique-conflict), so never put them in an error/log.
    let detail = ''
    try {
      const body: any = await res.json()
      detail = body?.code ? String(body.code) : ''
    } catch {}
    throw new Error(`DB ${res.status}${detail ? ` ${detail}` : ''}`)
  }
  const text = await res.text(); return text ? JSON.parse(text) : null
}
export async function upsertUserRole(piUid: string, username?: string) {
  if (!dbConfigured()) return { id: null as string | null, role: 'user' }
  const rows = await dbRest('users?on_conflict=pi_uid', { method: 'POST', headers: { Prefer: 'resolution=merge-duplicates,return=representation' }, body: JSON.stringify({ pi_uid: piUid, pi_username: username || null, updated_at: new Date().toISOString() }) })
  return { id: rows?.[0]?.id || null, role: rows?.[0]?.role || 'user' }
}
export async function getUserRole(piUid: string) {
  if (!dbConfigured()) return 'user'
  const rows = await dbRest(`users?pi_uid=eq.${encodeURIComponent(piUid)}&select=role`)
  return rows?.[0]?.role || 'user'
}
export async function dbCreateSession(tokenHash: string, payload: any, ttl: number, userId?: string | null) {
  await dbRest('sessions', { method: 'POST', body: JSON.stringify({ token_hash: tokenHash, user_id: userId || null, payload, expires_at: new Date(Date.now() + ttl * 1000).toISOString() }) })
}
export async function dbGetSession(tokenHash: string) {
  const rows = await dbRest(`sessions?token_hash=eq.${encodeURIComponent(tokenHash)}&revoked_at=is.null&expires_at=gt.${encodeURIComponent(new Date().toISOString())}&select=payload`)
  return rows?.[0]?.payload || null
}
export async function dbDestroySession(tokenHash: string) {
  await dbRest(`sessions?token_hash=eq.${encodeURIComponent(tokenHash)}`, { method: 'PATCH', body: JSON.stringify({ revoked_at: new Date().toISOString() }) })
}

export async function getDbUserByPiUid(piUid:string){ if(!dbConfigured()) return null; const rows=await dbRest(`users?pi_uid=eq.${encodeURIComponent(piUid)}&select=id,pi_uid,pi_username,role,status`); return rows?.[0]||null }

export async function dbPatch(path: string, body: any) {
  return dbRest(path, { method: 'PATCH', body: JSON.stringify(body) })
}

// Conditional update: only flips an active, non-deleted listing to reserved.
// Returns the updated row, or null when another buyer got there first.
export async function reserveListing(listingId: string) {
  const rows = await dbRest(
    `listings?id=eq.${encodeURIComponent(listingId)}&status=eq.active&deleted_at=is.null`,
    { method: 'PATCH', body: JSON.stringify({ status: 'reserved', updated_at: new Date().toISOString() }) },
  )
  return rows?.[0] || null
}

export async function setListingStatus(listingId: string, status: string, from?: string) {
  const guard = from ? `&status=eq.${encodeURIComponent(from)}` : ''
  const rows = await dbRest(`listings?id=eq.${encodeURIComponent(listingId)}${guard}`, {
    method: 'PATCH',
    body: JSON.stringify({ status, updated_at: new Date().toISOString() }),
  })
  return rows?.[0] || null
}

export async function getOrderListingIds(orderId: string): Promise<string[]> {
  const rows = await dbRest(`order_items?order_id=eq.${encodeURIComponent(orderId)}&select=listing_id`)
  return (rows || []).map((r: any) => String(r.listing_id)).filter(Boolean)
}

// Exact row count via PostgREST HEAD + Prefer: count=exact (Content-Range).
// Returns null when the DB is not configured or the count cannot be read, so
// callers can show an honest empty state instead of a fake zero.
export async function dbCount(path: string): Promise<number | null> {
  if (!dbConfigured()) return null
  try {
    const res = await fetch(`${url()}/rest/v1/${path}`, { method: 'HEAD', headers: { ...supabaseAuthHeaders(key()), Prefer: 'count=exact' } })
    if (!res.ok) return null
    const range = res.headers.get('content-range') || ''
    const total = Number(range.split('/')[1])
    return Number.isFinite(total) ? total : null
  } catch { return null }
}
