// Real profile from the Pi session. The old mock "verified
// Seller" page is gone: no fake rating, orders, or verification — counts
// come from the database, and anything unknown shows an honest empty state.
import Link from 'next/link'
import { Package, ShoppingBag, Wallet } from 'lucide-react'
import { getCurrentUser } from '@/lib/get-current-user'
import { requireDbUser } from '@/lib/require-user'
import { dbCount } from '@/lib/db'
import { BottomNav } from '@/components/bottom-nav'
import { LogoutButton } from '@/components/logout-button'

export const dynamic = 'force-dynamic'

function Stat({ label, value, icon }: { label: string; value: number | null; icon: React.ReactNode }) {
  return (
    <div className="rounded-3xl bg-white p-4 text-center shadow-sm ring-1 ring-[#f6e3cf]">
      <div className="mx-auto mb-2 flex h-11 w-11 items-center justify-center rounded-2xl bg-[#ffe9d2] text-[#ff7a1a]">{icon}</div>
      <p className="text-2xl font-extrabold text-[#12263f]">{value === null ? '—' : value.toLocaleString('ar-EG')}</p>
      <p className="text-sm font-semibold text-[#5b6b7c]">{label}</p>
    </div>
  )
}

export default async function ProfilePage() {
  const user: any = await getCurrentUser()

  if (!user) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#fff8ec] pb-28 text-[#12263f]">
        <main className="mx-auto w-full max-w-2xl px-4 pt-10">
          <div className="rounded-3xl bg-white p-8 text-center shadow-sm ring-1 ring-[#f6e3cf]">
            <p className="text-5xl" aria-hidden>π</p>
            <h1 className="mt-3 text-xl font-extrabold">تسجيل الدخول بـ Pi</h1>
            <p className="mx-auto mt-2 max-w-sm text-[#5b6b7c]">
              افتح التطبيق من متصفح Pi ليتم تسجيل دخولك تلقائيًا، ثم حدّث هذه الصفحة.
            </p>
            <Link href="/" className="mt-5 inline-flex rounded-full bg-[#ff7a1a] px-6 py-3 font-bold text-white">
              العودة للرئيسية
            </Link>
          </div>
        </main>
        <BottomNav />
      </div>
    )
  }

  const username = String(user.username || 'مستخدم Pi')
  const dbUser: any = await requireDbUser().catch(() => null)
  const [myListings, myPurchases, mySales] = dbUser
    ? await Promise.all([
        dbCount(`listings?seller_id=eq.${dbUser.id}&deleted_at=is.null&select=id`),
        dbCount(`orders?buyer_id=eq.${dbUser.id}&select=id`),
        dbCount(`orders?seller_id=eq.${dbUser.id}&select=id`),
      ])
    : [null, null, null]

  return (
    <div dir="rtl" className="min-h-screen bg-[#fff8ec] pb-28 text-[#12263f] md:pb-10">
      <main className="mx-auto w-full max-w-2xl px-4 pt-6">
        <section className="rounded-3xl bg-white p-6 shadow-sm ring-1 ring-[#f6e3cf]">
          <div className="flex items-center gap-4">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#ff7a1a] to-[#ffb020] text-2xl font-extrabold text-white" aria-hidden>
              {username.slice(0, 1).toUpperCase()}
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-2xl font-extrabold" dir="auto">{username}</h1>
              <p className="text-sm font-semibold text-[#0a7d73]">مسجّل الدخول بحساب Pi</p>
            </div>
          </div>
          <div className="mt-5 flex flex-wrap gap-2">
            <Link href="/sell" className="inline-flex rounded-full bg-[#ff7a1a] px-5 py-2.5 font-bold text-white">
              انشر إعلانًا
            </Link>
            <LogoutButton />
          </div>
        </section>

        <section className="mt-4 grid grid-cols-3 gap-3" aria-label="أرقامي الحقيقية">
          <Stat label="إعلاناتي" value={myListings} icon={<Package className="h-5 w-5" />} />
          <Stat label="مشترياتي" value={myPurchases} icon={<ShoppingBag className="h-5 w-5" />} />
          <Stat label="مبيعاتي" value={mySales} icon={<Wallet className="h-5 w-5" />} />
        </section>

        {myListings === 0 && (
          <section className="mt-4 rounded-3xl bg-white p-6 text-center shadow-sm ring-1 ring-[#f6e3cf]">
            <p className="font-extrabold">لا توجد إعلانات منشورة منك بعد</p>
            <p className="mt-1 text-[#5b6b7c]">انشر أول إعلان وسيظهر هنا وفي الصفحة الرئيسية.</p>
          </section>
        )}

        <section id="wallet" className="mt-4 rounded-3xl bg-gradient-to-l from-[#0aa79b] to-[#0a7d73] p-6 text-white shadow-sm">
          <p className="flex items-center gap-2 text-lg font-extrabold">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-white/20 text-xl">π</span>
            محفظة Pi
          </p>
          <p className="mt-2 text-white/95">
            الدفع داخل التطبيق قيد التجهيز، وسيظهر رصيدك ومعاملاتك هنا عند تفعيله.
          </p>
          <p className="mt-3 inline-flex rounded-full bg-white/95 px-3 py-1.5 text-sm font-extrabold text-[#12263f]">
            سعر الإجماع: <span dir="ltr">1π = 314,159$</span>
          </p>
        </section>
      </main>
      <BottomNav />
    </div>
  )
}
