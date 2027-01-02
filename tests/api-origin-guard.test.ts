import { describe, it, expect, vi, beforeEach } from 'vitest'

// Route-level guard tests (Instinct, PR #8 review): the Origin check must
// reject before any auth/DB/payment work, and a same-origin request with
// no session must get 401, not slip through.
const requireDbUser = vi.fn()
vi.mock('@/lib/require-user', () => ({ requireDbUser: () => requireDbUser() }))
vi.mock('@/lib/db', () => ({
  dbRest: vi.fn(async () => []),
  dbConfigured: () => true,
  reserveListing: vi.fn(async () => false),
  setListingStatus: vi.fn(async () => {}),
}))
const handleSettle = vi.fn(async () => new Response(JSON.stringify({ ok: true }), { status: 200 }))
vi.mock('@/lib/payments-handler', () => ({ handleSettle: (req: Request) => handleSettle(req) }))

import { POST as ordersPost } from '@/app/api/orders/route'
import { POST as settlePost } from '@/app/api/payments/settle/route'

function post(path: string, headers: Record<string, string>) {
  return new Request(`https://anas.example.com${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...headers },
    body: JSON.stringify({ listing_id: 'x', paymentId: 'p1' }),
  })
}

describe('state-changing route origin guard', () => {
  beforeEach(() => { requireDbUser.mockReset(); handleSettle.mockClear() })

  it('POST /api/orders with foreign Origin -> 403 before auth', async () => {
    const res = await ordersPost(post('/api/orders', { host: 'anas.example.com', origin: 'https://evil.example' }))
    expect(res.status).toBe(403)
    expect(requireDbUser).not.toHaveBeenCalled()
  })

  it('POST /api/orders same-origin without session -> 401', async () => {
    requireDbUser.mockResolvedValue(null)
    const res = await ordersPost(post('/api/orders', { host: 'anas.example.com', origin: 'https://anas.example.com' }))
    expect(res.status).toBe(401)
  })

  it('POST /api/payments/settle with foreign Origin -> 403, handler untouched', async () => {
    const res = await settlePost(post('/api/payments/settle', { host: 'anas.example.com', origin: 'https://evil.example' }))
    expect(res.status).toBe(403)
    expect(handleSettle).not.toHaveBeenCalled()
  })

  it('POST /api/payments/settle same-origin reaches the handler', async () => {
    const res = await settlePost(post('/api/payments/settle', { host: 'anas.example.com', origin: 'https://anas.example.com' }))
    expect(res.status).toBe(200)
    expect(handleSettle).toHaveBeenCalledTimes(1)
  })
})
