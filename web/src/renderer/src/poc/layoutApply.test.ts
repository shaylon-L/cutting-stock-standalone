/**
 * layoutApply 纯函数测试：A1 记法转换、Excel 单位→px、cells→网格。
 * 应用/读回部分依赖 Univer 实例，由 M0_SMOKE=layout 端到端验证。
 */
import { describe, expect, it } from 'vitest'
import { a1ToRC, colName, colCharsToPx, gridFromCells, rowPtToPx, type LayoutCell } from './layoutApply'

describe('colName / a1ToRC', () => {
  it('列号转字母', () => {
    expect(colName(1)).toBe('A')
    expect(colName(8)).toBe('H')
    expect(colName(27)).toBe('AA')
  })

  it('A1 记法转 0 基行列范围', () => {
    expect(a1ToRC('A1:H1')).toEqual({ r0: 0, c0: 0, r1: 0, c1: 7 })
    expect(a1ToRC('B2:D2')).toEqual({ r0: 1, c0: 1, r1: 1, c1: 3 })
  })
})

describe('单位换算', () => {
  it('Excel 列宽字符 → px（width*7+5）', () => {
    expect(colCharsToPx(8)).toBe(61)
    expect(colCharsToPx(18)).toBe(131)
  })

  it('行高点 → px（*96/72，四舍五入取整）', () => {
    expect(rowPtToPx(46)).toBe(61)
    expect(rowPtToPx(26)).toBe(35)
  })
})

describe('gridFromCells', () => {
  const cells: LayoutCell[] = [
    { r: 1, c: 1, f: [20, true], a: 'center', v: '优化下料表' },
    { r: 2, c: 2, f: [16, true], a: 'left', i: 1, v: '立柱' }
  ]

  it('按 1 基坐标填入 0 基网格，空位为空串', () => {
    const grid = gridFromCells(cells, 3, 4)
    expect(grid.length).toBe(3)
    expect(grid[0].length).toBe(4)
    expect(grid[0][0]).toBe('优化下料表')
    expect(grid[1][1]).toBe('立柱')
    expect(grid[0][3]).toBe('')
    expect(grid[2][2]).toBe('')
  })

  it('无值的样式格为空串', () => {
    const grid = gridFromCells([{ r: 1, c: 3, f: [14, false], a: 'center' }], 1, 4)
    expect(grid[0][2]).toBe('')
  })
})
