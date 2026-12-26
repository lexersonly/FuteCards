import type { Attributes, Card, Catalog, Club, Position, Rarity } from '../../shared/types'
import { next, pick, type Rng } from '../../shared/rng'

/** Elenco fictício: permite jogar logo após clonar, sem nenhum recurso externo. */
const CLUBS: Club[] = [
  { id: 'aurora', name: 'Aurora FC', short: 'AUR', colors: ['#f4f4f5', '#18181b'], strength: 80 },
  { id: 'serrano', name: 'Serrano do Sul', short: 'SER', colors: ['#1d4ed8', '#e0e7ff'], strength: 77 },
  { id: 'litoral', name: 'Litoral AC', short: 'LIT', colors: ['#0d9488', '#f0fdfa'], strength: 75 },
  { id: 'cerrado', name: 'Cerrado EC', short: 'CER', colors: ['#ca8a04', '#1c1917'], strength: 73 },
  { id: 'ferroviario', name: 'Ferro Paulista', short: 'FER', colors: ['#b91c1c', '#fef2f2'], strength: 71 },
  { id: 'ribeira', name: 'Ribeira SC', short: 'RIB', colors: ['#15803d', '#f0fdf4'], strength: 69 },
]
const FIRST = ['Caio', 'Davi', 'Enzo', 'Heitor', 'Iago', 'João', 'Kauê', 'Luan', 'Murilo', 'Nando', 'Otávio', 'Ravi', 'Samuel', 'Téo', 'Vitor', 'Yan']
const LAST = ['Abreu', 'Barreto', 'Cardim', 'Duarte', 'Esteves', 'Farias', 'Goulart', 'Lacerda', 'Moura', 'Nogueira', 'Peixoto', 'Queiroz', 'Rezende', 'Sales', 'Teles', 'Vidal']
const ROSTER: Position[] = ['GOL', 'GOL', 'LD', 'LE', 'ZAG', 'ZAG', 'ZAG', 'VOL', 'VOL', 'MC', 'MC', 'MEI', 'MEI', 'PD', 'PE', 'ATA', 'CA', 'CA']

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

const clamp = (v: number): number => Math.max(20, Math.min(99, Math.round(v)))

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
      const draw = (): string => `${pick(rng, FIRST)} ${pick(rng, LAST)}`
      let name = draw()
      while (used.has(name)) name = draw()
      used.add(name)
      const star = index % 8 === 3 ? 7 : 0
      const ovr = clamp(club.strength - 6 + next(rng) * 11 + star)
      const attrs = Object.fromEntries(
        Object.entries(PROFILE[pos]).map(([key, delta]) => [key, clamp(ovr + delta + next(rng) * 6 - 3)]),
      ) as unknown as Attributes
      cards.push({ id: `demo-${club.id}-${index}`, name, club: club.name, pos, ovr, rarity: rarityFor(ovr), era: 'demo', attrs })
    })
  }
  return { source: 'demo', cards, clubs: CLUBS, photos: {}, thumbs: {}, actions: {}, actionThumbs: {}, shields: {}, covers: [], banners: [] }
}
