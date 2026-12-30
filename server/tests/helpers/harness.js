'use strict'

const http = require('http')
const fs = require('fs')
const os = require('os')
const path = require('path')
const { openDb, closeDb } = require('../../db')
const { seedBreeds } = require('../../data/breeds-seed')
const { buildApp } = require('../../app')
const baseConfig = require('../../config')

function createHarness(options = {}) {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'huellas-test-'))
  const dataDir = path.join(root, 'data')
  const uploadsDir = path.join(root, 'uploads')
  fs.mkdirSync(uploadsDir, { recursive: true })
  const dbPath = path.join(dataDir, 'huellas.db')
  const db = openDb(dbPath)
  seedBreeds(db)

  const config = {
    ...baseConfig,
    dataDir,
    uploadsDir,
    allowNoTurnstile: true,
    turnstileSecretKey: undefined,
    ...(options.config || {}),
  }

  const app = buildApp({ db, config })
  const server = http.createServer(app)

  return new Promise((resolve, reject) => {
    server.on('error', reject)
    server.listen(0, '127.0.0.1', () => {
      const port = server.address().port
      resolve({
        base: `http://127.0.0.1:${port}`,
        port,
        db,
        config,
        uploadsDir,
        root,
        close: async () => {
          await new Promise((r) => server.close(r))
          closeDb(db)
          fs.rmSync(root, { recursive: true, force: true })
        },
      })
    })
  })
}

module.exports = { createHarness }
