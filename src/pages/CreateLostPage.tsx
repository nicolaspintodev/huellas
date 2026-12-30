import { PostForm } from '../components/PostForm'
import { useConfig } from '../hooks/useConfig'

export function CreateLostPage() {
  const { config, loading } = useConfig()
  if (loading) return null
  return <PostForm initialKind="lost" config={config} />
}
