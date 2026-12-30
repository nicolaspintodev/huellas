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
  rewardText: string | null
  resolutionNote: string | null
  happenedAt: number
  expiresAt: number
  createdAt: number
  updatedAt: number
  size: string
  pattern: string
  coatLength: string
  sex: string
  ageGroup: string
  collar: string
  collarColor: string | null
  behavior: string
  colors: { primary: string | null; secondary: string[] }
  breeds: { slug: string; name: string }[]
  neighborhood: string | null
  addressHint: string | null
  lat: number
  lng: number
  radiusMeters: number
  custody: string | null
  thumbnails: string[]
  photoCount: number
  distanceBand: string | null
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

export type PostPublicDetail = PostPublic & {
  isOwner: false
  photos: PhotoRef[]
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
