import { useState, useEffect, useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { apiFetch } from '../lib/api'
import { executeTurnstile, loadTurnstile } from '../lib/turnstile'
import { getExposureWarnings } from '../../shared/exposure-warnings.mjs'
import { LocationPicker } from './LocationPicker'
import { SizeSelector } from './SizeSelector'
import { ColorPicker } from './ColorPicker'
import { BreedCombobox } from './BreedCombobox'
import { BEHAVIORS, CUSTODY } from '../lib/taxonomy'
import type { AppConfig } from '../types'

export interface PostFormValues {
  kind: 'lost' | 'seen' | 'found'
  contactWhatsapp: string
  lat: number | null
  lng: number | null
  happenedAt: string | null
  petName: string | null
  rewardText: string | null
  notifyEmail: string | null
  notifyByEmail: boolean
  size: string
  pattern: string
  coatLength: string
  sex: string
  ageGroup: string
  collar: string
  collarColor: string | null
  behavior: string
  custody: string | null
  description: string
  neighborhood: string | null
  addressHint: string
  breeds: string[]
  colors: { primary: string | null; secondary: string[] }
}

const EMPTY_VALUES: PostFormValues = {
  kind: 'lost',
  contactWhatsapp: '',
  lat: null,
  lng: null,
  happenedAt: null,
  petName: null,
  rewardText: null,
  notifyEmail: null,
  notifyByEmail: false,
  size: 'unknown',
  pattern: 'unknown',
  coatLength: 'unknown',
  sex: 'unknown',
  ageGroup: 'unknown',
  collar: 'unknown',
  collarColor: null,
  behavior: 'unknown',
  custody: null,
  description: '',
  neighborhood: null,
  addressHint: '',
  breeds: [],
  colors: { primary: null, secondary: [] },
}

export function PostForm({
  initialKind,
  config,
}: { initialKind: 'lost' | 'report'; config: AppConfig | null }) {
  const navigate = useNavigate()
  const [values, setValues] = useState<PostFormValues>({
    ...EMPTY_VALUES,
    kind: initialKind === 'report' ? 'seen' : 'lost',
  })
  const [step, setStep] = useState(1)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null)

  useEffect(() => {
    if (config?.turnstileRequired && config.turnstileSiteKey) {
      setTurnstileSiteKey(config.turnstileSiteKey)
      loadTurnstile(config.turnstileSiteKey)
    }
  }, [config])

  const isLost = values.kind === 'lost'

  const warningsDescription = useMemo(
    () => getExposureWarnings(values.description),
    [values.description]
  )

  const setField = <K extends keyof PostFormValues>(key: K, val: PostFormValues[K]) => {
    setValues((prev) => ({ ...prev, [key]: val }))
    if (errors[key]) {
      setErrors((prev) => {
        const next = { ...prev }
        delete next[key]
        return next
      })
    }
  }

  const validate = (): boolean => {
    const next: Record<string, string> = {}
    if (!values.contactWhatsapp) next.contactWhatsapp = 'El WhatsApp es obligatorio'
    if (!values.lat || !values.lng) next.lat = 'Elegí una ubicación en el mapa'
    if (!values.happenedAt) next.happenedAt = 'Elegí cuándo pasó'
    if (isLost && !values.petName) next.petName = 'Ingresá el nombre del perro'
    if (values.kind === 'found' && !values.custody)
      next.custody = 'Indicá con quién está el perro'
    setErrors(next)
    return Object.keys(next).length === 0
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!validate()) return
    setSubmitting(true)
    setSubmitError(null)

    try {
      let token: string | undefined
      if (config?.turnstileRequired) {
        token = (await executeTurnstile(turnstileSiteKey, 'create_post')) ?? undefined
        if (!token) {
          setSubmitError('No se pudo completar el desafío de seguridad. Volvé a intentar.')
          setSubmitting(false)
          return
        }
      }

      const now = Date.now()
      const happenedAtMs = values.happenedAt
        ? new Date(values.happenedAt).getTime()
        : now

      const payload = {
        kind: values.kind,
        petName: values.petName,
        description: values.description,
        rewardText: values.rewardText,
        happenedAt: happenedAtMs,
        size: values.size,
        pattern: values.pattern,
        coatLength: values.coatLength,
        sex: values.sex,
        ageGroup: values.ageGroup,
        collar: values.collar,
        collarColor: values.collarColor,
        behavior: values.behavior,
        custody: values.custody,
        latExact: values.lat,
        lngExact: values.lng,
        neighborhood: values.neighborhood,
        addressHint: values.addressHint,
        contactWhatsapp: values.contactWhatsapp,
        notifyEmail: values.notifyEmail,
        breeds: values.breeds,
        colors: values.colors,
        turnstileToken: token ?? null,
      }

      const formData = new FormData()
      formData.append('payload', JSON.stringify(payload))

      const res = await apiFetch('/posts', {
        method: 'POST',
        body: formData,
      })

      const data = await res.json()
      navigate(data.urlPath + '?published=1')
    } catch (err: any) {
      setSubmitError(err.message || 'Error al publicar. Intentá de nuevo.')
      setSubmitting(false)
    }
  }

  return (
    <form onSubmit={handleSubmit} className="max-w-md mx-auto space-y-6">
      {submitError && (
        <div className="p-3 rounded bg-rosa-50 border border-rosa-100 text-rosa-700 text-sm">
          {submitError}
        </div>
      )}

      <h2 className="text-xl font-bold text-verde-bosque">
        {isLost ? 'Perdí mi perro' : 'Vi / encontré un perro'}
      </h2>

      {initialKind === 'report' && (
        <div className="flex gap-2">
          {(['seen', 'found'] as const).map((k) => (
            <button
              key={k}
              type="button"
              onClick={() => setField('kind', k)}
              className={`px-3 py-1 rounded border text-sm ${
                values.kind === k
                  ? 'bg-teal-reportes border-teal-reportes text-white'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {k === 'seen' ? 'Lo vi en la calle' : 'Lo encontré / está conmigo'}
            </button>
          ))}
        </div>
      )}

      {/* Paso 1: Dónde y cuándo */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">1. ¿Dónde y cuándo?</h3>
        <LocationPicker
          value={values.lat && values.lng ? { lat: values.lat, lng: values.lng } : null}
          onChange={(v) => {
            setField('lat', v?.lat ?? null)
            setField('lng', v?.lng ?? null)
          }}
        />
        {errors.lat && <span className="text-xs text-rosa-600">{errors.lat}</span>}
        <label className="flex items-center gap-2 cursor-pointer">
          <input
            type="datetime-local"
            value={values.happenedAt || ''}
            onChange={(e) => setField('happenedAt', e.target.value || null)}
            className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-verde-bosque"
          />
        </label>
        {errors.happenedAt && (
          <span className="text-xs text-rosa-600">{errors.happenedAt}</span>
        )}
        <input
          value={values.neighborhood || ''}
          onChange={(e) => setField('neighborhood', e.target.value || null)}
          className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          placeholder="Barrio (opcional)"
        />
        <input
          value={values.addressHint}
          onChange={(e) => setField('addressHint', e.target.value)}
          className="w-full px-3 py-2 border border-slate-200 rounded-lg"
          placeholder="Referencia de la zona (opcional)"
        />
      </section>

      {/* Paso 2: Señas */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">2. Señas del perro</h3>
        <SizeSelector value={values.size} onChange={(v) => setField('size', v)} />
        <ColorPicker
          value={values.colors}
          onChange={(v) => setField('colors', v)}
        />
        <BreedCombobox value={values.breeds} onChange={(v) => setField('breeds', v)} />
        <div className="flex flex-wrap gap-2">
          {BEHAVIORS.map((b) => (
            <button
              key={b.slug}
              onClick={() => setField('behavior', b.slug)}
              className={`px-3 py-1 rounded border text-sm ${
                values.behavior === b.slug
                  ? 'bg-verde-bosque border-verde-bosque text-white'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {b.label}
            </button>
          ))}
        </div>
        {values.kind === 'found' && (
          <div className="flex flex-wrap gap-2">
            {CUSTODY.map((c) => (
              <button
                key={c.slug}
                onClick={() => setField('custody', c.slug)}
                className={`px-3 py-1 rounded border text-sm ${
                  values.custody === c.slug
                    ? 'bg-teal-reportes border-teal-reportes text-white'
                    : 'border-slate-200 bg-white text-slate-600'
                }`}
              >
                {c.label}
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Paso 3: Descripción y contacto */}
      <section className="space-y-3">
        <h3 className="text-sm font-semibold text-slate-700">3. Descripción y contacto</h3>
        {isLost && (
          <>
            <label className="block text-sm font-medium text-slate-700">Nombre del perro</label>
            <input
              value={values.petName || ''}
              onChange={(e) => setField('petName', e.target.value || null)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              placeholder="Ej. Fido"
            />
            {errors.petName && (
              <span className="text-xs text-rosa-600">{errors.petName}</span>
            )}
            <input
              value={values.rewardText || ''}
              onChange={(e) => setField('rewardText', e.target.value || null)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              placeholder="Recompensa (opcional)"
            />
            <input
              type="email"
              value={values.notifyEmail || ''}
              onChange={(e) => setField('notifyEmail', e.target.value || null)}
              className="w-full px-3 py-2 border border-slate-200 rounded-lg"
              placeholder="Email para alertas (opcional)"
            />
          </>
        )}
        <textarea
          value={values.description}
          onChange={(e) => setField('description', e.target.value)}
          rows={3}
          className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-verde-bosque"
          placeholder="¿Cómo es el perro? ¿Alguna marca particular?"
        />
        {warningsDescription.length > 0 && (
          <div role="status" className="flex items-start gap-2 p-3 rounded bg-ambar-avisos/10 border border-ambar-avisos/30 text-ambar-avisos text-sm">
            <span aria-hidden="true">⚠️</span>
            <span>{warningsDescription[0].message}</span>
          </div>
        )}
        <label className="block text-sm font-medium text-slate-700">
          Teléfono de contacto (WhatsApp)
        </label>
        <input
          value={values.contactWhatsapp}
          onChange={(e) => setField('contactWhatsapp', e.target.value)}
          className="w-full px-3 py-2 border border-slate-200 rounded-lg focus:ring-2 focus:ring-verde-bosque"
          placeholder="Ej. 3815551234"
        />
        {errors.contactWhatsapp && (
          <span className="text-xs text-rosa-600">{errors.contactWhatsapp}</span>
        )}
      </section>

      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={() => setStep((s) => Math.max(1, s - 1))}
          disabled={step === 1}
          className="px-4 py-2 border border-slate-200 rounded-lg text-slate-600 hover:bg-slate-50 disabled:opacity-50"
        >
          Anterior
        </button>
        <button
          type="submit"
          disabled={submitting}
          className="px-6 py-3 bg-verde-bosque text-white font-semibold rounded-lg hover:bg-verde-bosque/90 disabled:opacity-50"
        >
          {submitting ? 'Publicando…' : 'Publicar'}
        </button>
      </div>
    </form>
  )
}
