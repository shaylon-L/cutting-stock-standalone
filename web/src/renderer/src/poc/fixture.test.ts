import { describe, it, expect } from 'vitest'
import { SU_TSV, EXPECTED_A_F, EXPECTED_WITH_G, G_SENTINEL } from './fixture'

describe('fixture: 真实样本 TSV', () => {
  it('SU_TSV 含表头共 35 行', () => {
    expect(SU_TSV.trim().split('\n').length).toBe(35)
  })

  it('每行恰 6 列', () => {
    const rows = SU_TSV.trim().split('\n')
    rows.forEach((r, i) => expect(r.split('\t').length, `row ${i}`).toBe(6))
  })

  it('角度含真实 .0 变体', () => {
    expect(SU_TSV).toContain('90.0-180_90.0')
    expect(SU_TSV).toContain('135-180_45')
  })

  it('EXPECTED_A_F 与 TSV 逐行一致', () => {
    const rows = SU_TSV.trim().split('\n').map((line) => line.split('\t'))
    expect(EXPECTED_A_F).toEqual(rows)
  })

  it('EXPECTED_WITH_G 每行 7 列且 G 列为哨兵', () => {
    expect(EXPECTED_WITH_G.length).toBe(35)
    EXPECTED_WITH_G.forEach((row) => expect(row.length).toBe(7))
    EXPECTED_WITH_G.forEach((row) => expect(row[6]).toBe(G_SENTINEL))
  })
})
