import { NextResponse } from 'next/server'
import { dbRest, dbPatch, setListingStatus, getOrderListingIds } from '@/lib/db'
import { requireDbUser } from '@/lib/require-user'
import { canCancelOrder, canDeliverOrder, canConfirmOrder, canTransition } from '@/lib/market'
import { checkSameOrigin } from '@/lib/csrf'

// Every action is checked against who the caller is on this order. Cancel used to
// have no ownership check at all, which let any signed-in user cancel any order.
export async function PATCH(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!checkSameOrigin(req).ok) return NextResponse.json({ error: 'forbidden origin' }, { status: 403 })
  const user: any = await requireDbUser()
  if (!user) return NextResponse.json({ error: 'login required' }, { status: 401 })

  const { id } = await params
  const body: any = await req.json().catch(() => ({}))
  const action = String(body?.action || '')
  const order: any = (await dbRest(`orders?id=eq.${encodeURIComponent(id)}&select=*`))?.[0]
  if (!order) return NextResponse.json({ error: 'not found' }, { status: 404 })

  let next = ''
  if (action === 'cancel') {
    if (!canCancelOrder(order, user)) return NextResponse.json({ error: 'not allowed to cancel this order' }, { status: 403 })
    if (!canTransition(order.status, 'cancelled')) return NextResponse.json({ error: `cannot cancel a ${order.status} order` }, { status: 409 })
    next = 'cancelled'
  } else if (action === 'deliver') {
    // No shipping module yet, so a paid order can be marked delivered directly.
    // When shipping lands, this becomes shipped -> delivered only.
    if (!canDeliverOrder(order, user)) return NextResponse.json({ error: 'only the seller can mark it delivered' }, { status: 403 })
    next = 'delivered'
  } else if (action === 'confirm') {
    if (!canConfirmOrder(order, user)) return NextResponse.json({ error: 'only the buyer can confirm a delivered order' }, { status: 403 })
    if (!canTransition(order.status, 'completed')) return NextResponse.json({ error: `cannot confirm a ${order.status} order` }, { status: 409 })
    next = 'completed'
  } else {
    return NextResponse.json({ error: 'unknown action' }, { status: 400 })
  }

  if (order.status === next) return NextResponse.json({ order })

  const updated = await dbPatch(`orders?id=eq.${encodeURIComponent(id)}`, {
    status: next,
    updated_at: new Date().toISOString(),
  })
  await dbRest('order_events', {
    method: 'POST',
    body: JSON.stringify({
      order_id: id,
      from_status: order.status,
      to_status: next,
      actor_id: user.id,
      reason: action,
    }),
  })

  if (next === 'cancelled') {
    for (const listingId of await getOrderListingIds(id)) {
      try {
        await setListingStatus(listingId, 'active', 'reserved')
      } catch {}
    }
  }
  if (next === 'completed') {
    for (const listingId of await getOrderListingIds(id)) {
      try {
        await setListingStatus(listingId, 'sold')
      } catch {}
    }
  }

  return NextResponse.json({ order: (updated as any)?.[0] || { ...order, status: next } })
}
