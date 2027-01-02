import { NextResponse } from 'next/server'
import { dbRest, reserveListing, setListingStatus } from '@/lib/db'
import { requireDbUser } from '@/lib/require-user'
import { checkSameOrigin, logOriginRejection } from '@/lib/csrf'

// Creates one order for one listing. The listing is reserved with a conditional
// update first, so two buyers can never both hold an order on the same item.
export async function POST(req: Request) {
  const origin = checkSameOrigin(req)
  if (!origin.ok) { logOriginRejection(origin, 'POST /api/orders'); return NextResponse.json({ error: 'forbidden origin' }, { status: 403 }) }
  const user: any = await requireDbUser()
  if (!user) return NextResponse.json({ error: 'login required' }, { status: 401 })

  const body: any = await req.json().catch(() => ({}))
  const listingId = String(body?.listing_id || '')
  if (!listingId) return NextResponse.json({ error: 'listing_id required' }, { status: 400 })

  // The key is always scoped to the buyer: a key belonging to someone else must
  // never hand their order back.
  const idempotencyKey = String(body?.idempotency_key || '').trim() || crypto.randomUUID()
  const existing = await dbRest(
    `orders?idempotency_key=eq.${encodeURIComponent(idempotencyKey)}&buyer_id=eq.${user.id}&select=*`,
  )
  if (existing?.[0]) return NextResponse.json({ order: existing[0] })

  const rows = await dbRest(
    `listings?id=eq.${encodeURIComponent(listingId)}&status=eq.active&deleted_at=is.null&select=id,seller_id,title,price_pi`,
  )
  const listing = rows?.[0]
  if (!listing) return NextResponse.json({ error: 'listing not available' }, { status: 404 })
  if (listing.seller_id === user.id) return NextResponse.json({ error: 'cannot buy your own listing' }, { status: 400 })

  const reserved = await reserveListing(listing.id)
  if (!reserved) return NextResponse.json({ error: 'listing already reserved by another order' }, { status: 409 })

  try {
    const order = (
      await dbRest('orders', {
        method: 'POST',
        body: JSON.stringify({
          buyer_id: user.id,
          seller_id: listing.seller_id,
          status: 'awaiting_payment',
          total_pi: listing.price_pi,
          fee_pi: 0,
          idempotency_key: idempotencyKey,
        }),
      })
    )[0]

    await dbRest('order_items', {
      method: 'POST',
      body: JSON.stringify({
        order_id: order.id,
        listing_id: listing.id,
        title_snapshot: listing.title,
        unit_price_pi: listing.price_pi,
        quantity: 1,
      }),
    })
    await dbRest('order_events', {
      method: 'POST',
      body: JSON.stringify({
        order_id: order.id,
        to_status: 'awaiting_payment',
        actor_id: user.id,
        reason: 'order created',
      }),
    })

    return NextResponse.json({ order, amount_pi: listing.price_pi }, { status: 201 })
  } catch (err) {
    // Never leave an item reserved by an order that failed to exist.
    try {
      await setListingStatus(listing.id, 'active', 'reserved')
    } catch {}
    return NextResponse.json({ error: 'order could not be created' }, { status: 500 })
  }
}

// Buyer's own orders (cart page). Real rows only; payment itself is the
// next batch, so awaiting_payment orders are shown honestly as unpaid.
export async function GET() {
  const user: any = await requireDbUser()
  if (!user) return NextResponse.json({ error: 'login required' }, { status: 401 })
  const orders = await dbRest(
    `orders?buyer_id=eq.${user.id}&select=id,status,total_pi,created_at,order_items(listing_id,title_snapshot,unit_price_pi,quantity)&order=created_at.desc&limit=50`,
  )
  return NextResponse.json({ orders: orders || [] })
}
