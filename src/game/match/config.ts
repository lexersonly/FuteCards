/** Medidas em metros e segundos. O time 0 ataca para x = LENGTH. */
export const LENGTH = 105
export const WIDTH = 68
export const MID_Y = WIDTH / 2
export const GOAL_HALF = 3.66
export const BAR = 2.44
export const BOX_DEPTH = 16.5
export const BOX_HALF = 20.16
export const SPOT = 11
export const WALL = 9.15

/** Passo da simulação. A tela interpola entre dois passos. */
export const DT = 0.1
/** Bola rolando em cada tempo; o relógio corre mais rápido para chegar aos 45 minutos. */
export const HALF_LIVE_SECONDS = 240
export const CLOCK_SCALE = (45 * 60) / HALF_LIVE_SECONDS

export const GRAVITY = 9.8
export const GROUND_DRAG = 0.5
export const MAX_SUBS = 5

/** Duração das pausas, em segundos na velocidade 1x. */
export const PAUSE = { kickoff: 1.6, throw: 1.3, corner: 3, goalkick: 2, freekick: 2.4, shotFreekick: 4, penalty: 4.5, goal: 5, review: 5 } as const
