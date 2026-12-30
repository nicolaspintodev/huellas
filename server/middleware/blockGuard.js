'use strict'

function blockGuard(db) {
  return function blockGuard(req, res, next) {
    // Solo mutaciones (POST/PATCH/DELETE) en /api
    if (!['POST', 'PATCH', 'DELETE'].includes(req.method)) return next()
    if (!String(req.url || '').startsWith('/api/')) return next()

    const user = req.user
    if (user && user.isBlocked) {
      const err = new Error('ACCOUNT_OR_IP_BLOCKED')
      err.status = 403
      err.code = 'ACCOUNT_OR_IP_BLOCKED'
      return next(err)
    }

    const ip = req.ip || req.connection?.remoteAddress || ''
    if (ip) {
      try {
        const row = db
          .prepare('SELECT 1 FROM blocked_ips WHERE ip_hash = ?')
          .get(require('crypto').createHash('sha256').update(ip).digest('hex'))
        if (row) {
          const err = new Error('ACCOUNT_OR_IP_BLOCKED')
          err.status = 403
          err.code = 'ACCOUNT_OR_IP_BLOCKED'
          return next(err)
        }
      } catch {
        // Si falla la lectura de blocked_ips, seguir
      }
    }

    next()
  }
}

module.exports = { blockGuard }
