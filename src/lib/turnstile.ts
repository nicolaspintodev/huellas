let turnstileRenderId = 0

export function loadTurnstile(siteKey: string | null): void {
  if (!siteKey || typeof window === 'undefined') return
  if (document.getElementById('turnstile-script')) return
  const s = document.createElement('script')
  s.id = 'turnstile-script'
  s.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
  s.async = true
  s.defer = true
  document.head.appendChild(s)
}

export async function executeTurnstile(
  siteKey: string | null,
  action: string,
  containerId?: string
): Promise<string | null> {
  if (!siteKey || typeof window === 'undefined') return null
  if (!(window as any).turnstile) return null

  const id = `turnstile-widget-${turnstileRenderId++}`
  if (containerId) {
    const el = document.getElementById(containerId)
    if (el) el.innerHTML = `<div id="${id}"></div>`
  } else {
    const el = document.createElement('div')
    el.id = id
    el.style.position = 'absolute'
    el.style.left = '-9999px'
    document.body.appendChild(el)
  }

  return new Promise((resolve) => {
    ;(window as any).turnstile.render(id, {
      sitekey: siteKey,
      action,
      callback: (token: string) => resolve(token),
      'error-callback': () => resolve(null),
      'expired-callback': () => resolve(null),
    })
  })
}

export function resetTurnstile(widgetId: number | string | null): void {
  if (!widgetId || typeof window === 'undefined' || !(window as any).turnstile) return
  ;(window as any).turnstile.reset(String(widgetId))
}
