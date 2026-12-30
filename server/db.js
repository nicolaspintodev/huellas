'use strict'

const Database = require('better-sqlite3')
const path = require('path')
const fs = require('fs')

const { applySchema } = require('./schema')

function openDb(filePath) {
  fs.mkdirSync(path.dirname(filePath), { recursive: true })
  const db = new Database(filePath)
  db.pragma('journal_mode = WAL')
  db.pragma('foreign_keys = ON')
  db.pragma('busy_timeout = 5000')
  applySchema(db)
  return db
}

function closeDb(db) {
  try {
    db.close()
  } catch {
    // ignorar si ya está cerrada
  }
}

module.exports = { openDb, closeDb }
