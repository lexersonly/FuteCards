import {
  Activity, AlertTriangle, ArrowLeftRight, BadgeCheck, Ban, BrickWall, CircleDot, Cross, Crosshair, Flag, Flame, Footprints, Goal,
  Hand, MonitorPlay, MoveVertical, RectangleVertical, Send, Shield, Spline, Swords, Target, Timer, TriangleAlert, Zap, type LucideIcon,
} from 'lucide-react'
import type { Attributes } from '../../shared/types'
import type { EventType, Instruction } from '../../game/match/types'

export const INSTRUCTION_ICON: Record<Instruction, LucideIcon> = {
  mentalidade: Swords, toque: Send, pressao: Flame, chute: Target, cruzamento: Spline, largura: MoveVertical, entrada: TriangleAlert,
}

export const EVENT_ICON: Partial<Record<EventType, LucideIcon>> = {
  kickoff: CircleDot, cross: Spline, goal: Goal, save: Hand, miss: Ban, post: BrickWall, corner: Flag, offside: Flag, foul: AlertTriangle,
  yellow: RectangleVertical, red: RectangleVertical, injury: Cross, penalty: Crosshair, 'var-check': MonitorPlay, 'var-confirmed': BadgeCheck,
  'var-annulled': Ban, substitution: ArrowLeftRight, halftime: Timer, fulltime: Timer,
}

export const ATTR_ICON: Record<keyof Attributes, LucideIcon> = {
  rit: Zap, chu: Target, pas: Send, dri: Footprints, def: Shield, fis: Activity,
}
