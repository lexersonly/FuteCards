import type { Catalog } from './types'
import type { GameState, LoadResult } from './save-schema'

export const CHANNELS = {
  loadSave: 'save:load',
  writeSave: 'save:write',
  loadCatalog: 'catalog:load',
  cardImages: 'card-images:list',
  changeCardImage: 'card-images:change',
} as const

/** id da carta -> arquivo da imagem própria. */
export type CardImages = Record<string, string>

export type CardImageChange =
  | { kind: 'link'; link: string }
  | { kind: 'file' }
  | { kind: 'reset' }

/** `error` já vem pronto para mostrar; vazio quando a pessoa cancelou a escolha do arquivo. */
export type CardImageResult = { ok: true; images: CardImages } | { ok: false; error: string }

/** Única superfície exposta à janela pelo preload. */
export interface FuteCardsApi {
  loadSave(): Promise<LoadResult>
  writeSave(state: GameState): Promise<void>
  /** null quando não há pacote local instalado. */
  loadCatalog(): Promise<Catalog | null>
  loadCardImages(): Promise<CardImages>
  changeCardImage(cardId: string, change: CardImageChange): Promise<CardImageResult>
}
