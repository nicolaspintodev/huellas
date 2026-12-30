'use strict'

const STORED_PHONE_RE = /^\d{11,15}$/
const ARG_RESULT_RE = /^549\d{10}$/

// Caracteres permitidos en un teléfono crudo: dígitos, espacios, +, -, (, ), .
const ALLOWED_CHARS_RE = /^[\d\s+\-().]*$/
// Un solo + solo al inicio
const ONLY_ONE_PLUS_AT_START_RE = /^\+?[^+]*$/

function isValidStoredPhone(s) {
  return typeof s === 'string' && STORED_PHONE_RE.test(s)
}

function normalizePhone(raw) {
  if (typeof raw !== 'string') return null
  const trimmed = raw.trim()
  if (trimmed.length === 0) return null

  // Caracteres permitidos
  if (!ALLOWED_CHARS_RE.test(trimmed)) return null
  // Un solo + solo al inicio
  if (!ONLY_ONE_PLUS_AT_START_RE.test(trimmed)) return null

  // --- Camino internacional (E.164 sin +) ---
  if (trimmed.startsWith('+')) {
    const afterPlus = trimmed.slice(1)
    const digitsOnly = afterPlus.replace(/\D/g, '')
    if (
      !digitsOnly.startsWith('54') &&
      digitsOnly.length >= 11 &&
      digitsOnly.length <= 15 &&
      /^\d+$/.test(digitsOnly)
    ) {
      return digitsOnly
    }
    // Si empieza con + pero no cumple internacional, cae al argentino
  }

  // --- Camino argentino ---
  let digits = trimmed.replace(/\D/g, '')

  // Paso 3: quitar 00 inicial o 54 inicial (pasos independientes del spec)
  if (digits.startsWith('00')) {
    digits = digits.slice(2)
  }
  if (digits.startsWith('54')) {
    digits = digits.slice(2)
  }

  // Paso 4: en este orden exacto
  if (digits.startsWith('9') && (digits.length === 11 || digits.length === 12)) {
    digits = digits.slice(1)
  }
  if (digits.startsWith('0') && digits.length === 11) {
    digits = digits.slice(1)
  }
  if (digits.startsWith('0')) {
    digits = digits.slice(1)
  }

  // Paso 5: nacional de 12 dígitos con `15` tras código de área
  if (digits.length === 12) {
    const s24 = digits.slice(2, 4) === '15'
    const s35 = digits.slice(3, 5) === '15'
    const s46 = digits.slice(4, 6) === '15'
    if (s24 || s35 || s46) {
      // quitar la ocurrencia de `15` encontrada
      let idx = -1
      if (s24) idx = 2
      else if (s35) idx = 3
      else if (s46) idx = 4
      digits = digits.slice(0, idx) + digits.slice(idx + 2)
    }
  }

  // Paso 6: exigir 10 dígitos y que no empiece con 0
  if (digits.length !== 10 || digits.startsWith('0')) return null

  const result = '549' + digits
  if (!ARG_RESULT_RE.test(result)) return null
  return result
}

function formatPhonePreview(stored) {
  if (!isValidStoredPhone(stored)) return stored
  // Argentino: 549 381 555 1234
  if (/^549\d{10}$/.test(stored)) {
    return `549 ${stored.slice(3, 6)} ${stored.slice(6, 9)} ${stored.slice(9)}`
  }
  // Internacional: agrupar de a 3 desde la derecha (salvo primeros 1-3)
  return stored
}

module.exports = {
  normalizePhone,
  isValidStoredPhone,
  formatPhonePreview,
}
