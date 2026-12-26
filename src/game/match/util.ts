import { next, type Rng } from '../../shared/rng'
import { positionFit, slotsOf } from '../collection/formations'
import { LENGTH, MID_Y, WIDTH } from './config'
import type { AttributeKey, MatchPlayer, MatchState, Side, Spot, Team } from './types'

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v)
export const other = (side: Side): Side => (side === 0 ? 1 : 0)
export const hypot = (x: number, y: number): number => Math.sqrt(x * x + y * y)
export const dist = (a: Spot, b: Spot): number => hypot(a.x - b.x, a.y - b.y)

/** Converte entre o campo e a visão do time, que sempre ataca para x = LENGTH. A conversão é a própria inversa. */
export const relX = (side: Side, x: number): number => (side === 0 ? x : LENGTH - x)
export const relY = (side: Side, y: number): number => (side === 0 ? y : WIDTH - y)
export const flip = (side: Side, p: Spot): Spot => (side === 0 ? { x: p.x, y: p.y } : { x: LENGTH - p.x, y: WIDTH - p.y })

export const gauss = (rng: Rng): number => next(rng) + next(rng) + next(rng) + next(rng) - 2

export const onPitch = (team: Team): number[] => {
  const out: number[] = []
  for (let i = 0; i < team.players.length; i++) if (!team.players[i]!.sentOff) out.push(i)
  return out
}
export const outfield = (team: Team): number[] => onPitch(team).filter((i) => i !== 0)

/** Nota de um atributo em campo: posição, cansaço, lesão e forma do dia pesam. Perto de 0 é mediano, 1 é craque. */
export function skill(team: Team, index: number, key: AttributeKey): number {
  const p = team.players[index]!
  const fit = positionFit(p.natural, slotsOf(team.formation)[index]!.pos)
  const value = p.attrs[key] * fit * (0.84 + 0.0016 * p.energy) * (p.injured ? 0.75 : 1) * (1 + p.form * 0.05)
  return clamp((value - 70) / 25, -2, 1.3)
}

export const topSpeed = (team: Team, index: number): number => 7 + skill(team, index, 'velocidade') * 1.1

export function nearestTo(team: Team, spot: Spot, pool: readonly number[]): number {
  let best = pool[0] ?? 0
  let min = Infinity
  for (const i of pool) {
    const d = dist(team.players[i]!, spot)
    if (d < min) { min = d; best = i }
  }
  return best
}

/** Quanto vale ter a bola neste ponto, na visão de quem ataca. */
export const threat = (x: number, y: number): number => 0.012 + (0.03 * x) / LENGTH + 0.34 * Math.exp(-hypot(LENGTH - x, (y - MID_Y) * 1.15) / 13)

/** Linha de impedimento na visão de quem ataca, e o defensor que a define. */
export function offsideLine(state: MatchState, attacking: Side): { x: number; defender: number } {
  const team = state.teams[other(attacking)]
  let last = -Infinity
  let second = -Infinity
  let lastIndex = 0
  let secondIndex = 0
  for (const i of onPitch(team)) {
    const x = relX(attacking, team.players[i]!.x)
    if (x > last) { second = last; secondIndex = lastIndex; last = x; lastIndex = i } else if (x > second) { second = x; secondIndex = i }
  }
  return { x: second, defender: secondIndex }
}

export const place = (p: MatchPlayer, spot: Spot): void => {
  p.x = p.tx = spot.x
  p.y = p.ty = spot.y
  p.vx = p.vy = 0
}

export function minuteOf(state: MatchState): number {
  return Math.min(Math.floor(state.clock / 60), 45 + state.addedMinutes) + (state.half === 2 ? 45 : 0)
}
