import { useState, useEffect, useCallback, useMemo } from 'react'
import { useNavigate, useParams, useLocation } from 'react-router-dom'
import { apiJson, apiFetch } from '../lib/api'
import { ContactWhatsAppButton } from '../components/ContactWhatsAppButton'
import { AntiScamNotice } from '../components/AntiScamNotice'
import { LeafletMap } from '../components/LeafletMap'
import type { PostPublicDetail, PostOwnerView } from '../types'

type PostDetailData = PostPublicDetail | PostOwnerView

const KIND_LABEL: Record<string, { badge: string; title: string; color: string }> = {
  lost: { badge: 'PERDIDO', title: 'Perro perdido', color: 'bg-amar-avisos text-slate-900' },
  seen: { badge: 'VISTO EN LA CALLE', title: 'Perro visto en la calle', color: 'bg-teal-reportes text-white' },
  found: { badge: 'EN RESGUARDO', title: 'Perro en resguardo', color: 'bg-blue-600 text-white' },
}

const SIZE_LABEL: Record<string, string> = {
  small: 'Chico', medium: 'Mediano', large: 'Grande', unknown: '',
}
const COAT_LABEL: Record<string, string> = {
  short: 'Pelo corto', medium: 'Pelo medio', long: 'Pelo largo', wire: 'Pelo alambre', unknown: '',
}
const SEX_LABEL: Record<string, string> = { male: 'Macho', female: 'Hembra', unknown: '' }
const AGE_LABEL: Record<string, string> = { puppy: 'Cachorro', adult: 'Adulto', senior: 'Senior', unknown: '' }
const COLLAR_COLOR_LABEL: Record<string, string> = {
  red: 'Rojo', blue: 'Azul', green: 'Verde', yellow: 'Amarillo', black: 'Negro', white: 'Blanco', brown: 'Marrón', other: 'Otro', unknown: '',
}
const CUSTODY_LABEL: Record<string, string> = {
  with_me: 'Lo tengo conmigo', vet: 'En veterinaria', shelter: 'En refugio',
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

function formatDate(ms: number): string {
  return new Date(ms).toLocaleString('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  })
}

export function PostDetailPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const location = useLocation()
  const [post, setPost] = useState<PostDetailData | null>(null)
  const [loading, setLoading] = useState(true)
  const [notFound, setNotFound] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [modalOpen, setModalOpen] = useState(false)
  const [modalIndex, setModalIndex] = useState(0)
  const [ownerActionLoading, setOwnerActionLoading] = useState(false)
  const [ownerActionError, setOwnerActionError] = useState<string | null>(null)

  useEffect(() => {
    if (!id) {
      setNotFound(true)
      setLoading(false)
      return
    }
    const postId = Number(id)
    if (!postId) {
      setNotFound(true)
      setLoading(false)
      return
    }

    apiJson<PostDetailData>(`/posts/${postId}`)
      .then((data) => {
        setPost(data)
        // Canonicalización de ruta
        const expected = data.kind === 'lost' ? 'aviso' : 'reporte'
        const current = location.pathname.split('/')[1]
        if (current !== expected) {
          const search = location.search
          navigate(data.urlPath + search, { replace: true })
        }
      })
      .catch((err: any) => {
        if (err.code === 'NOT_FOUND' || err.code === 404) {
          setNotFound(true)
        } else {
          setError(err.message || 'Error al cargar la publicación.')
        }
        setLoading(false)
      })
  }, [id, location.pathname, location.search, navigate])

  const isOwner = post?.isOwner === true
  const photos = post?.photos ?? []
  const isPublic = post?.status === 'active' || post?.status === 'resolved'
  const kindInfo = KIND_LABEL[post?.kind ?? 'lost']
  const title = post?.kind === 'lost' && post.petName
    ? `Perdido: ${post.petName}`
    : kindInfo?.title ?? 'Publicación'

  const knownSigns = useMemo(() => {
    if (!post) return []
    const signs: Array<{ label: string; value: string }> = []
    if (post.size && post.size !== 'unknown') signs.push({ label: 'Tamaño', value: SIZE_LABEL[post.size] ?? post.size })
    if (post.pattern && post.pattern !== 'unknown') signs.push({ label: 'Patrón', value: post.pattern })
    if (post.coatLength && post.coatLength !== 'unknown') signs.push({ label: 'Pelo', value: COAT_LABEL[post.coatLength] ?? post.coatLength })
    if (post.sex && post.sex !== 'unknown') signs.push({ label: 'Sexo', value: SEX_LABEL[post.sex] ?? post.sex })
    if (post.ageGroup && post.ageGroup !== 'unknown') signs.push({ label: 'Edad', value: AGE_LABEL[post.ageGroup] ?? post.ageGroup })
    if (post.collar === 'yes' && post.collarColor) signs.push({ label: 'Collar', value: COLLAR_COLOR_LABEL[post.collarColor] ?? post.collarColor })
    if (post.behavior && post.behavior !== 'unknown') signs.push({ label: 'Comportamiento', value: post.behavior })
    if (post.kind === 'found' && post.custody) signs.push({ label: 'Custodia', value: CUSTODY_LABEL[post.custody] ?? post.custody })
    if (post.colors?.primary) signs.push({ label: 'Color principal', value: post.colors.primary })
    if (post.colors?.secondary?.length) signs.push({ label: 'Color secundario', value: post.colors.secondary.join(', ') })
    if (post.breeds?.length) signs.push({ label: 'Raza', value: post.breeds.map((b) => b.name).join(', ') })
    if (!signs.length) signs.push({ label: 'Sin datos', value: 'Sin datos de raza ni señas físicas registrados.' })
    return signs
  }, [post])

  const handleOwnerAction = useCallback(async (action: string) => {
    if (!post) return
    setOwnerActionLoading(true)
    setOwnerActionError(null)
    try {
      await apiFetch(`/posts/${post.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ action }),
        headers: { 'Content-Type': 'application/json', 'X-Huellas-Request': '1' },
      })
      // Refrescar el post
      const updated = await apiJson<PostDetailData>(`/posts/${post.id}`)
      setPost(updated)
      navigate(post.urlPath, { replace: true })
    } catch (err: any) {
      setOwnerActionError(err.message || 'No se pudo completar la acción.')
      setOwnerActionLoading(false)
    }
  }, [post, navigate])

  const handleDelete = useCallback(async () => {
    if (!post) return
    if (!window.confirm('¿Estás seguro de que querés eliminar esta publicación? Se borrarán también sus fotos.')) return
    setOwnerActionLoading(true)
    try {
      await apiFetch(`/posts/${post.id}`, {
        method: 'DELETE',
        headers: { 'X-Huellas-Request': '1' },
      })
      navigate('/mis-publicaciones')
    } catch (err: any) {
      setOwnerActionError(err.message || 'No se pudo eliminar la publicación.')
      setOwnerActionLoading(false)
    }
  }, [post, navigate])

  const photosWithIndex = photos.map((p, i) => ({ ...p, index: i }))

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center py-12">
        <div className="animate-pulse rounded-full h-8 w-8 bg-verde-bosque" />
      </div>
    )
  }

  if (notFound || !post) {
    return (
      <div className="min-h-screen flex items-center justify-center py-12 text-center">
        <div>
          <h2 className="text-xl font-bold text-verde-bosque">Publicación no encontrada</h2>
          <p className="text-slate-500 mt-2">La publicación no existe o no está disponible públicamente.</p>
        </div>
      </div>
    )
  }

  const isActive = post.status === 'active'
  const isResolved = post.status === 'resolved'

  return (
    <div className="min-h-screen">
      {/* Galería modal */}
      {modalOpen && photos.length > 0 && (
        <div className="fixed inset-0 z-50 bg-black/90 flex items-center justify-center p-4" onClick={() => setModalOpen(false)}>
          <div className="relative w-full max-w-2xl max-h-[90vh] flex flex-col" onClick={(e) => e.stopPropagation()}>
            <button
              onClick={() => setModalOpen(false)}
              className="absolute -top-10 right-0 text-white"
            >
              ✕ Cerrar
            </button>
            <img
              src={photosWithIndex[modalIndex].url}
              alt={`Foto ${modalIndex + 1} de ${photos.length}`}
              className="w-full h-auto max-h-[70vh] rounded-lg shadow-2xl object-contain bg-slate-900"
            />
            <div className="mt-3 flex items-center justify-between text-white">
              <span className="text-sm opacity-80">{modalIndex + 1} / {photos.length}</span>
              <div className="flex gap-2">
                {modalIndex > 0 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setModalIndex((i) => i - 1) }}
                    className="px-3 py-1 bg-white text-slate-900 rounded text-sm font-semibold hover:bg-slate-200"
                  >
                    Anterior
                  </button>
                )}
                {modalIndex < photos.length - 1 && (
                  <button
                    onClick={(e) => { e.stopPropagation(); setModalIndex((i) => i + 1) }}
                    className="px-3 py-1 bg-white text-slate-900 rounded text-sm font-semibold hover:bg-slate-200"
                  >
                    Siguiente
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      <main className="max-w-md mx-auto py-6 px-4">
        {error && (
          <div className="p-3 rounded bg-rosa-50 border border-rosa-100 text-rosa-700 text-sm mb-4">
            {error}
          </div>
        )}

        {/* Encabezado */}
        <div className="mb-6">
          <div className="flex items-center gap-2 mb-2">
            <span className={`px-2 py-0.5 rounded text-xs font-semibold ${kindInfo.color}`}>
              {kindInfo.badge}
            </span>
            {isOwner && (
              <span className="text-xs font-semibold text-verde-bosque">Tu publicación</span>
            )}
          </div>
          <h1 className="text-2xl font-bold text-slate-900 mb-1">{title}</h1>
          <p className="text-sm text-slate-500">
            {relativeTime(post.happenedAt)} · {formatDate(post.happenedAt)}
          </p>
          {isResolved && post.resolutionNote && (
            <div className="mt-3 p-3 rounded bg-verde-bosque/10 border border-verde-bosque/30 text-verde-bosque text-sm">
              <strong>¡Volvió a casa!</strong> {post.resolutionNote}
            </div>
          )}
          {isOwner && post.status === 'hidden_mod' && (
            <div className="mt-3 p-3 rounded bg-amar-avisos/10 border border-amar-avisos/30 text-amar-avisos text-sm">
              Esta publicación está en revisión por reportes de la comunidad.
            </div>
          )}
        </div>

        {/* Galería */}
        {photos.length > 0 && (
          <div className="grid grid-cols-3 gap-2 mb-6">
            {photosWithIndex.map((p) => (
              <button
                key={p.id}
                onClick={() => { setModalIndex(p.index); setModalOpen(true) }}
                className="aspect-square rounded-lg overflow-hidden border border-slate-200"
              >
                <img src={p.thumbUrl} alt="" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {/* Descripción */}
        {post.description && (
          <div className="mb-6">
            <h3 className="text-sm font-semibold text-slate-700 mb-2">Descripción</h3>
            <p className="text-slate-700 leading-relaxed whitespace-pre-line">{post.description}</p>
          </div>
        )}

        {/* Señas */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Señas del perro</h3>
          <div className="grid grid-cols-2 gap-2">
            {knownSigns.map((s, i) => (
              <span key={i} className="px-3 py-1.5 rounded border border-slate-200 text-xs text-slate-600 bg-white">
                {s.label}: {s.value}
              </span>
            ))}
          </div>
        </div>

        {/* Ubicación */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Ubicación aproximada</h3>
          <LeafletMap
            mode="public-circle"
            lat={post.lat}
            lng={post.lng}
            radiusMeters={post.radiusMeters ?? 250}
            className="mb-2"
          />
          <p className="text-xs text-slate-500">
            El punto mostrado es aproximado (círculo de {post.radiusMeters ?? 250} m de radio). La ubicación exacta solo es visible para el dueño.
          </p>
          {post.neighborhood && (
            <p className="text-sm text-slate-700 mt-1">{post.neighborhood}</p>
          )}
        </div>

        {/* Contacto */}
        <div className="mb-6">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Contactar al dueño</h3>
          {isOwner && (
            <p className="text-sm text-slate-500 mb-3">
              Esta es tu publicación. Los visitantes podrán contactarte por WhatsApp.
            </p>
          )}
          {!isOwner && isActive && (
            <ContactWhatsAppButton postId={post.id} />
          )}
          {!isOwner && !isActive && !isResolved && (
            <p className="text-sm text-rosa-600">Esta publicación ya no está activa para contacto.</p>
          )}
          <AntiScamNotice />
        </div>

        {/* Acciones del dueño */}
        {isOwner && (
          <div className="mb-6 border-t border-slate-200 pt-6">
            <h3 className="text-sm font-semibold text-slate-700 mb-4">Acciones</h3>
            <div className="space-y-2">
              {isActive && (
                <button
                  onClick={() => handleOwnerAction('resolve')}
                  disabled={ownerActionLoading}
                  className="w-full px-4 py-2 border border-verde-bosque text-verde-bosque rounded-lg font-semibold hover:bg-verde-bosque/50 disabled:opacity-50"
                >
                  {ownerActionLoading ? 'Procesando…' : '¡Encontrado! (marcar como resuelto)'}
                </button>
              )}
              {!isActive && !isResolved && (
                <button
                  onClick={() => handleOwnerAction('activate')}
                  disabled={ownerActionLoading}
                  className="w-full px-4 py-2 border border-teal-reportes text-teal-reportes rounded-lg font-semibold hover:bg-teal-reportes/50 disabled:opacity-50"
                >
                  {ownerActionLoading ? 'Procesando…' : 'Reactivar publicación'}
                </button>
              )}
              {isActive && (
                <button
                  onClick={() => handleOwnerAction('pause')}
                  disabled={ownerActionLoading}
                  className="w-full px-4 py-2 border border-slate-200 text-slate-600 rounded-lg font-semibold hover:bg-slate-50 disabled:opacity-50"
                >
                  {ownerActionLoading ? 'Procesando…' : 'Pausar publicación'}
                </button>
              )}
              <button
                onClick={() => navigate('/mis-publicaciones')}
                className="w-full px-4 py-2 border border-slate-200 text-slate-600 rounded-lg font-semibold hover:bg-slate-50"
              >
                Editar publicación
              </button>
              <button
                onClick={handleDelete}
                disabled={ownerActionLoading}
                className="w-full px-4 py-2 border border-rosa-500 text-rosa-600 rounded-lg font-semibold hover:bg-rosa-50 disabled:opacity-50"
              >
                {ownerActionLoading ? 'Eliminando…' : 'Eliminar publicación'}
              </button>
            </div>
            {ownerActionError && (
              <p className="mt-2 text-sm text-rosa-600 text-center">{ownerActionError}</p>
            )}
          </div>
        )}

        {/* MatchSection (placeholder - conectar en Etapa 4) */}
        <div className="mt-8 pt-6 border-t border-slate-200">
          <h3 className="text-sm font-semibold text-slate-700 mb-3">Reportes similares</h3>
          <p className="text-sm text-slate-400 text-center py-4">
            Coincidencias disponibles próximamente (Etapa 4).
          </p>
        </div>

        {/* Suscripción a alertas (placeholder hasta Etapa 4) */}
        {post.kind === 'lost' && isPublic && (
          <div className="mt-6 pt-6 border-t border-slate-200">
            <h3 className="text-sm font-semibold text-slate-700 mb-3">Alertas de reportes similares</h3>
            <button disabled className="w-full px-4 py-2 border border-slate-200 text-slate-400 rounded-lg">
              Suscribirme a alertas (próximamente)
            </button>
            <p className="text-xs text-slate-400 mt-1">
              Recibirás un email si aparecen reportes parecidos. Función disponible en la próxima actualización.
            </p>
          </div>
        )}
      </main>

      {/* Barra sticky inferior mobile (CTA contacto) */}
      {!isOwner && isActive && (
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-slate-200 px-4 py-3">
          <ContactWhatsAppButton postId={post.id} />
        </div>
      )}
    </div>
  )
}
