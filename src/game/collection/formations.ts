import type { Card, Position } from '../../shared/types'

/** x: 0 = próprio gol, 1 = gol adversário. y: 0 = lado esquerdo, 1 = lado direito. */
export interface Slot {
  pos: Position
  x: number
  y: number
}

const s = (pos: Position, x: number, y: number): Slot => ({ pos, x, y })
const back4 = [s('GOL', 0.04, 0.5), s('LE', 0.27, 0.13), s('ZAG', 0.2, 0.37), s('ZAG', 0.2, 0.63), s('LD', 0.27, 0.87)]

export const FORMATIONS: Record<string, Slot[]> = {
  '4-3-3': [...back4, s('VOL', 0.4, 0.5), s('MC', 0.52, 0.3), s('MEI', 0.56, 0.68), s('PE', 0.76, 0.15), s('CA', 0.84, 0.5), s('PD', 0.76, 0.85)],
  '4-4-2': [...back4, s('VOL', 0.42, 0.38), s('MC', 0.45, 0.62), s('MEI', 0.6, 0.15), s('MEI', 0.6, 0.85), s('ATA', 0.8, 0.38), s('CA', 0.82, 0.62)],
  '4-2-3-1': [...back4, s('VOL', 0.4, 0.37), s('VOL', 0.4, 0.63), s('PE', 0.66, 0.15), s('MEI', 0.64, 0.5), s('PD', 0.66, 0.85), s('CA', 0.84, 0.5)],
  '3-5-2': [s('GOL', 0.04, 0.5), s('ZAG', 0.2, 0.25), s('ZAG', 0.18, 0.5), s('ZAG', 0.2, 0.75), s('LE', 0.48, 0.08), s('VOL', 0.4, 0.36), s('MC', 0.44, 0.64), s('MEI', 0.6, 0.5), s('LD', 0.48, 0.92), s('ATA', 0.8, 0.37), s('CA', 0.82, 0.63)],
  '5-3-2': [s('GOL', 0.04, 0.5), s('LE', 0.28, 0.08), s('ZAG', 0.2, 0.28), s('ZAG', 0.17, 0.5), s('ZAG', 0.2, 0.72), s('LD', 0.28, 0.92), s('VOL', 0.42, 0.5), s('MC', 0.5, 0.27), s('MEI', 0.54, 0.73), s('ATA', 0.78, 0.38), s('CA', 0.8, 0.62)],
}

export const DEFAULT_FORMATION = '4-3-3'

export function slotsOf(formation: string): Slot[] {
  return FORMATIONS[formation] ?? FORMATIONS[DEFAULT_FORMATION]!
}

const NEIGHBORS: Record<Position, Position[]> = {
  GOL: [],
  LD: ['LE', 'ZAG', 'PD'],
  LE: ['LD', 'ZAG', 'PE'],
  ZAG: ['VOL', 'LD', 'LE'],
  VOL: ['MC', 'ZAG'],
  MC: ['VOL', 'MEI'],
  MEI: ['MC', 'PD', 'PE', 'ATA'],
  PD: ['PE', 'ATA', 'MEI'],
  PE: ['PD', 'ATA', 'MEI'],
  ATA: ['CA', 'PD', 'PE', 'MEI'],
  CA: ['ATA'],
}

/** Quanto do atributo o jogador entrega fora da posição natural. */
export function positionFit(natural: Position, played: Position): number {
  if (natural === played) return 1
  if (natural === 'GOL' || played === 'GOL') return 0.35
  return NEIGHBORS[played].includes(natural) ? 0.95 : 0.82
}

/** Escolhe os 11 melhores para a formação; o resto (até 9) vira banco. */
export function pickLineup(cards: readonly Card[], formation: string): { starters: string[]; bench: string[] } {
  const slots = slotsOf(formation)
  const free = new Set(cards)
  const starters: string[] = new Array<string>(slots.length)
  // Goleiro e posições com menos opções primeiro, para ninguém roubar a vaga de quem só joga ali.
  const order = slots
    .map((slot, index) => ({ slot, index, options: cards.filter((c) => c.pos === slot.pos).length }))
    .sort((a, b) => Number(b.slot.pos === 'GOL') - Number(a.slot.pos === 'GOL') || a.options - b.options)
  for (const { slot, index } of order) {
    // Quem é da posição tem preferência; improvisar só quando falta opção.
    const natural = [...free].filter((c) => c.pos === slot.pos)
    let best: Card | undefined
    for (const card of natural.length ? natural : free) {
      if (!best || card.ovr * positionFit(card.pos, slot.pos) > best.ovr * positionFit(best.pos, slot.pos)) best = card
    }
    if (!best) throw new Error('São necessários ao menos 11 jogadores')
    free.delete(best)
    starters[index] = best.id
  }
  const rest = [...free].sort((a, b) => b.ovr - a.ovr)
  const keeper = rest.find((c) => c.pos === 'GOL')
  const bench = [...(keeper ? [keeper] : []), ...rest.filter((c) => c !== keeper)].slice(0, 9)
  return { starters, bench: bench.map((c) => c.id) }
}

export function teamOverall(cards: readonly Card[], formation: string): number {
  const slots = slotsOf(formation)
  const total = cards.reduce((sum, card, i) => sum + card.ovr * positionFit(card.pos, slots[i]?.pos ?? card.pos), 0)
  return cards.length ? Math.round(total / cards.length) : 0
}
