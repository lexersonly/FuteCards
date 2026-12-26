import type { Catalog } from './types'
import type { GameState, LoadResult } from './save-schema'

export const CHANNELS = {
  loadSave: 'save:load',
  writeSave: 'save:write',
  loadCatalog: 'catalog:load',
} as const

/** Única superfície exposta à janela pelo preload. */
export interface FuteCardsApi {
  loadSave(): Promise<LoadResult>
  writeSave(state: GameState): Promise<void>
  /** null quando não há pacote local instalado. */
  loadCatalog(): Promise<Catalog | null>
}
