import { describe, expect, it } from 'vitest'
import { createDemoCatalog } from '../src/game/collection/demo'
import { FORMATIONS } from '../src/game/collection/formations'
import { changeFormation, createMatch, playerPoint, step, substitute, toggleOrder } from '../src/game/match/engine'
import { rivalTeam } from '../src/game/match/from-cards'
import type { MatchEvent, MatchState, Order } from '../src/game/match/types'

const catalog = createDemoCatalog()
const team = (i: number) => rivalTeam(catalog, catalog.clubs[i]!)
const play = (match: MatchState): MatchEvent[] => {
  const events: MatchEvent[] = []
  for (let i = 0; i < 2000 && !match.finished; i++) events.push(...step(match))
  return events
}
const many = (count: number, orders: Order[] = [], home = 0, away = 0) =>
  Array.from({ length: count }, (_, i) => {
    const match = createMatch(`m${i}`, team(home), { ...team(away) }, i * 7919 + 1, null)
    orders.forEach((o) => toggleOrder(match, 0, o))
    return { match, events: play(match) }
  })
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length

describe('partida', () => {
  it('repete exatamente o mesmo jogo com a mesma semente', () => {
    const run = () => { const m = createMatch('a', team(0), team(1), 42); return { events: play(m), m } }
    expect(run()).toEqual(run())
  })

  it('termina, e o placar bate com os gols menos os anulados', () => {
    for (const { match, events } of many(150)) {
      expect(match.finished).toBe(true)
      expect(events.filter((e) => e.type === 'fulltime')).toHaveLength(1)
      for (const side of [0, 1] as const) {
        const goals = events.filter((e) => e.type === 'goal' && e.side === side).length
        const annulled = events.filter((e) => e.type === 'var-annulled' && e.side === side && e.text.startsWith('Gol')).length
        expect(match.teams[side].score).toBe(goals - annulled)
      }
    }
  })

  it('mantém a bola com alguém em campo e dentro do gramado', () => {
    const match = createMatch('b', team(0), team(1), 9)
    while (!match.finished) {
      step(match)
      expect(match.teams[match.possession].players[match.holder]).toBeDefined()
      for (const v of [match.ball.x, match.ball.y]) { expect(v).toBeGreaterThanOrEqual(0); expect(v).toBeLessThanOrEqual(1) }
    }
  })

  it('produz números de futebol e todos os lances pedidos', () => {
    const runs = many(300)
    const total = (type: MatchEvent['type']) => mean(runs.map((r) => r.events.filter((e) => e.type === type).length))
    const stats = Object.fromEntries((['goal', 'shot', 'foul', 'yellow', 'red', 'offside', 'corner', 'penalty', 'var-check', 'injury', 'cross', 'pass'] as const).map((t) => [t, +total(t).toFixed(2)]))
    console.info('média por jogo', stats)
    expect(stats.goal).toBeGreaterThan(1.9); expect(stats.goal).toBeLessThan(3.6)
    expect(stats.shot).toBeGreaterThan(14); expect(stats.shot).toBeLessThan(34)
    expect(stats.foul).toBeGreaterThan(12); expect(stats.foul).toBeLessThan(36)
    expect(stats.offside).toBeGreaterThan(1); expect(stats.offside).toBeLessThan(8)
    expect(stats.red).toBeLessThan(0.6)
    for (const v of Object.values(stats)) expect(v).toBeGreaterThan(0)
  })

  it('favorece o time mais forte', () => {
    const runs = many(200, [], 0, 5)
    expect(mean(runs.map((r) => r.match.teams[0].score - r.match.teams[1].score))).toBeGreaterThan(0.4)
  })

  it('cada ordem muda o jogo', () => {
    const base = many(150)
    const stat = (runs: typeof base, key: 'shots' | 'passes' | 'fouls') => mean(runs.map((r) => r.match.teams[0].stats[key]))
    const crosses = (runs: typeof base) => mean(runs.map((r) => r.events.filter((e) => e.type === 'cross' && e.side === 0).length))
    const wide = (runs: typeof base) => mean(runs.map((r) => { const p = r.events.filter((e) => e.type === 'pass' && e.side === 0); return p.filter((e) => Math.abs(e.ball!.y - 0.5) > 0.24).length / p.length }))
    expect(stat(many(150, ['chutar']), 'shots')).toBeGreaterThan(stat(base, 'shots'))
    expect(stat(many(150, ['passar']), 'passes')).toBeGreaterThan(stat(base, 'passes'))
    expect(crosses(many(150, ['cruzar']))).toBeGreaterThan(crosses(base))
    expect(wide(many(150, ['pontas']))).toBeGreaterThan(wide(many(150, ['meio'])))
    expect(stat(many(150, ['atacar']), 'shots')).toBeGreaterThan(stat(many(150, ['defender']), 'shots'))
    expect(mean(many(150, ['pressionar']).map((r) => mean(r.match.teams[0].players.map((p) => p.energy))))).toBeLessThan(mean(base.map((r) => mean(r.match.teams[0].players.map((p) => p.energy)))))
  })
})

describe('comando do técnico', () => {
  it('não deixa ordens opostas ativas juntas', () => {
    const match = createMatch('c', team(0), team(1), 1)
    toggleOrder(match, 0, 'atacar'); toggleOrder(match, 0, 'pressionar'); toggleOrder(match, 0, 'defender')
    expect(match.teams[0].orders).toEqual(['pressionar', 'defender'])
    toggleOrder(match, 0, 'defender')
    expect(match.teams[0].orders).toEqual(['pressionar'])
  })

  it('limita a cinco trocas e quem sai não volta', () => {
    const match = createMatch('d', team(0), team(1), 1)
    const out = match.teams[0].players[5]!.id
    for (let i = 0; i < 5; i++) expect(typeof substitute(match, 0, match.teams[0].players[5 + i]!.id, match.teams[0].bench[0]!.id)).toBe('object')
    expect(substitute(match, 0, match.teams[0].players[1]!.id, match.teams[0].bench[0]!.id)).toBe('sem-trocas')
    expect([...match.teams[0].players, ...match.teams[0].bench].some((p) => p.id === out)).toBe(false)
  })

  it('mudar a formação reposiciona os mesmos onze', () => {
    for (const formation of Object.keys(FORMATIONS)) {
      const match = createMatch('e', team(0), team(1), 3)
      for (let i = 0; i < 40; i++) step(match)
      const ids = match.teams[0].players.map((p) => p.id).sort()
      changeFormation(match, 0, formation)
      expect(match.teams[0].players.map((p) => p.id).sort()).toEqual(ids)
      expect(match.teams[0].players[0]!.natural).toBe('GOL')
      expect(new Set(match.teams[0].players.map((_, i) => JSON.stringify(playerPoint(match, 0, i)))).size).toBe(11)
      play(match)
      expect(match.finished).toBe(true)
    }
  })
})
