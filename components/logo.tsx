// Anas Shopping logo, recreated in SVG from the owner-approved logo
// (orange bag with white π and teal wave, "Anas" navy / "Shopping" teal /
// orange dot). The exact approved PNG cannot be pushed through the GitHub
// connector (snapshot push is UTF-8 only, no binary), so this faithful SVG
// stands in until the owner adds public/logo.png; swap the <svg> for an
// <Image src="/logo.png"> then, keeping the same size.
export function LogoMark({ className = 'h-11 w-11' }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} role="img" aria-label="Anas Shopping">
      <defs>
        <linearGradient id="anas-bag" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stopColor="#ff7a1a" />
          <stop offset="100%" stopColor="#ffb020" />
        </linearGradient>
      </defs>
      <path d="M22 18v-4a10 10 0 0 1 20 0v4" fill="none" stroke="#ff7a1a" strokeWidth="4" strokeLinecap="round" />
      <path d="M12 18h40l3 34a6 6 0 0 1-6 6H15a6 6 0 0 1-6-6L12 18z" fill="url(#anas-bag)" />
      <text x="32" y="46" textAnchor="middle" fontSize="30" fontWeight="700" fill="#ffffff">π</text>
      <path d="M9 56c10-7 20-2 30-6 6-2 11-6 16-11-1 10-6 17-15 20-10 3-22 1-31-3z" fill="#0aa79b" />
      <circle cx="22" cy="20" r="2.4" fill="#ffffff" />
      <circle cx="42" cy="20" r="2.4" fill="#ffffff" />
    </svg>
  )
}

export function Logo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="flex items-center gap-2" dir="ltr">
      <LogoMark className={compact ? 'h-9 w-9 shrink-0' : 'h-12 w-12 shrink-0'} />
      <span className="leading-none text-left">
        <span className={`block font-extrabold tracking-tight text-[#12263f] ${compact ? 'text-xl' : 'text-2xl'}`}>Anas</span>
        <span className={`block font-bold text-[#0aa79b] ${compact ? 'text-base' : 'text-lg'}`}>
          Shopping<span className="text-[#ff7a1a]">.</span>
        </span>
      </span>
    </span>
  )
}
