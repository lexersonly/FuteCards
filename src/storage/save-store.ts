import { promises as fs } from 'node:fs'
import path from 'node:path'
import { gameStateSchema, SAVE_FORMAT, type GameState, type LoadResult } from '../shared/save-schema'

/** migrations[n] converte dados do formato n para n + 1. */
export type Migrations = Record<number, (data: unknown) => unknown>
export const MIGRATIONS: Migrations = {}

export const MAIN_FILE = 'save.json'
export const BACKUP_FILE = 'save.backup.json'
const TEMP_FILE = 'save.tmp.json'

export function decode(raw: string, migrations: Migrations = MIGRATIONS, target = SAVE_FORMAT): GameState {
  const envelope = JSON.parse(raw) as { format?: unknown; data?: unknown }
  if (typeof envelope?.format !== 'number') throw new Error('Save sem versão de formato')
  if (envelope.format > target) throw new Error('Save criado por uma versão mais nova do jogo')
  let data = envelope.data
  for (let v = envelope.format; v < target; v++) {
    const migrate = migrations[v]
    if (!migrate) throw new Error(`Sem migração do formato ${v}`)
    data = migrate(data)
  }
  return gameStateSchema.parse(data)
}

async function readValid(file: string): Promise<{ state: GameState | null; exists: boolean }> {
  let raw: string
  try {
    raw = await fs.readFile(file, 'utf8')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return { state: null, exists: false }
    throw error
  }
  try {
    return { state: decode(raw), exists: true }
  } catch {
    return { state: null, exists: true }
  }
}

/** Nunca apaga um save inválido: ele é guardado à parte antes de tentar o backup. */
export async function loadSave(dir: string, now = Date.now()): Promise<LoadResult> {
  const mainPath = path.join(dir, MAIN_FILE)
  const main = await readValid(mainPath)
  if (main.state) return { state: main.state, source: 'main', quarantined: null }

  let quarantined: string | null = null
  if (main.exists) {
    quarantined = `save.invalid-${now}.json`
    await fs.rename(mainPath, path.join(dir, quarantined))
  }
  const backup = await readValid(path.join(dir, BACKUP_FILE))
  return backup.state ? { state: backup.state, source: 'backup', quarantined } : { state: null, source: 'none', quarantined }
}

export async function writeSave(dir: string, input: unknown, now = new Date()): Promise<void> {
  const data = gameStateSchema.parse(input)
  await fs.mkdir(dir, { recursive: true })
  const mainPath = path.join(dir, MAIN_FILE)
  const tempPath = path.join(dir, TEMP_FILE)
  const handle = await fs.open(tempPath, 'w')
  try {
    await handle.writeFile(JSON.stringify({ format: SAVE_FORMAT, savedAt: now.toISOString(), data }))
    await handle.sync()
  } finally {
    await handle.close()
  }
  // Só um save íntegro vira backup; um arquivo corrompido não pode substituir a última cópia boa.
  if ((await readValid(mainPath)).state) await fs.copyFile(mainPath, path.join(dir, BACKUP_FILE))
  await fs.rename(tempPath, mainPath)
}
