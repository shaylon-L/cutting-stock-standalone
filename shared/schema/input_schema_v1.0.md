# 输入契约（input v1.0）· 镜像

> **真相源**：sibling 仓 `cutting_stock_dev` 的 `multi_profile.py`（`load_input_json` / `INPUT_CONTRACT_VERSION`）+ `spec_library.build_library_from_entries` + `tests/test_from_json.py`（黄金等价）。
> 本文件是给独立版前后端用的契约镜像，**必须随内核版本同步**；漂移由 `version` 握手检测。
> 内核 `INPUT_CONTRACT_VERSION = "1.0"`（`multi_profile.py`），与输出 `JSON_VERSION = "1.1"` 相互独立。

独立版的 `/solve` 产此契约：前端把需求表 + 规格库 + 参数序列化为 JSON，
用 `--from-json <file>` 调内核，替代原 xlsx 契约簿通道。Excel 插件版（T29）也已切到此通道。

## 1. 调用方式

```
pythonw core/entry_exe.py --from-json <contract.json> \
    --out <result.json> --progress-file <progress.txt>
```

- 传 `--from-json` 后，config 类 CLI 参数（`--mode/--kerf/--stock/--min/--max/--step/--slots/--remnant/--maxbars`）一律省略——配置自包含在契约里；
- 与 xlsx 通道**共享同一条求解路径**（`run_pipeline` 输入获取之后不分叉），结果逐字段等价（黄金等价测试覆盖）；
- `input` 位置参数与 `--from-json` 二选一，同时传会报错。

## 2. 顶层结构

```jsonc
{
  "version": "1.0",          // 必须等于 "1.0"，否则非 0 退出，stderr 含「输入契约版本」
  "config": { ... },         // 见 §3
  "rows": [ ... ],           // 见 §4，至少 1 行
  "spec_library": [ ... ]    // 见 §5，可为 []
}
```

顶层键集：`{version, config, rows, spec_library}`。编码 **UTF-8（无 BOM）**；内核以 `utf-8-sig` 读取，容忍潜在 BOM。

## 3. config

```jsonc
{
  "mode": "spec",            // ∈ spec | fixed | variable，缺省 spec
  "kerf": 5,                 // 锯缝 mm，缺省 5
  "remnant_threshold": 500,  // 余料阈值 mm，缺省 500
  "stock_lengths": [],       // 来料长度；缺省或空数组 → 归一为 None（≡ CLI 不传 --stock）
  "max_bars": [],            // 仅 fixed 模式生效；非空时逐元素转 int，"" / "-" / "None" → None
  "min_len": 4000,           // variable 模式最小长，缺省 4000
  "max_len": 7000,           // variable 模式最大长，缺省 7000
  "step": 500,               // variable 模式步长，缺省 500
  "slots": 4                 // variable 模式槽位数，缺省 4
}
```

键集：`{mode, kerf, remnant_threshold, stock_lengths, max_bars, min_len, max_len, step, slots}`。
**等价关键**：`stock_lengths` / `max_bars` 为空数组时归一为 `None`，与 CLI 不传对应参数完全一致——这是 JSON 与 xlsx 通道 payload 及 stdout `@RESULT.config` 深等的前提。

## 4. rows[] 元素

```jsonc
{
  "number": "A1",            // 型材编号（兼作 spec 模式规格库匹配键）
  "name": "立柱",            // 型材名称
  "spec": "120x120 3.0",     // 型材规格；空串 → 新型材（默认 6000 + 告警）
  "length": 5800,            // 切割长度 mm；"" 或缺省 → None（触发「无法解析」告警，与 xlsx 逐字一致）
  "qty": 2,                  // 型材数量（int，接受浮点字符串 "2.0"）
  "angle": "90/90",          // 切割角度
  "color": "黑色",           // 型材颜色
  "stock_override": "",      // 行级来料覆盖，如 "6000,4800"；空串 = 不覆盖
  "mode_override": ""        // 行级优化模式覆盖；空串 = 跟随全局
}
```

键集：`{number, name, spec, length, qty, angle, color, stock_override, mode_override}`。
所有字符串字段内核侧 `.strip()`；空行（`rows` 为空）→ 报错「输入契约中没有数据行」。

## 5. spec_library[] 元素

```jsonc
{
  "spec": "120x120 3.0",
  "length": 6000,            // 来料长度 mm；"" → None → 触发「无法解析」告警（镜像 xlsx 行处理）
  "status": "在售",          // ∈ 在售 | 断货；断货规格在 spec 模式被剔除
  "remark": ""               // 备注
}
```

键集：`{spec, length, status, remark}`。`spec_library` 可为空数组（视为未设置规格库）。
规格键匹配口径：大小写不敏感、全角/连续空格归一（与 xlsx 通道 `norm_spec_key` 一致）。

## 6. 回退通道（Excel 插件版）

- `vba/modConfig.USE_JSON_CONTRACT = True`（默认）→ VBA 产 `contract_input.json` 走本契约；
- 置 `False` → 回退原 xlsx 契约簿（`contract_input.xlsx`）通道，一行可切；
- 两条通道结果黄金等价（`tests/test_from_json.py`：spec/fixed/variable payload 深等 + stdout 协议行序列一致 + 版本拒绝）。

## 7. 维护规则

- 内核 bump `INPUT_CONTRACT_VERSION` → 本仓同步更新本文件标题与 `docs/` 路线门禁；
- 独立版 `shared/` 对入站契约做键集断言（键缺失即报错），`version` 不匹配拒绝执行；
- 新增字段必须先在 `cutting_stock_dev` 的 `test_from_json.py` 里固化等价性，再镜像到此处。
