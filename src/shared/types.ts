export const POSITIONS = ['GOL', 'LD', 'LE', 'ZAG', 'VOL', 'MC', 'MEI', 'PD', 'PE', 'ATA', 'CA'] as const
export type Position = (typeof POSITIONS)[number]

export const RARITIES = ['bronze', 'prata', 'ouro', 'especial', 'lenda', 'icone'] as const
export type Rarity = (typeof RARITIES)[number]

export interface Attributes {
  rit: number
  chu: number
  pas: number
  dri: number
  def: number
  fis: number
}

export interface Card {
  id: string
  name: string
  club: string
  pos: Position
  ovr: number
  rarity: Rarity
  era: string
  attrs: Attributes
}

export interface Club {
  id: string
  name: string
  short: string
  colors: [string, string]
  strength: number
}

/** Conteúdo do jogo: elenco de demonstração ou o pacote local do usuário. */
export interface Catalog {
  source: 'demo' | 'local'
  cards: Card[]
  clubs: Club[]
  /** id da carta -> caminho relativo dentro do pacote */
  photos: Record<string, string>
  thumbs: Record<string, string>
  /** Foto em jogo, na frente do retrato. Opcional por carta. */
  actions: Record<string, string>
  actionThumbs: Record<string, string>
  /** nome do clube -> caminho relativo */
  shields: Record<string, string>
  /** Imagem escolhida pela pessoa; substitui a arte inteira da carta. */
  custom?: Record<string, string>
  covers: ArtAsset[]
  banners: ArtAsset[]
}

export interface ArtAsset {
  id: string
  label: string
  file: string
  thumb: string
}
