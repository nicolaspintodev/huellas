'use strict'

class BusinessError extends Error {
  constructor(status, code, message, fields) {
    super(message)
    this.name = 'BusinessError'
    this.status = status
    this.code = code
    if (fields !== undefined) {
      this.fields = fields
    }
  }
}

function sendRouteError(res, err) {
  const status = err.status || 500
  const code = err.code || 'INTERNAL_ERROR'
  const message = err.message || 'Ocurrió un error inesperado. Intentá de nuevo en unos minutos.'

  const body = { error: { code, message } }
  if (err.fields) {
    body.error.fields = err.fields
  }

  if (status === 500) {
    if (process.env.NODE_ENV === 'production') {
      console.error('[500]', err.message)
    } else {
      console.error(err)
    }
  }

  res.status(status).json(body)
}

module.exports = { BusinessError, sendRouteError }
