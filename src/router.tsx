import { createBrowserRouter } from 'react-router-dom'
import { Layout } from './components/Layout'
import {
  HomePage,
  PostListPlaceholder,
  PostDetailPlaceholder,
  MyPostsPlaceholder,
  AccountPlaceholder,
  NotFoundPage,
} from './pages/placeholders'
import { CreateLostPage } from './pages/CreateLostPage'
import { CreateReportPage } from './pages/CreateReportPage'

export const router = createBrowserRouter([
  {
    path: '/',
    element: <Layout />,
    children: [
      { index: true, element: <HomePage /> },
      { path: 'avisos', element: <PostListPlaceholder kind="lost" /> },
      { path: 'reportes', element: <PostListPlaceholder kind="seen,found" /> },
      { path: 'aviso/:id', element: <PostDetailPlaceholder /> },
      { path: 'reporte/:id', element: <PostDetailPlaceholder /> },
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
