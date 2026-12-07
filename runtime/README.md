# runtime · 内核产物（消费侧）

本目录放**消费的内核产物**，由 sibling 仓 `cutting_stock_dev` 构建发布。**不入库**（见根 `.gitignore`），只跟踪版本锁：

- `CORE_VERSION.txt` — 锁定的内核版本号（与内核 `--version` 输出比对）
- `kernel.lock.json` — 产物文件哈希清单（M0 生成）
- `core/` — 实际内核运行时（embedded Python + 源码 + openpyxl，约 25MB / 418 文件），**不入库**

## 获取产物（M0 实现脚本）

开发态从 sibling 仓解析：
```
..\cutting_stock_dev\dist\py\      # T28 统一 core 文件夹
```
或 `..\cutting_stock_dev\dist\切割优化V2010二创.exe`（PyInstaller 应急回退）。

发布态由打包脚本把 `runtime/` 打进分发包。

## 版本握手（防新旧混用）

`server/` 启动时：
1. 读 `CORE_VERSION.txt` 的期望值；
2. 跑 `runtime\core\pythonw.exe runtime\core\entry_exe.py --version` 拿实际值；
3. 不一致 → 拒绝启动，提示重跑内核解析脚本。

> 制度：内核源码永远只在 `cutting_stock_dev` 改；此处只是它的发布产物快照。
