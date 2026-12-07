/**
 * M0 端到端 POC：真实粘贴路径优先（系统剪贴板 + 合成 paste 事件），
 * 不可用时降级 setValues（标 api-fallback，不算完整通过，留待真机补验）。
 * 逻辑层校验用 checkPasteFidelity / find-replace golden，与单测同一套口径。
 */
import { EXPECTED_WITH_G, G_SENTINEL, SU_TSV } from './fixture'
import { checkPasteFidelity, type FidelityReport } from './fidelity'

// 窄接口：Univer Facade 类型庞大且重载多，POC 只声明用到的成员（结构兼容）。
interface PocRange {
  getValues(): (unknown | null)[][]
  setValues(values: unknown[][]): unknown
  getValue(): unknown
}

interface PocSheet {
  getRange(a1: string): PocRange
  getRange(row: number, col: number): PocRange
  getRange(row: number, col: number, numRows: number, numCols: number): PocRange
}

interface PocTextFinder {
  findAll(): unknown[]
  replaceAllWithAsync(replaceText: string): Promise<number>
}

interface PocUniverAPI {
  // univerAPI.getActiveSheet() 返回 { workbook, worksheet } | null（Facade 真实签名）
  getActiveSheet(): { worksheet: PocSheet } | null
  createTextFinderAsync(text: string): Promise<PocTextFinder | null>
}

export interface PocResult {
  path: 'clipboard' | 'api-fallback' | 'failed'
  fidelity?: FidelityReport
  findReplace?: { before: number; replaced: number; after: number; pass: boolean }
  error?: string
}

const READ_ROWS = 35 // 表头 + 34 数据行
const READ_COLS = 7 // A:F + G 哨兵

function readBack(sheet: PocSheet): (unknown | null)[][] {
  return sheet.getRange(0, 0, READ_ROWS, READ_COLS).getValues()
}

async function waitForPaste(sheet: PocSheet, timeoutMs: number): Promise<boolean> {
  const deadline = Date.now() + timeoutMs
  while (Date.now() < deadline) {
    // 查 A2（首个数据行）：A1 表头在初始化时就存在，不能作为粘贴成功的信号
    const v = sheet.getRange(1, 0).getValue()
    if (v !== null && v !== undefined && v !== '') return true
    await new Promise((r) => setTimeout(r, 100))
  }
  return false
}

function buildTargets(): EventTarget[] {
  const targets: EventTarget[] = []
  const container = document.getElementById('univer-app')
  if (container) {
    const canvas = container.querySelector('canvas')
    if (canvas) targets.push(canvas)
    targets.push(container)
    // 聚焦可聚焦元素，让 Univer 获得键盘/剪贴板焦点
    const focusable = container.querySelector<HTMLElement>('[tabindex]')
    focusable?.focus()
  }
  targets.push(document)
  return targets
}

async function tryClipboardPaste(sheet: PocSheet): Promise<boolean> {
  // 1) 写系统剪贴板（尽力而为；沙箱无权限不致命）
  try {
    await navigator.clipboard.writeText(SU_TSV)
  } catch {
    /* 忽略，继续用合成事件 */
  }
  // 2) 逐目标派发合成 paste 事件（Univer 监听层级不定，canvas/容器/document 都试）
  for (const target of buildTargets()) {
    const dt = new DataTransfer()
    dt.setData('text/plain', SU_TSV)
    // TS DOM lib 的 ClipboardEventInit 不含 clipboardData（历史缺陷），运行时 Chromium 支持；
    // 用 defineProperty 注入绕过类型限制。
    const event = new ClipboardEvent('paste', { bubbles: true, cancelable: true })
    Object.defineProperty(event, 'clipboardData', { value: dt })
    target.dispatchEvent(event)
    if (await waitForPaste(sheet, 800)) return true
  }
  return false
}

async function runFindReplace(univerAPI: PocUniverAPI) {
  const FROM = '90.0'
  const TO = '90'
  // 渲染就绪探测：Univer 搜索依赖渲染 skeleton（隐藏窗口节流时未构建）。
  // 用表头文本试搜，直到能命中或超时（重试 12 次 × 500ms）。
  for (let i = 0; i < 12; i++) {
    const probe = await univerAPI.createTextFinderAsync('型材编号')
    const found = probe?.findAll().length ?? 0
    if (found > 0) break
    await new Promise((r) => setTimeout(r, 500))
  }
  const tf = await univerAPI.createTextFinderAsync(FROM)
  const before = tf?.findAll().length ?? 0
  const replaced = (await tf?.replaceAllWithAsync(TO)) ?? 0
  const tfAfter = await univerAPI.createTextFinderAsync(FROM)
  const after = tfAfter?.findAll().length ?? 0
  return { before, replaced, after, pass: replaced > 0 && after === 0 }
}

export async function runPoc(univerAPILike: unknown): Promise<PocResult> {
  const univerAPI = univerAPILike as PocUniverAPI
  try {
    const target = univerAPI.getActiveSheet()
    if (!target) return { path: 'failed', error: 'no active sheet' }
    const sheet = target.worksheet
    // G1 哨兵：验证粘贴不覆盖 G 列（定案硬约束）
    sheet.getRange('G1').setValues([[G_SENTINEL]])

    // 路径一：真实粘贴（系统剪贴板 + 合成 paste 事件，逐目标尝试）
    try {
      if (await tryClipboardPaste(sheet)) {
        const fidelity = checkPasteFidelity(readBack(sheet), EXPECTED_WITH_G, G_SENTINEL)
        const findReplace = await runFindReplace(univerAPI)
        return { path: 'clipboard', fidelity, findReplace }
      }
    } catch {
      /* 粘贴路径失败 → 降级 */
    }

    // 路径二：降级 setValues（api-fallback，不算完整通过）
    sheet.getRange(0, 0, READ_ROWS, READ_COLS).setValues(EXPECTED_WITH_G)
    const fidelity = checkPasteFidelity(readBack(sheet), EXPECTED_WITH_G, G_SENTINEL)
    const findReplace = await runFindReplace(univerAPI)
    return { path: 'api-fallback', fidelity, findReplace }
  } catch (e) {
    return { path: 'failed', error: e instanceof Error ? e.message : String(e) }
  }
}
