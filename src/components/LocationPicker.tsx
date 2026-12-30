import { useState, useCallback } from 'react'
import { LeafletMap } from './LeafletMap'

export interface LocationPickerProps {
  value: { lat: number; lng: number } | null
  onChange: (val: { lat: number; lng: number } | null) => void
  className?: string
}

export function LocationPicker({ value, onChange, className }: LocationPickerProps) {
  const [error, setError] = useState<string | null>(null)

  const useGps = useCallback(() => {
    if (!navigator.geolocation) {
      setError('Tu navegador no soporta geolocalización.')
      return
    }
    setError(null)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        onChange({ lat: pos.coords.latitude, lng: pos.coords.longitude })
        setError(null)
      },
      () => {
        setError('No se pudo obtener tu ubicación. Elegí el punto en el mapa.')
      },
      { enableHighAccuracy: true, timeout: 10000 }
    )
  }, [onChange])

  const onMapChange = useCallback((lat: number, lng: number) => {
    onChange({ lat, lng })
    setError(null)
  }, [onChange])

  return (
    <div className={`rounded-lg border border-slate-200 overflow-hidden ${className}`}>
      <LeafletMap
        mode="editable"
        lat={value?.lat}
        lng={value?.lng}
        onChange={onMapChange}
      />
      <div className="p-3">
        <div className="flex items-center gap-2 mb-2">
          <button
            onClick={useGps}
            className="flex items-center gap-2 px-3 py-2 text-sm font-medium text-verde-bosque hover:bg-slate-100 rounded"
          >
            <span>📍</span> Usar mi ubicación
          </button>
        </div>
        {value && (
          <div className="text-sm text-slate-600">
            Lat: {value.lat.toFixed(4)} · Lng: {value.lng.toFixed(4)}
          </div>
        )}
        {error && <div className="text-sm text-rosa-600">{error}</div>}
        <p className="text-xs text-slate-400 mt-1">
          Arrastra el pin o haz clic en el mapa para elegir el punto exacto.
        </p>
      </div>
    </div>
  )
}
