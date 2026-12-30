'use strict'

const http = require('http')
const path = require('path')
const fs = require('fs')

const config = require('./config')
const { openDb, closeDb } = require('./db')
const { seedBreeds } = require('./data/breeds-seed')
const { buildApp } = require('./app')

const db = openDb(path.join(config.dataDir, 'huellas.db'))

// Seed idempotente de razas
seedBreeds(db)

const app = buildApp({ db, config })

const server = http.createServer(app)

function shutdown(signal) {
  return () => {
    console.log(`Recibido ${signal}, cerrando servidor...`)
    server.close(() => {
      console.log('Servidor HTTP cerrado.')
      closeDb(db)
      console.log('Base de datos cerrada.')
      process.exit(0)
    })
  }
}

process.on('SIGINT', shutdown('SIGINT'))
process.on('SIGTERM', shutdown('SIGTERM'))

const port = config.port
const host = config.host

server.listen(port, host, () => {
  console.log(`Huellas server escuchando en http://${host}:${port} (${config.nodeEnv})`)
})

// Manejo de errores no capturados
process.on('uncaughtException', (err) => {
  console.error('uncaughtException:', err)
  process.exit(1)
})
process.on('unhandledRejection', (reason) => {
  console.error('unhandledRejection:', reason)
  process.exit(1)
})
