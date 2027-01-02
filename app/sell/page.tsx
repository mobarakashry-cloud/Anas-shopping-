'use client'

// Real listing creation wired to POST /api/listings (locked sunny design).
// Images are seller-provided URLs (1-3, as the API validates); direct
// upload is a later batch and is not faked here.
import { useState } from 'react'
import Link from 'next/link'
import { BottomNav } from '@/components/bottom-nav'
import { PageShell } from '@/components/listing-card'

const inputCls = 'w-full rounded-2xl bg-white px-4 py-3 text-base outline-none ring-1 ring-[#f6e3cf] focus:ring-2 focus:ring-[#ff7a1a]'
const labelCls = 'mb-1.5 block text-sm font-extrabold'

export default function SellPage() {
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [price, setPrice] = useState('')
  const [condition, setCondition] = useState('used')
  const [city, setCity] = useState('')
  const [images, setImages] = useState(['', '', ''])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [doneId, setDoneId] = useState('')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setError(''); setDoneId('')
    const urls = images.map((u) => u.trim()).filter(Boolean)
    if (!title.trim()) return setError('اكتب عنوان الإعلان')
    if (!(Number(price) > 0)) return setError('اكتب سعرًا صحيحًا بعملة Pi أكبر من صفر')
    if (urls.length < 1) return setError('حط رابط صورة واحدة على الأقل (حتى 3 صور)')
    setBusy(true)
    try {
      const r = await fetch('/api/listings', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ title: title.trim(), description: description.trim() || null, price_pi: Number(price), condition, city: city.trim() || null, images: urls }),
      })
      const d = await r.json().catch(() => ({}))
      if (r.status === 401) throw new Error('لازم تسجل دخولك بـ Pi الأول عشان تنشر إعلان')
      if (!r.ok) throw new Error(d?.error ? `تعذّر النشر: ${d.error}` : 'تعذّر نشر الإعلان الآن، حاول مرة أخرى')
      setDoneId(d.listing.id)
    } catch (err: any) {
      setError(err?.message || 'تعذّر نشر الإعلان الآن')
    } finally { setBusy(false) }
  }

  return (
    <PageShell title="انشر إعلانك">
      <p className="mt-2 max-w-xl text-[#5b6b7c]">إعلان حقيقي يظهر في السوق فورًا بعد النشر، والسعر بعملة Pi. سعر الإجماع المعروض في التطبيق: <span dir="ltr" className="font-bold text-[#12263f]">1π = 314,159$</span></p>
      {doneId ? (
        <div className="mt-6 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-[#f6e3cf]">
          <p className="text-5xl" aria-hidden>🎉</p>
          <p className="mt-3 text-lg font-extrabold">اتنشر إعلانك بنجاح</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <Link href={`/product/${doneId}`} className="rounded-full bg-[#ff7a1a] px-6 py-3 font-bold text-white">شوف إعلانك</Link>
            <button type="button" onClick={() => { setDoneId(''); setTitle(''); setDescription(''); setPrice(''); setImages(['', '', '']) }}
              className="rounded-full bg-white px-6 py-3 font-bold ring-1 ring-[#f6e3cf]">انشر إعلان تاني</button>
          </div>
        </div>
      ) : (
        <form onSubmit={submit} className="mt-6 grid max-w-2xl gap-4">
          <div><label className={labelCls} htmlFor="title">عنوان الإعلان *</label>
            <input id="title" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} placeholder="مثال: هاتف مستعمل بحالة ممتازة" /></div>
          <div><label className={labelCls} htmlFor="desc">الوصف</label>
            <textarea id="desc" value={description} onChange={(e) => setDescription(e.target.value)} rows={4} className={inputCls} placeholder="اكتب حالة المنتج وكل التفاصيل المهمة للمشتري" /></div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div><label className={labelCls} htmlFor="price">السعر بـ Pi *</label>
              <input id="price" value={price} onChange={(e) => setPrice(e.target.value)} inputMode="decimal" dir="ltr" className={`${inputCls} text-left`} placeholder="0.5" /></div>
            <div><label className={labelCls} htmlFor="cond">الحالة</label>
              <select id="cond" value={condition} onChange={(e) => setCondition(e.target.value)} className={inputCls}>
                <option value="new">جديد</option><option value="used">مستعمل</option><option value="handmade">صناعة يدوية</option>
              </select></div>
            <div><label className={labelCls} htmlFor="city">المدينة</label>
              <input id="city" value={city} onChange={(e) => setCity(e.target.value)} className={inputCls} placeholder="القاهرة" /></div>
          </div>
          <fieldset>
            <legend className={labelCls}>روابط الصور * (من 1 إلى 3)</legend>
            <div className="grid gap-2">
              {images.map((u, i) => (
                <input key={i} value={u} dir="ltr" placeholder={`https://… صورة ${i + 1}`}
                  onChange={(e) => setImages((prev) => prev.map((x, j) => (j === i ? e.target.value : x)))}
                  className={`${inputCls} text-left`} aria-label={`رابط الصورة ${i + 1}`} />
              ))}
            </div>
            <p className="mt-1.5 text-sm text-[#5b6b7c]">رفع الصور مباشرة من الجهاز جاي في مرحلة لاحقة؛ دلوقتي حط رابط صورة جاهز.</p>
          </fieldset>
          {error && <p role="alert" className="rounded-2xl bg-[#ffe0e6] px-4 py-3 font-bold text-[#8a1230]">{error}</p>}
          <button type="submit" disabled={busy} className="rounded-full bg-[#ff7a1a] px-6 py-3.5 text-lg font-extrabold text-white disabled:opacity-60">
            {busy ? 'جارٍ النشر…' : 'انشر الإعلان'}
          </button>
        </form>
      )}
      <BottomNav />
    </PageShell>
  )
}
