import { BAR, DT, GOAL_HALF, LENGTH, MID_Y } from './config'
import { goalChance, playClear, playShot } from './actions'
import { callFoul, callOffside, reviewContact } from './referee'
import type { Emit, MatchState, Side } from './types'
import { chance, next } from '../../shared/rng'
import { clamp, dist, gauss, hypot, onPitch, other, outfield, relX, relY, skill } from './util'

/** Alguém domina a bola. */
export function gain(state: MatchState, side: Side, index: number): void {
  state.possession = side
  state.holder = index
  state.kick = null
  state.think = 0.25 + next(state.rng) * 0.25
  if (state.assist?.side !== side || state.assist.to !== index) state.assist = null
  if (state.doubt && state.doubt.side !== side) state.doubt = null
}

/** Marcador perto do dono da bola tenta o bote: ganha, leva o drible ou faz falta. */
export function duels(state: MatchState, emit: Emit): void {
  const side = state.possession
  const team = state.teams[side]
  const holder = team.players[state.holder]!
  const rival = other(side)
  const defenders = state.teams[rival]
  if (state.holder === 0) return
  for (const i of outfield(defenders)) {
    const p = defenders.players[i]!
    if (p.stun > 0 || dist(p, holder) > 1.5) continue
    const { entrada, pressao } = defenders.plan
    const bite = (1.75 + skill(defenders, i, 'agressividade') * 0.2 + pressao * 0.12 + entrada * 0.14) * DT
    if (!chance(state.rng, bite)) continue
    const behind = relX(side, p.x) < relX(side, holder.x) - 0.3
    const inBox = relX(side, holder.x) > LENGTH - 16.5 && Math.abs(holder.y - MID_Y) < 20.16
    const dirty = (0.31 + entrada * 0.065 + skill(defenders, i, 'agressividade') * 0.03 - skill(defenders, i, 'desarme') * 0.04 + (behind ? 0.09 : 0)) * (inBox ? 0.8 : 1)
    if (chance(state.rng, dirty)) return callFoul(state, rival, i, emit)
    const edge = skill(defenders, i, 'desarme') + skill(defenders, i, 'forca') * 0.3 - skill(team, state.holder, 'drible') * 0.7 - skill(team, state.holder, 'equilibrio') * 0.35 - skill(team, state.holder, 'controle') * 0.25
    if (chance(state.rng, clamp(0.46 + edge * 0.11 + entrada * 0.03, 0.12, 0.82))) {
      defenders.stats.tackles++
      p.tally.tackles++
      p.pose = 'slide'
      holder.stun = 0.9
      emit('tackle', rival, `${p.name} desarma ${holder.name}.`, { player: p.id, target: holder.id, x: holder.x, y: holder.y })
      if (inBox && chance(state.rng, 0.2)) return reviewContact(state, side, holder, emit)
      if (chance(state.rng, 0.5)) return gain(state, rival, i)
      // Bola espirrada: fica viva para quem chegar primeiro.
      state.holder = -1
      state.kick = null
      state.assist = null
      state.ball.vx = gauss(state.rng) * 11
      state.ball.vy = gauss(state.rng) * 11
      return
    }
    p.stun = 1.1
    emit('dribble', side, `${holder.name} passa por ${p.name}!`, { player: holder.id, target: p.id, x: holder.x, y: holder.y })
    state.think = Math.min(state.think, 0.3)
    return
  }
}

/** Bola solta: vê quem alcança e disputa. Cada jogador tem uma tentativa por chute. */
export function contacts(state: MatchState, emit: Emit): void {
  const { ball, kick } = state
  if (kick) kick.age += DT
  if (kick?.type === 'shot' && keeperContact(state, emit)) return
  const speed = hypot(ball.vx, ball.vy)
  const found: { side: Side; i: number; reach: number }[] = []
  for (const side of [0, 1] as const) {
    if (kick?.type === 'shot' && (side === kick.side || kick.penalty)) continue
    const team = state.teams[side]
    for (const i of onPitch(team)) {
      const p = team.players[i]!
      if (p.stun > 0 || kick?.tried.includes(p) || (i === 0 && kick?.type === 'shot')) continue
      const hands = i === 0 && relX(side, p.x) < 16.5 && Math.abs(p.y - MID_Y) < 20
      const top = hands ? 2.8 : 2.1 + Math.max(0, skill(team, i, 'impulsao')) * 0.35
      const d = dist(p, ball)
      const radius = kick?.type === 'shot' ? 0.85 : hands ? 1.3 : 1
      if (d < radius && ball.z < top) found.push({ side, i, reach: d })
    }
  }
  if (!found.length) return
  const aerial = ball.z > 1.15
  const power = (f: (typeof found)[number]): number => {
    const team = state.teams[f.side]
    const target = kick?.side === f.side && kick.to === f.i ? 0.5 : 0
    const body = aerial ? skill(team, f.i, 'cabeceio') * 0.35 + skill(team, f.i, 'impulsao') * 0.3 + skill(team, f.i, 'forca') * 0.25 : skill(team, f.i, 'interceptacao') * 0.2
    return target + body - f.reach * 0.5 + (f.i === 0 ? 0.7 : 0) + gauss(state.rng) * 0.6
  }
  const winner = found.length === 1 ? found[0]! : found.map((f) => ({ f, s: power(f) })).sort((a, b) => b.s - a.s)[0]!.f
  touch(state, emit, winner.side, winner.i, speed, aerial)
}

function touch(state: MatchState, emit: Emit, side: Side, i: number, speed: number, aerial: boolean): void {
  const { kick, ball } = state
  const team = state.teams[side]
  const p = team.players[i]!
  const friend = kick?.side === side
  kick?.tried.push(p)
  if (friend) {
    const moment = kick.offside[i]
    if (moment && moment.margin > 0 && (moment.margin > 0.9 || chance(state.rng, 0.3))) return callOffside(state, side, i, emit)
    if (moment) state.doubt = moment
  }
  if (kick?.type === 'shot') {
    if (!chance(state.rng, 0.6)) return
    emit('block', side, `${p.name} trava o chute!`, { player: p.id, x: ball.x, y: ball.y })
    Object.assign(ball, { vx: ball.vx * (chance(state.rng, 0.65) ? 0.4 : -0.2), vy: ball.vy * 0.3 + gauss(state.rng) * 14, vz: next(state.rng) * 4, curl: 0 })
    state.kick = { ...kick, type: 'clear', side, from: i, to: -1, keeper: null, offside: {}, tried: [p] }
    return
  }
  const keeper = i === 0
  const odds = friend ? clamp(0.95 + skill(team, i, 'dominio') * 0.04 - Math.max(0, speed - 13) * 0.018, 0.6, 0.99)
    : keeper ? 0.9 : kick ? clamp(0.86 - speed * 0.022 + skill(team, i, 'interceptacao') * 0.13, 0.15, 0.95) : 0.9
  if (!chance(state.rng, odds)) {
    // Domínio ruim ou desvio: a bola escapa mais lenta.
    const wild = friend ? 3 : 9
    Object.assign(ball, { vx: ball.vx * 0.55 + gauss(state.rng) * wild, vy: ball.vy * 0.55 + gauss(state.rng) * wild, vz: friend ? 0 : 1.5, curl: 0 })
    p.stun = 0.25
    if (kick && friend) kick.to = -1
    return
  }
  const passer = kick && friend ? kick.from : -1
  if (kick && passer >= 0 && (kick.type === 'pass' || kick.type === 'cross')) {
    const from = team.players[passer]!
    if (kick.type === 'pass') {
      from.tally.passesOk++
      team.stats.passesOk++
      emit('pass', side, `${from.name} toca para ${p.name}.`, { player: from.id, target: p.id, x: ball.x, y: ball.y })
    }
    state.assist = { side, from: passer, to: i }
  } else if (kick && !friend && kick.type !== 'clear') {
    emit('interception', side, keeper ? `${p.name} sai do gol e fica com a bola.` : `${p.name} corta ${kick.type === 'cross' ? 'o cruzamento' : 'o passe'}.`, { player: p.id, x: ball.x, y: ball.y })
  }
  const keepAssist = state.assist
  gain(state, side, i)
  if (passer >= 0) state.assist = keepAssist
  if (keeper) { state.think = 0.9; return }
  if (!aerial) return
  p.pose = 'jump'
  const x = relX(side, p.x)
  const y = relY(side, p.y)
  if (x > LENGTH - 17 && goalChance(x, y, true) > 0.035) playShot(state, emit, 'header')
  else if (x < 24) playClear(state, true)
}

/** Decide a defesa no instante em que a bola passa pelo goleiro. */
function keeperContact(state: MatchState, emit: Emit): boolean {
  const kick = state.kick!
  const plan = kick.keeper
  if (!plan || plan.result === 'beaten' || kick.age < plan.time) return false
  const side = other(kick.side)
  const keeper = state.teams[side].players[0]!
  const { ball } = state
  const onTarget = Math.abs(ball.y - MID_Y) < GOAL_HALF + 0.5 && ball.z < BAR + 0.35
  if (!onTarget) { kick.keeper = null; return false }
  state.teams[kick.side].stats.onTarget++
  keeper.tally.saves++
  emit('save', side, plan.result === 'catch' ? `${keeper.name} segura firme!` : `Defesaça de ${keeper.name}!`, { player: keeper.id, x: ball.x, y: ball.y })
  if (plan.result === 'catch') {
    keeper.x = ball.x
    keeper.y = ball.y
    gain(state, side, 0)
    state.think = 1.1
    return true
  }
  const outward = Math.sign(ball.y - MID_Y) || 1
  const wide = Math.abs(ball.y - MID_Y) > 0.9 && chance(state.rng, 0.85)
  const back = side === 0 ? 1 : -1
  Object.assign(ball, { vx: wide ? -back * (6 + next(state.rng) * 5) : back * (4 + next(state.rng) * 7), vy: outward * (wide ? 9 + next(state.rng) * 4 : 3 + next(state.rng) * 6), vz: 1 + next(state.rng) * 3, curl: 0 })
  keeper.stun = 0.9
  state.assist = null
  state.kick = { ...kick, type: 'clear', side, from: 0, to: -1, keeper: null, offside: {}, tried: [keeper] }
  return true
}

/** Leva o goleiro até o ponto da defesa no tempo exato do chute. */
export function moveKeeper(state: MatchState): void {
  const kick = state.kick
  if (kick?.type !== 'shot' || !kick.keeper) return
  const keeper = state.teams[other(kick.side)].players[0]!
  const left = kick.keeper.time - kick.age
  if (left <= 0) return
  keeper.y += (kick.keeper.y - keeper.y) * Math.min(1, DT / left)
  keeper.vy = 0
  keeper.vx = 0
}
