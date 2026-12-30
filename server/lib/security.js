'use strict'

const crypto = require('crypto')

function randomToken() {
  return crypto.randomBytes(32).toString('base64url')
}

function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex')
}

function ipHash(ip, salt) {
  return crypto.createHmac('sha256', salt || '').update(ip || '').digest('hex')
}

function timingSafeEqualString(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false
  const bufA = Buffer.from(a, 'utf8')
  const bufB = Buffer.from(b, 'utf8')
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function requireCsrfHeader(req, res, next) {
  if (req.method === 'GET' || req.method === 'HEAD' || req.method === 'OPTIONS') {
    return next()
  }
  const isApi = String(req.url || '').startsWith('/api/')
  if (!isApi) return next()
  const header = req.headers['x-huellas-request']
  if (header !== '1') {
    const err = new Error('CSRF_HEADER_MISSING')
    err.status = 403
    err.code = 'CSRF_HEADER_MISSING'
    return next(err)
  }
  next()
}

module.exports = {
  randomToken,
  sha256Hex,
  ipHash,
  timingSafeEqualString,
  requireCsrfHeader,
}
