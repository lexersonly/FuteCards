import type { MatchState, OffsideMoment, Side } from '../../game/match/types'
import { minuteOf } from '../../game/match/engine'
import { onPitch } from '../../game/match/util'

export interface FramePlayer {
  key: string
  side: Side
  x: number
  y: number
  pose: string
  number: number
  name: string
  yellow: boolean
  injured: boolean
  holder: boolean
}

/** Retrato de um passo da partida. A tela e o replay só leem isto, nunca o motor. */
export interface Frame {
  tick: number
  cut: number
  minute: number
  half: 1 | 2
  score: [number, number]
  players: FramePlayer[]
  ball: { x: number; y: number; z: number }
  shot: boolean
  /** Passos desde que a bola entrou; -1 fora de comemoração. */
  goalAge: number
  review: { moment: OffsideMoment | null; incident: 'goal' | 'penalty'; side: Side } | null
  restart: string | null
}

export function capture(match: MatchState, previous?: Frame): Frame {
  return {
    tick: match.tick, cut: match.cut, minute: minuteOf(match), half: match.half, score: [match.teams[0].score, match.teams[1].score],
    players: ([0, 1] as const).flatMap((side) => onPitch(match.teams[side]).map((i) => {
      const p = match.teams[side].players[i]!
      return { key: `${side}${p.id}`, side, x: p.x, y: p.y, pose: p.pose, number: p.number, name: p.name, yellow: p.yellow, injured: p.injured, holder: match.possession === side && match.holder === i }
    })),
    ball: { x: match.ball.x, y: match.ball.y, z: match.ball.z },
    shot: match.kick?.type === 'shot',
    goalAge: match.phase === 'goal' ? (previous && previous.goalAge >= 0 ? previous.goalAge + 1 : 0) : -1,
    review: match.phase === 'review' && match.review ? { moment: match.review.moment, incident: match.review.incident, side: match.review.side } : null,
    restart: match.restart ? (match.restart.wall ? 'falta' : match.restart.type) : null,
  }
}

const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** Quadro entre dois passos. Quando houve reposicionamento, corta direto. */
export function blend(a: Frame, b: Frame, t: number): Frame {
  if (a.cut !== b.cut || b.tick < a.tick) return b
  const before = new Map(a.players.map((p) => [p.key, p]))
  return {
    ...b,
    players: b.players.map((p) => { const q = before.get(p.key); return q ? { ...p, x: mix(q.x, p.x, t), y: mix(q.y, p.y, t) } : p }),
    ball: { x: mix(a.ball.x, b.ball.x, t), y: mix(a.ball.y, b.ball.y, t), z: mix(a.ball.z, b.ball.z, t) },
  }
}
