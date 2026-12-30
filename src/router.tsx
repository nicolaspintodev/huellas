import { createBrowserRouter } from 'react-router-dom'
import { Layout } from './components/Layout'
import {
  HomePage,
  MyPostsPlaceholder,
  AccountPlaceholder,
  NotFoundPage,
} from './pages/placeholders'
import { CreateLostPage } from './pages/CreateLostPage'
import { CreateReportPage } from './pages/CreateReportPage'
import { PostDetailPage } from './pages/PostDetailPage'
import { PostListPage } from './pages/PostListPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'avisos', element: <PostListPage kind="lost" /> },
      { path: 'reportes', element: <PostListPage kind="seen,found" /> },
      { path: 'aviso/:id', element: <PostDetailPage /> },
      { path: 'reporte/:id', element: <PostDetailPage /> },
      { path: 'publicar/perdido', element: <CreateLostPage /> },
      { path: 'publicar/reporte', element: <CreateReportPage /> },
      { path: 'mis-publicaciones', element: <MyPostsPlaceholder /> },
      { path: 'cuenta', element: <AccountPlaceholder /> },
      {
        path: 'cuenta/restablecer',
        element: <AccountPlaceholder />,
      },
      { path: 'alertas/baja', element: <AccountPlaceholder /> },
      { path: 'admin', element: <AccountPlaceholder /> },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
])
