'use client'

// Buyer's real orders from GET /api/orders (locked sunny design).
// No fake cart items or checkout: unpaid orders say so honestly until
// the Testnet payment batch lands.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { BottomNav } from '@/components/bottom-nav'
import { PageShell } from '@/components/listing-card'

type Order = {
  id: string; status: string; total_pi: number | string; created_at?: string
  order_items?: { listing_id: string; title_snapshot: string; unit_price_pi: number | string; quantity: number }[]
}

const STATUS: Record<string, string> = {
  awaiting_payment: 'في انتظار الدفع', paid: 'مدفوع', accepted: 'البائع قبل الطلب',
  shipped: 'اتشحن', delivered: 'اتسلّم', completed: 'مكتمل', cancelled: 'ملغي',
  disputed: 'في نزاع', resolved: 'اتحل النزاع', placed: 'اتعمل',
}

export default function CartPage() {
  const [orders, setOrders] = useState<Order[] | null>(null)
  const [needLogin, setNeedLogin] = useState(false)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    fetch('/api/orders')
      .then(async (r) => {
        if (r.status === 401) { if (alive) { setNeedLogin(true); setOrders([]) } return }
        if (!r.ok) throw new Error(String(r.status))
        const d = await r.json()
        if (alive) setOrders(Array.isArray(d?.orders) ? d.orders : [])
      })
      .catch(() => { if (alive) { setOrders([]); setError(true) } })
    return () => { alive = false }
  }, [])

  return (
    <PageShell title="السلة وطلباتي">
      {orders === null ? (
        <p className="py-14 text-center font-semibold text-[#5b6b7c]">جارٍ تحميل طلباتك…</p>
      ) : orders.length === 0 ? (
        <div className="mt-4 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-[#f6e3cf]">
          <p className="text-5xl" aria-hidden>🛒</p>
          <p className="mt-3 text-lg font-extrabold">
            {needLogin ? 'سجل دخولك بـ Pi عشان تشوف طلباتك' : error ? 'تعذّر تحميل طلباتك الآن' : 'لسه مفيش طلبات'}
          </p>
          <p className="mt-1 text-[#5b6b7c]">{error ? 'حدّث الصفحة وحاول مرة أخرى.' : 'لما تشتري إعلان حقيقي هيظهر طلبك هنا.'}</p>
          <Link href="/search" className="mt-4 inline-flex rounded-full bg-[#ff7a1a] px-6 py-3 font-bold text-white">تصفح الإعلانات</Link>
        </div>
      ) : (
        <div className="mt-4 grid gap-3">
          {orders.map((o) => (
            <article key={o.id} className="rounded-3xl bg-white p-4 shadow-sm ring-1 ring-[#f6e3cf]">
              {(o.order_items || []).map((it, i) => (
                <p key={i} className="font-bold">{it.title_snapshot}</p>
              ))}
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-3 py-1 text-xs font-extrabold text-white ${o.status === 'awaiting_payment' ? 'bg-[#ff7a1a]' : 'bg-[#0aa79b]'}`}>
                  {STATUS[o.status] || o.status}
                </span>
                <span className="font-extrabold text-[#ff7a1a]" dir="ltr">
                  π {Number(o.total_pi).toLocaleString('en-US', { maximumFractionDigits: 7 })}
                </span>
                {o.created_at && <span className="text-sm text-[#5b6b7c]">{new Date(o.created_at).toLocaleDateString('ar-EG')}</span>}
              </div>
              {o.status === 'awaiting_payment' && (
                <p className="mt-2 text-sm font-semibold text-[#5b6b7c]">الإعلان محجوز ليك، وخطوة الدفع بـ Pi جاية في مرحلة الدفع التجريبي.</p>
              )}
            </article>
          ))}
        </div>
      )}
      <BottomNav />
    </PageShell>
  )
}
