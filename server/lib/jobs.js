'use strict'

let isRunning = false

function runExpirationSweep(db) {
  if (isRunning) return Promise.resolve()
  isRunning = true

  const now = Date.now()
  const stmt = db.prepare(
    "UPDATE posts SET status = 'expired', updated_at = ? WHERE status = 'active' AND expires_at <= ?"
  )
  const info = stmt.run(now, now)

  isRunning = false
  return Promise.resolve({ expired: info.changes })
}

function startExpirationSweep(db, intervalMs = 15 * 60 * 1000) {
  runExpirationSweep(db)

  const timer = setInterval(() => {
    runExpirationSweep(db)
  }, intervalMs)
  timer.unref()

  return timer
}

function cleanupExpiredSessions(db) {
  const now = Date.now()
  const stmt = db.prepare('DELETE FROM sessions WHERE expires_at <= ?')
  return stmt.run(now)
}

function startSessionCleanup(db, intervalMs = 60 * 60 * 1000) {
  cleanupExpiredSessions(db)

  const timer = setInterval(() => {
    cleanupExpiredSessions(db)
  }, intervalMs)
  timer.unref()

  return timer
}

module.exports = {
  runExpirationSweep,
  startExpirationSweep,
  cleanupExpiredSessions,
  startSessionCleanup,
  get isRunning() {
    return isRunning
  },
}
