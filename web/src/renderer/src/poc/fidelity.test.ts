import { describe, it, expect } from 'vitest'
import { EXPECTED_A_F, EXPECTED_WITH_G, G_SENTINEL } from './fixture'
import { checkPasteFidelity } from './fidelity'

// 模拟 Univer getValues() 的空格返回 null
function asUniverValues(rows: unknown[][]): (unknown | null)[][] {
  return rows.map((row) => row.map((v) => (v === '' ? null : v)))
}

describe('checkPasteFidelity', () => {
  it('正确粘贴（含 G 哨兵）→ pass', () => {
    const report = checkPasteFidelity(asUniverValues(EXPECTED_WITH_G), EXPECTED_WITH_G, G_SENTINEL)
    expect(report.pass).toBe(true)
    expect(report.cellDiffs).toEqual([])
    expect(report.sentinel.ok).toBe(true)
  })

  it('丢列（每行只剩 5 列）→ colCount 不通过', () => {
    const lost = EXPECTED_WITH_G.map((row) => row.slice(0, 5))
    const report = checkPasteFidelity(asUniverValues(lost), EXPECTED_WITH_G, G_SENTINEL)
    expect(report.colCount.ok).toBe(false)
    expect(report.pass).toBe(false)
  })

  it('G 哨兵被覆盖 → sentinel 不通过', () => {
    const overwritten = EXPECTED_WITH_G.map((row) => [...row])
    overwritten[0][6] = '规格选型'
    const report = checkPasteFidelity(asUniverValues(overwritten), EXPECTED_WITH_G, G_SENTINEL)
    expect(report.sentinel.ok).toBe(false)
    expect(report.pass).toBe(false)
  })

  it('角度被吞（.0 丢失）→ cellDiffs 精确报出位置', () => {
    const swallowed = EXPECTED_WITH_G.map((row) => [...row])
    swallowed[1][4] = '90-180_135'
    const report = checkPasteFidelity(asUniverValues(swallowed), EXPECTED_WITH_G, G_SENTINEL)
    expect(report.cellDiffs).toEqual([{ row: 1, col: 4, actual: '90-180_135', expected: '90.0-180_135' }])
    expect(report.pass).toBe(false)
  })

  it('数值被转成数字类型 → 归一后仍保真', () => {
    const numeric: unknown[][] = EXPECTED_WITH_G.map((row) => [...row])
    numeric[1][2] = 4625 // Univer 可能把 "4625" 解析为数字
    const report = checkPasteFidelity(asUniverValues(numeric), EXPECTED_WITH_G, G_SENTINEL)
    expect(report.pass).toBe(true)
  })

  it('行数不符（少一行）→ rowCount 不通过', () => {
    const short = EXPECTED_WITH_G.slice(0, 34)
    const report = checkPasteFidelity(asUniverValues(short), EXPECTED_WITH_G, G_SENTINEL)
    expect(report.rowCount.ok).toBe(false)
    expect(report.pass).toBe(false)
  })
})
