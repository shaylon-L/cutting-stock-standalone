# 实施计划：M0 · Univer 剪贴板保真 + find-replace POC

> 对应规格：`docs/superpowers/specs/2026-12-06-m0-univer-paste-fidelity-poc-design.md`（commit `d638271`）
> 日期：2026-12-06
> 纪律：RED → GREEN → REFACTOR → 每任务提交；每个任务 2–5 分钟可完成
> 工作目录：`E:/下料二创/cutting_stock_standalone/web`（除注明外）

## 已确认的 API（来自 node_modules 真实 d.ts，勿改签名）

- `univerAPI.getActiveSheet()` → `{ getRange, ... } | {}`；`univerAPI.getActiveWorkbook()` → `FWorkbook | null`
- `sheet.getRange('A1:G35')` → `FRange`；`sheet.getRange(row, col, numRows, numCols)` → `FRange`
- `fRange.getValues()` → `Nullable<CellValue>[][]`（空格为 `null`）；`fRange.getRawValues()` 同类
- `fRange.setValues(CellValue[][])` → `FRange`（批量写二维数组）
- `await univerAPI.createTextFinderAsync(text)` → `FTextFinder | null`
- `textFinder.findAll()` → `FRange[]`；`await textFinder.replaceAllWithAsync(replaceText)` → `number`（替换计数）
- `univerAPI.createWorkbook({ name })` 已在用；当前 App.tsx 建表名 `切割优化独立版 · M0`，表头 A:G 七列已写入。

## 全局约定

- POC 只在 `M0_SMOKE=1`（或 `?poc=1`）时激活，正式界面不受影响。
- 端到端结果写入 `document.title`，主进程轮询解析；title 有长度限制，压缩字段名。
- 真实样本文件 `可变模式样本数据.xlsx` **只读**，绝不改动原文件；TSV 内容内嵌在 fixture 常量里。

---

## 任务 1：建 POC 目录 + 真实样本 TSV fixture（RED 先写测试）

- 文件路径：`web/src/renderer/src/poc/fixture.ts`、`web/src/renderer/src/poc/fixture.test.ts`
- 要做的：
  1. 新建目录 `web/src/renderer/src/poc/`。
  2. 在 `fixture.ts` 导出：
     - `SU_TSV`：模板字符串，内容为真实样本 34 行 + 表头，制表符分隔，A:F 六列。数值列（长度/数量）以纯文本形式写（如 `4625`、`849.14`、`3`、`20`），角度列保留原样 `.0` 变体。第 7 列不写（TSV 只到 F）。
     - `HEADER`：`['型材编号','型材名称','切割长度','型材数量','切割角度','型材颜色']`
     - `EXPECTED_A_F`：34 行 × 6 列的 `string[][]`，由 `SU_TSV` 逐行 `split('\t')` 得到（golden 即 TSV 本身，避免二次手写误差）。
     - `G_SENTINEL = '__KEEP__'`
     - `EXPECTED_WITH_G`：`EXPECTED_A_F` 每行追加 `G_SENTINEL`（第 1 行是表头，G1 也置哨兵，用于验证表头行 G 不被覆盖）。
  3. 先写 `fixture.test.ts`（RED）：
     - `it('SU_TSV 含表头共 35 行')`：断言 `SU_TSV.trim().split('\n').length === 35`
     - `it('每行恰 6 列')`：断言每行 `split('\t').length === 6`
     - `it('角度含真实 .0 变体')`：断言 `SU_TSV` 含 `90.0-180_90.0` 与 `135-180_45`
  4. 运行RED：`cd web && npx vitest run src/renderer/src/poc/fixture.test.ts` —— 先确认测试因文件缺失/断言失败而红。
  5. 实现 `fixture.ts` 使测试绿，提交。
- 验证：`npx vitest run src/renderer/src/poc/fixture.test.ts` 全绿；`wc` 确认 SU_TSV 35 行。

### 真实样本 34 行数据（粘贴进 fixture 的 SU_TSV，制表符分隔）

```
型材编号	型材名称	切割长度	型材数量	切割角度	型材颜色
120X120X3.0-方管	120X120X3.0-方管	4625	1	90.0-180_135	灰色
120X120X3.0-方管	120X120X3.0-方管	4625	1	90.0-180_90.0	灰色
120X120X3.0-方管	120X120X3.0-方管	2400	3	90.0-180_90.0	灰色
120X120X3.0-方管	120X120X3.0-方管	5020	1	90.0-180_90.0	灰色
120X120X3.0-方管	120X120X3.0-方管	2200	3	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	1300	1	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	853	20	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	800	2	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	3574	1	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	740	5	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	5020	8	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	5496	1	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	3890	1	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	5820	1	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	841	20	90.0-180_90.0	灰色
120罗马水槽	120罗马水槽	6000	1	90.0-180_90.0	灰色
120罗马水槽	120罗马水槽	3250	1	90.0-180_90.0	灰色
盖板	盖板	849.14	35	135-180_45	灰色
盖板	盖板	861.14	45	135-180_45	灰色
盖板	盖板	964.14	71	135-180_45	灰色
盖板	盖板	964.14	29	135-180_135	灰色
盖板	盖板	849.14	17	135-180_135	灰色
盖板	盖板	861.14	5	135-180_135	灰色
盖板	盖板	748.14	3	135-180_45	灰色
盖板	盖板	407.14	2	135-180_45	灰色
盖板	盖板	748.14	1	135-180_135	灰色
盖板	盖板	2400	12	90.0-180_90.0	灰色
盖板	盖板	6000	2	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	1230	3	90.0-180_90.0	灰色
120x60 3.0竖	120x60 3.0竖	3550	2	135-180_135	灰色
120x60 3.0竖	120x60 3.0竖	1350	2	135-180_135	灰色
盖板	盖板	1238.14	4	135-180_135	灰色
盖板	盖板	820.64	8	135-180_45	灰色
盖板	盖板	1238.14	4	135-180_45	灰色
```

---

## 任务 2：实现 fidelity 纯函数（RED）

- 文件路径：`web/src/renderer/src/poc/fidelity.ts`、`web/src/renderer/src/poc/fidelity.test.ts`
- 类型：
  ```ts
  export interface FidelityReport {
    pass: boolean
    rowCount: { actual: number; expected: number; ok: boolean }
    colCount: { actual: number; expected: number; ok: boolean }
    sentinel: { actual: unknown; expected: string; ok: boolean }
    cellDiffs: Array<{ row: number; col: number; actual: unknown; expected: unknown }>
  }
  export function checkPasteFidelity(
    actual: Nullable<unknown>[][],
    expected: unknown[][],
    sentinel: string
  ): FidelityReport
  ```
- 规则：
  - `actual` 为 `getValues()` 结果（空格 `null`），先逐格把 `null→''`、非字符串→`String(v)` 归一后比较。
  - `rowCount.ok`、`colCount.ok` 按 `actual.length`/`actual[0].length` 对 `expected`。
  - `sentinel.ok = actual[0]?.[6] === sentinel`（G1 哨兵）。
  - `cellDiffs` 收集 A:F 六列所有不等格（列 0–5）。
  - `pass = rowCount.ok && colCount.ok && sentinel.ok && cellDiffs.length === 0`。
- RED 测试（`fidelity.test.ts`，先写先跑红）：
  - 正确粘贴：`actual = EXPECTED_WITH_G` → `pass === true`
  - 丢列：删掉每行第 6 列 → `colCount.ok === false`
  - G 哨兵被覆盖：`actual[0][6] = 'X'` → `sentinel.ok === false`
  - 角度被吞：`actual[1][4] = '90-180_90'` → `cellDiffs` 含 `{row:1,col:4}`
- 提交。
- 验证：`npx vitest run src/renderer/src/poc/fidelity.test.ts` 全绿。

## 任务 3：find-replace 逻辑层 golden（RED）

- 文件路径：`web/src/renderer/src/poc/findReplace.ts`、`web/src/renderer/src/poc/findReplace.test.ts`
- 要做的：纯函数 `expectedReplace(rows: string[][], from: string, to: string): string[][]`，逐格字符串替换（模拟 `replaceAllWithAsync` 的部分文本替换语义）。
- 选真实案例：把角度列里的 `90.0-180_90.0` 中的 `90.0` 全部替换为 `90`（对应"部分文本批量替换"，小刘0523 案例）。
- RED 测试：对 `EXPECTED_A_F` 断言替换后所有 `90.0-180_90.0` → `90-180_90`，且 `90.0-180_135` → `90-180_135`。
- 验证：`npx vitest run src/renderer/src/poc/findReplace.test.ts` 全绿。

## 任务 4：端到端 POC 模块（WRITE，最后实现，因依赖真实 GUI）

- 文件路径：`web/src/renderer/src/poc/runPoc.ts`
- 要做的：导出 `async function runPoc(univerAPI): Promise<PocResult>`：
  1. `const sheet = univerAPI.getActiveSheet()`；`const range = sheet.getRange(0, 0, 35, 7)`
  2. 写 G 列哨兵：先 `sheet.getRange('G1').setValue(G_SENTINEL)`
  3. **真实粘贴路径（首选）**：
     - `await navigator.clipboard.writeText(SU_TSV)`
     - `sheet.getRange('A1').set_active?` —— 用 `univerAPI` 的 `setActiveRange`：`sheet.setActiveRange?.(sheet.getRange('A1'))`（若 API 不存在则跳过，记录）
     - 用 `document.execCommand('paste')` 不可靠；改为派发 `ClipboardEvent('paste', { clipboardData })` 到 Univer 的 canvas 容器 `document.getElementById('univer-app')`，带 `clipboardData.getData = () => SU_TSV`。
     - 等待 300ms 让 Univer 处理粘贴。
  4. 读回 `const actual = range.getValues() as unknown[][]`
  5. `const fidelity = checkPasteFidelity(actual, EXPECTED_WITH_G, G_SENTINEL)`
  6. find-replace 端到端：
     - `const tf = await univerAPI.createTextFinderAsync('90.0')`
     - `const before = tf?.findAll().length ?? 0`
     - `const replaced = await tf?.replaceAllWithAsync('90') ?? 0`
     - `const afterFind = await univerAPI.createTextFinderAsync('90.0')`
     - `const after = afterFind?.findAll().length ?? 0`
     - `const findReplace = { before, replaced, after, pass: replaced > 0 && after === 0 }`
  7. 返回 `{ path: 'clipboard', fidelity, findReplace }`。
  8. **降级路径**（若步骤 3 抛错或 `navigator.clipboard` 不可用）：改用 `range.setValues(EXPECTED_WITH_G)` 写入，读回验证，返回 `path: 'api-fallback'`；`findReplace` 同上。
- 注意：`runPoc` 里不得吞异常，用 try/catch 把错误写进 `PocResult.error`。
- 验证：typecheck 通过（下一步任务 5 统一验）。

## 任务 5：接 App.tsx + main/index.ts 自检回传

- 文件路径：`web/src/renderer/src/App.tsx`、`web/electron/main/index.ts`
- 要做的：
  1. App.tsx：`useEffect` 里，在建工作簿+写表头后，若 `new URLSearchParams(location.search).has('poc') || document.title === 'M0_SMOKE_POC'`，调用 `runPoc(univerAPI)`，把结果 JSON.stringify 写 `document.title = 'POC_RESULT=' + json`（压缩：自定义 replacer 只留必要字段；若超 2000 字符，分批或只留 `fidelity.pass/findReplace.pass/path/error`）。
  2. App.tsx 保留原 `document.title = 'M0_SMOKE_OK'` 作为非 POC 路径。
  3. main/index.ts：M0_SMOKE 轮询里，title 以 `POC_RESULT=` 开头时，解析 JSON 作为 result 的一部分（`pocResult` 字段），仍 `app.exit(0/1)`（依据 pass）。
  4. 原本 `M0_SMOKE=1` 会触发 POC 路径还是基础路径？约定：`M0_SMOKE=1` 跑基础装载；`M0_SMOKE=poc` 跑 POC（主进程设 `document.title='M0_SMOKE_POC'` 或注入 URL 参数）。用最简单：App.tsx 检测 `window.location.search.includes('poc=1')`，主进程在 POC 模式 loadURL 时追加 `?poc=1`。
- 验证：`npm run typecheck` 全绿；`npm run build` 成功。

## 任务 6：端到端冒烟 + 台账更新

- 要做的：
  1. 构建：`npm run build`
  2. POC 冒烟（POC 模式，清沙箱坑）：
     ```bash
     cd web
     env -u ELECTRON_RUN_AS_NODE M0_SMOKE=poc timeout 90 ./node_modules/electron/dist/electron.exe --no-sandbox --disable-gpu --in-process-gpu --user-data-dir="E:/下料二创/cutting_stock_standalone/web/.smoke-poc" . 2>&1 | grep -E "M0_SMOKE_RESULT"
     ```
     （主进程在 `M0_SMOKE=poc` 时把 `?poc=1` 追加到 loadFile/loadURL）
  3. 记录结果 JSON：`path`、`fidelity.pass`、`findReplace.pass`、`error`。
  4. 若 `path==='api-fallback'`，在台账 §1.1 M0 记"待真机补验"。
  5. 清理 `.smoke-poc` 目录。
  6. 更新台账 §1.1：find-replace 实测、剪贴板保真两项状态；更新规格顶部状态为"POC 已完成/部分完成"。
- 验证：冒烟输出含 `M0_SMOKE_RESULT` 且 JSON 可解析；typecheck + build + `npm test` 全绿。

---

## 完成标准（Definition of Done）

- [ ] `npm test` 全绿（fixture / fidelity / findReplace 三组测试）
- [ ] `npm run typecheck` 全绿
- [ ] `npm run build` 成功
- [ ] 端到端冒烟输出 `M0_SMOKE_RESULT` 可解析，`fidelity.pass` 与 `findReplace.pass` 明确
- [ ] 若降级 `api-fallback`，台账标注"待真机补验"（不算完整通过）
- [ ] 真实样本 `可变模式样本数据.xlsx` 未被改动
- [ ] 台账 M0 进度已更新

## 风险与注意

- `navigator.clipboard.writeText` 在 Electron 需剪贴板权限 + 用户手势；若无权限会抛错 → 走降级路径。
- 派发 `ClipboardEvent` 能否被 Univer 消费是最大不确定点；若不能，降级并诚实标注。
- title 长度限制：只回传 pass 布尔 + 关键计数 + error 字符串，不回传 34 行完整数据。
- 不引入新依赖；Playwright 未安装，本计划不依赖它。
