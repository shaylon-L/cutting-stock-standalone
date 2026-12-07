/**
 * 手动粘贴校验的辅助纯函数：真实 Ctrl+V 后读回的网格要先裁剪尾部空行、
 * 识别是否含表头行（决定与哪份 golden 比对），再交给 checkPasteFidelity。
 */
import { describe, expect, it } from 'vitest'
import { HEADER } from './fixture'
import { looksLikeHeader, trimTrailingEmptyRows } from './manualCheck'

describe('trimTrailingEmptyRows', () => {
  it('裁掉尾部全空行', () => {
    const raw = [['a', 'b'], ['c', 'd'], [null, null], ['', null]]
    expect(trimTrailingEmptyRows(raw)).toEqual([
      ['a', 'b'],
      ['c', 'd'],
    ])
  })

  it('中间的空行保留（保真对比要看见它）', () => {
    const raw = [['a'], [null], ['b']]
    expect(trimTrailingEmptyRows(raw)).toEqual([['a'], [null], ['b']])
  })

  it('全空网格裁成空数组', () => {
    expect(trimTrailingEmptyRows([[null, ''], ['', null]])).toEqual([])
  })

  it('colsToCheck=6：尾行只有 G 列哨兵 → 视为空行裁掉', () => {
    const raw = [['a', 'b'], [null, null, null, null, null, null, '__KEEP__']]
    expect(trimTrailingEmptyRows(raw, 6)).toEqual([['a', 'b']])
  })

  it('colsToCheck=6：尾行 A:F 有数据 → 保留', () => {
    const raw = [['a', 'b'], [null, null, null, null, null, 'x', '__KEEP__']]
    expect(trimTrailingEmptyRows(raw, 6)).toEqual([
      ['a', 'b'],
      [null, null, null, null, null, 'x', '__KEEP__'],
    ])
  })
})

describe('looksLikeHeader', () => {
  it('与六列表头逐格一致 → true', () => {
    expect(looksLikeHeader([...HEADER])).toBe(true)
  })

  it('7 列读回（A:G 含哨兵列）前 6 列匹配 → true', () => {
    expect(looksLikeHeader([...HEADER, '__KEEP__'])).toBe(true)
  })

  it('数据行（编号开头）→ false', () => {
    expect(looksLikeHeader(['120X120X3.0-方管', '120X120X3.0-方管', '4625', '1', '90.0-180_135', '灰色'])).toBe(false)
  })

  it('空行 → false', () => {
    expect(looksLikeHeader([null, null, null, null, null, null])).toBe(false)
  })

  it('表头缺列（<6 列）→ false（用户漏复制列，要显式报错而不是错位比对）', () => {
    expect(looksLikeHeader(['型材编号', '型材名称', '切割长度'])).toBe(false)
  })

  it('前 6 列匹配但第 7 列有杂值 → true（第 7 列是哨兵区，不参与表头判断）', () => {
    expect(looksLikeHeader([...HEADER, '优化模式'])).toBe(true)
  })
})
