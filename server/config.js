'use strict'

const dotenv = require('dotenv')
const fs = require('fs')
const path = require('path')

// Carga .env explícitamente desde la raíz del proyecto (un solo .env compartido,
// nunca dentro de server/)
const envPath = path.resolve(__dirname, '..', '.env')
dotenv.config({ path: envPath })

const isProduction = process.env.NODE_ENV === 'production'

function opt(name, def) {
  const val = process.env[name]
  return val && val.trim() !== '' ? val : def
}

function parseBool(name, def) {
  const val = process.env[name]
  if (val === undefined || val === '') return def
  return val === '1' || val.toLowerCase() === 'true'
}

function parseIntOpt(name, def) {
  const val = process.env[name]
  if (val === undefined || val === '') return def
  const n = parseInt(val, 10)
  return Number.isNaN(n) ? def : n
}

// Rutas absolutas normalizadas (resolvidas desde la raíz del proyecto)
const projectRoot = path.resolve(__dirname, '..')

function resolveDataDir(raw) {
  const p = path.resolve(projectRoot, raw || './data')
  return p
}

const config = {
  nodeEnv: isProduction ? 'production' : 'development',
  isProduction,
  port: parseIntOpt('PORT', 3100),
  host: opt('HOST', '127.0.0.1'),

  dataDir: resolveDataDir(opt('DATA_DIR', './data')),
  uploadsDir: resolveDataDir(
    opt('UPLOADS_DIR', './data/uploads')
  ),
  clientDistDir: resolveDataDir(opt('CLIENT_DIST_DIR', './dist')),
  backupDir: resolveDataDir(opt('BACKUP_DIR', './data/backups')),

  defaultMapLat: parseFloat(opt('DEFAULT_MAP_LAT', '-26.8084')),
  defaultMapLng: parseFloat(opt('DEFAULT_MAP_LNG', '-65.2176')),
  geoViewbox: opt('GEO_VIEWBOX', '-65.36,-26.65,-65.12,-26.95'),
  geoUserAgent: opt('GEO_USER_AGENT', 'HuellasApp/0.1 (self-hosted)'),
  displayTimezone: opt('DISPLAY_TIMEZONE', 'America/Argentina/Tucuman'),
  moderationAutohideThreshold: parseIntOpt(
    'MODERATION_AUTOHIDE_THRESHOLD',
    3
  ),

  turnstileSiteKey: opt('TURNSTILE_SITE_KEY', undefined),
  turnstileSecretKey: opt('TURNSTILE_SECRET_KEY', undefined),
  allowNoTurnstile: parseBool('ALLOW_NO_TURNSTILE', isProduction ? false : true),

  ipHashSalt: opt('IP_HASH_SALT', undefined),
  jwtSecret: opt('JWT_SECRET', undefined),
  adminUser: opt('ADMIN_USER', 'admin'),
  adminPassword: opt('ADMIN_PASSWORD', undefined),

  smtpHost: opt('SMTP_HOST', undefined),
  smtpPort: parseIntOpt('SMTP_PORT', 587),
  smtpSecure: parseBool('SMTP_SECURE', false),
  smtpUser: opt('SMTP_USER', undefined),
  smtpPass: opt('SMTP_PASS', undefined),
  smtpFrom: opt('SMTP_FROM', '"Huellas" <avisos@ejemplo.com>'),

  emailEnabled: function () {
    return Boolean(this.smtpHost)
  },
}

// Validación estricta en producción
if (isProduction) {
  const required = ['TURNSTILE_SECRET_KEY', 'IP_HASH_SALT', 'JWT_SECRET', 'ADMIN_PASSWORD']
  const missing = required.filter((k) => !config[k])
  if (missing.length > 0 && !config.allowNoTurnstile) {
    // TURNSTILE_SECRET_KEY es requerido salvo ALLOW_NO_TURNSTILE=1
    const turnstileMissing = !config.turnstileSecretKey && !config.allowNoTurnstile
    const othersMissing = ['IP_HASH_SALT', 'JWT_SECRET', 'ADMIN_PASSWORD'].filter(
      (k) => !config[k]
    )
    if (turnstileMissing || othersMissing.length > 0) {
      throw new Error(
        `Faltan variables de entorno requeridas en producción: ${[
          ...(turnstileMissing ? ['TURNSTILE_SECRET_KEY'] : []),
          ...othersMissing,
        ].join(', ')}`
      )
    }
  }
}

// Crear carpetas de datos si no existen
for (const dir of [
  config.dataDir,
  config.uploadsDir,
  config.backupDir,
]) {
  fs.mkdirSync(dir, { recursive: true })
}

module.exports = config
