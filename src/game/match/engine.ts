import { moveBall } from './ball'
import { decide, dribbleBall } from './actions'
import { createTeam, manageCpu } from './coach'
import { CLOCK_SCALE, DT, LENGTH, MID_Y, WIDTH } from './config'
import { contacts, duels, moveKeeper } from './duels'
import { assignTargets, giveSpace, movePlayers, separate, startRuns } from './movement'
import { afterGoal, checkLines, resolveReview, setRestart, takeRestart } from './referee'
import type { Emit, MatchEvent, MatchState, Side, TeamInput } from './types'
import { clamp, flip, minuteOf, onPitch, relX } from './util'
import { next } from '../../shared/rng'

export { changeFormation, setInstruction, shout, substitute, type SubstitutionError } from './coach'
export { minuteOf } from './util'

const HALF_CLOCK = 45 * 60

export function createMatch(id: string, home: TeamInput, away: TeamInput, seed: number, cpu: Side | null = 1): MatchState {
  const rng = { seed: seed | 0 }
  const state: MatchState = {
    id, rng, teams: [createTeam(home, rng), createTeam(away, rng)],
    phase: 'restart', clock: 0, half: 1, addedMinutes: 0, finished: false, possession: 0, holder: -1,
    ball: { x: LENGTH / 2, y: MID_Y, z: 0, vx: 0, vy: 0, vz: 0, curl: 0 },
    kick: null, think: 0, restart: null, timer: 0, review: null, assist: null, doubt: null, goal: null, shout: null, aim: null,
    tick: 0, cut: 0, cpu,
  }
  setRestart(state, 'kickoff', 0, { x: LENGTH / 2, y: MID_Y })
  return state
}

/** Avança DT segundos. Muta `state` e devolve o que aconteceu, em ordem. */
export function step(state: MatchState): MatchEvent[] {
  const events: MatchEvent[] = []
  if (state.finished) return events
  const emit: Emit = (type, side, text, extra = {}) => { events.push({ type, side, text, minute: minuteOf(state), ...extra }) }
  state.tick++
  if (state.phase === 'play') play(state, emit)
  else if (state.phase === 'restart') {
    if (state.tick % 3 === 0) { assignTargets(state); approach(state); giveSpace(state) }
    movePlayers(state)
    state.restart!.timer -= DT
    if (state.restart!.timer <= 0) takeRestart(state, emit)
  } else {
    state.timer -= DT
    if (state.phase === 'goal') celebrate(state)
    if (state.timer <= 0) (state.phase === 'goal' ? afterGoal : resolveReview)(state, emit)
  }
  return events
}

/** Encurta comemoração, revisão ou espera de bola parada. */
export function skipPause(state: MatchState): void {
  if (state.phase === 'goal' || state.phase === 'review') state.timer = 0
  else if (state.restart) state.restart.timer = 0
}

/** Escolhe o canto do pênalti: -1 esquerda, 0 meio, 1 direita, na visão de quem bate. */
export function aimPenalty(state: MatchState, side: Side, corner: -1 | 0 | 1): void {
  if (state.restart?.type === 'penalty' && state.restart.side === side) state.aim = corner
}

function play(state: MatchState, emit: Emit): void {
  const minute = Math.floor(state.clock / 60)
  state.clock += DT * CLOCK_SCALE
  if (state.clock >= HALF_CLOCK && state.addedMinutes === 0) state.addedMinutes = 1 + Math.floor(next(state.rng) * 5)
  const over = state.clock - HALF_CLOCK - state.addedMinutes * 60
  // O juiz não apita com a bola no ar para o gol nem com o time dentro da área.
  if (state.addedMinutes && over >= 0 && (over > 90 || (!state.kick && relX(state.possession, state.ball.x) < 75))) return endHalf(state, emit)
  if (state.cpu !== null && Math.floor(state.clock / 60) !== minute) manageCpu(state, state.cpu, emit)
  if (state.shout && (state.shout.ttl -= DT) <= 0) state.shout = null
  state.teams[state.possession].stats.possession += DT

  if (state.tick % 10 === 0) startRuns(state)
  if (state.tick % 3 === 0) {
    assignTargets(state)
    for (const team of state.teams) for (const p of team.players) if (p.pose !== 'normal' && p.stun <= 0) p.pose = 'normal'
  }
  movePlayers(state)
  separate(state)
  moveKeeper(state)
  if (state.holder >= 0) {
    dribbleBall(state)
    duels(state, emit)
    if (state.phase === 'play' && state.holder >= 0 && (state.think -= DT) <= 0) decide(state, emit)
    return
  }
  const before = { x: state.ball.x, y: state.ball.y, z: state.ball.z }
  moveBall(state.ball)
  const { x, y } = state.ball
  if (state.kick?.type === 'shot' || (x >= 0 && x <= LENGTH && y >= 0 && y <= WIDTH)) contacts(state, emit)
  if (state.phase === 'play' && state.holder < 0) checkLines(state, before, emit)
}

/** Na bola parada, o cobrador vai até a bola. */
function approach(state: MatchState): void {
  const r = state.restart!
  const taker = state.teams[r.side].players[r.taker]
  if (taker) { taker.tx = r.x; taker.ty = r.y; taker.effort = 1 }
  if (r.type === 'throw' || r.type === 'goalkick' || (r.type === 'freekick' && !r.wall)) return
  // Escanteio, falta perigosa, pênalti e saída: cada um guarda o lugar que recebeu.
  for (const team of state.teams) for (const p of team.players) if (p !== taker) { p.tx = p.x; p.ty = p.y }
}

function celebrate(state: MatchState): void {
  const { side, scorer: hero } = state.goal!
  const { ball } = state
  moveBall(ball)
  // A rede segura a bola.
  const depth = side === 0 ? ball.x - LENGTH : -ball.x
  if (depth > 1.7) { ball.x = side === 0 ? LENGTH + 1.7 : -1.7; ball.vx *= -0.08; ball.vy *= 0.3 }
  // Depois da linha ela não volta mais para o campo.
  if (depth < 0.3) { ball.x = side === 0 ? LENGTH + 0.3 : -0.3; ball.vx = Math.abs(ball.vx) * (side === 0 ? 0.1 : -0.1) }
  ball.y = clamp(ball.y, MID_Y - 3.5, MID_Y + 3.5)
  const team = state.teams[side]
  const corner = flip(side, { x: LENGTH - 5, y: (hero?.y ?? 0) < MID_Y === (side === 0) ? 5 : WIDTH - 5 })
  for (const i of onPitch(team)) {
    const p = team.players[i]!
    if (i === 0) continue
    p.tx = p === hero ? corner.x : (hero?.x ?? corner.x) + Math.cos(i * 1.9) * 2.4
    p.ty = p === hero ? corner.y : (hero?.y ?? corner.y) + Math.sin(i * 1.9) * 2.4
    p.effort = 0.8
    p.stun = 0
  }
  for (const p of state.teams[side === 0 ? 1 : 0].players) { p.tx = p.x; p.ty = p.y; p.effort = 0.3 }
  movePlayers(state)
}

function endHalf(state: MatchState, emit: Emit): void {
  if (state.half === 2) {
    state.finished = true
    state.phase = 'over'
    emit('fulltime', 0, 'Fim de jogo!')
    return
  }
  emit('halftime', 0, 'Intervalo.')
  state.half = 2
  state.clock = 0
  state.addedMinutes = 0
  for (const team of state.teams) for (const p of team.players) p.energy = Math.min(100, p.energy + 10)
  setRestart(state, 'kickoff', 1, { x: LENGTH / 2, y: MID_Y })
}
