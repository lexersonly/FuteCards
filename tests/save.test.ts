import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { promises as fs } from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { createDemoCatalog } from '../src/game/collection/demo'
import { createGame } from '../src/game/career/new-game'
import { BACKUP_FILE, decode, loadSave, MAIN_FILE, writeSave } from '../src/storage/save-store'

const catalog = createDemoCatalog()
const game = createGame(catalog, { ...catalog.clubs[0]!, custom: false }, 'base', 7)
let dir = ''
beforeEach(async () => { dir = await fs.mkdtemp(path.join(os.tmpdir(), 'futecards-test-')) })
afterEach(() => fs.rm(dir, { recursive: true, force: true }))

describe('saves', () => {
  it('começa vazio e devolve exatamente o que foi salvo', async () => {
    expect((await loadSave(dir)).source).toBe('none')
    await writeSave(dir, game)
    expect(await loadSave(dir)).toEqual({ state: game, source: 'main', quarantined: null })
  })

  it('recupera o backup e guarda o arquivo inválido', async () => {
    await writeSave(dir, game)
    await writeSave(dir, { ...game, coins: 9 })
    await fs.writeFile(path.join(dir, MAIN_FILE), '{quebrado')
    const loaded = await loadSave(dir, 123)
    expect(loaded.source).toBe('backup')
    expect(loaded.state?.coins).toBe(game.coins)
    expect(await fs.readFile(path.join(dir, loaded.quarantined!), 'utf8')).toBe('{quebrado')
  })

  it('não troca um backup bom por um principal corrompido', async () => {
    await writeSave(dir, game)
    await writeSave(dir, { ...game, coins: 1 })
    await fs.writeFile(path.join(dir, MAIN_FILE), 'lixo')
    await writeSave(dir, { ...game, coins: 2 })
    expect(decode(await fs.readFile(path.join(dir, BACKUP_FILE), 'utf8')).coins).toBe(game.coins)
  })

  it('recusa estado inválido sem tocar no save existente', async () => {
    await writeSave(dir, game)
    await expect(writeSave(dir, { ...game, coins: -5 })).rejects.toThrow()
    expect((await loadSave(dir)).state).toEqual(game)
  })

  it('migra formatos antigos e recusa formatos futuros', () => {
    const { coins, ...rest } = game
    const old = JSON.stringify({ format: 0, data: { ...rest, money: coins } })
    const migrate = { 0: (d: unknown) => { const { money, ...r } = d as { money: number }; return { ...r, coins: money } } }
    expect(decode(old, migrate)).toEqual(game)
    expect(() => decode(old)).toThrow('Sem migração')
    expect(() => decode(JSON.stringify({ format: 99, data: game }))).toThrow('mais nova')
  })
})
