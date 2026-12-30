'use strict'

const { distanceBand } = require('./geo')

function toPhotoRef(row) {
  return {
    id: row.id,
    url: '/uploads/' + row.filename,
    thumbUrl: '/uploads/' + row.thumb_filename,
  }
}

function toPostPublic(row, extras = {}) {
  const colorRows = extras.colorRows || []
  const breedRows = extras.breedRows || []
  const photoRows = extras.photoRows || []
  const distanceMeters = extras.distanceMeters != null ? extras.distanceMeters : null

  const primaryRow = colorRows.find((r) => r.is_primary === 1)
  const secondary = colorRows
    .filter((r) => r.is_primary === 0)
    .map((r) => r.color)
    .sort()

  const photosSorted = [...photoRows].sort((a, b) => a.position - b.position)

  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    urlPath: row.kind === 'lost' ? '/aviso/' + row.id : '/reporte/' + row.id,
    petName: row.pet_name ?? null,
    description: row.description ?? null,
    rewardText: row.reward_text ?? null,
    resolutionNote: row.resolution_note ?? null,
    happenedAt: row.happened_at,
    expiresAt: row.expires_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    size: row.size,
    pattern: row.pattern,
    coatLength: row.coat_length,
    sex: row.sex,
    ageGroup: row.age_group,
    collar: row.collar,
    collarColor: row.collar_color ?? null,
    behavior: row.behavior,
    colors: { primary: primaryRow ? primaryRow.color : null, secondary },
    breeds: [...breedRows]
      .sort((a, b) => (a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0))
      .map((b) => ({ slug: b.slug, name: b.name })),
    neighborhood: row.neighborhood ?? null,
    addressHint: row.address_hint ?? null,
    lat: row.lat_public,
    lng: row.lng_public,
    radiusMeters: row.radius_meters,
    custody: row.custody ?? null,
    thumbnails: photosSorted.map((p) => '/uploads/' + p.thumb_filename),
    photoCount: photosSorted.length,
    distanceBand: distanceMeters == null ? null : distanceBand(distanceMeters),
  }
}

function toPostDetailPublic(row, extras = {}) {
  const pub = toPostPublic(row, extras)
  const photosSorted = [...(extras.photoRows || [])].sort(
    (a, b) => a.position - b.position
  )
  return {
    ...pub,
    photos: photosSorted.map(toPhotoRef),
    isOwner: false,
  }
}

function toPostOwnerView(row, extras = {}) {
  const pub = toPostPublic(row, extras)
  const photosSorted = [...(extras.photoRows || [])].sort(
    (a, b) => a.position - b.position
  )
  const view = {
    ...pub,
    isOwner: true,
    owner: {
      contactWhatsapp: row.contact_whatsapp,
      latExact: row.lat_exact,
      lngExact: row.lng_exact,
      notifyEmail: row.notify_email ?? null,
    },
    photos: photosSorted.map(toPhotoRef),
  }
  if (row.status === 'hidden_mod') {
    view.ownerReviewMessage = 'Esta publicación está en revisión por reportes de la comunidad'
  }
  return view
}

function toAdminPostView(row, extras = {}) {
  return {
    id: row.id,
    kind: row.kind,
    status: row.status,
    userId: row.user_id,
    contactWhatsapp: row.contact_whatsapp,
    authorIpHash: row.author_ip_hash,
    flagCount: extras.flagCount != null ? extras.flagCount : 0,
    flagReasons: extras.flagReasons || [],
    createdAt: row.created_at,
    urlPath: row.kind === 'lost' ? '/aviso/' + row.id : '/reporte/' + row.id,
  }
}

module.exports = {
  toPhotoRef,
  toPostPublic,
  toPostDetailPublic,
  toPostOwnerView,
  toAdminPostView,
}
