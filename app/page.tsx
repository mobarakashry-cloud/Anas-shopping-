'use client';

// Locked sunny-market home (owner-approved design, 2026-12-31): warm cream,
// orange/teal, search with voice+scan, category icon row, orange hero with
// gold π coins, product grid with NEW/USED badges and π prices, bottom nav.
// Honesty rule: the approved image's deal/countdown/ratings/verified-seller
// content was mock, so it is NOT faked here — the grid shows real listings
// from /api/listings or an honest empty state with a publish CTA.
import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import {
  Baby, Dumbbell, Heart, LayoutGrid, Mic, ScanLine, Search, Shirt,
  Smartphone, Sofa, Sparkles, Watch,
} from 'lucide-react';
import { BottomNav } from '@/components/bottom-nav';

type Listing = {
  id: string;
  title: string;
  description?: string | null;
  price_pi: number | string;
  condition?: string | null;
  city?: string | null;
  created_at?: string;
  listing_media?: { url: string; position: number }[];
};

const CATEGORIES = [
  { id: 'all', label: 'الكل', icon: LayoutGrid, keywords: [] as string[] },
  { id: 'fashion', label: 'أزياء', icon: Shirt, keywords: ['fashion', 'ملابس', 'حذاء', 'أزياء'] },
  { id: 'electronics', label: 'إلكترونيات', icon: Smartphone, keywords: ['electronics', 'هاتف', 'موبايل', 'إلكترون'] },
  { id: 'watches', label: 'ساعات', icon: Watch, keywords: ['watch', 'ساعة', 'ساعات'] },
  { id: 'beauty', label: 'جمال', icon: Sparkles, keywords: ['beauty', 'عطر', 'جمال'] },
  { id: 'home', label: 'المنزل', icon: Sofa, keywords: ['home', 'منزل', 'أثاث'] },
  { id: 'kids', label: 'أطفال', icon: Baby, keywords: ['kids', 'أطفال', 'لعبة'] },
  { id: 'sports', label: 'رياضة', icon: Dumbbell, keywords: ['sports', 'رياضة'] },
];

const CATEGORY_BG = ['bg-[#ff7a1a] text-white', 'bg-[#ffe3cf]', 'bg-[#d7f3f0]', 'bg-[#ece4ff]', 'bg-[#ffe0e6]', 'bg-[#d9f2e4]', 'bg-[#fff0c9]', 'bg-[#dceeff]'];

function PiCoins() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
      {[
        'left-4 top-4 h-10 w-10 text-lg', 'left-16 bottom-6 h-8 w-8 text-sm',
        'right-6 top-6 h-12 w-12 text-xl', 'right-20 bottom-4 h-9 w-9 text-base',
      ].map((cls) => (
        <span key={cls} className={`absolute flex items-center justify-center rounded-full bg-gradient-to-br from-[#ffd95e] to-[#f5a623] font-extrabold text-[#8a5a00] shadow-md ring-2 ring-[#ffe9a8] ${cls}`}>
          π
        </span>
      ))}
    </div>
  );
}

export default function HomePage() {
  const [listings, setListings] = useState<Listing[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [category, setCategory] = useState('all');
  const [query, setQuery] = useState('');
  const [favorites, setFavorites] = useState<Set<string>>(new Set());

  useEffect(() => {
    let alive = true;
    fetch('/api/listings')
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((d) => { if (alive) setListings(Array.isArray(d?.listings) ? d.listings : []); })
      .catch(() => { if (alive) { setListings([]); setLoadError(true); } });
    return () => { alive = false; };
  }, []);

  const visible = useMemo(() => {
    const cat = CATEGORIES.find((c) => c.id === category);
    const q = query.trim().toLowerCase();
    return (listings || []).filter((l) => {
      const hay = `${l.title} ${l.description || ''}`.toLowerCase();
      if (q && !hay.includes(q)) return false;
      if (cat && cat.keywords.length && !cat.keywords.some((k) => hay.includes(k))) return false;
      return true;
    });
  }, [listings, category, query]);

  const voiceSearch = () => {
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) { alert('البحث الصوتي غير متاح في هذا المتصفح'); return; }
    const rec = new SR();
    rec.lang = 'ar-EG';
    rec.onresult = (e: any) => setQuery(e.results?.[0]?.[0]?.transcript || '');
    rec.start();
  };

  return (
    <div dir="rtl" className="min-h-screen bg-[#fff8ec] pb-28 text-[#12263f] md:pb-10">
      <main className="mx-auto w-full max-w-5xl px-4 pt-4">
        {/* Search with voice + scan, as in the approved design */}
        <div className="flex items-center gap-2 rounded-2xl bg-white p-2 shadow-sm ring-1 ring-[#f6e3cf]">
          <Search className="h-5 w-5 shrink-0 text-[#ff7a1a]" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="ابحث عن حذاء، هاتف، ساعة…"
            aria-label="ابحث في الإعلانات"
            className="min-w-0 flex-1 bg-transparent text-base outline-none placeholder:text-[#8a97a5]"
          />
          <button type="button" onClick={voiceSearch} aria-label="البحث الصوتي" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-[#0aa79b] hover:bg-[#e6f7f5]">
            <Mic className="h-5 w-5" />
          </button>
          <Link href="/search" aria-label="مسح وتصفح الأقسام" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ff7a1a] text-white">
            <ScanLine className="h-5 w-5" />
          </Link>
        </div>

        {/* Category icon row */}
        <div className="mt-5 flex gap-3 overflow-x-auto pb-2 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {CATEGORIES.map((c, i) => {
            const Icon = c.icon;
            const active = category === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setCategory(c.id)}
                aria-pressed={active}
                className="flex w-[4.5rem] shrink-0 flex-col items-center gap-1.5"
              >
                <span className={`flex h-14 w-14 items-center justify-center rounded-2xl ${active ? 'bg-[#ff7a1a] text-white shadow-md' : `${CATEGORY_BG[i]} text-[#12263f]`}`}>
                  <Icon className="h-6 w-6" />
                </span>
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${active ? 'bg-[#ff7a1a] text-white' : 'text-[#12263f]'}`}>{c.label}</span>
              </button>
            );
          })}
        </div>

        {/* Orange hero with π coins — honest content, no fake deal/countdown */}
        <section className="relative mt-4 overflow-hidden rounded-3xl bg-gradient-to-l from-[#ff7a1a] via-[#ff9a3d] to-[#ffb020] p-6 text-white shadow-md">
          <PiCoins />
          <div className="relative max-w-md">
            <p className="text-sm font-bold tracking-wide">⚡ سوق أنس للتسوق</p>
            <h1 className="mt-1 text-3xl font-extrabold leading-tight">اشترِ وبِع بعملة Pi</h1>
            <p className="mt-2 text-base font-medium text-white/95">
              إعلانات حقيقية من البائعين، والدفع بـ Pi داخل التطبيق.
            </p>
            <p className="mt-3 inline-flex items-center gap-2 rounded-full bg-white/95 px-3 py-1.5 text-sm font-extrabold text-[#12263f]">
              سعر الإجماع: <span dir="ltr">1π = 314,159$</span>
            </p>
            <div className="mt-4">
              <Link href="/sell" className="inline-flex items-center gap-2 rounded-full bg-[#12263f] px-5 py-2.5 font-bold text-white">
                انشر إعلانك ←
              </Link>
            </div>
          </div>
        </section>

        {/* Real listings grid */}
        <div className="mt-7 flex items-end justify-between gap-3">
          <h2 className="text-xl font-extrabold">
            إعلانات حقيقية
            <span className="mt-1 block h-1 w-10 rounded-full bg-[#ffb020]" />
          </h2>
          <Link href="/search" className="shrink-0 font-bold text-[#0aa79b]">عرض الكل ←</Link>
        </div>

        {listings === null ? (
          <p className="py-14 text-center font-semibold text-[#5b6b7c]">جارٍ تحميل الإعلانات…</p>
        ) : visible.length === 0 ? (
          <div className="mt-4 rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-[#f6e3cf]">
            <p className="text-5xl" aria-hidden>🛍️</p>
            <p className="mt-3 text-lg font-extrabold">
              {loadError ? 'تعذّر تحميل الإعلانات الآن' : query || category !== 'all' ? 'لا توجد إعلانات مطابقة بعد' : 'لسه مفيش إعلانات منشورة'}
            </p>
            <p className="mx-auto mt-1 max-w-sm text-[#5b6b7c]">
              {loadError ? 'حدّث الصفحة وحاول مرة أخرى.' : 'كن أول من ينشر إعلانًا حقيقيًا في السوق.'}
            </p>
            <Link href="/sell" className="mt-4 inline-flex rounded-full bg-[#ff7a1a] px-6 py-3 font-bold text-white">
              انشر أول إعلان
            </Link>
          </div>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
            {visible.map((l) => {
              const img = [...(l.listing_media || [])].sort((a, b) => a.position - b.position)[0]?.url;
              const isNew = (l.condition || '').toLowerCase() === 'new';
              const fav = favorites.has(l.id);
              return (
                <article key={l.id} className="overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#f6e3cf]">
                  <div className="relative aspect-[4/3] bg-gradient-to-br from-[#ffe9d2] to-[#d7f3f0]">
                    {img ? (
                      // Seller-provided image URL; plain img avoids next/image host config.
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={img} alt={l.title} className="h-full w-full object-cover" loading="lazy" />
                    ) : (
                      <span className="flex h-full items-center justify-center text-5xl font-extrabold text-[#ff7a1a]/60" aria-hidden>π</span>
                    )}
                    <span className={`absolute start-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white ${isNew ? 'bg-[#0aa79b]' : 'bg-[#ff7a1a]'}`}>
                      {isNew ? 'جديد' : 'مستعمل'}
                    </span>
                    <button
                      type="button"
                      aria-label="إضافة للمفضلة"
                      aria-pressed={fav}
                      onClick={() => setFavorites((prev) => { const n = new Set(prev); if (n.has(l.id)) n.delete(l.id); else n.add(l.id); return n; })}
                      className="absolute end-2 top-2 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow"
                    >
                      <Heart className={`h-4 w-4 ${fav ? 'fill-[#ff7a1a] text-[#ff7a1a]' : 'text-[#5b6b7c]'}`} />
                    </button>
                  </div>
                  <div className="p-3">
                    <h3 className="line-clamp-2 min-h-[2.5rem] font-bold leading-snug">{l.title}</h3>
                    {l.city && <p className="mt-1 text-xs font-medium text-[#5b6b7c]">📍 {l.city}</p>}
                    <p className="mt-2 text-lg font-extrabold text-[#ff7a1a]" dir="ltr">
                      π {Number(l.price_pi).toLocaleString('en-US', { maximumFractionDigits: 7 })}
                    </p>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </main>
      <BottomNav />
    </div>
  );
}
