import type { Card, Catalog, Club } from '../../shared/types'
import type { GameState } from '../../shared/save-schema'
import { DEFAULT_FORMATION, pickLineup, positionFit, slotsOf } from '../collection/formations'
import { STARTING_COINS } from '../economy/rewards'
import { applyWorld, createWorld, isCurrent } from '../market/world'

export type StartMode = 'base' | 'zero'
const FIRST_SQUAD = 16

/** Garante 11 + banco: usa os jogadores do clube e completa com os mais modestos do mercado. */
export function initialSquad(catalog: Catalog, clubName: string, mode: StartMode): Card[] {
  const current = catalog.cards.filter(isCurrent)
  const byOvr = [...current].sort((a, b) => a.ovr - b.ovr)
  const squad = mode === 'base' ? current.filter((c) => c.club === clubName) : []
  const add = (card: Card | undefined): void => {
    if (card && !squad.includes(card)) squad.push(card)
  }
  const taken = new Set<Card>()
  for (const slot of slotsOf(DEFAULT_FORMATION)) {
    const own = squad.find((c) => !taken.has(c) && positionFit(c.pos, slot.pos) >= 0.95)
    const chosen = own ?? byOvr.find((c) => !taken.has(c) && !squad.includes(c) && positionFit(c.pos, slot.pos) >= 0.95)
    if (chosen) taken.add(chosen)
    add(chosen)
  }
  for (const card of byOvr) {
    if (squad.length >= FIRST_SQUAD) break
    add(card)
  }
  return squad
}

export function createGame(catalog: Catalog, club: Pick<Club, 'name' | 'short' | 'colors'> & { custom: boolean }, mode: StartMode, seed: number): GameState {
  const world = createWorld(catalog, seed, club.name)
  const cards = initialSquad(applyWorld(catalog, world.clubs), club.name, mode)
  // Começando do zero, o elenco antigo do clube fica livre no mercado.
  for (const [id, name] of Object.entries(world.clubs)) if (name === club.name) world.clubs[id] = ''
  for (const card of cards) world.clubs[card.id] = club.name
  const { starters, bench } = pickLineup(cards, DEFAULT_FORMATION)
  return {
    club: { name: club.name, short: club.short, colors: club.colors, custom: club.custom },
    coins: mode === 'zero' ? STARTING_COINS * 2 : STARTING_COINS,
    owned: Object.fromEntries(cards.map((c) => [c.id, 1])),
    squad: { formation: DEFAULT_FORMATION, starters, bench },
    coverId: catalog.covers[0]?.id ?? null,
    bannerId: catalog.banners[0]?.id ?? null,
    record: { wins: 0, draws: 0, losses: 0, goalsFor: 0, goalsAgainst: 0 },
    packsOpened: 0,
    lastRewardedMatch: null,
    world,
  }
}

/** Saves de antes do mercado ganham um mundo, sem mexer no elenco que a pessoa já tem. */
export function withWorld(state: GameState, catalog: Catalog, seed: number): GameState {
  if (state.world.day > 0) return state
  return { ...state, world: createWorld(catalog, seed, state.club.name, Object.keys(state.owned)) }
}
