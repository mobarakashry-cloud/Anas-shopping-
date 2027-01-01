import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { settleDecision } from '../lib/market'

const user = { id: 'buyer-1', pi_uid: 'pi-uid-1' }
const order = { id: 'order-1', buyer_id: 'buyer-1', total_pi: '2.5000000', status: 'awaiting_payment' }
const payment = (status: any, extra: any = {}) => ({
  identifier: 'pay-1',
  user_uid: 'pi-uid-1',
  amount: 2.5,
  metadata: { order_id: 'order-1' },
  status,
  transaction: null,
  ...extra,
})

describe('incomplete payment settlement decision', () => {
  it('interrupted before approval (no local row): needs approve, stays pending, never paid', () => {
    const d = settleDecision(
      payment({ developer_approved: false, transaction_verified: false, developer_completed: false }),
      order, user,
    )
    expect(d).toMatchObject({ ok: true, needsApprove: true, canComplete: false, pending: true, alreadyCompleted: false })
  })

  it('approved but unsigned: no re-approve, pending for next login retry', () => {
    const d = settleDecision(
      payment({ developer_approved: true, transaction_verified: false, developer_completed: false }),
      order, user,
    )
    expect(d).toMatchObject({ ok: true, needsApprove: false, pending: true, canComplete: false })
  })

  it('verified transaction not completed: completes with the server-fetched txid', () => {
    const d = settleDecision(
      payment(
        { developer_approved: true, transaction_verified: true, developer_completed: false },
        { transaction: { txid: 'tx-1' } },
      ),
      order, user,
    )
    expect(d).toMatchObject({ ok: true, canComplete: true, pending: false, txid: 'tx-1' })
  })

  it('already completed on Pi: idempotent, no second completion', () => {
    const d = settleDecision(
      payment(
        { developer_approved: true, transaction_verified: true, developer_completed: true },
        { transaction: { txid: 'tx-1' } },
      ),
      order, user,
    )
    expect(d).toMatchObject({ ok: true, alreadyCompleted: true, canComplete: false, pending: false })
  })

  it('refuses wrong buyer, another Pi user, amount mismatch, and cancelled payments', () => {
    const st = { developer_approved: false, transaction_verified: false, developer_completed: false }
    expect(settleDecision(payment(st), order, { ...user, id: 'buyer-2' })).toMatchObject({ ok: false, status: 403 })
    expect(settleDecision(payment(st, { user_uid: 'pi-uid-2' }), order, user)).toMatchObject({ ok: false, status: 403 })
    expect(settleDecision(payment(st, { amount: 3 }), order, user)).toMatchObject({ ok: false, status: 409 })
    expect(settleDecision(payment({ ...st, user_cancelled: true }), order, user)).toMatchObject({ ok: false, status: 409 })
  })

  it('settle route reads metadata.order_id and client sends paymentId only', () => {
    const root = process.cwd()
    const handler = readFileSync(join(root, 'lib/payments-handler.ts'), 'utf8')
    const ctx = readFileSync(join(root, 'contexts/pi-auth-context.tsx'), 'utf8')
    expect(handler).toContain('metadata?.order_id')
    expect(handler).toContain('handleSettle')
    expect(ctx).toContain('/api/payments/settle')
    expect(ctx).not.toContain('/api/payments/complete')
    expect(ctx).toContain('useRef')
  })
})
