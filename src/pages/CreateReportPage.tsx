import { PostForm } from '../components/PostForm'
import { useConfig } from '../hooks/useConfig'

export function CreateReportPage() {
  const { config, loading } = useConfig()
  if (loading) return null
  return <PostForm initialKind="report" config={config} />
}
