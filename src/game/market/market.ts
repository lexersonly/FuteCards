import type { Card, Catalog } from '../../shared/types'
import type { GameState, World } from '../../shared/save-schema'
import { next, seedOf } from '../../shared/rng'
import { pickLineup, teamOverall } from '../collection/formations'
import { marketValue } from './value'
import { isCurrent } from './world'

export const MIN_SQUAD = 14
const MAX_TRIES = 3
const BENCH = 9
const round = (v: number): number => Math.round(v / 10) * 10

export type Refusal = 'saldo-insuficiente' | 'nao-esta-a-venda' | 'conversa-encerrada' | 'elenco-minimo' | 'unico-goleiro' | 'proposta-expirou'
export type Outcome<T = object> = ({ ok: true; state: GameState } & T) | { ok: false; reason: Refusal }

export interface Quote {
  value: number
  /** Pedida atual do clube, já considerando a conversa. */
  ask: number
  /** Multa rescisória: paga, o clube não pode recusar. */
  clause: number
  /** Querendo sair: aceita menos nesta rodada. */
  listed: boolean
  /** Acha o seu time pequeno para ele e cobra mais. */
  demanding: boolean
  freeAgent: boolean
  triesLeft: number
  closed: boolean
}

const luck = (world: World, id: string, what: string): number => next({ seed: seedOf(world.seed, world.day, id, what) })

const overallOf = (state: GameState, cards: readonly Card[]): number => {
  const byId = new Map(cards.map((c) => [c.id, c]))
  return teamOverall(state.squad.starters.map((id) => byId.get(id)).filter((c) => c !== undefined), state.squad.formation)
}

/** O mínimo que o clube aceita. Fica escondido do jogador: descobrir é a graça da negociação. */
function terms(state: GameState, catalog: Catalog, card: Card): { floor: number; quote: Quote } {
  const { world } = state
  const value = marketValue(card.ovr)
  const freeAgent = card.club === ''
  const rank = catalog.cards.filter((c) => isCurrent(c) && c.club === card.club && c.ovr > card.ovr).length
  const listed = !freeAgent && luck(world, card.id, 'vitrine') < 0.08
  const demanding = card.ovr - overallOf(state, catalog.cards) > 5
  const importance = freeAgent ? 0 : [0.35, 0.2, 0.1][rank] ?? 0
  const base = value * (freeAgent ? 0.75 : 1 + importance) * (listed ? 0.78 : 1) * (demanding ? 1.15 : 1)
  const floor = round(base * (0.9 + luck(world, card.id, 'preco') * 0.2))
  const talk = world.talks[card.id]
  const ask = talk?.ask ?? round(floor * (1.12 + luck(world, card.id, 'pedida') * 0.18))
  const tries = talk?.tries ?? 0
  return { floor, quote: { value, ask, clause: Math.max(round(value * 1.8), ask), listed, demanding, freeAgent, triesLeft: MAX_TRIES - tries, closed: talk?.closed ?? false } }
}

export const quoteFor = (state: GameState, catalog: Catalog, card: Card): Quote => terms(state, catalog, card).quote

const without = <T,>(record: Record<string, T>, id: string): Record<string, T> => Object.fromEntries(Object.entries(record).filter(([key]) => key !== id))

const canSign = (state: GameState, card: Card): boolean => isCurrent(card) && !state.owned[card.id]

const withNews = (world: World, text: string): string[] => [text, ...world.news].slice(0, 30)

function sign(state: GameState, card: Card, price: number): GameState {
  const talks = without(state.world.talks, card.id)
  const bench = state.squad.bench.length < BENCH ? [...state.squad.bench, card.id] : state.squad.bench
  const from = card.club === '' ? 'estava sem clube' : `vem do ${card.club}`
  return {
    ...state,
    coins: state.coins - price,
    owned: { ...state.owned, [card.id]: 1 },
    squad: { ...state.squad, bench },
    world: { ...state.world, talks, clubs: { ...state.world.clubs, [card.id]: state.club.name }, news: withNews(state.world, `${card.name} é reforço do ${state.club.name}: ${from} por ${price.toLocaleString('pt-BR')} moedas.`) },
  }
}

/** Proposta: o clube aceita, faz contraproposta ou encerra a conversa até a próxima rodada. */
export function makeOffer(state: GameState, catalog: Catalog, card: Card, amount: number): Outcome<{ reply: 'aceita' | 'contraproposta' | 'encerrada' }> {
  if (!canSign(state, card)) return { ok: false, reason: 'nao-esta-a-venda' }
  const { floor, quote } = terms(state, catalog, card)
  if (quote.closed) return { ok: false, reason: 'conversa-encerrada' }
  if (!Number.isInteger(amount) || amount < 0 || amount > state.coins) return { ok: false, reason: 'saldo-insuficiente' }
  if (amount >= floor) return { ok: true, reply: 'aceita', state: sign(state, card, Math.min(amount, quote.ask)) }
  const tries = MAX_TRIES - quote.triesLeft + 1
  // Proposta ofensiva acaba com a conversa na hora.
  const closed = tries >= MAX_TRIES || amount < floor * 0.55
  const ask = Math.max(floor, round(quote.ask - (quote.ask - amount) * 0.3))
  const talks = { ...state.world.talks, [card.id]: { ask, tries, closed } }
  return { ok: true, reply: closed ? 'encerrada' : 'contraproposta', state: { ...state, world: { ...state.world, talks } } }
}

export function payClause(state: GameState, catalog: Catalog, card: Card): Outcome {
  if (!canSign(state, card)) return { ok: false, reason: 'nao-esta-a-venda' }
  const { clause } = quoteFor(state, catalog, card)
  return clause > state.coins ? { ok: false, reason: 'saldo-insuficiente' } : { ok: true, state: sign(state, card, clause) }
}

/** Quem compraria o seu jogador nesta rodada. Proposta recebida vale mais que oferecer. */
export function buyerFor(state: GameState, catalog: Catalog, card: Card): { club: string; price: number; received: boolean } | null {
  const offer = state.world.offers.find((o) => o.cardId === card.id)
  if (offer) return { club: offer.club, price: offer.price, received: true }
  const clubs = catalog.clubs.filter((c) => c.name !== state.club.name)
  const club = clubs[Math.floor(luck(state.world, card.id, 'comprador') * clubs.length)]
  return club ? { club: club.name, price: round(marketValue(card.ovr) * (0.65 + luck(state.world, card.id, 'venda') * 0.25)), received: false } : null
}

export function sell(state: GameState, catalog: Catalog, card: Card): Outcome<{ price: number }> {
  if (!state.owned[card.id] || !isCurrent(card)) return { ok: false, reason: 'nao-esta-a-venda' }
  const buyer = buyerFor(state, catalog, card)
  if (!buyer) return { ok: false, reason: 'proposta-expirou' }
  const rest = catalog.cards.filter((c) => state.owned[c.id] && c.id !== card.id)
  if (rest.length < MIN_SQUAD) return { ok: false, reason: 'elenco-minimo' }
  if (!rest.some((c) => c.pos === 'GOL')) return { ok: false, reason: 'unico-goleiro' }
  const owned = without(state.owned, card.id)
  const squad = state.squad.starters.includes(card.id)
    ? { ...state.squad, ...pickLineup(rest, state.squad.formation) }
    : { ...state.squad, bench: state.squad.bench.filter((id) => id !== card.id) }
  return {
    ok: true,
    price: buyer.price,
    state: {
      ...state, owned, squad, coins: state.coins + buyer.price,
      world: {
        ...state.world,
        clubs: { ...state.world.clubs, [card.id]: buyer.club },
        offers: state.world.offers.filter((o) => o.cardId !== card.id),
        news: withNews(state.world, `${card.name} foi vendido ao ${buyer.club} por ${buyer.price.toLocaleString('pt-BR')} moedas.`),
      },
    },
  }
}

export const refuseOffer = (state: GameState, cardId: string): GameState => ({ ...state, world: { ...state.world, offers: state.world.offers.filter((o) => o.cardId !== cardId) } })
