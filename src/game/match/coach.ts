import { MAX_SUBS } from './config'
import { INSTRUCTIONS, type Instruction, type Level, type MatchEvent, type MatchPlayer, type MatchState, type Shout, type Side, type Emit, type Team, type TeamInput } from './types'
import { clamp, minuteOf, onPitch, other, outfield } from './util'
import { positionFit, slotsOf } from '../collection/formations'
import { chance, next, pick, type Rng } from '../../shared/rng'

const NEUTRAL = Object.fromEntries(INSTRUCTIONS.map((key) => [key, 0])) as Record<Instruction, Level>

export function createTeam(input: TeamInput, rng: Rng): Team {
  if (input.starters.length !== 11) throw new Error('Um time precisa de 11 titulares')
  const fresh = (p: TeamInput['starters'][number], index: number): MatchPlayer => ({
    ...p, number: index + 1, form: clamp((next(rng) + next(rng) + next(rng)) / 1.5 - 1, -1, 1), energy: 100, yellow: false, sentOff: false, injured: false,
    x: 0, y: 0, vx: 0, vy: 0, tx: 0, ty: 0, effort: 0, stun: 0, run: 0, pose: 'normal',
    tally: { goals: 0, assists: 0, shots: 0, passes: 0, passesOk: 0, tackles: 0, saves: 0, fouls: 0 },
  })
  return {
    name: input.name, short: input.short, colors: input.colors, formation: input.formation,
    players: input.starters.map(fresh), bench: input.bench.map((p, i) => fresh(p, i + 11)),
    plan: { ...NEUTRAL }, subsLeft: MAX_SUBS, score: 0,
    stats: { shots: 0, onTarget: 0, xg: 0, passes: 0, passesOk: 0, tackles: 0, fouls: 0, corners: 0, offsides: 0, possession: 0, yellows: 0, reds: 0 },
  }
}

export function setInstruction(state: MatchState, side: Side, key: Instruction, level: number): void {
  state.teams[side].plan[key] = clamp(Math.round(level), -2, 2) as Level
}

/** Grito para o time: influencia a próxima decisão, se ela for possível no lance. */
export function shout(state: MatchState, side: Side, kind: Shout): void {
  if (!state.finished) state.shout = { side, kind, ttl: kind === 'segura' ? 5 : 3.5 }
}

/** Troca a formação e põe cada um na vaga em que rende mais. */
export function changeFormation(state: MatchState, side: Side, formation: string): void {
  const team = state.teams[side]
  const holder = state.possession === side ? team.players[state.holder]?.id : undefined
  const indexes = new Map(team.players.map((p, i) => [i, p.id]))
  const free = new Set(team.players.slice(1))
  const arranged: MatchPlayer[] = [team.players[0]!]
  for (const slot of slotsOf(formation).slice(1)) {
    const best = [...free].reduce((a, b) => (b.ovr * positionFit(b.natural, slot.pos) > a.ovr * positionFit(a.natural, slot.pos) ? b : a))
    free.delete(best)
    arranged.push(best)
  }
  team.players = arranged
  team.formation = formation
  // Os índices mudaram: tudo que aponta para um jogador deste time acompanha.
  const moved = (index: number): number => arranged.findIndex((p) => p.id === indexes.get(index))
  if (holder) state.holder = arranged.findIndex((p) => p.id === holder)
  if (state.restart?.side === side) state.restart.taker = moved(state.restart.taker)
  if (state.assist?.side === side) state.assist = { side, from: moved(state.assist.from), to: moved(state.assist.to) }
  if (state.kick?.side === side) {
    state.kick.from = moved(state.kick.from)
    if (state.kick.to >= 0) state.kick.to = moved(state.kick.to)
    state.kick.offside = Object.fromEntries(Object.entries(state.kick.offside).map(([i, moment]) => [moved(Number(i)), moment]))
  }
}

export type SubstitutionError = 'sem-trocas' | 'jogador-invalido' | 'partida-encerrada'

export function substitute(state: MatchState, side: Side, outId: string, inId: string): MatchEvent | SubstitutionError {
  if (state.finished) return 'partida-encerrada'
  const team = state.teams[side]
  if (team.subsLeft <= 0) return 'sem-trocas'
  const index = team.players.findIndex((p) => p.id === outId && !p.sentOff)
  const incoming = team.bench.find((p) => p.id === inId)
  if (index < 0 || !incoming) return 'jogador-invalido'
  const outgoing = team.players[index]!
  const { x, y, vx, vy, tx, ty, effort } = outgoing
  Object.assign(incoming, { x, y, vx, vy, tx, ty, effort })
  team.players = team.players.map((p, i) => (i === index ? incoming : p))
  // Quem sai não volta: apenas deixa o banco menor.
  team.bench = team.bench.filter((p) => p.id !== inId)
  team.subsLeft--
  return {
    type: 'substitution', side, minute: minuteOf(state), player: incoming.id, target: outgoing.id,
    text: `${team.short}: sai ${outgoing.name}, entra ${incoming.name}.`,
  }
}

/** Sem goleiro por expulsão: entra o reserva; sem reserva ou sem troca, alguém da linha veste a luva. */
export function replaceKeeper(state: MatchState, side: Side, emit: Emit): void {
  const team = state.teams[side]
  if (!team.players[0]!.sentOff) return
  const available = onPitch(team)
  if (!available.length) return
  const slots = slotsOf(team.formation)
  const volunteer = available.reduce((a, b) => (slots[b]!.x > slots[a]!.x ? b : a))
  const dismissed = team.players[0]!
  team.players[0] = team.players[volunteer]!
  team.players[volunteer] = dismissed
  const reserve = team.bench.find((p) => p.natural === 'GOL')
  if (!reserve) return
  const result = substitute(state, side, team.players[0].id, reserve.id)
  if (typeof result !== 'string') emit(result.type, side, result.text, result)
}

/** O técnico da máquina reage ao placar, ao relógio e ao cansaço. Chamado uma vez por minuto de jogo. */
export function manageCpu(state: MatchState, side: Side, emit: Emit): void {
  const team = state.teams[side]
  const minute = minuteOf(state)
  const lead = team.score - state.teams[other(side)].score
  if (minute % 10 === 5) {
    const plan = { ...NEUTRAL }
    if (lead < 0) { plan.mentalidade = minute > 70 ? 2 : 1; plan.pressao = 1; plan.chute = minute > 80 ? 1 : 0 }
    else if (lead > 0 && minute > 60) { plan.mentalidade = lead > 1 ? -1 : -2; plan.toque = 1; plan.pressao = -1 }
    else plan[pick(state.rng, ['toque', 'largura', 'cruzamento', 'pressao', 'mentalidade'] as const)] = pick(state.rng, [-1, 1] as const)
    team.plan = plan
  }
  if (minute < 55 || team.subsLeft === 0 || !chance(state.rng, 0.12)) return
  const slots = slotsOf(team.formation)
  const pool = outfield(team)
  if (!pool.length) return
  const worst = pool.reduce((a, b) => (team.players[b]!.energy - Number(team.players[b]!.injured) * 60 < team.players[a]!.energy - Number(team.players[a]!.injured) * 60 ? b : a))
  const value = (p: MatchPlayer): number => p.ovr * positionFit(p.natural, slots[worst]!.pos)
  const reserve = team.bench.filter((p) => p.natural !== 'GOL').sort((a, b) => value(b) - value(a))[0]
  if (!reserve) return
  const result = substitute(state, side, team.players[worst]!.id, reserve.id)
  if (typeof result !== 'string') emit(result.type, result.side, result.text, result)
}
