export function HomePage() {
  return (
    <div className="text-center py-12">
      <h1 className="text-3xl font-bold text-verde-bosque mb-6">Huellas</h1>
      <p className="text-lg mb-8 text-slate-600">
        Avisos y reportes de perros perdidos y vistos en la calle.
      </p>
      <div className="flex flex-col sm:flex-row gap-3 justify-center">
        <button
          className="px-6 py-3 bg-amar-avisos text-white font-semibold rounded-lg hover:bg-amar-avisos/90"
          onClick={() => {
            window.location.href = '/publicar/perdido'
          }}
        >
          Perdí mi perro
        </button>
        <button
          className="px-6 py-3 bg-teal-reportes text-white font-semibold rounded-lg hover:bg-teal-reportes/90"
          onClick={() => {
            window.location.href = '/publicar/reporte'
          }}
        >
          Vi / encontré un perro
        </button>
      </div>
    </div>
  )
}

export function PostListPlaceholder({ kind }: { kind?: string }) {
  return (
    <div>
      <h2 className="text-xl font-bold mb-4">
        Listado — {kind ?? 'todos'}
      </h2>
      <p className="text-slate-500">Página de listado (completar en Etapa 3)</p>
    </div>
  )
}

export function PostDetailPlaceholder() {
  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Detalle de publicación</h2>
      <p className="text-slate-500">Página de detalle (completar en Etapa 3)</p>
    </div>
  )
}

export function CreatePlaceholder({ kind }: { kind?: string }) {
  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Publicar aviso/reporte</h2>
      <p className="text-slate-500">
        Formulario (completar en Etapa 2) — {kind}
      </p>
    </div>
  )
}

export function MyPostsPlaceholder() {
  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Mis publicaciones</h2>
      <p className="text-slate-500">
        Tus avisos y reportes (completar en Etapa 5)
      </p>
    </div>
  )
}

export function AccountPlaceholder() {
  return (
    <div>
      <h2 className="text-xl font-bold mb-4">Cuenta</h2>
      <p className="text-slate-500">
        Registro, login, WhatsApp (completar en Etapa 1)
      </p>
    </div>
  )
}

export function NotFoundPage() {
  return (
    <div className="text-center py-12">
      <h2 className="text-xl font-bold">No encontrado</h2>
      <p className="text-slate-500">La página que buscas no existe.</p>
    </div>
  )
}
