/**
 * LayoutModel 三方对照 · Univer 通道：
 * 把内核 result.json 的 layout 字段（版式中间模型）应用到 Univer 并读回快照。
 * 纯函数（A1 转换/单位换算/网格构建）可单测；应用与读回由 M0_SMOKE=layout 端到端验证。
 */

// ===== 版式中间模型（与内核 result.json layout 字段同构） =====
export interface LayoutCell {
  r: number // 1 基行
  c: number // 1 基列
  f: [number, boolean] // [字号, 加粗]
  a: string // 水平对齐 left|center|right
  v?: string // 值
  fmt?: string // 数字格式（'@'=文本）
  i?: number // 斜体
  w?: boolean // 自动换行
}

export interface LayoutModel {
  col_widths: Record<string, number> // {'A':18,...} Excel 字符单位
  row_heights: [number, number][] // [行(1基), 磅]
  merges: string[] // 'A1:H1'
  cells: LayoutCell[]
}

// ===== 纯函数 =====

/** 1 基列号 → 字母（1→A, 27→AA） */
export function colName(n: number): string {
  let s = ''
  let x = n
  while (x > 0) {
    s = String.fromCharCode(65 + ((x - 1) % 26)) + s
    x = Math.floor((x - 1) / 26)
  }
  return s
}

/** A1 记法范围 → 0 基行列边界 */
export function a1ToRC(a1: string): { r0: number; c0: number; r1: number; c1: number } {
  const [start, end] = a1.split(':')
  const parse = (ref: string): { r: number; c: number } => {
    const m = /^([A-Z]+)(\d+)$/.exec(ref)
    if (!m) throw new Error(`bad A1 ref: ${ref}`)
    let c = 0
    for (const ch of m[1]) c = c * 26 + (ch.charCodeAt(0) - 64)
    return { r: parseInt(m[2], 10) - 1, c: c - 1 }
  }
  const a = parse(start)
  const b = parse(end)
  return { r0: a.r, c0: a.c, r1: b.r, c1: b.c }
}

/** Excel 列宽（字符）→ px（Calibri 11 近似 width*7+5） */
export function colCharsToPx(chars: number): number {
  return Math.round(chars * 7 + 5)
}

/** 行高（磅）→ px（96/72） */
export function rowPtToPx(pt: number): number {
  return Math.round((pt * 96) / 72)
}

/** cells → 0 基值网格（无值样式格为空串） */
export function gridFromCells(cells: LayoutCell[], rows: number, cols: number): string[][] {
  const grid: string[][] = Array.from({ length: rows }, () => Array.from({ length: cols }, () => ''))
  for (const cell of cells) {
    if (cell.v !== undefined && cell.v !== null) grid[cell.r - 1][cell.c - 1] = String(cell.v)
  }
  return grid
}

// ===== Univer 窄接口（结构兼容 FWorksheet/FRange） =====

interface LayoutRange {
  setValues(values: unknown[][]): unknown
  merge(options?: { isForceMerge?: boolean }): unknown
  getValues(): (unknown | null)[][]
  getRow(): number
  getColumn(): number
  getWidth(): number
  getHeight(): number
  setFontWeight(weight: string): unknown
  setHorizontalAlignment(align: string): unknown
  setWrap(wrap: boolean): unknown
}

interface LayoutWorksheet {
  getRange(row: number, col: number, numRows: number, numCols: number): LayoutRange
  getRange(a1: string): LayoutRange
  setColumnWidths(startColumn: number, numColumns: number, width: number): unknown
  setRowHeightsForced(startRow: number, numRows: number, height: number): unknown
  getColumnWidth(columnPosition: number): number
  getRowHeight(rowPosition: number): number
  getMergeData(): LayoutRange[]
}

export interface LayoutSnapshot {
  dims: { rows: number; cols: number }
  values: string[][]
  merges: string[]
  colWidthsPx: number[]
  rowHeightsPx: number[]
  error?: string
}

// Facade 怪约定：右对齐须传 'normal'（见 f-range.d.ts："normal (right alignment)"）
const ALIGN_MAP: Record<string, string> = { left: 'left', center: 'center', right: 'normal' }

/** 版式网格尺寸：行=行高/单元格最大行，列=col_widths 数量 */
export function layoutDims(layout: LayoutModel): { rows: number; cols: number } {
  const cols = Object.keys(layout.col_widths).length
  const rows = Math.max(
    layout.row_heights.reduce((m, [r]) => Math.max(m, r), 0),
    layout.cells.reduce((m, c) => Math.max(m, c.r), 0)
  )
  return { rows, cols }
}

/** 把 LayoutModel 应用到 Univer 工作表（unknown 入参 + 内部窄化，与 runPoc 同策略） */
export function applyLayout(sheetLike: unknown, layout: LayoutModel): void {
  const sheet = sheetLike as LayoutWorksheet
  const { rows, cols } = layoutDims(layout)
  const grid = gridFromCells(layout.cells, rows, cols)
  sheet.getRange(0, 0, rows, cols).setValues(grid)

  for (const merge of layout.merges) sheet.getRange(merge).merge()

  for (const [colNameKey, widthChars] of Object.entries(layout.col_widths)) {
    sheet.setColumnWidths(colNameKey.charCodeAt(0) - 65, 1, colCharsToPx(widthChars))
  }
  for (const [row, pt] of layout.row_heights) {
    sheet.setRowHeightsForced(row - 1, 1, rowPtToPx(pt))
  }

  for (const cell of layout.cells) {
    const range = sheet.getRange(cell.r - 1, cell.c - 1, 1, 1)
    range.setFontWeight(cell.f[1] ? 'bold' : 'normal')
    const align = ALIGN_MAP[cell.a]
    if (align) range.setHorizontalAlignment(align)
    if (cell.w) range.setWrap(true)
  }
}

/** 从 Univer 读回版式快照（供与 xlsx/HTML 通道比对） */
export function snapshotLayout(sheetLike: unknown, rows: number, cols: number): LayoutSnapshot {
  const sheet = sheetLike as LayoutWorksheet
  const values = (sheet.getRange(0, 0, rows, cols).getValues() as unknown[][]).map((row) =>
    row.map((v) => (v === null || v === undefined ? '' : String(v)))
  )
  const merges = sheet
    .getMergeData()
    .map((rg) => {
      const r0 = rg.getRow()
      const c0 = rg.getColumn()
      return `${colName(c0 + 1)}${r0 + 1}:${colName(c0 + rg.getWidth())}${r0 + rg.getHeight()}`
    })
    .sort()
  return {
    dims: { rows, cols },
    values,
    merges,
    colWidthsPx: Array.from({ length: cols }, (_, i) => sheet.getColumnWidth(i)),
    rowHeightsPx: Array.from({ length: rows }, (_, i) => sheet.getRowHeight(i))
  }
}
