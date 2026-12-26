import { playCross, playPass, playShot } from './actions'
import { BAR, BOX_DEPTH, BOX_HALF, GOAL_HALF, LENGTH, MID_Y, PAUSE, SPOT, WALL, WIDTH } from './config'
import { replaceKeeper } from './coach'
import type { Emit, MatchPlayer, MatchState, RestartType, Side, Spot } from './types'
import { clamp, dist, flip, nearestTo, onPitch, other, outfield, place, relX, relY, skill } from './util'
import { slotsOf } from '../collection/formations'
import { chance, next } from '../../shared/rng'

/** Bola parada: escolhe o cobrador e arruma os times quando o lance pede. */
export function setRestart(state: MatchState, type: RestartType, side: Side, spot: Spot): void {
  const team = state.teams[side]
  const field = outfield(team)
  const pool = field.length ? field : onPitch(team)
  const x = relX(side, spot.x)
  const d = Math.hypot(LENGTH - x, spot.y - MID_Y)
  const wall = type === 'freekick' && d < 32
  const best = (key: 'curva' | 'cruzamento' | 'finalizacao'): number => pool.reduce((a, b) => (skill(team, b, key) > skill(team, a, key) ? b : a), pool[0]!)
  const taker = type === 'goalkick' ? 0 : type === 'corner' ? best('cruzamento') : type === 'penalty' ? best('finalizacao') : wall ? best('curva')
    : type === 'kickoff' ? pool.reduce((a, b) => (slotsOf(team.formation)[b]!.x > slotsOf(team.formation)[a]!.x ? b : a), pool[0]!) : nearestTo(team, spot, pool)
  state.phase = 'restart'
  state.possession = side
  state.holder = -1
  state.kick = null
  state.assist = null
  state.doubt = null
  Object.assign(state.ball, { x: spot.x, y: spot.y, z: 0, vx: 0, vy: 0, vz: 0, curl: 0 })
  state.restart = { type, side, x: spot.x, y: spot.y, taker, wall, timer: wall ? PAUSE.shotFreekick : PAUSE[type] }
  for (const t of state.teams) for (const p of t.players) { p.run = 0; p.pose = 'normal'; p.stun = 0 }
  if (type === 'corner' || type === 'penalty' || type === 'kickoff' || wall) {
    arrange(state)
    state.cut++
  } else if (dist(team.players[taker]!, spot) > 12) place(team.players[taker]!, spot)
}

/** Posições das bolas paradas em que o time todo se reorganiza. */
function arrange(state: MatchState): void {
  const { type, side, taker, x, y } = state.restart!
  const attack = state.teams[side]
  const defense = state.teams[other(side)]
  const put = (s: Side, i: number, spot: Spot): void => place(state.teams[s].players[i]!, flip(side, spot))
  const bx = relX(side, x)
  const by = relY(side, y)
  const rows = (s: Side): number[] => onPitch(state.teams[s]).filter((i) => i !== 0).sort((a, b) => slotsOf(state.teams[s].formation)[b]!.x - slotsOf(state.teams[s].formation)[a]!.x)

  if (type === 'kickoff') {
    for (const s of [0, 1] as const) {
      const slots = slotsOf(state.teams[s].formation)
      for (const i of onPitch(state.teams[s])) place(state.teams[s].players[i]!, flip(s, { x: Math.min(slots[i]!.x * LENGTH * 0.56 + 1, LENGTH / 2 - (s === side ? 2 : 10)), y: slots[i]!.y * WIDTH }))
    }
    place(attack.players[taker]!, { x: LENGTH / 2, y: MID_Y })
    return
  }
  if (!attack.players[0]!.sentOff) put(side, 0, { x: 22, y: MID_Y })
  if (!defense.players[0]!.sentOff) put(other(side), 0, { x: LENGTH - (type === 'penalty' ? 0.3 : 1.4), y: MID_Y + (type === 'freekick' ? (by - MID_Y) * 0.05 : 0) })
  const mates = rows(side).filter((i) => i !== taker)
  const rivals = rows(other(side))
  if (type === 'penalty') {
    mates.forEach((i, k) => put(side, i, { x: LENGTH - BOX_DEPTH - (k > 6 ? 26 : 5.5), y: MID_Y - 13 + k * 4 }))
    rivals.forEach((i, k) => put(other(side), i, { x: LENGTH - BOX_DEPTH - 2, y: MID_Y - 15 + k * 3.6 }))
    put(side, taker, { x: bx - 4, y: MID_Y - 1.5 })
    return
  }
  const near = by < MID_Y ? -1 : 1
  const wall = type === 'freekick' ? rivals.splice(-4, Math.abs(by - MID_Y) < 16 ? 4 : 2) : []
  const toGoal = { x: LENGTH - bx, y: MID_Y - by }
  const d = Math.hypot(toGoal.x, toGoal.y) || 1
  wall.forEach((i, k) => {
    const off = (k - (wall.length - 1) / 2) * 0.75
    put(other(side), i, { x: bx + (toGoal.x / d) * WALL - (toGoal.y / d) * off, y: by + (toGoal.y / d) * WALL + (toGoal.x / d) * off })
  })
  const boxX = Math.max(bx + 6, LENGTH - 12)
  const crowd = 6
  mates.forEach((i, k) => put(side, i, k < crowd
    ? { x: Math.min(LENGTH - 5, boxX + (k % 3) * 2.2), y: MID_Y + near * (6 - k * 2.4) }
    : { x: [bx > 90 ? LENGTH - 24 : bx - 6, 58, 48][k - crowd] ?? 45, y: MID_Y + near * [2, -12, 10][(k - crowd) % 3]! }))
  rivals.forEach((i, k) => put(other(side), i, k < 7
    ? { x: Math.min(LENGTH - 3.5, boxX + 1.3 + (k % 3) * 2.2), y: MID_Y + near * (6.6 - k * 2.3) }
    : { x: LENGTH - 22 - (k - 7) * 14, y: MID_Y + near * [3, -4, 6][(k - 7) % 3]! }))
  put(side, taker, { x: type === 'corner' ? LENGTH + 0.4 : bx - 2, y: type === 'corner' ? (near < 0 ? 0.2 : WIDTH - 0.2) : by })
}

export function takeRestart(state: MatchState, emit: Emit): void {
  const r = state.restart!
  const team = state.teams[r.side]
  const index = team.players[r.taker] && !team.players[r.taker]!.sentOff ? r.taker : nearestTo(team, r, onPitch(team))
  const p = team.players[index]!
  state.phase = 'play'
  state.restart = null
  state.possession = r.side
  state.holder = index
  Object.assign(state.ball, { x: r.x, y: r.y, z: 0 })
  p.x = r.x
  p.y = r.y
  state.think = 0
  const order = state.shout?.side === r.side ? state.shout.kind : null
  if (r.type === 'corner') return playCross(state, emit, true)
  if (r.type === 'penalty') return playShot(state, emit, 'penalty')
  if (r.wall) {
    const d = Math.hypot(LENGTH - relX(r.side, r.x), r.y - MID_Y)
    const direct = order === 'chuta' || (order !== 'cruza' && order !== 'toca' && chance(state.rng, clamp(1.35 - d / 28 - Math.abs(r.y - MID_Y) / 34 + team.plan.chute * 0.15, 0.03, 0.9)))
    state.shout = null
    if (direct) return playShot(state, emit, 'freekick')
    if (order !== 'toca') return playCross(state, emit)
  }
  const pool = onPitch(team).filter((i) => i !== index)
  if (!pool.length) return
  if (r.type === 'throw' || r.type === 'goalkick') {
    const rivals = state.teams[other(r.side)]
    const long = r.type === 'goalkick' && chance(state.rng, clamp(0.35 - team.plan.toque * 0.15, 0.05, 0.9))
    const value = (i: number): number => {
      const m = team.players[i]!
      const d = dist(m, r)
      const free = Math.min(8, dist(rivals.players[nearestTo(rivals, m, onPitch(rivals))]!, m))
      return free * 1.4 - Math.abs(d - (long ? 48 : 12)) * 0.35 + (d > 26 && !long ? -20 : 0) + next(state.rng) * 3
    }
    const to = pool.reduce((a, b) => (value(b) > value(a) ? b : a))
    const m = team.players[to]!
    return playPass(state, { to, spot: { x: m.x + m.vx * 0.4, y: m.y + m.vy * 0.4 }, kind: long ? 'high' : 'ground' }, true)
  }
  if (r.type === 'kickoff') {
    const to = nearestTo(team, r, pool)
    return playPass(state, { to, spot: team.players[to]!, kind: 'ground' }, true)
  }
}

export function callFoul(state: MatchState, by: Side, index: number, emit: Emit): void {
  const team = state.teams[by]
  const side = other(by)
  const p = team.players[index]!
  const victim = state.teams[side].players[state.holder]!
  const spot = { x: victim.x, y: victim.y }
  const x = relX(side, spot.x)
  const inBox = x > LENGTH - BOX_DEPTH && Math.abs(spot.y - MID_Y) < BOX_HALF
  team.stats.fouls++
  p.tally.fouls++
  emit('foul', by, `Falta de ${p.name} em ${victim.name}.`, { player: p.id, target: victim.id, ...spot })
  const hard = team.plan.entrada
  if (chance(state.rng, 0.006 + Math.max(0, hard) * 0.005)) dismiss(state, by, index, emit, 'Vermelho direto')
  else if (chance(state.rng, (p.yellow ? 0.09 : 0.18) + hard * 0.035)) {
    team.stats.yellows++
    if (p.yellow) dismiss(state, by, index, emit, 'Segundo amarelo')
    else {
      p.yellow = true
      emit('yellow', by, `Cartão amarelo para ${p.name}.`, { player: p.id })
    }
  }
  if (!victim.injured && chance(state.rng, 0.02 + Math.max(0, hard) * 0.01)) {
    victim.injured = true
    emit('injury', side, `${victim.name} sentiu e está jogando no sacrifício.`, { player: victim.id })
  }
  if (!inBox) {
    emit('freekick', side, x > LENGTH - 32 ? `Falta perigosa para o ${state.teams[side].name}.` : `Falta para o ${state.teams[side].name}.`, spot)
    setRestart(state, 'freekick', side, spot)
    victim.pose = 'down'
    return
  }
  emit('penalty', side, `Pênalti para o ${state.teams[side].name}!`, spot)
  setRestart(state, 'penalty', side, flip(side, { x: LENGTH - SPOT, y: MID_Y }))
  if (!chance(state.rng, 0.4)) return
  const overturned = chance(state.rng, 0.3)
  startReview(state, { incident: 'penalty', called: true, side, overturned, player: victim, moment: null, reason: overturned ? 'O defensor tocou primeiro na bola.' : 'Houve o contato dentro da área.' }, emit)
}

/** O juiz mandou seguir, mas a cabine viu um contato na área. */
export function reviewContact(state: MatchState, side: Side, victim: MatchPlayer, emit: Emit): void {
  setRestart(state, 'penalty', side, flip(side, { x: LENGTH - SPOT, y: MID_Y }))
  const overturned = chance(state.rng, 0.55)
  startReview(state, { incident: 'penalty', called: false, side, overturned, player: victim, moment: null, reason: overturned ? 'Disputa normal pela bola.' : `${victim.name} foi tocado antes da bola.` }, emit)
}

function dismiss(state: MatchState, side: Side, index: number, emit: Emit, reason: string): void {
  const p = state.teams[side].players[index]!
  p.sentOff = true
  state.teams[side].stats.reds++
  emit('red', side, `${reason}: ${p.name} está expulso!`, { player: p.id })
  if (index === 0) replaceKeeper(state, side, emit)
}

export function callOffside(state: MatchState, side: Side, index: number, emit: Emit): void {
  const p = state.teams[side].players[index]!
  state.teams[side].stats.offsides++
  emit('offside', side, `Impedimento de ${p.name}.`, { player: p.id, x: p.x, y: p.y })
  setRestart(state, 'freekick', other(side), { x: clamp(p.x, 1, LENGTH - 1), y: p.y })
}

/** Bola além das linhas: gol, trave, escanteio, tiro de meta ou lateral. */
export function checkLines(state: MatchState, before: Spot & { z: number }, emit: Emit): void {
  const { ball, kick } = state
  const last = kick?.side ?? state.possession
  if (ball.x < 0 || ball.x > LENGTH) {
    const attack: Side = ball.x > LENGTH ? 0 : 1
    const line = attack === 0 ? LENGTH : 0
    const u = clamp((line - before.x) / (ball.x - before.x || 1), 0, 1)
    const y = before.y + (ball.y - before.y) * u
    const z = Math.max(0, before.z + (ball.z - before.z) * u)
    const off = Math.abs(y - MID_Y)
    if ((Math.abs(off - GOAL_HALF) < 0.13 && z < BAR + 0.1) || (Math.abs(z - BAR) < 0.12 && off < GOAL_HALF)) {
      const shooter = kick && state.teams[kick.side].players[kick.from]
      emit('post', attack, z > BAR - 0.13 ? 'No travessão!' : 'Na trave!', { player: shooter?.id, x: line, y })
      Object.assign(ball, { x: line, y, z, vx: -ball.vx * 0.45, vy: ball.vy * 0.6 + (off < GOAL_HALF ? 1 : 2) * Math.sign(MID_Y - y), curl: 0 })
      if (kick) state.kick = { ...kick, type: 'clear', keeper: null, to: -1, offside: {}, tried: [] }
      return
    }
    if (off < GOAL_HALF && z < BAR) return scoreGoal(state, attack, { x: line, y, z }, emit)
    if (kick?.type === 'shot') emit('miss', kick.side, z > BAR && off < GOAL_HALF ? 'Por cima do gol!' : 'Para fora.', { player: state.teams[kick.side].players[kick.from]!.id, x: line, y })
    if (last === attack) {
      emit('goalkick', other(attack), 'Tiro de meta.', { x: line, y })
      return setRestart(state, 'goalkick', other(attack), flip(other(attack), { x: 5.5, y: MID_Y + (next(state.rng) < 0.5 ? -6 : 6) }))
    }
    state.teams[attack].stats.corners++
    const corner = { x: line, y: y < MID_Y ? 0.3 : WIDTH - 0.3 }
    emit('corner', attack, `Escanteio para o ${state.teams[attack].name}.`, corner)
    return setRestart(state, 'corner', attack, corner)
  }
  if (ball.y >= 0 && ball.y <= WIDTH) return
  const spot = { x: clamp(ball.x, 1, LENGTH - 1), y: ball.y < 0 ? 0 : WIDTH }
  emit('throw', other(last), `Lateral para o ${state.teams[other(last)].name}.`, spot)
  setRestart(state, 'throw', other(last), spot)
}

function scoreGoal(state: MatchState, side: Side, at: { x: number; y: number; z: number }, emit: Emit): void {
  const team = state.teams[side]
  const { kick, assist, doubt } = state
  const own = !kick || kick.side !== side
  const scorer = own ? null : team.players[kick.from]!
  const helper = !own && assist?.side === side && assist.to === kick.from && assist.from !== kick.from ? team.players[assist.from]! : null
  team.score++
  if (scorer) {
    scorer.tally.goals++
    if (kick!.type === 'shot') team.stats.onTarget++
  }
  if (helper) helper.tally.assists++
  emit('goal', side, scorer ? `GOL do ${team.name}! ${scorer.name} marca${kick!.penalty ? ' de pênalti' : ''}.` : `GOL CONTRA! O ${team.name} agradece.`, { player: scorer?.id, target: helper?.id, ...at })
  state.goal = { side, scorer, assist: helper, ...at }
  state.phase = 'goal'
  state.timer = PAUSE.goal
  state.holder = -1
  state.restart = null
  state.review = null
  if (doubt && !own && !kick!.penalty) {
    const overturned = doubt.margin > 0
    state.review = { incident: 'goal', called: true, side, overturned, player: scorer, moment: doubt, reason: `${doubt.attackerName} ${overturned ? 'à frente' : 'atrás'} da linha por ${Math.max(1, Math.round(Math.abs(doubt.margin) * 100))} cm.` }
  }
  for (const i of onPitch(team)) team.players[i]!.pose = 'cheer'
}

function startReview(state: MatchState, review: NonNullable<MatchState['review']>, emit: Emit): void {
  state.review = review
  state.phase = 'review'
  state.timer = PAUSE.review
  emit('var-check', review.side, review.incident === 'goal' ? 'VAR revisa possível impedimento no gol.' : !review.called ? 'VAR chama o juiz: possível pênalti não marcado.' : 'VAR revisa o lance do pênalti.')
}

/** Fim da comemoração: vai para o VAR ou para a saída de bola. */
export function afterGoal(state: MatchState, emit: Emit): void {
  if (state.review) return startReview(state, state.review, emit)
  const { side } = state.goal!
  state.goal = null
  setRestart(state, 'kickoff', other(side), { x: LENGTH / 2, y: MID_Y })
}

export function resolveReview(state: MatchState, emit: Emit): void {
  const { incident, side, overturned, reason, moment, player, called } = state.review!
  const goal = state.goal
  state.review = null
  state.goal = null
  if (incident === 'penalty') {
    if (!overturned) {
      emit('var-confirmed', side, `${called ? 'VAR confirma o pênalti.' : 'Pênalti marcado com o VAR!'} ${reason}`)
      state.phase = 'restart'
      return
    }
    emit('var-annulled', side, `${called ? 'Pênalti cancelado pelo VAR.' : 'Sem pênalti.'} ${reason}`)
    return setRestart(state, 'goalkick', other(side), flip(other(side), { x: 5.5, y: MID_Y - 6 }))
  }
  const team = state.teams[side]
  if (!overturned) {
    emit('var-confirmed', side, `VAR confirma: gol legal! ${reason}`)
    return setRestart(state, 'kickoff', other(side), { x: LENGTH / 2, y: MID_Y })
  }
  team.score--
  team.stats.offsides++
  if (player) player.tally.goals--
  if (goal?.assist) goal.assist.tally.assists--
  emit('var-annulled', side, `Gol anulado! ${reason}`)
  setRestart(state, 'freekick', other(side), moment!.attacker)
}
