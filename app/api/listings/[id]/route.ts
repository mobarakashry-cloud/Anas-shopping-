import { NextResponse } from 'next/server'
import { dbRest } from '@/lib/db'
import { requireDbUser } from '@/lib/require-user'

// Deleted and non-active listings are only visible to their owner and to admins.
export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const rows = await dbRest(
    `listings?id=eq.${encodeURIComponent(id)}&deleted_at=is.null&select=*,listing_media(url,position)`,
  )
  const listing: any = rows?.[0]
  if (!listing) return NextResponse.json({ error: 'not found' }, { status: 404 })

  if (listing.status !== 'active') {
    const user: any = await requireDbUser()
    const allowed = Boolean(user && (listing.seller_id === user.id || user.role === 'admin'))
    if (!allowed) return NextResponse.json({ error: 'not found' }, { status: 404 })
  }
  return NextResponse.json({ listing })
}
