import { useState, useEffect, useCallback } from 'react'
import { apiJson, apiFetch } from '../lib/api'
import { executeTurnstile, loadTurnstile } from '../lib/turnstile'

export interface ContactWhatsAppButtonProps {
  postId: number
  turnstileSiteKey?: string | null
}

export function ContactWhatsAppButton({ postId, turnstileSiteKey: siteKeyProp }: ContactWhatsAppButtonProps) {
  const [turnstileSiteKey, setTurnstileSiteKey] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (siteKeyProp != null) {
      setTurnstileSiteKey(siteKeyProp)
      loadTurnstile(siteKeyProp)
      return
    }
    apiJson<{ turnstileSiteKey: string | null; turnstileRequired: boolean }>('/meta/config')
      .then((data) => {
        setTurnstileSiteKey(data.turnstileSiteKey ?? null)
        if (data.turnstileSiteKey) loadTurnstile(data.turnstileSiteKey)
      })
      .catch(() => {
        setTurnstileSiteKey(null)
      })
  }, [siteKeyProp])

  const handleClick = useCallback(async () => {
    setError(null)
    setLoading(true)

    const win = window.open('', '_blank', 'noopener,noreferrer')
    if (!win) {
      setError('No se pudo abrir la ventana de WhatsApp. Probá de nuevo.')
      setLoading(false)
      return
    }

    let token: string | null = null
    let attempts = 0

    const tryContact = async (): Promise<boolean> => {
      if (!turnstileSiteKey) {
        token = null
      } else {
        token = (await executeTurnstile(turnstileSiteKey, 'reveal_contact')) ?? null
        if (!token) return false
      }

      try {
        const res = await apiFetch(`/posts/${postId}/contact`, {
          method: 'POST',
          body: JSON.stringify({ turnstileToken: token ?? null }),
          headers: { 'Content-Type': 'application/json' },
        })
        const data = (await res.json()) as { whatsappUrl: string }
        win.opener = null
        win.location.href = data.whatsappUrl
        setLoading(false)
        return true
      } catch (err: any) {
        if (err.code === 'CAPTCHA_FAILED' && attempts === 0) {
          attempts += 1
          return tryContact()
        }
        if (err.code === 'POST_NOT_ACTIVE') {
          win.close()
          setError('Este aviso ya no está activo; no es posible contactar por este medio.')
        } else if (err.code === 'FORBIDDEN') {
          win.close()
          setError('Esta es tu propia publicación. Los visitantes podrán contactarte por WhatsApp.')
        } else {
          win.close()
          setError(err.message || 'No se pudo obtener el contacto. Intentá de nuevo.')
        }
        setLoading(false)
        return false
      }
    }

    void tryContact()
  }, [postId, turnstileSiteKey])

  return (
    <>
      <button
        onClick={handleClick}
        disabled={loading}
        className="w-full px-6 py-3 bg-verde-bosque text-white font-semibold rounded-lg hover:bg-verde-bosque/90 disabled:opacity-50 flex items-center justify-center gap-2"
      >
        {loading ? 'Contactando…' : 'Contactar por WhatsApp'}
      </button>
      {error && (
        <p className="mt-2 text-sm text-rosa-600 text-center">{error}</p>
      )}
    </>
  )
}
