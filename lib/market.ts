// Pure order rules. No I/O here, so every rule below is testable without a database.

export const ORDER_FLOW: Record<string, string[]> = {
  placed: ['awaiting_payment', 'cancelled'],
  awaiting_payment: ['paid', 'cancelled'],
  paid: ['accepted', 'shipped', 'cancelled'],
  accepted: ['shipped', 'cancelled'],
  shipped: ['delivered', 'cancelled'],
  delivered: ['completed'],
  completed: [],
  cancelled: [],
  disputed: ['resolved'],
  resolved: [],
}

export function canTransition(from: string, to: string) {
  return (ORDER_FLOW[from] || []).includes(to)
}

export const TERMINAL_ORDER_STATUS = ['completed', 'cancelled', 'resolved']

// How settlement treats an order by status. awaiting_payment is payable;
// paid keeps the idempotent sync path (transition already happened).
// Post-paid (accepted/shipped/delivered) and final (completed/resolved/
// cancelled/disputed, which only exits to resolved) orders can never
// accept a new payment, so order_not_payable is terminal there — retrying
// every login would never change the answer. placed can still move to
// awaiting_payment, and an unknown status is ambiguous, so both stay
// retryable: never drop a payment on uncertainty.
export function orderSettleGate(status: string): 'payable' | 'paid' | 'terminal' | 'retryable' {
  if (status === 'awaiting_payment') return 'payable'
  if (status === 'paid') return 'paid'
  if (['accepted', 'shipped', 'delivered', 'completed', 'resolved', 'cancelled', 'disputed'].includes(status)) {
    return 'terminal'
  }
  return 'retryable'
}

// Pi amounts arrive as floats from the SDK and as numeric(20,7) strings from PostgREST,
// so compare in integer micro-units instead of float equality.
const MICRO = 10000000
export function toMicroPi(v: any) {
  const n = Number(v)
  return Number.isFinite(n) ? Math.round(n * MICRO) : NaN
}
export function sameAmount(a: any, b: any) {
  const x = toMicroPi(a)
  const y = toMicroPi(b)
  return Number.isFinite(x) && Number.isFinite(y) && x === y
}

export type OrderActor = { id: string; role?: string }

export function orderActor(order: any, user?: OrderActor | null): 'buyer' | 'seller' | 'admin' | 'none' {
  if (!order || !user || !user.id) return 'none'
  if (user.role === 'admin') return 'admin'
  if (order.buyer_id && order.buyer_id === user.id) return 'buyer'
  if (order.seller_id && order.seller_id === user.id) return 'seller'
  return 'none'
}

// Buyer cancels before paying. Seller rejects (cancels) only before handing over.
// Admin can cancel anything that is not finished.
export function canCancelOrder(order: any, user?: OrderActor | null) {
  const who = orderActor(order, user)
  if (who === 'none') return false
  if (TERMINAL_ORDER_STATUS.includes(order.status)) return false
  if (who === 'admin') return true
  if (who === 'buyer') return ['placed', 'awaiting_payment'].includes(order.status)
  if (who === 'seller') return ['paid', 'accepted'].includes(order.status)
  return false
}

export function canDeliverOrder(order: any, user?: OrderActor | null) {
  const who = orderActor(order, user)
  if (who === 'none') return false
  if (!['paid', 'accepted'].includes(order.status)) return false
  return who === 'seller' || who === 'admin'
}

export function canConfirmOrder(order: any, user?: OrderActor | null) {
  return orderActor(order, user) === 'buyer' && order.status === 'delivered'
}

export function canReviewOrder(order: any, user?: OrderActor | null) {
  return orderActor(order, user) === 'buyer' && order.status === 'completed'
}

// Testnet: publish straight to active. Flip to 'review' the day moderation is switched on.
export const PUBLISH_STATUS = 'active'

export function validateListing(b: any) {
  const errors: string[] = []
  if (!b?.title?.trim()) errors.push('title')
  if (!(Number(b?.price_pi) > 0)) errors.push('price_pi')
  if (!Array.isArray(b?.images) || b.images.length < 1 || b.images.length > 3) errors.push('images 1-3')
  if (b?.condition && !['new', 'used', 'handmade'].includes(b.condition)) errors.push('condition')
  return errors
}

export function validateReview(b: any) {
  return Number.isInteger(b?.rating) && b.rating >= 1 && b.rating <= 5 ? [] : ['rating 1-5']
}

// Incomplete-payment settlement decision. Pure: the handler fetches the Pi
// payment server-side and passes it here with the order and session user.
// Contract for the future createPayment UI (batch 3): it MUST send
// metadata: { order_id } at creation, or settlement cannot know which order
// an interrupted payment belongs to and must refuse it.
export type SettleDecision =
  | { ok: false; status: number; error: string; code: string; terminal: true }
  | {
      ok: true
      needsApprove: boolean
      canComplete: boolean
      pending: boolean
      alreadyCompleted: boolean
      txid: string | null
    }

export function settleDecision(payment: any, order: any, user: any): SettleDecision {
  if (!order || !user || order.buyer_id !== user.id) {
    return { ok: false, status: 403, error: 'only the buyer can settle this payment', code: 'wrong_buyer', terminal: true }
  }
  if (payment?.user_uid && user.pi_uid && String(payment.user_uid) !== String(user.pi_uid)) {
    return { ok: false, status: 403, error: 'payment belongs to another user', code: 'wrong_pi_user', terminal: true }
  }
  if (!sameAmount(payment?.amount, order.total_pi)) {
    return { ok: false, status: 409, error: 'amount mismatch', code: 'amount_mismatch', terminal: true }
  }
  const st = payment?.status || {}
  if (st.cancelled || st.user_cancelled) {
    return { ok: false, status: 409, error: 'payment cancelled', code: 'payment_cancelled', terminal: true }
  }
  const alreadyCompleted = Boolean(st.developer_completed && st.transaction_verified)
  const txid = payment?.transaction?.txid ? String(payment.transaction.txid) : null
  const canComplete = Boolean(st.transaction_verified && !st.developer_completed && txid)
  return {
    ok: true,
    needsApprove: !st.developer_approved,
    canComplete,
    // Interrupted before signing: approve may still be needed, but there is
    // no verified transaction yet, so the order must not reach paid.
    pending: !alreadyCompleted && !canComplete,
    alreadyCompleted,
    txid,
  }
}

// Row fields for syncing a payment Pi already completed into the local
// payments table. Rule the whole settlement path is built on: no
// completed/paid row without a txid. A Pi-completed payment whose lookup
// carries no txid is inconsistent, not terminal — return null so the
// caller answers retryable and writes nothing, instead of recording a
// completed row with no transaction behind it.
export function settleSyncRow(payment: any, decision: SettleDecision) {
  if (!decision.ok || !decision.alreadyCompleted || !decision.txid) return null
  return { status: 'completed', txid: decision.txid, raw: payment }
}

// Client queue rule for onIncompletePaymentFound retries. Terminal means
// retrying at the next login cannot change the answer (cancelled, wrong
// buyer/user, amount mismatch, no order metadata, unknown order/payment,
// order_not_payable on a post-paid/final order — server flags terminal):
// drop it, or it is retried every login forever. Pending (approved but
// unsigned) and transient failures (5xx/network/Pi or DB hiccup) stay
// queued. Anything ambiguous stays queued too — dropping a payment we
// are unsure about is how money gets lost.
export const TERMINAL_SETTLE_CODES = [
  'payment_cancelled',
  'no_order_metadata',
  'unknown_order',
  'unknown_payment',
  'amount_mismatch',
  'wrong_buyer',
  'wrong_pi_user',
  'payment_bound_to_another_order',
  'order_cancelled',
  'payment_id_required',
]

export type SettleQueueAction =
  | { action: 'drop'; outcome: 'done' | 'terminal' }
  | { action: 'retain'; outcome: 'pending' | 'retry' }

export function settleQueueAction(status: number, body: any): SettleQueueAction {
  if (body?.terminal === true || TERMINAL_SETTLE_CODES.includes(body?.code)) {
    return { action: 'drop', outcome: 'terminal' }
  }
  if (status >= 200 && status < 300 && body?.ok === true) {
    return { action: 'drop', outcome: 'done' }
  }
  if (status === 202 || body?.pending === true) {
    return { action: 'retain', outcome: 'pending' }
  }
  // 5xx, 401/429, network-shaped or otherwise ambiguous: retain.
  return { action: 'retain', outcome: 'retry' }
}
