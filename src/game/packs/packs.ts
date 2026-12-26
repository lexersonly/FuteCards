import type { Card, Rarity } from '../../shared/types'
import type { GameState } from '../../shared/save-schema'
import { pick, weighted, type Rng } from '../../shared/rng'

export interface PackType {
  id: string
  name: string
  price: number
  size: number
  /** Chance de cada raridade, em %. Soma 100. */
  odds: Partial<Record<Rarity, number>>
}

export const PACKS: PackType[] = [
  { id: 'bronze', name: 'Bronze', price: 400, size: 3, odds: { bronze: 45, prata: 40, ouro: 14, especial: 1 } },
  { id: 'prata', name: 'Prata', price: 900, size: 3, odds: { prata: 50, ouro: 42, especial: 6, lenda: 2 } },
  { id: 'ouro', name: 'Ouro', price: 1800, size: 4, odds: { ouro: 70, especial: 18, lenda: 11, icone: 1 } },
  { id: 'lenda', name: 'Lendas', price: 4500, size: 3, odds: { especial: 35, lenda: 60, icone: 5 } },
]

const DUPLICATE_REFUND: Record<Rarity, number> = { bronze: 40, prata: 80, ouro: 180, especial: 420, lenda: 600, icone: 1500 }

export interface PulledCard {
  card: Card
  duplicate: boolean
  refund: number
}

export type PackResult =
  | { ok: true; state: GameState; pulls: PulledCard[] }
  | { ok: false; reason: 'saldo-insuficiente' | 'pacote-inexistente' }

/** Cobra e entrega na mesma operação: ou tudo acontece, ou nada muda. */
export function openPack(state: GameState, packId: string, pool: readonly Card[], rng: Rng): PackResult {
  const pack = PACKS.find((p) => p.id === packId)
  if (!pack) return { ok: false, reason: 'pacote-inexistente' }
  if (state.coins < pack.price) return { ok: false, reason: 'saldo-insuficiente' }

  // Raridades sem carta no catálogo saem do sorteio, em vez de gerar pacote vazio.
  const odds = (Object.entries(pack.odds) as [Rarity, number][]).filter(([r]) => pool.some((c) => c.rarity === r))
  const owned = { ...state.owned }
  let coins = state.coins - pack.price
  const pulls: PulledCard[] = []
  for (let i = 0; i < pack.size; i++) {
    const rarity = odds.length ? weighted(rng, odds, ([, w]) => w)[0] : null
    const card = pick(rng, rarity ? pool.filter((c) => c.rarity === rarity) : pool)
    const duplicate = owned[card.id] !== undefined
    const refund = duplicate ? DUPLICATE_REFUND[card.rarity] : 0
    owned[card.id] = (owned[card.id] ?? 0) + 1
    coins += refund
    pulls.push({ card, duplicate, refund })
  }
  return { ok: true, state: { ...state, coins, owned, packsOpened: state.packsOpened + 1 }, pulls }
}
