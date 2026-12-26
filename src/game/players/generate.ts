import type { Attributes, Card, Club, Position } from '../../shared/types'
import { next, pick, seedOf, type Rng } from '../../shared/rng'
import { DEFAULT_FORMATION, slotsOf } from '../collection/formations'

const FIRST = ['Caio', 'Davi', 'Enzo', 'Heitor', 'Iago', 'João', 'Kauê', 'Luan', 'Murilo', 'Nando', 'Otávio', 'Ravi', 'Samuel', 'Téo', 'Vitor', 'Yan']
const LAST = ['Abreu', 'Barreto', 'Cardim', 'Duarte', 'Esteves', 'Farias', 'Goulart', 'Lacerda', 'Moura', 'Nogueira', 'Peixoto', 'Queiroz', 'Rezende', 'Sales', 'Teles', 'Vidal']

const PROFILE: Record<Position, Attributes> = {
  GOL: { rit: -22, chu: -40, pas: -12, dri: -25, def: 6, fis: 2 },
  LD: { rit: 6, chu: -14, pas: 0, dri: 0, def: 1, fis: 0 },
  LE: { rit: 6, chu: -14, pas: 0, dri: 0, def: 1, fis: 0 },
  ZAG: { rit: -8, chu: -26, pas: -8, dri: -14, def: 6, fis: 6 },
  VOL: { rit: -4, chu: -12, pas: 2, dri: -4, def: 4, fis: 5 },
  MC: { rit: -2, chu: -4, pas: 5, dri: 2, def: -4, fis: 0 },
  MEI: { rit: 0, chu: 0, pas: 6, dri: 5, def: -24, fis: -8 },
  PD: { rit: 9, chu: 0, pas: 0, dri: 6, def: -28, fis: -8 },
  PE: { rit: 9, chu: 0, pas: 0, dri: 6, def: -28, fis: -8 },
  ATA: { rit: 5, chu: 5, pas: -4, dri: 4, def: -32, fis: 0 },
  CA: { rit: 0, chu: 8, pas: -8, dri: 0, def: -32, fis: 6 },
}

export const clampRating = (v: number): number => Math.max(20, Math.min(99, Math.round(v)))

export function attributesFor(pos: Position, ovr: number, rng: Rng): Attributes {
  return Object.fromEntries(Object.entries(PROFILE[pos]).map(([key, delta]) => [key, clampRating(ovr + delta + next(rng) * 6 - 3)])) as unknown as Attributes
}

export function freshName(rng: Rng, used: Set<string>): string {
  let name: string
  do name = `${pick(rng, FIRST)} ${pick(rng, LAST)}`
  while (used.has(name))
  used.add(name)
  return name
}

const SQUAD_SIZE = 18
const EXTRA: Position[] = ['GOL', 'ZAG', 'VOL', 'MEI', 'CA', 'LD', 'LE', 'PD', 'PE', 'MC']

/** Completa o elenco de um rival com garotos da base, em vez de repetir jogadores de outro clube. */
export function withYouth(squad: readonly Card[], club: Pick<Club, 'id' | 'name' | 'strength'>): Card[] {
  const rng: Rng = { seed: seedOf('base', club.id) }
  const used = new Set(squad.map((c) => c.name))
  const full = [...squad]
  const free = [...squad]
  const add = (pos: Position): void => {
    const ovr = clampRating(club.strength - 7 + next(rng) * 6)
    full.push({ id: `base-${club.id}-${full.length}`, name: freshName(rng, used), club: club.name, pos, ovr, rarity: 'bronze', era: 'base', attrs: attributesFor(pos, ovr, rng) })
  }
  for (const { pos } of slotsOf(DEFAULT_FORMATION)) {
    const i = free.findIndex((c) => c.pos === pos)
    if (i >= 0) free.splice(i, 1)
    else add(pos)
  }
  for (const pos of EXTRA) if (full.length < SQUAD_SIZE) add(pos)
  return full
}
