import { describe, it, expect } from 'vitest'
import { EXPECTED_A_F } from './fixture'
import { expectedReplace, countSubstring } from './findReplace'

describe('findReplace golden（部分文本批量替换）', () => {
  const FROM = '90.0'
  const TO = '90'

  it('替换后 90.0-180_90.0 → 90-180_90', () => {
    const result = expectedReplace(EXPECTED_A_F, FROM, TO)
    expect(result[3][4]).toBe('90-180_90') // 第 2 行数据（含表头 index 3 是第 3 行）
  })

  it('替换后 90.0-180_135 → 90-180_135', () => {
    const result = expectedReplace(EXPECTED_A_F, FROM, TO)
    expect(result[1][4]).toBe('90-180_135')
  })

  it('135-180_45 不受影响', () => {
    const result = expectedReplace(EXPECTED_A_F, FROM, TO)
    expect(result[18][4]).toBe('135-180_45')
  })

  it('替换后样本中不再含 90.0', () => {
    const result = expectedReplace(EXPECTED_A_F, FROM, TO)
    const flat = result.flat().join('\n')
    expect(flat).not.toContain('90.0')
  })

  it('替换计数与 countSubstring 一致', () => {
    const result = expectedReplace(EXPECTED_A_F, FROM, TO)
    const before = countSubstring(EXPECTED_A_F.flat().join('\n'), FROM)
    const after = countSubstring(result.flat().join('\n'), FROM)
    expect(before).toBeGreaterThan(0)
    expect(after).toBe(0)
  })

  it('countSubstring 基础语义', () => {
    expect(countSubstring('90.0-180_90.0', '90.0')).toBe(2)
    expect(countSubstring('135-180_45', '90.0')).toBe(0)
  })
})
