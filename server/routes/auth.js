'use strict'

const express = require('express')
const bcrypt = require('bcryptjs')
const crypto = require('crypto')
const { requireCsrfHeader } = require('../lib/security')
const { normalizePhone, isValidStoredPhone } = require('../lib/phone')

const BCRYPT_ROUNDS = 12
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

function buildAuthRoutes({ db, rateLimit }) {
  const router = express.Router()
  const json = express.json({ limit: '64kb' })

  // Dummy hash para login sin enumerar emails (spec §9.5)
  let dummyHash = null
  try {
    dummyHash = bcrypt.hashSync(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS)
  } catch {
    dummyHash = '$2a$12$invalid.invalid.invalidinvalidinvalidinval'
  }

  function setSessionCookie(res, token, expiresAt) {
    const maxAge = Math.floor((expiresAt - Date.now()) / 1000)
    res.setHeader(
      'Set-Cookie',
      `huellas_sid=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge};${
        process.env.NODE_ENV === 'production' ? ' Secure' : ''
      }`
    )
  }

  function clearSessionCookie(res) {
    res.setHeader('Set-Cookie', 'huellas_sid=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0')
  }

  function publicUser(user) {
    return { id: user.id, email: user.email, whatsappPhone: user.whatsappPhone }
  }

  // POST /api/auth/session — devuelve sesión actual sin crear nada
  router.post(
    '/session',
    requireCsrfHeader,
    json,
    (req, res, next) => {
      if (!req.user) {
        return res.status(200).json({ user: null })
      }
      res.status(200).json({ user: publicUser(req.user) })
    }
  )

  // GET /api/auth/me — sin crear nada
  router.get(
    '/me',
    requireCsrfHeader,
    (req, res, next) => {
      if (!req.user) {
        return res.status(200).json({ user: null, postCount: 0 })
      }
      let postCount = 0
      try {
        const row = db
          .prepare('SELECT COUNT(*) AS c FROM posts WHERE user_id = ?')
          .get(req.user.id)
        postCount = row.c
      } catch {
        postCount = 0
      }
      res.status(200).json({ user: publicUser(req.user), postCount })
    }
  )

  // PATCH /api/auth/me — body { whatsappPhone: string | null }
  router.patch(
    '/me',
    requireCsrfHeader,
    json,
    (req, res, next) => {
      if (!req.user) {
        const err = new Error('AUTH_REQUIRED')
        err.status = 401
        err.code = 'AUTH_REQUIRED'
        return next(err)
      }
      const { whatsappPhone } = req.body || {}

      // Anónimo: acepta teléfono válido o null (limpia)
      if (req.user.email === null) {
        if (whatsappPhone === null || whatsappPhone === undefined) {
          db.prepare('UPDATE users SET whatsapp_phone = NULL WHERE id = ?').run(
            req.user.id
          )
          return res.status(200).json({
            user: { id: req.user.id, email: null, whatsappPhone: null },
          })
        }
        const normalized = normalizePhone(whatsappPhone)
        if (!normalized || !isValidStoredPhone(normalized)) {
          const err = new Error('INVALID_PHONE')
          err.status = 400
          err.code = 'INVALID_PHONE'
          err.fields = { whatsappPhone: 'Teléfono inválido' }
          return next(err)
        }
        db.prepare(
          'UPDATE users SET whatsapp_phone = ? WHERE id = ?'
        ).run(normalized, req.user.id)
        return res.status(200).json({
          user: { id: req.user.id, email: null, whatsappPhone: normalized },
        })
      }

      // Registrado: null o '' o inválido → 400
      if (whatsappPhone === null || whatsappPhone === '') {
        const err = new Error('VALIDATION_ERROR')
        err.status = 400
        err.code = 'VALIDATION_ERROR'
        err.fields = { whatsappPhone: 'El teléfono es obligatorio si tienes email' }
        return next(err)
      }
      const normalized = normalizePhone(whatsappPhone)
      if (!normalized || !isValidStoredPhone(normalized)) {
        const err = new Error('INVALID_PHONE')
        err.status = 400
        err.code = 'INVALID_PHONE'
        err.fields = { whatsappPhone: 'Teléfono inválido' }
        return next(err)
      }
      db.prepare(
        'UPDATE users SET whatsapp_phone = ? WHERE id = ?'
      ).run(normalized, req.user.id)
      return res.status(200).json({
        user: { id: req.user.id, email: req.user.email, whatsappPhone: normalized },
      })
    }
  )

  // POST /api/auth/register — { email, password, whatsappPhone } (los 3 obligatorios)
  router.post(
    '/register',
    requireCsrfHeader,
    json,
    rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }),
    (req, res, next) => {
      const { email, password, whatsappPhone } = req.body || {}
      const errors = {}

      // Validar email
      if (!email || typeof email !== 'string' || !EMAIL_RE.test(email.trim()) || email.trim().length > 190) {
        errors.email = 'Email inválido'
      }

      // Validar password (10-128, sin trim)
      if (
        typeof password !== 'string' ||
        password.length < 10 ||
        password.length > 128
      ) {
        errors.password = 'La contraseña debe tener entre 10 y 128 caracteres'
      }

      // Validar whatsappPhone (obligatorio)
      if (!whatsappPhone) {
        errors.whatsappPhone = 'El teléfono de WhatsApp es obligatorio'
      } else {
        const normalized = normalizePhone(whatsappPhone)
        if (!normalized || !isValidStoredPhone(normalized)) {
          errors.whatsappPhone = 'Teléfono inválido'
        }
      }

      if (Object.keys(errors).length > 0) {
        const err = new Error('VALIDATION_ERROR')
        err.status = 400
        err.code = 'VALIDATION_ERROR'
        err.fields = errors
        return next(err)
      }

      const normalizedEmail = email.trim().toLowerCase()
      const normalizedPhone = normalizePhone(whatsappPhone)
      const now = Date.now()

      const tx = db.transaction(() => {
        // Si hay sesión previa de usuario registrado (email !== null) → ALREADY_REGISTERED
        if (req.user && req.user.email !== null) {
          const err = new Error('ALREADY_REGISTERED')
          err.status = 409
          err.code = 'ALREADY_REGISTERED'
          throw err
        }

        // Si el email ya existe en otra cuenta → EMAIL_IN_USE
        if (normalizedEmail) {
          const existing = db
            .prepare('SELECT id FROM users WHERE email = ?')
            .get(normalizedEmail)
          if (existing) {
            const err = new Error('EMAIL_IN_USE')
            err.status = 409
            err.code = 'EMAIL_IN_USE'
            err.fields = { email: 'El email ya está registrado' }
            throw err
          }
        }

        const passwordHash = bcrypt.hashSync(password, BCRYPT_ROUNDS)

        if (req.user && req.user.id) {
          // In-place sobre users.id anónimo, conservando posts y user_id
          db.prepare(
            'DELETE FROM sessions WHERE user_id = ?'
          ).run(req.user.id)
          const token = crypto.randomBytes(32).toString('base64url')
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
          const expiresAt = now + 365 * 24 * 60 * 60 * 1000
          db.prepare(
            'UPDATE users SET email = ?, password_hash = ?, whatsapp_phone = ? WHERE id = ?'
          ).run(normalizedEmail, passwordHash, normalizedPhone, req.user.id)
          db.prepare(
            'INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
          ).run(tokenHash, req.user.id, expiresAt, now, now)
          req.session = { id: null, userId: req.user.id, token, expiresAt, lastSeenAt: now }
          req.user = { id: req.user.id, email: normalizedEmail, whatsappPhone: normalizedPhone, isBlocked: false }
        } else {
          // No hay sesión previa válida: crear usuario registrado directamente
          const info = db
            .prepare(
              'INSERT INTO users (email, password_hash, whatsapp_phone, is_blocked, created_at) VALUES (?, ?, ?, 0, ?)'
            )
            .run(normalizedEmail, passwordHash, normalizedPhone, now)
          const userId = info.lastInsertRowid
          const token = crypto.randomBytes(32).toString('base64url')
          const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
          const expiresAt = now + 365 * 24 * 60 * 60 * 1000
          db.prepare(
            'INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
          ).run(tokenHash, userId, expiresAt, now, now)
          req.session = { id: null, userId, token, expiresAt, lastSeenAt: now }
          req.user = { id: userId, email: normalizedEmail, whatsappPhone: normalizedPhone, isBlocked: false }
        }
      })

      try {
        tx()
      } catch (err) {
        if (err.code === 'SQLITE_CONSTRAINT_UNIQUE') {
          const e = new Error('EMAIL_IN_USE')
          e.status = 409
          e.code = 'EMAIL_IN_USE'
          e.fields = { email: 'El email ya está registrado' }
          return next(e)
        }
        return next(err)
      }

      setSessionCookie(res, req.session.token, req.session.expiresAt)
      res.status(200).json({ user: publicUser(req.user) })
    }
  )

  // POST /api/auth/login — { email, password }, merge transaccional
  router.post(
    '/login',
    requireCsrfHeader,
    json,
    rateLimit({ windowMs: 15 * 60 * 1000, max: 20 }),
    (req, res, next) => {
      const { email, password } = req.body || {}

      if (!email || typeof email !== 'string') {
        const err = new Error('INVALID_CREDENTIALS')
        err.status = 401
        err.code = 'INVALID_CREDENTIALS'
        return next(err)
      }

      const normalizedEmail = email.trim().toLowerCase()
      const now = Date.now()

      const userRow = db
        .prepare(
          'SELECT id, email, password_hash, whatsapp_phone, is_blocked FROM users WHERE email = ?'
        )
        .get(normalizedEmail)

      const passwordOk =
        userRow && userRow.password_hash
          ? bcrypt.compareSync(password, userRow.password_hash)
          : bcrypt.compareSync(password, dummyHash)

      if (!userRow || !passwordOk) {
        const err = new Error('INVALID_CREDENTIALS')
        err.status = 401
        err.code = 'INVALID_CREDENTIALS'
        return next(err)
      }

      if (userRow.is_blocked === 1) {
        const err = new Error('ACCOUNT_OR_IP_BLOCKED')
        err.status = 403
        err.code = 'ACCOUNT_OR_IP_BLOCKED'
        return next(err)
      }

      const tx = db.transaction(() => {
        // Si hay sesión previa de usuario anónimo distinto → merge antes de borrar
        if (req.user && req.user.email === null && req.user.id !== userRow.id) {
          const anonId = req.user.id
          const destinoId = userRow.id

          // (1) UPDATE posts SET user_id = destinoId WHERE user_id = anonId (antes de DELETE users)
          db.prepare(
            'UPDATE posts SET user_id = ?, updated_at = ? WHERE user_id = ?'
          ).run(destinoId, now, anonId)

          // (2) DELETE FROM sessions WHERE user_id = anonId
          db.prepare('DELETE FROM sessions WHERE user_id = ?').run(anonId)

          // (3) DELETE FROM users WHERE id = anonId (post_flags por CASCADE)
          db.prepare('DELETE FROM users WHERE id = ?').run(anonId)
        }

        // Borrar sesión previa de este navegador si existe
        if (req.session && req.session.userId === userRow.id) {
          db.prepare('DELETE FROM sessions WHERE id = ?').run(req.session.id)
        }

        // Insertar nueva sesión para destino.id
        const token = crypto.randomBytes(32).toString('base64url')
        const tokenHash = crypto.createHash('sha256').update(token).digest('hex')
        const expiresAt = now + 365 * 24 * 60 * 60 * 1000
        db.prepare(
          'INSERT INTO sessions (token_hash, user_id, expires_at, created_at, last_seen_at) VALUES (?, ?, ?, ?, ?)'
        ).run(tokenHash, userRow.id, expiresAt, now, now)

        req.user = {
          id: userRow.id,
          email: userRow.email,
          whatsappPhone: userRow.whatsapp_phone,
          isBlocked: userRow.is_blocked === 1,
        }
        req.session = { id: null, userId: userRow.id, token, expiresAt, lastSeenAt: now }

        return { token, expiresAt }
      })

      let result
      try {
        result = tx()
      } catch (err) {
        return next(err)
      }

      setSessionCookie(res, result.token, result.expiresAt)
      res.status(200).json({ user: publicUser(req.user) })
    }
  )

  // POST /api/auth/logout
  router.post(
    '/logout',
    requireCsrfHeader,
    json,
    (req, res, next) => {
      if (req.session && req.session.id) {
        try {
          db.prepare('DELETE FROM sessions WHERE id = ?').run(req.session.id)
        } catch {
          // ignorar
        }
      }
      clearSessionCookie(res)
      res.status(200).json({ ok: true })
    }
  )

  return router
}

module.exports = { buildAuthRoutes }
