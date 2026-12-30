'use strict'

const express = require('express')
const fs = require('fs')
const path = require('path')
const { BusinessError, sendRouteError } = require('../lib/errors')

function escapeHtml(text) {
  if (text == null) return ''
  return String(text)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#039;')
}

function ogImageUrl(config, thumbFilename) {
  if (thumbFilename) {
    return config.publicBaseUrl || `http://${'x'}` // se sobrescribe en handler con req.get('host')
  }
  return config.publicBaseUrl || '/og-default.png'
}

function buildOgRoutes({ db, config }) {
  const router = express.Router()

  const publicBaseUrl = config.publicBaseUrl || null

  function getIndexHtml() {
    const distDir = config.clientDistDir
    const indexPath = path.join(distDir, 'index.html')
    try {
      return fs.readFileSync(indexPath, 'utf8')
    } catch {
      return '<!DOCTYPE html><html><head><title>Huellas</title></head><body><div id="root"></div></body></html>'
    }
  }

  function injectOgTags(html, title, ogImage, ogUrl) {
    const headClose = '</head>'
    const ogBlock = [
      `<title>${escapeHtml(title)}</title>`,
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:image" content="${escapeHtml(ogImage)}">`,
      `<meta property="og:url" content="${escapeHtml(ogUrl)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<link rel="canonical" href="${escapeHtml(ogUrl)}">`,
    ].join('\n')
    return html.replace(headClose, ogBlock + '\n' + headClose)
  }

  function ogUrlFor(kind, id, req) {
    const base = publicBaseUrl || `${req.protocol}://${req.get('host')}`
    const path = kind === 'lost' ? '/aviso/' : '/reporte/'
    return base + path + id
  }

  function ogImageFor(kind, id, thumbFilename, req) {
    const base = publicBaseUrl || `${req.protocol}://${req.get('host')}`
    if (thumbFilename) {
      return base + '/uploads/' + thumbFilename
    }
    return base + '/og-default.png'
  }

  router.get(/^\/((?:aviso|reporte)\/(\d+)\/?)$/, (req, res, next) => {
    try {
      const match = req.path.match(/^\/((?:aviso|reporte)\/(\d+))\/?$/)
      const prefix = match[1].split('/')[0] // 'aviso' o 'reporte'
      const postId = parseInt(match[2], 10)

      const row = db.prepare('SELECT * FROM posts WHERE id = ?').get(postId)
      if (!row) {
        const html = getIndexHtml()
        res.status(404).send(html)
        return
      }

      const expectedPrefix = row.kind === 'lost' ? 'aviso' : 'reporte'
      if (prefix !== expectedPrefix) {
        const urlPath = row.kind === 'lost' ? '/aviso/' + row.id : '/reporte/' + row.id
        const base = publicBaseUrl || `${req.protocol}://${req.get('host')}`
        res.redirect(301, base + urlPath)
        return
      }

      const isPublic = row.status === 'active' || row.status === 'resolved'
      const html = getIndexHtml()

      if (!isPublic) {
        res.status(200).send(html)
        return
      }

      const title =
        row.kind === 'lost'
          ? 'Perdido: ' + (row.pet_name ? row.pet_name : 'Perro perdido')
          : row.kind === 'seen'
          ? 'Perro visto en la calle'
          : 'Perro en resguardo'

      const ogImage = ogImageFor(row.kind, row.id, row.thumb_filename, req)
      const ogUrl = ogUrlFor(row.kind, row.id, req)

      res.status(200).send(injectOgTags(html, title, ogImage, ogUrl))
    } catch (err) {
      return sendRouteError(res, err)
    }
  })

  return router
}

module.exports = { buildOgRoutes }
