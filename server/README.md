# server · （已迁移，占位）

> **状态：目录保留作历史占位，职责已按定案并入 `web/electron/main`。**

早期骨架曾规划"本地 Python 微服务（localhost:8642）"承担求解/工程/文件 IO。按选型定案（Electron + React），这些职责改由 **Electron 主进程**承担，不再有独立 HTTP 服务：

| 原职责 | 现落点（Electron 主进程） |
|---|---|
| spawn 内核 + 协议行解析 + 停止 | `web/electron/main`（child_process.spawn + stdout 解析 + kill） |
| 工程 `.csp` 保存/打开/自动保存 | `web/electron/main`（ipcMain handler + 原子写 + 滚动快照） |
| xlsx 导入/导出 | 内核子进程（openpyxl 子命令），主进程只传路径 |
| 静态资源托管 | Electron `loadFile` / `loadURL` |

## 内核调用约定（仍有效）

- Electron 主进程 spawn `runtime/core/pythonw.exe runtime/core/entry_exe.py`，传 `--out <tmp>.json --progress-file <tmp>.txt --mode ...`。
- 解析 stdout 协议行（白名单见 `shared/schema/result_schema_v1.1.md` §1）。
- 用 `runtime/CORE_VERSION.txt` 与内核 `--version` 输出握手，版本不符即报错（防新旧产物混用）。

## 约束（制度保证）

- 主进程**不 import 内核源码**（`cutting_stock.py` 等）；内核只作为子进程 + JSON 契约存在。
- 算法永远只有一份实现（在 `cutting_stock_dev`）。
