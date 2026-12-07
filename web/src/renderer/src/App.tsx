import { useEffect, useRef, useState } from 'react'
import { createUniver, LocaleType, type FUniver } from '@univerjs/presets'
import { UniverSheetsCorePreset } from '@univerjs/preset-sheets-core'
import SheetsCoreZhCN from '@univerjs/preset-sheets-core/locales/zh-CN'
import { UniverSheetsFindReplacePreset } from '@univerjs/preset-sheets-find-replace'
import SheetsFindReplaceZhCN from '@univerjs/preset-sheets-find-replace/locales/zh-CN'
import { UniverSheetsFilterPreset } from '@univerjs/preset-sheets-filter'
import SheetsFilterZhCN from '@univerjs/preset-sheets-filter/locales/zh-CN'
import { UniverSheetsSortPreset } from '@univerjs/preset-sheets-sort'
import SheetsSortZhCN from '@univerjs/preset-sheets-sort/locales/zh-CN'
import { UniverSheetsConditionalFormattingPreset } from '@univerjs/preset-sheets-conditional-formatting'
import SheetsCondFmtZhCN from '@univerjs/preset-sheets-conditional-formatting/locales/zh-CN'
import { UniverSheetsDataValidationPreset } from '@univerjs/preset-sheets-data-validation'
import SheetsDataValidationZhCN from '@univerjs/preset-sheets-data-validation/locales/zh-CN'
import { UniverSheetsHyperLinkPreset } from '@univerjs/preset-sheets-hyper-link'
import SheetsHyperLinkZhCN from '@univerjs/preset-sheets-hyper-link/locales/zh-CN'
import { UniverSheetsNotePreset } from '@univerjs/preset-sheets-note'
import SheetsNoteZhCN from '@univerjs/preset-sheets-note/locales/zh-CN'
import { UniverSheetsDrawingPreset } from '@univerjs/preset-sheets-drawing'
import SheetsDrawingZhCN from '@univerjs/preset-sheets-drawing/locales/zh-CN'
import { UniverSheetsThreadCommentPreset } from '@univerjs/preset-sheets-thread-comment'
import SheetsThreadCommentZhCN from '@univerjs/preset-sheets-thread-comment/locales/zh-CN'
import { UniverSheetsTablePreset } from '@univerjs/preset-sheets-table'
import SheetsTableZhCN from '@univerjs/preset-sheets-table/locales/zh-CN'
import '@univerjs/preset-sheets-core/lib/index.css'
import '@univerjs/preset-sheets-find-replace/lib/index.css'
import '@univerjs/preset-sheets-filter/lib/index.css'
import '@univerjs/preset-sheets-sort/lib/index.css'
import '@univerjs/preset-sheets-conditional-formatting/lib/index.css'
import '@univerjs/preset-sheets-data-validation/lib/index.css'
import '@univerjs/preset-sheets-hyper-link/lib/index.css'
import '@univerjs/preset-sheets-note/lib/index.css'
import '@univerjs/preset-sheets-drawing/lib/index.css'
import '@univerjs/preset-sheets-thread-comment/lib/index.css'
import '@univerjs/preset-sheets-table/lib/index.css'
import { runPoc, type PocResult } from './poc/runPoc'
import { applyLayout, layoutDims, snapshotLayout, type LayoutModel } from './poc/layoutApply'
import { EXPECTED_WITH_G, G_SENTINEL } from './poc/fixture'
import { checkPasteFidelity, type FidelityReport } from './poc/fidelity'
import { looksLikeHeader, trimTrailingEmptyRows } from './poc/manualCheck'

/** 压缩 POC 结果供 title 回传（title 有长度上限，不回传 35 行全量数据） */
function briefResult(result: PocResult): Record<string, unknown> {
  return {
    path: result.path,
    pass: result.fidelity?.pass === true && result.findReplace?.pass === true,
    fidelity: result.fidelity && {
      pass: result.fidelity.pass,
      rows: result.fidelity.rowCount.actual,
      cols: result.fidelity.colCount.actual,
      sentinelOk: result.fidelity.sentinel.ok,
      diffCount: result.fidelity.cellDiffs.length,
      diffs: result.fidelity.cellDiffs.slice(0, 5),
    },
    findReplace: result.findReplace,
    error: result.error,
  }
}

// dev 模式才显示手动校验面板（生产构建不出现，冒烟不受影响）
const IS_DEV = import.meta.env.DEV

const G_SENTINEL_ROWS = 35 // G1:G35 预填哨兵
const READ_ROWS = 50 // 校验时读回 A1:G50
const READ_COLS = 7

interface ManualVerifyState {
  report: FidelityReport
  hasHeader: boolean
}

export default function App() {
  const hostRef = useRef<HTMLDivElement>(null)
  const univerAPIRef = useRef<FUniver | null>(null)
  const [version, setVersion] = useState<string>('…')
  const [verifyState, setVerifyState] = useState<ManualVerifyState | null>(null)
  const [verifyError, setVerifyError] = useState<string | null>(null)

  useEffect(() => {
    // IPC 冒烟：确认 contextIsolation + preload 通道可用
    window.api?.getVersion?.().then(setVersion).catch(() => setVersion('n/a'))

    if (!hostRef.current) return
    const container = hostRef.current
    container.id = 'univer-app'

    // Univer OSS 全量装载（2026-12-07 口径调整：先全开、后期再裁）。
    // OSS preset 共 11 个全部注册；图表/透视/打印/协作属 @univerjs-pro 商业授权（许可红线），不装。
    const { univerAPI } = createUniver({
      locale: LocaleType.ZH_CN,
      locales: {
        [LocaleType.ZH_CN]: {
          ...SheetsCoreZhCN,
          ...SheetsFindReplaceZhCN,
          ...SheetsFilterZhCN,
          ...SheetsSortZhCN,
          ...SheetsCondFmtZhCN,
          ...SheetsDataValidationZhCN,
          ...SheetsHyperLinkZhCN,
          ...SheetsNoteZhCN,
          ...SheetsDrawingZhCN,
          ...SheetsThreadCommentZhCN,
          ...SheetsTableZhCN,
        },
      },
      presets: [
        UniverSheetsCorePreset({ container: 'univer-app' }),
        UniverSheetsFindReplacePreset(),
        UniverSheetsFilterPreset(),
        UniverSheetsSortPreset(),
        UniverSheetsConditionalFormattingPreset(),
        UniverSheetsDataValidationPreset(),
        UniverSheetsHyperLinkPreset(),
        UniverSheetsNotePreset(),
        UniverSheetsDrawingPreset(),
        UniverSheetsThreadCommentPreset(),
        UniverSheetsTablePreset(),
      ],
    })
    univerAPIRef.current = univerAPI

    const workbook = univerAPI.createWorkbook({ name: '切割优化独立版 · M0' })
    const sheet = workbook.getActiveSheet()
    const urlParams = new URLSearchParams(window.location.search)

    if (!urlParams.has('layout') && sheet) {
      if (IS_DEV) {
        // 手动校验模式初始化：A:F 六列表头 + G1:G35 哨兵（粘贴只应覆盖 A:F，G 必须原样）
        const headers = ['型材编号', '型材名称', '切割长度', '型材数量', '切割角度', '型材颜色']
        headers.forEach((h, col) => sheet.getRange(0, col).setValue(h))
        sheet
          .getRange(0, 6, G_SENTINEL_ROWS, 1)
          .setValues(Array.from({ length: G_SENTINEL_ROWS }, () => [G_SENTINEL]))
      } else {
        // M0 样例工作簿：建空表 + 七列表头
        const headers = ['型材编号', '型材名称', '切割长度', '型材数量', '切割角度', '型材颜色', '优化模式']
        headers.forEach((h, col) => sheet.getRange(0, col).setValue(h))
      }
    }

    // POC 模式（M0_SMOKE=poc 时主进程追加 ?poc=1）：跑剪贴板保真 + find-replace 端到端
    if (urlParams.has('poc')) {
      void runPoc(univerAPI).then((result) => {
        document.title = 'POC_RESULT=' + JSON.stringify(briefResult(result))
      })
    } else if (urlParams.has('layout')) {
      // 三方对照模式（M0_SMOKE=layout 时 ?layout=1）：应用 LayoutModel → 读回快照
      void (async () => {
        try {
          const raw = (await window.api?.getLayout()) as
            | (Partial<LayoutModel> & { layout?: LayoutModel; error?: string })
            | undefined
          if (!raw || raw.error) throw new Error(raw?.error ?? 'getLayout 通道未返回数据')
          // 兼容两种回传：整个 result.json（取 .layout 字段）或裸 layout 对象
          const layout = (raw.layout ?? raw) as LayoutModel
          if (!layout.col_widths || !layout.merges || !layout.cells) {
            throw new Error('layout 数据字段缺失（col_widths/merges/cells）')
          }
          const target = univerAPI.getActiveSheet()
          if (!target) throw new Error('no active sheet')
          applyLayout(target.worksheet, layout)
          const { rows, cols } = layoutDims(layout)
          document.title = 'LAYOUT_RESULT=' + JSON.stringify(snapshotLayout(target.worksheet, rows, cols))
        } catch (e) {
          document.title = 'LAYOUT_RESULT=' + JSON.stringify({ error: e instanceof Error ? e.message : String(e) })
        }
      })()
    } else {
      // 基础自检标记 + 性能数据（M0_SMOKE 启动/内存实测用；无 | 后缀的旧格式仍兼容）
      const perf = (
        performance as unknown as { memory?: { usedJSHeapSize: number } }
      ).memory
      const payload = {
        mountMs: Math.round(performance.now()), // 渲染页面导航 → Univer 挂载完成
        jsHeapMB: perf
          ? Math.round((perf.usedJSHeapSize / 1048576) * 10) / 10
          : null,
      }
      document.title = 'M0_SMOKE_OK|' + JSON.stringify(payload)
    }

    return () => {
      // createUniver 实例在热更新/卸载时由 Univer 自行管理，M0 不做销毁
    }
  }, [])

  /** 手动校验：读回 A1:G50 → 裁剪 → 按"是否含表头"选 golden → 保真比对 */
  const handleVerify = () => {
    setVerifyError(null)
    setVerifyState(null)
    const target = univerAPIRef.current?.getActiveSheet()
    if (!target) {
      setVerifyError('未取到活动工作表')
      return
    }
    try {
      const raw = target.worksheet.getRange(0, 0, READ_ROWS, READ_COLS).getValues() as (unknown | null)[][]
      const trimmed = trimTrailingEmptyRows(raw, 6)
      if (trimmed.length === 0) {
        setVerifyError('A1 起没有任何内容——请先点击 A1 再 Ctrl+V 粘贴')
        return
      }
      const hasHeader = looksLikeHeader(trimmed[0] as unknown[])
      const firstCell = String(trimmed[0][0] ?? '').trim()
      if (!hasHeader && firstCell !== EXPECTED_WITH_G[1]?.[0]) {
        setVerifyError(
          `首行既不是表头也不是数据（首格="${firstCell}"）——请从 Excel 选 A1:F35（含表头）复制，或从 SketchUp 复制后点 A1 粘贴`
        )
        return
      }
      const expected = hasHeader ? EXPECTED_WITH_G : EXPECTED_WITH_G.slice(1)
      setVerifyState({ report: checkPasteFidelity(trimmed, expected, G_SENTINEL), hasHeader })
    } catch (e) {
      setVerifyError(e instanceof Error ? e.message : String(e))
    }
  }

  return (
    <div className="app-shell">
      <header className="app-bar">
        <span className="app-title">切割优化独立版</span>
        <span className="app-meta">M0 · Univer 全量装载(OSS) · v{version}</span>
      </header>
      {IS_DEV && (
        <aside className="poc-panel">
          <div className="poc-steps">
            <b>真机粘贴补验</b>：① Excel 打开 可变模式样本数据.xlsx，选 <code>A1:F35</code>（含表头）Ctrl+C；
            ② 回到本窗口，点单元格 <code>A1</code>，Ctrl+V；③ 点「开始校验」。
            （从 SketchUp 复制则不带表头，校验会自动按数据行比对）
          </div>
          <button className="poc-btn" onClick={handleVerify}>开始校验</button>
          {verifyError && <div className="poc-err">⚠ {verifyError}</div>}
          {verifyState && (
            <div className={verifyState.report.pass ? 'poc-ok' : 'poc-bad'}>
              {verifyState.report.pass ? '✅ 真机粘贴保真通过' : '❌ 保真失败'}
              <span>
                {' '}· {verifyState.hasHeader ? '含表头' : '无表头(数据行比对)'} · 行数 {verifyState.report.rowCount.actual}/{verifyState.report.rowCount.expected} · 列数 {verifyState.report.colCount.actual}/{verifyState.report.colCount.expected} · G哨兵 {verifyState.report.sentinel.ok ? '完好' : '被覆盖!'} · 差异 {verifyState.report.cellDiffs.length} 格
              </span>
              {verifyState.report.cellDiffs.slice(0, 8).map((d) => (
                <div key={`${d.row}-${d.col}`} className="poc-diff">
                  R{d.row + 1}C{d.col + 1}: 期望「{String(d.expected)}」 实际「{String(d.actual)}」
                </div>
              ))}
            </div>
          )}
        </aside>
      )}
      <main ref={hostRef} className="grid-host" />
    </div>
  )
}
