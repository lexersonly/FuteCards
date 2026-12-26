import { positionFit, slotsOf } from '../collection/formations'
import { chance, next, pick, weighted } from '../../shared/rng'
import type { EventType, MatchEvent, MatchPlayer, MatchState, Order, Point, Side, Team, TeamInput } from './types'
import type { Attributes } from '../../shared/types'

const SECONDS_PER_ACTION = 18
const HALF_SECONDS = 45 * 60
const MAX_SUBS = 5
const EXCLUSIVE: Partial<Record<Order, Order>> = { atacar: 'defender', defender: 'atacar', meio: 'pontas', pontas: 'meio' }

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))
const other = (side: Side): Side => (side === 0 ? 1 : 0)
const has = (team: Team, order: Order): boolean => team.orders.includes(order)

function createTeam(input: TeamInput): Team {
  if (input.starters.length !== 11) throw new Error('Um time precisa de 11 titulares')
  const fresh = (p: TeamInput['starters'][number]): MatchPlayer => ({ ...p, energy: 100, yellow: false, sentOff: false, injured: false })
  return {
    name: input.name, short: input.short, colors: input.colors, formation: input.formation,
    players: input.starters.map(fresh), bench: input.bench.map(fresh),
    orders: [], subsLeft: MAX_SUBS, score: 0,
    stats: { shots: 0, onTarget: 0, passes: 0, fouls: 0, corners: 0, offsides: 0, possession: 0, yellows: 0, reds: 0 },
  }
}

export function createMatch(id: string, home: TeamInput, away: TeamInput, seed: number, cpu: Side | null = 1): MatchState {
  const state: MatchState = {
    id, rng: { seed: seed | 0 }, teams: [createTeam(home), createTeam(away)],
    clock: 0, half: 1, addedMinutes: 0, finished: false,
    possession: 0, holder: 0, ball: { x: 0.5, y: 0.5 }, review: null, penalty: null, cpu,
  }
  giveKickoff(state, 0)
  return state
}

export function minuteOf(state: MatchState): number {
  return Math.min(Math.floor(state.clock / 60), 45 + state.addedMinutes) + (state.half === 2 ? 45 : 0)
}

/** Converte entre a visão do time (sempre atacando para x = 1) e o campo. */
const flip = (side: Side, p: Point): Point => (side === 0 ? p : { x: 1 - p.x, y: 1 - p.y })

/** Posição de cada jogador, derivada da formação, da bola e das ordens. */
export function playerPoint(state: MatchState, side: Side, index: number): Point {
  const team = state.teams[side]
  const slot = slotsOf(team.formation)[index]!
  const ball = flip(side, state.ball)
  if (slot.pos === 'GOL') return flip(side, { x: 0.03 + ball.x * 0.05, y: 0.5 + (ball.y - 0.5) * 0.12 })
  const attacking = state.possession === side
  let x = slot.x * 0.72 + ball.x * 0.34 + (attacking ? 0.02 : -0.07)
  if (has(team, 'atacar')) x += 0.05
  if (has(team, 'defender')) x -= 0.06
  if (!attacking && has(team, 'pressionar')) x += 0.05
  let y = slot.y + (ball.y - slot.y) * 0.16
  if (attacking && has(team, 'pontas')) y = 0.5 + (y - 0.5) * 1.12
  if (attacking && has(team, 'meio')) y = 0.5 + (y - 0.5) * 0.78
  return flip(side, { x: clamp(x, 0.07, 0.95), y: clamp(y, 0.04, 0.96) })
}

function rating(state: MatchState, side: Side, index: number, attr: keyof Attributes): number {
  const team = state.teams[side]
  const p = team.players[index]!
  const fit = positionFit(p.natural, slotsOf(team.formation)[index]!.pos)
  return p.attrs[attr] * fit * (0.8 + 0.2 * (p.energy / 100)) * (p.injured ? 0.7 : 1)
}

const onPitch = (team: Team): number[] => team.players.flatMap((p, i) => (p.sentOff ? [] : [i]))
const outfield = (team: Team): number[] => onPitch(team).filter((i) => i !== 0)
const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, (a.y - b.y) * 0.65)

function nearest(state: MatchState, side: Side, to: Point, pool = outfield(state.teams[side])): number {
  return pool.reduce((best, i) => (dist(playerPoint(state, side, i), to) < dist(playerPoint(state, side, best), to) ? i : best), pool[0] ?? 0)
}

function giveKickoff(state: MatchState, side: Side): void {
  state.ball = { x: 0.5, y: 0.5 }
  state.possession = side
  state.holder = nearest(state, side, state.ball)
}

function giveBall(state: MatchState, side: Side, holder: number): void {
  state.possession = side
  state.ball = playerPoint(state, side, holder)
  state.holder = holder
}

/** Uma jogada. Muta `state` e devolve o que aconteceu, em ordem. */
export function step(state: MatchState): MatchEvent[] {
  const events: MatchEvent[] = []
  if (state.finished) return events
  const emit = (type: EventType, side: Side, text: string, extra: Partial<MatchEvent> = {}): void => {
    events.push({ type, side, text, minute: minuteOf(state), ...extra })
  }
  if (state.review) {
    resolveReview(state, emit)
    return events
  }
  if (state.penalty !== null) {
    takePenalty(state, state.penalty, emit)
    return events
  }

  state.clock += SECONDS_PER_ACTION
  if (state.clock >= HALF_SECONDS && state.addedMinutes === 0) state.addedMinutes = 1 + Math.floor(next(state.rng) * 5)
  if (state.clock >= HALF_SECONDS + state.addedMinutes * 60) {
    endHalf(state, emit)
    return events
  }

  state.teams[state.possession].stats.possession++
  tire(state)
  if (state.cpu !== null) manageCpu(state, state.cpu, emit)
  play(state, emit)
  return events
}

type Emit = (type: EventType, side: Side, text: string, extra?: Partial<MatchEvent>) => void

function endHalf(state: MatchState, emit: Emit): void {
  if (state.half === 2) {
    state.finished = true
    emit('fulltime', 0, 'Fim de jogo!')
    return
  }
  emit('halftime', 0, 'Intervalo.', { ball: { x: 0.5, y: 0.5 } })
  state.half = 2
  state.clock = 0
  state.addedMinutes = 0
  for (const team of state.teams) for (const p of team.players) p.energy = Math.min(100, p.energy + 8)
  giveKickoff(state, 1)
}

function tire(state: MatchState): void {
  for (const team of state.teams) {
    const effort = 1 + (has(team, 'pressionar') ? 0.45 : 0) + (has(team, 'atacar') ? 0.15 : 0)
    team.players.forEach((p, i) => {
      if (i !== 0) p.energy = Math.max(0, p.energy - 0.17 * effort * (1.5 - p.attrs.fis / 150))
    })
  }
}

function play(state: MatchState, emit: Emit): void {
  const side = state.possession
  const team = state.teams[side]
  const at = flip(side, state.ball)
  const wide = Math.abs(at.y - 0.5) > 0.24
  const isKeeper = state.holder === 0
  const action = weighted(state.rng, ['pass', 'dribble', 'cross', 'shot'] as const, (a) => {
    if (a === 'pass') return has(team, 'passar') ? 9 : 6
    if (isKeeper) return 0
    if (a === 'dribble') return 0.8 + Math.max(0, rating(state, side, state.holder, 'dri') - 60) / 22
    if (a === 'cross') return at.x > 0.66 && wide ? (has(team, 'cruzar') ? 6 : 2.4) : 0
    return at.x > 0.68 ? (at.x - 0.62) * 24 * (has(team, 'chutar') ? 2 : 1) * (wide ? 0.4 : 1) : has(team, 'chutar') && at.x > 0.58 ? 0.6 : 0
  })
  if (action === 'pass') pass(state, side, emit)
  else if (action === 'dribble') dribble(state, side, emit)
  else if (action === 'cross') cross(state, side, emit, false)
  else shoot(state, side, emit, 1)
}

function pass(state: MatchState, side: Side, emit: Emit): void {
  const team = state.teams[side]
  const rival = other(side)
  const from = flip(side, state.ball)
  const passer = team.players[state.holder]!
  const options = outfield(team).filter((i) => i !== state.holder)
  if (!options.length) return
  const target = weighted(state.rng, options, (i) => {
    const to = flip(side, playerPoint(state, side, i))
    const forward = to.x - from.x
    let w = Math.exp(-dist(from, to) * 4.5) * (1 + forward * (has(team, 'atacar') ? 3.2 : has(team, 'defender') ? 0.8 : 2))
    const isWide = Math.abs(to.y - 0.5) > 0.24
    if (has(team, 'pontas')) w *= isWide ? 1.8 : 0.7
    if (has(team, 'meio')) w *= isWide ? 0.6 : 1.6
    return w
  })
  const to = playerPoint(state, side, target)
  const rel = flip(side, to)
  const receiver = team.players[target]!
  const length = dist(from, rel)

  if (rel.x > 0.7 && rel.x - from.x > 0.08 && chance(state.rng, 0.075)) {
    team.stats.offsides++
    emit('offside', side, `Impedimento de ${receiver.name}.`, { player: receiver.id, ball: to })
    giveBall(state, rival, 0)
    return
  }
  const pressing = has(state.teams[rival], 'pressionar')
  const marker = nearest(state, rival, to)
  const success = 0.87 + (rating(state, side, state.holder, 'pas') - rating(state, rival, marker, 'def')) * 0.0035
    - length * 0.18 - (rel.x > 0.7 ? 0.1 : 0) - (pressing ? 0.055 : 0) + (has(team, 'passar') ? 0.03 : 0)
    + (has(state.teams[rival], 'defender') && rel.x > 0.65 ? -0.05 : 0)
  if (chance(state.rng, clamp(success, 0.35, 0.96))) {
    team.stats.passes++
    state.holder = target
    state.ball = to
    emit('pass', side, `${passer.name} toca para ${receiver.name}.`, { player: passer.id, target: receiver.id, ball: to })
    if (chance(state.rng, pressing ? 0.05 : 0.03)) foul(state, rival, marker, emit)
    return
  }
  const thief = state.teams[rival].players[marker]!
  emit('interception', rival, `${thief.name} corta o passe.`, { player: thief.id, ball: to })
  state.possession = rival
  state.holder = marker
  state.ball = to
}

function dribble(state: MatchState, side: Side, emit: Emit): void {
  const rival = other(side)
  const p = state.teams[side].players[state.holder]!
  const marker = nearest(state, rival, state.ball)
  const m = state.teams[rival].players[marker]!
  const diff = rating(state, side, state.holder, 'dri') - rating(state, rival, marker, 'def')
  if (chance(state.rng, has(state.teams[rival], 'pressionar') ? 0.2 : 0.15)) {
    foul(state, rival, marker, emit)
    return
  }
  if (chance(state.rng, clamp(0.55 + diff * 0.008, 0.2, 0.85))) {
    const at = flip(side, state.ball)
    state.ball = flip(side, { x: clamp(at.x + 0.09, 0, 0.94), y: clamp(at.y + (next(state.rng) - 0.5) * 0.16, 0.05, 0.95) })
    emit('dribble', side, `${p.name} passa por ${m.name}!`, { player: p.id, ball: state.ball })
    return
  }
  emit('tackle', rival, `${m.name} desarma ${p.name}.`, { player: m.id, ball: state.ball })
  state.possession = rival
  state.holder = marker
}

function foul(state: MatchState, by: Side, offender: number, emit: Emit): void {
  const team = state.teams[by]
  const victimSide = other(by)
  const p = team.players[offender]!
  const at = flip(victimSide, state.ball)
  const victim = state.teams[victimSide].players[state.holder]!
  team.stats.fouls++
  const inBox = at.x > 0.84 && at.y > 0.2 && at.y < 0.8
  emit('foul', by, `Falta de ${p.name} em ${victim.name}.`, { player: p.id, target: victim.id })

  if (chance(state.rng, 0.006)) sendOff(state, by, offender, emit, 'Vermelho direto')
  else if (chance(state.rng, p.yellow ? 0.08 : 0.17)) {
    team.stats.yellows++
    if (p.yellow) sendOff(state, by, offender, emit, 'Segundo amarelo')
    else {
      p.yellow = true
      emit('yellow', by, `Cartão amarelo para ${p.name}.`, { player: p.id })
    }
  }
  if (!victim.injured && chance(state.rng, 0.02)) {
    victim.injured = true
    emit('injury', victimSide, `${victim.name} sentiu e está jogando no sacrifício.`, { player: victim.id })
  }
  if (inBox && chance(state.rng, 0.45)) {
    emit('penalty', victimSide, `Pênalti para o ${state.teams[victimSide].name}!`, { ball: flip(victimSide, { x: 0.89, y: 0.5 }) })
    state.penalty = victimSide
    if (chance(state.rng, 0.4)) {
      state.review = { incident: 'penalty', side: victimSide, overturned: chance(state.rng, 0.3), scorerName: victim.name }
      emit('var-check', victimSide, 'VAR revisa o lance do pênalti.')
    }
  } else if (at.x > 0.72 && at.x < 0.86 && Math.abs(at.y - 0.5) < 0.28 && chance(state.rng, 0.5)) {
    shoot(state, victimSide, emit, 0.8, 'cobra a falta direto')
  }
}

function sendOff(state: MatchState, side: Side, index: number, emit: Emit, reason: string): void {
  const p = state.teams[side].players[index]!
  p.sentOff = true
  state.teams[side].stats.reds++
  emit('red', side, `${reason}: ${p.name} está expulso!`, { player: p.id })
}

function cross(state: MatchState, side: Side, emit: Emit, corner: boolean): void {
  const team = state.teams[side]
  const rival = other(side)
  const p = team.players[state.holder]!
  const options = outfield(team).filter((i) => i !== state.holder)
  if (!options.length) return
  const target = weighted(state.rng, options, (i) => flip(side, playerPoint(state, side, i)).x ** 4 * (rating(state, side, i, 'fis') / 80))
  const spot = flip(side, { x: 0.9, y: 0.38 + next(state.rng) * 0.24 })
  emit('cross', side, `${p.name} ${corner ? 'cobra o escanteio' : 'cruza na área'}.`, { player: p.id, ball: spot })
  const marker = nearest(state, rival, spot)
  const win = clamp(0.33 + (rating(state, side, state.holder, 'pas') - 72) * 0.004 + (rating(state, side, target, 'fis') - rating(state, rival, marker, 'fis')) * 0.004, 0.12, 0.6)
  state.ball = spot
  if (chance(state.rng, win)) {
    state.holder = target
    shoot(state, side, emit, 0.55, 'sobe de cabeça')
    return
  }
  const d = state.teams[rival].players[marker]!
  emit('interception', rival, `${d.name} afasta o perigo.`, { player: d.id })
  state.possession = rival
  state.holder = marker
}

function shoot(state: MatchState, side: Side, emit: Emit, quality: number, verb = 'finaliza'): void {
  const team = state.teams[side]
  const rival = other(side)
  const at = flip(side, state.ball)
  const p = team.players[state.holder]!
  const keeper = state.teams[rival].players[0]!
  const keeperSkill = keeper.sentOff ? 20 : rating(state, rival, 0, 'def')
  const closeness = clamp((at.x - 0.6) / 0.34, 0, 1)
  const xg = (0.02 + 0.46 * closeness ** 2) * (1 - Math.abs(at.y - 0.5) * 1.1) * quality
    * Math.exp((rating(state, side, state.holder, 'chu') - keeperSkill) / 48)
    * (has(state.teams[rival], 'defender') ? 0.82 : 1) * (has(team, 'chutar') ? 0.92 : 1)
  const goalMouth = flip(side, { x: 0.99, y: 0.45 + next(state.rng) * 0.1 })
  team.stats.shots++
  emit('shot', side, `${p.name} ${verb}!`, { player: p.id, ball: goalMouth })
  const roll = next(state.rng)
  const goalP = clamp(xg, 0.01, 0.6)
  if (roll < goalP) score(state, side, emit, true)
  else if (roll < goalP + 0.34) keeperSave(state, side, emit)
  else if (roll < goalP + 0.38) {
    emit('post', side, 'Na trave!', { player: p.id })
    giveBall(state, rival, nearest(state, rival, goalMouth))
  } else {
    emit('miss', side, 'Para fora.', { player: p.id })
    giveBall(state, rival, 0)
  }
}

function keeperSave(state: MatchState, side: Side, emit: Emit): void {
  const rival = other(side)
  const keeper = state.teams[rival].players[0]!
  state.teams[side].stats.onTarget++
  emit('save', rival, `Defesa de ${keeper.name}!`, { player: keeper.id })
  if (!chance(state.rng, 0.35)) {
    giveBall(state, rival, 0)
    return
  }
  const team = state.teams[side]
  team.stats.corners++
  const corner = flip(side, { x: 0.99, y: chance(state.rng, 0.5) ? 0.01 : 0.99 })
  emit('corner', side, `Escanteio para o ${team.name}.`, { ball: corner })
  state.holder = pick(state.rng, outfield(team))
  state.ball = corner
  cross(state, side, emit, true)
}

function score(state: MatchState, side: Side, emit: Emit, reviewable: boolean): void {
  const team = state.teams[side]
  const p = team.players[state.holder]!
  team.score++
  team.stats.onTarget++
  emit('goal', side, `GOL do ${team.name}! ${p.name} marca.`, { player: p.id })
  if (reviewable && chance(state.rng, 0.14)) {
    state.review = { incident: 'goal', side, overturned: chance(state.rng, 0.4), scorerName: p.name }
    emit('var-check', side, 'VAR revisa possível impedimento no gol.')
    return
  }
  giveKickoff(state, other(side))
}

function resolveReview(state: MatchState, emit: Emit): void {
  const review = state.review!
  const { side, overturned, incident, scorerName } = review
  state.review = null
  if (incident === 'goal') {
    if (!overturned) {
      emit('var-confirmed', side, 'VAR confirma: gol legal!')
      giveKickoff(state, other(side))
      return
    }
    state.teams[side].score--
    state.teams[side].stats.offsides++
    emit('var-annulled', side, `Gol anulado! ${scorerName} estava impedido.`)
    giveBall(state, other(side), 0)
    return
  }
  if (!overturned) {
    emit('var-confirmed', side, 'VAR confirma o pênalti.')
    return
  }
  state.penalty = null
  emit('var-annulled', side, 'Pênalti cancelado pelo VAR.')
  giveBall(state, other(side), 0)
}

function takePenalty(state: MatchState, side: Side, emit: Emit): void {
  state.penalty = null
  const team = state.teams[side]
  const taker = outfield(team).reduce((best, i) => (rating(state, side, i, 'chu') > rating(state, side, best, 'chu') ? i : best))
  state.possession = side
  state.holder = taker
  state.ball = flip(side, { x: 0.89, y: 0.5 })
  const p = team.players[taker]!
  team.stats.shots++
  emit('shot', side, `${p.name} vai para a cobrança...`, { player: p.id, ball: flip(side, { x: 0.99, y: 0.5 }) })
  const rival = other(side)
  if (chance(state.rng, clamp(0.77 + (rating(state, side, taker, 'chu') - rating(state, rival, 0, 'def')) * 0.003, 0.55, 0.92))) {
    score(state, side, emit, false)
    return
  }
  team.stats.onTarget++
  const keeper = state.teams[rival].players[0]!
  emit('save', rival, `${keeper.name} defende o pênalti!`, { player: keeper.id })
  giveBall(state, rival, 0)
}

/** Liga ou desliga uma ordem. Ordens opostas não ficam ativas juntas. */
export function toggleOrder(state: MatchState, side: Side, order: Order): void {
  const team = state.teams[side]
  if (has(team, order)) {
    team.orders = team.orders.filter((o) => o !== order)
    return
  }
  const opposite = EXCLUSIVE[order]
  team.orders = [...team.orders.filter((o) => o !== opposite), order]
}

/** Troca a formação e reposiciona quem está em campo na vaga em que rende mais. */
export function changeFormation(state: MatchState, side: Side, formation: string): void {
  const team = state.teams[side]
  const slots = slotsOf(formation)
  const holderId = team.players[state.holder]?.id
  const free = new Set(team.players.slice(1))
  const arranged: MatchPlayer[] = [team.players[0]!]
  for (const slot of slots.slice(1)) {
    const best = [...free].reduce((a, b) => (b.ovr * positionFit(b.natural, slot.pos) > a.ovr * positionFit(a.natural, slot.pos) ? b : a))
    free.delete(best)
    arranged.push(best)
  }
  team.players = arranged
  team.formation = formation
  if (state.possession === side) state.holder = Math.max(0, arranged.findIndex((p) => p.id === holderId))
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
  team.players = team.players.map((p, i) => (i === index ? incoming : p))
  // Quem sai não volta: apenas deixa o banco menor.
  team.bench = team.bench.filter((p) => p.id !== inId)
  team.subsLeft--
  return {
    type: 'substitution', side, minute: minuteOf(state), player: incoming.id, target: outgoing.id,
    text: `${team.short}: sai ${outgoing.name}, entra ${incoming.name}.`,
  }
}

function manageCpu(state: MatchState, side: Side, emit: Emit): void {
  const team = state.teams[side]
  const minute = minuteOf(state)
  if (Math.floor(state.clock / 60) % 5 === 0 && chance(state.rng, 0.34)) {
    const lead = team.score - state.teams[other(side)].score
    const plan: Order[] = lead < 0 ? ['atacar', minute > 70 ? 'chutar' : 'pressionar'] : lead > 0 && minute > 60 ? ['defender'] : [pick(state.rng, ['passar', 'pontas', 'meio'] as const)]
    team.orders = plan
  }
  if (minute < 58 || team.subsLeft === 0 || !chance(state.rng, 0.06)) return
  const slots = slotsOf(team.formation)
  const tired = outfield(team).reduce((a, b) => (team.players[b]!.energy < team.players[a]!.energy ? b : a))
  const reserve = team.bench
    .filter((p) => p.natural !== 'GOL')
    .sort((a, b) => b.ovr * positionFit(b.natural, slots[tired]!.pos) - a.ovr * positionFit(a.natural, slots[tired]!.pos))[0]
  if (!reserve) return
  const result = substitute(state, side, team.players[tired]!.id, reserve.id)
  if (typeof result !== 'string') emit(result.type, result.side, result.text, result)
}
