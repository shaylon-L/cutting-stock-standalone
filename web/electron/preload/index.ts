import { contextBridge, ipcRenderer } from 'electron'

const api = {
  getVersion: (): Promise<string> => ipcRenderer.invoke('app:version'),
  // 三方对照：主进程读取 LAYOUT_FILE 指定的版式 JSON（LayoutModel 产物）
  getLayout: (): Promise<unknown> => ipcRenderer.invoke('layout:get')
}

declare global {
  interface Window {
    api: typeof api
  }
}

if (process.contextIsolated) {
  contextBridge.exposeInMainWorld('api', api)
} else {
  // @ts-ignore
  window.api = api
}
