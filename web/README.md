# web · Electron + React + TS + Univer 前端

> 状态：**M0 工程骨架已建，依赖安装中**。架构口径以选型定案（Electron + React）为准。

## 技术栈（最新版，兼容 Win10/Win11 64 位）

| 组件 | 版本 | 许可 |
|---|---|---|
| Electron | 45.6.1 | MIT |
| React / ReactDOM | 19.3.1 | MIT |
| TypeScript | 5.9.3 | Apache-2.0 |
| Vite | 8.4.1 | MIT |
| electron-vite | 6.0.0 | MIT |
| @vitejs/plugin-react | 6.3.1 | MIT |
| electron-builder | 26.18.0 | MIT |
| Univer OSS（presets 裁剪） | 1.6.3 | Apache-2.0 |
| rxjs | 7.8.2 | Apache-2.0 |
| Vitest（测试） | 5.1.2 | MIT |

> TypeScript 固定在 5.9.3：TS 7.0 为 Go 重写大版本，Vite/electron-vite 生态适配尚未稳定，M0 求稳。

## 目录结构

```
electron/main/      主进程：窗口/菜单/打印/spawn 内核/IPC/工程存储
electron/preload/   预加载：contextBridge 暴露受限 API
src/renderer/src/   渲染进程：React + Univer 裁剪表格 + 打印预览
resources/          应用图标等静态资源
electron.vite.config.ts
```

## 常用命令

```
npm install                       # 安装依赖
npm run dev                       # 开发启动
npm run build                     # 构建
npm run typecheck                 # 类型检查
npm test                          # Vitest 单测
npx electron-builder --win portable  # 便携版打包（M4）
```

## M0 POC 清单（详见 `docs/开发路线_M0-M4_门禁.md`）

1. Electron 起窗 + Univer 裁剪装载（core + formula + 样式 + find-replace preset）
2. find-replace 实测（批量替换单元格内部分文本）
3. SketchUp 剪贴板粘贴保真（生死项）
4. spawn 内核冒烟（拿 @META…@DONE 协议流与 result.json）
5. LayoutModel 三方对照（Univer 屏 / HTML 预览 / openpyxl xlsx）
6. 内存/启动实测（不写死数字，按实际体验判定）
