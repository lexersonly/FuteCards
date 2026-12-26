import { LENGTH, WIDTH } from '../../game/match/config'
import type { Frame } from './frame'

export const MARGIN = 4
export interface Camera { x: number; y: number; zoom: number }
export const wide = (): Camera => ({ x: LENGTH / 2, y: WIDTH / 2, zoom: 1 })

const clamp = (v: number, lo: number, hi: number): number => Math.max(lo, Math.min(hi, v))

/** Não mostra além da margem; se couber tudo, centraliza. */
const keepIn = (at: number, half: number, size: number): number => (half * 2 >= size + MARGIN * 2 ? size / 2 : clamp(at, half - MARGIN, size + MARGIN - half))

/** Campo inteiro no jogo normal; aproxima no ataque perigoso, mais ainda no chute, no replay e no VAR. */
export function follow(camera: Camera, frame: Frame, replay: boolean, elapsed: number, aspect: number): void {
  const { ball } = frame
  const toGoal = Math.min(ball.x, LENGTH - ball.x)
  const moment = frame.review?.moment
  let zoom = toGoal < 18 || frame.shot ? 1.85 : toGoal < 32 ? 1.4 : 1
  let focus = { x: ball.x, y: ball.y }
  if (replay) {
    // Enquadra a bola e o gol juntos, para dar para entender a jogada.
    zoom = 1.9
    focus = { x: ball.x * 0.7 + (ball.x > LENGTH / 2 ? LENGTH : 0) * 0.3, y: ball.y * 0.65 + (WIDTH / 2) * 0.35 }
  }
  if (frame.goalAge > 8) {
    const hero = frame.players.find((p) => p.pose === 'cheer')
    if (hero && !replay) zoom = 1.7
  }
  if (moment) { zoom = 3; focus = { x: (moment.attacker.x + moment.defender.x) / 2, y: (moment.attacker.y + moment.defender.y) / 2 } }
  const ease = (rate: number): number => 1 - Math.exp(-elapsed * rate)
  camera.zoom += (zoom - camera.zoom) * ease(zoom > camera.zoom ? 2.4 : 1.4)
  camera.x += (focus.x - camera.x) * ease(replay ? 7 : 3.5)
  camera.y += (focus.y - camera.y) * ease(replay ? 7 : 3.5)
  const [fullX, fullY] = [LENGTH + MARGIN * 2, WIDTH + MARGIN * 2]
  camera.x = keepIn(camera.x, Math.max(fullX, fullY * aspect) / camera.zoom / 2, LENGTH)
  camera.y = keepIn(camera.y, Math.max(fullY, fullX / aspect) / camera.zoom / 2, WIDTH)
}
