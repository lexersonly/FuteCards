import { createContext, useContext } from 'react'
import type { Card, Catalog } from '../../shared/types'
import type { CardImages } from '../../shared/api'
import type { GameState } from '../../shared/save-schema'

export type Screen = 'home' | 'squad' | 'match' | 'market' | 'packs' | 'collection' | 'club'

export interface GameContextValue {
  catalog: Catalog
  cardById: Map<string, Card>
  state: GameState
  /** Aplica a mudança sobre o estado mais recente e grava no disco. */
  update(change: (state: GameState) => GameState): void
  notify(title: string, status?: 'success' | 'warning' | 'error'): void
  setCardImages(images: CardImages): void
  goTo(screen: Screen): void
}

export const GameContext = createContext<GameContextValue | null>(null)

export function useGame(): GameContextValue {
  const value = useContext(GameContext)
  if (!value) throw new Error('useGame fora do GameContext')
  return value
}

/** `file` já traz a versão em ?v=, que não pode ser escapada. */
export const customUrl = (file: string): string => `app://game/mine/${file}`

export const packUrl = (file: string): string => `app://game/pack/${file.split('/').map(encodeURIComponent).join('/')}`
