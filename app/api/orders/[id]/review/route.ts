import { NextResponse } from 'next/server'
import { dbRest } from '@/lib/db'
import { requireDbUser } from '@/lib/require-user'
import { validateReview } from '@/lib/market'
import { checkSameOrigin } from '@/lib/csrf'

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!checkSameOrigin(req).ok) return NextResponse.json({ error: 'forbidden origin' }, { status: 403 })
  const user: any = await requireDbUser()
  if (!user) return NextResponse.json({ error: 'login required' }, { status: 401 })

  const { id } = await params
  const body: any = await req.json().catch(() => ({}))
  if (validateReview(body).length) return NextResponse.json({ error: 'rating 1-5' }, { status: 400 })

  const order: any = (await dbRest(`orders?id=eq.${encodeURIComponent(id)}&select=*`))?.[0]
  if (!order || order.buyer_id !== user.id || order.status !== 'completed') {
    return NextResponse.json({ error: 'completed order by buyer only' }, { status: 403 })
  }

  let review: any
  try {
    review = (
      await dbRest('reviews', {
        method: 'POST',
        body: JSON.stringify({
          order_id: id,
          reviewer_id: user.id,
          seller_id: order.seller_id,
          rating: body.rating,
          body: body.body || null,
        }),
      })
    )[0]
  } catch (err: any) {
    // reviews.order_id is unique: a second review is a conflict, not a crash.
    if (String(err?.message || '').includes('409')) {
      return NextResponse.json({ error: 'already reviewed' }, { status: 409 })
    }
    return NextResponse.json({ error: 'review could not be saved' }, { status: 500 })
  }

  await dbRest('trust_events', {
    method: 'POST',
    body: JSON.stringify({
      user_id: order.seller_id,
      kind: 'review',
      weight: body.rating,
      ref_type: 'order',
      ref_id: id,
    }),
  })
  return NextResponse.json({ review }, { status: 201 })
}
