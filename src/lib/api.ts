export const API_BASE = '/api'

export class ApiError extends Error {
  code: string
  fields?: Record<string, string>

  constructor(message: string, code: string, fields?: Record<string, string>) {
    super(message)
    this.name = 'ApiError'
    this.code = code
    this.fields = fields
  }
}

async function apiFetch(
  input: string,
  init?: RequestInit
): Promise<Response> {
  const headers: HeadersInit = {
    'X-Huellas-Request': '1',
    ...(init?.headers || {}),
  }

  const res = await fetch(`${API_BASE}${input}`, {
    ...init,
    credentials: 'same-origin',
    headers,
  })

  if (!res.ok) {
    let body: { error?: ApiError } | null = null
    try {
      body = (await res.json()) as { error?: ApiError }
    } catch {
      // ignorar si no es JSON
    }
    throw new ApiError(
      body?.error?.message || `Error ${res.status}`,
      body?.error?.code || 'UNKNOWN_ERROR',
      body?.error?.fields
    )
  }

  return res
}

export async function apiJson<T = unknown>(
  input: string,
  init?: RequestInit
): Promise<T> {
  const res = await apiFetch(input, init)
  if (res.status === 204 || res.headers.get('content-length') === '0') {
    return undefined as unknown as T
  }
  return (await res.json()) as T
}

export { apiFetch }
