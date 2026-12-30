import { useEffect, useRef } from 'react'
import L from 'leaflet'
import 'leaflet/dist/leaflet.css'

export const CARTO_VOYAGER_URL =
  'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png?key=cb1_5xiq_1_cd63813081b30fc49458d264'

export type MapMode = 'editable' | 'public-circle'

export interface LeafletMapProps {
  mode?: MapMode
  lat?: number | null
  lng?: number | null
  radiusMeters?: number
  onChange?: (lat: number, lng: number) => void
  className?: string
}

export function LeafletMap({
  mode = 'editable',
  lat,
  lng,
  radiusMeters = 250,
  onChange,
  className = '',
}: LeafletMapProps) {
  const mapRef = useRef<HTMLDivElement>(null)
  const mapInstanceRef = useRef<L.Map | null>(null)
  const markerRef = useRef<L.Marker | null>(null)
  const circleRef = useRef<L.Circle | null>(null)
  const isInitializedRef = useRef(false)

  // ---------- Montaje del mapa (una sola vez) ----------
  useEffect(() => {
    if (!mapRef.current || isInitializedRef.current) return

    const map = L.map(mapRef.current, {
      center: [lat ?? -26.8084, lng ?? -65.2176],
      zoom: 13,
      zoomControl: false,
      attributionControl: true,
    })

    L.tileLayer(CARTO_VOYAGER_URL, {
      subdomains: 'abcd',
      maxZoom: 19,
      attribution: '© OpenStreetMap contributors © CARTO',
    }).addTo(map)

    mapInstanceRef.current = map
    isInitializedRef.current = true

    if (mode === 'editable') {
      map.on('click', (e: any) => {
        onChange?.(e.latlng.lat, e.latlng.lng)
      })
      if (lat != null && lng != null) {
        const marker = L.marker([lat, lng], { draggable: true })
        marker.addTo(map)
        markerRef.current = marker
        marker.on('dragend', (e: any) => {
          const pos = e.target.getLatLng()
          onChange?.(pos.lat, pos.lng)
        })
      }
    } else if (mode === 'public-circle' && lat != null && lng != null) {
      const circle = L.circle([lat, lng], {
        radius: radiusMeters,
        color: '#2e7d32',
        fillColor: '#2e7d32',
        fillOpacity: 0.15,
        weight: 2,
      }).addTo(map)
      circleRef.current = circle
      map.fitBounds(circle.getBounds(), { padding: [40, 40] })
    }

    map.whenReady(() => map.invalidateSize())

    return () => {
      map.remove()
      mapInstanceRef.current = null
      markerRef.current = null
      circleRef.current = null
      isInitializedRef.current = false
    }
  }, [])

  // ---------- Actualizar marcador / círculo cuando cambian props ----------
  useEffect(() => {
    const map = mapInstanceRef.current
    if (!map) return

    if (mode === 'editable') {
      if (markerRef.current) {
        if (lat != null && lng != null) {
          markerRef.current.setLatLng([lat, lng])
          map.panTo([lat, lng])
        }
      } else if (lat != null && lng != null) {
        const marker = L.marker([lat, lng], { draggable: true })
        marker.addTo(map)
        markerRef.current = marker
        marker.on('dragend', (e: any) => {
          const pos = e.target.getLatLng()
          onChange?.(pos.lat, pos.lng)
        })
      }
    } else if (mode === 'public-circle') {
      if (circleRef.current) {
        if (lat != null && lng != null) {
          circleRef.current.setLatLng([lat, lng])
          circleRef.current.setRadius(radiusMeters)
          map.fitBounds(circleRef.current.getBounds(), { padding: [40, 40] })
        }
      } else if (lat != null && lng != null) {
        const circle = L.circle([lat, lng], {
          radius: radiusMeters,
          color: '#2e7d32',
          fillColor: '#2e7d32',
          fillOpacity: 0.15,
          weight: 2,
        }).addTo(map)
        circleRef.current = circle
        map.fitBounds(circle.getBounds(), { padding: [40, 40] })
      }
    }
  }, [mode, lat, lng, radiusMeters, onChange])

  return (
    <div
      className={`h-[300px] w-full rounded-lg border border-slate-200 ${className}`}
      ref={mapRef}
    />
  )
}
