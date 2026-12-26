import type { Position } from '../../shared/types'
import type { Rng } from '../../shared/rng'
import type { AttributeKey, FullAttributes } from '../players/attributes'

export type Side = 0 | 1

/** Instruções do técnico, de -2 (pouco) a 2 (muito). Zero é o jogo natural do time. */
export const INSTRUCTIONS = ['mentalidade', 'toque', 'pressao', 'chute', 'cruzamento', 'largura', 'entrada'] as const
export type Instruction = (typeof INSTRUCTIONS)[number]
export type Level = -2 | -1 | 0 | 1 | 2

/** Gritos da beira do campo: valem para a próxima decisão de quem está com a bola. */
export const SHOUTS = ['toca', 'chuta', 'cruza', 'dribla', 'segura'] as const
export type Shout = (typeof SHOUTS)[number]

export interface Tally {
  goals: number
  assists: number
  shots: number
  passes: number
  passesOk: number
  tackles: number
  saves: number
  fouls: number
}

export interface MatchPlayer {
  id: string
  name: string
  number: number
  natural: Position
  ovr: number
  attrs: FullAttributes
  /** Forma do dia, sorteada: de -1 (péssima) a 1 (inspirado). */
  form: number
  energy: number
  yellow: boolean
  sentOff: boolean
  injured: boolean
  x: number
  y: number
  vx: number
  vy: number
  /** Para onde quer ir e com que esforço (0 a 1). */
  tx: number
  ty: number
  effort: number
  /** Segundos sem poder disputar a bola: acabou de chutar ou foi driblado. */
  stun: number
  /** Segundos restantes de uma arrancada nas costas da defesa. */
  run: number
  pose: 'normal' | 'dive' | 'slide' | 'jump' | 'cheer' | 'down'
  tally: Tally
}

type Fresh = Pick<MatchPlayer, 'id' | 'name' | 'natural' | 'ovr' | 'attrs'>
export interface TeamInput {
  name: string
  short: string
  colors: [string, string]
  formation: string
  starters: Fresh[]
  bench: Fresh[]
}

export interface TeamStats {
  shots: number
  onTarget: number
  xg: number
  passes: number
  passesOk: number
  tackles: number
  fouls: number
  corners: number
  offsides: number
  /** Segundos com a bola. */
  possession: number
  yellows: number
  reds: number
}

export interface Team {
  name: string
  short: string
  colors: [string, string]
  formation: string
  players: MatchPlayer[]
  bench: MatchPlayer[]
  plan: Record<Instruction, Level>
  subsLeft: number
  score: number
  stats: TeamStats
}

export type EventType =
  | 'kickoff' | 'pass' | 'dribble' | 'interception' | 'tackle' | 'cross' | 'shot' | 'goal' | 'save' | 'miss' | 'post' | 'block'
  | 'corner' | 'throw' | 'goalkick' | 'freekick' | 'offside' | 'foul' | 'yellow' | 'red' | 'injury' | 'penalty' | 'var-check'
  | 'var-confirmed' | 'var-annulled' | 'substitution' | 'halftime' | 'fulltime'

export interface MatchEvent {
  type: EventType
  minute: number
  side: Side
  player?: string
  target?: string
  text: string
  x?: number
  y?: number
}

export interface Ball {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  /** Aceleração lateral do efeito. */
  curl: number
}

export interface Spot {
  x: number
  y: number
}

/** Retrato do instante do passe, para o VAR traçar as linhas. */
export interface OffsideMoment {
  side: Side
  attacker: Spot
  defender: Spot
  ball: Spot
  /** Metros à frente da linha; positivo é impedido. */
  margin: number
  attackerName: string
  defenderName: string
}

export interface Kick {
  type: 'pass' | 'cross' | 'shot' | 'clear'
  side: Side
  from: number
  /** Destinatário, quando existe. */
  to: number
  age: number
  /** Quem já tentou tocar nesta bola: cada um tem uma chance por chute. */
  tried: MatchPlayer[]
  /** Companheiros à frente da linha no momento do toque. */
  offside: Record<number, OffsideMoment>
  /** O que o goleiro vai conseguir fazer neste chute. */
  keeper: { y: number; z: number; time: number; result: 'catch' | 'parry' | 'beaten' } | null
  penalty: boolean
}

export type RestartType = 'kickoff' | 'throw' | 'corner' | 'goalkick' | 'freekick' | 'penalty'
export interface Restart extends Spot {
  type: RestartType
  side: Side
  taker: number
  timer: number
  /** Falta perto da área, com barreira. */
  wall: boolean
}

export interface VarReview {
  incident: 'goal' | 'penalty'
  side: Side
  overturned: boolean
  /** Falso quando o VAR chama o juiz por um pênalti que ele não marcou. */
  called: boolean
  player: MatchPlayer | null
  reason: string
  moment: OffsideMoment | null
}

export type Phase = 'play' | 'restart' | 'goal' | 'review' | 'over'

export interface MatchState {
  id: string
  rng: Rng
  teams: [Team, Team]
  phase: Phase
  /** Segundos de relógio dentro do tempo atual. */
  clock: number
  half: 1 | 2
  addedMinutes: number
  finished: boolean
  possession: Side
  /** Índice de quem está com a bola; -1 quando ela está solta. */
  holder: number
  ball: Ball
  kick: Kick | null
  /** Tempo até a próxima decisão de quem tem a bola. */
  think: number
  restart: Restart | null
  /** Tempo restante de comemoração ou de revisão. */
  timer: number
  review: VarReview | null
  /** Último passe certo da jogada, para dar a assistência. */
  assist: { side: Side; from: number; to: number } | null
  /** Impedimento que a arbitragem de campo não viu e o VAR pode ver. */
  doubt: OffsideMoment | null
  goal: { side: Side; scorer: MatchPlayer | null; assist: MatchPlayer | null; x: number; y: number; z: number } | null
  shout: { side: Side; kind: Shout; ttl: number } | null
  /** Canto escolhido para o pênalti: -1, 0 ou 1. */
  aim: -1 | 0 | 1 | null
  tick: number
  /** Muda quando os jogadores são reposicionados de uma vez, para a tela cortar em vez de deslizar. */
  cut: number
  /** Lado controlado pela máquina. */
  cpu: Side | null
}

export type Emit = (type: EventType, side: Side, text: string, extra?: Partial<MatchEvent>) => void
export type { AttributeKey }
