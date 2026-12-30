'use strict'

const http = require('http')
const https = require('https')

const CACHE_TTL_MS = 90 * 24 * 60 * 60 * 1000
const MIN_INTERVAL_MS = 1100
const REQUEST_TIMEOUT_MS = 5000

const cache = new Map() // key => { ts, data }
const queue = [] // { key, q, resolve, reject }
let processing = false
let lastCallTs = 0

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function normalizeKey(q) {
  return q.trim().toLowerCase()
}

function geocodeUrl({ config, q }) {
  const viewbox = config.geoViewbox || '-65.36,-26.65,-65.12,-26.95'
  const params = new URLSearchParams()
  params.set('q', q)
  params.set('format', 'json')
  params.set('limit', '1')
  params.set('countrycodes', 'ar')
  params.set('viewbox', viewbox)
  params.set('bounded', '0')
  params.set('accept-language', 'es')
  return `https://nominatim.openstreetmap.org/search?${params.toString()}`
}

function reverseUrl({ config, lat, lng }) {
  const params = new URLSearchParams()
  params.set('lat', lat.toFixed(4))
  params.set('lon', lng.toFixed(4))
  params.set('format', 'json')
  params.set('zoom', '18')
  params.set('countrycodes', 'ar')
  params.set('accept-language', 'es')
  return `https://nominatim.openstreetmap.org/reverse?${params.toString()}`
}

function fetchJson(url) {
  return new Promise((resolve, reject) => {
    const lib = url.startsWith('https:') ? https : http
    const req = lib.get(url, {
      headers: {
        'User-Agent': 'HuellasApp/0.1 (self-hosted)',
        'Accept-Language': 'es',
      },
      timeout: REQUEST_TIMEOUT_MS,
    }, (res) => {
      let data = ''
      res.on('data', (chunk) => (data += chunk))
      res.on('end', () => {
        try {
          resolve(JSON.parse(data))
        } catch (err) {
          reject(new Error('Respuesta inválida de Nominatim'))
        }
      })
    })
    req.on('error', (err) => reject(err))
    req.on('timeout', () => {
      req.destroy(new Error('Timeout de geocodificación'))
    })
  })
}

function enqueue({ key, q, config, isReverse, lat, lng }) {
  return new Promise((resolve, reject) => {
    queue.push({ key, q, config, isReverse, lat, lng, resolve, reject })
    if (!processing) processQueue()
  })
}

async function processQueue() {
  if (processing) return
  processing = true
  while (queue.length > 0) {
    const job = queue.shift()
    const now = Date.now()
    const wait = Math.max(0, MIN_INTERVAL_MS - (now - lastCallTs))
    if (wait > 0) await sleep(wait)
    lastCallTs = Date.now()

    try {
      const url = job.isReverse
        ? reverseUrl({ config: job.config, lat: job.lat, lng: job.lng })
        : geocodeUrl({ config: job.config, q: job.q })
      const data = await fetchJson(url)
      cache.set(job.key, { ts: Date.now(), data })
      job.resolve(data)
    } catch (err) {
      job.reject(err)
    }
  }
  processing = false
}

function geocode({ config, q, lat, lng }) {
  const key = lat != null && lng != null ? `rev:${lat.toFixed(4)},${lng.toFixed(4)}` : normalizeKey(q)

  const cached = cache.get(key)
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return cached.data
  }

  return enqueue({ key, q, config, isReverse: lat != null && lng != null, lat, lng })
}

module.exports = { geocode, geocodeUrl, reverseUrl }
