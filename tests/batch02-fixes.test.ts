import { describe, it, expect } from 'vitest'
import fs from 'fs'
import {
  canCancelOrder,
  canDeliverOrder,
  canConfirmOrder,
  canReviewOrder,
  canTransition,
  sameAmount,
  ORDER_FLOW,
  TERMINAL_ORDER_STATUS,
} from '../lib/market'

const buyer = { id: 'buyer-1', role: 'user' }
const seller = { id: 'seller-1', role: 'user' }
const stranger = { id: 'someone-else', role: 'user' }
const admin = { id: 'admin-1', role: 'admin' }

const order = (status: string) => ({ id: 'order-1', buyer_id: buyer.id, seller_id: seller.id, status })

describe('order authorization', () => {
  it('buyer may cancel only before paying', () => {
    expect(canCancelOrder(order('awaiting_payment'), buyer)).toBe(true)
    expect(canCancelOrder(order('placed'), buyer)).toBe(true)
    expect(canCancelOrder(order('paid'), buyer)).toBe(false)
    expect(canCancelOrder(order('shipped'), buyer)).toBe(false)
  })

  it('seller may cancel only before handing over', () => {
    expect(canCancelOrder(order('paid'), seller)).toBe(true)
    expect(canCancelOrder(order('accepted'), seller)).toBe(true)
    expect(canCancelOrder(order('delivered'), seller)).toBe(false)
  })

  it('a stranger can never cancel', () => {
    for (const s of ['placed', 'awaiting_payment', 'paid', 'accepted', 'shipped']) {
      expect(canCancelOrder(order(s), stranger)).toBe(false)
    }
  })

  it('nobody cancels a finished order, admin included', () => {
    for (const s of TERMINAL_ORDER_STATUS) {
      expect(canCancelOrder(order(s), admin)).toBe(false)
    }
  })

  it('only the seller delivers, only from a paid order', () => {
    expect(canDeliverOrder(order('paid'), seller)).toBe(true)
    expect(canDeliverOrder(order('accepted'), seller)).toBe(true)
    expect(canDeliverOrder(order('paid'), buyer)).toBe(false)
    expect(canDeliverOrder(order('awaiting_payment'), seller)).toBe(false)
  })

  it('only the buyer confirms, only after delivery', () => {
    expect(canConfirmOrder(order('delivered'), buyer)).toBe(true)
    expect(canConfirmOrder(order('delivered'), seller)).toBe(false)
    expect(canConfirmOrder(order('shipped'), buyer)).toBe(false)
  })

  it('only the buyer reviews a completed order', () => {
    expect(canReviewOrder(order('completed'), buyer)).toBe(true)
    expect(canReviewOrder(order('delivered'), buyer)).toBe(false)
    expect(canReviewOrder(order('completed'), seller)).toBe(false)
  })
})

describe('order state machine', () => {
  it('every cancellable status exists in the flow map', () => {
    for (const s of ['placed', 'awaiting_payment', 'paid', 'accepted', 'shipped']) {
      expect(canTransition(s, 'cancelled')).toBe(true)
    }
    for (const s of TERMINAL_ORDER_STATUS) {
      expect(canTransition(s, 'cancelled')).toBe(false)
    }
  })

  it('paid cannot jump to completed', () => {
    expect(canTransition('paid', 'completed')).toBe(false)
    expect(canTransition('delivered', 'completed')).toBe(true)
  })

  it('accepted is reachable from paid', () => {
    expect(canTransition('paid', 'accepted')).toBe(true)
  })
})

describe('pi amounts', () => {
  it('compares across float and numeric string forms', () => {
    expect(sameAmount(1, '1.0000000')).toBe(true)
    expect(sameAmount(0.1 + 0.2, '0.3000000')).toBe(true)
    expect(sameAmount('3.1400000', 3.14)).toBe(true)
  })

  it('rejects a different amount and garbage', () => {
    expect(sameAmount(1, '1.0000001')).toBe(false)
    expect(sameAmount(undefined, 1)).toBe(false)
    expect(sameAmount('abc', 1)).toBe(false)
  })
})

describe('routes keep the fixes in place', () => {
  const read = (p: string) => fs.readFileSync(p, 'utf8')

  it('payment routes are thin wrappers over one handler', () => {
    for (const action of ['approve', 'complete', 'cancel']) {
      const src = read(`app/api/payments/${action}/route.ts`)
      expect(src).toContain(`handlePayment('${action}'`)
    }
  })

  it('complete refuses an unknown payment instead of returning ok', () => {
    const src = read('lib/payments-handler.ts')
    expect(src).toContain('unknown payment')
    expect(src).toContain('amount mismatch')
    expect(src).toContain('payment not verified')
  })

  it('order creation scopes the idempotency key to the buyer and reserves the listing', () => {
    const src = read('app/api/orders/route.ts')
    expect(src).toContain('idempotency_key=eq.')
    expect(src).toContain('buyer_id=eq.')
    expect(src).toContain('reserveListing')
  })

  it('order actions check ownership before changing status', () => {
    const src = read('app/api/orders/[id]/route.ts')
    expect(src).toContain('canCancelOrder')
    expect(src).toContain('canDeliverOrder')
    expect(src).toContain('canConfirmOrder')
  })

  it('suspended users cannot act', () => {
    const src = read('lib/require-user.ts')
    expect(src).toContain("status !== 'active'")
  })
})
