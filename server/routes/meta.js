'use strict'

const express = require('express')
const { geocode } = require('../lib/geocode')
const { rateLimit } = require('../middleware/rateLimit')
const { requireSession } = require('../middleware/auth')
const { BusinessError } = require('../lib/errors')

function buildMetaRoutes({ db, config }) {
  const router = express.Router()

  // GET /api/meta/breeds?q=
  router.get('/breeds', (req, res, next) => {
    const q = (req.query.q || '').trim()
    const qNorm = q
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()

    let rows
    try {
      rows = db.prepare('SELECT id, slug, name, name_norm FROM breeds').all()
    } catch (err) {
      return next(err)
    }

    const mixedRow = rows.find((r) => r.slug === 'mixed')

    if (!q) {
      const ordered = []
      if (mixedRow) ordered.push(mixedRow)
      rows.forEach((r) => {
        if (r.slug !== 'mixed') ordered.push(r)
      })
      return res.status(200).json({ breeds: ordered.slice(0, 30) })
    }

    const prefix = []
    const partial = []
    rows.forEach((r) => {
      if (r.slug === 'mixed') return
      const starts = r.name_norm.startsWith(qNorm)
      if (starts) prefix.push(r)
      else if (r.name_norm.includes(qNorm)) partial.push(r)
    })

    prefix.sort((a, b) => a.name_norm.localeCompare(b.name_norm))
    partial.sort((a, b) => a.name_norm.localeCompare(b.name_norm))

    const ordered = []
    if (mixedRow) ordered.push(mixedRow)
    ordered.push(...prefix, ...partial)
    res.status(200).json({ breeds: ordered.slice(0, 30) })
  })

  // GET /api/meta/config
  router.get('/config', (_req, res, _next) => {
    const turnstileRequired = Boolean(
      config.turnstileSecretKey && !config.allowNoTurnstile
    )
    res.status(200).json({
      defaultMapLat: config.defaultMapLat,
      defaultMapLng: config.defaultMapLng,
      displayTimeZone: config.displayTimezone,
      turnstileSiteKey: config.turnstileSiteKey,
      turnstileRequired,
      alertsEmailEnabled: Boolean(config.smtpHost),
      maxPhotosPerPost: 4,
    })
  })

  // GET /api/meta/geocode?q=
  router.get(
    '/geocode',
    rateLimit({ windowMs: 60 * 1000, max: 20, keyFn: (r) => r.ip || 'unknown' }),
    (req, res, next) => {
      const q = (req.query.q || '').trim()
      if (q.length < 3 || q.length > 140) {
        const err = new BusinessError(400, 'VALIDATION_ERROR', 'Ingresá una dirección válida.', { q: 'La dirección debe tener entre 3 y 140 caracteres.' })
        return next(err)
      }
      try {
        const result = geocode({ config, q })
        result.then((data) => {
          res.status(200).json({ results: data })
        }).catch((err) => {
          next(new BusinessError(503, 'GEOCODE_UNAVAILABLE', 'No se pudo geocodificar la dirección. Intentá de nuevo.'))
        })
      } catch (err) {
        next(new BusinessError(503, 'GEOCODE_UNAVAILABLE', 'No se pudo geocodificar la dirección. Intentá de nuevo.'))
      }
    }
  )

  // POST /api/meta/geocode/reverse
  router.post(
    '/geocode/reverse',
    requireSession,
    rateLimit({ windowMs: 60 * 1000, max: 20, keyFn: (r) => r.ip || 'unknown' }),
    express.json({ limit: '64kb' }),
    (req, res, next) => {
      const { lat, lng } = req.body || {}
      if (typeof lat !== 'number' || typeof lng !== 'number' || !Number.isFinite(lat) || !Number.isFinite(lng)) {
        const err = new BusinessError(400, 'VALIDATION_ERROR', 'Coordenadas inválidas.', { lat: 'Coordenada inválida', lng: 'Coordenada inválida' })
        return next(err)
      }
      try {
        const result = geocode({ config, lat, lng })
        result.then((data) => {
          res.status(200).json({ result: data })
        }).catch((err) => {
          next(new BusinessError(503, 'GEOCODE_UNAVAILABLE', 'No se pudo obtener la ubicación. Intentá de nuevo.'))
        })
      } catch (err) {
        next(new BusinessError(503, 'GEOCODE_UNAVAILABLE', 'No se pudo obtener la ubicación. Intentá de nuevo.'))
      }
    }
  )

  return router
}

module.exports = { buildMetaRoutes }
