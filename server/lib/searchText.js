'use strict'

function normalizeText(s) {
  if (s == null) return ''
  return String(s)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

function buildSearchCatalogs(db) {
  // catálogo de colores desde valores válidos del schema
  const colorLabels = {
    black: 'Negro',
    white: 'Blanco',
    brown: 'Marrón / chocolate',
    tan: 'Caramelo claro / beige',
    golden: 'Dorado',
    cream: 'Crema',
    gray: 'Gris',
    red: 'Rojizo / fuego',
  }

  const breeds = db.prepare('SELECT id, slug, name FROM breeds').all()
  const aliases = db.prepare('SELECT breed_id, alias FROM breed_aliases').all()

  const breedsBySlug = new Map()
  for (const b of breeds) {
    breedsBySlug.set(b.slug, { id: b.id, slug: b.slug, name: b.name, aliases: [] })
  }
  for (const a of aliases) {
    const entry = breedsBySlug.get(a.breed_id)
    if (entry) entry.aliases.push(a.alias)
  }

  return { colorLabels, breedsBySlug }
}

function buildSearchText({ petName, neighborhood, addressHint, description, colorSlugs, breedSlugs }, catalogos) {
  const parts = []

  const texts = [
    normalizeText(petName),
    normalizeText(neighborhood),
    normalizeText(addressHint),
    normalizeText(description),
  ]
  for (const t of texts) {
    if (t) parts.push(t)
  }

  const { colorLabels, breedsBySlug } = catalogos
  if (Array.isArray(colorSlugs)) {
    for (const slug of colorSlugs) {
      const label = colorLabels[slug]
      if (label) parts.push(normalizeText(label))
    }
  }

  if (Array.isArray(breedSlugs)) {
    for (const slug of breedSlugs) {
      const entry = breedsBySlug.get(slug)
      if (entry) {
        parts.push(normalizeText(entry.name))
        for (const alias of entry.aliases) parts.push(normalizeText(alias))
      }
    }
  }

  return parts.join(' ').slice(0, 4000)
}

module.exports = { buildSearchText, buildSearchCatalogs, normalizeText }
