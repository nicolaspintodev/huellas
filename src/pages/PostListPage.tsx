import { useCallback, useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { apiJson } from '../lib/api'
import { FilterBar } from '../components/FilterBar'
import { PostCard } from '../components/PostCard'
import { LeafletMap } from '../components/LeafletMap'
import type { PostPublic } from '../types'

const HOURS_MS = 60 * 60 * 1000

interface PostListPageProps {
  kind: 'lost' | 'seen,found' | 'all'
}

export function PostListPage({ kind }: PostListPageProps) {
  const [searchParams] = useSearchParams()
  const [posts, setPosts] = useState<PostPublic[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [viewMode, setViewMode] = useState<'list' | 'map' | 'both'>('list')
  const [userLat, setUserLat] = useState<number | null>(null)
  const [userLng, setUserLng] = useState<number | null>(null)

  const sort = searchParams.get('sort') as 'recent' | 'happened' | 'distance' | null
  const strictColor = searchParams.get('strictColor') === '1'
  const includeUnknownBreed = searchParams.get('includeUnknownBreed') === '1'
  const includeMixedBreed = searchParams.get('includeMixedBreed') === '1'
  const resolved = searchParams.get('status') === 'resolved'
  const includeExpired = searchParams.get('includeExpired') === '1'
  const since = searchParams.get('since') as '6h' | '24h' | '72h' | '7d' | 'all' | null

  const fetchPosts = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      const params = new URLSearchParams()
      if (kind !== 'all') params.set('kind', kind)
      params.set('status', resolved ? 'resolved' : 'active')
      if (includeExpired) params.set('includeExpired', '1')
      if (strictColor) params.set('strictColor', '1')
      if (includeUnknownBreed) params.set('includeUnknownBreed', '1')
      if (includeMixedBreed) params.set('includeMixedBreed', '1')
      if (userLat != null && userLng != null) {
        params.set('lat', String(userLat))
        params.set('lng', String(userLng))
        params.set('radiusKm', sort === 'distance' ? '10' : '6')
      }
      if (sort === 'distance') params.set('sort', 'distance')
      const data = await apiJson<{ items: PostPublic[]; nextCursor?: string }>('/api/posts?' + params.toString())
      let items = data.items ?? []
      // Filtro de ventana temporal en cliente (since no es param de API)
      if (since && since !== 'all') {
        const now = Date.now()
        let hours = 0
        if (since === '6h') hours = 6
        else if (since === '24h') hours = 24
        else if (since === '72h') hours = 72
        else if (since === '7d') hours = 168
        if (hours > 0) {
          items = items.filter((p) => now - p.happenedAt <= hours * HOURS_MS)
        }
      }
      // Orden happened (por fecha del hecho)
      if (sort === 'happened') {
        items = [...items].sort((a, b) => b.happenedAt - a.happenedAt)
      }
      setPosts(items)
    } catch (err: any) {
      setError(err.message || 'Error al cargar las publicaciones.')
    } finally {
      setLoading(false)
    }
  }, [kind, resolved, includeExpired, strictColor, since, sort, userLat, userLng])

  useEffect(() => {
    void fetchPosts()
  }, [fetchPosts])

  useEffect(() => {
    if (!navigator.geolocation) return
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setUserLat(pos.coords.latitude)
        setUserLng(pos.coords.longitude)
      },
      () => {
        // Silencioso: el usuario puede usar "Cerca de mí" del FilterBar
      },
      { timeout: 5000 }
    )
  }, [])

  const postsWithDistance = useMemo(() => {
    if (userLat == null || userLng == null) return posts
    const R = 6371 // km
    return posts.map((p) => {
      if (p.lat == null || p.lng == null) return { ...p, distanceKm: null }
      const dLat = ((p.lat - userLat) * Math.PI) / 180
      const dLng = ((p.lng - userLng) * Math.PI) / 180
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos((userLat * Math.PI) / 180) * Math.cos((p.lat * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
      const distanceKm = 2 * R * Math.asin(Math.sqrt(a))
      return { ...p, distanceKm }
    })
  }, [posts, userLat, userLng])

  const mapPosts = postsWithDistance.filter((p) => p.lat != null && p.lng != null)

  return (
    <div className="min-h-screen">
      <FilterBar initialLat={userLat} initialLng={userLng} />

      {error && (
        <div className="max-w-md mx-auto p-3 rounded bg-rosa-50 border border-rosa-100 text-rosa-700 text-sm mb-4">
          {error}
        </div>
      )}

      <div className="max-w-md mx-auto px-4 py-4">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-bold text-slate-900">
            {kind === 'lost' ? 'Avisos' : kind === 'seen,found' ? 'Reportes' : 'Todas las publicaciones'}
          </h2>
          <span className="text-xs font-semibold text-slate-400 bg-slate-100 px-2 py-1 rounded">
            {posts.length} publicación{posts.length !== 1 ? 'es' : ''}
          </span>
        </div>

        <div className="flex gap-2 mb-4">
          {viewMode !== 'map' && (
            <button
              onClick={() => setViewMode('list')}
              className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
                viewMode === 'list' || viewMode === 'both'
                  ? 'bg-verde-bosque border-verde-bosque text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Lista
            </button>
          )}
          {viewMode !== 'list' && (
            <button
              onClick={() => setViewMode('map')}
              className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
                viewMode === 'map' || viewMode === 'both'
                  ? 'bg-verde-bosque border-verde-bosque text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
              }`}
            >
              Mapa
            </button>
          )}
          {viewMode !== 'list' && viewMode !== 'map' && (
            <button
              onClick={() => setViewMode('both')}
              className="px-3 py-1.5 rounded border text-xs font-medium border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
            >
              Ambos
            </button>
          )}
        </div>

        {loading && posts.length === 0 && (
          <div className="min-h-[300px] flex items-center justify-center">
            <div className="animate-pulse rounded-full h-8 w-8 bg-verde-bosque" />
          </div>
        )}

        {viewMode !== 'map' && !loading && posts.length === 0 && !error && (
          <div className="min-h-[300px] flex flex-col items-center justify-center text-slate-400">
            No hay publicaciones con estos filtros.
          </div>
        )}

        {viewMode !== 'map' && !loading && posts.length > 0 && (
          <div className="space-y-3">
            {postsWithDistance.map((p) => (
              <PostCard key={p.id} post={p} />
            ))}
          </div>
        )}

        {(viewMode === 'map' || viewMode === 'both') && !loading && (
          <div className="mt-4 rounded-xl border border-slate-200 overflow-hidden">
            <LeafletMap
              mode="public-circle"
              lat={userLat ?? mapPosts[0]?.lat ?? null}
              lng={userLng ?? mapPosts[0]?.lng ?? null}
              radiusMeters={250}
              className="h-[400px] w-full"
            />
          </div>
        )}
      </div>
    </div>
  )
}
