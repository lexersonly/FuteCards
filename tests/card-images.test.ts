import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { detectImage, imageUrlFromLink, listCardImages, removeCardImage, saveCardImage } from '../src/storage/card-images'

const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 13, 10, 26, 10])
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0])
let dir = ''
beforeAll(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'fc-images-')) })
afterAll(async () => { await fs.rm(dir, { recursive: true, force: true }) })

describe('imagem própria da carta', () => {
  it.each(['https://efhub.com/players/105838463196576', 'https://efhub.com/pt-BR/players/105838463196576/', ' https://www.efhub.com/players/105838463196576?x=1 '])('entende o link %s', (link) => {
    expect(imageUrlFromLink(link)).toBe('https://efimg.com/efootballhub22/images/player_cards/105838463196576_l.png')
  })
  it.each(['http://efhub.com/players/1', 'https://efhub.com.evil.test/players/1', 'https://efhub.com/players/../1a', 'https://efhub.com/players', 'texto', 'file:///c:/x.png'])('recusa %s', (link) => {
    expect(imageUrlFromLink(link)).toBeNull()
  })
  it('troca, lista e remove sem deixar a versão antiga', async () => {
    await saveCardImage(dir, 'zico', PNG)
    await saveCardImage(dir, 'zico', JPG)
    expect(Object.keys(await listCardImages(dir))).toEqual(['zico'])
    expect((await listCardImages(dir))['zico']).toMatch(/^zico\.jpg\?v=\d+$/)
    await removeCardImage(dir, 'zico')
    expect(await listCardImages(dir)).toEqual({})
  })
  it('recusa caminho fora da pasta e arquivo que não é imagem', async () => {
    await expect(saveCardImage(dir, '../save', PNG)).rejects.toThrow('Carta inválida')
    await expect(saveCardImage(dir, 'zico', new Uint8Array([1, 2, 3]))).rejects.toThrow('não é uma imagem')
    expect(detectImage(new Uint8Array())).toBeNull()
  })
})
