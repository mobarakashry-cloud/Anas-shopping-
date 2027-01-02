import Link from 'next/link'

export type Listing = {
  id: string
  title: string
  description?: string | null
  price_pi: number | string
  condition?: string | null
  city?: string | null
  created_at?: string
  listing_media?: { url: string; position: number }[]
}

export function listingImage(l: Listing) {
  return [...(l.listing_media || [])].sort((a, b) => a.position - b.position)[0]?.url
}

export function conditionLabel(c?: string | null) {
  return c === 'new' ? 'جديد' : c === 'handmade' ? 'صناعة يدوية' : 'مستعمل'
}

// Real listing card in the locked sunny-market style. No ratings, no
// verified-seller badges: nothing here is invented.
export function ListingCard({ listing }: { listing: Listing }) {
  const img = listingImage(listing)
  const isNew = (listing.condition || '').toLowerCase() === 'new'
  return (
    <Link href={`/product/${listing.id}`} className="block overflow-hidden rounded-3xl bg-white shadow-sm ring-1 ring-[#f6e3cf]">
      <div className="relative aspect-[4/3] bg-gradient-to-br from-[#ffe9d2] to-[#d7f3f0]">
        {img ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={img} alt={listing.title} className="h-full w-full object-cover" loading="lazy" />
        ) : (
          <span className="flex h-full items-center justify-center text-5xl font-extrabold text-[#ff7a1a]/60" aria-hidden>π</span>
        )}
        <span className={`absolute start-2 top-2 rounded-full px-2 py-0.5 text-[11px] font-extrabold text-white ${isNew ? 'bg-[#0aa79b]' : 'bg-[#ff7a1a]'}`}>
          {conditionLabel(listing.condition)}
        </span>
      </div>
      <div className="p-3">
        <h3 className="line-clamp-2 min-h-[2.5rem] font-bold leading-snug text-[#12263f]">{listing.title}</h3>
        {listing.city && <p className="mt-1 text-xs font-medium text-[#5b6b7c]">📍 {listing.city}</p>}
        <p className="mt-2 text-lg font-extrabold text-[#ff7a1a]" dir="ltr">
          π {Number(listing.price_pi).toLocaleString('en-US', { maximumFractionDigits: 7 })}
        </p>
      </div>
    </Link>
  )
}

export function PageShell({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div dir="rtl" className="min-h-screen bg-[#fff8ec] pb-28 text-[#12263f] md:pb-10">
      <main className="mx-auto w-full max-w-5xl px-4 pt-5">
        <h1 className="text-2xl font-extrabold">
          {title}
          <span className="mt-1 block h-1 w-12 rounded-full bg-[#ffb020]" />
        </h1>
        {children}
      </main>
    </div>
  )
}
