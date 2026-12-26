import { describe, expect, it } from 'vitest'
import { createDemoCatalog } from '../src/game/collection/demo'
import { GOAL_HALF, LENGTH, MID_Y, BAR, WIDTH } from '../src/game/match/config'
import { createMatch, setInstruction, step } from '../src/game/match/engine'
import { rivalTeam } from '../src/game/match/from-cards'
import type { Instruction, Level, MatchEvent, MatchState } from '../src/game/match/types'

const catalog = createDemoCatalog()
const team = (i: number) => rivalTeam(catalog, catalog.clubs[i]!)
const play = (match: MatchState): MatchEvent[] => {
  const events: MatchEvent[] = []
  for (let i = 0; i < 20_000 && !match.finished; i++) events.push(...step(match))
  return events
}
interface Run { match: MatchState; events: MatchEvent[] }
const many = (count: number, plan: Partial<Record<Instruction, Level>> = {}, home = 1, away = 1): Run[] =>
  Array.from({ length: count }, (_, i) => {
    const match = createMatch(`m${i}`, team(home), team(away), i * 7919 + 1, null)
    for (const [key, level] of Object.entries(plan)) setInstruction(match, 0, key as Instruction, level)
    return { match, events: play(match) }
  })
const mean = (values: number[]) => values.reduce((a, b) => a + b, 0) / values.length
const count = (run: Run, type: MatchEvent['type']) => run.events.filter((e) => e.type === type).length
const base = many(20)

describe('partida', () => {
  it('repete exatamente o mesmo jogo com a mesma semente', () => {
    const run = () => { const m = createMatch('a', team(0), team(1), 42); const events = play(m); return { events, score: m.teams.map((t) => t.score), ball: m.ball, ticks: m.tick } }
    expect(run()).toEqual(run())
    const other = createMatch('a', team(0), team(1), 43)
    expect(play(other)).not.toEqual(run().events)
  })

  it('termina, e o placar bate com os gols menos os anulados', () => {
    for (const { match, events } of base) {
      expect(match.finished).toBe(true)
      expect(events.filter((e) => e.type === 'fulltime')).toHaveLength(1)
      for (const side of [0, 1] as const) {
        const goals = events.filter((e) => e.type === 'goal' && e.side === side).length
        const annulled = events.filter((e) => e.type === 'var-annulled' && e.side === side && e.text.startsWith('Gol')).length
        expect(match.teams[side].score).toBe(goals - annulled)
      }
    }
  })

  it('só é gol quando a bola cruza a linha entre as traves e por baixo do travessão', () => {
    const goals = base.flatMap((r) => r.events.filter((e) => e.type === 'goal'))
    expect(goals.length).toBeGreaterThan(20)
    const match = createMatch('g', team(1), team(1), 5, null)
    let seen = 0
    for (let i = 0; i < 40_000 && seen < 3; i++) {
      if (match.finished) break
      for (const e of step(match)) {
        if (e.type !== 'goal') continue
        seen++
        expect(Math.abs(match.goal!.y - MID_Y)).toBeLessThan(GOAL_HALF)
        expect(match.goal!.z).toBeLessThan(BAR)
        expect(match.goal!.x).toBe(e.side === 0 ? LENGTH : 0)
        // Já dentro da rede, e continua lá durante a comemoração.
        for (let k = 0; k < 20; k++) { step(match); expect(e.side === 0 ? match.ball.x : LENGTH - match.ball.x).toBeGreaterThan(LENGTH - 0.01) }
      }
    }
    for (const g of goals) expect(Math.abs(g.y! - MID_Y)).toBeLessThan(GOAL_HALF)
  })

  it('ninguém se teletransporta com a bola rolando e a bola não some', () => {
    const match = createMatch('b', team(0), team(1), 9)
    let cut = match.cut
    let last = match.teams.map((t) => t.players.map((p) => ({ p, x: p.x, y: p.y })))
    while (!match.finished) {
      const wasPlay = match.phase === 'play'
      step(match)
      for (const v of [match.ball.x, match.ball.y, match.ball.z]) expect(Number.isFinite(v)).toBe(true)
      expect(match.ball.x).toBeGreaterThan(-6); expect(match.ball.x).toBeLessThan(LENGTH + 6)
      expect(match.ball.y).toBeGreaterThan(-6); expect(match.ball.y).toBeLessThan(WIDTH + 6)
      if (wasPlay && match.phase === 'play' && cut === match.cut) {
        for (const row of last) for (const { p, x, y } of row.slice(1)) expect(Math.hypot(p.x - x, p.y - y)).toBeLessThan(2.2)
      }
      cut = match.cut
      last = match.teams.map((t) => t.players.map((p) => ({ p, x: p.x, y: p.y })))
    }
  })

  it('produz números de futebol e todos os lances pedidos', () => {
    const stats = Object.fromEntries((['goal', 'shot', 'save', 'foul', 'yellow', 'red', 'offside', 'corner', 'throw', 'penalty', 'var-check', 'injury', 'cross', 'pass', 'post'] as const).map((t) => [t, +mean(base.map((r) => count(r, t))).toFixed(2)]))
    console.info('média por jogo', stats)
    expect(stats.goal).toBeGreaterThan(2); expect(stats.goal).toBeLessThan(3.8)
    expect(stats.shot).toBeGreaterThan(15); expect(stats.shot).toBeLessThan(32)
    expect(stats.foul).toBeGreaterThan(9); expect(stats.foul).toBeLessThan(26)
    expect(stats.offside).toBeGreaterThan(1); expect(stats.offside).toBeLessThan(8)
    expect(stats.red).toBeLessThan(0.7)
    for (const type of ['save', 'yellow', 'corner', 'throw', 'cross', 'post'] as const) expect(stats[type]).toBeGreaterThan(0)
  })

  it('favorece o time mais forte, mas deixa espaço para zebra', () => {
    const runs = many(16, {}, 0, 5)
    const margin = runs.map((r) => r.match.teams[0].score - r.match.teams[1].score)
    expect(mean(margin)).toBeGreaterThan(0.8)
    expect(margin.some((m) => m <= 0)).toBe(true)
  }, 20_000)

  it('o mesmo jogador pode estar nos dois times sem confundir o placar', () => {
    for (const { match } of base) {
      const own = (side: 0 | 1) => [...match.teams[side].players, ...match.teams[side].bench].reduce((s, p) => s + p.tally.goals, 0)
      expect(own(0)).toBeLessThanOrEqual(match.teams[0].score)
      expect(own(1)).toBeLessThanOrEqual(match.teams[1].score)
    }
  })
})
