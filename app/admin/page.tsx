import { getCurrentUser } from '@/lib/get-current-user'
import AdminDashboardClient from '@/components/admin-dashboard-client'
import { redirect } from 'next/navigation'

export default async function AdminPage() {
  const user = await getCurrentUser()

  const isAdmin = user?.role === 'admin'

  if (!user) return redirect('/')
  if (!isAdmin) return redirect('/forbidden')

  return <AdminDashboardClient user={user} />
}
