'use strict'

const { describe, it, beforeEach, afterEach } = require('node:test')
const assert = require('node:assert')
const fs = require('node:fs')
const path = require('node:path')
const sharp = require('sharp')
const { createHarness } = require('./helpers/harness')
const { request, sendForm, createSession } = require('./helpers/client')

const LAT = -34.6037
const LNG = -58.3816

function validPayload(overrides = {}) {
  return {
    kind: 'lost',
    petName: 'Fido',
    contactWhatsapp: '5491123456789',
    happenedAt: Date.now() - 3600 * 1000,
    latExact: LAT,
    lngExact: LNG,
    breeds: ['mixed'],
    colors: { primary: 'brown', secondary: [] },
    ...overrides,
  }
}

async function jpegWithExif() {
  return sharp({
    create: { width: 40, height: 20, channels: 3, background: '#c04020' },
  })
    .withMetadata({ orientation: 6 })
    .jpeg()
    .toBuffer()
}

async function pngBuffer() {
  return sharp({
    create: { width: 30, height: 30, channels: 4, background: '#2040c0' },
  })
    .png()
    .toBuffer()
}

function formWith(payload, files = []) {
  const form = new FormData()
  if (payload !== null) form.append('payload', JSON.stringify(payload))
  for (const f of files) {
    form.append('photos', new Blob([f.buffer], { type: f.mime }), f.name)
  }
  return form
}

function tmpFiles(uploadsDir) {
  return fs.readdirSync(uploadsDir).filter((name) => name.startsWith('tmp-'))
}

describe('uploads (Etapa 2)', () => {
  let h
  let owner
  let other

  beforeEach(async () => {
    h = await createHarness()
    owner = await createSession(h.base, 'upload-owner')
    other = await createSession(h.base, 'upload-other')
  })

  afterEach(async () => {
    await h.close()
  })

  it('convierte fotos a WebP sin EXIF y sirve miniaturas', async () => {
    const jpeg = await jpegWithExif()
    const png = await pngBuffer()
    const res = await sendForm(
      h.base,
      'POST',
      '/api/posts',
      formWith(validPayload(), [
        { buffer: jpeg, mime: 'image/jpeg', name: 'f1.jpg' },
        { buffer: png, mime: 'image/png', name: 'f2.png' },
      ]),
      { cookie: owner.cookie }
    )
    assert.strictEqual(res.status, 201)
    const post = res.body.post
    assert.strictEqual(post.photoCount, 2)
    assert.strictEqual(post.photos.length, 2)
    assert.strictEqual(post.thumbnails.length, 2)
    assert.deepStrictEqual(
      h.db.prepare('SELECT position FROM post_photos WHERE post_id = ? ORDER BY position ASC').all(post.id).map((r) => r.position),
      [0, 1]
    )

    for (const photo of post.photos) {
      const fullPath = path.join(h.uploadsDir, photo.url.replace('/uploads/', ''))
      const thumbPath = path.join(h.uploadsDir, photo.thumbUrl.replace('/uploads/', ''))
      assert.ok(fs.existsSync(fullPath))
      assert.ok(fs.existsSync(thumbPath))
      const meta = await sharp(fullPath).metadata()
      assert.strictEqual(meta.format, 'webp')
      assert.ok(!meta.exif)
      assert.ok(!meta.orientation || meta.orientation === 1)
      const thumbMeta = await sharp(thumbPath).metadata()
      assert.strictEqual(thumbMeta.format, 'webp')
      assert.ok(thumbMeta.width <= 400 && thumbMeta.height <= 400)
    }

    const served = await request(h.base, 'GET', post.photos[0].url)
    assert.strictEqual(served.status, 200)
    assert.match(served.headers['content-type'] || '', /image\/webp/)
    assert.deepStrictEqual(tmpFiles(h.uploadsDir), [])
  })

  it('rechaza MIME inválido y archivo corrupto sin dejar temporales', async () => {
    const badMime = await sendForm(
      h.base,
      'POST',
      '/api/posts',
      formWith(validPayload(), [
        { buffer: Buffer.from('hola'), mime: 'text/plain', name: 'nota.txt' },
      ]),
      { cookie: owner.cookie }
    )
    assert.strictEqual(badMime.status, 400)
    assert.strictEqual(badMime.body.error.code, 'INVALID_IMAGE')
    assert.deepStrictEqual(tmpFiles(h.uploadsDir), [])

    const corrupt = await sendForm(
      h.base,
      'POST',
      '/api/posts',
      formWith(validPayload(), [
        { buffer: Buffer.from('no-es-una-imagen'), mime: 'image/jpeg', name: 'roto.jpg' },
      ]),
      { cookie: owner.cookie }
    )
    assert.ok(corrupt.status >= 400)
    assert.deepStrictEqual(tmpFiles(h.uploadsDir), [])
  })

  it('limita a 4 fotos por publicación', async () => {
    const png = await pngBuffer()
    const files = [0, 1, 2, 3].map((i) => ({
      buffer: png,
      mime: 'image/png',
      name: `img${i}.png`,
    }))
    const created = await sendForm(
      h.base,
      'POST',
      '/api/posts',
      formWith(validPayload(), files),
      { cookie: owner.cookie }
    )
    assert.strictEqual(created.status, 201)
    const id = created.body.post.id

    const extra = await sendForm(
      h.base,
      'POST',
      `/api/posts/${id}/photos`,
      formWith(null, [{ buffer: png, mime: 'image/png', name: 'extra.png' }]),
      { cookie: owner.cookie }
    )
    assert.strictEqual(extra.status, 400)
    assert.strictEqual(extra.body.error.code, 'PHOTO_LIMIT_REACHED')
    assert.deepStrictEqual(tmpFiles(h.uploadsDir), [])
  })

  it('agrega, reordena y borra fotos con control de propiedad', async () => {
    const png = await pngBuffer()
    const created = await sendForm(
      h.base,
      'POST',
      '/api/posts',
      formWith(validPayload(), [{ buffer: png, mime: 'image/png', name: 'a.png' }]),
      { cookie: owner.cookie }
    )
    assert.strictEqual(created.status, 201)
    const id = created.body.post.id
    const first = created.body.post.photos[0]

    const ajeno = await sendForm(
      h.base,
      'POST',
      `/api/posts/${id}/photos`,
      formWith(null, [{ buffer: png, mime: 'image/png', name: 'b.png' }]),
      { cookie: other.cookie }
    )
    assert.strictEqual(ajeno.status, 403)

    const sinArchivos = await sendForm(h.base, 'POST', `/api/posts/${id}/photos`, formWith(null), {
      cookie: owner.cookie,
    })
    assert.strictEqual(sinArchivos.status, 400)
    assert.strictEqual(sinArchivos.body.error.fields.photos, 'Adjuntá al menos una foto.')

    const added = await sendForm(
      h.base,
      'POST',
      `/api/posts/${id}/photos`,
      formWith(null, [{ buffer: png, mime: 'image/png', name: 'b.png' }]),
      { cookie: owner.cookie }
    )
    assert.strictEqual(added.status, 200)
    assert.strictEqual(added.body.photos.length, 2)
    assert.deepStrictEqual(
      h.db.prepare('SELECT position FROM post_photos WHERE post_id = ? ORDER BY position ASC').all(id).map((r) => r.position),
      [0, 1]
    )

    const deleteAjena = await request(
      h.base,
      'DELETE',
      `/api/posts/${id}/photos/${first.id}`,
      { cookie: other.cookie }
    )
    assert.strictEqual(deleteAjena.status, 403)

    const deleted = await request(
      h.base,
      'DELETE',
      `/api/posts/${id}/photos/${first.id}`,
      { cookie: owner.cookie }
    )
    assert.strictEqual(deleted.status, 200)
    assert.strictEqual(deleted.body.photos.length, 1)
    assert.strictEqual(deleted.body.photos[0].id, added.body.photos[1].id)
    assert.deepStrictEqual(
      h.db.prepare('SELECT position FROM post_photos WHERE post_id = ? ORDER BY position ASC').all(id).map((r) => r.position),
      [0]
    )
    assert.ok(!fs.existsSync(path.join(h.uploadsDir, first.url.replace('/uploads/', ''))))
    assert.ok(!fs.existsSync(path.join(h.uploadsDir, first.thumbUrl.replace('/uploads/', ''))))

    const removed = await request(h.base, 'DELETE', `/api/posts/${id}`, {
      cookie: owner.cookie,
    })
    assert.strictEqual(removed.status, 200)
    assert.ok(!fs.existsSync(path.join(h.uploadsDir, added.body.photos[1].url.replace('/uploads/', ''))))
  })
})
