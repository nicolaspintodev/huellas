import { useEffect, useState } from 'react'
import { apiJson } from '../lib/api'
import type { AppConfig } from '../types'

export function useConfig() {
  const [config, setConfig] = useState<AppConfig | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    apiJson<AppConfig>('/meta/config')
      .then((data) => {
        setConfig(data)
      })
      .catch(() => {
        setConfig(null)
      })
      .finally(() => {
        setLoading(false)
      })
  }, [])

  return { config, loading }
}
