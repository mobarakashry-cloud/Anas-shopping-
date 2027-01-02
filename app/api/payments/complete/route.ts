import { handlePayment } from '@/lib/payments-handler'
import { NextResponse } from 'next/server'
import { checkSameOrigin } from '@/lib/csrf'

export async function POST(req: Request) {
  // Origin guard only; payment handling itself is unchanged.
  if (!checkSameOrigin(req).ok) return NextResponse.json({ error: 'forbidden origin' }, { status: 403 })
  return handlePayment('complete', req)
}
