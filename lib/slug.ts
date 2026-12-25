export function slugify(input: string): string {
  return input
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48)
    .replace(/-+$/g, '')
}

/** Adds a short numeric suffix so auto-suggested slugs don't collide. */
export function suggestSlug(name: string, attempt: number): string {
  const base = slugify(name) || 'restaurant'
  return attempt <= 0 ? base : `${base.slice(0, 44)}-${attempt + 1}`
}
