# 切割优化 · 独立版（Standalone）

> 脱离 Excel 的 Windows 桌面切割优化应用，与现有 **Excel 插件版**并行。两者共用同一份算法内核产物，壳层各自独立。
> 架构口径以选型定案为准：`cutting_stock_dev/docs/待excel版完善后进入开发_切割优化独立版_选型定案_2026-12-02/独立版选型定案与MVP架构_2026-12-02.md`（12-05 修订）。

## 定位

- **Excel 插件版**（sibling 仓 `cutting_stock_dev`）：已上线收口，观察期冻结。
- **独立版**（本仓）：Electron 桌面壳 + Univer OSS 裁剪表格 + 本地 Python 内核子进程，零 Excel 依赖。

## 架构（选型定案 · 2026-12-02 / 12-05 修订）

```
Electron 主进程（Node/TS）
  窗口管理 / 菜单 / 打印(printToPDF) / IPC / 工程存储(.csp) / 自动保存
  求解队列（同时只跑 1 个）  ──spawn──▶ Python 内核子进程
       │ contextIsolation + preload                  │ stdout 协议行 @META…@DONE
       ▼                                             ▼
Renderer（每个工程窗口）                    runtime/core（嵌入式 Python + 源码）
  Univer OSS 裁剪：型材汇总/配置/结果表       cutting_stock.py 等（零改动）
  LayoutModel 适配器：编辑同步               openpyxl：xlsx 导入/导出
  HTML 打印预览（同一 LayoutModel）
       └──────────────┬──────────────────────┘
                      ▼
        JSON 契约：solver v1.0 / LayoutModel v1.0 / .csp v1
```

**四层职责**：UI 外壳（Electron 主进程）、表单系统（Univer OSS）、算法内核（嵌入式 Python core + pythonw 子进程）、打印层（LayoutModel → HTML → Electron 打印）。

## 内核消费约定（重要）

- **不复制内核源码**。内核源码的唯一真相源在 `cutting_stock_dev` 仓，受算法黄金基线 + 130 项测试守护。
- 本仓消费内核的**版本化产物**（`runtime/core/`），用 `runtime/CORE_VERSION.txt` 锁版本（当前 `1.1`），`runtime/kernel.lock.json` 记逐文件哈希清单。
- 解析脚本：`python tools/resolve_kernel.py`（从 `../cutting_stock_dev/dist/py` 解析，含版本握手）。
- 协议契约（stdout 协议行 + result.json schema）的真相源在 `cutting_stock_dev`；本仓 `shared/schema/` 持镜像，靠 `schema_version`（当前 `1.1`）握手检测漂移。
- 内核升级流程：`cutting_stock_dev` 改 → 构建产物 → 本仓 bump 版本锁 → 跑契约断言 → 两壳各自真机回归。

## 版本控制（2026-12-07 定案）

- git 权威基线 `34f66be`（分支 `main`），中枢为 GitHub 公开库 `git@github.com:shaylon-L/cutting-stock-standalone.git`。
- 双机（办公室 `F:\同步` / 家中 `E:\下料二创`，经 NAS 同步）各自 clone 该仓库，日常 `commit → push → pull` 同步，玩法与插件版 `cutting-stock-dev` 一致。
- 旧 24 个 commit（`0ecfa89…406a430`）因 2026-12-07 09:07 目录重建丢失、不可追溯，一律不再引用。

## 目录结构

```
web/        Electron + React + TS + Univer OSS 工程（主进程/预加载/渲染进程）
shared/     前后端共享：result.json 契约镜像、类型定义
runtime/    消费的内核产物（按版本锁解析，不入库）+ CORE_VERSION.txt + kernel.lock.json
tools/      工具脚本：resolve_kernel.py（内核解析）
docs/       开发路线、门禁清单、设计记录
```

> 说明：早期骨架曾按"无壳 MVP（浏览器 + 本地 Flask 微服务）+ Vue3"搭建，属口径误植，已按定案统一为 Electron + React。内核仍以"子进程 + JSON 契约"方式接入（这一点两版一致）。

## 开发环境

- Node ≥ 22.12（本机 22.23.4）；包管理 npm。
- Python 仅用于内核（嵌入式 3.14.6）与工具脚本，开发机系统 Python 可跑 `tools/`。
- 前端栈：Electron 45.x（兼容 Win10/Win11 64 位）+ React + TypeScript + Vite + Univer OSS 1.6.x + electron-builder。

## 开发路线

见 [docs/开发路线_M0-M4_门禁.md](docs/开发路线_M0-M4_门禁.md)。当前状态：**M0 选型验证 POC 已全过（8/8 门禁，含剪贴板保真真机验收），待开工 M1**。Univer 口径：2026-12-07 起 OSS 11 个 preset 全量装载，后期按需裁切。

## 关联文档（在 sibling 仓 cutting_stock_dev）

- `docs/待excel版完善后进入开发_切割优化独立版_选型定案_2026-12-02/独立版选型定案与MVP架构_2026-12-02.md` — 选型与 MVP 架构定案（权威口径）
- `docs/需求询单_切割优化独立版_2026-12-02…md` — 需求询单（G2 勾选 Electron、G3 勾选 Univer OSS）
- `docs/下料二创_源码评审报告.md`、`docs/工作纪要_2026-12-06_评审整改批次.md` — 评审意见与"以定案为准"裁定
