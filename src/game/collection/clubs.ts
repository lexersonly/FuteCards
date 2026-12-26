/** Apelidos que aparecem nas cartas e nos arquivos de escudo -> nome oficial do clube no jogo. */
const ALIASES: Record<string, string> = {
  vasco: 'Vasco da Gama',
  'atletico-mg': 'Atlético Mineiro',
  'athletico-pr': 'Athletico Paranaense',
  bragantino: 'Red Bull Bragantino',
}

const slug = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')

export const canonicalClub = (name: string): string => ALIASES[slug(name)] ?? name
