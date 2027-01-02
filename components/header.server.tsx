import React from 'react'
import Link from 'next/link'
import { Bell, MapPin, ShoppingCart } from 'lucide-react'
import { getCurrentUser } from '@/lib/get-current-user'
import { Logo } from '@/components/logo'

// Locked sunny-market header: warm cream, approved logo (Anas navy /
// Shopping teal / orange dot), bell + cart circles, username after login.
// No fake notification/cart badge counts.
export default async function HeaderServer() {
  const user = await getCurrentUser()
  const username = user?.username ? String(user.username) : null

  return (
    <header dir="rtl" className="sticky top-0 z-50 w-full border-b border-[#f6e3cf] bg-[#fff8ec]/95 backdrop-blur">
      <div className="mx-auto w-full max-w-5xl px-4">
        <div className="flex min-h-16 items-center justify-between gap-3 py-2">
          <Link href="/" className="min-w-0 shrink-0" aria-label="Anas Shopping — الرئيسية">
            <Logo compact />
          </Link>

          <div className="flex items-center gap-2">
            <Link
              href="/messages"
              aria-label="الرسائل والإشعارات"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#12263f] shadow-sm ring-1 ring-[#f6e3cf]"
            >
              <Bell className="h-5 w-5" />
            </Link>
            <Link
              href="/cart"
              aria-label="سلة التسوق"
              className="flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#12263f] shadow-sm ring-1 ring-[#f6e3cf]"
            >
              <ShoppingCart className="h-5 w-5" />
            </Link>
            {username ? (
              <Link
                href="/profile"
                className="max-w-[9rem] truncate rounded-full bg-[#0aa79b] px-3 py-2 text-sm font-bold text-white"
                title={username}
              >
                {username}
              </Link>
            ) : (
              <Link
                href="/profile"
                className="rounded-full bg-[#ff7a1a] px-3 py-2 text-sm font-bold text-white"
              >
                تسجيل الدخول
              </Link>
            )}
          </div>
        </div>
        <p className="flex items-center gap-1 pb-2 text-xs font-medium text-[#0a7d73]">
          <MapPin className="h-3.5 w-3.5" />
          سوق Pi — اشترِ وبِع بعملة Pi
        </p>
      </div>
    </header>
  )
}
