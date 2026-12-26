import { ballPath } from './ball'
import { DT, LENGTH, MID_Y, WALL, WIDTH } from './config'
import type { MatchState, Side } from './types'
import { clamp, dist, flip, hypot, offsideLine, onPitch, other, outfield, relX, relY, skill, topSpeed } from './util'
import { slotsOf } from '../collection/formations'
import { chance } from '../../shared/rng'

/** Define para onde cada jogador quer ir: forma do time, marcação, pressão, arrancadas e bola solta. */
export function assignTargets(state: MatchState): void {
  for (const side of [0, 1] as const) formTeam(state, side)
  if (state.phase !== 'play') return
  if (state.holder < 0) chaseBall(state)
  else press(state)
}

function formTeam(state: MatchState, side: Side): void {
  const team = state.teams[side]
  const slots = slotsOf(team.formation)
  const attacking = state.possession === side
  const bx = relX(side, state.ball.x)
  const by = relY(side, state.ball.y)
  const { mentalidade, largura } = team.plan
  const line = Math.max(offsideLine(state, side).x, bx, LENGTH / 2)
  const shift = (attacking ? 0.055 : -0.08) + mentalidade * 0.026
  const taken = new Set<number>()
  const rivals = state.teams[other(side)]
  for (const i of onPitch(team)) {
    const p = team.players[i]!
    if (i === state.holder && attacking) continue
    const slot = slots[i]!
    if (i === 0) {
      const x = clamp(2 + bx * 0.1, 2, 13)
      setTarget(state, side, i, x, MID_Y + (by - MID_Y) * clamp(0.32 - bx * 0.003, 0.05, 0.3), 0.7)
      continue
    }
    let x = clamp(LENGTH * (slot.x * 0.62 + (bx / LENGTH) * 0.42 + shift), 5, LENGTH - 5)
    let y = WIDTH * slot.y
    y += (by - y) * (attacking ? 0.16 : 0.32)
    y = MID_Y + (y - MID_Y) * (attacking ? 1 + largura * 0.09 : 0.86)
    // Balanço pequeno, para ninguém ficar parado como estátua.
    x += Math.sin(state.tick * 0.05 + i * 2.1) * 1.6
    y += Math.cos(state.tick * 0.043 + i * 1.7) * 1.6
    let effort = 0.55
    if (attacking) {
      if (p.run > 0) {
        x = Math.min(relX(side, p.x) + 16, LENGTH - 5)
        y += (MID_Y - y) * 0.35
        effort = 1
      } else {
        if (slot.x > 0.5) x = Math.min(x, line - 0.8)
        const marker = closest(rivals.players, p.x, p.y)
        const m = rivals.players[marker]
        if (m) {
          const d = dist(m, p)
          if (d < 5) { x += ((relX(side, p.x) - relX(side, m.x)) / (d || 1)) * 2.5; y += ((relY(side, p.y) - relY(side, m.y)) / (d || 1)) * 3 }
          if (slot.x > 0.5) x = Math.min(x, line - 0.5)
        }
      }
    } else if (state.phase === 'play') {
      // Marca o adversário mais perto da própria zona, sempre entre ele e o gol.
      let mark = -1
      let near = 9
      for (const r of outfield(rivals)) {
        const o = rivals.players[r]!
        if (taken.has(r) || (r === state.holder && !attacking)) continue
        const d = hypot(relX(side, o.x) - x, relY(side, o.y) - y)
        if (d < near) { near = d; mark = r }
      }
      if (mark >= 0) {
        taken.add(mark)
        const o = rivals.players[mark]!
        const ox = relX(side, o.x)
        const w = clamp(0.45 + skill(team, i, 'posicionamento') * 0.15 + (ox < 30 ? 0.3 : 0), 0.2, 0.95)
        x += (Math.max(3, ox - 1.6) - x) * w
        y += (relY(side, o.y) + (MID_Y - relY(side, o.y)) * 0.06 - y) * w
      }
      if (hypot(relX(side, p.x) - x, relY(side, p.y) - y) > 7) effort = 0.85
    }
    if (hypot(relX(side, p.x) - x, relY(side, p.y) - y) > 12) effort = Math.max(effort, 0.8)
    setTarget(state, side, i, clamp(x, 2, LENGTH - 2), clamp(y, 1.5, WIDTH - 1.5), effort)
  }
}

function setTarget(state: MatchState, side: Side, index: number, x: number, y: number, effort: number): void {
  const p = state.teams[side].players[index]!
  const at = flip(side, { x, y })
  p.tx = at.x
  p.ty = at.y
  p.effort = effort
}

function closest(players: readonly { x: number; y: number; sentOff: boolean }[], x: number, y: number): number {
  let best = -1
  let min = Infinity
  players.forEach((p, i) => {
    const d = hypot(p.x - x, p.y - y)
    if (!p.sentOff && d < min) { min = d; best = i }
  })
  return best
}

/** O mais perto aperta a bola; um segundo ajuda quando o time pressiona ou está em perigo. */
function press(state: MatchState): void {
  const side = other(state.possession)
  const team = state.teams[side]
  const holder = state.teams[state.possession].players[state.holder]!
  const danger = relX(side, holder.x) < 32
  const pressure = team.plan.pressao
  const order = outfield(team).filter((i) => team.players[i]!.stun <= 0).sort((a, b) => dist(team.players[a]!, holder) - dist(team.players[b]!, holder))
  const count = danger || pressure >= 1 ? 2 : 1
  for (const [rank, i] of order.slice(0, count).entries()) {
    const p = team.players[i]!
    const away = relX(side, holder.x)
    const contain = !danger && pressure < 0 && away > 45 ? 6 : rank === 1 && pressure < 2 ? 3 : 0.4
    // Chega pelo lado do próprio gol, para não ser passado de graça.
    const goal = flip(side, { x: 0, y: MID_Y })
    const d = dist(holder, goal) || 1
    p.tx = holder.x + holder.vx * 0.25 + ((goal.x - holder.x) / d) * contain
    p.ty = holder.y + holder.vy * 0.25 + ((goal.y - holder.y) / d) * contain
    p.effort = clamp(0.82 + pressure * 0.07, 0.68, 1)
  }
}

/** Bola solta ou em trânsito: quem consegue chegar primeiro corre para o ponto de encontro. */
function chaseBall(state: MatchState): void {
  const path = ballPath(state.ball)
  for (const side of [0, 1] as const) {
    const team = state.teams[side]
    const best: { i: number; t: number; x: number; y: number }[] = []
    for (const i of onPitch(team)) {
      const p = team.players[i]!
      if (i === 0 && (state.kick?.type === 'shot' || !path.some((s) => relX(side, s.x) < 15 && Math.abs(s.y - MID_Y) < 18))) continue
      const speed = topSpeed(team, i) * 0.86
      let found = path.length - 1
      for (let k = 0; k < path.length; k++) {
        const s = path[k]!
        if (s.z < 2.2 && hypot(s.x - p.x, s.y - p.y) - 0.7 <= speed * ((k + 1) * 0.2 - Math.max(0, p.stun))) { found = k; break }
      }
      const s = path[found]!
      best.push({ i, t: found * 0.2 + hypot(s.x - p.x, s.y - p.y) * 0.02, x: s.x, y: s.y })
    }
    best.sort((a, b) => a.t - b.t)
    const chosen = best.slice(0, 1)
    if (state.kick?.side === side && state.kick.to >= 0) {
      const receiver = best.find((b) => b.i === state.kick!.to)
      if (receiver) chosen[0] = receiver
    }
    for (const c of chosen) {
      const p = team.players[c.i]!
      p.tx = clamp(c.x, 0.5, LENGTH - 0.5)
      p.ty = clamp(c.y, 0.5, WIDTH - 0.5)
      p.effort = 1
    }
  }
}

/** Sorteia arrancadas nas costas da defesa enquanto o time tem a bola. */
export function startRuns(state: MatchState): void {
  if (state.holder < 0) return
  const team = state.teams[state.possession]
  const slots = slotsOf(team.formation)
  const bx = relX(state.possession, state.ball.x)
  if (bx < 35) return
  for (const i of outfield(team)) {
    const p = team.players[i]!
    if (i === state.holder || p.run > 0 || slots[i]!.x < 0.45) continue
    const want = (0.13 + skill(team, i, 'ofensiva') * 0.03 + team.plan.mentalidade * 0.012) * (slots[i]!.x > 0.7 ? 1.4 : 0.6)
    if (chance(state.rng, want)) p.run = 2.2
  }
}

/** Acelera, freia e gasta energia. Ninguém muda de direção instantaneamente. */
export function movePlayers(state: MatchState): void {
  const hurry = state.phase === 'restart' ? 1.25 : 1
  for (const side of [0, 1] as const) {
    const team = state.teams[side]
    for (let i = 0; i < 11; i++) {
      const p = team.players[i]!
      if (p.sentOff) continue
      if (p.stun > 0) p.stun -= DT
      if (p.run > 0) p.run -= DT
      const dx = p.tx - p.x
      const dy = p.ty - p.y
      const d = hypot(dx, dy)
      const top = topSpeed(team, i) * hurry
      const carrying = side === state.possession && i === state.holder
      const pace = p.stun > 0 ? 0.15 : carrying ? 0.8 + skill(team, i, 'conducao') * 0.07 : p.effort
      const want = d < 0.15 ? 0 : Math.min(top * pace, d * 2.2)
      const ax = (d ? (dx / d) * want : 0) - p.vx
      const ay = (d ? (dy / d) * want : 0) - p.vy
      const change = hypot(ax, ay)
      const max = (9 + skill(team, i, 'aceleracao') * 2.5) * DT
      const k = change > max ? max / change : 1
      p.vx += ax * k
      p.vy += ay * k
      p.x = clamp(p.x + p.vx * DT, -1, LENGTH + 1)
      p.y = clamp(p.y + p.vy * DT, -1, WIDTH + 1)
      if (state.phase === 'play' && i !== 0) {
        const ratio = hypot(p.vx, p.vy) / 8
        p.energy = Math.max(0, p.energy - ratio * ratio * DT * 0.5 * (1.25 - skill(team, i, 'resistencia') * 0.35))
      }
    }
  }
}

/** Corpos não ocupam o mesmo lugar. */
export function separate(state: MatchState): void {
  const all = state.teams.flatMap((t) => t.players.slice(1).filter((p) => !p.sentOff))
  for (let a = 0; a < all.length; a++) {
    for (let b = a + 1; b < all.length; b++) {
      const [p, q] = [all[a]!, all[b]!]
      const dx = q.x - p.x
      const dy = q.y - p.y
      if (dx > 1.4 || dx < -1.4 || dy > 1.4 || dy < -1.4) continue
      const d = hypot(dx, dy) || 0.01
      if (d >= 1.4) continue
      const push = (1.4 - d) * 0.2
      p.x -= (dx / d) * push
      p.y -= (dy / d) * push
      q.x += (dx / d) * push
      q.y += (dy / d) * push
    }
  }
}

/** Afasta os adversários do ponto da cobrança. */
export function giveSpace(state: MatchState): void {
  const r = state.restart
  if (!r || r.type === 'kickoff') return
  const team = state.teams[other(r.side)]
  for (const i of outfield(team)) {
    const p = team.players[i]!
    const d = hypot(p.tx - r.x, p.ty - r.y)
    if (d < WALL) {
      const k = WALL / (d || 1)
      p.tx = clamp(r.x + (p.tx - r.x) * k, 0, LENGTH)
      p.ty = clamp(r.y + (p.ty - r.y) * k, 0, WIDTH)
    }
  }
}
