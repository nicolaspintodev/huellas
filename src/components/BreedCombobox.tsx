import { useState } from 'react'

export interface BreedComboboxProps {
  value: string[]
  onChange: (slugs: string[]) => void
  className?: string
}

export function BreedCombobox({ value, onChange, className }: BreedComboboxProps) {
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState(value)

  const breeds = [
    { slug: 'mixed', label: 'Mestizo / pichicho' },
    { slug: 'pastor_aleman', label: 'Pastor alemán' },
    { slug: 'caniche', label: 'Caniche' },
    { slug: 'teckel', label: 'Teckel / salchicha' },
    { slug: 'chihuahua', label: 'Chihuahueño' },
    { slug: 'labrador', label: 'Labrador' },
    { slug: 'golden_retriever', label: 'Golden retriever' },
    { slug: 'pitbull', label: 'Pitbull' },
    { slug: 'rottweiler', label: 'Rottweiler' },
    { slug: 'bulldog_frances', label: 'Bulldog francés' },
  ]

  const filtered = breeds.filter(
    (b) =>
      !filter ||
      b.label.toLowerCase().includes(filter.toLowerCase()) ||
      b.slug.includes(filter.toLowerCase())
  )

  const isMixed = selected.includes('mixed')
  const hasTwo = selected.length >= 2

  const toggle = (slug: string) => {
    if (slug === 'mixed') {
      setSelected([])
      onChange([])
      return
    }
    if (isMixed) {
      setSelected([slug])
      onChange([slug])
      return
    }
    if (selected.includes(slug)) {
      const next = selected.filter((s) => s !== slug)
      setSelected(next)
      onChange(next)
    } else if (hasTwo) {
      return
    } else {
      const next = [...selected, slug]
      setSelected(next)
      onChange(next)
    }
  }

  const toggleOpen = () => setOpen((o) => !o)

  return (
    <div className={className}>
      <div className="relative">
        <button
          onClick={toggleOpen}
          className="w-full flex items-center justify-between px-3 py-2 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-verde-bosque"
        >
          <span className="text-sm text-slate-700">
            {selected.length === 0 ? 'Elegir raza(s)' : selected.map((s) => breeds.find((b) => b.slug === s)?.label || s).join(', ')}
          </span>
          <span>{open ? '▲' : '▼'}</span>
        </button>
        {open && (
          <div className="absolute z-10 w-full mt-1 bg-white border border-slate-200 rounded-lg shadow-lg max-h-60 overflow-y-auto">
            <div className="px-3 py-2">
              <input
                type="text"
                value={filter}
                onChange={(e) => setFilter(e.target.value)}
                placeholder="Buscar raza…"
                className="w-full px-2 py-1 border border-slate-200 rounded text-sm focus:outline-none focus:ring-1 focus:ring-verde-bosque"
              />
            </div>
            <div className="px-3 py-1 text-xs font-bold text-slate-500 uppercase">Razas</div>
            {filtered.map((b) => {
              const active = selected.includes(b.slug) || (isMixed && b.slug === 'mixed')
              const disabled = hasTwo && !active && !isMixed
              return (
                <button
                  key={b.slug}
                  onClick={() => toggle(b.slug)}
                  disabled={disabled}
                  className={`w-full text-left px-3 py-2 text-sm ${
                    active
                      ? 'bg-verde-bosque/10 text-verde-bosque font-semibold'
                      : disabled
                        ? 'text-slate-300 cursor-not-allowed'
                        : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {active ? '✓ ' : ''}{b.label}
                </button>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
