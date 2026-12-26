import { BOX_DEPTH, BOX_HALF, GOAL_HALF, LENGTH, MID_Y, SPOT, WALL, WIDTH } from '../../game/match/config'
import { MARGIN, type Camera } from './camera'
import type { Frame, FramePlayer } from './frame'
import type { Kit } from './kits'

const LINE = 'rgb(255 255 255 / .55)'
const NET_DEPTH = 2.1

/** Desenha um quadro. `scale` é pixels por metro com zoom 1. */
export function draw(ctx: CanvasRenderingContext2D, width: number, height: number, frame: Frame, camera: Camera, kits: readonly [Kit, Kit], trail: { x: number; y: number; z: number }[]): void {
  const base = Math.min(width / (LENGTH + MARGIN * 2), height / (WIDTH + MARGIN * 2))
  const s = base * camera.zoom
  ctx.setTransform(1, 0, 0, 1, 0, 0)
  ctx.fillStyle = '#174a27'
  ctx.fillRect(0, 0, width, height)
  ctx.setTransform(s, 0, 0, s, width / 2 - camera.x * s, height / 2 - camera.y * s)
  field(ctx)
  goal(ctx, 0, frame)
  goal(ctx, 1, frame)
  const moment = frame.review?.moment
  if (moment) {
    offside(ctx, moment, kits, frame.review!.side, s)
    return
  }
  const radius = Math.max(1.15, 8 / s)
  for (const p of frame.players) shadow(ctx, p.x, p.y, radius)
  drawTrail(ctx, trail, frame.shot)
  const order = [...frame.players].sort((a, b) => Number(a.holder) - Number(b.holder))
  for (const p of order) token(ctx, p, kits[p.side], radius, frame)
  drawBall(ctx, frame.ball, Math.max(0.42, 3.4 / s))
  // Quem está com a bola tem prioridade; nome que cairia sobre outro não aparece.
  const taken: Box[] = []
  for (const p of [...order].sort((a, b) => Number(b.holder) - Number(a.holder))) label(ctx, p, radius, s, taken)
}

function field(ctx: CanvasRenderingContext2D): void {
  for (let i = 0; i < 14; i++) {
    ctx.fillStyle = i % 2 ? '#1d5b30' : '#1a522b'
    ctx.fillRect(i * (LENGTH / 14), 0, LENGTH / 14 + 0.05, WIDTH)
  }
  ctx.strokeStyle = LINE
  ctx.fillStyle = LINE
  ctx.lineWidth = 0.16
  ctx.strokeRect(0, 0, LENGTH, WIDTH)
  ctx.beginPath()
  ctx.moveTo(LENGTH / 2, 0)
  ctx.lineTo(LENGTH / 2, WIDTH)
  ctx.moveTo(LENGTH / 2 + WALL, MID_Y)
  ctx.arc(LENGTH / 2, MID_Y, WALL, 0, Math.PI * 2)
  const arc = Math.acos((BOX_DEPTH - SPOT) / WALL)
  for (const [x, dir] of [[0, 1], [LENGTH, -1]] as const) {
    ctx.rect(x, MID_Y - BOX_HALF, BOX_DEPTH * dir, BOX_HALF * 2)
    ctx.rect(x, MID_Y - 9.16, 5.5 * dir, 18.32)
    const facing = dir === 1 ? 0 : Math.PI
    ctx.moveTo(x + SPOT * dir + Math.cos(facing - arc) * WALL, MID_Y + Math.sin(facing - arc) * WALL)
    ctx.arc(x + SPOT * dir, MID_Y, WALL, facing - arc, facing + arc)
    for (const y of [0, WIDTH]) {
      ctx.moveTo(x + dir, y)
      ctx.arc(x, y, 1, dir === 1 ? 0 : Math.PI, y === 0 ? Math.PI / 2 : -Math.PI / 2, (dir === 1) !== (y === 0))
    }
  }
  ctx.stroke()
  for (const [x, y] of [[LENGTH / 2, MID_Y], [SPOT, MID_Y], [LENGTH - SPOT, MID_Y]] as const) {
    ctx.beginPath()
    ctx.arc(x, y, 0.28, 0, Math.PI * 2)
    ctx.fill()
  }
}

/** Trave e rede vistas de cima. Quando a bola entra, a malha estica no ponto do impacto e balança. */
function goal(ctx: CanvasRenderingContext2D, end: 0 | 1, frame: Frame): void {
  const x0 = end === 0 ? 0 : LENGTH
  const dir = end === 0 ? -1 : 1
  const inside = frame.goalAge >= 0 && (frame.ball.x - x0) * dir > -0.2
  const wave = inside ? 1.1 * Math.exp(-frame.goalAge / 9) * Math.cos(frame.goalAge * 0.75) + 0.25 : 0
  const bump = (y: number, depth: number): number => wave * Math.exp(-((y - frame.ball.y) ** 2) / 1.6) * depth
  ctx.fillStyle = 'rgb(0 0 0 / .22)'
  ctx.fillRect(Math.min(x0, x0 + NET_DEPTH * dir), MID_Y - GOAL_HALF, NET_DEPTH, GOAL_HALF * 2)
  ctx.strokeStyle = 'rgb(255 255 255 / .5)'
  ctx.lineWidth = 0.05
  ctx.beginPath()
  const rows = 14
  for (let c = 0; c <= 5; c++) {
    const depth = c / 5
    for (let r = 0; r <= rows; r++) {
      const y = MID_Y - GOAL_HALF + (r / rows) * GOAL_HALF * 2
      const x = x0 + dir * (depth * NET_DEPTH + bump(y, depth))
      if (r === 0) ctx.moveTo(x, y)
      else ctx.lineTo(x, y)
    }
  }
  for (let r = 0; r <= rows; r++) {
    const y = MID_Y - GOAL_HALF + (r / rows) * GOAL_HALF * 2
    ctx.moveTo(x0, y)
    ctx.lineTo(x0 + dir * (NET_DEPTH + bump(y, 1)), y)
  }
  ctx.stroke()
  ctx.strokeStyle = '#fff'
  ctx.lineWidth = 0.24
  ctx.lineCap = 'round'
  ctx.beginPath()
  ctx.moveTo(x0, MID_Y - GOAL_HALF)
  ctx.lineTo(x0, MID_Y + GOAL_HALF)
  ctx.stroke()
}

function shadow(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
  ctx.fillStyle = 'rgb(0 0 0 / .32)'
  ctx.beginPath()
  ctx.ellipse(x + 0.25, y + 0.35, radius * 1.05, radius * 0.95, 0, 0, Math.PI * 2)
  ctx.fill()
}

function token(ctx: CanvasRenderingContext2D, p: FramePlayer, kit: Kit, radius: number, frame: Frame): void {
  ctx.save()
  const hop = p.pose === 'cheer' ? Math.abs(Math.sin(frame.tick * 0.45 + p.number)) * 0.5 : p.pose === 'jump' ? 0.35 : 0
  ctx.translate(p.x, p.y - hop)
  // Mergulho e carrinho esticam a peça na direção da bola.
  if (p.pose === 'dive' || p.pose === 'slide') {
    ctx.rotate(Math.atan2(frame.ball.y - p.y, frame.ball.x - p.x))
    ctx.scale(1.45, 0.72)
  } else if (p.pose === 'down') ctx.globalAlpha = 0.65
  if (p.holder) {
    ctx.fillStyle = 'rgb(255 255 255 / .28)'
    ctx.beginPath()
    ctx.arc(0, 0, radius * 1.5, 0, Math.PI * 2)
    ctx.fill()
  }
  ctx.fillStyle = kit.fill
  ctx.strokeStyle = kit.edge
  ctx.lineWidth = radius * 0.2
  ctx.beginPath()
  ctx.arc(0, 0, radius, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
  if (p.pose !== 'dive' && p.pose !== 'slide') {
    ctx.fillStyle = kit.text
    ctx.font = `800 ${radius * 1.05}px "Archivo Variable", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(String(p.number), 0, radius * 0.06)
  }
  ctx.restore()
}

interface Box { x: number; y: number; half: number }

function label(ctx: CanvasRenderingContext2D, p: FramePlayer, radius: number, s: number, taken: Box[]): void {
  const size = Math.max(9 / s, Math.min(1.15, 13 / s))
  ctx.font = `600 ${size}px "Archivo Variable", sans-serif`
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  ctx.fillStyle = p.holder ? '#fff' : 'rgb(255 255 255 / .72)'
  const name = p.name.replace(/\s*\(.*\)$/, '').split(' ').at(-1)!
  const box = { x: p.x, y: p.y, half: ctx.measureText(name).width / 2 }
  if (!taken.some((b) => Math.abs(b.y - box.y) < size && Math.abs(b.x - box.x) < b.half + box.half)) {
    taken.push(box)
    ctx.fillText(name, p.x, p.y + radius * 1.3)
  }
  if (p.yellow) {
    ctx.fillStyle = '#facc15'
    ctx.fillRect(p.x + radius * 0.8, p.y - radius * 1.4, radius * 0.45, radius * 0.65)
  }
  if (p.injured) {
    ctx.fillStyle = '#f87171'
    ctx.fillText('+', p.x - radius * 1.2, p.y - radius * 1.6)
  }
}

function drawTrail(ctx: CanvasRenderingContext2D, trail: { x: number; y: number; z: number }[], strong: boolean): void {
  for (let i = 1; i < trail.length; i++) {
    const [a, b] = [trail[i - 1]!, trail[i]!]
    ctx.strokeStyle = `rgb(255 255 255 / ${(i / trail.length) * (strong ? 0.6 : 0.22)})`
    ctx.lineWidth = 0.3
    ctx.beginPath()
    ctx.moveTo(a.x, a.y - a.z * 0.35)
    ctx.lineTo(b.x, b.y - b.z * 0.35)
    ctx.stroke()
  }
}

/** A altura aparece na distância até a sombra e no tamanho da bola. */
function drawBall(ctx: CanvasRenderingContext2D, ball: { x: number; y: number; z: number }, radius: number): void {
  ctx.fillStyle = `rgb(0 0 0 / ${Math.max(0.15, 0.5 - ball.z * 0.06)})`
  ctx.beginPath()
  ctx.ellipse(ball.x + ball.z * 0.12, ball.y + 0.12, radius * 1.1, radius * 0.85, 0, 0, Math.PI * 2)
  ctx.fill()
  const r = radius * (1 + Math.min(ball.z, 9) * 0.07)
  ctx.fillStyle = '#fff'
  ctx.strokeStyle = '#111'
  ctx.lineWidth = r * 0.22
  ctx.beginPath()
  ctx.arc(ball.x, ball.y - ball.z * 0.35, r, 0, Math.PI * 2)
  ctx.fill()
  ctx.stroke()
}

/** Prancheta do VAR: as duas linhas exatamente onde o motor mediu o passe. */
function offside(ctx: CanvasRenderingContext2D, moment: NonNullable<NonNullable<Frame['review']>['moment']>, kits: readonly [Kit, Kit], side: 0 | 1, s: number): void {
  ctx.fillStyle = 'rgb(0 0 0 / .45)'
  ctx.fillRect(-60, -60, LENGTH + 120, WIDTH + 120)
  const line = (x: number, color: string): void => {
    ctx.strokeStyle = color
    ctx.lineWidth = 2 / s
    ctx.beginPath()
    ctx.moveTo(x, 0)
    ctx.lineTo(x, WIDTH)
    ctx.stroke()
  }
  const reference = side === 0 ? moment.attacker.x - moment.margin : moment.attacker.x + moment.margin
  line(reference, '#60a5fa')
  line(moment.attacker.x, moment.margin > 0 ? '#f87171' : '#4ade80')
  const people = [{ ...moment.defender, kit: kits[side === 0 ? 1 : 0], name: moment.defenderName }, { ...moment.attacker, kit: kits[side], name: moment.attackerName }]
  for (const p of people) {
    ctx.fillStyle = p.kit.fill
    ctx.strokeStyle = p.kit.edge
    ctx.lineWidth = 0.2
    ctx.beginPath()
    ctx.arc(p.x, p.y, 0.9, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#fff'
    ctx.font = `700 ${13 / s}px "Archivo Variable", sans-serif`
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(p.name, p.x, p.y + 1.2)
  }
}
