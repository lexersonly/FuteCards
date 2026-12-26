import { app, BrowserWindow, ipcMain, net, protocol, session, shell, type IpcMainInvokeEvent } from 'electron'
import path from 'node:path'
import { pathToFileURL } from 'node:url'
import { CHANNELS } from '../shared/api'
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

protocol.registerSchemesAsPrivileged([
  { scheme: 'app', privileges: { standard: true, secure: true, supportFetchAPI: true } },
])

const CSP = "default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; font-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'"

function serveApp(): void {
  protocol.handle('app', async (request) => {
    const url = new URL(request.url)
    if (url.host !== 'game') return new Response(null, { status: 404 })
    const name = decodeURIComponent(url.pathname).replace(/^\/+/, '') || 'index.html'
    const file = name.startsWith('pack/') ? resolveInside(packDir, name.slice(5)) : resolveInside(rendererDir, name)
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

function registerIpc(): void {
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
