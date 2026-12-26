import type { Card, Catalog, Position } from '../../shared/types'
import type { GameState, World } from '../../shared/save-schema'
import { chance, next, pick, seedOf, weighted, type Rng } from '../../shared/rng'
import { marketValue } from './value'

/** Jogador em atividade: tem clube e é contratado no mercado. Os demais são lendas, só em pacotes. */
export const isCurrent = (card: Pick<Card, 'era'>): boolean => card.era === 'atual' || card.era === 'demo'

const NEWS_LIMIT = 30
const OFFER_DAYS = 2
const MAX_OFFERS = 3

type Line = 'gol' | 'defesa' | 'meio' | 'ataque'
const LINE: Record<Position, Line> = { GOL: 'gol', LD: 'defesa', LE: 'defesa', ZAG: 'defesa', VOL: 'meio', MC: 'meio', MEI: 'meio', PD: 'ataque', PE: 'ataque', ATA: 'ataque', CA: 'ataque' }

function shuffle<T>(rng: Rng, items: readonly T[]): T[] {
  const out = [...items]
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(next(rng) * (i + 1))
    ;[out[i], out[j]] = [out[j]!, out[i]!]
  }
  return out
}

/** Troca um dos craques de um clube por alguém parecido do outro. */
function swap(rng: Rng, cards: readonly Card[], clubs: Record<string, string>, a: string, b: string, locked: ReadonlySet<string>): string | null {
  const squad = (club: string): Card[] => cards.filter((c) => clubs[c.id] === club && !locked.has(c.id)).sort((x, y) => y.ovr - x.ovr)
  const stars = squad(a).slice(0, 4)
  if (!stars.length) return null
  const star = weighted(rng, stars, (c) => 5 - stars.indexOf(c) + (c === stars[0] ? 3 : 0))
  const other = squad(b).filter((c) => LINE[c.pos] === LINE[star.pos]).sort((x, y) => Math.abs(x.ovr - star.ovr) - Math.abs(y.ovr - star.ovr))[0]
  if (!other) return null
  clubs[star.id] = b
  clubs[other.id] = a
  return `${star.name} trocou o ${a} pelo ${b}. ${other.name} fez o caminho contrário.`
}

/**
 * Cada save tem o seu futebol: os elencos são os originais, mas um craque
 * de cada clube começa em outro lugar. `owned` são jogadores que já são do usuário.
 */
export function createWorld(catalog: Catalog, seed: number, userClub: string, owned: readonly string[] = []): World {
  const cards = catalog.cards.filter(isCurrent)
  const locked = new Set(owned)
  const clubs: Record<string, string> = {}
  for (const card of cards) clubs[card.id] = locked.has(card.id) ? userClub : card.club
  const rng: Rng = { seed: seedOf(seed, 'mundo') }
  const names = shuffle(rng, catalog.clubs.map((c) => c.name))
  const news: string[] = []
  const best = (club: string): number => Math.max(0, ...cards.filter((c) => clubs[c.id] === club).map((c) => c.ovr))
  for (let i = 0; i + 1 < names.length; i += 2) {
    // Quem tem o maior craque é quem o perde: é a troca que muda o campeonato.
    const [a, b] = [names[i]!, names[i + 1]!].sort((x, y) => best(y) - best(x)) as [string, string]
    const text = swap(rng, cards, clubs, a, b, locked) ?? swap(rng, cards, clubs, b, a, locked)
    if (text) news.push(text)
  }
  // Se o clube escolhido mudou, essa é a primeira notícia que interessa.
  news.sort((x, y) => Number(y.includes(userClub)) - Number(x.includes(userClub)))
  return { seed, day: 1, clubs, talks: {}, offers: [], news }
}

/** Devolve o catálogo com cada jogador no clube em que ele está neste save. */
export function applyWorld(catalog: Catalog, clubs: World['clubs']): Catalog {
  return { ...catalog, cards: catalog.cards.map((c) => (clubs[c.id] === undefined || clubs[c.id] === c.club ? c : { ...c, club: clubs[c.id]! })) }
}

/** Uma rodada passa a cada partida: conversas reabrem, clubes negociam entre si e chegam propostas. */
export function advanceDay(state: GameState, catalog: Catalog): GameState {
  const day = state.world.day + 1
  const rng: Rng = { seed: seedOf(state.world.seed, day, 'rodada') }
  const cards = catalog.cards.filter(isCurrent)
  const clubs = { ...state.world.clubs }
  const mine = new Set(Object.keys(state.owned))
  const others = catalog.clubs.map((c) => c.name).filter((name) => name !== state.club.name)
  const news: string[] = []
  if (others.length > 1 && chance(rng, 0.7)) {
    const [a, b] = shuffle(rng, others)
    const text = swap(rng, cards, clubs, a!, b!, mine)
    if (text) news.push(text)
  }
  const offers = state.world.offers.filter((o) => o.until >= day && mine.has(o.cardId))
  const targets = cards.filter((c) => mine.has(c.id) && !offers.some((o) => o.cardId === c.id))
  if (others.length && targets.length && offers.length < MAX_OFFERS && chance(rng, 0.45)) {
    const card = pick(rng, targets)
    const club = pick(rng, others)
    offers.push({ cardId: card.id, club, price: Math.round((marketValue(card.ovr) * (0.9 + next(rng) * 0.6)) / 10) * 10, until: day + OFFER_DAYS })
    news.push(`${club} quer contratar ${card.name}.`)
  }
  return { ...state, world: { ...state.world, day, clubs, talks: {}, offers, news: [...news, ...state.world.news].slice(0, NEWS_LIMIT) } }
}
