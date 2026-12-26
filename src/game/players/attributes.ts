import type { Attributes, Position } from '../../shared/types'

/** Os 27 atributos da ficha. Cada um é lido pelo motor da partida em algum lance. */
export const ATTRIBUTE_GROUPS = {
  ataque: ['ofensiva', 'finalizacao', 'cabeceio', 'potencia'],
  tecnica: ['controle', 'drible', 'conducao', 'dominio'],
  passe: ['passeCurto', 'passeLongo', 'cruzamento', 'curva'],
  velocidade: ['velocidade', 'aceleracao'],
  defesa: ['desarme', 'interceptacao', 'agressividade', 'posicionamento'],
  fisico: ['resistencia', 'forca', 'equilibrio', 'impulsao'],
  goleiro: ['reflexos', 'alcance', 'colocacao', 'defesa', 'reposicao'],
} as const
export type AttributeKey = (typeof ATTRIBUTE_GROUPS)[keyof typeof ATTRIBUTE_GROUPS][number]
export type FullAttributes = Record<AttributeKey, number>

type Mix = Partial<Record<keyof Attributes, number>>
const MIX: Record<Exclude<AttributeKey, 'reflexos' | 'alcance' | 'colocacao' | 'defesa' | 'reposicao'>, Mix> = {
  ofensiva: { chu: 0.6, dri: 0.4 }, finalizacao: { chu: 1 }, cabeceio: { fis: 0.6, chu: 0.4 }, potencia: { chu: 0.7, fis: 0.3 },
  controle: { dri: 0.8, pas: 0.2 }, drible: { dri: 1 }, conducao: { dri: 0.7, rit: 0.3 }, dominio: { dri: 0.6, pas: 0.4 },
  passeCurto: { pas: 1 }, passeLongo: { pas: 1 }, cruzamento: { pas: 0.8, dri: 0.2 }, curva: { pas: 0.5, chu: 0.5 },
  velocidade: { rit: 1 }, aceleracao: { rit: 0.9, dri: 0.1 },
  desarme: { def: 1 }, interceptacao: { def: 0.9, pas: 0.1 }, agressividade: { def: 0.5, fis: 0.5 }, posicionamento: { def: 1 },
  resistencia: { fis: 0.8, rit: 0.2 }, forca: { fis: 1 }, equilibrio: { fis: 0.4, dri: 0.6 }, impulsao: { fis: 0.6, rit: 0.4 },
}

function hash(text: string): number {
  let h = 2166136261
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 16777619)
  h = Math.imul(h ^ (h >>> 15), 2246822507)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

/** Deriva a ficha das seis notas da carta; a variação é fixa por jogador, então a ficha nunca muda sozinha. */
export function fullAttributes(card: { id: string; pos: Position; ovr: number; attrs: Attributes }): FullAttributes {
  const vary = (key: string): number => (hash(`${card.id}:${key}`) - 0.5) * 10
  const limit = (v: number): number => Math.round(Math.max(1, Math.min(99, v)))
  const out = {} as FullAttributes
  for (const [key, mix] of Object.entries(MIX) as [keyof typeof MIX, Mix][]) {
    let total = 0
    for (const [attr, weight] of Object.entries(mix) as [keyof Attributes, number][]) total += card.attrs[attr] * weight
    out[key] = limit(total + vary(key))
  }
  for (const key of ATTRIBUTE_GROUPS.goleiro) out[key] = limit(card.pos === 'GOL' ? card.ovr + vary(key) : 14 + vary(key))
  return out
}
