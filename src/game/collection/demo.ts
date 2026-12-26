import type { Card, Catalog, Club, Position, Rarity } from '../../shared/types'
import { next, pick, type Rng } from '../../shared/rng'
import { attributesFor, clampRating, freshName } from '../players/generate'

/** Elenco fictício: permite jogar logo após clonar, sem nenhum recurso externo. */
const CLUBS: Club[] = [
  { id: 'aurora', name: 'Aurora FC', short: 'AUR', colors: ['#f4f4f5', '#18181b'], strength: 80 },
  { id: 'serrano', name: 'Serrano do Sul', short: 'SER', colors: ['#1d4ed8', '#e0e7ff'], strength: 77 },
  { id: 'litoral', name: 'Litoral AC', short: 'LIT', colors: ['#0d9488', '#f0fdfa'], strength: 75 },
  { id: 'cerrado', name: 'Cerrado EC', short: 'CER', colors: ['#ca8a04', '#1c1917'], strength: 73 },
  { id: 'ferroviario', name: 'Ferro Paulista', short: 'FER', colors: ['#b91c1c', '#fef2f2'], strength: 71 },
  { id: 'ribeira', name: 'Ribeira SC', short: 'RIB', colors: ['#15803d', '#f0fdf4'], strength: 69 },
]
const ROSTER: Position[] = ['GOL', 'GOL', 'LD', 'LE', 'ZAG', 'ZAG', 'ZAG', 'VOL', 'VOL', 'MC', 'MC', 'MEI', 'MEI', 'PD', 'PE', 'ATA', 'CA', 'CA']


function rarityFor(ovr: number): Rarity {
  if (ovr >= 90) return 'icone'
  if (ovr >= 86) return 'lenda'
  if (ovr >= 82) return 'especial'
  if (ovr >= 76) return 'ouro'
  return ovr >= 70 ? 'prata' : 'bronze'
}

export function createDemoCatalog(): Catalog {
  const rng: Rng = { seed: 2026 }
  const used = new Set<string>()
  const cards: Card[] = []
  for (const club of CLUBS) {
    ROSTER.forEach((pos, index) => {
      const name = freshName(rng, used)
      const star = index % 8 === 3 ? 7 : 0
      const ovr = clampRating(club.strength - 6 + next(rng) * 11 + star)
      const attrs = attributesFor(pos, ovr, rng)
      cards.push({ id: `demo-${club.id}-${index}`, name, club: club.name, pos, ovr, rarity: rarityFor(ovr), era: 'demo', attrs })
    })
  }
  for (const era of ['1970s', '1980s', '1990s', '2000s', '2010s']) {
    for (let i = 0; i < 6; i++) {
      const pos = pick(rng, ROSTER)
      const ovr = i ? 86 + Math.floor(next(rng) * 7) : 95
      cards.push({ id: `demo-${era}-${i}`, name: freshName(rng, used), club: pick(rng, CLUBS).name, pos, ovr, rarity: i ? 'lenda' : 'icone', era, attrs: attributesFor(pos, ovr, rng) })
    }
  }
  return { source: 'demo', cards, clubs: CLUBS, photos: {}, thumbs: {}, actions: {}, actionThumbs: {}, shields: {}, covers: [], banners: [] }
}
