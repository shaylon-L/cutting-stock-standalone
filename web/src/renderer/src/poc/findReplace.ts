/**
 * find-replace golden 纯函数：模拟 Univer replaceAllWithAsync 的"部分文本批量替换"语义。
 * 端到端真实替换的结果将与此 golden 比对。
 */

export function countSubstring(haystack: string, needle: string): number {
  if (needle === '') return 0
  let count = 0
  let pos = haystack.indexOf(needle)
  while (pos !== -1) {
    count++
    pos = haystack.indexOf(needle, pos + needle.length)
  }
  return count
}

export function expectedReplace(rows: string[][], from: string, to: string): string[][] {
  return rows.map((row) => row.map((cell) => cell.split(from).join(to)))
}
