# shared

前后端共享、且与内核解耦的部分：

- `schema/result_schema_v1.1.md` — result.json 契约镜像（真相源在 sibling 仓 `cutting_stock_dev`）。
- `schema/input_schema_v1.0.md` — 输入契约镜像。
- （M2+）`LayoutModel` 类型定义 — 内核 result.json → Univer IWorkbookData 的适配层输入模型，纯函数可单测。
- （M4+）`print-template` 类型定义。

约定：本目录不依赖 React / Electron / Python 运行时，保持可被主进程与渲染进程同时引用；靠 `schema_version`（当前 `1.1`）与内核握手检测契约漂移。
