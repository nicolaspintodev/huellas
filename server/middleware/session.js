'use strict'

const ONE_YEAR_MS = 365 * 24 * 60 * 60 * 1000
const SLIDING_THRESHOLD_MS = 180 * 24 * 60 * 60 * 1000 // 180 días

function attachSession(db) {
  return function attachSession(req, res, next) {
    req.user = null
    req.session = null

    const sid = req.cookies && req.cookies.huellas_sid
    if (sid) {
      try {
        const row = db
          .prepare(
            'SELECT s.id, s.user_id, s.expires_at, s.last_seen_at, u.id AS uid, u.email, u.whatsapp_phone, u.is_blocked FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'
          )
          .get(require('crypto').createHash('sha256').update(sid).digest('hex'), Date.now())
        if (row) {
          req.session = {
            id: row.id,
            userId: row.user_id,
            token: sid,
            expiresAt: row.expires_at,
            lastSeenAt: row.last_seen_at,
          }
          req.user = {
            id: row.uid,
            email: row.email,
            whatsappPhone: row.whatsapp_phone,
            isBlocked: row.is_blocked === 1,
          }
          // Renovación sliding: si quedan <180 días, extender a 365
          const now = Date.now()
          if (row.expires_at - now < SLIDING_THRESHOLD_MS) {
            const newExpires = now + ONE_YEAR_MS
            db.prepare(
              'UPDATE sessions SET expires_at = ?, last_seen_at = ? WHERE id = ?'
            ).run(newExpires, now, row.id)
            req.session.expiresAt = newExpires
            req.session.lastSeenAt = now
            res.setHeader(
              'Set-Cookie',
              `huellas_sid=${sid}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
                ONE_YEAR_MS / 1000
              )};${process.env.NODE_ENV === 'production' ? ' Secure' : ''}`
            )
          }
        }
      } catch {
        // Si falla la lectura de sesión, seguir sin usuario
      }
    }
    next()
  }
}

function ensureSession(db) {
  return function ensureSession(req, res, next) {
    if (req.user && req.session) return next()

    const now = Date.now()
    const expiresAt = now + ONE_YEAR_MS
    const token = require('crypto').randomBytes(32).toString('base64url')
    const tokenHash = require('crypto').createHash('sha256').update(token).digest('hex')

    try {
      const info = db
        .prepare(
          'INSERT INTO users (email, password_hash, whatsapp_phone, is_blocked, created_at) VALUES (NULL, NULL, NULL, 0, ?)'
        )
        .run(now)
      const userId = Number(info.lastInsertRowid)
      db.prepare(
        'INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
      ).run(tokenHash, userId, expiresAt, now, now)

      req.user = { id: userId, email: null, whatsappPhone: null, isBlocked: false }
      req.session = {
        id: null,
        userId,
        token,
        expiresAt,
        lastSeenAt: now,
      }

      res.setHeader(
        'Set-Cookie',
        `huellas_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.floor(
          ONE_YEAR_MS / 1000
        )};${process.env.NODE_ENV === 'production' ? ' Secure' : ''}`
      )
    } catch (err) {
      return next(err)
    }
    next()
  }
}

module.exports = { attachSession, ensureSession }
