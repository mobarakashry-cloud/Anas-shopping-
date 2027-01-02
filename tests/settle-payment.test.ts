import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { settleDecision, settleSyncRow, settleQueueAction, orderSettleGate } from '../lib/market'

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

  it('sync row for a Pi-completed payment carries txid and raw, never status alone', () => {
    const p = payment(
      { developer_approved: true, transaction_verified: true, developer_completed: true },
      { transaction: { txid: 'tx-9' } },
    )
    const d = settleDecision(p, { ...order, status: 'delivered' }, user)
    expect(settleSyncRow(p, d)).toEqual({ status: 'completed', txid: 'tx-9', raw: p })
  })

  it('Pi-completed payment without a txid: no sync row, so nothing marks completed/paid', () => {
    const p = payment(
      { developer_approved: true, transaction_verified: true, developer_completed: true },
      { transaction: null },
    )
    const d = settleDecision(p, order, user)
    expect(d).toMatchObject({ ok: true, alreadyCompleted: true, txid: null })
    // Null row => handler answers missing_txid retryable and writes nothing.
    expect(settleSyncRow(p, d)).toBeNull()
    expect(settleQueueAction(502, { code: 'missing_txid', retryable: true })).toEqual({ action: 'retain', outcome: 'retry' })
    // A not-yet-completed payment never produces a completed sync row either.
    const pending = payment({ developer_approved: true, transaction_verified: false, developer_completed: false })
    expect(settleSyncRow(pending, settleDecision(pending, order, user))).toBeNull()
  })

  it('refuses wrong buyer, another Pi user, amount mismatch, and cancelled payments', () => {
    const st = { developer_approved: false, transaction_verified: false, developer_completed: false }
    expect(settleDecision(payment(st), order, { ...user, id: 'buyer-2' })).toMatchObject({ ok: false, status: 403 })
    expect(settleDecision(payment(st, { user_uid: 'pi-uid-2' }), order, user)).toMatchObject({ ok: false, status: 403 })
    expect(settleDecision(payment(st, { amount: 3 }), order, user)).toMatchObject({ ok: false, status: 409 })
    expect(settleDecision(payment({ ...st, user_cancelled: true }), order, user)).toMatchObject({ ok: false, status: 409, code: 'payment_cancelled', terminal: true })
  })

  it('queue: terminal dropped, pending and transient retained, completed dropped', () => {
    // Terminal: retrying next login cannot change the answer.
    expect(settleQueueAction(409, { code: 'payment_cancelled', terminal: true })).toEqual({ action: 'drop', outcome: 'terminal' })
    expect(settleQueueAction(409, { code: 'no_order_metadata', terminal: true })).toEqual({ action: 'drop', outcome: 'terminal' })
    expect(settleQueueAction(403, { code: 'wrong_buyer', terminal: true })).toEqual({ action: 'drop', outcome: 'terminal' })
    expect(settleQueueAction(409, { code: 'amount_mismatch' })).toEqual({ action: 'drop', outcome: 'terminal' })
    // Pending unsigned: retain for next login.
    expect(settleQueueAction(202, { pending: true, code: 'awaiting_transaction' })).toEqual({ action: 'retain', outcome: 'pending' })
    // Transient / ambiguous: retain, never drop on uncertainty.
    expect(settleQueueAction(502, { code: 'pi_lookup_failed', retryable: true })).toEqual({ action: 'retain', outcome: 'retry' })
    expect(settleQueueAction(500, { code: 'settlement_failed', retryable: true })).toEqual({ action: 'retain', outcome: 'retry' })
    expect(settleQueueAction(401, { code: 'login_required', retryable: true })).toEqual({ action: 'retain', outcome: 'retry' })
    expect(settleQueueAction(0, null)).toEqual({ action: 'retain', outcome: 'retry' })
    // Completed / already settled: drop as done.
    expect(settleQueueAction(200, { ok: true, code: 'settled' })).toEqual({ action: 'drop', outcome: 'done' })
    expect(settleQueueAction(200, { ok: true, already: true, code: 'already_settled' })).toEqual({ action: 'drop', outcome: 'done' })
  })

  it('order_not_payable: post-paid/final orders terminal, paid syncs, placed retries', () => {
    expect(orderSettleGate('awaiting_payment')).toBe('payable')
    // paid: transition already happened, idempotent sync path stays open.
    expect(orderSettleGate('paid')).toBe('paid')
    // Never acceptable again: drop instead of retrying every login.
    for (const s of ['accepted', 'shipped', 'delivered', 'completed', 'resolved', 'cancelled', 'disputed']) {
      expect(orderSettleGate(s)).toBe('terminal')
    }
    // placed can still become awaiting_payment; unknown is ambiguous.
    expect(orderSettleGate('placed')).toBe('retryable')
    expect(orderSettleGate('something_new')).toBe('retryable')
    // Queue follows the server flag for this code, both ways.
    expect(settleQueueAction(409, { code: 'order_not_payable', terminal: true })).toEqual({ action: 'drop', outcome: 'terminal' })
    expect(settleQueueAction(409, { code: 'order_not_payable', retryable: true })).toEqual({ action: 'retain', outcome: 'retry' })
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
    expect(ctx).toContain('settleQueueAction')
    expect(handler).toContain('terminal: true')
    expect(handler).toContain('retryable: true')
    expect(handler).toContain('settleSyncRow')
    expect(handler).toContain("code: 'missing_txid', retryable: true")
    expect(handler).not.toContain("writeRow('completed')")
  })
})
