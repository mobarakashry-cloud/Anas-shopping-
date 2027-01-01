import { describe, it, expect } from 'vitest'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (p: string) => readFileSync(join(root, p), 'utf8')

describe('Pi SDK init regression', () => {
  it('every Pi.init call passes version 2.0', () => {
    for (const file of ['components/pi-auth.tsx', 'contexts/pi-auth-context.tsx']) {
      const src = read(file)
      const calls = src.match(/Pi\.init\(\{[\s\S]*?\}\)/g) ?? []
      expect(calls.length, file).toBeGreaterThan(0)
      for (const call of calls) expect(call, file).toContain('version: "2.0"')
    }
  })

  it('layout does not mount the duplicate PiAuth component', () => {
    const layout = read('app/layout.tsx')
    expect(layout).not.toContain('PiAuth')
    expect(layout).toContain('AppWrapper')
  })

  it('authenticate uses a scopes array', () => {
    expect(read('components/pi-auth.tsx')).toContain("Pi.authenticate(['username']")
    expect(read('contexts/pi-auth-context.tsx')).toContain('Pi.authenticate(["username"], onIncompletePaymentFound)')
  })

  it('incomplete payments are settled via the complete route after login', () => {
    const ctx = read('contexts/pi-auth-context.tsx')
    expect(ctx).toContain('onIncompletePaymentFound')
    expect(ctx).toContain('/api/payments/complete')
    expect(ctx).toContain('payment.identifier')
    expect(ctx).toContain('await settleIncompletePayments()')
  })
})
