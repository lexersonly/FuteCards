import { promises as fs } from 'node:fs'
import path from 'node:path'
import { z } from 'zod'
import { POSITIONS, RARITIES, type Catalog } from '../shared/types'

const stat = z.number().min(1).max(99)
const colors = z.tuple([z.string(), z.string()])
const art = z.object({ id: z.string(), label: z.string(), file: z.string(), thumb: z.string() })
const files = z.record(z.string(), z.string())

export const catalogSchema = z.object({
  source: z.literal('local'),
  cards: z.array(z.object({
    id: z.string(), name: z.string(), club: z.string(), pos: z.enum(POSITIONS), ovr: stat, rarity: z.enum(RARITIES), era: z.string(),
    attrs: z.object({ rit: stat, chu: stat, pas: stat, dri: stat, def: stat, fis: stat }),
  })).min(22),
  clubs: z.array(z.object({ id: z.string(), name: z.string(), short: z.string(), colors, strength: stat })).min(2),
  photos: files, thumbs: files, shields: files,
  // Pacotes preparados antes da carta em duas camadas não têm esses campos.
  actions: files.default({}), actionThumbs: files.default({}),
  covers: z.array(art), banners: z.array(art),
})

/** Resolve um caminho relativo sem deixar escapar da pasta base. */
export function resolveInside(base: string, relative: string): string | null {
  const root = path.resolve(base)
  const file = path.resolve(root, relative)
  return file.startsWith(root + path.sep) ? file : null
}

/** Pacote ausente ou inválido não impede o jogo: a janela usa o elenco de demonstração. */
export async function loadLocalCatalog(dir: string): Promise<Catalog | null> {
  try {
    return catalogSchema.parse(JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8')))
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') console.error('Pacote local ignorado:', error)
    return null
  }
}
