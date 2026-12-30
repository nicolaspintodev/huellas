import { useState, useCallback } from 'react'

export interface PhotoUploaderProps {
  value: { id: number; url: string; thumbUrl: string }[]
  onChange: (val: { id: number; url: string; thumbUrl: string }[]) => void
  className?: string
}

export function PhotoUploader({ value, onChange, className }: PhotoUploaderProps) {
  const [files, setFiles] = useState<File[]>([])

  const onDrop = useCallback(
    (e: React.ChangeEvent<HTMLInputElement>) => {
      const selected = Array.from(e.target.files || [])
      if (files.length + selected.length > 4) return
      setFiles((prev) => [...prev, ...selected])
    },
    [files.length]
  )

  const removeFile = (index: number) => {
    setFiles((prev) => prev.filter((_, i) => i !== index))
  }

  const allPhotos = [
    ...value,
    ...files.map((f, i) => ({
      id: -1 - i,
      url: URL.createObjectURL(f),
      thumbUrl: URL.createObjectURL(f),
    })),
  ]

  if (allPhotos.length > 4) return null

  return (
    <div className={className}>
      <label className="block text-sm font-medium text-slate-700 mb-2">
        Fotos (máx 4)
      </label>
      <div className="flex flex-wrap gap-2">
        {allPhotos.map((p, i) => (
          <div key={p.id} className="relative">
            <img
              src={p.url}
              alt=""
              className="w-20 h-20 rounded-lg object-cover"
            />
            <button
              onClick={() => {
                if (p.id < 0) removeFile(i)
                else {
                  onChange(value.filter((v) => v.id !== p.id))
                  setFiles((prev) => prev.filter((_, idx) => idx !== i))
                }
              }}
              className="absolute -top-2 -right-2 bg-rosa-500 text-white rounded-full p-1"
            >
              ×
            </button>
          </div>
        ))}
        <label
          className="w-20 h-20 rounded-lg border-2 border-dashed border-slate-300 flex items-center justify-center cursor-pointer hover:border-verde-bosque"
        >
          <input
            type="file"
            accept="image/*"
            multiple
            onChange={onDrop}
            className="hidden"
          />
          <span className="text-xs text-slate-500">+</span>
        </label>
      </div>
      {files.length > 0 && (
        <p className="text-xs text-slate-500 mt-1">
          {files.length} foto(s) lista(s) para subir
        </p>
      )}
    </div>
  )
}
