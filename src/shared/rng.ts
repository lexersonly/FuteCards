/** Gerador determinístico (mulberry32): mesma semente, mesmos sorteios. */
export interface Rng {
  seed: number
}

export function next(rng: Rng): number {
  rng.seed = (rng.seed + 0x6d2b79f5) | 0
  let t = Math.imul(rng.seed ^ (rng.seed >>> 15), 1 | rng.seed)
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296
}

export const chance = (rng: Rng, p: number): boolean => next(rng) < p

export function pick<T>(rng: Rng, items: readonly T[]): T {
  const item = items[Math.floor(next(rng) * items.length)]
  if (item === undefined) throw new Error('Sorteio em lista vazia')
  return item
}

export function weighted<T>(rng: Rng, items: readonly T[], weight: (item: T) => number): T {
  const weights = items.map((item) => Math.max(0, weight(item)))
  let roll = next(rng) * weights.reduce((sum, w) => sum + w, 0)
  for (let i = 0; i < items.length; i++) {
    roll -= weights[i]!
    if (roll < 0) return items[i]!
  }
  return pick(rng, items)
}

/** Semente estável a partir de textos e números (FNV-1a). */
export function seedOf(...parts: (string | number)[]): number {
  let h = 0x811c9dc5
  for (const ch of parts.join('|')) h = Math.imul(h ^ ch.charCodeAt(0), 0x01000193)
  return h | 0
}
