'use strict'

const { verifyTurnstile } = require('../lib/turnstile')
const { BusinessError } = require('../lib/errors')

function turnstileMiddleware(config) {
  return async function turnstile(req, res, next) {
    const expectedAction = req.expectedTurnstileAction || 'create_post'

    let token
    if (req.body && req.body.turnstileToken) {
      token = req.body.turnstileToken
    } else if (req.body && req.body.payload) {
      try {
        const payload = typeof req.body.payload === 'string' ? JSON.parse(req.body.payload) : req.body.payload
        if (payload && payload.turnstileToken) token = payload.turnstileToken
      } catch {
        // token no disponible, se reportará abajo
      }
    }

    const result = await verifyTurnstile({
      token,
      expectedAction,
      remoteip: req.ip || req.connection?.remoteAddress || '',
      config,
    })

    if (!result.ok) {
      const err = new BusinessError(403, result.code || 'CAPTCHA_FAILED', result.message || 'Completá el desafío de seguridad y volvé a intentar.')
      return next(err)
    }

    next()
  }
}

module.exports = { turnstileMiddleware }
