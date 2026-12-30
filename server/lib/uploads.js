'use strict'

const fs = require('fs')
const path = require('path')
const crypto = require('crypto')
const multer = require('multer')
const sharp = require('sharp')
const { BusinessError } = require('./errors')

sharp.cache(false)
sharp.concurrency(2)

const ALLOWED_MIMES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
])

const MAX_FILE_SIZE = 12 * 1024 * 1024
const MAX_FILES = 4

const INVALID_IMAGE_MSG = 'No pudimos procesar una de las fotos. Probá subirla en formato JPG, PNG o WebP.'
const PHOTO_LIMIT_MSG = 'Podés subir hasta 4 fotos por publicación.'

function isWithinUploadsDir(uploadsDir, filePath) {
  const uploadsAbs = path.resolve(uploadsDir)
  const targetAbs = path.resolve(filePath)
  const rel = path.relative(uploadsAbs, targetAbs)
  return rel !== '' && !rel.startsWith('..') && !path.isAbsolute(rel)
}

function generateHex() {
  return crypto.randomBytes(8).toString('hex')
}

function multerInstance(uploadsDir) {
  const storage = multer.memoryStorage()
  return multer({
    storage,
    limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
    fileFilter: (req, file, cb) => {
      if (ALLOWED_MIMES.has(file.mimetype)) {
        cb(null, true)
      } else {
        cb(new BusinessError(400, 'INVALID_IMAGE', INVALID_IMAGE_MSG, { photos: INVALID_IMAGE_MSG }))
      }
    },
  }).array('photos', MAX_FILES)
}

function preparePhotoBuffers(files, uploadsDir, stagedTmpPaths) {
  const prepared = []
  for (const file of files) {
    const hex = generateHex()
    const tmpFull = path.join(uploadsDir, 'tmp-' + hex + '.full.tmp')
    const tmpThumb = path.join(uploadsDir, 'tmp-' + hex + '.thumb.tmp')

    stagedTmpPaths.push(tmpFull)
    stagedTmpPaths.push(tmpThumb)

    const fullPromise = sharp(file.buffer)
      .rotate()
      .resize({ width: 1400, height: 1400, fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 80 })
      .toFile(tmpFull)
      .then(() => tmpFull)

    const thumbPromise = sharp(file.buffer)
      .rotate()
      .resize(400, 400, { fit: 'cover', position: 'attention' })
      .webp({ quality: 78 })
      .toFile(tmpThumb)
      .then(() => tmpThumb)

    prepared.push({ hex, tmpFull, tmpThumb, fullPromise, thumbPromise })
  }
  return prepared
}

async function commitPhotos(prepared, postId, uploadsDir, db, now, stagedTmpPaths, committedPaths, startPosition = 0) {
  const results = []
  for (let i = 0; i < prepared.length; i++) {
    const p = prepared[i]
    const fullFilename = 'p' + postId + '-' + p.hex + '.webp'
    const thumbFilename = 'p' + postId + '-' + p.hex + '_thumb.webp'
    const fullPath = path.join(uploadsDir, fullFilename)
    const thumbPath = path.join(uploadsDir, thumbFilename)

    if (!isWithinUploadsDir(uploadsDir, fullPath) || !isWithinUploadsDir(uploadsDir, thumbPath)) {
      throw new BusinessError(400, 'INVALID_IMAGE', INVALID_IMAGE_MSG, { photos: INVALID_IMAGE_MSG })
    }

    const insert = db.prepare(
      'INSERT INTO post_photos (post_id, filename, thumb_filename, position, created_at) VALUES (?, ?, ?, ?, ?)'
    )
    insert.run(postId, fullFilename, thumbFilename, startPosition + i, now)

    fs.renameSync(p.tmpFull, fullPath)
    committedPaths.push(fullPath)

    fs.renameSync(p.tmpThumb, thumbPath)
    committedPaths.push(thumbPath)

    results.push({ hex: p.hex, fullFilename, thumbFilename, position: startPosition + i })
  }

  return results
}

function cleanupPaths(paths) {
  for (const p of paths) {
    try {
      fs.rmSync(p, { force: true })
    } catch {
      // ignorar
    }
  }
}

function deletePostFiles(files, uploadsDir) {
  for (const f of files) {
    const filename = typeof f === 'string' ? f : f.filename
    const thumbFilename = typeof f === 'string' ? f : f.thumb_filename
    if (!filename || !thumbFilename) continue
    const fullPath = path.join(uploadsDir, filename)
    const thumbPath = path.join(uploadsDir, thumbFilename)
    if (!isWithinUploadsDir(uploadsDir, fullPath) || !isWithinUploadsDir(uploadsDir, thumbPath)) continue
    try { fs.rmSync(fullPath, { force: true }) } catch {}
    try { fs.rmSync(thumbPath, { force: true }) } catch {}
  }
}

module.exports = {
  multerInstance,
  preparePhotoBuffers,
  commitPhotos,
  cleanupPaths,
  deletePostFiles,
  generateHex,
  INVALID_IMAGE_MSG,
  PHOTO_LIMIT_MSG,
}
