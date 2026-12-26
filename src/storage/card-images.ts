import { promises as fs } from 'node:fs'
import path from 'node:path'

export const MAX_IMAGE_BYTES = 12 * 1024 * 1024
const CARD_ID = /^[a-z0-9][a-z0-9-]{0,80}$/
const EXTENSIONS = ['png', 'jpg', 'webp'] as const
type Extension = (typeof EXTENSIONS)[number]

/** Aceita o link da página do jogador no eFHUB e devolve o endereço da imagem base. */
export function imageUrlFromLink(link: string): string | null {
  let url: URL
  try {
    url = new URL(link.trim())
  } catch {
    return null
  }
  if (url.protocol !== 'https:' || !['efhub.com', 'www.efhub.com', 'efootballhub.net', 'www.efootballhub.net'].includes(url.hostname)) return null
  const id = /^\/(?:[a-z]{2}(?:-[A-Z]{2})?\/)?players\/(\d{1,20})\/?$/.exec(url.pathname)?.[1]
  return id ? `https://efimg.com/efootballhub22/images/player_cards/${id}_l.png` : null
}

/** O conteúdo decide o formato; nome e extensão do arquivo não são confiáveis. */
export function detectImage(bytes: Uint8Array): Extension | null {
  const ascii = (from: number, to: number): string => String.fromCharCode(...bytes.subarray(from, to))
  if (bytes[0] === 0x89 && ascii(1, 4) === 'PNG') return 'png'
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpg'
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp'
  return null
}

/** id da carta -> nome do arquivo, com a data para a tela não reaproveitar a imagem antiga. */
export async function listCardImages(dir: string): Promise<Record<string, string>> {
  const names = await fs.readdir(dir).catch(() => [] as string[])
  const images: Record<string, string> = {}
  for (const name of names) {
    const { name: id, ext } = path.parse(name)
    if (!CARD_ID.test(id) || !EXTENSIONS.includes(ext.slice(1) as Extension)) continue
    images[id] = `${name}?v=${Math.round((await fs.stat(path.join(dir, name))).mtimeMs)}`
  }
  return images
}

export async function saveCardImage(dir: string, id: unknown, bytes: Uint8Array): Promise<void> {
  if (typeof id !== 'string' || !CARD_ID.test(id)) throw new Error('Carta inválida')
  if (bytes.length > MAX_IMAGE_BYTES) throw new Error('Imagem grande demais')
  const extension = detectImage(bytes)
  if (!extension) throw new Error('O arquivo não é uma imagem PNG, JPG ou WebP')
  await fs.mkdir(dir, { recursive: true })
  const temp = path.join(dir, `${id}.tmp`)
  await fs.writeFile(temp, bytes)
  await removeCardImage(dir, id)
  await fs.rename(temp, path.join(dir, `${id}.${extension}`))
}

/** Volta para a arte do jogo. */
export async function removeCardImage(dir: string, id: unknown): Promise<void> {
  if (typeof id !== 'string' || !CARD_ID.test(id)) throw new Error('Carta inválida')
  await Promise.all(EXTENSIONS.map((ext) => fs.rm(path.join(dir, `${id}.${ext}`), { force: true })))
}
