import type { Attributes, Position } from '../../shared/types'
import type { Rng } from '../../shared/rng'

export type Side = 0 | 1
export const ORDERS = ['atacar', 'defender', 'pressionar', 'passar', 'chutar', 'cruzar', 'meio', 'pontas'] as const
export type Order = (typeof ORDERS)[number]

export interface MatchPlayer {
  id: string
  name: string
  natural: Position
  ovr: number
  attrs: Attributes
  energy: number
  yellow: boolean
  sentOff: boolean
  injured: boolean
}

export interface TeamInput {
  name: string
  short: string
  colors: [string, string]
  formation: string
  starters: Omit<MatchPlayer, 'energy' | 'yellow' | 'sentOff' | 'injured'>[]
  bench: Omit<MatchPlayer, 'energy' | 'yellow' | 'sentOff' | 'injured'>[]
}

export interface TeamStats {
  shots: number
  onTarget: number
  passes: number
  fouls: number
  corners: number
  offsides: number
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
  orders: Order[]
  subsLeft: number
  score: number
  stats: TeamStats
}

export type EventType =
  | 'kickoff' | 'pass' | 'dribble' | 'interception' | 'tackle' | 'cross' | 'shot' | 'goal' | 'save' | 'miss' | 'post'
  | 'corner' | 'offside' | 'foul' | 'yellow' | 'red' | 'injury' | 'penalty' | 'var-check' | 'var-confirmed'
  | 'var-annulled' | 'substitution' | 'halftime' | 'fulltime'

/** Coordenadas absolutas do campo: o time 0 ataca para x = 1. */
export interface Point {
  x: number
  y: number
}

export interface MatchEvent {
  type: EventType
  minute: number
  side: Side
  player?: string
  target?: string
  text: string
  /** Para onde a bola vai, quando a jogada a movimenta. */
  ball?: Point
}

export interface VarReview {
  incident: 'goal' | 'penalty'
  side: Side
  overturned: boolean
  scorerName: string
}

export interface MatchState {
  id: string
  rng: Rng
  teams: [Team, Team]
  /** Segundos de jogo dentro do tempo atual. */
  clock: number
  half: 1 | 2
  addedMinutes: number
  finished: boolean
  possession: Side
  holder: number
  ball: Point
  review: VarReview | null
  penalty: Side | null
  /** Lado controlado pela máquina, que escolhe ordens e trocas. */
  cpu: Side | null
}
