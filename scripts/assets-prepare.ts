/**
 * Prepara o pacote local de imagens.
 * Lê local-assets/originals (nunca altera) e escreve local-assets/generated.
 *
 *   originals/roster.json         cartas e clubes (veja docs/assets.md)
 *   originals/players/<id>.webp   recorte do jogador, com transparência
 *   originals/actions/<id>.webp   recorte em jogo, de corpo inteiro (opcional)
 *   originals/shields/<slug>.png  escudo do clube
 *   originals/covers/*.webp       fundos de carta
 *   originals/banners/*.webp      banners do clube
 */
import { promises as fs } from 'node:fs'
import path from 'node:path'
import sharp, { type Sharp } from 'sharp'
import { catalogSchema } from '../src/main/catalog'
import { canonicalClub } from '../src/game/collection/clubs'
import type { ArtAsset, Catalog } from '../src/shared/types'

const root = path.join(import.meta.dirname, '..', 'local-assets')
const source = path.join(root, 'originals')
const output = path.join(root, 'generated')
const staging = path.join(root, 'generated.tmp')
const errors: string[] = []
let bytesIn = 0
let bytesOut = 0

const slug = (text: string): string => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')
const listImages = async (dir: string): Promise<string[]> => {
  const names = await fs.readdir(path.join(source, dir)).catch(() => [] as string[])
  return names.filter((n) => /\.(webp|png|jpe?g)$/i.test(n)).sort()
}

async function save(image: Sharp, file: string, quality: number): Promise<void> {
  const target = path.join(staging, file)
  await fs.mkdir(path.dirname(target), { recursive: true })
  const { size } = await image.webp({ quality, alphaQuality: 90, effort: 4 }).toFile(target)
  bytesOut += size
}

// A leitura termina antes da soma: `total += await x` perderia valores entre tarefas paralelas.
async function countInput(file: string): Promise<void> {
  const { size } = await fs.stat(file)
  bytesIn += size
}

/** Fotos de corpo inteiro viram plano americano, para o rosto ficar legível na carta. */
async function framePlayer(file: string): Promise<Buffer> {
  const { data, info } = await sharp(file).ensureAlpha().trim({ background: '#00000000', threshold: 12 }).png().toBuffer({ resolveWithObject: true })
  const height = info.height / info.width > 1.5 ? Math.round(Math.max(info.width * 1.45, info.height * 0.5)) : info.height
  return sharp(data).extract({ left: 0, top: 0, width: info.width, height }).png().toBuffer()
}

async function each<T>(items: T[], run: (item: T) => Promise<void>, label: (item: T) => string): Promise<void> {
  const pending = [...items]
  await Promise.all(Array.from({ length: 6 }, async () => {
    for (let item = pending.shift(); item !== undefined; item = pending.shift()) {
      try {
        await run(item)
      } catch (error) {
        errors.push(`${label(item)}: ${(error as Error).message}`)
      }
    }
  }))
}

async function prepareArt(dir: 'covers' | 'banners', width: number, thumbWidth: number): Promise<ArtAsset[]> {
  const art: ArtAsset[] = []
  await each(await listImages(dir), async (name) => {
    const input = path.join(source, dir, name)
    const id = slug(path.parse(name).name)
    const asset = { id, label: id.replace(/^(capa|banner)-\d+-/, '').replaceAll('-', ' '), file: `${dir}/${id}.webp`, thumb: `${dir}/thumbs/${id}.webp` }
    await save(sharp(input).resize({ width, withoutEnlargement: true }), asset.file, 80)
    await save(sharp(input).resize({ width: thumbWidth }), asset.thumb, 74)
    await countInput(input)
    art.push(asset)
  }, (n) => `${dir}/${n}`)
  return art.sort((a, b) => a.id.localeCompare(b.id))
}

const rosterFile = path.join(source, 'roster.json')
const roster = await fs.readFile(rosterFile, 'utf8').then((t) => JSON.parse(t) as Pick<Catalog, 'cards' | 'clubs'>).catch(() => null)
if (!roster) {
  console.log('Sem local-assets/originals/roster.json. O jogo usa o elenco de demonstração.')
  process.exit(0)
}

await fs.rm(staging, { recursive: true, force: true })
const photos: Record<string, string> = {}
const thumbs: Record<string, string> = {}
const shields: Record<string, string> = {}
const ids = new Set(roster.cards.map((c) => c.id))

const actions: Record<string, string> = {}
const actionThumbs: Record<string, string> = {}

/** Retratos são aproximados; fotos em jogo ficam inteiras. */
async function preparePlayers(dir: 'players' | 'actions', files: Record<string, string>, small: Record<string, string>): Promise<void> {
  await each(await listImages(dir), async (name) => {
    const id = path.parse(name).name
    if (!ids.has(id)) throw new Error('nenhuma carta usa este arquivo')
    const input = path.join(source, dir, name)
    const image = dir === 'players' ? await framePlayer(input) : await sharp(input).ensureAlpha().trim({ background: '#00000000', threshold: 12 }).png().toBuffer()
    files[id] = `${dir}/${id}.webp`
    small[id] = `${dir}/thumbs/${id}.webp`
    await save(sharp(image).resize({ width: 720, height: 720, fit: 'inside', withoutEnlargement: true }), files[id], 84)
    await save(sharp(image).resize({ width: 300, height: 300, fit: 'inside', withoutEnlargement: true }), small[id], 80)
    await countInput(input)
  }, (n) => `${dir}/${n}`)
}
await preparePlayers('players', photos, thumbs)
await preparePlayers('actions', actions, actionThumbs)

// As cartas antigas usam apelidos; sem unificar, o clube fica sem escudo e sem os próprios jogadores.
for (const card of roster.cards) card.club = canonicalClub(card.club)
const clubNames = [...new Set([...roster.clubs.map((c) => c.name), ...roster.cards.map((c) => c.club)])]
await each(await listImages('shields'), async (name) => {
  const club = clubNames.find((c) => slug(c) === slug(canonicalClub(path.parse(name).name)))
  if (!club) return
  const input = path.join(source, 'shields', name)
  await save(sharp(input).resize({ width: 200, height: 200, fit: 'inside', withoutEnlargement: true }), `shields/${slug(club)}.webp`, 90)
  await countInput(input)
  shields[club] = `shields/${slug(club)}.webp`
}, (n) => `shields/${n}`)

const covers = await prepareArt('covers', 720, 260)
const banners = await prepareArt('banners', 1920, 480)
const manifest = catalogSchema.parse({ source: 'local', ...roster, photos, thumbs, actions, actionThumbs, shields, covers, banners })
await fs.writeFile(path.join(staging, 'manifest.json'), JSON.stringify(manifest))
await fs.rm(output, { recursive: true, force: true })
await fs.rename(staging, output)

const mb = (n: number): string => `${(n / 1048576).toFixed(1)} MB`
const missing = roster.cards.filter((c) => !photos[c.id] && !actions[c.id])
console.log(`Cartas: ${roster.cards.length}, com foto: ${Object.keys(photos).length}, em jogo: ${Object.keys(actions).length}, sem foto: ${missing.length}`)
if (missing.length) console.log(`Sem foto: ${missing.map((c) => c.id).join(', ')}`)
console.log(`Escudos: ${Object.keys(shields).length}, capas: ${covers.length}, banners: ${banners.length}`)
console.log(`Tamanho: ${mb(bytesIn)} de origem, ${mb(bytesOut)} no pacote (inclui miniaturas)`)
if (errors.length) {
  console.error(`Erros (${errors.length}):\n${errors.join('\n')}`)
  process.exitCode = 1
}
