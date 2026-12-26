import { app, BrowserWindow, dialog, ipcMain, net, protocol, session, shell, type IpcMainInvokeEvent } from 'electron'
import { promises as fs } from 'node:fs'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { CHANNELS, type CardImageResult } from '../shared/api'
import { imageUrlFromLink, listCardImages, MAX_IMAGE_BYTES, removeCardImage, saveCardImage } from '../storage/card-images'
import { loadSave, writeSave } from '../storage/save-store'
import { loadLocalCatalog, resolveInside } from './catalog'

const APP_ORIGIN = 'app://game'
const devUrl = app.isPackaged ? undefined : process.env['ELECTRON_RENDERER_URL']
const rendererDir = path.join(import.meta.dirname, '../renderer')
const packDir = app.isPackaged
  ? path.join(process.resourcesPath, 'pack')
  : path.join(app.getAppPath(), 'local-assets/generated')

// Permite testes e2e com um perfil isolado, sem tocar no save real.
if (process.env['FUTECARDS_USER_DATA']) app.setPath('userData', path.resolve(process.env['FUTECARDS_USER_DATA']))
const saveDir = (): string => path.join(app.getPath('userData'), 'saves')
const imageDir = (): string => path.join(app.getPath('userData'), 'card-images')

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"

function serveApp(): void {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url)
    if (url.host !== 'game') return new Response(null, { status: 404 })
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html'
    const file = name.startsWith('pack/') ? resolveInside(packDir, name.slice(5))
      : name.startsWith('mine/') ? resolveInside(imageDir(), name.slice(5))
        : resolveInside(rendererDir, name)
    if (!file) return new Response(null, { status: 403 })
    try {
      const response = await net.fetch(pathToFileURL(file).toString())
      const headers = new Headers(response.headers)
      headers.set('Content-Security-Policy', CSP)
      headers.set('X-Content-Type-Options', 'nosniff')
      return new Response(response.body, { status: response.status, headers })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}

function isTrusted(url: string): boolean {
  try {
    const parsed = new URL(url)
    return devUrl ? parsed.origin === new URL(devUrl).origin : parsed.protocol === 'app:' && parsed.host === 'game'
  } catch {
    return false
  }
}

function handle<T>(channel: string, run: (...args: unknown[]) => Promise<T>): void {
  ipcMain.handle(channel, (event: IpcMainInvokeEvent, ...args: unknown[]) => {
    const frame = event.senderFrame
    if (!frame || frame !== event.sender.mainFrame || !isTrusted(frame.url)) throw new Error('Origem não autorizada')
    return run(...args)
  })
}

// Gravações em fila: duas chamadas seguidas nunca disputam o mesmo arquivo temporário.
let writing: Promise<void> = Promise.resolve()

/** Único acesso à rede do jogo, e só quando a pessoa cola um link. */
async function downloadImage(link: string): Promise<Uint8Array> {
  const url = imageUrlFromLink(link)
  if (!url) throw new Error('Cole o link da página do jogador no eFHUB')
  const response = await net.fetch(url, { redirect: 'error', credentials: 'omit', headers: { 'User-Agent': 'FuteCards' }, signal: AbortSignal.timeout(20_000) })
    .catch(() => { throw new Error('Sem resposta do site. Confira a internet') })
  if (!response.ok) throw new Error('O site não entregou essa imagem')
  if (Number(response.headers.get('content-length')) > MAX_IMAGE_BYTES) throw new Error('Imagem grande demais')
  return new Uint8Array(await response.arrayBuffer())
}

async function changeCardImage(id: unknown, change: unknown): Promise<CardImageResult> {
  const { kind, link } = (change ?? {}) as { kind?: unknown; link?: unknown }
  try {
    if (kind === 'reset') await removeCardImage(imageDir(), id)
    else if (kind === 'link' && typeof link === 'string') await saveCardImage(imageDir(), id, await downloadImage(link))
    else if (kind === 'file') {
      const { filePaths } = await dialog.showOpenDialog({ properties: ['openFile'], filters: [{ name: 'Imagens', extensions: ['png', 'jpg', 'jpeg', 'webp'] }] })
      if (!filePaths[0]) return { ok: false, error: '' }
      if ((await fs.stat(filePaths[0])).size > MAX_IMAGE_BYTES) throw new Error('Imagem grande demais')
      await saveCardImage(imageDir(), id, await fs.readFile(filePaths[0]))
    } else throw new Error('Pedido inválido')
    return { ok: true, images: await listCardImages(imageDir()) }
  } catch (error) {
    return { ok: false, error: (error as Error).message }
  }
}

function registerIpc(): void {
  handle(CHANNELS.cardImages, () => listCardImages(imageDir()))
  handle(CHANNELS.changeCardImage, changeCardImage)
  handle(CHANNELS.loadSave, () => loadSave(saveDir()))
  handle(CHANNELS.loadCatalog, () => loadLocalCatalog(packDir))
  handle(CHANNELS.writeSave, (state) => {
    const task = writing.then(() => writeSave(saveDir(), state))
    writing = task.catch(() => undefined)
    return task
  })
}

function createWindow(): void {
  const window = new BrowserWindow({
    width: 1366,
    height: 768,
    minWidth: 1024,
    minHeight: 640,
    show: false,
    backgroundColor: '#0a0a0a',
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(import.meta.dirname, '../preload/index.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  })
  window.once('ready-to-show', () => window.show())
  window.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('https://')) void shell.openExternal(url)
    return { action: 'deny' }
  })
  window.webContents.on('will-navigate', (event, url) => {
    if (!isTrusted(url)) event.preventDefault()
  })
  void window.loadURL(devUrl ?? `${APP_ORIGIN}/index.html`)
}

if (!app.requestSingleInstanceLock()) {
  app.quit()
} else {
  app.on('second-instance', () => {
    const [window] = BrowserWindow.getAllWindows()
    if (window?.isMinimized()) window.restore()
    window?.focus()
  })
  void app.whenReady().then(() => {
    session.defaultSession.setPermissionRequestHandler((_contents, _permission, callback) => callback(false))
    serveApp()
    registerIpc()
    createWindow()
  })
  app.on('window-all-closed', () => {
    void writing.finally(() => app.quit())
  })
}
