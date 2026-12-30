'use strict'

const express = require('express')
const crypto = require('crypto')
const { requireCsrfHeader } = require('../lib/security')
const { requireSession } = require('../middleware/auth')
const { blockGuard } = require('../middleware/blockGuard')
const { rateLimit } = require('../middleware/rateLimit')
const { BusinessError, sendRouteError } = require('../lib/errors')

function buildAlertsRoutes({ db, config }) {
  const router = express.Router()
  const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

  // POST /api/posts/:id/alerts — suscripción de terceros
  router.post(
    '/:id/alerts',
    requireCsrfHeader,
    requireSession,
    blockGuard(db),
    rateLimit({ windowMs: 60 * 60 * 1000, max: 10, keyFn: (r) => r.ip || 'unknown' }),
    express.json({ limit: '64kb' }),
    (req, res, next) => {
      try {
        const postId = parseInt(req.params.id, 10)
        if (!postId) {
          const err = new BusinessError(404, 'NOT_FOUND', 'Publicación no encontrada.')
          return next(err)
        }

        const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId)
        if (!row) {
          const err = new BusinessError(404, 'NOT_FOUND', 'Publicación no encontrada.')
          return next(err)
        }
        if (row.status === 'paused' || row.status === 'hidden_mod') {
          const err = new BusinessError(404, 'NOT_FOUND', 'Publicación no encontrada.')
          return next(err)
        }
        if (row.kind !== 'lost') {
          const err = new BusinessError(409, 'POST_NOT_ACTIVE', 'Solo podés activar alertas de búsqueda en avisos de perros perdidos que estén activos.')
          return next(err)
        }
        if (row.status !== 'active' || row.expires_at <= Date.now()) {
          const err = new BusinessError(409, 'POST_NOT_ACTIVE', 'Solo podés activar alertas de búsqueda en avisos de perros perdidos que estén activos.')
          return next(err)
        }

        const { email } = req.body || {}
        const emailStr = String(email || '').trim().toLowerCase()
        if (!emailStr || !EMAIL_RE.test(emailStr) || emailStr.length > 190) {
          const err = new BusinessError(400, 'VALIDATION_ERROR', 'Email inválido.', { email: 'Ingresá un email válido.' })
          return next(err)
        }

        const now = Date.now()
        const existing = db
          .prepare('SELECT id, active, is_owner, unsubscribe_token FROM alerts WHERE post_id = ? AND email = ?')
          .get(postId, emailStr)
        if (existing) {
          db.prepare('UPDATE alerts SET active = 1 WHERE id = ?').run(existing.id)
        } else {
          const token = crypto.randomBytes(24).toString('base64url')
          db.prepare(
            'INSERT INTO alerts (post_id, email, min_score, is_owner, active, unsubscribe_token, created_at) VALUES (?, ?, 70, 0, 1, ?, ?)'
          ).run(postId, emailStr, token, now)
        }

        res.status(200).json({ ok: true })
      } catch (err) {
        return sendRouteError(res, err)
      }
    }
  )

  // POST /api/alerts/unsubscribe — baja de alerta (público, idempotente)
  router.post(
    '/unsubscribe',
    rateLimit({ windowMs: 60 * 60 * 1000, max: 20, keyFn: (r) => r.ip || 'unknown' }),
    express.json({ limit: '64kb' }),
    (req, res, next) => {
      try {
        const { token } = req.body || {}
        if (!token || typeof token !== 'string') {
          res.status(200).json({ ok: true })
          return
        }
        db.prepare('UPDATE alerts SET active = 0 WHERE unsubscribe_token = ?').run(token)
        res.status(200).json({ ok: true })
      } catch (err) {
        res.status(200).json({ ok: true })
      }
    }
  )

  return router
}

module.exports = { buildAlertsRoutes }
