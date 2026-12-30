'use strict'

function securityHeaders(req, res, next) {
  res.setHeader('X-Content-Type-Options', 'nosniff')
  res.setHeader('X-Frame-Options', 'DENY')
  res.setHeader('Referrer-Policy', 'no-referrer')

  const isApiAuth = String(req.url || '').startsWith('/api/auth/')
  const isAuthorRoute = String(req.url || '').startsWith('/api/posts') || String(req.url || '').startsWith('/api/alerts')
  if (isApiAuth || isAuthorRoute) {
    res.setHeader('Cache-Control', 'no-store')
  }

  next()
}

module.exports = { securityHeaders }
