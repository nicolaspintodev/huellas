'use strict'

const { normalizePhone, isValidStoredPhone } = require('./phone')

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const KINDS = new Set(['lost', 'seen', 'found'])
const STATUSES = new Set(['active', 'resolved', 'expired', 'paused', 'hidden_mod'])
const SIZES = new Set(['small', 'medium', 'large', 'unknown'])
const PATTERNS = new Set(['solid', 'spotted', 'brindle', 'bicolor', 'merle', 'unknown'])
const COAT_LENGTHS = new Set(['short', 'medium', 'long', 'wire', 'unknown'])
const SEX = new Set(['male', 'female', 'unknown'])
const AGE_GROUPS = new Set(['puppy', 'adult', 'senior', 'unknown'])
const COLLAR = new Set(['yes', 'no', 'unknown'])
const BEHAVIORS = new Set(['calm', 'scared', 'skittish', 'injured', 'follows', 'unknown'])
const CUSTODY = new Set(['with_me', 'vet', 'shelter'])
const COLORS = new Set(['black', 'white', 'brown', 'tan', 'golden', 'cream', 'gray', 'red'])
const ACTIONS = new Set(['resolve', 'reopen', 'renew', 'pause', 'activate'])

const TTL_LOST_MS = 60 * 24 * 60 * 60 * 1000
const TTL_SEEN_MS = 72 * 60 * 60 * 1000
const TTL_FOUND_MS = 30 * 24 * 60 * 60 * 1000

function ttlMs(kind) {
  if (kind === 'lost') return TTL_LOST_MS
  if (kind === 'seen') return TTL_SEEN_MS
  return TTL_FOUND_MS
}

function isFiniteNumber(n) {
  return typeof n === 'number' && Number.isFinite(n)
}

function toStrOrNull(v) {
  if (v === null || v === undefined) return null
  const s = String(v).trim()
  return s === '' ? null : s
}

function validatePostPayload(input, { isPatch = false, current = null, breedsCatalog = new Map(), restrictToBbox = false, now = Date.now() } = {}) {
  const errors = {}
  const data = {}

  const hasKey = (k) => Object.prototype.hasOwnProperty.call(input, k)

  // (a) kind
  let kind
  if (!isPatch) {
    const rawKind = toStrOrNull(input.kind)
    if (!rawKind || !KINDS.has(rawKind)) {
      errors.kind = 'Tipo de publicación inválido'
    } else {
      kind = rawKind
    }
  } else {
    // En PATCH el kind efectivo es siempre el actual; un kind enviado se ignora
    kind = current && current.kind ? current.kind : 'lost'
  }
  data.kind = kind

  // Helper para forzar valores no aplicables por kind (normalización silenciosa)
  const forceByKind = (val, applicableKinds, fallback) => {
    if (applicableKinds.includes(kind)) return val
    return fallback
  }

  // (b) Normalización silenciosa por kind antes de validar
  const rawPetName = toStrOrNull(input.petName)
  const petName = forceByKind(kind === 'lost' ? rawPetName : null, ['lost'], null)
  if (petName !== null && petName.length > 60) errors.petName = 'Máximo 60 caracteres'
  data.petName = petName

  const rawRewardText = toStrOrNull(input.rewardText)
  const rewardText = forceByKind(kind === 'lost' ? rawRewardText : null, ['lost'], null)
  if (rewardText !== null && rewardText.length > 80) errors.rewardText = 'Máximo 80 caracteres'
  data.rewardText = rewardText

  const rawNotifyEmail = toStrOrNull(input.notifyEmail)
  let notifyEmail = forceByKind(kind === 'lost' ? rawNotifyEmail : null, ['lost'], null)
  if (notifyEmail !== null) {
    if (!EMAIL_RE.test(notifyEmail) || notifyEmail.length > 190) {
      errors.notifyEmail = 'Email inválido'
    } else {
      notifyEmail = notifyEmail.toLowerCase()
    }
  }
  data.notifyEmail = notifyEmail

  const rawCustody = toStrOrNull(input.custody)
  const custody = forceByKind(kind === 'found' ? rawCustody : null, ['found'], null)
  if (kind === 'found') {
    if (custody === null || !CUSTODY.has(custody)) {
      errors.custody = 'Debe indicar con quién está el perro'
    } else {
      data.custody = custody
    }
  } else {
    data.custody = null
  }

  const rawBehavior = toStrOrNull(input.behavior)
  const behavior = forceByKind(kind !== 'lost' ? rawBehavior : 'unknown', ['seen', 'found'], 'unknown')
  if (behavior !== null && !BEHAVIORS.has(behavior)) errors.behavior = 'Comportamiento inválido'
  data.behavior = behavior === null ? 'unknown' : behavior

  const rawCollar = toStrOrNull(input.collar)
  const collar = forceByKind(rawCollar, ['lost', 'seen', 'found'], 'unknown')
  if (collar !== null && !COLLAR.has(collar)) errors.collar = 'Collar inválido'
  data.collar = collar === null ? 'unknown' : collar

  const rawCollarColor = toStrOrNull(input.collarColor)
  const collarColor = forceByKind(collar === 'yes' ? rawCollarColor : null, ['lost', 'seen', 'found'], null)
  if (collarColor !== null && collarColor.length > 30) errors.collarColor = 'Máximo 30 caracteres'
  data.collarColor = collarColor

  const rawSize = toStrOrNull(input.size)
  const size = forceByKind(rawSize, ['lost', 'seen', 'found'], 'unknown')
  if (size !== null && !SIZES.has(size)) errors.size = 'Tamaño inválido'
  data.size = size === null ? 'unknown' : size

  const rawPattern = toStrOrNull(input.pattern)
  const pattern = forceByKind(rawPattern, ['lost', 'seen', 'found'], 'unknown')
  if (pattern !== null && !PATTERNS.has(pattern)) errors.pattern = 'Patrón inválido'
  data.pattern = pattern === null ? 'unknown' : pattern

  const rawCoatLength = toStrOrNull(input.coatLength)
  const coatLength = forceByKind(rawCoatLength, ['lost', 'seen', 'found'], 'unknown')
  if (coatLength !== null && !COAT_LENGTHS.has(coatLength)) errors.coatLength = 'Largo de pelo inválido'
  data.coatLength = coatLength === null ? 'unknown' : coatLength

  const rawSex = toStrOrNull(input.sex)
  const sex = forceByKind(rawSex, ['lost', 'seen', 'found'], 'unknown')
  if (sex !== null && !SEX.has(sex)) errors.sex = 'Sexo inválido'
  data.sex = sex === null ? 'unknown' : sex

  const rawAgeGroup = toStrOrNull(input.ageGroup)
  const ageGroup = forceByKind(rawAgeGroup, ['lost', 'seen', 'found'], 'unknown')
  if (ageGroup !== null && !AGE_GROUPS.has(ageGroup)) errors.ageGroup = 'Grupo etario inválido'
  data.ageGroup = ageGroup === null ? 'unknown' : ageGroup

  // happenedAt
  let happenedAt
  const rawHappenedAt = input.happenedAt
  if (!isPatch || hasKey('happenedAt')) {
    if (rawHappenedAt == null || typeof rawHappenedAt !== 'number' || !Number.isFinite(rawHappenedAt) || String(rawHappenedAt).includes('.')) {
      errors.happenedAt = 'Fecha inválida'
    } else {
      happenedAt = rawHappenedAt
      const minPast = kind === 'seen' ? 14 : 90
      const minAllowed = now - minPast * 86400 * 1000
      const maxAllowed = now + 5 * 60 * 1000
      if (happenedAt < minAllowed || happenedAt > maxAllowed) {
        errors.happenedAt = 'Fecha fuera del rango permitido'
      }
    }
  } else {
    happenedAt = current ? current.happened_at : now
  }
  data.happenedAt = happenedAt == null ? now : happenedAt

  // latExact / lngExact
  let latExact, lngExact
  const rawLat = input.latExact
  const rawLng = input.lngExact
  const latProvided = hasKey('latExact')
  const lngProvided = hasKey('lngExact')

  if (!isPatch || latProvided || lngProvided) {
    const effectiveLat = latProvided ? rawLat : (current ? current.lat_exact : null)
    const effectiveLng = lngProvided ? rawLng : (current ? current.lng_exact : null)

    if (effectiveLat == null || effectiveLng == null ||
        typeof effectiveLat !== 'number' || typeof effectiveLng !== 'number' ||
        !Number.isFinite(effectiveLat) || !Number.isFinite(effectiveLng) ||
        effectiveLat < -90 || effectiveLat > 90 ||
        effectiveLng < -180 || effectiveLng > 180) {
      if (effectiveLat == null || effectiveLng == null) {
        errors.latExact = 'Coordenadas obligatorias'
        errors.lngExact = 'Coordenadas obligatorias'
      } else {
        errors.latExact = 'Coordenada inválida'
        errors.lngExact = 'Coordenada inválida'
      }
    } else {
      latExact = effectiveLat
      lngExact = effectiveLng
      if (restrictToBbox) {
        // placeholder: se evalúa contra GEO_VIEWBOX en la ruta
      }
    }
  } else {
    latExact = current ? current.lat_exact : null
    lngExact = current ? current.lng_exact : null
  }
  data.latExact = latExact
  data.lngExact = lngExact

  // contactWhatsapp
  const rawContact = toStrOrNull(input.contactWhatsapp)
  let contactWhatsapp
  if (!isPatch || hasKey('contactWhatsapp')) {
    if (rawContact === null || rawContact === '') {
      errors.contactWhatsapp = 'El WhatsApp es obligatorio'
    } else {
      const normalized = normalizePhone(rawContact)
      if (!normalized || !isValidStoredPhone(normalized)) {
        errors.contactWhatsapp = 'Teléfono inválido'
      } else {
        contactWhatsapp = normalized
      }
    }
  } else {
    contactWhatsapp = current ? current.contact_whatsapp : null
  }
  data.contactWhatsapp = contactWhatsapp

  // breeds
  let breeds
  if (!isPatch || hasKey('breeds')) {
    const rawBreeds = input.breeds
    if (!Array.isArray(rawBreeds)) {
      errors.breeds = 'Razas inválidas'
      breeds = []
    } else {
      const deduped = []
      for (const b of rawBreeds) {
        if (typeof b === 'string' && !deduped.includes(b)) deduped.push(b)
      }
      if (deduped.length > 2) {
        errors.breeds = 'Máximo 2 razas'
      } else if (deduped.includes('mixed') && deduped.length > 1) {
        errors.breeds = 'Mestizo no se combina con otras razas'
      } else {
        const invalid = deduped.filter((b) => !breedsCatalog.has(b))
        if (invalid.length > 0) {
          errors.breeds = 'Raza inexistente'
        } else {
          breeds = deduped
        }
      }
    }
  } else {
    breeds = []
  }
  data.breeds = breeds

  // colors
  let colors
  if (!isPatch || hasKey('colors')) {
    const rawColors = input.colors
    let primary = null
    let secondary = []
    if (rawColors && typeof rawColors === 'object') {
      primary = rawColors.primary == null ? null : String(rawColors.primary).trim() || null
      if (Array.isArray(rawColors.secondary)) {
        secondary = rawColors.secondary.filter((c) => typeof c === 'string' && c.trim() !== '')
      }
    }
    // dedup secondary y quitar primary si aparece
    const seen = new Set()
    const secFiltered = []
    for (const c of secondary) {
      if (c === primary) continue
      if (!seen.has(c)) {
        seen.add(c)
        secFiltered.push(c)
      }
    }
    secondary = secFiltered

    if (primary !== null && !COLORS.has(primary)) {
      errors.colors = 'Color primario inválido'
    }
    for (const c of secondary) {
      if (!COLORS.has(c)) {
        errors.colors = 'Color secundario inválido'
        break
      }
    }
    if (!errors.colors && secondary.length > 2) {
      errors.colors = 'Máximo 2 colores secundarios'
    }
    if (!errors.colors && secondary.length > 0 && primary === null) {
      errors.colors = 'Los colores secundarios requieren primario'
    }
    colors = { primary, secondary }
  } else {
    colors = { primary: null, secondary: [] }
  }
  data.colors = colors

  // description
  const rawDescription = toStrOrNull(input.description)
  const description = forceByKind(rawDescription, ['lost', 'seen', 'found'], null)
  if (description !== null && description.length > 1200) errors.description = 'Máximo 1200 caracteres'
  data.description = description

  // neighborhood
  const rawNeighborhood = toStrOrNull(input.neighborhood)
  const neighborhood = forceByKind(rawNeighborhood, ['lost', 'seen', 'found'], null)
  if (neighborhood !== null && neighborhood.length > 80) errors.neighborhood = 'Máximo 80 caracteres'
  data.neighborhood = neighborhood

  // addressHint
  const rawAddressHint = toStrOrNull(input.addressHint)
  const addressHint = forceByKind(rawAddressHint, ['lost', 'seen', 'found'], null)
  if (addressHint !== null && addressHint.length > 160) errors.addressHint = 'Máximo 160 caracteres'
  data.addressHint = addressHint

  const ok = Object.keys(errors).length === 0

  return {
    ok,
    data: ok ? data : undefined,
    errors,
  }
}

module.exports = { validatePostPayload, ttlMs }
