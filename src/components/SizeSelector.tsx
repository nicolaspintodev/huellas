import { useState } from 'react'
import { SIZES } from '../lib/taxonomy'

export interface SizeSelectorProps {
  value: string
  onChange: (slug: string) => void
  className?: string
}

export function SizeSelector({ value, onChange, className }: SizeSelectorProps) {
  const [selected, setSelected] = useState(value)

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex flex-wrap gap-2">
        {SIZES.map((s) => {
          const active = selected === s.slug
          return (
            <button
              key={s.slug}
              onClick={() => {
                setSelected(s.slug)
                onChange(s.slug)
              }}
              className={`px-3 py-1.5 rounded-full text-sm border ${
                active
                  ? 'bg-verde-bosque border-verde-bosque text-white'
                  : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
              }`}
            >
              {s.label}
            </button>
          )
        })}
      </div>
    </div>
  )
}
