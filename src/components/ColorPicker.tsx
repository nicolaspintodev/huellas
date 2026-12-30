import { useState } from 'react'
import { COLORS } from '../lib/taxonomy'

export interface ColorPickerProps {
  value: { primary: string | null; secondary: string[] }
  onChange: (val: { primary: string | null; secondary: string[] }) => void
  className?: string
}

export function ColorPicker({ value, onChange, className }: ColorPickerProps) {
  const [primary, setPrimary] = useState(value.primary ?? null)
  const [secondary, setSecondary] = useState(value.secondary ?? [])

  const toggleSecondary = (slug: string) => {
    const next = secondary.includes(slug)
      ? secondary.filter((s) => s !== slug)
      : [...secondary, slug]
    setSecondary(next)
    onChange({ primary, secondary: next })
  }

  return (
    <div className={`flex flex-col gap-2 ${className}`}>
      <div className="flex flex-wrap gap-2">
        <div className="flex items-center gap-1 text-xs text-slate-500 uppercase tracking-wider">
          Primario
        </div>
        {COLORS.map((c) => {
          const active = primary === c.slug
          return (
            <button
              key={c.slug}
              onClick={() => {
                setPrimary(c.slug)
                onChange({ primary: c.slug, secondary })
              }}
              className={`w-8 h-8 rounded-full border ${
                active ? 'ring-2 ring-verde-bosque' : ''
              } ${c.slug === 'white' ? 'border-slate-300' : ''}`}
              style={{ backgroundColor: getColorHex(c.slug) }}
            />
          )
        })}
      </div>
      {primary && (
        <div className="flex flex-wrap gap-2">
          <div className="flex items-center gap-1 text-xs text-slate-500 uppercase tracking-wider">
            Secundario (máx 2)
          </div>
          {COLORS.map((c) => {
            if (c.slug === primary) return
            const active = secondary.includes(c.slug)
            const disabled = secondary.length >= 2 && !active
            return (
              <button
                key={c.slug}
                onClick={() => toggleSecondary(c.slug)}
                disabled={disabled}
                className={`w-8 h-8 rounded-full border cursor-not-allowed ${disabled ? 'opacity-50' : ''} ${
                  active
                    ? 'ring-2 ring-teal-reportes'
                    : ''
                } ${c.slug === 'white' ? 'border-slate-300' : ''}`}
                style={{ backgroundColor: getColorHex(c.slug) }}
              />
            )
          })}
        </div>
      )}
    </div>
  )
}

function getColorHex(slug: string): string {
  const map: Record<string, string> = {
    black: '#1a1a1a',
    white: '#ffffff',
    brown: '#795548',
    tan: '#d2b48c',
    golden: '#ffbf00',
    cream: '#fffdd0',
    gray: '#9e9e9e',
    red: '#d32f2f',
  }
  return map[slug] ?? '#9e9e9e'
}
