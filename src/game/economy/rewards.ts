import type { GameState } from '../../shared/save-schema'

export const STARTING_COINS = 2500

export function matchReward(goalsFor: number, goalsAgainst: number): number {
  const base = goalsFor > goalsAgainst ? 600 : goalsFor === goalsAgainst ? 300 : 150
  return base + Math.min(goalsFor, 5) * 40
}

/** Idempotente por partida: chamar de novo com o mesmo id não paga outra vez. */
export function applyMatchResult(state: GameState, matchId: string, goalsFor: number, goalsAgainst: number): GameState {
  if (state.lastRewardedMatch === matchId) return state
  const r = state.record
  return {
    ...state,
    coins: state.coins + matchReward(goalsFor, goalsAgainst),
    lastRewardedMatch: matchId,
    record: {
      wins: r.wins + Number(goalsFor > goalsAgainst),
      draws: r.draws + Number(goalsFor === goalsAgainst),
      losses: r.losses + Number(goalsFor < goalsAgainst),
      goalsFor: r.goalsFor + goalsFor,
      goalsAgainst: r.goalsAgainst + goalsAgainst,
    },
  }
}

/** Abandonar conta como derrota por 3 a 0, sem pagamento. */
export function forfeitMatch(state: GameState, matchId: string): GameState {
  if (state.lastRewardedMatch === matchId) return state
  const record = { ...state.record, losses: state.record.losses + 1, goalsAgainst: state.record.goalsAgainst + 3 }
  return { ...state, lastRewardedMatch: matchId, record }
}
