'use strict'

const express = require('express')
const crypto = require('crypto')
const {
  requireCsrfHeader,
} = require('../lib/security')
const {
  requireSession,
} = require('../middleware/auth')
const { blockGuard } = require('../middleware/blockGuard')
const { rateLimit } = require('../middleware/rateLimit')
const { ensureSession } = require('../middleware/session')
const { BusinessError, sendRouteError } = require('../lib/errors')
const {
  toPhotoRef,
  toPostPublic,
  toPostDetailPublic,
  toPostOwnerView,
} = require('../lib/serializers')
const { validatePostPayload, ttlMs } = require('../lib/validatePost')
const { normalizePhone, isValidStoredPhone } = require('../lib/phone')
const { publicOffset, distanceBand } = require('../lib/geo')
const { buildSearchText, buildSearchCatalogs } = require('../lib/searchText')
const {
  multerInstance,
  preparePhotoBuffers,
  commitPhotos,
  cleanupPaths,
  deletePostFiles,
} = require('../lib/uploads')
const { verifyTurnstile } = require('../lib/turnstile')

const MAX_ACTIVE_POSTS = 25

function buildPostsRoutes({ db, config }) {
  const router = express.Router()
  const uploadsDir = config.uploadsDir
  const catalogos = buildSearchCatalogs(db)

  function syncOwnerAlert({ postId, kind, notifyEmail, now }) {
    if (kind !== 'lost') return
    if (notifyEmail !== null) {
      const existing = db
        .prepare(
          'SELECT id, active FROM alerts WHERE post_id = ? AND email = ? AND is_owner = 1'
        )
        .get(postId, notifyEmail)
      if (existing) {
        db.prepare('UPDATE alerts SET active = 1 WHERE id = ?').run(existing.id)
      } else {
        const token = crypto.randomBytes(24).toString('base64url')
        db.prepare(
          'INSERT INTO alerts (post_id, email, min_score, is_owner, active, unsubscribe_token, created_at) VALUES (?, ?, 70, 1, 1, ?, ?)'
        ).run(postId, notifyEmail, token, now)
      }
    } else {
      db.prepare(
        'UPDATE alerts SET active = 0 WHERE post_id = ? AND is_owner = 1 AND active = 1'
      ).run(postId)
    }
  }

  function serializePostRow(row, isOwner, distanceMeters = null, detail = false) {
    const colorRows = db
      .prepare('SELECT post_id, color, is_primary FROM post_colors WHERE post_id = ?')
      .all(row.id)
    const breedRows = db
      .prepare(
        'SELECT b.slug, b.name FROM post_breeds pb JOIN breeds b ON b.id = pb.breed_id WHERE pb.post_id = ? ORDER BY b.slug ASC'
      )
      .all(row.id)
    const photoRows = db
      .prepare(
        'SELECT id, filename, thumb_filename, position FROM post_photos WHERE post_id = ? ORDER BY position ASC'
      )
      .all(row.id)
    const extras = { colorRows, breedRows, photoRows, distanceMeters }
    if (isOwner) {
      return toPostOwnerView(row, extras)
    }
    if (detail) {
      return toPostDetailPublic(row, extras)
    }
    return toPostPublic(row, extras)
  }

  // ---------- POST /api/posts ----------
  router.post(
    '/',
    requireCsrfHeader,
    ensureSession(db),
    blockGuard(db),
    express.json({ limit: '64kb' }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 5,
      keyFn: (r) => `u:${r.user && r.user.id ? r.user.id : 'anon'}`,
    }),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 15,
      keyFn: (r) => `ip:${r.ip || 'unknown'}`,
    }),
    multerInstance(uploadsDir),
    async (req, res, next) => {
      const stagedTmpPaths = []
      const committedPaths = []

      try {
        if (!req.user || !req.session || req.user.isBlocked) {
          const err = req.user && req.user.isBlocked
            ? new BusinessError(403, 'ACCOUNT_OR_IP_BLOCKED', 'Esta cuenta está bloqueada.')
            : new BusinessError(401, 'AUTH_REQUIRED', 'Sesión requerida.')
          return next(err)
        }

        let payload
        try {
          payload =
            typeof req.body.payload === 'string'
              ? JSON.parse(req.body.payload)
              : req.body.payload
        } catch {
          const err = new BusinessError(
            400,
            'INVALID_JSON',
            'Payload inválido.',
            { payload: 'El payload debe ser un objeto JSON válido.' }
          )
          return next(err)
        }
        if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
          const err = new BusinessError(
            400,
            'INVALID_JSON',
            'Payload inválido.',
            { payload: 'El payload debe ser un objeto JSON válido.' }
          )
          return next(err)
        }

        const now = Date.now()
        const validation = validatePostPayload(payload, {
          isPatch: false,
          current: null,
          breedsCatalog: catalogos.breedsBySlug,
          restrictToBbox: Boolean(config.restrictToBbox),
          now,
        })
        if (!validation.ok) {
          const err = new BusinessError(
            400,
            'VALIDATION_ERROR',
            'Errores de validación.',
            validation.errors
          )
          return next(err)
        }
        const { data } = validation

        const activeCount = db
          .prepare(
            'SELECT COUNT(*) AS c FROM posts WHERE user_id = ? AND status = ? AND expires_at > ?'
          )
          .get(req.user.id, 'active', now).c
        if (activeCount >= MAX_ACTIVE_POSTS) {
          const err = new BusinessError(
            400,
            'VALIDATION_ERROR',
            'Alcanzaste el máximo de 25 avisos activos. Cerrá o renová uno existente antes de publicar otro.'
          )
          return next(err)
        }

        const ts = await verifyTurnstile({
          token: payload.turnstileToken,
          expectedAction: 'create_post',
          remoteip: req.ip || req.connection?.remoteAddress || '',
          config,
        })
        if (!ts.ok) {
          const err = new BusinessError(
            403,
            ts.code || 'CAPTCHA_FAILED',
            ts.message || 'Completá el desafío de seguridad y volvé a intentar.'
          )
          return next(err)
        }

        const files = req.files || []
        const prepared = preparePhotoBuffers(files, uploadsDir, stagedTmpPaths)
        await Promise.all(prepared.map((p) => Promise.all([p.fullPromise, p.thumbPromise])))

        let view
        let postId
        try {
          db.transaction(() => {
            const activeCountTx = db
              .prepare(
                'SELECT COUNT(*) AS c FROM posts WHERE user_id = ? AND status = ? AND expires_at > ?'
              )
              .get(req.user.id, 'active', now).c
            if (activeCountTx >= MAX_ACTIVE_POSTS) {
              throw new BusinessError(
                400,
                'VALIDATION_ERROR',
                'Alcanzaste el máximo de 25 avisos activos. Cerrá o renová uno existente antes de publicar otro.'
              )
            }

            const expiresAt = now + ttlMs(data.kind)
            const searchText = buildSearchText(
              {
                petName: data.petName,
                neighborhood: data.neighborhood,
                addressHint: data.addressHint,
                description: data.description,
                colorSlugs: data.colors
                  ? [data.colors.primary].filter(Boolean).concat(
                      data.colors.secondary || []
                    )
                  : [],
                breedSlugs: data.breeds || [],
              },
              catalogos
            )

            const info = db.prepare(
              `INSERT INTO posts (kind, status, user_id, pet_name, description, reward_text, resolution_note, happened_at, size, pattern, coat_length, sex, age_group, collar, collar_color, behavior, custody, lat_exact, lng_exact, lat_public, lng_public, radius_meters, neighborhood, address_hint, contact_whatsapp, notify_email, author_ip_hash, search_text, expires_at, created_at, updated_at)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
            ).run(
              data.kind, 'active', req.user.id,
              data.petName, data.description, data.rewardText, null,
              data.happenedAt, data.size, data.pattern, data.coatLength, data.sex, data.ageGroup,
              data.collar, data.collarColor, data.behavior, data.custody,
              data.latExact, data.lngExact, data.latExact, data.lngExact, 250,
              data.neighborhood, data.addressHint, data.contactWhatsapp, data.notifyEmail,
              req.ip ? crypto.createHash('sha256').update(req.ip).digest('hex') : null,
              searchText, expiresAt, now, now
            )
            postId = Number(db.prepare('SELECT last_insert_rowid() AS id').get().id)

            const offset = publicOffset(data.latExact, data.lngExact, postId)
            db
              .prepare('UPDATE posts SET lat_public = ?, lng_public = ? WHERE id = ?')
              .run(offset.latPublic, offset.lngPublic, postId)

            const insertBreed = db.prepare(
              'INSERT INTO post_breeds (post_id, breed_id) VALUES (?, ?)'
            )
            for (const slug of data.breeds || []) {
              const entry = catalogos.breedsBySlug.get(slug)
              if (entry) insertBreed.run(postId, entry.id)
            }

            const insertColor = db.prepare(
              'INSERT INTO post_colors (post_id, color, is_primary) VALUES (?, ?, ?)'
            )
            if (data.colors && data.colors.primary) {
              insertColor.run(postId, data.colors.primary, 1)
            }
            for (const c of data.colors.secondary || []) {
              insertColor.run(postId, c, 0)
            }

            const photoResults = commitPhotos(
              prepared, postId, uploadsDir, db, now,
              stagedTmpPaths, committedPaths
            )

            if (data.kind === 'lost' && data.notifyEmail) {
              syncOwnerAlert({
                postId, kind: data.kind, notifyEmail: data.notifyEmail, now,
              })
            }

            const freshRow = db.prepare('SELECT * FROM posts WHERE id = ?').get(
              postId
            )
            view = serializePostRow(freshRow, true)
          })()

        } catch (txErr) {
          cleanupPaths([...stagedTmpPaths, ...committedPaths])
          return sendRouteError(res, txErr)
        }

        res.status(201).json({ post: view, urlPath: view.urlPath })
      } catch (err) {
        cleanupPaths([...stagedTmpPaths, ...committedPaths])
        return sendRouteError(res, err)
      }
    }
  )

  // ---------- GET /api/posts/mine ----------
  router.get(
    '/mine',
    requireSession,
    blockGuard(db),
    rateLimit({
      windowMs: 60 * 1000,
      max: 60,
      keyFn: (r) => `u:${r.user.id}`,
    }),
    (req, res, next) => {
      try {
        const rows = db
          .prepare(
            'SELECT * FROM posts WHERE user_id = ? ORDER BY created_at DESC, id DESC'
          )
          .all(req.user.id)
        const items = rows.map((row) => serializePostRow(row, true))
        res.status(200).json({ items })
      } catch (err) {
        return sendRouteError(res, err)
      }
    }
  )

  // ---------- GET /api/posts ----------
  router.get('/', (req, res, next) => {
    try {
      const {
        kind = 'all', status = 'active', includeExpired = '0',
        size, color, strictColor = '0', pattern, strictPattern = '0',
        coatLength, strictCoat = '0', sex, ageGroup, strictAge = '0', collar,
        breed, includeUnknownBreed = '0', includeMixedBreed = '0',
        q, lat, lng, radiusKm, sort = 'recent', since, limit = '24',
      } = req.query

      const lim = Math.min(Math.max(parseInt(limit, 10) || 24, 1), 50)
      const now = Date.now()

      let where = 'WHERE 1=1'
      const params = []

      if (kind !== 'all') {
        where += ' AND p.kind = ?'
        params.push(kind)
      }

      const statuses = []
      if (status === 'active') statuses.push('active')
      if (includeExpired === '1') statuses.push('expired')
      if (statuses.length > 0) {
        where += ` AND p.status IN (${statuses.map(() => '?').join(',')})`
        params.push(...statuses)
      } else {
        where += " AND p.status = 'active'"
      }

      // Filtros taxonómicos con lógica inclusiva ("no especificado" salvo strict*=1)
      for (const [param, col, strictFlag] of [
        [size, 'size', null],
        [pattern, 'pattern', strictPattern],
        [coatLength, 'coat_length', strictCoat],
        [sex, 'sex', null],
        [ageGroup, 'age_group', strictAge],
        [collar, 'collar', null],
      ]) {
        if (!param) continue
        const vals = param.split(',').filter(Boolean)
        if (vals.length === 0) continue
        const isStrict = strictFlag === '1'
        if (isStrict) {
          where += ` AND p.${col} IN (${vals.map(() => '?').join(',')})`
          params.push(...vals)
        } else {
          where += ` AND (p.${col} IN (${vals.map(() => '?').join(',')}) OR p.${col} = 'unknown')`
          params.push(...vals, 'unknown')
        }
      }

      // color: por defecto incluye posts sin post_colors salvo strictColor=1
      if (color) {
        const vals = color.split(',').filter(Boolean)
        if (vals.length > 0) {
          if (strictColor === '1') {
            where += ` AND EXISTS (SELECT 1 FROM post_colors pc WHERE pc.post_id = p.id AND pc.color IN (${vals.map(() => '?').join(',')}))`
          } else {
            where += ` AND (EXISTS (SELECT 1 FROM post_colors pc WHERE pc.post_id = p.id AND pc.color IN (${vals.map(() => '?').join(',')})) OR NOT EXISTS (SELECT 1 FROM post_colors pc2 WHERE pc2.post_id = p.id))`
          }
          params.push(...vals)
        }
      }

      // breed: por defecto suma posts sin post_breeds ("No sé") y NO suma mixed
      if (breed) {
        const vals = breed.split(',').filter(Boolean)
        if (vals.includes('mixed')) {
          where += ` AND EXISTS (SELECT 1 FROM post_breeds pb JOIN breeds b ON b.id = pb.breed_id WHERE pb.post_id = p.id AND b.slug = 'mixed')`
          if (includeUnknownBreed === '1') {
            where += ` OR NOT EXISTS (SELECT 1 FROM post_breeds pb2 WHERE pb2.post_id = p.id)`
          }
        } else {
          where += ` AND EXISTS (SELECT 1 FROM post_breeds pb JOIN breeds b ON b.id = pb.breed_id WHERE pb.post_id = p.id AND b.slug IN (${vals.map(() => '?').join(',')}))`
          params.push(...vals)
          if (includeUnknownBreed === '1') {
            where += ` OR NOT EXISTS (SELECT 1 FROM post_breeds pb2 WHERE pb2.post_id = p.id)`
          }
        }
      }

      // q: Búsqueda FTS5 sanitizada
      if (q) {
        const qClean = q
          .normalize('NFD')
          .replace(/[\u0300-\u036f]/g, '')
          .toLowerCase()
          .replace(/[^\p{L}\p{N}\s]/gu, ' ')
          .replace(/\s+/g, ' ')
          .trim()
        if (qClean) {
          const tokens = qClean.split(/\s+/).filter(Boolean)
          const ftsQuery = tokens
            .map((t, i) => {
              const esc = t.replace(/"/g, '""')
              return i === tokens.length - 1 ? `"${esc}*"` : `"${esc}"`
            })
            .join(' AND ')
          where += ' AND p.id IN (SELECT rowid FROM posts_fts WHERE posts_fts MATCH ?)'
          params.push(ftsQuery)
        }
      }

      // Geo: lat + lng requeridos juntos
      if ((lat && !lng) || (lng && !lat)) {
        const err = new BusinessError(400, 'VALIDATION_ERROR', 'lat y lng deben ir juntos.')
        return next(err)
      }

      let orderBy = 'p.created_at DESC, p.id DESC'
      let haversineSelect = ''
      if (lat && lng) {
        const latF = parseFloat(lat)
        const lngF = parseFloat(lng)
        if (!Number.isNaN(latF) && !Number.isNaN(lngF)) {
          const rDeg = (parseFloat(radiusKm || '6') || 6) / 111.0
          where += ` AND p.lat_public BETWEEN ? AND ? AND p.lng_public BETWEEN ? AND ?`
          params.push(latF - rDeg, latF + rDeg, lngF - rDeg, lngF + rDeg)
          haversineSelect = `, (6371.0088 * 2 * ASIN(SQRT(SIN(RADIANS(p.lat_public - ${latF})/2)*SIN(RADIANS(p.lat_public - ${latF})/2) + COS(RADIANS(${latF}))*COS(RADIANS(p.lat_public))*SIN(RADIANS(p.lng_public - ${lngF})/2)*SIN(RADIANS(p.lng_public - ${lngF})/2)))) AS dist`
          if (sort === 'distance') {
            orderBy = 'dist ASC, p.id ASC'
          }
        }
      }

      // Paginación por cursor base64url
      let cursorK = null, cursorId = null
      if (since) {
        try {
          const decoded = Buffer.from(since, 'base64url').toString()
          const [k, id] = decoded.split('|')
          cursorK = parseFloat(k)
          cursorId = parseInt(id, 10)
        } catch {}
      }

      if (cursorK != null && cursorId != null && !Number.isNaN(cursorK) && !Number.isNaN(cursorId)) {
        if (sort === 'distance') {
          where += ` AND ((6371.0088 * 2 * ASIN(SQRT(SIN(RADIANS(p.lat_public - ${latF || 0})/2)*SIN(RADIANS(p.lat_public - ${latF || 0})/2) + COS(RADIANS(${latF || 0}))*COS(RADIANS(p.lat_public))*SIN(RADIANS(p.lng_public - ${lngF || 0})/2)*SIN(RADIANS(p.lng_public - ${lngF || 0})/2))) > ${cursorK} OR (6371.0088 * 2 * ASIN(SQRT(SIN(RADIANS(p.lat_public - ${latF || 0})/2)*SIN(RADIANS(p.lat_public - ${latF || 0})/2) + COS(RADIANS(${latF || 0}))*COS(RADIANS(p.lat_public))*SIN(RADIANS(p.lng_public - ${lngF || 0})/2)*SIN(RADIANS(p.lng_public - ${lngF || 0})/2))) = ${cursorK} AND p.id > ${cursorId}))`
        } else {
          where += ` AND (p.created_at < ${cursorK} OR (p.created_at = ${cursorK} AND p.id < ${cursorId}))`
        }
      }

      const sql = `SELECT p.*${haversineSelect} FROM posts p ${where} ORDER BY ${orderBy} LIMIT ?`
      params.push(lim + 1)

      const rows = db.prepare(sql).all(params)
      const hasMore = rows.length > lim
      const itemsRows = hasMore ? rows.slice(0, lim) : rows

      const items = itemsRows.map((row) =>
        serializePostRow(row, false, row.dist != null ? row.dist * 1000 : null)
      )

      let nextCursor = null
      if (hasMore) {
        const last = itemsRows[itemsRows.length - 1]
        const k = sort === 'distance' ? (last.dist || 0) : last.created_at
        nextCursor = Buffer.from(`${k}|${last.id}`).toString('base64url')
      }

      res.status(200).json({ items, nextCursor })
    } catch (err) {
      return sendRouteError(res, err)
    }
  })

  // ---------- GET /api/posts/:id ----------
  router.get('/:id', (req, res, next) => {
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

      const isOwner = req.user && req.user.id === row.user_id
      if (!isOwner && (row.status === 'paused' || row.status === 'hidden_mod')) {
        const err = new BusinessError(404, 'NOT_FOUND', 'Publicación no encontrada.')
        return next(err)
      }

      res.status(200).json(serializePostRow(row, isOwner, null, true))
    } catch (err) {
      return sendRouteError(res, err)
    }
  })

  // ---------- POST /api/posts/:id/contact (§9.3) ----------
  router.post(
    '/:id/contact',
    requireCsrfHeader,
    ensureSession(db),
    blockGuard(db),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 30,
      keyFn: (r) => `ip:${r.ip || 'unknown'}`,
    }),
    rateLimit({
      windowMs: 24 * 60 * 60 * 1000,
      max: 60,
      keyFn: (r) => `u:${r.user && r.user.id ? r.user.id : 'anon'}`,
    }),
    express.json({ limit: '64kb' }),
    async (req, res, next) => {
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

        const isOwner = req.user && req.user.id === row.user_id
        if (!isOwner && (row.status === 'paused' || row.status === 'hidden_mod')) {
          const err = new BusinessError(404, 'NOT_FOUND', 'Publicación no encontrada.')
          return next(err)
        }

        if (req.user && req.user.id === row.user_id) {
          const err = new BusinessError(
            403,
            'FORBIDDEN',
            'Esta es tu propia publicación. Los visitantes podrán contactarte por WhatsApp.'
          )
          return next(err)
        }

        if (row.status !== 'active' || row.expires_at <= Date.now()) {
          const err = new BusinessError(
            409,
            'POST_NOT_ACTIVE',
            'Este aviso ya no está activo; no es posible contactar por este medio.'
          )
          return next(err)
        }

        const token = req.body && req.body.turnstileToken
        const ts = await verifyTurnstile({
          token,
          expectedAction: 'reveal_contact',
          remoteip: req.ip || req.connection?.remoteAddress || '',
          config,
        })
        if (!ts.ok) {
          const err = new BusinessError(
            403,
            ts.code || 'CAPTCHA_FAILED',
            ts.message || 'Completá el desafío de seguridad y volvé a intentar.'
          )
          return next(err)
        }

        const publicBaseUrl = config.publicBaseUrl || `http://${req.get('host')}`
        const urlPath = row.kind === 'lost' ? '/aviso/' + row.id : '/reporte/' + row.id
        const link = publicBaseUrl + urlPath

        let text
        if (row.kind === 'lost') {
          text =
            'Hola, vi tu aviso en Huellas sobre ' +
            (row.pet_name ? row.pet_name : 'tu perro') +
            ' perdido' +
            (row.neighborhood ? ' en ' + row.neighborhood : '') +
            '. Puede que tenga información. Link: ' +
            link
        } else if (row.kind === 'seen') {
          text =
            'Hola, vi tu reporte en Huellas sobre un perro visto en la calle' +
            (row.neighborhood ? ' en ' + row.neighborhood : '') +
            '. Puede que tenga información. Link: ' +
            link
        } else {
          // found
          text =
            'Hola, vi tu reporte en Huellas sobre un perro en resguardo' +
            (row.neighborhood ? ' en ' + row.neighborhood : '') +
            '. Puede que tenga información. Link: ' +
            link
        }

        const whatsappUrl = 'https://wa.me/' + row.contact_whatsapp + '?text=' + encodeURIComponent(text)

        res.setHeader('Cache-Control', 'no-store')
        res.status(200).json({ whatsappUrl })
      } catch (err) {
        return sendRouteError(res, err)
      }
    }
  )

  // ---------- PATCH /api/posts/:id ----------
  router.patch(
    '/:id',
    requireCsrfHeader,
    express.json({ limit: '64kb' }),
    requireSession,
    blockGuard(db),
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
        if (req.user.id !== row.user_id) {
          const err = new BusinessError(
            403,
            'FORBIDDEN',
            'Esta publicación no te pertenece.'
          )
          return next(err)
        }

        const validation = validatePostPayload(req.body, {
          isPatch: true,
          current: row,
          breedsCatalog: catalogos.breedsBySlug,
          restrictToBbox: Boolean(config.restrictToBbox),
          now: Date.now(),
        })
        if (!validation.ok) {
          const err = new BusinessError(
            400,
            'VALIDATION_ERROR',
            'Errores de validación.',
            validation.errors
          )
          return next(err)
        }
        const { data } = validation
        const now = Date.now()

        const fieldCols = []
        const fieldVals = []
        const setIf = (col, val) => {
          if (val !== undefined && val !== null) {
            fieldCols.push(`${col} = ?`)
            fieldVals.push(val)
          } else if (val === null && Object.prototype.hasOwnProperty.call(req.body, col.replace(/_([a-z])/g, (_, l) => l.toUpperCase()))) {
            fieldCols.push(`${col} = ?`)
            fieldVals.push(null)
          }
        }

        setIf('pet_name', data.petName)
        setIf('description', data.description)
        setIf('reward_text', data.rewardText)
        setIf('neighborhood', data.neighborhood)
        setIf('address_hint', data.addressHint)
        setIf('contact_whatsapp', data.contactWhatsapp)
        setIf('notify_email', data.notifyEmail)
        setIf('collar_color', data.collarColor)
        setIf('size', data.size)
        setIf('pattern', data.pattern)
        setIf('coat_length', data.coatLength)
        setIf('sex', data.sex)
        setIf('age_group', data.ageGroup)
        setIf('collar', data.collar)
        setIf('behavior', data.behavior)

        const stateCols = []
        const stateVals = []
        let resolutionNote = null
        let newExpiresAt = null

        if (req.body.action && ['resolve', 'reopen', 'renew', 'pause', 'activate'].includes(req.body.action)) {
          const action = req.body.action
          if (action === 'resolve') {
            if (row.status !== 'active') throw new BusinessError(409, 'INVALID_STATE_TRANSITION', 'Este cambio de estado no es posible desde el estado actual de la publicación.')
            stateCols.push("status = 'resolved'", 'resolved_at = ?', 'resolution_note = ?')
            stateVals.push(now, req.body.resolutionNote ? String(req.body.resolutionNote).trim() : null)
          } else if (action === 'reopen') {
            if (row.status !== 'resolved' && row.status !== 'expired') throw new BusinessError(409, 'INVALID_STATE_TRANSITION', 'Este cambio de estado no es posible desde el estado actual de la publicación.')
            stateCols.push("status = 'active'", 'resolved_at = NULL', 'resolution_note = NULL')
            newExpiresAt = now + ttlMs(row.kind)
          } else if (action === 'renew') {
            if (row.status !== 'active' && row.status !== 'expired') throw new BusinessError(409, 'INVALID_STATE_TRANSITION', 'Este cambio de estado no es posible desde el estado actual de la publicación.')
            stateCols.push("status = 'active'", 'resolved_at = NULL')
            newExpiresAt = now + ttlMs(row.kind)
          } else if (action === 'pause') {
            if (row.status !== 'active') throw new BusinessError(409, 'INVALID_STATE_TRANSITION', 'Este cambio de estado no es posible desde el estado actual de la publicación.')
            stateCols.push("status = 'paused'", 'resolution_note = NULL')
          } else if (action === 'activate') {
            if (row.status !== 'paused') throw new BusinessError(409, 'INVALID_STATE_TRANSITION', 'Este cambio de estado no es posible desde el estado actual de la publicación.')
            stateCols.push("status = 'active'")
            if (row.expires_at <= now) newExpiresAt = now + ttlMs(row.kind)
          }
        }

        if (newExpiresAt !== null) {
          stateCols.push('expires_at = ?')
          stateVals.push(newExpiresAt)
        }
        if (resolutionNote !== null) {
          stateCols.push('resolution_note = ?')
          stateVals.push(resolutionNote)
        }

        if (
          (Object.prototype.hasOwnProperty.call(req.body, 'latExact') ||
            Object.prototype.hasOwnProperty.call(req.body, 'lngExact')) &&
          data.latExact !== null &&
          data.lngExact !== null
        ) {
          const offset = publicOffset(data.latExact, data.lngExact, postId)
          fieldCols.push('lat_exact = ?', 'lng_exact = ?', 'lat_public = ?', 'lng_public = ?')
          fieldVals.push(data.latExact, data.lngExact, offset.latPublic, offset.lngPublic)
        }

        let searchText = row.search_text
        const indexChanged = ['petName', 'neighborhood', 'addressHint', 'description', 'breeds', 'colors'].some(
          (k) => Object.prototype.hasOwnProperty.call(req.body, k)
        )
        if (indexChanged) {
          searchText = buildSearchText(
            {
              petName: data.petName,
              neighborhood: data.neighborhood,
              addressHint: data.addressHint,
              description: data.description,
              colorSlugs: data.colors
                ? [data.colors.primary].filter(Boolean).concat(data.colors.secondary || [])
                : [],
              breedSlugs: data.breeds || [],
            },
            catalogos
          )
          fieldCols.push('search_text = ?')
          fieldVals.push(searchText)
        }

        db.transaction(() => {
          if (fieldCols.length > 0) {
            fieldCols.push('updated_at = ?')
            fieldVals.push(now, postId)
            db.prepare(`UPDATE posts SET ${fieldCols.join(', ')} WHERE id = ?`).run(...fieldVals)
          }
          if (stateCols.length > 0) {
            stateCols.push('updated_at = ?')
            stateVals.push(now, postId)
            db.prepare(`UPDATE posts SET ${stateCols.join(', ')} WHERE id = ?`).run(...stateVals)
          }
          if (Object.prototype.hasOwnProperty.call(req.body, 'breeds')) {
            db.prepare('DELETE FROM post_breeds WHERE post_id = ?').run(postId)
            const insertBreed = db.prepare('INSERT INTO post_breeds (post_id, breed_id) VALUES (?, ?)')
            for (const slug of data.breeds || []) {
              const entry = catalogos.breedsBySlug.get(slug)
              if (entry) insertBreed.run(postId, entry.id)
            }
          }
          if (Object.prototype.hasOwnProperty.call(req.body, 'colors')) {
            db.prepare('DELETE FROM post_colors WHERE post_id = ?').run(postId)
            const insertColor = db.prepare('INSERT INTO post_colors (post_id, color, is_primary) VALUES (?, ?, ?)')
            if (data.colors && data.colors.primary) insertColor.run(postId, data.colors.primary, 1)
            for (const c of data.colors.secondary || []) insertColor.run(postId, c, 0)
          }
          if (
            Object.prototype.hasOwnProperty.call(req.body, 'notifyEmail') &&
            data.kind === 'lost'
          ) {
            syncOwnerAlert({ postId, kind: data.kind, notifyEmail: data.notifyEmail, now })
          }
          const freshRow = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId)
          const view = serializePostRow(freshRow, true)
          res.status(200).json({ post: view })
        })()
      } catch (err) {
        return sendRouteError(res, err)
      }
    }
  )

  // ---------- DELETE /api/posts/:id ----------
  router.delete(
    '/:id',
    requireCsrfHeader,
    requireSession,
    blockGuard(db),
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
        if (req.user.id !== row.user_id) {
          const err = new BusinessError(403, 'FORBIDDEN', 'Esta publicación no te pertenece.')
          return next(err)
        }

        const photos = db
          .prepare('SELECT filename, thumb_filename FROM post_photos WHERE post_id = ?')
          .all(postId)
        db.prepare('DELETE FROM posts WHERE id = ?').run(postId)
        deletePostFiles(photos, uploadsDir)

        res.status(200).json({ ok: true })
      } catch (err) {
        return sendRouteError(res, err)
      }
    }
  )

  // ---------- POST /api/posts/:id/photos ----------
  router.post(
    '/:id/photos',
    requireCsrfHeader,
    requireSession,
    blockGuard(db),
    rateLimit({
      windowMs: 60 * 60 * 1000,
      max: 20,
      keyFn: (r) => `u:${r.user.id}`,
    }),
    multerInstance(uploadsDir),
    async (req, res, next) => {
      const stagedTmpPaths = []
      const committedPaths = []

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
        if (req.user.id !== row.user_id) {
          const err = new BusinessError(403, 'FORBIDDEN', 'Esta publicación no te pertenece.')
          return next(err)
        }

        const files = req.files || []
        if (!files || files.length === 0) {
          const err = new BusinessError(
            400,
            'VALIDATION_ERROR',
            'Adjuntá al menos una foto.',
            { photos: 'Adjuntá al menos una foto.' }
          )
          return next(err)
        }

        const now = Date.now()
        const existing = db
          .prepare(
            'SELECT COUNT(*) AS c, COALESCE(MAX(position), -1) AS mp FROM post_photos WHERE post_id = ?'
          )
          .get(postId)
        if (existing.c + files.length > 4) {
          const err = new BusinessError(
            400,
            'PHOTO_LIMIT_REACHED',
            'Podés subir hasta 4 fotos por publicación.',
            { photos: 'Podés subir hasta 4 fotos por publicación.' }
          )
          return next(err)
        }

        const prepared = preparePhotoBuffers(files, uploadsDir, stagedTmpPaths)
        await Promise.all(prepared.map((p) => Promise.all([p.fullPromise, p.thumbPromise])))

        let result
        db.transaction(() => {
          const cnt = db
            .prepare(
              'SELECT COUNT(*) AS c, COALESCE(MAX(position), -1) AS mp FROM post_photos WHERE post_id = ?'
            )
            .get(postId)
          if (cnt.c + files.length > 4) {
            throw new BusinessError(
              400,
              'PHOTO_LIMIT_REACHED',
              'Podés subir hasta 4 fotos por publicación.',
              { photos: 'Podés subir hasta 4 fotos por publicación.' }
            )
          }
          result = commitPhotos(
            prepared, postId, uploadsDir, db, now,
            stagedTmpPaths, committedPaths,
            cnt.mp + 1
          )
          db.prepare('UPDATE posts SET updated_at = ? WHERE id = ?').run(now, postId)
        })()

        const photoRows = db
          .prepare(
            'SELECT id, filename, thumb_filename, position FROM post_photos WHERE post_id = ? ORDER BY position ASC'
          )
          .all(postId)
        res.status(200).json({ photos: photoRows.map(toPhotoRef) })
      } catch (err) {
        cleanupPaths([...stagedTmpPaths, ...committedPaths])
        return sendRouteError(res, err)
      }
    }
  )

  // ---------- DELETE /api/posts/:id/photos/:photoId ----------
  router.delete(
    '/:id/photos/:photoId',
    requireCsrfHeader,
    requireSession,
    blockGuard(db),
    (req, res, next) => {
      try {
        const postId = parseInt(req.params.id, 10)
        const photoId = parseInt(req.params.photoId, 10)
        if (!postId || !photoId) {
          const err = new BusinessError(404, 'NOT_FOUND', 'Foto no encontrada.')
          return next(err)
        }

        const row = db
          .prepare('SELECT * FROM post_photos WHERE id = ? AND post_id = ?')
          .get(photoId, postId)
        if (!row) {
          const err = new BusinessError(404, 'NOT_FOUND', 'Foto no encontrada.')
          return next(err)
        }

        const postRow = db
          .prepare('SELECT user_id FROM posts WHERE id = ?')
          .get(postId)
        if (req.user.id !== postRow.user_id) {
          const err = new BusinessError(
            403,
            'FORBIDDEN',
            'Esta publicación no te pertenece.'
          )
          return next(err)
        }

        db.transaction(() => {
          db.prepare('DELETE FROM post_photos WHERE id = ? AND post_id = ?').run(photoId, postId)
          db.prepare('UPDATE post_photos SET position = position + 100 WHERE post_id = ?').run(postId)
          const remaining = db
            .prepare('SELECT id FROM post_photos WHERE post_id = ? ORDER BY position ASC')
            .all(postId)
          let pos = 0
          for (const r of remaining) {
            db.prepare('UPDATE post_photos SET position = ? WHERE id = ?').run(pos++, r.id)
          }
          db.prepare('UPDATE posts SET updated_at = ? WHERE id = ?').run(Date.now(), postId)
        })()

        deletePostFiles([row], uploadsDir)

        const photoRows = db
          .prepare(
            'SELECT id, filename, thumb_filename, position FROM post_photos WHERE post_id = ? ORDER BY position ASC'
          )
          .all(postId)
        res.status(200).json({ photos: photoRows.map(toPhotoRef) })
      } catch (err) {
        return sendRouteError(res, err)
      }
    }
  )

  return router
}

module.exports = { buildPostsRoutes }
