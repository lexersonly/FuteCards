import { DT } from '../../game/match/config'
import { skipPause, step } from '../../game/match/engine'
import type { EventType, MatchEvent, MatchState } from '../../game/match/types'
import { blend, capture, type Frame } from './frame'

export const MODES = { completa: 'Partida completa', melhores: 'Melhores momentos', decisivos: 'Só lances decisivos', instantanea: 'Simular agora' } as const
export type Mode = keyof typeof MODES
export const SPEEDS = [1, 2, 4, 8] as const
export type Speed = (typeof SPEEDS)[number]

const DECISIVE: EventType[] = ['goal', 'penalty', 'red', 'var-check']
const HIGHLIGHT: EventType[] = [...DECISIVE, 'shot']
const seconds = (s: number): number => Math.round(s / DT)
const LEAD = seconds(6)
const CHEER = seconds(2.8)
const REPLAY_BEFORE = seconds(4.5)
const REPLAY_AFTER = seconds(1)

interface Shot { frame: Frame; events: MatchEvent[] }
interface Segment { shots: Shot[]; rate: number; replay: boolean }

/** Decide o que aparece: jogo ao vivo, melhores momentos e replays. Não conhece React nem canvas. */
export class Director {
  private mode: Mode = 'completa'
  speed: Speed = 1
  paused = false
  replaying = false
  private tape: Shot[] = []
  private queue: Segment[] = []
  private cursor = 0
  private clock = 0
  /** Passos ao vivo forçados num modo resumido, para a pessoa decidir a cobrança. */
  private live = 0
  private previous: Frame
  private current: Frame

  private listener: (event: MatchEvent) => void = () => undefined

  constructor(private match: MatchState) {
    this.previous = this.current = capture(match)
  }

  configure(mode: Mode, speed: Speed, paused: boolean): void {
    this.mode = mode
    this.speed = speed
    this.paused = paused
  }

  listen(listener: (event: MatchEvent) => void): void {
    this.listener = listener
  }

  private emit = (event: MatchEvent): void => {
    // Para no apito do intervalo, antes mesmo de o React saber.
    if (event.type === 'halftime') this.paused = true
    this.listener(event)
  }

  /** Avança o tempo da tela e devolve o quadro a desenhar. */
  advance(elapsed: number): Frame {
    if (this.paused) return this.current
    this.clock += Math.min(elapsed, 0.1) * this.speed * (this.queue[0]?.rate ?? 1)
    while (this.clock >= DT && !this.paused) {
      this.clock -= DT
      if (this.queue.length) this.playSegment()
      else if (this.match.finished) break
      else if (this.mode === 'completa' || this.live > 0) this.playLive()
      else this.search()
    }
    return blend(this.previous, this.current, Math.min(1, this.clock / DT))
  }

  /** Pula comemoração, replay, revisão ou espera. */
  skip(): void {
    if (this.queue.length) {
      const segment = this.queue.shift()!
      if (!segment.replay) for (const shot of segment.shots.slice(this.cursor)) shot.events.forEach(this.emit)
      this.cursor = 0
      this.replaying = this.queue[0]?.replay ?? false
      if (this.queue.length) return
    }
    skipPause(this.match)
  }

  private show(frame: Frame): void {
    this.previous = this.current
    this.current = frame
  }

  private record(): Shot {
    const events = step(this.match)
    const shot = { frame: capture(this.match, this.tape.at(-1)?.frame), events }
    this.tape.push(shot)
    if (this.tape.length > seconds(40)) this.tape.splice(0, seconds(10))
    return shot
  }

  private playLive(): void {
    if (this.live > 0) this.live--
    const { frame, events } = this.record()
    this.show(frame)
    events.forEach(this.emit)
    if (frame.goalAge === CHEER) {
      this.queue.push(this.replayOf(this.tape, this.tape.length - 1 - CHEER))
      this.replaying = true
      skipPause(this.match)
    }
  }

  private replayOf(tape: Shot[], goal: number): Segment {
    return { shots: tape.slice(Math.max(0, goal - REPLAY_BEFORE), goal + REPLAY_AFTER), rate: 0.45, replay: true }
  }

  private playSegment(): void {
    const segment = this.queue[0]!
    const shot = segment.shots[this.cursor++]
    if (shot) {
      this.show(shot.frame)
      this.replaying = segment.replay
      if (!segment.replay) shot.events.forEach(this.emit)
    }
    if (this.cursor >= segment.shots.length) {
      this.queue.shift()
      this.cursor = 0
      this.replaying = this.queue[0]?.replay ?? false
    }
  }

  /** Simula sem mostrar até achar um lance que interessa a este modo. */
  private search(): void {
    const wanted = this.mode === 'decisivos' ? DECISIVE : this.mode === 'melhores' ? HIGHLIGHT : []
    const start = performance.now()
    while (performance.now() - start < 10 && !this.match.finished) {
      const shot = this.record()
      if (shot.events.some((e) => e.type === 'halftime' || e.type === 'fulltime')) {
        this.show(shot.frame)
        shot.events.forEach(this.emit)
        return
      }
      if (!shot.events.some((e) => wanted.includes(e.type))) {
        shot.events.forEach(this.emit)
        continue
      }
      return this.cutClip(wanted)
    }
    const last = this.tape.at(-1)
    if (last) this.previous = this.current = last.frame
  }

  /** Grava até o lance terminar e monta a sequência: lance, replay do gol e o que veio depois. */
  private cutClip(wanted: EventType[]): void {
    const first = Math.max(0, this.tape.length - 1 - LEAD)
    const clip = this.tape.slice(first).map((s, i, all) => (i === all.length - 1 ? s : { ...s, events: [] }))
    let quiet = 0
    while (quiet < seconds(1.8) && clip.length < seconds(38) && !this.match.finished) {
      const { restart } = this.match
      if (restart?.side === 0 && (restart.type === 'penalty' || restart.wall) && this.match.phase === 'restart') { this.live = seconds(9); break }
      const shot = this.record()
      clip.push(shot)
      const busy = shot.frame.goalAge >= 0 || shot.frame.review || shot.frame.shot || shot.events.some((e) => wanted.includes(e.type))
      quiet = busy ? 0 : quiet + 1
      if (shot.events.some((e) => e.type === 'halftime')) break
    }
    let part: Shot[] = []
    const flush = (): void => { if (part.length) this.queue.push({ shots: part, rate: 1, replay: false }); part = [] }
    clip.forEach((shot, i) => {
      const age = shot.frame.goalAge
      if (age <= CHEER || shot.events.length) part.push(shot)
      if (age === CHEER) { flush(); this.queue.push(this.replayOf(clip, i - CHEER)) }
    })
    flush()
    this.cursor = 0
  }
}
