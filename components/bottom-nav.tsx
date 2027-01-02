'use client';

import { Home, LayoutGrid, ShoppingCart, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { cn } from '@/lib/utils';

// Locked design bottom nav: Home / Categories / Pi Wallet (center teal π) /
// Cart / Profile. Arabic labels, mobile-first, safe-area padding so nothing
// is cut off or overlapped.
export function BottomNav() {
  const pathname = usePathname();
  const item = (href: string, label: string, Icon: any) => {
    const active = pathname === href;
    return (
      <Link
        key={href + label}
        href={href}
        className={cn(
          'flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold',
          active ? 'text-[#ff7a1a]' : 'text-[#5b6b7c]'
        )}
      >
        <Icon className="h-5 w-5" />
        <span>{label}</span>
        {active && <span className="h-0.5 w-6 rounded-full bg-[#ff7a1a]" />}
      </Link>
    );
  };

  return (
    <nav
      dir="rtl"
      className="fixed inset-x-0 bottom-0 z-50 border-t border-[#f6e3cf] bg-white/97 pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_20px_rgba(18,38,63,0.08)] md:hidden"
      aria-label="التنقل الرئيسي"
    >
      <div className="mx-auto flex max-w-xl items-end px-2">
        {item('/', 'الرئيسية', Home)}
        {item('/search', 'الأقسام', LayoutGrid)}
        <Link
          href="/profile"
          className="flex flex-1 flex-col items-center justify-center gap-0.5 py-1 text-[11px] font-semibold text-[#12263f]"
          aria-label="محفظة Pi"
        >
          <span className="-mt-6 flex h-14 w-14 items-center justify-center rounded-full bg-[#0aa79b] text-3xl font-bold text-white shadow-lg ring-4 ring-[#fff8ec]">
            π
          </span>
          <span>محفظة Pi</span>
        </Link>
        {item('/cart', 'السلة', ShoppingCart)}
        {item('/profile', 'حسابي', User)}
      </div>
    </nav>
  );
}
