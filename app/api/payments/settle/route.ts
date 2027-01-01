import { handleSettle } from '@/lib/payments-handler'

export async function POST(req: Request) {
  return handleSettle(req)
}
