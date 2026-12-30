export type Kind = 'lost' | 'seen' | 'found'

export type Status = 'active' | 'resolved' | 'expired' | 'paused' | 'hidden_mod'

export type PhotoRef = {
  id: number
  url: string
  thumbUrl: string
}

export type PublicSessionUser = {
  id: number
  email: string | null
  whatsappPhone: string | null
}

export type PostPublic = {
  id: number
  kind: Kind
  status: Status
  urlPath: string
  petName: string | null
  description: string | null
  happenedAt: number
  expiresAt: number
  neighborhood: string | null
  addressHint: string | null
  size: string
  pattern: string
  coatLength: string
  sex: string
  ageGroup: string
  collar: string
  collarColor: string | null
  behavior: string
  custody: string | null
  latPublic: number
  lngPublic: number
  radiusMeters: number
  contactWhatsapp: string | null
  notifyEmail: string | null
  searchText: string
  resolvedAt: number | null
  createdAt: number
  updatedAt: number
  distanceBand: string | null
  breeds: { slug: string; name: string }[]
  colors: { color: string; isPrimary: boolean }[]
  photos: PhotoRef[]
  isOwner: boolean
}

export type PostPublicDetail = PostPublic & {
  isOwner: false
}

export type OwnerPrivateData = {
  contactWhatsapp: string
  latExact: number
  lngExact: number
  notifyEmail: string | null
}

export type PostOwnerView = PostPublic & {
  isOwner: true
  owner: OwnerPrivateData
  photos: PhotoRef[]
  ownerReviewMessage?: string
}

export type ApiError = {
  code: string
  message: string
  fields?: Record<string, string>
}

export type BreedOption = {
  id: number
  slug: string
  name: string
}

export type AppConfig = {
  defaultMapLat: number
  defaultMapLng: number
  displayTimeZone: string
  turnstileSiteKey: string | null
  turnstileRequired: boolean
  alertsEmailEnabled: boolean
  maxPhotosPerPost: number
}
