'use client'

// Real listing detail from /api/listings?id= (locked sunny design).
// Buy creates a real order via POST /api/orders; paying it is the Testnet
// payment batch, so no fake checkout is shown here.
import { use, useEffect, useState } from 'react'
import Link from 'next/link'
import { BottomNav } from '@/components/bottom-nav'
import { PageShell, conditionLabel, type Listing } from '@/components/listing-card'

export default function ProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params)
  const [listing, setListing] = useState<Listing | null>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'missing'>('loading')
  const [imgIdx, setImgIdx] = useState(0)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState('')
  const [ordered, setOrdered] = useState(false)

  useEffect(() => {
    let alive = true
    fetch(`/api/listings?id=${encodeURIComponent(id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (alive) { setListing(d.listing); setState('ready') } })
      .catch(() => { if (alive) setState('missing') })
    return () => { alive = false }
  }, [id])

  async function buy() {
    setBusy(true); setMsg('')
    try {
      const r = await fetch('/api/orders', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ listing_id: id }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 401) throw new Error('لازم تسجل دخولك بـ Pi الأول عشان تشتري')
      if (!r.ok) throw new Error(d?.error === 'cannot buy your own listing' ? 'ده إعلانك إنت، ما ينفعش تشتريه' : 'تعذّر إنشاء الطلب الآن، حاول مرة أخرى')
      setOrdered(true)
    } catch (err: any) { setMsg(err?.message || 'تعذّر إنشاء الطلب الآن') }
    finally { setBusy(false) }
  }

  if (state === 'loading') return <PageShell title="الإعلان"><p className="py-14 text-center font-semibold text-[#5b6b7c]">جارٍ تحميل الإعلان…</p><BottomNav /></PageShell>
  if (state === 'missing' || !listing) return (
    <PageShell title="الإعلان">
      <div className="mt-4 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-[#f6e3cf]">
        <p className="text-5xl" aria-hidden>🛍️</p>
        <p className="mt-3 text-lg font-extrabold">الإعلان ده مش موجود أو اتباع</p>
        <Link href="/search" className="mt-4 inline-flex rounded-full bg-[#ff7a1a] px-6 py-3 font-bold text-white">تصفح الإعلانات</Link>
      </div><BottomNav />
    </PageShell>
  )

  const imgs = [...(listing.listing_media || [])].sort((a, b) => a.position - b.position).map((m) => m.url)
  return (
    <PageShell title={listing.title}>
      <div className="mt-4 grid gap-5 md:grid-cols-2">
        <div>
          <div className="relative aspect-[4/3] overflow-hidden rounded-3xl bg-gradient-to-br from-[#ffe9d2] to-[#d7f3f0] ring-1 ring-[#f6e3cf]">
            {imgs[imgIdx] ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={imgs[imgIdx]} alt={listing.title} className="h-full w-full object-cover" />
            ) : <span className="flex h-full items-center justify-center text-7xl font-extrabold text-[#ff7a1a]/60" aria-hidden>π</span>}
            <span className="absolute start-3 top-3 rounded-full bg-[#0aa79b] px-3 py-1 text-xs font-extrabold text-white">{conditionLabel(listing.condition)}</span>
          </div>
          {imgs.length > 1 && (
            <div className="mt-2 flex gap-2">
              {imgs.map((u, i) => (
                <button key={u + i} type="button" onClick={() => setImgIdx(i)} aria-label={`صورة ${i + 1}`}
                  className={`h-16 w-20 overflow-hidden rounded-2xl ring-2 ${i === imgIdx ? 'ring-[#ff7a1a]' : 'ring-transparent'}`}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={u} alt="" className="h-full w-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="rounded-3xl bg-white p-5 shadow-sm ring-1 ring-[#f6e3cf]">
          <p className="text-3xl font-extrabold text-[#ff7a1a]" dir="ltr">
            π {Number(listing.price_pi).toLocaleString('en-US', { maximumFractionDigits: 7 })}
          </p>
          <p className="mt-1 text-sm font-bold text-[#5b6b7c]">سعر الإجماع المعروض: <span dir="ltr">1π = 314,159$</span></p>
          {listing.city && <p className="mt-3 font-semibold">📍 {listing.city}</p>}
          {listing.description && <p className="mt-3 whitespace-pre-wrap leading-relaxed text-[#33475e]">{listing.description}</p>}
          {ordered ? (
            <div className="mt-5 rounded-2xl bg-[#d7f3f0] px-4 py-3 font-bold text-[#075e56]">
              اتعمل طلبك وحجزنا الإعلان ليك. خطوة الدفع بـ Pi جاية في مرحلة الدفع التجريبي، وطلبك ظاهر في السلة.
              <Link href="/cart" className="mt-2 block font-extrabold text-[#0aa79b]">روح للسلة ←</Link>
            </div>
          ) : (
            <button type="button" onClick={buy} disabled={busy}
              className="mt-5 w-full rounded-full bg-[#ff7a1a] px-6 py-3.5 text-lg font-extrabold text-white disabled:opacity-60">
              {busy ? 'جارٍ إنشاء الطلب…' : 'اشتري دلوقتي'}
            </button>
          )}
          {msg && <p role="alert" className="mt-3 rounded-2xl bg-[#ffe0e6] px-4 py-3 font-bold text-[#8a1230]">{msg}</p>}
        </div>
      </div>
      <BottomNav />
    </PageShell>
  )
}
