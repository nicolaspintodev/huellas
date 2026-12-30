'use strict'

const express = require('express')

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

  return router
}

module.exports = { buildMetaRoutes }
