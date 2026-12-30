'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert')
const {
  haversineKm,
  bboxAround,
  publicOffset,
  distanceBand,
} = require('../lib/geo')

describe('haversineKm', () => {
  it('misma coordenada = 0 km', () => {
    assert.strictEqual(haversineKm(-26.8084, -65.2176, -26.8084, -65.2176), 0)
  })

  it('Tucumán a Buenos Aires ~1100 km', () => {
    const d = haversineKm(-26.8084, -65.2176, -34.6037, -58.3816)
    assert.ok(d > 1000 && d < 1200, `esperado ~1100, obtuvo ${d}`)
  })
})

describe('bboxAround', () => {
  it('devuelve [minLat, maxLat, minLng, maxLng]', () => {
    const [minLat, maxLat, minLng, maxLng] = bboxAround(-26.8084, -65.2176, 5)
    assert.ok(minLat < -26.8084)
    assert.ok(maxLat > -26.8084)
    assert.ok(minLng < -65.2176)
    assert.ok(maxLng > -65.2176)
  })
})

describe('publicOffset', () => {
  it('desplaza entre 170 y 230 m', () => {
    const r = publicOffset(-26.8084, -65.2176, 123)
    const dKm = haversineKm(-26.8084, -65.2176, r.latPublic, r.lngPublic)
    const dM = dKm * 1000
    assert.ok(dM >= 170 && dM <= 230, `offset ${dM}m fuera de [170,230]`)
  })

  it('es determinista para el mismo postId', () => {
    const a = publicOffset(-26.8084, -65.2176, 42)
    const b = publicOffset(-26.8084, -65.2176, 42)
    assert.strictEqual(a.latPublic, b.latPublic)
    assert.strictEqual(a.lngPublic, b.lngPublic)
  })

  it('diferente postId da diferente offset', () => {
    const a = publicOffset(-26.8084, -65.2176, 1)
    const b = publicOffset(-26.8084, -65.2176, 2)
    assert.ok(a.latPublic !== b.latPublic || a.lngPublic !== b.lngPublic)
  })

  it('radio_meters siempre 250', () => {
    assert.strictEqual(publicOffset(-26.8084, -65.2176, 1).radiusMeters, 250)
  })
})

describe('distanceBand', () => {
  it('clasifica distancias', () => {
    assert.strictEqual(distanceBand(100), 'lt_500m')
    assert.strictEqual(distanceBand(499), 'lt_500m')
    assert.strictEqual(distanceBand(500), '500m_1km')
    assert.strictEqual(distanceBand(999), '500m_1km')
    assert.strictEqual(distanceBand(1000), '1_3km')
    assert.strictEqual(distanceBand(2999), '1_3km')
    assert.strictEqual(distanceBand(3000), '3_6km')
    assert.strictEqual(distanceBand(5999), '3_6km')
    assert.strictEqual(distanceBand(6000), 'gt_6km')
    assert.strictEqual(distanceBand(null), null)
    assert.strictEqual(distanceBand(undefined), null)
  })
})
