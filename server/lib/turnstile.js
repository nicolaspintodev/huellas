'use strict'

const http = require('http')

function verifyTurnstile({ token, expectedAction, remoteip, config }) {
  const turnstileRequired = Boolean(config.turnstileSecretKey && !config.allowNoTurnstile)

  if (!turnstileRequired) {
    return { ok: true }
  }

  if (!token || typeof token !== 'string' || token.trim() === '') {
    return { ok: false, code: 'CAPTCHA_FAILED', message: 'Completá el desafío de seguridad y volvé a intentar.' }
  }

  return new Promise((resolve) => {
    const postData = new URLSearchParams()
    postData.set('secret', config.turnstileSecretKey || '')
    postData.set('response', token)
    if (remoteip) postData.set('remoteip', remoteip)

    const options = {
      hostname: 'challenges.cloudflare.com',
      path: '/turnstile/v0/siteverify',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
      },
      timeout: 5000,
    }

    const req = http.request(options, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        try {
          const json = JSON.parse(data)
          if (json.success === true && json.action === expectedAction) {
            resolve({ ok: true })
          } else {
            resolve({ ok: false, code: 'CAPTCHA_FAILED', message: 'Completá el desafío de seguridad y volvé a intentar.' })
          }
        } catch {
          resolve({ ok: false, code: 'CAPTCHA_FAILED', message: 'Completá el desafío de seguridad y volvé a intentar.' })
        }
      })
    })

    req.on('error', () => {
      resolve({ ok: false, code: 'CAPTCHA_FAILED', message: 'Completá el desafío de seguridad y volvé a intentar.' })
    })

    req.on('timeout', () => {
      req.destroy()
      resolve({ ok: false, code: 'CAPTCHA_FAILED', message: 'Completá el desafío de seguridad y volvé a intentar.' })
    })

    req.write(postData)
    req.end()
  })
}

module.exports = { verifyTurnstile }
