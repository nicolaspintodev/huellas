import { Outlet } from 'react-router-dom'
import { useSession } from '../hooks/useSession'

export function Layout() {
  const { user, postCount, loading } = useSession()

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="animate-pulse rounded-full h-8 w-8 bg-verde-bosque" />
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      <nav className="bg-verde-bosque px-4 py-3 flex items-center gap-4 text-white shadow-sm">
        <div className="font-bold text-xl tracking-tight">Huellas</div>
        {user ? (
          <div className="ml-auto text-sm text-white/90">
            {user.email ? `🐾 ${user.email}` : 'Cuenta anónima'}
            &nbsp;|&nbsp;
            {postCount} publicación(es)
          </div>
        ) : null}
      </nav>
      <main className="max-w-md mx-auto py-6 px-4">
        <Outlet />
      </main>
    </div>
  )
}
