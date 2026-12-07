# result.json 契约（v1.1）· 镜像

> **真相源**：sibling 仓 `cutting_stock_dev` 的 `tests/test_json_contract.py` + `multi_profile.py`。
> 本文件是给独立版前后端用的契约镜像，**必须随内核版本同步**；漂移由 `schema_version` 握手检测。
> 内核 `JSON_VERSION = "1.1"`（`multi_profile.py`）。

独立版的 `/solve` 消费此契约：解析 `@RESULT` 行 / 读取 `--out` 的 JSON 文件，喂给 `shared/` 的 LayoutModel 适配层上屏。

## 1. stdout 协议行

协议模式（传 `--out <file>.json`）下，内核 stdout 逐行输出，行首记号白名单：

```
@META        首行：{version, mode, groups, total_units}
@WARN        每条告警一行（字符串）
@PROGRESS    进度：{group, group_total, done, total, percent}，percent 单调、终值 100
@GROUP       每组：{index, status: ok|fail|stopped, ...}
@EARLY_STOP  自动早停：{group, reason: zero_waste}（M6）
@RESULT      最后数据行：完整 payload（≡ JSON 文件内容）
@DONE        收尾：{status: ok} 或 {status: stopped}
```

顺序约束：`@META` 首行；`@RESULT` 为最后一条数据行；`@DONE` 收尾。停止时无 `@RESULT`、退出码 `3`。

## 2. result.json 顶层结构

```jsonc
{
  "version": "1.1",
  "config": { ... },          // 见 §3
  "warnings": ["..."],        // 字符串数组
  "groups": [ ... ],          // 见 §4
  "summary": { ... },         // 见 §5
  "layout": { ... }           // 见 §6（版式补丁，T26）
}
```

顶层键集固定：`{version, config, warnings, groups, summary, layout}`。

**硬约束**：JSON 全文任何字段不得出现「新增」二字（含 stdout 协议行）。

## 3. config

键集：`{mode, kerf, stock_lengths, max_bars, min_len, max_len, step, slots, remnant_threshold}`。
`mode` ∈ `spec | fixed | variable`。

## 4. groups[] 元素

```jsonc
{
  "index": 1,
  "name": "立柱",
  "number": "A1",
  "color": "黑色",
  "spec": "120x120 3.0",        // spec 模式必填
  "mode": "spec",               // 组实际模式（含行级覆盖）
  "stock_candidates": [6000, 4800],  // 降序
  "demand": {"5800": 2, "920": 1},   // 字符串键
  "error": null,                // 失败组非空，含分模式提示（如含「断货」）
  "used_lengths": [...],
  "total_bars": 3,
  "material_total": 18000,
  "demand_total": 12520,
  "utilization": 0.83,          // 浮点数，(0, 1]
  "bars": [
    {
      "text": "5800×1 + 920×1",
      "bar_len": 6000,
      "times": 2,               // 该模式重复根数
      "waste": 0,
      "waste_tag": "",          // ∈ {"余料","废料",""}
      "keys": [[5800,"90/90",1], [920,"90/90",1]]  // [长度, 角度, 件数]
    }
  ]
}
```

`groups[]` 键集固定：`{index, name, number, color, spec, mode, stock_candidates, demand, error, used_lengths, total_bars, material_total, demand_total, utilization, bars}`。
`bars[]` 键集固定：`{text, bar_len, times, waste, waste_tag, keys}`。
需求逐件覆盖不变式：所有 bar 的 `keys` 件数 × `times` 合计 == `demand`。

## 5. summary

```jsonc
{
  "groups": 2, "ok": 1, "failed": 1,
  "material_total": 18000,
  "demand_total_ok": 12520,
  "utilization": 0.83,
  "stock_summary": [   // 提料单数据源：按 (spec, bar_len) 聚合
    {"spec":"120x120 3.0","bar_len":6000,"bars":2,"piece_len_total":13400}
  ],
  "failed_groups": [   // 失败组索引
    {"index":2,"name":"横梁","reason":"..."}
  ]
}
```

键集：`{groups, ok, failed, material_total, demand_total_ok, utilization, stock_summary, failed_groups}`。

## 6. layout（版式补丁，T26）

```jsonc
{
  "col_widths": {"A":18, "B":62, ...},
  "row_heights": [[1,46], [2,45], ...],
  "merges": ["A1:H1", ...],
  "cells": [{"r":2,"c":1,"v":"...","font":[16,true],"a":"left","indent":1,"wrap":false}],
  "borders": [{"r0":2,"r1":2,"c0":1,"c1":8,"e":{"top":"thick","bottom":"thin",...}}],
  "page": {"orientation":"landscape","paper":9,"fit_width":1,"fit_height":0,
           "center_h":true,"margins":[...],"title_rows":"1:1","area":"A1:H37",
           "footer":"第 &P 页 / 共 &N 页","footer_font":"...","footer_size":10},
  "view": {"gridlines": false, "zoom": 70}
}
```

Excel 插件版由 `vba/modApply.ApplySheetPatch` 消费；独立版由 `shared/` 适配层翻译为 Univer IWorkbookData / 打印渲染输入。
边框线径 ∈ `{thin, thin_gray, medium, thick}`；单元格对齐 `a` ∈ `{left, center, right}`。

## 7. 维护规则

- 内核 bump `JSON_VERSION` → 本仓同步更新本文件标题与 `docs/` 路线门禁。
- 独立版 `shared/` 对入站 payload 做键集断言（键缺失/多余即报错），不做静默兼容。
- 新增字段必须先在 `cutting_stock_dev` 的测试里固化，再镜像到此处。
