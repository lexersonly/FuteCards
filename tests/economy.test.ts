import { describe, expect, it } from 'vitest'
import { createDemoCatalog } from '../src/game/collection/demo'
import { pickLineup, slotsOf } from '../src/game/collection/formations'
import { createGame } from '../src/game/career/new-game'
import { applyMatchResult } from '../src/game/economy/rewards'
import { openPack, PACKS } from '../src/game/packs/packs'
import { gameStateSchema } from '../src/shared/save-schema'

const catalog = createDemoCatalog()
const club = { ...catalog.clubs[0]!, custom: false }
const game = createGame(catalog, club, 'base')

describe('pacotes', () => {
  it('as chances de cada pacote somam 100', () => {
    for (const pack of PACKS) expect(Object.values(pack.odds).reduce((a, b) => a + b, 0)).toBe(100)
  })
  it('recusa sem saldo e não muda nada', () => {
    expect(openPack({ ...game, coins: 399 }, 'bronze', catalog.cards, { seed: 1 })).toEqual({ ok: false, reason: 'saldo-insuficiente' })
  })
  it('cobra uma vez, entrega as cartas e não altera o estado anterior', () => {
    const before = structuredClone(game)
    const result = openPack(game, 'bronze', catalog.cards, { seed: 5 })
    expect(game).toEqual(before)
    if (!result.ok) throw new Error('deveria abrir')
    expect(result.pulls).toHaveLength(3)
    expect(result.state.coins).toBe(game.coins - 400 + result.pulls.reduce((s, p) => s + p.refund, 0))
    for (const { card } of result.pulls) expect(result.state.owned[card.id]).toBeGreaterThan(0)
    gameStateSchema.parse(result.state)
  })
  it('respeita as chances anunciadas', () => {
    const count: Record<string, number> = {}
    const rng = { seed: 77 }
    for (let i = 0; i < 4000; i++) {
      const r = openPack({ ...game, coins: 1e6 }, 'bronze', catalog.cards, rng)
      if (r.ok) for (const p of r.pulls) count[p.card.rarity] = (count[p.card.rarity] ?? 0) + 1
    }
    expect(count['bronze']! / 12000).toBeCloseTo(0.45, 1)
    expect(count['ouro']! / 12000).toBeCloseTo(0.14, 1)
  })
})

describe('recompensa e começo de jogo', () => {
  it('paga cada partida uma única vez', () => {
    const once = applyMatchResult(game, 'x', 2, 1)
    expect(once.coins).toBe(game.coins + 680)
    expect(applyMatchResult(once, 'x', 2, 1)).toBe(once)
    expect(once.record.wins).toBe(1)
  })
  it('cria um elenco completo nos dois modos, inclusive com time próprio', () => {
    for (const mode of ['base', 'zero'] as const) for (const c of [club, { ...club, name: 'Meu Time', custom: true }]) {
      const g = createGame(catalog, c, mode)
      gameStateSchema.parse(g)
      expect(new Set([...g.squad.starters, ...g.squad.bench]).size).toBe(g.squad.starters.length + g.squad.bench.length)
      expect(catalog.cards.find((x) => x.id === g.squad.starters[0])!.pos).toBe('GOL')
    }
  })
  it('escala cada um na sua posição quando há opções', () => {
    const { starters } = pickLineup(catalog.cards, '4-3-3')
    slotsOf('4-3-3').forEach((slot, i) => expect(catalog.cards.find((c) => c.id === starters[i])!.pos).toBe(slot.pos))
  })
})
