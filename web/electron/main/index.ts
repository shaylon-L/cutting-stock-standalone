import { app, shell, BrowserWindow, ipcMain } from 'electron'
import { join } from 'path'
import icon from '../../resources/icon.png?asset'

const M0_SMOKE = process.env['M0_SMOKE'] // '1' 基础装载自检；'poc' 端到端 POC；'layout' 三方对照
const isPocSmoke = M0_SMOKE === 'poc'
const isLayoutSmoke = M0_SMOKE === 'layout'
const smokeQuery = isPocSmoke ? 'poc=1' : isLayoutSmoke ? 'layout=1' : undefined
const isDev = !app.isPackaged
// 启动耗时基准：主进程模块加载即计时（含 whenReady 前的全部开销）
const appStartTs = Date.now()

let mainWindow: BrowserWindow | null = null

// 沙箱/CI 环境下 GPU 缓存目录可能被其他进程锁定，导致 GPU 进程反复崩溃退出。
// 设 M0_DEV_NOGPU=1 时禁用硬件加速（软件光栅，UI 功能不受影响）；真机正常 dev 不受影响。
if (process.env.M0_DEV_NOGPU === '1') {
  app.commandLine.appendSwitch('disable-gpu')
  app.commandLine.appendSwitch('in-process-gpu')
}

function createWindow(): void {
  mainWindow = new BrowserWindow({
    width: 1280,
    height: 800,
    show: false,
    autoHideMenuBar: true,
    icon,
    webPreferences: {
      preload: join(__dirname, '../preload/index.js'),
      sandbox: false,
      contextIsolation: true,
      nodeIntegration: false,
      // 自检模式隐藏窗口会触发 Electron 后台节流（RAF 暂停 → Univer skeleton 不构建 → find-replace 搜不到），
      // 冒烟时必须禁用节流让渲染循环照跑；正常使用主窗口始终可见，无此问题。
      backgroundThrottling: !!M0_SMOKE ? false : undefined
    }
  })

  mainWindow.on('ready-to-show', () => {
    if (!M0_SMOKE) mainWindow?.show()
  })
  mainWindow.webContents.setWindowOpenHandler((details) => {
    shell.openExternal(details.url)
    return { action: 'deny' }
  })

  if (isDev && process.env['ELECTRON_RENDERER_URL']) {
    mainWindow.loadURL(process.env['ELECTRON_RENDERER_URL'] + (smokeQuery ? `?${smokeQuery}` : ''))
  } else {
    mainWindow.loadFile(join(__dirname, '../renderer/index.html'), {
      search: smokeQuery
    })
  }
}

app.whenReady().then(() => {
  app.setAppUserModelId('com.cuttingstock.standalone')
  ipcMain.handle('app:version', () => app.getVersion())
  // 三方对照：把 LayoutModel JSON（内核 result.json 的 layout 字段）递给渲染进程
  ipcMain.handle('layout:get', () => {
    const file = process.env['LAYOUT_FILE']
    if (!file) return { error: 'LAYOUT_FILE not set' }
    try {
      // eslint-disable-next-line @typescript-eslint/no-require-imports
      const { readFileSync } = require('fs') as typeof import('fs')
      return JSON.parse(readFileSync(file, 'utf-8'))
    } catch (e) {
      return { error: e instanceof Error ? e.message : String(e) }
    }
  })

  createWindow()

  if (M0_SMOKE && mainWindow) {
    const win = mainWindow
    const errors: string[] = []
    win.webContents.on('console-message', (_e, level, message) => {
      if (level >= 2) errors.push(`console[${level}]: ${message}`)
    })
    win.webContents.on('render-process-gone' as any, (_e: unknown, details: unknown) => {
      errors.push(`render-process-gone: ${JSON.stringify(details)}`)
    })
    win.webContents.on('did-finish-load', () => {
      const deadline = Date.now() + 30000
      const timer = setInterval(() => {
        const title = win.webContents.getTitle()

        // 三方对照模式：渲染进程回传 LAYOUT_RESULT=<json>（版式读回快照）
        const layoutTitle = title.startsWith('LAYOUT_RESULT=')
        if (M0_SMOKE === 'layout' && (layoutTitle || Date.now() > deadline)) {
          clearInterval(timer)
          if (!layoutTitle) {
            console.log('M0_SMOKE_RESULT=' + JSON.stringify({ smoke: 'layout', error: 'timeout', errors }))
            app.exit(1)
            return
          }
          try {
            const layoutResult = JSON.parse(title.slice('LAYOUT_RESULT='.length))
            const result = {
              smoke: 'layout',
              layoutResult,
              electronVersion: process.versions.electron,
              errors
            }
            console.log('M0_SMOKE_RESULT=' + JSON.stringify(result))
            app.exit(errors.length === 0 && layoutResult.error === undefined ? 0 : 1)
          } catch {
            console.log('M0_SMOKE_RESULT=' + JSON.stringify({ smoke: 'layout', error: 'title parse failed', errors }))
            app.exit(1)
          }
          return
        }

        // POC 模式：渲染进程回传 POC_RESULT=<json>
        if (isPocSmoke && title.startsWith('POC_RESULT=')) {
          clearInterval(timer)
          try {
            const pocResult = JSON.parse(title.slice('POC_RESULT='.length))
            const ok = pocResult.pass === true && errors.length === 0
            const result = {
              smoke: 'poc',
              pocResult,
              electronVersion: process.versions.electron,
              nodeVersion: process.versions.node,
              chromeVersion: process.versions.chrome,
              errors
            }
            console.log('M0_SMOKE_RESULT=' + JSON.stringify(result))
            app.exit(ok ? 0 : 1)
          } catch {
            console.log('M0_SMOKE_RESULT=' + JSON.stringify({ smoke: 'poc', error: 'title parse failed', raw: title.slice(0, 800), errors }))
            app.exit(1)
          }
          return
        }

        // 基础模式：M0_SMOKE_OK 标记（可带 |<json> 后缀：渲染进程挂载耗时 + JS 堆）
        if (!isPocSmoke && (title.startsWith('M0_SMOKE_OK') || Date.now() > deadline)) {
          clearInterval(timer)
          let rendererPerf: Record<string, unknown> | null = null
          if (title.includes('|')) {
            try {
              rendererPerf = JSON.parse(title.split('|').slice(1).join('|'))
            } catch {
              rendererPerf = { parseError: title.slice(0, 200) }
            }
          }
          const result = {
            univerMounted: title.startsWith('M0_SMOKE_OK'),
            startupMs: Date.now() - appStartTs, // 进程模块加载 → Univer 挂载完成（含主进程 ready + 窗口加载）
            mainRssMB: Math.round((process.memoryUsage().rss / 1048576) * 10) / 10,
            rendererPerf,
            electronVersion: process.versions.electron,
            nodeVersion: process.versions.node,
            chromeVersion: process.versions.chrome,
            errors
          }
          console.log('M0_SMOKE_RESULT=' + JSON.stringify(result))
          app.exit(title.startsWith('M0_SMOKE_OK') && errors.length === 0 ? 0 : 1)
        } else if (Date.now() > deadline) {
          clearInterval(timer)
          console.log('M0_SMOKE_RESULT=' + JSON.stringify({ smoke: isPocSmoke ? 'poc' : 'base', error: 'timeout', errors }))
          app.exit(1)
        }
      }, 300)
    })
  }

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow()
  })
})

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit()
})
