'use client'

// Real search over /api/listings (locked sunny design). No mock products.
import { Suspense, useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { Search } from 'lucide-react'
import { BottomNav } from '@/components/bottom-nav'
import { ListingCard, PageShell, type Listing } from '@/components/listing-card'

function SearchInner() {
  const params = useSearchParams()
  const [query, setQuery] = useState(params.get('q') || '')
  const [condition, setCondition] = useState('all')
  const [sort, setSort] = useState('newest')
  const [listings, setListings] = useState<Listing[] | null>(null)
  const [error, setError] = useState(false)

  useEffect(() => {
    let alive = true
    setListings(null); setError(false)
    const q = query.trim()
    const t = setTimeout(() => {
      fetch(`/api/listings${q ? `?q=${encodeURIComponent(q)}` : ''}`)
        .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
        .then((d) => { if (alive) setListings(Array.isArray(d?.listings) ? d.listings : []) })
        .catch(() => { if (alive) { setListings([]); setError(true) } })
    }, 350)
    return () => { alive = false; clearTimeout(t) }
  }, [query])

  const visible = useMemo(() => {
    let rows = [...(listings || [])]
    if (condition !== 'all') rows = rows.filter((l) => (l.condition || 'used') === condition)
    if (sort === 'price_asc') rows.sort((a, b) => Number(a.price_pi) - Number(b.price_pi))
    if (sort === 'price_desc') rows.sort((a, b) => Number(b.price_pi) - Number(a.price_pi))
    return rows
  }, [listings, condition, sort])

  const chip = (value: string, label: string) => (
    <button key={value} type="button" onClick={() => setCondition(value)} aria-pressed={condition === value}
      className={`rounded-full px-4 py-2 text-sm font-bold ${condition === value ? 'bg-[#ff7a1a] text-white' : 'bg-white text-[#12263f] ring-1 ring-[#f6e3cf]'}`}>
      {label}
    </button>
  )

  return (
    <PageShell title="الأقسام والبحث">
      <div className="mt-4 flex items-center gap-2 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-[#f6e3cf]">
        <Search className="h-5 w-5 shrink-0 text-[#ff7a1a]" />
        <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="ابحث في الإعلانات الحقيقية…"
          aria-label="ابحث في الإعلانات" className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#8a97a5]" />
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {chip('all', 'الكل')}{chip('new', 'جديد')}{chip('used', 'مستعمل')}{chip('handmade', 'صناعة يدوية')}
        <select value={sort} onChange={(e) => setSort(e.target.value)} aria-label="ترتيب النتائج"
          className="ms-auto rounded-full bg-white px-3 py-2 text-sm font-bold ring-1 ring-[#f6e3cf]">
          <option value="newest">الأحدث</option>
          <option value="price_asc">السعر: من الأقل</option>
          <option value="price_desc">السعر: من الأعلى</option>
        </select>
      </div>
      {listings === null ? (
        <p className="py-14 text-center font-semibold text-[#5b6b7c]">جارٍ البحث…</p>
      ) : visible.length === 0 ? (
        <div className="mt-4 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-[#f6e3cf]">
          <p className="text-5xl" aria-hidden>🔎</p>
          <p className="mt-3 text-lg font-extrabold">{error ? 'تعذّر تحميل الإعلانات الآن' : 'لا توجد إعلانات مطابقة بعد'}</p>
          <p className="mt-1 text-[#5b6b7c]">{error ? 'حدّث الصفحة وحاول مرة أخرى.' : 'جرّب كلمة أخرى، أو انشر إعلانك.'}</p>
          <Link href="/sell" className="mt-4 inline-flex rounded-full bg-[#ff7a1a] px-6 py-3 font-bold text-white">انشر إعلان</Link>
        </div>
      ) : (
        <>
          <p className="mt-4 text-sm font-bold text-[#5b6b7c]">{visible.length} إعلان حقيقي</p>
          <div className="mt-3 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {visible.map((l) => <ListingCard key={l.id} listing={l} />)}
          </div>
        </>
      )}
      <BottomNav />
    </PageShell>
  )
}

export default function SearchPage() {
  return <Suspense fallback={<PageShell title="الأقسام والبحث"><p className="py-14 text-center font-semibold text-[#5b6b7c]">جارٍ التحميل…</p></PageShell>}><SearchInner /></Suspense>
}
