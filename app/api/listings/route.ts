import { NextResponse } from 'next/server'
import { dbRest, dbConfigured } from '@/lib/db'
import { requireDbUser } from '@/lib/require-user'
import { validateListing, PUBLISH_STATUS } from '@/lib/market'
import { checkSameOrigin, logOriginRejection } from '@/lib/csrf'

const SELECT = 'id,title,description,price_pi,condition,city,created_at,listing_media(url,position)'

export async function GET(req: Request) {
  if (!dbConfigured()) return NextResponse.json({ listings: [] })
  const params = new URL(req.url).searchParams
  const id = params.get('id')?.trim()
  try {
    if (id) {
      const rows = await dbRest(
        `listings?id=eq.${encodeURIComponent(id)}&status=eq.active&deleted_at=is.null&select=${SELECT},seller_id`,
      )
      if (!rows?.[0]) return NextResponse.json({ error: 'listing not found' }, { status: 404 })
      return NextResponse.json({ listing: rows[0] })
    }
    const q = params.get('q')?.trim()
    let path = `listings?status=eq.active&deleted_at=is.null&select=${SELECT}&order=created_at.desc&limit=50`
    if (q) path += `&search_tsv=fts(arabic).${encodeURIComponent(q)}`
    return NextResponse.json({ listings: await dbRest(path) })
  } catch {
    return NextResponse.json(id ? { error: 'listing not found' } : { listings: [] }, id ? { status: 404 } : undefined)
  }
}

export async function POST(req: Request) {
  const origin = checkSameOrigin(req)
  if (!origin.ok) { logOriginRejection(origin, 'POST /api/listings'); return NextResponse.json({ error: 'forbidden origin' }, { status: 403 }) }
  const user = await requireDbUser()
  if (!user) return NextResponse.json({ error: 'login required' }, { status: 401 })
  const b = await req.json()
  const errors = validateListing(b)
  if (errors.length) return NextResponse.json({ error: errors.join(', ') }, { status: 400 })
  const rows = await dbRest('listings', {
    method: 'POST',
    body: JSON.stringify({
      seller_id: user.id, title: b.title.trim(), description: b.description || null,
      condition: b.condition || 'used', price_pi: Number(b.price_pi), quantity: 1,
      status: PUBLISH_STATUS, city: b.city || null,
    }),
  })
  const listing = rows[0]
  await dbRest('listing_media', {
    method: 'POST',
    body: JSON.stringify(b.images.map((url: string, i: number) => ({ listing_id: listing.id, url, position: i }))),
  })
  return NextResponse.json({ listing }, { status: 201 })
}
