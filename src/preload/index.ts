import { contextBridge, ipcRenderer } from 'electron'
import { CHANNELS, type FuteCardsApi } from '../shared/api'

const api: FuteCardsApi = {
  loadSave: () => ipcRenderer.invoke(CHANNELS.loadSave),
  writeSave: (state) => ipcRenderer.invoke(CHANNELS.writeSave, state),
  loadCatalog: () => ipcRenderer.invoke(CHANNELS.loadCatalog),
  loadCardImages: () => ipcRenderer.invoke(CHANNELS.cardImages),
  changeCardImage: (cardId, change) => ipcRenderer.invoke(CHANNELS.changeCardImage, cardId, change),
}

contextBridge.exposeInMainWorld('futecards', api)
