import { z } from 'zod'

export const SAVE_FORMAT = 1

const count = z.number().int().nonnegative()

/** O futebol deste save: onde cada jogador está e o que acontece no mercado. */
export const worldSchema = z.object({
  seed: z.number().int(),
  /** 0 = save anterior ao mercado, ainda sem mundo. */
  day: count,
  /** id do jogador em atividade -> clube; vazio = sem clube */
  clubs: z.record(z.string(), z.string()),
  /** Negociações abertas nesta rodada. */
  talks: z.record(z.string(), z.object({ ask: count, tries: count, closed: z.boolean() })),
  /** Propostas recebidas pelos seus jogadores. */
  offers: z.array(z.object({ cardId: z.string(), club: z.string(), price: count, until: count })),
  news: z.array(z.string()),
})

export type World = z.infer<typeof worldSchema>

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
  world: worldSchema.default({ seed: 0, day: 0, clubs: {}, talks: {}, offers: [], news: [] }),
})

export type GameState = z.infer<typeof gameStateSchema>

export interface LoadResult {
  state: GameState | null
  /** 'backup' indica que o save principal estava inválido e foi recuperado. */
  source: 'main' | 'backup' | 'none'
  quarantined: string | null
}
