import { DT, GRAVITY, GROUND_DRAG } from './config'
import type { Ball, Spot } from './types'
import { hypot } from './util'

/** Um passo da bola: rola perdendo força no chão, voa em parábola, quica e faz curva. */
export function moveBall(ball: Ball): void {
  const inAir = ball.z > 0.02 || ball.vz > 0.4
  if (ball.curl) {
    const speed = hypot(ball.vx, ball.vy) || 1
    const [vx, vy] = [ball.vx, ball.vy]
    ball.vx += (-vy / speed) * ball.curl * DT
    ball.vy += (vx / speed) * ball.curl * DT
    if (!inAir) ball.curl *= 0.8
  }
  ball.x += ball.vx * DT
  ball.y += ball.vy * DT
  if (inAir) {
    ball.z += ball.vz * DT - (GRAVITY * DT * DT) / 2
    ball.vz -= GRAVITY * DT
    if (ball.z <= 0) {
      ball.z = 0
      ball.vz = ball.vz < -1.6 ? -ball.vz * 0.5 : 0
      ball.vx *= 0.82
      ball.vy *= 0.82
      ball.curl = 0
    }
    return
  }
  const drag = Math.exp(-GROUND_DRAG * DT)
  ball.vx *= drag
  ball.vy *= drag
}

/** Onde a bola estará nos próximos segundos, um ponto a cada 0,2 s. */
export function ballPath(ball: Ball, seconds = 3.6): (Spot & { z: number })[] {
  const ghost = { ...ball }
  const path = []
  for (let t = 0; t < seconds; t += DT) {
    moveBall(ghost)
    if (Math.round(t / DT) % 2) path.push({ x: ghost.x, y: ghost.y, z: ghost.z })
  }
  return path
}

/** Passe rasteiro que chega ao alvo ainda com `arrival` m/s. */
export function groundPass(ball: Ball, to: Spot, arrival: number): number {
  const d = hypot(to.x - ball.x, to.y - ball.y) || 1
  const speed = arrival + GROUND_DRAG * d
  Object.assign(ball, { vx: ((to.x - ball.x) / d) * speed, vy: ((to.y - ball.y) / d) * speed, vz: 0, z: 0, curl: 0 })
  return Math.log(speed / arrival) / GROUND_DRAG
}

/** Lança pelo alto para passar por `to` na altura `height` depois de `time` segundos. */
export function loft(ball: Ball, to: Spot, height: number, time: number, curl = 0): void {
  const dx = to.x - ball.x
  const dy = to.y - ball.y
  const d = hypot(dx, dy) || 1
  // O efeito empurra para um lado; a mira compensa para a bola fechar no alvo.
  const drift = (curl * time * time) / 2
  Object.assign(ball, {
    vx: (dx + (dy / d) * drift) / time, vy: (dy - (dx / d) * drift) / time,
    vz: (height - ball.z) / time + (GRAVITY * time) / 2, curl,
  })
}
