/**
 * 手动粘贴校验辅助：真实 Ctrl+V 场景下读回网格的前置处理。
 * 与 checkPasteFidelity（见 fidelity.ts）配合使用。
 */
import { HEADER } from './fixture'

/** 判断一行是否为六列表头：至少 6 列且前 6 列逐格一致（第 7 列是 G 哨兵区，不参与判断） */
export function looksLikeHeader(row: unknown[]): boolean {
  if (!Array.isArray(row) || row.length < 6) return false
  return row.slice(0, 6).every((cell, i) => String(cell ?? '') === HEADER[i])
}

/**
 * 裁掉尾部全空行（中间空行保留，保真对比要看见它）。
 * colsToCheck：只检查前 N 列（G 列哨兵不是数据，尾行只有哨兵时也应裁掉）。
 */
export function trimTrailingEmptyRows(
  raw: (unknown | null)[][],
  colsToCheck = Number.POSITIVE_INFINITY
): (unknown | null)[][] {
  let end = raw.length
  while (end > 0) {
    const row = raw[end - 1]
    const limit = Math.min(row.length, colsToCheck)
    const isEmpty = row.slice(0, limit).every((cell) => cell === null || cell === undefined || cell === '')
    if (!isEmpty) break
    end--
  }
  return raw.slice(0, end)
}
