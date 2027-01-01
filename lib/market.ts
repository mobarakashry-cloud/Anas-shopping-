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
