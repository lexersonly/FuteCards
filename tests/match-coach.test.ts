import { describe, expect, it } from 'vitest'
import { createDemoCatalog } from '../src/game/collection/demo'
import { FORMATIONS } from '../src/game/collection/formations'
import { LENGTH, MID_Y } from '../src/game/match/config'
import { aimPenalty, changeFormation, createMatch, setInstruction, shout, skipPause, step, substitute } from '../src/game/match/engine'
import { rivalTeam } from '../src/game/match/from-cards'
import { setRestart } from '../src/game/match/referee'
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

describe('comando do técnico', () => {
  it('cada instrução muda o jogo no sentido esperado', () => {
    const stat = (runs: Run[], key: 'shots' | 'passes' | 'fouls') => mean(runs.map((r) => r.match.teams[0].stats[key]))
    const pair = (key: Instruction): [Run[], Run[]] => [many(8, { [key]: 2 }), many(8, { [key]: -2 })]
    const [more, less] = pair('toque')
    expect(stat(more, 'passes')).toBeGreaterThan(stat(less, 'passes') * 1.2)
    const [shoot, hold] = pair('chute')
    expect(stat(shoot, 'shots')).toBeGreaterThan(stat(hold, 'shots') * 1.2)
    const [hard, soft] = pair('entrada')
    expect(stat(hard, 'fouls')).toBeGreaterThan(stat(soft, 'fouls') * 1.2)
  }, 30_000)

  it('grito de chute vira finalização quando há distância para isso', () => {
    let shots = 0
    for (let seed = 1; seed <= 12; seed++) {
      const match = createMatch('s', team(0), team(1), seed, null)
      setRestart(match, 'freekick', 0, { x: 80, y: 30 })
      shout(match, 0, 'chuta')
      const events: MatchEvent[] = []
      skipPause(match)
      for (let i = 0; i < 5; i++) events.push(...step(match))
      shots += Number(events.some((e) => e.type === 'shot' && e.side === 0))
    }
    expect(shots).toBe(12)
  })

  it('o pênalti vai para o canto escolhido', () => {
    for (const corner of [-1, 1] as const) {
      const match = createMatch('p', team(0), team(1), 3, null)
      setRestart(match, 'penalty', 0, { x: LENGTH - 11, y: MID_Y })
      aimPenalty(match, 0, corner)
      skipPause(match)
      step(match)
      expect(match.kick?.type).toBe('shot')
      expect(Math.sign(match.ball.vy)).toBe(corner)
    }
  })

  it('limita a cinco trocas e quem sai não volta', () => {
    const match = createMatch('d', team(0), team(1), 1)
    const out = match.teams[0].players[5]!.id
    for (let i = 0; i < 5; i++) expect(typeof substitute(match, 0, match.teams[0].players[5 + i]!.id, match.teams[0].bench[0]!.id)).toBe('object')
    expect(substitute(match, 0, match.teams[0].players[1]!.id, match.teams[0].bench[0]!.id)).toBe('sem-trocas')
    expect([...match.teams[0].players, ...match.teams[0].bench].some((p) => p.id === out)).toBe(false)
  })

  it('mudar a formação no meio do jogo mantém os mesmos onze e a partida segue', () => {
    for (const formation of Object.keys(FORMATIONS)) {
      const match = createMatch('e', team(0), team(1), 3)
      for (let i = 0; i < 400; i++) step(match)
      const ids = match.teams[0].players.map((p) => p.id).sort()
      changeFormation(match, 0, formation)
      expect(match.teams[0].players.map((p) => p.id).sort()).toEqual(ids)
      expect(match.teams[0].players[0]!.natural).toBe('GOL')
      play(match)
      expect(match.finished).toBe(true)
    }
  })
})
