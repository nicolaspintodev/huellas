import { useEffect, useState, useCallback } from 'react'
import { apiJson, apiFetch } from '../lib/api'
import type { PublicSessionUser } from '../types'

export function useSession() {
  const [user, setUser] = useState<PublicSessionUser | null>(null)
  const [postCount, setPostCount] = useState<number>(0)
  const [loading, setLoading] = useState(true)

  const load = useCallback(async () => {
    try {
      setLoading(true)
      const data = await apiJson<{ user: PublicSessionUser | null; postCount: number }>('/auth/me')
      setUser(data.user)
      setPostCount(data.postCount ?? 0)
    } catch {
      setUser(null)
      setPostCount(0)
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const ensure = useCallback(async () => {
    if (!user) {
      try {
        const res = await apiFetch('/auth/session', { method: 'POST' })
        const data = await res.json()
        setUser(data.user || null)
      } catch {
        setUser(null)
      }
    }
  }, [user])

  return { user, postCount, loading, ensure, refresh: load }
}
