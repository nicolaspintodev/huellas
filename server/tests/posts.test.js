'use strict'

const { describe, it, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert')
const { createHarness } = require('./helpers/harness')
const { request, cookieOf, createSession } = require('./helpers/client')

const PUBLIC_KEYS = [
  'id', 'kind', 'status', 'urlPath', 'petName', 'description', 'rewardText',
  'resolutionNote', 'happenedAt', 'expiresAt', 'createdAt', 'updatedAt',
  'size', 'pattern', 'coatLength', 'sex', 'ageGroup', 'collar', 'collarColor',
  'behavior', 'colors', 'breeds', 'neighborhood', 'addressHint', 'lat', 'lng',
  'radiusMeters', 'custody', 'thumbnails', 'photoCount', 'distanceBand',
]

function validPayload(overrides = {}) {
  return {
    kind: 'lost',
    petName: 'Fido',
    description: 'Perro marrón con collar rojo',
    rewardText: 'Recompensa',
    notifyEmail: 'dueno@example.com',
    contactWhatsapp: '5491123456789',
    happenedAt: Date.now() - 3600 * 1000,
    latExact: -34.6037,
    lngExact: -58.3816,
    neighborhood: 'Palermo',
    addressHint: 'Cerca de la plaza',
    size: 'medium',
    pattern: 'solid',
    coatLength: 'short',
    sex: 'male',
    ageGroup: 'adult',
    collar: 'yes',
    collarColor: 'rojo',
    behavior: 'unknown',
    breeds: ['mixed'],
    colors: { primary: 'brown', secondary: ['white'] },
    ...overrides,
  }
}

describe('posts (Etapa 2)', () => {
  let h
  let owner
  let other

  beforeEach(async () => {
    h = await createHarness()
    owner = await createSession(h.base, 'owner')
    other = await createSession(h.base, 'other')
    assert.strictEqual(owner.status, 200)
    assert.ok(owner.cookie)
  })

  afterEach(async () => {
    await h.close()
  })

  it('crea sesión anónima si falta y permite publicar', async () => {
    const res = await request(h.base, 'POST', '/api/posts', {
      json: { payload: validPayload() },
    })
    assert.strictEqual(res.status, 201)
    assert.ok(cookieOf(res.headers))
    assert.strictEqual(res.body.post.isOwner, true)
  })

  it('valida campos obligatorios por kind', async () => {
    const sinWhatsapp = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload({ contactWhatsapp: null }) },
    })
    assert.strictEqual(sinWhatsapp.status, 400)
    assert.strictEqual(sinWhatsapp.body.error.code, 'VALIDATION_ERROR')
    assert.ok(sinWhatsapp.body.error.fields.contactWhatsapp)

    const foundSinCustody = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload({ kind: 'found', custody: null }) },
    })
    assert.strictEqual(foundSinCustody.status, 400)
    assert.ok(foundSinCustody.body.error.fields.custody)

    const seenViejo = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: {
        payload: validPayload({
          kind: 'seen',
          happenedAt: Date.now() - 20 * 86400 * 1000,
        }),
      },
    })
    assert.strictEqual(seenViejo.status, 400)
    assert.ok(seenViejo.body.error.fields.happenedAt)
  })

  it('normaliza silenciosamente campos no aplicables por kind', async () => {
    const res = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: {
        payload: validPayload({
          kind: 'found',
          custody: 'with_me',
          petName: 'NoDebeGuardarse',
          rewardText: 'NoDebeGuardarse',
          notifyEmail: 'no@example.com',
          behavior: 'calm',
        }),
      },
    })
    assert.strictEqual(res.status, 201)
    const p = res.body.post
    assert.strictEqual(p.kind, 'found')
    assert.strictEqual(p.petName, null)
    assert.strictEqual(p.rewardText, null)
    assert.strictEqual(p.custody, 'with_me')
    assert.strictEqual(p.behavior, 'calm')
    assert.strictEqual(p.owner.notifyEmail, null)
    assert.strictEqual(p.urlPath, '/reporte/' + p.id)
  })

  it('no filtra datos privados en listado ni detalle público (31/33/34 claves)', async () => {
    const created = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload() },
    })
    assert.strictEqual(created.status, 201)
    const id = created.body.post.id
    assert.strictEqual(created.body.post.owner.contactWhatsapp, '5491123456789')
    assert.deepStrictEqual(Object.keys(created.body.post).sort(),
      [...PUBLIC_KEYS, 'isOwner', 'owner', 'photos'].sort())

    const list = await request(h.base, 'GET', '/api/posts')
    assert.strictEqual(list.status, 200)
    const item = list.body.items.find((p) => p.id === id)
    assert.ok(item)
    assert.deepStrictEqual(Object.keys(item).sort(), [...PUBLIC_KEYS].sort())
    assert.ok(!('contactWhatsapp' in item))
    assert.ok(!('notifyEmail' in item))
    assert.ok(!('searchText' in item))
    assert.ok(!('photos' in item))
    assert.ok(!('isOwner' in item))
    assert.ok(!('owner' in item))

    const detailAnon = await request(h.base, 'GET', `/api/posts/${id}`)
    assert.strictEqual(detailAnon.status, 200)
    assert.deepStrictEqual(Object.keys(detailAnon.body).sort(),
      [...PUBLIC_KEYS, 'isOwner', 'photos'].sort())
    assert.strictEqual(detailAnon.body.isOwner, false)
    assert.ok(!('contactWhatsapp' in detailAnon.body))
    assert.ok(!('owner' in detailAnon.body))

    const detailOther = await request(h.base, 'GET', `/api/posts/${id}`, {
      cookie: other.cookie,
    })
    assert.strictEqual(detailOther.status, 200)
    assert.strictEqual(detailOther.body.isOwner, false)
    assert.ok(!('owner' in detailOther.body))

    const raw = h.db.prepare('SELECT search_text, notify_email, contact_whatsapp FROM posts WHERE id = ?').get(id)
    assert.ok(!JSON.stringify(list.body).includes(raw.search_text))
    assert.ok(!JSON.stringify(detailAnon.body).includes(raw.notify_email))
    assert.ok(!JSON.stringify(detailAnon.body).includes(raw.contact_whatsapp))
  })

  it('calcula distanceBand en metros y acepta filtro color', async () => {
    await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload() },
    })
    const geo = await request(h.base, 'GET',
      '/api/posts?lat=-34.6037&lng=-58.3816&radiusKm=6&sort=distance&color=brown')
    assert.strictEqual(geo.status, 200)
    assert.ok(geo.body.items.length >= 1)
    assert.strictEqual(geo.body.items[0].distanceBand, 'lt_500m')
  })

  it('revela contacto por WhatsApp sin exponerlo en el listado', async () => {
    const created = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload() },
    })
    const id = created.body.post.id

    const self = await request(h.base, 'POST', `/api/posts/${id}/contact`, {
      cookie: owner.cookie,
      json: {},
    })
    assert.strictEqual(self.status, 403)
    assert.strictEqual(self.body.error.code, 'FORBIDDEN')

    const anon = await request(h.base, 'POST', `/api/posts/${id}/contact`, {
      json: {},
    })
    assert.strictEqual(anon.status, 200)
    assert.match(anon.body.whatsappUrl, /^https:\/\/wa\.me\/5491123456789\?text=/)
    assert.strictEqual(anon.headers['cache-control'], 'no-store')
    assert.ok(anon.headers['set-cookie'])
  })

  it('protege alertas y baja con sesión', async () => {
    const created = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload() },
    })
    const id = created.body.post.id

    const sinSesion = await request(h.base, 'POST', `/api/posts/${id}/alerts`, {
      json: { email: 'lector@example.com', minScore: 70 },
    })
    assert.strictEqual(sinSesion.status, 401)
    assert.strictEqual(sinSesion.body.error.code, 'AUTH_REQUIRED')

    const conSesion = await request(h.base, 'POST', `/api/posts/${id}/alerts`, {
      cookie: other.cookie,
      json: { email: 'lector@example.com', minScore: 70 },
    })
    assert.strictEqual(conSesion.status, 200)
    assert.strictEqual(conSesion.body.ok, true)

    const baja = await request(h.base, 'POST', '/api/posts/unsubscribe', {
      json: { token: h.db.prepare('SELECT unsubscribe_token FROM alerts LIMIT 1').get().unsubscribe_token },
    })
    assert.strictEqual(baja.status, 200)
    assert.strictEqual(baja.body.ok, true)
  })

  it('PATCH y DELETE exigen propiedad y gestionan transiciones de estado', async () => {
    const created = await request(h.base, 'POST', '/api/posts', {
      cookie: owner.cookie,
      json: { payload: validPayload() },
    })
    const id = created.body.post.id

    const patchAjeno = await request(h.base, 'PATCH', `/api/posts/${id}`, {
      cookie: other.cookie,
      json: {},
    })
    assert.strictEqual(patchAjeno.status, 403)
    assert.strictEqual(patchAjeno.body.error.code, 'FORBIDDEN')

    const patchVacio = await request(h.base, 'PATCH', `/api/posts/${id}`, {
      cookie: owner.cookie,
      json: {},
    })
    assert.strictEqual(patchVacio.status, 200)

    const resolve = await request(h.base, 'PATCH', `/api/posts/${id}`, {
      cookie: owner.cookie,
      json: { action: 'resolve', resolutionNote: 'Apareció' },
    })
    assert.strictEqual(resolve.status, 200)
    assert.strictEqual(resolve.body.post.status, 'resolved')
    assert.strictEqual(resolve.body.post.resolutionNote, 'Apareció')

    const reopen = await request(h.base, 'PATCH', `/api/posts/${id}`, {
      cookie: owner.cookie,
      json: { action: 'reopen' },
    })
    assert.strictEqual(reopen.status, 200)
    assert.strictEqual(reopen.body.post.status, 'active')

    const pause = await request(h.base, 'PATCH', `/api/posts/${id}`, {
      cookie: owner.cookie,
      json: { action: 'pause' },
    })
    assert.strictEqual(pause.status, 200)
    const hidden = await request(h.base, 'GET', `/api/posts/${id}`)
    assert.strictEqual(hidden.status, 404)

    const activate = await request(h.base, 'PATCH', `/api/posts/${id}`, {
      cookie: owner.cookie,
      json: { action: 'activate' },
    })
    assert.strictEqual(activate.status, 200)
    assert.strictEqual(activate.body.post.status, 'active')

    const deleteAjeno = await request(h.base, 'DELETE', `/api/posts/${id}`, {
      cookie: other.cookie,
    })
    assert.strictEqual(deleteAjeno.status, 403)

    const deleteOwner = await request(h.base, 'DELETE', `/api/posts/${id}`, {
      cookie: owner.cookie,
    })
    assert.strictEqual(deleteOwner.status, 200)
    assert.strictEqual(deleteOwner.body.ok, true)
    const gone = await request(h.base, 'GET', `/api/posts/${id}`)
    assert.strictEqual(gone.status, 404)
  })
})
