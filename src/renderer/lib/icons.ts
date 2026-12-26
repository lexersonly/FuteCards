import {
  Activity, AlertTriangle, ArrowLeftRight, BadgeCheck, Ban, BrickWall, CircleDot, Cross, Crosshair, Flag, Flame, Footprints, Goal,
  Hand, MonitorPlay, MoveHorizontal, MoveVertical, RectangleVertical, Send, Shield, Spline, Swords, Target, Timer, Zap, type LucideIcon,
} from 'lucide-react'
import type { Attributes } from '../../shared/types'
import type { EventType, Order } from '../../game/match/types'

export const ORDER_ICON: Record<Order, LucideIcon> = {
  atacar: Swords, defender: Shield, pressionar: Flame, passar: Send, chutar: Target, cruzar: Spline, meio: MoveHorizontal, pontas: MoveVertical,
}

export const EVENT_ICON: Partial<Record<EventType, LucideIcon>> = {
  kickoff: CircleDot, cross: Spline, goal: Goal, save: Hand, miss: Ban, post: BrickWall, corner: Flag, offside: Flag, foul: AlertTriangle,
  yellow: RectangleVertical, red: RectangleVertical, injury: Cross, penalty: Crosshair, 'var-check': MonitorPlay, 'var-confirmed': BadgeCheck,
  'var-annulled': Ban, substitution: ArrowLeftRight, halftime: Timer, fulltime: Timer,
}

export const ATTR_ICON: Record<keyof Attributes, LucideIcon> = {
  rit: Zap, chu: Target, pas: Send, dri: Footprints, def: Shield, fis: Activity,
}
