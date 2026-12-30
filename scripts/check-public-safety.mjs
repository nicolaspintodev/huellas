import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, statSync } from 'node:fs'
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()

// ---------------------------------------------------------------------------
// Configuración
// ---------------------------------------------------------------------------
const EXCLUDED_DIRS = new Set([
  '.git',
  'node_modules',
  'dist',
  'data',
  'uploads',
  'backups',
  'coverage',
])

// IPs privadas RFC 1918 + CGNAT RFC 6598 (sin anclas de final de línea,
// para detectar dentro de cualquier texto)
const PRIVATE_IP_RE =
  /(?:^|\s)(?:10\.\d{1,3}\.\d{1,3}\.\d{1,3}|172\.(?:1[6-9]|2\d|3[01])\.\d{1,3}\.\d{1,3}|192\.168\.\d{1,3}\.\d{1,3}|100\.(?:6[4-9]|7\d|1[0-2]\d|13[0-2])\.\d{1,3}\.\d{1,3})(?:\s|$)/g

// Tokens / secretos típicos (claves de API, JWT, claves privadas, etc.)
const TOKEN_RE =
  /(?:sk_live_[A-Za-z0-9]{24,}|pk_live_[A-Za-z0-9]{24,}|sk_test_[A-Za-z0-9]{24,}|pk_test_[A-Za-z0-9]{24,}|ghp_[A-Za-z0-9]{36,}|gho_[A-Za-z0-9]{36,}|ghu_[A-Za-z0-9]{36,}|ghs_[A-Za-z0-9]{36,}|[A-Za-z0-9]{32,})/g

// Rutas personales absolutas (/home/<usuario> o /Users/<usuario>)
const PERSONAL_PATH_RE = /(?:^|\s)(?:\/home\/|\/Users\/)[A-Za-z0-9._-]+\/(?:[^\s"'<>(){}]*)/g

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function isForbiddenFilename(basename) {
  if (basename === '.env.example') return false
  if (basename.startsWith('.env')) return true
  if (basename === '.forbidden-local.json') return true
  const lower = basename.toLowerCase()
  if (lower.endsWith('.db')) return true
  if (lower.endsWith('.db-wal')) return true
  if (lower.endsWith('.db-shm')) return true
  if (lower.endsWith('.sqlite')) return true
  if (lower.endsWith('.sqlite3')) return true
  return false
}

function getExtraTerms() {
  const terms = []

  // 1) Archivo local no trackeado .forbidden-local.json
  const forbiddenPath = join(ROOT, '.forbidden-local.json')
  if (existsSync(forbiddenPath)) {
    try {
      const raw = require(forbiddenPath)
      if (
        raw &&
        typeof raw === 'object' &&
        Array.isArray(raw.terms) &&
        raw.terms.every(
          (t) => typeof t === 'string' && t.trim().length > 0
        )
      ) {
        terms.push(...raw.terms)
      } else {
        console.error(
          'Error: .forbidden-local.json existe pero no tiene la forma { "terms": ["..."] }. '
            + 'Revisá su formato (sin volcar contenido).'
        )
        process.exit(2)
      }
    } catch {
      console.error(
        'Error: .forbidden-local.json existe pero no es JSON válido. '
          + 'Revisá su formato (sin volcar contenido).'
      )
      process.exit(2)
    }
  }

  // 2) Variable de entorno CHECK_PUBLIC_EXTRA_TERMS (CSV opcional)
  const envTerms = process.env.CHECK_PUBLIC_EXTRA_TERMS || ''
  for (const t of envTerms.split(',')) {
    const trimmed = t.trim()
    if (trimmed.length > 0) {
      terms.push(trimmed)
    }
  }

  // Términos de menos de 3 caracteres tras trim se ignoran (sin error)
  return terms.filter((t) => t.trim().length >= 3)
}

function getTrackedFiles() {
  if (!existsSync(join(ROOT, '.git'))) return null
  try {
    const out = execFileSync('git', ['ls-files', '-z'], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 10 * 1024 * 1024,
    })
    return out.split('\0').filter(Boolean)
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err)
    console.error(
      'Error: existe .git pero `git ls-files -z` falló (' + message + '). '
        + 'El escáner cierra con exit 2 sin hacer fallback silencioso.'
    )
    process.exit(2)
  }
}

function* walkDir(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name)
    if (entry.isDirectory()) {
      if (EXCLUDED_DIRS.has(entry.name)) continue
      if (entry.name === '.forbidden-local.json') continue
      yield* walkDir(full)
    } else {
      if (entry.name === '.forbidden-local.json') continue
      yield full
    }
  }
}

function getFilesToScan() {
  const tracked = getTrackedFiles()
  if (tracked !== null) return tracked

  const files = []
  for (const f of walkDir(ROOT)) files.push(f)
  return files
}

function scanContent(text, fileRel, extraTerms) {
  const findings = []

  // IPs privadas / CGNAT
  let m
  PRIVATE_IP_RE.lastIndex = 0
  while ((m = PRIVATE_IP_RE.exec(text))) {
    findings.push('IP privada/CGNAT detectada: ' + m[0].trim())
  }

  // Tokens / secretos
  TOKEN_RE.lastIndex = 0
  while ((m = TOKEN_RE.exec(text))) {
    findings.push('Posible token/secreto hardcodeado: ' + m[0].slice(0, 8) + '...')
  }

  // Rutas personales absolutas
  PERSONAL_PATH_RE.lastIndex = 0
  while ((m = PERSONAL_PATH_RE.exec(text))) {
    findings.push('Ruta personal absoluta: ' + m[0].trim())
  }

  // Términos extra (case-insensitive)
  const lowerText = text.toLowerCase()
  for (const term of extraTerms) {
    const tl = term.toLowerCase()
    let idx = 0
    while ((idx = lowerText.indexOf(tl, idx)) !== -1) {
      findings.push('Término prohibido encontrado: "' + term + '"')
      idx += tl.length
    }
  }

  return findings
}

function main() {
  const extraTerms = getExtraTerms()
  const files = getFilesToScan()
  const findings = []

  for (const filePath of files) {
    const rel = filePath.replace(ROOT + '/', '').replace(ROOT + '\\', '')

    // Reglas de nombre de archivo
    const basename = filePath.split(/[/\\]/).pop() || ''
    if (isForbiddenFilename(basename)) {
      findings.push({
        file: rel,
        message: 'Nombre de archivo prohibido en repositorio público: ' + basename,
      })
      continue
    }

    // package-lock.json y tsconfig.json contienen hashes de integridad de npm
    // o claves de configuración, no secretos reales: se salta del escaneo de
    // contenido (siguen sujetos a reglas de nombre).
    if (basename === 'package-lock.json' || basename === 'tsconfig.json') continue

    // Escaneo de contenido (solo archivos de texto, saltar binarios grandes)
    try {
      const st = statSync(filePath)
      if (st.size > 2 * 1024 * 1024) continue // saltar archivos > 2 MB
      const decoder = new TextDecoder()
      const buf = readFileSync(filePath)
      const text = decoder.decode(buf)
      for (const msg of scanContent(text, rel, extraTerms)) {
        findings.push({ file: rel, message: msg })
      }
    } catch {
      // Si no se puede leer (binario, permisos, etc.), saltar sin error
    }
  }

  if (findings.length > 0) {
    console.error('check-public-safety: ' + findings.length + ' hallazgo(s) de seguridad:')
    for (const f of findings) {
      console.error('  ' + f.file + ': ' + f.message)
    }
    process.exit(1)
  }

  console.log('check-public-safety: OK — sin hallazgos.')
  process.exit(0)
}

main()
