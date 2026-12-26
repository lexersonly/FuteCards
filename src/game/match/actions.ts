import { groundPass, loft } from './ball'
import { BAR, BOX_HALF, GOAL_HALF, GROUND_DRAG, LENGTH, MID_Y, WIDTH } from './config'
import type { Emit, Kick, MatchState, OffsideMoment, Shout, Side, Spot } from './types'
import { clamp, dist, flip, gauss, hypot, nearestTo, offsideLine, onPitch, other, outfield, relX, relY, skill, threat, topSpeed } from './util'
import { chance, next } from '../../shared/rng'

/** Chance de gol estimada pela abertura do gol vista do ponto do chute. */
export function goalChance(x: number, y: number, header = false): number {
  const dx = Math.max(0.5, LENGTH - x)
  const dy = y - MID_Y
  const open = Math.atan2(GOAL_HALF * 2 * dx, dx * dx + dy * dy - GOAL_HALF * GOAL_HALF)
  return clamp(0.62 * Math.max(0, open) ** 2.1 * (header ? 0.55 : 1), 0.004, 0.75)
}

function release(state: MatchState, kick: Pick<Kick, 'type' | 'to'> & Partial<Kick>): Kick {
  const side = state.possession
  const from = state.holder
  const player = state.teams[side].players[from]!
  player.stun = 0.35
  state.holder = -1
  state.kick = { side, from, age: 0, tried: [player], offside: {}, keeper: null, penalty: false, ...kick }
  return state.kick
}

/** Guarda quem estava à frente da linha no instante do toque. Lateral, escanteio e tiro de meta não têm impedimento. */
function offsideMoments(state: MatchState): Record<number, OffsideMoment> {
  const side = state.possession
  const team = state.teams[side]
  const { x: last, defender } = offsideLine(state, side)
  const line = Math.max(last, relX(side, state.ball.x), LENGTH / 2)
  const rival = state.teams[other(side)].players[defender]!
  const moments: Record<number, OffsideMoment> = {}
  for (const i of outfield(team)) {
    const p = team.players[i]!
    const margin = relX(side, p.x) - line
    if (i !== state.holder && margin > -1.4) {
      moments[i] = { side, attacker: { x: p.x, y: p.y }, defender: { x: rival.x, y: rival.y }, ball: { x: state.ball.x, y: state.ball.y }, margin, attackerName: p.name, defenderName: rival.name }
    }
  }
  return moments
}

interface Option {
  to: number
  spot: Spot
  kind: 'ground' | 'through' | 'high'
  odds: number
  score: number
}

/** Probabilidade de o passe chegar, contando quem pode cortar o caminho e a marcação no destino. */
function passOdds(state: MatchState, spot: Spot, kind: Option['kind'], d: number): number {
  const side = state.possession
  const rivals = state.teams[other(side)]
  const from = state.ball
  const passer = skill(state.teams[side], state.holder, kind === 'high' ? 'passeLongo' : 'passeCurto')
  const total = kind === 'high' ? 1 + d / 28 : Math.log((7 + GROUND_DRAG * d) / 7) / GROUND_DRAG
  let odds = 0.97 + passer * 0.02 - d * (kind === 'high' ? 0.009 : 0.004)
  for (const i of onPitch(rivals)) {
    const o = rivals.players[i]!
    const u = clamp(((o.x - from.x) * (spot.x - from.x) + (o.y - from.y) * (spot.y - from.y)) / (d * d), 0, 1)
    const off = hypot(o.x - from.x - (spot.x - from.x) * u, o.y - from.y - (spot.y - from.y) * u)
    if (u > 0.82) odds *= clamp(0.52 + off * (kind === 'ground' ? 0.13 : 0.085), 0.4, 1)
    else if (kind !== 'high' && u > 0.04) odds *= clamp(0.35 + (off - 0.5 - Math.max(0, u * total - 0.2) * 2.4) * 0.45, 0.25, 1)
  }
  return clamp(odds, 0.03, 0.98)
}

function passOptions(state: MatchState): Option[] {
  const side = state.possession
  const team = state.teams[side]
  const { toque, mentalidade, largura } = team.plan
  const bx = relX(side, state.ball.x)
  const by = relY(side, state.ball.y)
  const line = Math.max(offsideLine(state, side).x, bx, LENGTH / 2)
  const options: Option[] = []
  for (const i of onPitch(team)) {
    if (i === state.holder) continue
    const p = team.players[i]!
    const px = relX(side, p.x)
    const kinds: Option['kind'][] = p.run > 0 && px > 45 ? ['through', 'ground'] : ['ground']
    if (dist(p, state.ball) > 24) kinds.push('high')
    for (const kind of kinds) {
      const lead = kind === 'through' ? 1.5 : 0.5
      const ahead = kind === 'through' ? 5 : 0
      const spot = { x: clamp(p.x + p.vx * lead + (side === 0 ? ahead : -ahead), 2, LENGTH - 2), y: clamp(p.y + p.vy * lead, 1.5, WIDTH - 1.5) }
      const d = dist(spot, state.ball)
      if (d < 4 || (i === 0 && bx > 45)) continue
      let odds = passOdds(state, spot, kind, d)
      if (px > line + 2.2) odds *= 0.35
      const x = relX(side, spot.x)
      const y = relY(side, spot.y)
      const wide = Math.abs(y - MID_Y) > 18
      // Vale o perigo criado, menos o risco de perder a bola ali.
      let score = odds * threat(x, y) * 1.15 - (1 - odds) * (0.05 + threat(LENGTH - x, y) * 0.8)
      score += (x - bx) * 0.0007 * (1 + mentalidade * 0.35 - toque * 0.26) * odds
      score += toque * 0.012 * (odds - 0.6) + (d < 18 ? toque * 0.007 : -toque * 0.008)
      score += (wide ? 1 : -1) * largura * 0.006
      if (Math.abs(y - by) > 30 && kind === 'ground') score -= 0.02
      options.push({ to: i, spot, kind, odds, score })
    }
  }
  return options
}

export function playPass(state: MatchState, option: Pick<Option, 'to' | 'spot' | 'kind'>, freeOfOffside = false): void {
  const side = state.possession
  const team = state.teams[side]
  const passer = team.players[state.holder]!
  const d = dist(option.spot, state.ball)
  const high = option.kind === 'high'
  const pressure = clamp(1 - nearestRival(state, passer) / 4, 0, 1)
  const error = d * Math.max(0.02, 0.075 - skill(team, state.holder, high ? 'passeLongo' : 'passeCurto') * 0.022 + pressure * 0.03) * (high ? 1.3 : 1)
  const spot = { x: option.spot.x + gauss(state.rng) * error, y: option.spot.y + gauss(state.rng) * error }
  const offside = freeOfOffside ? {} : offsideMoments(state)
  passer.tally.passes++
  team.stats.passes++
  release(state, { type: 'pass', to: option.to, offside })
  if (high) loft(state.ball, spot, 0.6, 1 + d / 28)
  else groundPass(state.ball, spot, option.kind === 'through' ? 5 : 7.5)
}

export function playCross(state: MatchState, emit: Emit, corner = false): void {
  const side = state.possession
  const team = state.teams[side]
  const p = team.players[state.holder]!
  const near = relY(side, state.ball.y) < MID_Y ? -1 : 1
  const targets = outfield(team).filter((i) => i !== state.holder && relX(side, team.players[i]!.x) > LENGTH - 20 && Math.abs(relY(side, team.players[i]!.y) - MID_Y) < 14)
  const to = targets.length ? targets.reduce((a, b) => (skill(team, b, 'cabeceio') + next(state.rng) * 1.2 > skill(team, a, 'cabeceio') + next(state.rng) * 1.2 ? b : a)) : -1
  const mate = team.players[to]
  const base = mate ? { x: Math.max(relX(side, mate.x) + 1, LENGTH - 13), y: relY(side, mate.y) } : { x: LENGTH - 9, y: MID_Y - near * 3 }
  const error = 2.6 - skill(team, state.holder, 'cruzamento') * 1.2
  const spot = flip(side, { x: Math.min(base.x + gauss(state.rng) * error, LENGTH - 4), y: base.y + gauss(state.rng) * error })
  const offside = corner ? {} : offsideMoments(state)
  const time = 0.8 + dist(spot, state.ball) / 27
  emit('cross', side, corner ? `${p.name} cobra o escanteio.` : `${p.name} cruza na área.`, { player: p.id, x: state.ball.x, y: state.ball.y })
  release(state, { type: 'cross', to, offside })
  loft(state.ball, spot, 1.9, time, near * (2 + skill(team, state.kick!.from, 'curva') * 2))
}

const VERBS = { shot: 'finaliza', header: 'sobe de cabeça', freekick: 'bate a falta direto', penalty: 'corre para a bola' } as const

export function playShot(state: MatchState, emit: Emit, kind: keyof typeof VERBS = 'shot'): void {
  const side = state.possession
  const team = state.teams[side]
  const index = state.holder
  const p = team.players[index]!
  const x = relX(side, state.ball.x)
  const y = relY(side, state.ball.y)
  const d = hypot(LENGTH - x, y - MID_Y)
  const pressure = kind === 'shot' ? clamp(1 - nearestRival(state, p) / 3, 0, 1) : 0
  const technique = skill(team, index, kind === 'header' ? 'cabeceio' : kind === 'freekick' ? 'curva' : 'finalizacao')
  const corner = kind === 'penalty' && state.aim !== null ? state.aim * (side === 0 ? 1 : -1) : next(state.rng) < 0.5 ? -1 : 1
  const spread = kind === 'penalty' ? 0.5 - technique * 0.15 : clamp(d, 6, 40) * Math.max(0.05, (kind === 'header' ? 0.17 : 0.145) - technique * 0.045 + pressure * 0.05)
  const aimY = MID_Y + corner * (GOAL_HALF - 0.75) + gauss(state.rng) * spread
  const aimZ = Math.max(0.1, 0.35 + next(state.rng) * 1.5 + gauss(state.rng) * spread * 0.62)
  const speed = kind === 'penalty' ? 23 : kind === 'header' ? 14.5 : kind === 'freekick' ? 22 + skill(team, index, 'potencia') * 2 : 24 + skill(team, index, 'potencia') * 4
  const curl = kind === 'header' || kind === 'penalty' ? 0 : gauss(state.rng) * (1.5 + Math.max(0, skill(team, index, 'curva')) * 3)
  const time = d / speed
  const xg = kind === 'penalty' ? 0.77 : goalChance(x, y, kind === 'header')
  team.stats.shots++
  team.stats.xg += xg
  p.tally.shots++
  emit('shot', side, `${p.name} ${VERBS[kind]}!`, { player: p.id, x: state.ball.x, y: state.ball.y })
  const kick = release(state, { type: 'shot', to: -1, penalty: kind === 'penalty' })
  state.aim = null
  loft(state.ball, flip(side, { x: LENGTH, y: aimY }), aimZ, time, curl)
  planKeeper(state, kick, { y: aimY, z: aimZ, time, speed, startX: x, startY: y })
  if (kind === 'freekick' && kick.keeper) state.ball.vz += 0.6
}

/** O goleiro reage, voa e alcança (ou não). O resultado sai do espaço, do tempo e das qualidades dele. */
function planKeeper(state: MatchState, kick: Kick, shot: { y: number; z: number; time: number; speed: number; startX: number; startY: number }): void {
  const side = kick.side
  const team = state.teams[other(side)]
  const keeper = team.players[0]!
  if (keeper.sentOff || Math.abs(shot.y - MID_Y) > GOAL_HALF + 2.5 || shot.z > BAR + 1.2) return
  const kx = relX(side, keeper.x)
  const u = clamp((kx - shot.startX) / (LENGTH - shot.startX || 1), 0, 1)
  const y = shot.startY + (shot.y - shot.startY) * u
  const time = shot.time * u
  const [reflexes, reach, positioning, hands] = [skill(team, 0, 'reflexos'), skill(team, 0, 'alcance'), skill(team, 0, 'colocacao'), skill(team, 0, 'defesa')]
  const dy = Math.abs(y - relY(side, keeper.y))
  const guess = kick.penalty ? (chance(state.rng, 0.4) ? 0.25 : -1.6) : 0
  const cover = 1.72 + reach * 0.22 + positioning * 0.15 + (4.1 + reflexes * 0.6) * Math.max(0, time - 0.24 + reflexes * 0.05) + guess
  const margin = cover - dy - Math.max(0, shot.z - 1.5) * 0.5
  const odds = 0.93 / (1 + Math.exp(-(margin * 1.8 + hands * 0.4 - (shot.speed - 22) * 0.05)))
  const saved = chance(state.rng, odds)
  const safe = chance(state.rng, clamp(0.3 + hands * 0.15 + margin * 0.05 - (shot.speed - 20) * 0.025, 0.08, 0.85))
  // Vencido, ele voa e não chega: para a uma distância que a bola realmente passa.
  const short = saved ? y : relY(side, keeper.y) + clamp(y - relY(side, keeper.y), -1, 1) * Math.max(0, dy - 1.1) * 0.75
  const at = flip(side, { x: 0, y: short })
  kick.keeper = { y: at.y, z: shot.z, time: Math.max(0.12, time), result: saved ? (safe ? 'catch' : 'parry') : 'beaten' }
  keeper.pose = dy > 0.9 ? 'dive' : 'jump'
}

export function playClear(state: MatchState, header = false): void {
  const side = state.possession
  const from = { x: relX(side, state.ball.x), y: relY(side, state.ball.y) }
  const spot = flip(side, { x: Math.min(LENGTH - 8, from.x + (header ? 14 : 32) + next(state.rng) * 14), y: clamp(from.y + (next(state.rng) - 0.5) * 44, -6, WIDTH + 6) })
  release(state, { type: 'clear', to: -1 })
  loft(state.ball, spot, 0, header ? 1.3 : 2)
}

export function nearestRival(state: MatchState, at: Spot): number {
  const team = state.teams[other(state.possession)]
  return dist(team.players[nearestTo(team, at, onPitch(team))]!, at)
}

const obey = (state: MatchState): Shout | null => (state.shout && state.shout.side === state.possession ? state.shout.kind : null)

/** O dono da bola escolhe entre chutar, passar, cruzar, conduzir, driblar ou afastar. */
export function decide(state: MatchState, emit: Emit): void {
  const side = state.possession
  const team = state.teams[side]
  const i = state.holder
  const p = team.players[i]!
  const x = relX(side, p.x)
  const y = relY(side, p.y)
  const order = obey(state)
  const space = nearestRival(state, p)
  const noise = (): number => 1 + gauss(state.rng) * (0.4 - skill(team, i, 'controle') * 0.08)
  state.think = 0.25 + next(state.rng) * 0.3

  const options = passOptions(state)
  const best = options.reduce<{ option: Option; score: number } | null>((top, option) => {
    const score = option.score + Math.abs(option.score) * (noise() - 1) + gauss(state.rng) * 0.006
    return !top || score > top.score ? { option, score } : top
  }, null)
  const wide = Math.abs(y - MID_Y) > 12
  const canCross = x > LENGTH - 27 && wide && i !== 0
  const canShoot = x > LENGTH - 36 && i !== 0
  const usedOrder = (): void => { if (order !== 'segura') state.shout = null }

  if (order === 'chuta' && x > LENGTH - 45) { usedOrder(); return playShot(state, emit) }
  if (order === 'cruza' && x > LENGTH - 40 && Math.abs(y - MID_Y) > 9) { usedOrder(); return playCross(state, emit) }
  if (order === 'toca' && best) {
    usedOrder()
    const safe = options.reduce((a, b) => (b.odds + b.score > a.odds + a.score ? b : a))
    return playPass(state, safe)
  }

  const bodies = blockers(state, x, y)
  const shotValue = canShoot ? goalChance(x, y) * (1 - bodies * 0.17) * 1.95 * (1 + team.plan.chute * 0.26) * noise() : -1
  const crossValue = canCross ? (0.12 + skill(team, i, 'cruzamento') * 0.012 + team.plan.cruzamento * 0.022) * noise() * (inBox(state) ? 1 : 0.35) : -1
  const ahead = Math.min(x + 6, LENGTH - 5)
  const keep = clamp(0.62 + space * 0.055 + skill(team, i, 'conducao') * 0.06, 0.3, 0.97)
  let carryValue = i === 0 ? -1 : (keep * threat(ahead, y + (MID_Y - y) * 0.15) * 0.98 - (1 - keep) * 0.05) * noise() - team.plan.toque * 0.006
  if (order === 'dribla') { carryValue = 1; usedOrder() }
  if (order === 'segura') {
    // Prende a bola: só solta em passe muito seguro ou quando está sozinho na cara do gol.
    if (shotValue < 0.25) {
      const safe = options.filter((o) => o.odds > 0.88).sort((a, b) => b.odds - a.odds)[0]
      if (space < 3 && safe) return playPass(state, safe)
      carryValue = 1
    }
  }
  const passValue = best?.score ?? -1
  const top = Math.max(shotValue, crossValue, carryValue, passValue)
  if (top === shotValue && canShoot) return playShot(state, emit)
  if (top === crossValue && canCross) return playCross(state, emit)
  if (space < 3 && x < 34 && i !== 0 && best && best.option.odds < 0.72) return playClear(state)
  if (top === passValue && best) return playPass(state, best.option)
  carry(state, x, y)
}

function carry(state: MatchState, x: number, y: number): void {
  const side = state.possession
  const p = state.teams[side].players[state.holder]!
  const rivals = state.teams[other(side)]
  const goalward = x > LENGTH - 30 ? (MID_Y - y) * 0.45 : 0
  let dy = goalward + gauss(state.rng) * 2.5
  let dx = 7
  const i = nearestTo(rivals, p, onPitch(rivals))
  const o = rivals.players[i]!
  const away = { x: x - relX(side, o.x), y: y - relY(side, o.y) }
  const d = hypot(away.x, away.y) || 1
  if (d < 4.5) {
    dy += (away.y / d) * 4 || 3
    if (relX(side, o.x) > x) dx = 4.5
  }
  const at = flip(side, { x: clamp(x + dx, 1, LENGTH - 2), y: clamp(y + dy, 2, WIDTH - 2) })
  p.tx = at.x
  p.ty = at.y
}

const inBox = (state: MatchState): boolean => outfield(state.teams[state.possession]).some((i) => {
  const p = state.teams[state.possession].players[i]!
  return i !== state.holder && relX(state.possession, p.x) > LENGTH - 18 && Math.abs(p.y - MID_Y) < BOX_HALF * 0.75
})

/** Quantos defensores estão na frente do chute. */
function blockers(state: MatchState, x: number, y: number): number {
  const side = state.possession
  const team = state.teams[other(side)]
  const d = hypot(LENGTH - x, MID_Y - y) || 1
  return outfield(team).filter((i) => {
    const ox = relX(side, team.players[i]!.x) - x
    const oy = relY(side, team.players[i]!.y) - y
    const along = (ox * (LENGTH - x) + oy * (MID_Y - y)) / d
    return along > 0.3 && along < d && Math.abs(ox * (MID_Y - y) - oy * (LENGTH - x)) / d < 1.1
  }).length
}

/** Velocidade do dono da bola, usada para colocar a bola à frente do pé. */
export function dribbleBall(state: MatchState): void {
  const side: Side = state.possession
  const team = state.teams[side]
  const p = team.players[state.holder]!
  const speed = hypot(p.vx, p.vy)
  const lead = 0.45 + (speed / topSpeed(team, state.holder)) * 0.5
  const dirX = speed > 0.4 ? p.vx / speed : side === 0 ? 1 : -1
  const dirY = speed > 0.4 ? p.vy / speed : 0
  const b = state.ball
  b.x += (p.x + dirX * lead - b.x) * 0.7
  b.y += (p.y + dirY * lead - b.y) * 0.7
  b.x = clamp(b.x, 0.1, LENGTH - 0.1)
  b.y = clamp(b.y, 0.1, WIDTH - 0.1)
  b.z = 0
  b.vx = p.vx
  b.vy = p.vy
  b.vz = 0
  b.curl = 0
}
