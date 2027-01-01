// Usage (owner only, env already set): node scripts/set-admin.mjs <pi_uid> [admin|user]
const [piUid, role = 'admin'] = process.argv.slice(2)
const url = (process.env.SUPABASE_URL || '').replace(/\/$/, ''), key = process.env.SUPABASE_SERVICE_ROLE_KEY || ''
if (!piUid || !url || !key || !['admin','user'].includes(role)) { console.error('Missing pi_uid, SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, or bad role'); process.exit(1) }
// New sb_ keys are opaque (not JWTs): apikey header only. Legacy JWT: both.
const authHeaders = key.startsWith('sb_') ? { apikey: key } : { apikey: key, Authorization: `Bearer ${key}` }
const res = await fetch(`${url}/rest/v1/users?pi_uid=eq.${encodeURIComponent(piUid)}`, { method: 'PATCH', headers: { ...authHeaders, 'Content-Type': 'application/json', Prefer: 'return=representation' }, body: JSON.stringify({ role }) })
if (!res.ok) { console.error('Failed', res.status); process.exit(1) }
const rows = await res.json(); console.log(rows.length ? `role=${role} set for ${piUid}` : 'No user found; sign in once first')
