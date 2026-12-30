import { useMemo } from 'react'
import { Link as RouterLink } from 'react-router-dom'
import type { PostPublic } from '../types'

const KIND_BADGE: Record<string, { label: string; color: string }> = {
  lost: { label: 'PERDIDO', color: 'bg-amar-avisos text-slate-900' },
  seen: { label: 'VISTO EN LA CALLE', color: 'bg-teal-reportes text-white' },
  found: { label: 'EN RESGUARDO', color: 'bg-blue-600 text-white' },
}

const SIZE_LABEL: Record<string, string> = {
  small: 'Chico', medium: 'Mediano', large: 'Grande', unknown: '',
}

function relativeTime(ms: number): string {
  const now = Date.now()
  const diffMs = now - ms
  const diffH = Math.floor(diffMs / 3600000)
  if (diffH < 1) return 'Hace menos de 1 hora'
  if (diffH < 24) return `Hace ${diffH} hora${diffH > 1 ? 's' : ''}`
  const diffD = Math.floor(diffH / 24)
  if (diffD < 30) return `Hace ${diffD} día${diffD > 1 ? 's' : ''}`
  const diffM = Math.floor(diffD / 30)
  if (diffM < 12) return `Hace ${diffM} mes${diffM > 1 ? 'es' : ''}`
  return `Hace ${Math.floor(diffM / 12)} año${Math.floor(diffM / 12) > 1 ? 's' : ''}`
}

function distanceLabel(distanceBand: string | null): string | null {
  if (!distanceBand) return null
  const labels: Record<string, string> = {
    lt_500m: 'A menos de 500 m',
    lt_1km: 'Entre 500 m y 1 km',
    lt_3km: 'Entre 1 y 3 km',
    lt_6km: 'Entre 3 y 6 km',
    gt_6km: 'A más de 6 km',
  }
  return labels[distanceBand] ?? null
}

export interface PostCardProps {
  post: PostPublic
  isMap?: boolean
}

export function PostCard({ post, isMap = false }: PostCardProps) {
  const kindInfo = KIND_BADGE[post.kind]
  const firstPhoto = post.thumbnails?.[0]
  const distanceText = distanceLabel(post.distanceBand)
  const thumb = firstPhoto ? `${firstPhoto}` : null

  const signs = useMemo(() => {
    const items: string[] = []
    if (post.size && post.size !== 'unknown') items.push(SIZE_LABEL[post.size] ?? post.size)
    if (post.collar === 'yes') items.push('Con collar')
    if (post.neighborhood) items.push(post.neighborhood)
    return items
  }, [post.size, post.collar, post.neighborhood])

  return (
    <RouterLink
      to={post.urlPath}
      className="block rounded-xl border border-slate-200 bg-white hover:shadow-sm transition-shadow duration-200"
    >
      <div className="relative aspect-[4/3] rounded-t-xl overflow-hidden bg-hueso">
        {thumb ? (
          <img src={thumb} alt="" className="w-full h-full object-cover" loading="lazy" decoding="async" />
        ) : (
          <div className="w-full h-full flex items-center justify-center text-slate-300">
            🐾
          </div>
        )}
        <span className={`absolute top-2 left-2 px-2 py-0.5 rounded text-xs font-semibold ${kindInfo.color} z-10`}>
          {kindInfo.label}
        </span>
        {post.distanceBand && !isMap && distanceText && (
          <span className="absolute top-2 right-2 px-2 py-0.5 rounded bg-white/90 border border-slate-200 text-xs text-slate-600 z-10 shadow-sm">
            {distanceText}
          </span>
        )}
      </div>
      <div className="p-3">
        <h3 className="text-sm font-bold text-slate-900 leading-tight mb-1">
          {post.petName ? `Perdido: ${post.petName}` : kindInfo.label}
        </h3>
        <p className="text-xs text-slate-500 mb-2">{relativeTime(post.happenedAt)}</p>
        <div className="flex flex-wrap gap-1.5 mb-2">
          {signs.map((s, i) => (
            <span key={i} className="px-2 py-0.5 rounded border border-slate-200 text-[10px] text-slate-600 bg-white">
              {s}
            </span>
          ))}
          {signs.length === 0 && (
            <span className="px-2 py-0.5 rounded border border-slate-200 text-[10px] text-slate-400 bg-white">
              Sin datos de señas
            </span>
          )}
        </div>
        <p className="text-xs font-medium text-slate-700">
          {post.kind === 'found' && post.custody ? 'En resguardo' : ''}
        </p>
      </div>
    </RouterLink>
  )
}
