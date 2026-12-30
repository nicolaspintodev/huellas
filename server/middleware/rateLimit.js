'use strict'

function rateLimit({ windowMs = 15 * 60 * 1000, max = 100, keyFn }) {
  const hits = new Map() // key => { count, firstTime, lastTime }

  setInterval(() => {
    const now = Date.now()
    for (const [key, h] of hits.entries()) {
      if (now - h.lastTime > windowMs * 2) hits.delete(key)
    }
  }, 5 * 60 * 1000).unref()

  return function rateLimit(req, res, next) {
    const key = keyFn ? keyFn(req) : (req.ip || 'unknown')
    const now = Date.now()
    let h = hits.get(key)

    if (!h || now - h.firstTime > windowMs) {
      h = { count: 0, firstTime: now, lastTime: now }
      hits.set(key, h)
    }
    h.lastTime = now
    h.count += 1

    const remaining = Math.max(0, max - h.count)
    const resetAfter = Math.ceil((h.firstTime + windowMs - now) / 1000)

    res.setHeader('X-RateLimit-Limit', max)
    res.setHeader('X-RateLimit-Remaining', remaining)
    res.setHeader('X-RateLimit-Reset', resetAfter)

    if (h.count > max) {
      res.setHeader('Retry-After', Math.max(1, resetAfter))
      const err = new Error('RATE_LIMITED')
      err.status = 429
      err.code = 'RATE_LIMITED'
      return next(err)
    }

    next()
  }
}

module.exports = { rateLimit }
