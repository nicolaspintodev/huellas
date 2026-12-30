import { useCallback, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'

export interface FilterValues {
  kind: 'lost' | 'seen,found' | 'all'
  since: '6h' | '24h' | '72h' | '7d' | 'all'
  sort: 'recent' | 'happened' | 'distance'
  strictColor: boolean
  includeUnknownBreed: boolean
  includeMixedBreed: boolean
  resolved: boolean
  includeExpired: boolean
  lat: number | null
  lng: number | null
}

const DEFAULT_FILTERS: FilterValues = {
  kind: 'all',
  since: 'all',
  sort: 'recent',
  strictColor: false,
  includeUnknownBreed: false,
  includeMixedBreed: false,
  resolved: false,
  includeExpired: false,
  lat: null,
  lng: null,
}

const SINCE_OPTIONS: Array<{ value: FilterValues['since']; label: string }> = [
  { value: 'all', label: 'Todo el tiempo' },
  { value: '7d', label: 'Últimos 7 días' },
  { value: '72h', label: 'Últimas 72 h' },
  { value: '24h', label: 'Últimas 24 h' },
  { value: '6h', label: 'Últimas 6 h' },
]

const SORT_OPTIONS: Array<{ value: FilterValues['sort']; label: string }> = [
  { value: 'recent', label: 'Más recientes' },
  { value: 'happened', label: 'Fecha del hecho' },
  { value: 'distance', label: 'Distancia' },
]

function parseBool(v: string | null): boolean {
  return v === '1' || v === 'true'
}

function parseLatLng(lat: string | null, lng: string | null): { lat: number | null; lng: number | null } {
  const la = lat ? Number(lat) : null
  const lo = lng ? Number(lng) : null
  return {
    lat: la != null && Number.isFinite(la) ? la : null,
    lng: lo != null && Number.isFinite(lo) ? lo : null,
  }
}

export interface FilterBarProps {
  onFiltersChange?: (filters: FilterValues) => void
  initialLat?: number | null
  initialLng?: number | null
}

export function FilterBar({ onFiltersChange, initialLat = null, initialLng = null }: FilterBarProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [filters, setFilters] = useState<FilterValues>(() => ({
    ...DEFAULT_FILTERS,
    kind: ((searchParams.get('kind') as FilterValues['kind']) ?? DEFAULT_FILTERS.kind),
    since: ((searchParams.get('since') as FilterValues['since']) ?? DEFAULT_FILTERS.since),
    sort: ((searchParams.get('sort') as FilterValues['sort']) ?? DEFAULT_FILTERS.sort),
    strictColor: parseBool(searchParams.get('strictColor')),
    includeUnknownBreed: parseBool(searchParams.get('includeUnknownBreed')),
    includeMixedBreed: parseBool(searchParams.get('includeMixedBreed')),
    resolved: searchParams.get('status') === 'resolved' || parseBool(searchParams.get('resolved')),
    includeExpired: parseBool(searchParams.get('includeExpired')),
    ...parseLatLng(searchParams.get('lat'), searchParams.get('lng')),
  }))

  if (initialLat != null || initialLng != null) {
    setFilters((prev) => ({ ...prev, lat: initialLat, lng: initialLng }))
  }

  const updateParams = useCallback(
    (next: Partial<FilterValues>) => {
      setFilters((prev) => {
        const merged = { ...prev, ...next }
        const params = new URLSearchParams()
        if (merged.kind !== 'all') params.set('kind', merged.kind)
        if (merged.since !== 'all') params.set('since', merged.since)
        if (merged.sort !== 'recent') params.set('sort', merged.sort)
        if (merged.strictColor) params.set('strictColor', '1')
        if (merged.includeUnknownBreed) params.set('includeUnknownBreed', '1')
        if (merged.includeMixedBreed) params.set('includeMixedBreed', '1')
        if (merged.resolved) params.set('status', 'resolved')
        if (merged.includeExpired) params.set('includeExpired', '1')
        if (merged.lat != null) params.set('lat', String(merged.lat))
        if (merged.lng != null) params.set('lng', String(merged.lng))
        setSearchParams(params)
        return merged
      })
    },
    [setSearchParams]
  )

  const notify = useCallback(
    (next: FilterValues) => {
      onFiltersChange?.(next)
    },
    [onFiltersChange]
  )

  const activeCount = useMemo(() => {
    let c = 0
    if (filters.kind !== 'all') c++
    if (filters.since !== 'all') c++
    if (filters.sort !== 'recent') c++
    if (filters.strictColor) c++
    if (filters.includeUnknownBreed) c++
    if (filters.includeMixedBreed) c++
    if (filters.resolved) c++
    if (filters.includeExpired) c++
    if (filters.lat != null && filters.lng != null) c++
    return c
  }, [filters])

  const setKind = (kind: FilterValues['kind']) => {
    updateParams({ kind })
    notify({ ...filters, kind })
  }
  const setSince = (since: FilterValues['since']) => {
    updateParams({ since })
    notify({ ...filters, since })
  }
  const setSort = (sort: FilterValues['sort']) => {
    updateParams({ sort })
    notify({ ...filters, sort })
  }
  const toggleBool = (key: keyof FilterValues) => (checked: boolean) => {
    updateParams({ [key]: checked })
    notify({ ...filters, [key]: checked })
  }
  const setLocation = (lat: number | null, lng: number | null) => {
    updateParams({ lat, lng })
    notify({ ...filters, lat, lng })
  }
  const clearFilters = () => {
    updateParams(DEFAULT_FILTERS)
    notify(DEFAULT_FILTERS)
  }

  return (
    <section className="mb-6">
      <div className="flex flex-col sm:flex-row sm:items-end gap-3">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wider">Tipo</label>
          <div className="flex gap-2">
            {(['lost', 'seen,found', 'all'] as const).map((k) => (
              <button
                key={k}
                onClick={() => setKind(k)}
                className={`px-3 py-1.5 rounded border text-xs font-medium transition-colors ${
                  filters.kind === k
                    ? 'bg-verde-bosque border-verde-bosque text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {k === 'lost' ? 'Avisos' : k === 'seen,found' ? 'Reportes' : 'Todos'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wider">Ventana</label>
          <div className="flex gap-1 flex-wrap">
            {SINCE_OPTIONS.map((o) => (
              <button
                key={o.value}
                onClick={() => setSince(o.value)}
                className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                  filters.since === o.value
                    ? 'bg-verde-bosque border-verde-bosque text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-semibold text-slate-600 mb-2 uppercase tracking-wider">Ordenar</label>
          <div className="flex gap-1 flex-wrap">
            {SORT_OPTIONS.map((o) => (
              <button
                key={o.value}
                onClick={() => setSort(o.value)}
                className={`px-2.5 py-1 rounded border text-xs font-medium transition-colors ${
                  filters.sort === o.value
                    ? 'bg-verde-bosque border-verde-bosque text-white'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                {o.label}
              </button>
            ))}
          </div>
        </div>

        {activeCount > 0 && (
          <button
            onClick={clearFilters}
            className="px-3 py-1.5 rounded border border-rosa-200 text-rosa-600 text-xs font-medium hover:bg-rosa-50"
          >
            Limpiar filtros ({activeCount})
          </button>
        )}
      </div>

      <div className="mt-4 pt-4 border-t border-slate-100">
        <div className="flex flex-wrap gap-3 items-center">
          <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
            <input
              type="checkbox"
              checked={filters.strictColor}
              onChange={(e) => toggleBool('strictColor')(e.target.checked)}
              className="rounded border-slate-300 text-verde-bosque focus:ring-verde-bosque"
            />
            Colores exactos
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
            <input
              type="checkbox"
              checked={filters.includeUnknownBreed}
              onChange={(e) => toggleBool('includeUnknownBreed')(e.target.checked)}
              className="rounded border-slate-300 text-verde-bosque focus:ring-verde-bosque"
            />
            Incluir "No sé" raza
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
            <input
              type="checkbox"
              checked={filters.includeMixedBreed}
              onChange={(e) => toggleBool('includeMixedBreed')(e.target.checked)}
              className="rounded border-slate-300 text-verde-bosque focus:ring-verde-bosque"
            />
            Incluir mestizo
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
            <input
              type="checkbox"
              checked={filters.resolved}
              onChange={(e) => toggleBool('resolved')(e.target.checked)}
              className="rounded border-slate-300 text-verde-bosque focus:ring-verde-bosque"
            />
            Ver casos encontrados
          </label>
          <label className="flex items-center gap-2 cursor-pointer text-sm text-slate-600">
            <input
              type="checkbox"
              checked={filters.includeExpired}
              onChange={(e) => toggleBool('includeExpired')(e.target.checked)}
              className="rounded border-slate-300 text-verde-bosque focus:ring-verde-bosque"
            />
            Incluir vencidos
          </label>
        </div>

        <div className="mt-3 flex items-center gap-3">
          <button
            onClick={() => {
              if (!navigator.geolocation) {
                alert('Tu navegador no soporta geolocalización.')
                return
              }
              navigator.geolocation.getCurrentPosition(
                (pos) => setLocation(pos.coords.latitude, pos.coords.longitude),
                () => {
                  alert('No se pudo obtener tu ubicación. Elegí un punto en el mapa.')
                },
                { timeout: 8000 }
              )
            }}
            className="flex items-center gap-2 px-3 py-1.5 rounded border border-slate-200 text-xs font-medium text-slate-600 hover:bg-slate-50"
          >
            📍 Cerca de mí
          </button>
          {(filters.lat != null && filters.lng != null) && (
            <span className="text-xs text-slate-500">
              Filtro por distancia activo
            </span>
          )}
        </div>
      </div>
    </section>
  )
}
