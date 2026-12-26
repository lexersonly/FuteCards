import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, type FuteCardsApi } from '../shared/api'

const api: FuteCardsApi = {
  loadSave: () => ipcRenderer.invoke(CHANNELS.loadSave),
  writeSave: (state) => ipcRenderer.invoke(CHANNELS.writeSave, state),
  loadCatalog: () => ipcRenderer.invoke(CHANNELS.loadCatalog),
}

contextBridge.exposeInMainWorld('futecards', api)
