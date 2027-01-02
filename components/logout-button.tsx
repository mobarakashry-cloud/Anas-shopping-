'use client'

import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { LogOut } from 'lucide-react'

export function LogoutButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await fetch('/api/auth/logout', { method: 'POST' })
        } finally {
          router.refresh()
          window.location.href = '/'
        }
      }}
      className="inline-flex items-center gap-2 rounded-full border border-[#f3d9c2] bg-white px-4 py-2 text-sm font-semibold text-[#b34700] disabled:opacity-60"
    >
      <LogOut className="h-4 w-4" />
      {busy ? 'جارٍ تسجيل الخروج…' : 'تسجيل الخروج'}
    </button>
  )
}
