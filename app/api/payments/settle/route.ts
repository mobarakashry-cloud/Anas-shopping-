import { handleSettle } from '@/lib/payments-handler'
import { NextResponse } from 'next/server'
import { checkSameOrigin, logOriginRejection } from '@/lib/csrf'

export async function POST(req: Request) {
  // Origin guard only; payment handling itself is unchanged.
  const origin = checkSameOrigin(req)
  if (!origin.ok) { logOriginRejection(origin, 'POST /api/payments/settle'); return NextResponse.json({ error: 'forbidden origin' }, { status: 403 }) }
  return handleSettle(req)
}
