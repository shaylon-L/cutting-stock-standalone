/**
 * 保真校验纯函数：比较粘贴实际读回值与 golden 期望值。
 * "无损" = 行数、列数、G 列哨兵、A:F 逐格内容全部一致（null→''、非字符串→String 归一后比较）。
 */

export interface CellDiff {
  row: number
  col: number
  actual: unknown
  expected: unknown
}

export interface FidelityReport {
  pass: boolean
  rowCount: { actual: number; expected: number; ok: boolean }
  colCount: { actual: number; expected: number; ok: boolean }
  sentinel: { actual: unknown; expected: string; ok: boolean }
  cellDiffs: CellDiff[]
}

function normalize(v: unknown): string {
  if (v === null || v === undefined) return ''
  if (typeof v === 'string') return v
  return String(v)
}

export function checkPasteFidelity(
  actual: (unknown | null)[][],
  expected: unknown[][],
  sentinel: string
): FidelityReport {
  const actualRows = actual.length
  const expectedRows = expected.length
  const rowCount = { actual: actualRows, expected: expectedRows, ok: actualRows === expectedRows }

  const actualCols = actualRows > 0 ? actual[0].length : 0
  const expectedCols = expectedRows > 0 ? expected[0].length : 0
  const colCount = { actual: actualCols, expected: expectedCols, ok: actualCols === expectedCols }

  const sentinelActual = actualRows > 0 ? actual[0][6] : undefined
  const sentinelResult = {
    actual: sentinelActual,
    expected: sentinel,
    ok: sentinelActual === sentinel,
  }

  const cellDiffs: CellDiff[] = []
  const rowLimit = Math.min(actualRows, expectedRows)
  const colLimit = Math.min(actualCols, 6) // A:F 六列参与逐格比对
  for (let r = 0; r < rowLimit; r++) {
    for (let c = 0; c < colLimit; c++) {
      const a = normalize(actual[r][c])
      const e = normalize(expected[r][c])
      if (a !== e) cellDiffs.push({ row: r, col: c, actual: a, expected: e })
    }
  }

  return {
    pass: rowCount.ok && colCount.ok && sentinelResult.ok && cellDiffs.length === 0,
    rowCount,
    colCount,
    sentinel: sentinelResult,
    cellDiffs,
  }
}
