'use strict'

const http = require('http')

function cookieOf(headers, name = 'huellas_sid') {
  const setCookie = headers['set-cookie']
  if (!setCookie) return null
  const list = Array.isArray(setCookie) ? setCookie : [setCookie]
  for (const c of list) {
    const m = c.match(new RegExp(`^${name}=([^;]*)`))
    if (m) return m[1]
  }
  return null
}

function cookieHeader(cookie) {
  return cookie ? `huellas_sid=${cookie}` : undefined
}

function request(base, method, url, options = {}) {
  const u = new URL(url, base)
  const headers = { 'X-Huellas-Request': '1', ...(options.headers || {}) }
  if (options.cookie) headers.Cookie = cookieHeader(options.cookie)
  if (options.json !== undefined) {
    headers['Content-Type'] = 'application/json'
  }
  const body = options.json !== undefined ? JSON.stringify(options.json) : options.body

  return new Promise((resolve, reject) => {
    const r = http.request(
      {
        hostname: u.hostname,
        port: u.port,
        path: u.pathname + u.search,
        method,
        headers,
      },
      (res) => {
        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          const raw = Buffer.concat(chunks).toString('utf8')
          let parsed = null
          try {
            parsed = JSON.parse(raw)
          } catch {}
          resolve({ status: res.statusCode, headers: res.headers, body: parsed, raw })
        })
      }
    )
    r.on('error', reject)
    if (body) r.write(body)
    r.end()
  })
}

async function sendForm(base, method, url, form, options = {}) {
  const u = new URL(url, base)
  const headers = { 'X-Huellas-Request': '1', ...(options.headers || {}) }
  if (options.cookie) headers.Cookie = cookieHeader(options.cookie)
  const res = await fetch(u, { method, headers, body: form })
  const raw = await res.text()
  let parsed = null
  try {
    parsed = JSON.parse(raw)
  } catch {}
  const h = {}
  for (const [k, v] of res.headers.entries()) {
    h[k.toLowerCase()] = k.toLowerCase() === 'set-cookie' ? res.headers.getSetCookie() : v
  }
  return { status: res.status, headers: h, body: parsed, raw }
}

function createSession(base, suffix = Date.now() + '-' + Math.random().toString(36).slice(2, 8)) {
  return request(base, 'POST', '/api/auth/register', {
    json: {
      email: `test-${suffix}@huellas.test`,
      password: 'TestPassword123!',
      whatsappPhone: '5491123456789',
    },
  }).then((res) => ({
    status: res.status,
    cookie: cookieOf(res.headers),
    body: res.body,
  }))
}

function createAnonymousSession(base) {
  return request(base, 'POST', '/api/posts/1/contact', { json: {} }).then((res) => ({
    status: res.status,
    cookie: cookieOf(res.headers),
    body: res.body,
  }))
}

module.exports = { request, sendForm, cookieOf, cookieHeader, createSession, createAnonymousSession }
