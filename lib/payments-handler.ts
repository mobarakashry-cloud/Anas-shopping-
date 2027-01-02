import 'server-only'
import { NextResponse } from 'next/server'
import { dbRest, dbPatch, setListingStatus, getOrderListingIds } from './db'
import { requireDbUser } from './require-user'
import { piApi, logPaymentEvent } from './pi-payments'
import { sameAmount, settleDecision, settleSyncRow, orderSettleGate } from './market'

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

// Settle an interrupted payment from paymentId alone. This is the path for
// onIncompletePaymentFound at login, where the client knows neither the
// order nor a trustworthy txid, and the payment may have been interrupted
// BEFORE approval (no local payments row yet — the common case, and the
// one /complete alone would 409 and lose).
export async function handleSettle(req: Request) {
  let stage = 'auth'
  try {
    const user: any = await requireDbUser()
    if (!user) return json({ error: 'login required', code: 'login_required', retryable: true }, 401)

    const body: any = await req.json().catch(() => ({}))
    const piPaymentId = String(body?.paymentId || '')
    if (!piPaymentId) return json({ error: 'paymentId required', code: 'payment_id_required', terminal: true }, 400)
    // Any client-sent txid/order_id is ignored on purpose.

    stage = 'pi_lookup'
    const check = await piApi(`/payments/${piPaymentId}`)
    await logPaymentEvent(piPaymentId, 'verify', check.body)
    if (!check.ok) return check.status === 404
      ? json({ error: 'unknown payment', code: 'unknown_payment', terminal: true }, 409)
      : json({ error: 'pi payment lookup failed', code: 'pi_lookup_failed', retryable: true }, 502)
    const piPayment = check.body

    // createPayment contract (batch 3 UI): metadata { order_id } at
    // creation. Without it the server cannot bind this payment to an
    // order, and guessing is how money gets lost.
    const orderId = String(piPayment?.metadata?.order_id || '')
    if (!orderId) return json({ error: 'payment has no order metadata', code: 'no_order_metadata', terminal: true }, 409)

    stage = 'order_lookup'
    const order: any = await orderById(orderId)
    if (!order) return json({ error: 'unknown order for this payment', code: 'unknown_order', terminal: true }, 409)

    const decision = settleDecision(piPayment, order, user)
    if (!decision.ok) return json({ error: decision.error, code: decision.code, terminal: true }, decision.status)

    const existing: any = await paymentByPiId(piPaymentId)
    if (existing && existing.order_id !== order.id) {
      return json({ error: 'payment already bound to another order', code: 'payment_bound_to_another_order', terminal: true }, 409)
    }
    if (existing && !sameAmount(existing.amount_pi, order.total_pi)) {
      return json({ error: 'amount mismatch', code: 'amount_mismatch', terminal: true }, 409)
    }
    // Pi says completed+verified but the lookup carries no txid: never
    // write a completed row or flip the order paid without the
    // transaction behind it. Inconsistent lookup, so retryable — the
    // payment stays queued for the next login instead of being dropped.
    const syncRow = settleSyncRow(piPayment, decision)
    if (decision.alreadyCompleted && !syncRow) {
      return json({ error: 'completed payment has no txid yet', code: 'missing_txid', retryable: true }, 502)
    }

    const writeRow = async (status: string, extra: Record<string, any> = {}) => {
      const rows = await dbRest('payments?on_conflict=pi_payment_id', {
        method: 'POST',
        headers: { Prefer: 'resolution=merge-duplicates,return=representation' },
        body: JSON.stringify({
          order_id: order.id,
          pi_payment_id: piPaymentId,
          direction: 'u2a',
          amount_pi: order.total_pi,
          status,
          ...extra,
        }),
      })
      return rows?.[0] || existing
    }

    if (order.status === 'paid' && existing?.status === 'completed') {
      // Repair a completed row written before txid/raw were synced.
      if (!existing.txid && syncRow) await writeRow('completed', syncRow)
      return json({ ok: true, already: true, code: 'already_settled', state: 'settled' })
    }

    // Order already moved past paid and this payment already completed on
    // Pi: sync the local row idempotently instead of dropping the record.
    // A not-yet-completed payment for such an order is terminal below —
    // a finished order must never accept a new payment.
    if (
      decision.alreadyCompleted &&
      ['accepted', 'shipped', 'delivered', 'completed'].includes(order.status)
    ) {
      // syncRow carries txid + raw: a completed row without its
      // transaction breaks the no-paid/completed-without-txid rule.
      // Also repairs an existing completed row that lacks a txid.
      if ((existing?.status !== 'completed' || !existing?.txid) && syncRow) {
        await writeRow('completed', syncRow)
      }
      return json({ ok: true, already: true, code: 'already_settled', state: 'settled' })
    }

    const gate = orderSettleGate(order.status)
    if (gate === 'terminal') {
      return order.status === 'cancelled'
        ? json({ error: 'order is cancelled', code: 'order_cancelled', terminal: true }, 409)
        : json({ error: `order is ${order.status}`, code: 'order_not_payable', terminal: true }, 409)
    }
    if (gate === 'retryable') {
      // placed can still become awaiting_payment; unknown is ambiguous.
      return json({ error: `order is ${order.status}`, code: 'order_not_payable', retryable: true }, 409)
    }

    if (decision.needsApprove) {
      stage = 'pi_approve'
      const res = await piApi(`/payments/${piPaymentId}/approve`, {
        method: 'POST',
        body: JSON.stringify({}),
      })
      await logPaymentEvent(piPaymentId, 'approve', res.body)
      if (!res.ok) return json({ error: 'pi approve failed', code: 'pi_approve_failed', retryable: true }, 502)
    }
    stage = 'write_payment_row'
    let payment: any = existing?.status === 'completed' ? existing : await writeRow('approved')

    if (decision.pending) {
      // Approved (or already was) but no verified transaction yet: the
      // user interrupted before signing. Keep the order unpaid; Pi will
      // report the payment again at next login and settlement retries.
      return json({ ok: false, pending: true, retryable: true, code: 'awaiting_transaction', state: 'awaiting_transaction' }, 202)
    }

    if (!decision.alreadyCompleted) {
      stage = 'pi_complete'
      const res = await piApi(`/payments/${piPaymentId}/complete`, {
        method: 'POST',
        body: JSON.stringify({ txid: decision.txid }),
      })
      await logPaymentEvent(piPaymentId, 'complete', res.body, payment?.id)
      if (!res.ok) return json({ error: 'pi complete failed', code: 'pi_complete_failed', retryable: true }, 502)

      stage = 'pi_verify'
      const verify = await piApi(`/payments/${piPaymentId}`)
      await logPaymentEvent(piPaymentId, 'verify', verify.body, payment?.id)
      if (!verify.ok) return json({ error: 'pi verify failed', code: 'pi_verify_failed', retryable: true }, 502)
      const done = Boolean(verify.body?.status?.developer_completed || verify.body?.status?.transaction_verified)
      if (!done) return json({ ok: false, pending: true, retryable: true, code: 'awaiting_transaction', state: 'awaiting_transaction' }, 202)
      if (!sameAmount(verify.body?.amount, order.total_pi)) return json({ error: 'amount mismatch', code: 'amount_mismatch', terminal: true }, 409)
      piPayment.transaction = verify.body?.transaction || piPayment.transaction
    }

    stage = 'mark_paid'
    // decision.txid is guaranteed here: canComplete requires it, and an
    // alreadyCompleted payment without one returned missing_txid above.
    if (payment?.status !== 'completed' || !payment?.txid) {
      await dbPatch(`payments?id=eq.${payment.id}`, {
        status: 'completed',
        txid: decision.txid || piPayment?.transaction?.txid,
        raw: piPayment,
      })
    }
    if (order.status !== 'paid') {
      // Conditional flip: only awaiting_payment -> paid, once. An empty
      // result means a concurrent settle already paid it (idempotent).
      const flipped = await dbPatch(
        `orders?id=eq.${order.id}&status=eq.awaiting_payment`,
        { status: 'paid', updated_at: new Date().toISOString() },
      )
      if (flipped?.length) {
        await dbRest('order_events', {
          method: 'POST',
          body: JSON.stringify({
            order_id: order.id,
            from_status: 'awaiting_payment',
            to_status: 'paid',
            actor_id: user.id,
            reason: 'pi payment settled',
          }),
        })
      }
    }
    return json({ ok: true, code: 'settled', state: 'settled' })
  } catch (err) {
    console.error('payments/settle failed', { stage, err: String(err) })
    return json({ error: 'settlement failed', code: 'settlement_failed', retryable: true }, 500)
  }
}
