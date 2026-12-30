'use strict'

const { describe, it } = require('node:test')
const assert = require('node:assert/strict')

const PHONE_MESSAGE =
  'Detectamos un posible número de teléfono en el texto. Por tu seguridad te recomendamos no escribirlo acá: quien quiera contactarte usará el botón de WhatsApp protegido. Podés publicar igual.'
const ADDRESS_MESSAGE =
  'Detectamos una posible dirección exacta (calle y altura). Te recomendamos dejar solo barrio o referencia aproximada y coordinar el punto exacto por WhatsApp. Podés publicar igual.'

describe('exposure-warnings (§10.2.5)', () => {
  let getExposureWarnings

  describe('carga del módulo ESM', () => {
    it('exporta getExposureWarnings como única función', async () => {
      const mod = await import('../../shared/exposure-warnings.mjs')
      assert.strictEqual(typeof mod.getExposureWarnings, 'function')
      const keys = Object.keys(mod)
      assert.strictEqual(keys.length, 1)
      assert.strictEqual(keys[0], 'getExposureWarnings')
      getExposureWarnings = mod.getExposureWarnings
    })
  })

  describe('Tabla A — negativos y bordes (codes: [])', () => {
    const casos = [
      '',
      null,
      undefined,
      'hace 3 horas',
      'pesa 12 kg',
      'tiene 4 meses',
      '$50000',
      '$ 150000',
      '150000 pesos',
      '2026-12-28',
      '28/12/2026',
      '1766880000000',
      'Tiene 1200',
      'Cerca 1500',
      'Se escapó por la plaza, es muy juguetón y responde al nombre de Toby',
      'Tiene un collar rojo y una mancha blanca en el pecho',
      'Estaba cerca de la esquina comiendo',
    ]

    for (const input of casos) {
      it(JSON.stringify(input), () => {
        const w = getExposureWarnings(input)
        assert.deepStrictEqual(w.map((x) => x.code), [])
        assert.strictEqual(w.length, 0)
      })
    }
  })

  describe('Tabla B — positivos simples', () => {
    const casos = [
      ['+54 9 381 555-1234', ['phone_in_text']],
      ['5493815551234', ['phone_in_text']],
      ['15 5551 2345', ['phone_in_text']],
      ['381 555-1234', ['phone_in_text']],
      ['+1 415 555 1234', ['phone_in_text']],
      ['casa 145', ['exact_address']],
      ['altura 1250', ['exact_address']],
      ['depto 4', ['exact_address']],
      ['Av. Aconquija 1450', ['exact_address']],
      ['calle San Martín 850', ['exact_address']],
      ['Sarmiento 1234', ['exact_address']],
    ]

    for (const [input, expectedCodes] of casos) {
      it(JSON.stringify(input), () => {
        const w = getExposureWarnings(input)
        assert.deepStrictEqual(w.map((x) => x.code), expectedCodes)
        for (const warning of w) {
          const expectedMessage =
            warning.code === 'phone_in_text' ? PHONE_MESSAGE : ADDRESS_MESSAGE
          assert.strictEqual(warning.message, expectedMessage)
          assert.ok(warning.message.endsWith('Podés publicar igual.'))
        }
        assert.ok(w.length <= 2)
        const codes = w.map((x) => x.code)
        assert.strictEqual(new Set(codes).size, codes.length)
      })
    }
  })

  describe('Tabla C — mixtos, deduplicación, orden, pureza', () => {
    it('mezcla teléfono + dirección: orden fijo phone primero, 1 por code', () => {
      const w = getExposureWarnings(
        'Vive en Sarmiento 1234, llamar al 381 555-1234'
      )
      assert.deepStrictEqual(w.map((x) => x.code), [
        'phone_in_text',
        'exact_address',
      ])
      assert.strictEqual(w.length, 2)
      assert.strictEqual(w[0].message, PHONE_MESSAGE)
      assert.strictEqual(w[1].message, ADDRESS_MESSAGE)
    })

    it('varios teléfonos y direcciones: 1 solo warning por code', () => {
      const w = getExposureWarnings(
        'Tel 381 555-1234 o 15 5551 2345, casa 145 o depto 4 o altura 1250'
      )
      assert.deepStrictEqual(w.map((x) => x.code), [
        'phone_in_text',
        'exact_address',
      ])
      assert.strictEqual(w.length, 2)
    })

    it('pureza: sin contaminación de lastIndex entre llamadas', async () => {
      const r1 = getExposureWarnings(null)
      assert.deepStrictEqual(r1, [])

      const r2 = getExposureWarnings('5493815551234')
      assert.deepStrictEqual(r2.map((x) => x.code), ['phone_in_text'])

      const r3 = getExposureWarnings('Av. Aconquija 1450')
      assert.deepStrictEqual(r3.map((x) => x.code), ['exact_address'])

      const r4 = getExposureWarnings('5493815551234')
      assert.deepStrictEqual(r4, r2)
    })
  })

  describe('formato de cada warning', () => {
    it('tiene code y message, message termina en Podés publicar igual', () => {
      const w = getExposureWarnings('5493815551234')
      assert.strictEqual(w.length, 1)
      assert.strictEqual(w[0].code, 'phone_in_text')
      assert.strictEqual(typeof w[0].message, 'string')
      assert.ok(w[0].message.endsWith('Podés publicar igual.'))

      const w2 = getExposureWarnings('Sarmiento 1234')
      assert.strictEqual(w2.length, 1)
      assert.strictEqual(w2[0].code, 'exact_address')
      assert.ok(w2[0].message.endsWith('Podés publicar igual.'))
    })
  })

  describe('texto original no se muta', () => {
    it('getExposureWarnings no modifica el string de entrada', () => {
      const input = 'Vivo en Sarmiento 1234, llamá al 381 555-1234'
      const before = input
      getExposureWarnings(input)
      assert.strictEqual(input, before)
    })
  })
})
