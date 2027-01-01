import 'server-only'
import { NextResponse } from 'next/server'
import { dbRest, dbPatch, setListingStatus, getOrderListingIds } from './db'
import { requireDbUser } from './require-user'
import { piApi, logPaymentEvent } from './pi-payments'
import { sameAmount } from './market'

type Action = 'approve' | 'complete' | 'cancel'

const json = (body: any, status = 200) => NextResponse.json(body, { status })

async function orderById(id: string) {
  const rows = await dbRest(`orders?id=eq.${encodeURIComponent(id)}&select=*`)
  return rows?.[0] || null
}

async function paymentByPiId(piPaymentId: string) {
  const rows = await dbRest(`payments?pi_payment_id=eq.${encodeURIComponent(piPaymentId)}&select=*`)
  return rows?.[0] || null
}

async function releaseReservedListings(orderId: string) {
  const ids = await getOrderListingIds(orderId)
  for (const listingId of ids) {
    try {
      await setListingStatus(listingId, 'active', 'reserved')
    } catch {
      // best effort: the order is already cancelled either way
    }
  }
}

// One handler for approve / complete / cancel. Keeping the three routes as thin
// wrappers is what stops the copies drifting apart again.
export async function handlePayment(action: Action, req: Request) {
  const user: any = await requireDbUser()
  if (!user) return json({ error: 'login required' }, 401)

  const body: any = await req.json().catch(() => ({}))
  const piPaymentId = String(body?.paymentId || '')
  if (!piPaymentId) return json({ error: 'paymentId required' }, 400)
  const txid = body?.txid ? String(body.txid) : undefined

  if (action === 'approve') {
    const orderId = String(body?.order_id || '')
    if (!orderId) return json({ error: 'order_id required' }, 400)
    const order: any = await orderById(orderId)
    if (!order || order.buyer_id !== user.id) return json({ error: 'only the buyer can pay this order' }, 403)
    if (order.status !== 'awaiting_payment') return json({ error: `order is ${order.status}` }, 409)

    const check = await piApi(`/payments/${piPaymentId}`)
    await logPaymentEvent(piPaymentId, 'verify', check.body)
    if (!check.ok) return json({ error: 'pi payment lookup failed', status: check.status }, 502)
    if (!sameAmount(check.body?.amount, order.total_pi)) return json({ error: 'amount mismatch' }, 409)

    await dbRest('payments?on_conflict=pi_payment_id', {
      method: 'POST',
      headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
      body: JSON.stringify({
        order_id: order.id,
        pi_payment_id: piPaymentId,
        direction: 'u2a',
        amount_pi: order.total_pi,
        status: 'created',
      }),
    })

    const res = await piApi(`/payments/${piPaymentId}/approve`, {
      method: 'POST',
      body: JSON.stringify(txid ? { txid } : {}),
    })
    await logPaymentEvent(piPaymentId, 'approve', res.body)
    if (!res.ok) return json({ error: 'pi approve failed', status: res.status }, 502)
    return json({ ok: true })
  }

  // complete and cancel both need a local payment row first. No row means the
  // payment never went through approve, and guessing is how money gets lost.
  const payment: any = await paymentByPiId(piPaymentId)
  if (!payment) return json({ error: 'unknown payment: approve it first' }, 409)
  const order: any = await orderById(payment.order_id)
  if (!order) return json({ error: 'unknown order for this payment' }, 409)
  if (order.buyer_id !== user.id) return json({ error: 'only the buyer can settle this payment' }, 403)

  if (action === 'complete') {
    if (payment.status === 'completed' && order.status === 'paid') return json({ ok: true, already: true })

    const res = await piApi(`/payments/${piPaymentId}/complete`, {
      method: 'POST',
      body: JSON.stringify(txid ? { txid } : {}),
    })
    await logPaymentEvent(piPaymentId, 'complete', res.body)
    if (!res.ok) return json({ error: 'pi complete failed', status: res.status }, 502)

    const verify = await piApi(`/payments/${piPaymentId}`)
    await logPaymentEvent(piPaymentId, 'verify', verify.body)
    if (!verify.ok) return json({ error: 'pi verify failed', status: verify.status }, 502)
    const done = Boolean(verify.body?.status?.developer_completed || verify.body?.status?.transaction_verified)
    if (!done) return json({ error: 'payment not verified on the blockchain' }, 409)
    if (!sameAmount(verify.body?.amount, payment.amount_pi)) return json({ error: 'amount mismatch' }, 409)

    await dbPatch(`payments?id=eq.${payment.id}`, {
      status: 'completed',
      txid: txid || verify.body?.transaction?.txid || null,
      raw: verify.body,
    })
    await dbPatch(`orders?id=eq.${order.id}`, { status: 'paid', updated_at: new Date().toISOString() })
    await dbRest('order_events', {
      method: 'POST',
      body: JSON.stringify({
        order_id: order.id,
        from_status: order.status,
        to_status: 'paid',
        actor_id: user.id,
        reason: 'pi payment completed',
      }),
    })
    return json({ ok: true })
  }

  const res = await piApi(`/payments/${piPaymentId}/cancel`, { method: 'POST', body: JSON.stringify({}) })
  await logPaymentEvent(piPaymentId, 'cancel', res.body)
  if (!res.ok) return json({ error: 'pi cancel failed', status: res.status }, 502)

  await dbPatch(`payments?id=eq.${payment.id}`, { status: 'cancelled' })
  if (order.status === 'awaiting_payment') {
    await dbPatch(`orders?id=eq.${order.id}`, { status: 'cancelled', updated_at: new Date().toISOString() })
    await dbRest('order_events', {
      method: 'POST',
      body: JSON.stringify({
        order_id: order.id,
        from_status: order.status,
        to_status: 'cancelled',
        actor_id: user.id,
        reason: 'payment cancelled',
      }),
    })
    await releaseReservedListings(order.id)
  }
  return json({ ok: true })
}
