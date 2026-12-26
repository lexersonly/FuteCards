import { useEffect, useRef } from 'react'
import { draw } from './draw'
import { follow, wide } from './camera'
import type { Director } from './director'
import type { Frame } from './frame'
import type { Kit } from './kits'

/** Canvas da partida. O laço de animação vive aqui; o React só recebe o quadro quando algo do placar muda. */
export function Stage({ director, kits, onFrame }: { director: Director; kits: readonly [Kit, Kit]; onFrame: (frame: Frame, replay: boolean) => void }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const report = useRef(onFrame)
  useEffect(() => { report.current = onFrame }, [onFrame])

  useEffect(() => {
    const canvas = ref.current!
    const ctx = canvas.getContext('2d', { alpha: false })!
    const camera = wide()
    const trail: { x: number; y: number; z: number }[] = []
    let last = performance.now()
    let cut = -1
    let wasReplay = false
    let handle = 0
    const resize = new ResizeObserver(() => {
      canvas.width = Math.round(canvas.clientWidth * devicePixelRatio)
      canvas.height = Math.round(canvas.clientHeight * devicePixelRatio)
    })
    resize.observe(canvas)
    const loop = (now: number): void => {
      const elapsed = Math.min(0.1, (now - last) / 1000)
      last = now
      const frame = director.advance(elapsed)
      const replay = director.replaying
      if (frame.cut !== cut || replay !== wasReplay) trail.length = 0
      cut = frame.cut
      wasReplay = replay
      if (!director.paused) {
        trail.push({ ...frame.ball })
        if (trail.length > 16) trail.shift()
        follow(camera, frame, replay, elapsed * Math.min(2, Math.max(1, director.speed / 2)), canvas.width / (canvas.height || 1))
      }
      if (canvas.width) draw(ctx, canvas.width, canvas.height, frame, camera, kits, trail)
      report.current(frame, replay)
      handle = requestAnimationFrame(loop)
    }
    handle = requestAnimationFrame(loop)
    return () => { cancelAnimationFrame(handle); resize.disconnect() }
  }, [director, kits])

  return <canvas ref={ref} role="img" aria-label="Campo da partida" className="absolute inset-0 size-full rounded-2xl" />
}
