import { handlePayment } from '@/lib/payments-handler'

export async function POST(req: Request) {
  return handlePayment('approve', req)
}
