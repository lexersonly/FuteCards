import { z } from 'zod'

export const SAVE_FORMAT = 1

const count = z.number().int().nonnegative()

export const gameStateSchema = z.object({
  club: z.object({
    name: z.string().min(1).max(40),
    short: z.string().min(1).max(4),
    colors: z.tuple([z.string(), z.string()]),
    custom: z.boolean(),
  }),
  coins: count,
  /** id da carta -> cópias possuídas */
  owned: z.record(z.string(), z.number().int().positive()),
  squad: z.object({
    formation: z.string(),
    starters: z.array(z.string()).length(11),
    bench: z.array(z.string()).max(9),
  }),
  coverId: z.string().nullable(),
  bannerId: z.string().nullable(),
  record: z.object({ wins: count, draws: count, losses: count, goalsFor: count, goalsAgainst: count }),
  packsOpened: count,
  /** Partida já premiada, para nunca pagar duas vezes a mesma. */
  lastRewardedMatch: z.string().nullable(),
})

export type GameState = z.infer<typeof gameStateSchema>

export interface LoadResult {
  state: GameState | null
  /** 'backup' indica que o save principal estava inválido e foi recuperado. */
  source: 'main' | 'backup' | 'none'
  quarantined: string | null
}
