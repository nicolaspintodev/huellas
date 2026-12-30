'use strict'

const { describe, it, after } = require('node:test')
const assert = require('node:assert')
const http = require('http')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { openDb, closeDb } = require('../db')
const { seedBreeds } = require('../data/breeds-seed')
const { buildApp } = require('../app')
const config = require('../config')

function tmpDbPath() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'huellas-test-'))
  return path.join(dir, 'huellas.db')
}

function startServer(db) {
  const app = buildApp({ db, config })
  return new Promise((resolve) => {
    const server = http.createServer(app).listen(0, '127.0.0.1', () => {
      const port = server.address().port
      resolve({ server, port, base: `http://127.0.0.1:${port}` })
    })
  })
}

function req(base, method, url, body, cookie) {
  return new Promise((resolve, reject) => {
    const u = new URL(url, base)
    const options = {
      hostname: u.hostname,
      port: u.port,
      path: u.pathname + u.search,
      method,
      headers: { 'X-Huellas-Request': '1' },
    }
    if (cookie) options.headers.Cookie = cookie
    if (body) {
      options.headers['Content-Type'] = 'application/json'
      options.headers['Content-Length'] = Buffer.byteLength(body)
    }
    const r = http.request(options, (res) => {
      let data = ''
      res.on('data', (c) => (data += c))
      res.on('end', () => {
        let parsed = null
        try {
          parsed = JSON.parse(data)
        } catch {}
        resolve({ status: res.statusCode, headers: res.headers, body: parsed, raw: data })
      })
    })
    r.on('error', reject)
    if (body) r.write(body)
    r.end()
  })
}

function cookiesOf(headers) {
  const setCookie = headers['set-cookie']
  if (!setCookie) return []
  const list = Array.isArray(setCookie) ? setCookie : [setCookie]
  return list.map((c) => c.split(';')[0])
}

async function getCookie(base, headers, name) {
  const cookies = cookiesOf(headers)
  for (const c of cookies) {
    const m = c.match(new RegExp(`^${name}=([^;]*)`))
    if (m) return m[1]
  }
  return null
}

describe('Etapa 1 — auth (DB temporal)', () => {
  let serverInfo
  let db
  let base

  let authCookie = null

  after(async () => {
    if (serverInfo) serverInfo.server.close()
    if (db) closeDb(db)
  })

  it('levanta servidor y schema en DB temporal', async () => {
    const dbPath = tmpDbPath()
    db = openDb(dbPath)
    seedBreeds(db)
    serverInfo = await startServer(db)
    base = serverInfo.base

    const count = db.prepare('SELECT COUNT(*) AS c FROM breeds').get().c
    assert.ok(count >= 1, `deben haber razas sembradas, obtuvo ${count}`)

    const health = await req(base, 'GET', '/healthz')
    assert.strictEqual(health.status, 200)
  })

  it('POST /api/auth/session sin sesión devuelve user null', async () => {
    const res = await req(base, 'POST', '/api/auth/session')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.user, null)
  })

  it('GET /api/auth/me sin sesión devuelve user null y postCount 0', async () => {
    const res = await req(base, 'GET', '/api/auth/me')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.user, null)
    assert.strictEqual(res.body.postCount, 0)
  })

  it('POST /api/auth/register válido crea usuario y devuelve 200', async () => {
    const res = await req(base, 'POST', '/api/auth/register', JSON.stringify({
      email: 'ana@example.com',
      password: 'contraseñaSegura123',
      whatsappPhone: '3815551234',
    }))
    assert.strictEqual(res.status, 200, JSON.stringify(res.body))
    assert.strictEqual(res.body.user.email, 'ana@example.com')
    assert.strictEqual(res.body.user.whatsappPhone, '5493815551234')
    assert.strictEqual(res.body.user.id, 1)
    assert.ok(!res.body.user.password_hash)
    assert.ok(!res.body.user.token_hash)

    const cookie = await getCookie(base, res.headers, 'huellas_sid')
    assert.ok(cookie, 'debe setear cookie huellas_sid')
    authCookie = cookie
  })

  it('POST /api/auth/register sin whatsappPhone → 400 fields', async () => {
    const res = await req(base, 'POST', '/api/auth/register', JSON.stringify({
      email: 'luis@example.com',
      password: 'contraseñaSegura123',
    }))
    assert.strictEqual(res.status, 400)
    assert.strictEqual(res.body.error.code, 'VALIDATION_ERROR')
    assert.ok(res.body.error.fields.whatsappPhone)
  })

  it('POST /api/auth/register email ya usado → 409 EMAIL_IN_USE', async () => {
    const res = await req(base, 'POST', '/api/auth/register', JSON.stringify({
      email: 'ana@example.com',
      password: 'otraClave123456',
      whatsappPhone: '3815551234',
    }))
    assert.strictEqual(res.status, 409)
    assert.strictEqual(res.body.error.code, 'EMAIL_IN_USE')
    assert.ok(res.body.error.fields.email)
  })

  it('GET /api/auth/me con sesión devuelve usuario y postCount', async () => {
    const res = await req(base, 'GET', '/api/auth/me', null, `huellas_sid=${authCookie}`)
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.user.email, 'ana@example.com')
    assert.strictEqual(res.body.postCount, 0)
  })

  it('POST /api/auth/login con credenciales correctas → 200 y rota sesión', async () => {
    const res = await req(base, 'POST', '/api/auth/login', JSON.stringify({
      email: 'ana@example.com',
      password: 'contraseñaSegura123',
    }))
    assert.strictEqual(res.status, 200, JSON.stringify(res.body))
    assert.strictEqual(res.body.user.email, 'ana@example.com')
    const cookie = await getCookie(base, res.headers, 'huellas_sid')
    assert.ok(cookie, 'debe setear cookie tras login')
  })

  it('POST /api/auth/login con password incorrecta → 401', async () => {
    const res = await req(base, 'POST', '/api/auth/login', JSON.stringify({
      email: 'ana@example.com',
      password: 'passwordMala123',
    }))
    assert.strictEqual(res.status, 401)
    assert.strictEqual(res.body.error.code, 'INVALID_CREDENTIALS')
  })

  it('POST /api/auth/login con email inexistente → 401 (mismo mensaje)', async () => {
    const res = await req(base, 'POST', '/api/auth/login', JSON.stringify({
      email: 'noexiste@example.com',
      password: 'contraseñaSegura123',
    }))
    assert.strictEqual(res.status, 401)
    assert.strictEqual(res.body.error.code, 'INVALID_CREDENTIALS')
    assert.strictEqual(res.body.error.message, 'INVALID_CREDENTIALS')
  })

  it('GET /api/meta/config devuelve configuración pública', async () => {
    const res = await req(base, 'GET', '/api/meta/config')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.maxPhotosPerPost, 4)
    assert.strictEqual(typeof res.body.turnstileRequired, 'boolean')
  })

  it('GET /api/meta/breeds devuelve razas con mixed primero si q vacío', async () => {
    const res = await req(base, 'GET', '/api/meta/breeds')
    assert.strictEqual(res.status, 200)
    assert.ok(res.body.breeds.length > 0)
    assert.strictEqual(res.body.breeds[0].slug, 'mixed')
  })

  it('POST /api/auth/logout borra sesión y devuelve {ok:true}', async () => {
    const res = await req(base, 'POST', '/api/auth/logout')
    assert.strictEqual(res.status, 200)
    assert.strictEqual(res.body.ok, true)

    const res2 = await req(base, 'GET', '/api/auth/me')
    assert.strictEqual(res2.status, 200)
    assert.strictEqual(res2.body.user, null)
  })

  it('CSRF header ausente → 403 CSRF_HEADER_MISSING', async () => {
    return new Promise((resolve, reject) => {
      const u = new URL('/api/auth/session', base)
      const options = {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname,
        method: 'POST',
        headers: {},
      }
      const r = http.request(options, (res) => {
        let data = ''
        res.on('data', (c) => (data += c))
        res.on('end', () => {
          assert.strictEqual(res.statusCode, 403)
          const parsed = JSON.parse(data)
          assert.strictEqual(parsed.error.code, 'CSRF_HEADER_MISSING')
          resolve()
        })
      })
      r.on('error', reject)
      r.end()
    })
  })
})
