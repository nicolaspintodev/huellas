'use strict'

const crypto = require('crypto')

const EARTH_RADIUS_KM = 6371.0088
const M_PER_DEG_LAT = 111320

function toRad(deg) {
  return (deg * Math.PI) / 180
}

function haversineKm(lat1, lng1, lat2, lng2) {
  const dLat = toRad(lat2 - lat1)
  const dLng = toRad(lng2 - lng1)
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return EARTH_RADIUS_KM * c
}

function bboxAround(lat, lng, radiusKm) {
  const degLat = radiusKm / 111.0
  const degLng = radiusKm / (111.0 * Math.cos(toRad(lat)))
  return [lat - degLat, lat + degLat, lng - degLng, lng + degLng]
}

function round5(n) {
  return Math.round(n * 1e5) / 1e5
}

function publicOffset(latExact, lngExact, postId) {
  if (
    typeof latExact !== 'number' ||
    !Number.isFinite(latExact) ||
    typeof lngExact !== 'number' ||
    !Number.isFinite(lngExact) ||
    !postId
  ) {
    return { latPublic: latExact, lngPublic: lngExact }
  }

  const seed = `huellas-geo:${postId}`
  const hash = crypto.createHash('sha256').update(seed).digest()
  // Usar los primeros 4 bytes para ángulo y radio
  const thetaRaw = hash.readUInt32BE(0)
  const rRaw = hash.readUInt32BE(4)

  const theta = (thetaRaw / 0xffffffff) * 2 * Math.PI // [0, 2π)
  const rMeters = 170 + (rRaw % 61) // entero en [170, 230]

  const latRad = toRad(latExact)
  const dLat = (rMeters * Math.cos(theta)) / M_PER_DEG_LAT
  const dLng = (rMeters * Math.sin(theta)) / (M_PER_DEG_LAT * Math.cos(latRad))

  return {
    latPublic: round5(latExact + dLat),
    lngPublic: round5(lngExact + dLng),
    radiusMeters: 250,
  }
}

function distanceBand(meters) {
  if (typeof meters !== 'number' || !Number.isFinite(meters)) return null
  if (meters < 500) return 'lt_500m'
  if (meters < 1000) return '500m_1km'
  if (meters < 3000) return '1_3km'
  if (meters < 6000) return '3_6km'
  return 'gt_6km'
}

module.exports = {
  haversineKm,
  bboxAround,
  publicOffset,
  distanceBand,
}
