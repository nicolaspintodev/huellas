'use strict'

const jwt = require('jsonwebtoken')

function requireSession(req, res, next) {
  if (!req.user) {
    const err = new Error('AUTH_REQUIRED')
    err.status = 401
    err.code = 'AUTH_REQUIRED'
    return next(err)
  }
  if (req.user.isBlocked) {
    const err = new Error('ACCOUNT_OR_IP_BLOCKED')
    err.status = 403
    err.code = 'ACCOUNT_OR_IP_BLOCKED'
    return next(err)
  }
  next()
}

function requireAdmin(config) {
  return function requireAdmin(req, res, next) {
    let token = null
    if (req.cookies && req.cookies.huellas_admin) token = req.cookies.huellas_admin
    else if (req.headers.authorization && req.headers.authorization.startsWith('Bearer ')) {
      token = req.headers.authorization.slice(7)
    }
    if (!token) {
      const err = new Error('ADMIN_AUTH_REQUIRED')
      err.status = 401
      err.code = 'ADMIN_AUTH_REQUIRED'
      return next(err)
    }
    try {
      const decoded = jwt.verify(token, config.jwtSecret || '')
      req.admin = decoded
      next()
    } catch {
      const err = new Error('ADMIN_AUTH_INVALID')
      err.status = 401
      err.code = 'ADMIN_AUTH_INVALID'
      return next(err)
    }
  }
}

module.exports = { requireSession, requireAdmin }
