import { createBrowserRouter } from 'react-router-dom'
import { Layout } from './components/Layout'
import {
  HomePage,
  PostListPlaceholder,
  PostDetailPlaceholder,
  CreatePlaceholder,
  MyPostsPlaceholder,
  AccountPlaceholder,
  NotFoundPage,
} from './pages/placeholders'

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
      {
        path: 'publicar/perdido',
        element: <CreatePlaceholder kind="lost" />,
      },
      {
        path: 'publicar/reporte',
        element: <CreatePlaceholder kind="report" />,
      },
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
