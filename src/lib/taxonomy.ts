export const COLORS = [
  { slug: 'black', label: 'Negro' },
  { slug: 'white', label: 'Blanco' },
  { slug: 'brown', label: 'Marrón / chocolate' },
  { slug: 'tan', label: 'Caramelo claro / beige' },
  { slug: 'golden', label: 'Dorado' },
  { slug: 'cream', label: 'Crema' },
  { slug: 'gray', label: 'Gris' },
  { slug: 'red', label: 'Rojizo / fuego' },
] as const

export const PATTERNS = [
  { slug: 'solid', label: 'Liso' },
  { slug: 'spotted', label: 'Con manchas' },
  { slug: 'brindle', label: 'Atigrado' },
  { slug: 'bicolor', label: 'Bicolor' },
  { slug: 'merle', label: 'Arlequín' },
  { slug: 'unknown', label: 'No sé' },
] as const

export const SIZES = [
  { slug: 'small', label: 'Chico' },
  { slug: 'medium', label: 'Mediano' },
  { slug: 'large', label: 'Grande' },
  { slug: 'unknown', label: 'No sé' },
] as const

export const COAT_LENGTHS = [
  { slug: 'short', label: 'Corto' },
  { slug: 'medium', label: 'Medio' },
  { slug: 'long', label: 'Largo' },
  { slug: 'wire', label: 'Duro / áspero' },
  { slug: 'unknown', label: 'No sé' },
] as const

export const SEX = [
  { slug: 'male', label: 'Macho' },
  { slug: 'female', label: 'Hembra' },
  { slug: 'unknown', label: 'No sé' },
] as const

export const AGE_GROUPS = [
  { slug: 'puppy', label: 'Cachorro' },
  { slug: 'adult', label: 'Adulto' },
  { slug: 'senior', label: 'Mayor' },
  { slug: 'unknown', label: 'No sé' },
] as const

export const COLLAR = [
  { slug: 'yes', label: 'Sí' },
  { slug: 'no', label: 'No' },
  { slug: 'unknown', label: 'No vi' },
] as const

export const BEHAVIORS = [
  { slug: 'calm', label: 'Tranquilo' },
  { slug: 'scared', label: 'Asustado' },
  { slug: 'skittish', label: 'Arisco / tímido' },
  { slug: 'injured', label: 'Herido / lastimado' },
  { slug: 'follows', label: 'Sigue a personas' },
  { slug: 'unknown', label: 'No sé' },
] as const

export const CUSTODY = [
  { slug: 'with_me', label: 'Lo tengo conmigo' },
  { slug: 'vet', label: 'En veterinaria' },
  { slug: 'shelter', label: 'En refugio' },
] as const

export function findLabel<T extends { slug: string; label: string }>(
  list: readonly T[],
  slug: string | null | undefined
): string | null {
  if (!slug) return null
  const found = list.find((item) => item.slug === slug)
  return found ? found.label : null
}
