'use strict'

const express = require('express')
const { securityHeaders } = require('./middleware/securityHeaders')
const { requireCsrfHeader } = require('./lib/security')
const { attachSession } = require('./middleware/session')

function buildApp({ db, config }) {
  const app = express()

  if (process.env.NODE_ENV === 'production' || process.env.TRUST_PROXY === '1') {
    app.set('trust proxy', 1)
  }

  app.use(express.json({ limit: '64kb' }))

  // Parseo manual de cookies (sin dependencia cookie-parser)
  app.use((req, res, next) => {
    const header = req.headers.cookie
    if (header) {
      req.cookies = {}
      for (const part of header.split(';')) {
        const eq = part.indexOf('=')
        if (eq > 0) {
          const key = part.slice(0, eq).trim()
          const val = part.slice(eq + 1).trim()
          req.cookies[key] = val
        }
      }
    }
    next()
  })

  app.use(attachSession(db))
  app.use(securityHeaders)
  app.use(requireCsrfHeader)

  // Rutas de la Etapa 1
  const { buildAuthRoutes } = require('./routes/auth')
  const { buildMetaRoutes } = require('./routes/meta')

  // Rutas de la Etapa 2
  const { buildPostsRoutes } = require('./routes/posts')
  const { buildAlertsRoutes } = require('./routes/alerts')

  // Rutas de la Etapa 3 (OpenGraph dinámico)
  const { buildOgRoutes } = require('./routes/og')

  app.use('/api/auth', buildAuthRoutes({ db, config, rateLimit: require('./middleware/rateLimit').rateLimit }))
  app.use('/api/meta', buildMetaRoutes({ db, config }))
  app.use('/api/posts', buildPostsRoutes({ db, config }))
  app.use('/api/posts', buildAlertsRoutes({ db, config }))
  app.use(buildOgRoutes({ db, config }))

  if (process.env.NODE_ENV !== 'production') {
    app.use(
      '/uploads',
      express.static(config.uploadsDir, { immutable: true, maxAge: 2592000 })
    )
  }

  // Health check simple
  app.get('/healthz', (req, res) => {
    res.status(200).json({ ok: true })
  })

  // 404 para rutas no encontradas (JSON)
  app.use((req, res) => {
    res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Ruta no encontrada' } })
  })

  // Error handler JSON uniforme (especifica spec.md §3b)
  app.use((err, req, res, next) => {
    const status = err.status || 500
    const code = err.code || 'INTERNAL_ERROR'
    const message = err.message || 'Ocurrió un error inesperado. Intentá de nuevo en unos minutos.'

    const body = { error: { code, message } }
    if (err.fields) {
      body.error.fields = err.fields
    }

    if (status === 500) {
      // No volcar stack traces ni datos personales en producción
      if (process.env.NODE_ENV === 'production') {
        console.error('[500]', err.message)
      } else {
        console.error(err)
      }
    }

    res.status(status).json(body)
  })

  return app
}

module.exports = { buildApp }
