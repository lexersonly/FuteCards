import type { Card, Catalog, Club } from '../../shared/types'
import { DEFAULT_FORMATION, FORMATIONS, pickLineup } from '../collection/formations'
import { isCurrent } from '../market/world'
import { withYouth } from '../players/generate'
import { fullAttributes } from '../players/attributes'
import type { TeamInput } from './types'

const toPlayer = (card: Card): TeamInput['starters'][number] => ({ id: card.id, name: card.name, natural: card.pos, ovr: card.ovr, attrs: fullAttributes(card) })

export function teamFromCards(club: Pick<Club, 'name' | 'short' | 'colors'>, formation: string, starters: Card[], bench: Card[]): TeamInput {
  return { name: club.name, short: club.short, colors: club.colors, formation, starters: starters.map(toPlayer), bench: bench.map(toPlayer) }
}

/** Adversário controlado pela máquina, com quem está no clube neste save. */
export function rivalTeam(catalog: Catalog, club: Club): TeamInput {
  const cards = withYouth(catalog.cards.filter((c) => isCurrent(c) && c.club === club.name), club)
  const names = Object.keys(FORMATIONS)
  const formation = names[[...club.id].reduce((sum, ch) => sum + ch.charCodeAt(0), 0) % names.length] ?? DEFAULT_FORMATION
  const lineup = pickLineup(cards, formation)
  const byId = (id: string): Card => cards.find((c) => c.id === id)!
  return teamFromCards(club, formation, lineup.starters.map(byId), lineup.bench.map(byId))
}
