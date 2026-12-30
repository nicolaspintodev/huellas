const PHONE_CANDIDATE_RE = /(?<![\p{L}\d])\+?\d[\d\s().-]{5,24}\d(?![\p{L}\d])/gu;
const ISO_DATE_RE = /^\d{4}-\d{1,2}-\d{1,2}$/;
const SLASH_DATE_RE = /^\d{1,2}\/\d{1,2}\/\d{2,4}$/;
const PURE_13_DIGITS_RE = /^\d{13}$/;
const PESOS_AFTER_RE = /^pesos\b/i;

const ADDRESS_RES = [
  /\baltura\s*(?:n[°º.]?\s*)?\d{3,5}\b/i,
  /\b(?:casa|depto|dpto|departamento|ph)\s*(?:n[°º.]?\s*)?\d{1,5}\b/i,
  /\b(?:calle|avenida|pasaje|av)\.?\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}(?:\s+[A-Za-zÁÉÍÓÚÜÑáéíóúüñ]{2,}){0,2}\s+\d{3,5}\b/i
];
const CAP_WORD_RE = /\b([A-ZÁÉÍÓÚÜÑ][a-záéíóúüñ]{2,})\s+\d{3,5}\b/g;
const ADDRESS_STOPWORDS = new Set([
  'hace', 'hoy', 'ayer', 'pesa', 'tiene', 'cerca', 'unos', 'unas', 'mas', 'más', 'como',
  'solo', 'entre', 'desde', 'hasta', 'por', 'para', 'con', 'sin', 'casa', 'altura',
  'depto', 'dpto', 'calle', 'avenida', 'pasaje', 'ph'
]);

const PHONE_MESSAGE =
  'Detectamos un posible número de teléfono en el texto. Por tu seguridad te recomendamos no escribirlo acá: quien quiera contactarte usará el botón de WhatsApp protegido. Podés publicar igual.';
const ADDRESS_MESSAGE =
  'Detectamos una posible dirección exacta (calle y altura). Te recomendamos dejar solo barrio o referencia aproximada y coordinar el punto exacto por WhatsApp. Podés publicar igual.';

function hasPhone(text) {
  for (const m of text.matchAll(PHONE_CANDIDATE_RE)) {
    const raw = m[0].trim();
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 8 || digits.length > 15) continue;
    if (ISO_DATE_RE.test(raw) || SLASH_DATE_RE.test(raw)) continue;
    if (digits.length === 13 && PURE_13_DIGITS_RE.test(raw)) {
      const n = Number(raw);
      if (n >= 1.5e12 && n <= 2.0e12) continue;
    }
    const idx = m.index;
    const before = text.slice(Math.max(0, idx - 4), idx).replace(/\s/g, '');
    const after = text.slice(idx + m[0].length).trimStart();
    if (before.endsWith('$') || after.startsWith('$') || PESOS_AFTER_RE.test(after)) continue;
    return true;
  }
  return false;
}

function hasAddress(text) {
  if (ADDRESS_RES.some((re) => re.test(text))) return true;
  for (const m of text.matchAll(CAP_WORD_RE)) {
    if (!ADDRESS_STOPWORDS.has(m[1].toLowerCase())) return true;
  }
  return false;
}

export function getExposureWarnings(text) {
  if (typeof text !== 'string' || text === '') return [];
  const warnings = [];
  if (hasPhone(text)) warnings.push({ code: 'phone_in_text', message: PHONE_MESSAGE });
  if (hasAddress(text)) warnings.push({ code: 'exact_address', message: ADDRESS_MESSAGE });
  return warnings;
}
