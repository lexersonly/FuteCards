import type { Card, Rarity } from '../../shared/types'
import type { GameState } from '../../shared/save-schema'
import { pick, weighted, type Rng } from '../../shared/rng'
import { isCurrent } from '../market/world'

export interface PackType {
  id: string
  name: string
  about: string
  price: number
  size: number
  /** Só cartas desta década; sem ela, qualquer lenda. */
  era?: string
  /** Chance de cada raridade, em %. Soma 100. */
  odds: Partial<Record<Rarity, number>>
}

const decade = (era: string, name: string, about: string): PackType => ({ id: era, name, about, era, price: 6500, size: 3, odds: { lenda: 95, icone: 5 } })

/** Pacotes trazem só lendas. Quem está em atividade é contratado no mercado. */
export const PACKS: PackType[] = [
  { id: 'resenha', name: 'Resenha', about: 'Uma lenda de qualquer época', price: 2500, size: 1, odds: { lenda: 97, icone: 3 } },
  { id: 'eternos', name: 'Eternos', about: 'A melhor chance de tirar um ícone', price: 12000, size: 3, odds: { lenda: 75, icone: 25 } },
  decade('1970s', 'Anos 70', 'Só craques dos anos 70'),
  decade('1980s', 'Anos 80', 'Só craques dos anos 80'),
  decade('1990s', 'Anos 90', 'Só craques dos anos 90'),
  decade('2000s', 'Anos 2000', 'Só craques dos anos 2000'),
  decade('2010s', 'Anos 2010', 'Só craques dos anos 2010'),
]

const DUPLICATE_REFUND: Record<Rarity, number> = { bronze: 40, prata: 80, ouro: 180, especial: 420, lenda: 900, icone: 2500 }

export interface PulledCard {
  card: Card
  duplicate: boolean
  refund: number
}

export type PackResult =
  | { ok: true; state: GameState; pulls: PulledCard[] }
  | { ok: false; reason: 'saldo-insuficiente' | 'pacote-inexistente' }

export const packPool = (pack: PackType, cards: readonly Card[]): Card[] => cards.filter((c) => !isCurrent(c) && (!pack.era || c.era === pack.era))

/** Chances que valem de verdade: raridade sem carta no catálogo sai do sorteio. */
export function realOdds(pack: PackType, cards: readonly Card[]): [Rarity, number][] {
  const pool = packPool(pack, cards)
  const odds = (Object.entries(pack.odds) as [Rarity, number][]).filter(([r]) => pool.some((c) => c.rarity === r))
  const total = odds.reduce((sum, [, w]) => sum + w, 0)
  return odds.map(([r, w]) => [r, Math.round((w / total) * 100)])
}

/** Cobra e entrega na mesma operação: ou tudo acontece, ou nada muda. */
export function openPack(state: GameState, packId: string, cards: readonly Card[], rng: Rng): PackResult {
  const pack = PACKS.find((p) => p.id === packId)
  const odds = pack ? realOdds(pack, cards) : []
  if (!pack || !odds.length) return { ok: false, reason: 'pacote-inexistente' }
  if (state.coins < pack.price) return { ok: false, reason: 'saldo-insuficiente' }

  const pool = packPool(pack, cards)
  const owned = { ...state.owned }
  let coins = state.coins - pack.price
  const pulls: PulledCard[] = []
  for (let i = 0; i < pack.size; i++) {
    const [rarity] = weighted(rng, odds, ([, w]) => w)
    const card = pick(rng, pool.filter((c) => c.rarity === rarity))
    const duplicate = owned[card.id] !== undefined
    const refund = duplicate ? DUPLICATE_REFUND[card.rarity] : 0
    owned[card.id] = (owned[card.id] ?? 0) + 1
    coins += refund
    pulls.push({ card, duplicate, refund })
  }
  return { ok: true, state: { ...state, coins, owned, packsOpened: state.packsOpened + 1 }, pulls }
}
