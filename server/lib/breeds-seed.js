'use strict'

const BREEDS = [
  { slug: 'mixed', name: 'Mestizo / pichicho', aliases: ['mestizo', 'pichicho', 'perro sin raza', 'callejero'] },
  { slug: 'pastor_aleman', name: 'Pastor alemán / ovejero alemán', aliases: ['pastor aleman', 'oviedo aleman', 'pastor'] },
  { slug: 'caniche', name: 'Caniche / poodle', aliases: ['poodle', 'caniche toy', 'caniche miniatura'] },
  { slug: 'teckel', name: 'Teckel / salchicha', aliases: ['dachshund', 'salchicha'] },
  { slug: 'chihuahua', name: 'Chihuahueño', aliases: ['chihuahua', 'chi'] },
  { slug: 'labrador', name: 'Labrador retriever', aliases: ['labrador', 'lab'] },
  { slug: 'golden_retriever', name: 'Golden retriever', aliases: ['golden', 'golden retriever'] },
  { slug: 'pitbull', name: 'Pitbull / pit bull', aliases: ['pit bull', 'pitbull', 'american pit bull'] },
  { slug: 'rottweiler', name: 'Rottweiler', aliases: ['rottweiler', 'rott'] },
  { slug: 'bulldog_frances', name: 'Bulldog francés', aliases: ['bulldog frances', 'frances', 'french bulldog'] },
  { slug: 'bulldog_ingles', name: 'Bulldog inglés', aliases: ['bulldog ingles', 'ingles', 'english bulldog'] },
  { slug: 'border_collie', name: 'Border collie', aliases: ['border', 'collie'] },
  { slug: 'boxer', name: 'Boxeador / boxer', aliases: ['boxer', 'boxeador'] },
  { slug: 'beagle', name: 'Beagle', aliases: ['beagle'] },
  { slug: 'shihtzu', name: 'Shih tzu', aliases: ['shih tzu', 'shitzu'] },
  { slug: 'maltes', name: 'Maltés / maltes', aliases: ['maltes', 'maltese', 'bichon maltes'] },
  { slug: 'yorkshire', name: 'Yorkshire / yorkie', aliases: ['yorkie', 'yorkshire terrier'] },
  { slug: 'pug', name: 'Pug / carlino', aliases: ['carlino', 'pug'] },
  { slug: 'husky', name: 'Husky siberiano', aliases: ['husky', 'siberiano', 'siberian husky'] },
  { slug: 'doberman', name: 'Doberman', aliases: ['doberman', 'dobie'] },
  { slug: 'cocker', name: 'Cocker spaniel', aliases: ['cocker', 'spaniel'] },
  { slug: 'schnauzer', name: 'Schnauzer', aliases: ['schnauzer', 'schnauzer estandar'] },
  { slug: 'pomerania', name: 'Pomerania / pomeranian', aliases: ['pomeranian', 'pom', 'spitz enano'] },
  { slug: 'bichon_frise', name: 'Bichón frisé', aliases: ['bichon', 'bichon frise', 'bichon habanero'] },
  { slug: 'fox_terrier', name: 'Fox terrier', aliases: ['fox terrier', 'terrier'] },
  { slug: 'jack_russell', name: 'Jack russell', aliases: ['jack russell terrier', 'jrt'] },
  { slug: 'bull_terrier', name: 'Bull terrier', aliases: ['bull terrier'] },
  { slug: 'staffy', name: 'Staffy / staffordshire', aliases: ['staffordshire', 'staffy', 'american staffordshire'] },
  { slug: 'dogo_argentino', name: 'Dogo argentino', aliases: ['dogo', 'dogo argentino'] },
  { slug: 'gran_danes', name: 'Gran danés', aliases: ['gran dane', 'gran danes', 'great dane'] },
  { slug: 'san_bernardo', name: 'San bernardo', aliases: ['san bernardo', 'st bernard'] },
  { slug: 'pastor_belga', name: 'Pastor belga', aliases: ['belga', 'malinois', 'pastor belga malinois'] },
  { slug: 'pastor_australiano', name: 'Pastor australiano', aliases: ['australiano', 'aussie'] },
  { slug: 'corgi', name: 'Corgi', aliases: ['corgi', 'welsh corgi'] },
  { slug: 'samoyedo', name: 'Samoyedo', aliases: ['samoyedo', 'samoyed'] },
  { slug: 'chow_chow', name: 'Chow chow', aliases: ['chow', 'chow chow'] },
  { slug: 'shar_pei', name: 'Shar pei', aliases: ['shar pei', 'sharpei'] },
  { slug: 'basset', name: 'Basset / basset hound', aliases: ['basset', 'basset hound'] },
  { slug: 'galgo', name: 'Galgo', aliases: ['galgo', 'greyhound'] },
  { slug: 'pequines', name: 'Pequinés / pekingese', aliases: ['pequines', 'pekingese', 'pekinés'] },
  { slug: 'schnauzer_miniatura', name: 'Schnauzer miniatura', aliases: ['schnauzer mini', 'mini schnauzer'] },
  { slug: 'caniche_toy', name: 'Caniche toy', aliases: ['toy', 'caniche toy'] },
  { slug: 'boston_terrier', name: 'Boston terrier', aliases: ['boston', 'boston terrier'] },
  { slug: 'akita', name: 'Akita', aliases: ['akita', 'akita inu'] },
  { slug: 'bullmastiff', name: 'Bullmastiff', aliases: ['bullmastiff', 'bull mastiff'] },
  { slug: 'cane_corso', name: 'Cane corso', aliases: ['cane corso', 'corso'] },
  { slug: 'dogo_de_burdeos', name: 'Dogo de burdeos', aliases: ['burdeos', 'dogo de burdeos'] },
  { slug: 'fila_brasileiro', name: 'Fila brasileiro', aliases: ['fila', 'fila brasileiro'] },
  { slug: 'komondor', name: 'Komondor', aliases: ['komondor'] },
  { slug: 'kuvasz', name: 'Kuvasz', aliases: ['kuvasz'] },
  { slug: 'mastin_espanol', name: 'Mastín español', aliases: ['mastin', 'mastin espanol'] },
  { slug: 'mastin_tibetano', name: 'Mastín tibetano', aliases: ['mastin tibetano', 'tibetan mastiff'] },
  { slug: 'newfoundland', name: 'Newfoundland', aliases: ['newfie', 'terra nova'] },
  { slug: 'san_bernardo_pelo_largo', name: 'San bernardo pelo largo', aliases: [] },
  { slug: 'samoieda', name: 'Samoieda', aliases: ['samoyedo'] },
  { slug: 'terranova', name: 'Terranova', aliases: ['newfoundland', 'newfie'] },
]

function normalizeDiacriticsLocal(s) {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
}

function seedBreeds(db) {
  const insertBreed = db.prepare(
    'INSERT OR IGNORE INTO breeds (slug, name, name_norm) VALUES (?, ?, ?)'
  )
  const insertAlias = db.prepare(
    'INSERT OR IGNORE INTO breed_aliases (breed_id, alias, alias_norm) VALUES (?, ?, ?)'
  )

  const tx = db.transaction(() => {
    for (const b of BREEDS) {
      const info = insertBreed.run(b.slug, b.name, normalizeDiacriticsLocal(b.name))
      const breedId = info.lastInsertRowid
      const existing = breedId
        ? breedId
        : db.prepare('SELECT id FROM breeds WHERE slug = ?').get(b.slug).id
      for (const alias of b.aliases) {
        insertAlias.run(existing, alias, normalizeDiacriticsLocal(alias))
      }
    }
  })

  tx()
}

module.exports = { seedBreeds, BREEDS }
