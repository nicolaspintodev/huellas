'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert')
const { normalizePhone, isValidStoredPhone, formatPhonePreview } = require('../lib/phone')

describe('normalizePhone (§5.3)', () => {
  const casosValidos = [
    ['3815551234', '5493815551234'],
    ['03815551234', '5493815551234'],
    ['381 555 1234', '5493815551234'],
    ['381 15 5551234', '5493815551234'],
    ['+54 9 381 555 1234', '5493815551234'],
    ['5493815551234', '5493815551234'],
    ['005493815551234', '5493815551234'],
    ['+1 415 555 1234', '14155551234'],
    ['+34 612 345 678', '34612345678'],
  ]

  for (const [entrada, esperado] of casosValidos) {
    it(`${entrada} -> ${esperado}`, () => {
      assert.strictEqual(normalizePhone(entrada), esperado)
    })
  }

  it('rechaza letras', () => {
    assert.strictEqual(normalizePhone('381llama'), null)
  })

  it('rechaza vacío', () => {
    assert.strictEqual(normalizePhone(''), null)
    assert.strictEqual(normalizePhone('   '), null)
  })

  it('rechaza muy corto', () => {
    assert.strictEqual(normalizePhone('12345'), null)
  })

  it('rechaza internacional sin + y largo <11', () => {
    assert.strictEqual(normalizePhone('+1 234'), null)
  })

  it('rechaza internacional sin + (cae al camino AR)', () => {
    assert.strictEqual(normalizePhone('14155551234'), null)
  })

  it('rechaza segundo + en medio', () => {
    assert.strictEqual(normalizePhone('+54+9 381 555 1234'), null)
  })

  it('isValidStoredPhone acepta 11-15 dígitos', () => {
    assert.strictEqual(isValidStoredPhone('5493815551234'), true)
    assert.strictEqual(isValidStoredPhone('14155551234'), true)
    assert.strictEqual(isValidStoredPhone('123'), false)
    assert.strictEqual(isValidStoredPhone(null), false)
  })

  it('formatPhonePreview da formato legible AR', () => {
    assert.strictEqual(
      formatPhonePreview('5493815551234'),
      '549 381 555 1234'
    )
  })
})
