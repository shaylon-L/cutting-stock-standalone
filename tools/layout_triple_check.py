# 注意：本机用 `py tools/layout_triple_check.py ...` 调用（py 默认 3.14 含 openpyxl）；
# 不写 python3 shebang，避免 Windows py 启动器按 shebang 选到无依赖的 3.13。
"""
LayoutModel 三方对照工具（M0 门禁收尾项②）。

通道：
  a. Univer 屏显 —— M0_SMOKE=layout 冒烟读回快照（runtime/layout_compare/univer_snapshot.json）
  b. HTML 预览   —— 本脚本生成（runtime/layout_compare/通道_b_html.html）
  c. openpyxl xlsx —— 本脚本生成并读回（runtime/layout_compare/通道_c_xlsx.xlsx）

比对口径（机器 diff，canonical = 内核 result.json 的 layout 字段）：
  1. 逐格值：三通道与 canonical 完全一致（行序/分组边界/余料列/角度标注都在值里）
  2. 合并单元格集合：完全一致
  3. 列宽/行高：xlsx 通道与 canonical 同单位直比；Univer 通道按换算（chars→px、pt→px）容差 ±2px
     （HTML 通道尺寸是生成即消费，不在机器比对范围，供人工目检）

用法：
  python tools/layout_triple_check.py gen   <result.json>   # 生成 xlsx + html
  python tools/layout_triple_check.py check <result.json> <univer_snapshot.json>  # 全量比对
"""
import json
import re
import sys
from html.parser import HTMLParser
from pathlib import Path

import openpyxl
from openpyxl.styles import Alignment, Font

ROOT = Path(__file__).resolve().parent.parent
COMPARE_DIR = ROOT / "runtime" / "layout_compare"


# ---------- canonical 归一 ----------

def col_chars_to_px(chars: float) -> int:
    return round(chars * 7 + 5)


def row_pt_to_px(pt: float) -> int:
    return round(pt * 96 / 72)


def normalize(layout: dict) -> dict:
    cells = {}
    for c in layout["cells"]:
        v = c.get("v")
        if v is not None:
            cells[(c["r"] - 1, c["c"] - 1)] = str(v)
    row_heights = {r: pt for r, pt in layout["row_heights"]}
    return {
        "values": cells,
        "merges": sorted(layout["merges"]),
        "col_widths": dict(layout["col_widths"]),
        "row_heights": row_heights,
    }


# ---------- 通道 b：HTML 生成 ----------

def merge_spans(merges: list[str]) -> dict:
    """{(r,c): (rowspan, colspan)}，起点格；被覆盖格在 covered 集合。"""
    spans, covered = {}, set()
    for m in merges:
        a, b = m.split(":")
        c0 = _col_index(re.match(r"([A-Z]+)", a).group(1))
        r0 = int(re.search(r"(\d+)", a).group(1))
        c1 = _col_index(re.match(r"([A-Z]+)", b).group(1))
        r1 = int(re.search(r"(\d+)", b).group(1))
        spans[(r0, c0)] = (r1 - r0 + 1, c1 - c0 + 1)
        for r in range(r0, r1 + 1):
            for c in range(c0, c1 + 1):
                if (r, c) != (r0, c0):
                    covered.add((r, c))
    return spans, covered


def _col_index(letters: str) -> int:
    n = 0
    for ch in letters:
        n = n * 26 + ord(ch) - 64
    return n


def _col_letters(n: int) -> str:
    s = ""
    while n > 0:
        s = chr(65 + (n - 1) % 26) + s
        n = (n - 1) // 26
    return s


def gen_html(layout: dict, out: Path) -> None:
    norm = normalize(layout)
    cols = len(norm["col_widths"])
    rows = max(max(norm["row_heights"], default=0), max((r for r, _ in norm["values"]), default=-1) + 1)
    spans, covered = merge_spans(norm["merges"])
    style_cells = {(c["r"], c["c"]): c for c in layout["cells"]}

    lines = ["<!DOCTYPE html><html><head><meta charset='utf-8'><title>LayoutModel 三方对照 · HTML 通道</title>",
             "<style>table{border-collapse:collapse;font-family:'Microsoft YaHei',sans-serif;}td{border:1px solid #d0d0d0;padding:2px 6px;}</style>",
             "</head><body><table>"]
    # colgroup
    lines.append("<colgroup>")
    for i in range(1, cols + 1):
        w = col_chars_to_px(norm["col_widths"][_col_letters(i)])
        lines.append(f"<col data-col='{i}' style='width:{w}px'>")
    lines.append("</colgroup>")
    for r in range(1, rows + 1):
        h = norm["row_heights"].get(r)
        style = f" style='height:{row_pt_to_px(h)}px' data-r='{r}'" if h else f" data-r='{r}'"
        lines.append(f"<tr{style}>")
        for c in range(1, cols + 1):
            if (r, c) in covered:
                continue
            attrs = ""
            if (r, c) in spans:
                rs, cs = spans[(r, c)]
                attrs += f" rowspan='{rs}'" if rs > 1 else ""
                attrs += f" colspan='{cs}'" if cs > 1 else ""
            cell = style_cells.get((r, c))
            css = []
            val = norm["values"].get((r - 1, c - 1), "")
            if cell:
                size, bold = cell["f"]
                css.append(f"font-size:{size}pt")
                if bold:
                    css.append("font-weight:bold")
                if cell.get("i"):
                    css.append("font-style:italic")
                css.append(f"text-align:{cell['a']}")
                if cell.get("w"):
                    css.append("white-space:pre-wrap")
            if css:
                attrs += f" style=\"{';'.join(css)}\""
            attrs += f" data-r='{r}' data-c='{c}'"
            import html as _h
            lines.append(f"<td{attrs}>{_h.escape(str(val))}</td>")
        lines.append("</tr>")
    lines.append("</table></body></html>")
    out.write_text("\n".join(lines), encoding="utf-8")
    print(f"HTML 通道已生成: {out}（{rows} 行 × {cols} 列, {len(norm['merges'])} 处合并）")


# ---------- 通道 c：xlsx 生成 + 读回 ----------

def gen_xlsx(layout: dict, out: Path) -> None:
    norm = normalize(layout)
    wb = openpyxl.Workbook()
    ws = wb.active
    ws.title = "优化下料表"
    for (r, c), v in norm["values"].items():
        ws.cell(row=r + 1, column=c + 1).value = v
        ws.cell(row=r + 1, column=c + 1).number_format = "@"
    for c in layout["cells"]:
        cell = ws.cell(row=c["r"], column=c["c"])
        size, bold = c["f"]
        cell.font = Font(size=size, bold=bold, italic=bool(c.get("i")))
        cell.alignment = Alignment(horizontal=c["a"], wrap_text=bool(c.get("w")))
    for m in norm["merges"]:
        ws.merge_cells(m)
    for letters, w in norm["col_widths"].items():
        ws.column_dimensions[letters].width = w
    for r, pt in norm["row_heights"].items():
        ws.row_dimensions[r].height = pt
    wb.save(out)
    print(f"xlsx 通道已生成: {out}")


def readback_xlsx(path: Path) -> dict:
    wb = openpyxl.load_workbook(path)
    ws = wb.active
    dims = ws.max_row, ws.max_column
    values = {}
    for r in range(1, dims[0] + 1):
        for c in range(1, dims[1] + 1):
            v = ws.cell(row=r, column=c).value
            if v is not None:
                values[(r - 1, c - 1)] = str(v)
    col_widths = {}
    for letters, dim in ws.column_dimensions.items():
        if dim.width is not None:
            col_widths[letters] = dim.width
    row_heights = {}
    for r, dim in ws.row_dimensions.items():
        if dim.height is not None:
            row_heights[r] = dim.height
    return {
        "values": values,
        "merges": sorted(str(rng) for rng in ws.merged_cells.ranges),
        "col_widths": col_widths,
        "row_heights": row_heights,
        "dims": dims,
    }


# ---------- 通道 b 读回（HTML 解析，展开 span） ----------

class _TableParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.values = {}
        self.merges = []
        self.col_px = {}
        self.row_px = {}
        self._pending = None

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "col" and "data-col" in a:
            w = re.search(r"width:(\d+)px", a.get("style", ""))
            if w:
                self.col_px[int(a["data-col"])] = int(w.group(1))
        elif tag == "tr" and "data-r" in a:
            h = re.search(r"height:(\d+)px", a.get("style", ""))
            if h:
                self.row_px[int(a["data-r"])] = int(h.group(1))
        elif tag == "td" and "data-r" in a:
            r, c = int(a["data-r"]), int(a["data-c"])
            rs, cs = int(a.get("rowspan", 1)), int(a.get("colspan", 1))
            if rs > 1 or cs > 1:
                self.merges.append(
                    f"{_col_letters(c)}{r}:{_col_letters(c + cs - 1)}{r + rs - 1}"
                )
            self._pending = (r, c)
        elif tag == "style":
            self._pending = None

    def handle_data(self, data):
        if self._pending:
            r, c = self._pending
            text = data.strip()
            if text:
                self.values[(r - 1, c - 1)] = text


def readback_html(path: Path) -> dict:
    parser = _TableParser()
    parser.feed(path.read_text(encoding="utf-8"))
    return {
        "values": parser.values,
        "merges": sorted(parser.merges),
        "col_px": parser.col_px,
        "row_px": parser.row_px,
    }


# ---------- 比对 ----------

def semantic_eq(cv: str | None, chv: str | None) -> tuple[bool, str | None]:
    """语义归一比较：返回 (是否等价, 归一规则名)。

    明文化规则（均为 Univer 存储语义，非版式损坏）：
    - ws-collapse：Univer 折叠连续空格（'a  b' == 'a b'）
    - percent：Univer 把 '63%' 解析为百分比数值 0.63（'63%' == '0.63'）
    - float：数值字符串浮点伪影（'0.95' == '0.9500000000000001'，容差 1e-6）
    """
    if cv == chv:
        return True, None
    if cv is None or chv is None:
        return False, None
    if re.sub(r"\s+", " ", cv).strip() == re.sub(r"\s+", " ", chv).strip():
        return True, "ws-collapse"
    mp = re.fullmatch(r"(\d+(?:\.\d+)?)%", cv)
    if mp:
        try:
            if abs(float(chv) - float(mp.group(1)) / 100) < 1e-6:
                return True, "percent"
        except ValueError:
            pass
    try:
        if abs(float(cv) - float(chv)) < 1e-6:
            return True, "float"
    except ValueError:
        pass
    return False, None


def diff_values(label: str, canonical: dict, channel: dict) -> tuple[list[str], list[tuple]]:
    diffs = []
    normalized = []
    keys = set(canonical["values"]) | set(channel["values"])
    for k in sorted(keys):
        cv, chv = canonical["values"].get(k), channel["values"].get(k)
        ok, rule = semantic_eq(cv, chv)
        if ok:
            if rule:
                normalized.append((k, cv, chv, rule))
        else:
            diffs.append(f"  [{label}] R{k[0]+1}C{k[1]+1}: canonical={cv!r} channel={chv!r}")
    return diffs, normalized


def diff_merges(label: str, canonical: dict, channel: dict) -> list[str]:
    c, ch = set(canonical["merges"]), set(channel["merges"])
    diffs = []
    for m in sorted(c - ch):
        diffs.append(f"  [{label}] 缺少合并: {m}")
    for m in sorted(ch - c):
        diffs.append(f"  [{label}] 多出合并: {m}")
    return diffs


def diff_sizes(label: str, canonical: dict, channel: dict, tol: int = 2) -> list[str]:
    """列宽（Excel 字符→px）与行高（磅→px）分别换算后与通道读回 px 容差比对。"""
    diffs = []
    for key, expected in canonical["col_widths"].items():
        exp_px = col_chars_to_px(expected)
        actual = channel["col_px"].get(_col_index(key))
        if actual is None or abs(actual - exp_px) > tol:
            diffs.append(f"  [{label}] 列宽 {key}: expected≈{exp_px}px actual={actual}")
    for r, expected in canonical["row_heights"].items():
        exp_px = row_pt_to_px(expected)
        actual = channel["row_px"].get(r)
        if actual is None or abs(actual - exp_px) > tol:
            diffs.append(f"  [{label}] 行高 R{r}: expected≈{exp_px}px actual={actual}")
    return diffs


def diff_sizes_xlsx(label: str, canonical: dict, channel: dict, tol: float = 0.6) -> list[str]:
    diffs = []
    for key, expected in canonical["col_widths"].items():
        actual = channel["col_widths"].get(key)
        if actual is None or abs(actual - expected) > tol:
            diffs.append(f"  [{label}] 列宽 {key}: expected={expected} actual={actual}")
    for r, expected in canonical["row_heights"].items():
        actual = channel["row_heights"].get(r)
        if actual is None or abs(actual - expected) > tol:
            diffs.append(f"  [{label}] 行高 R{r}: expected={expected} actual={actual}")
    return diffs


def grid_to_dict(values: list[list]) -> dict:
    """Univer 快照的二维值网格 → {(r0,c0): str}（空串略过）。"""
    out = {}
    for r, row in enumerate(values):
        for c, v in enumerate(row):
            if v not in (None, ""):
                out[(r, c)] = str(v)
    return out


def main() -> int:
    mode = sys.argv[1] if len(sys.argv) > 1 else ""
    if mode == "gen":
        layout = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))["layout"]
        COMPARE_DIR.mkdir(parents=True, exist_ok=True)
        gen_html(layout, COMPARE_DIR / "通道_b_html.html")
        gen_xlsx(layout, COMPARE_DIR / "通道_c_xlsx.xlsx")
        return 0

    if mode == "check":
        layout = json.loads(Path(sys.argv[2]).read_text(encoding="utf-8"))["layout"]
        canonical = normalize(layout)
        univer_snap = json.loads(Path(sys.argv[3]).read_text(encoding="utf-8"))
        if univer_snap.get("error"):
            print(f"❌ Univer 通道报错: {univer_snap['error']}")
            return 1

        all_diffs = []
        normalized_all = []

        # 通道 a：Univer（值/合并严格；尺寸换算容差）
        univer_snap["values"] = grid_to_dict(univer_snap["values"])
        # 快照里的 px 是 0 基数组 → 转 1 基 {col/row: px} 字典
        univer_snap["col_px"] = {i + 1: px for i, px in enumerate(univer_snap["colWidthsPx"])}
        univer_snap["row_px"] = {i + 1: px for i, px in enumerate(univer_snap["rowHeightsPx"])}
        d, n = diff_values("Univer", canonical, univer_snap)
        all_diffs += d
        normalized_all += [("Univer", *x) for x in n]
        all_diffs += diff_merges("Univer", canonical, univer_snap)
        all_diffs += diff_sizes("Univer", canonical, univer_snap)

        # 通道 b：HTML（值/合并）
        html_rb = readback_html(COMPARE_DIR / "通道_b_html.html")
        d, n = diff_values("HTML", canonical, html_rb)
        all_diffs += d
        normalized_all += [("HTML", *x) for x in n]
        all_diffs += diff_merges("HTML", canonical, html_rb)

        # 通道 c：xlsx（值/合并严格；尺寸同单位直比）
        xlsx_rb = readback_xlsx(COMPARE_DIR / "通道_c_xlsx.xlsx")
        d, n = diff_values("xlsx", canonical, xlsx_rb)
        all_diffs += d
        normalized_all += [("xlsx", *x) for x in n]
        all_diffs += diff_merges("xlsx", canonical, xlsx_rb)
        all_diffs += diff_sizes_xlsx("xlsx", canonical, xlsx_rb)

        n_merges = len(canonical["merges"])
        n_cells = len(canonical["values"])
        if all_diffs:
            print(f"❌ 三方对照失败：canonical {n_cells} 格 / {n_merges} 处合并，差异 {len(all_diffs)} 条：")
            for d in all_diffs[:40]:
                print(d)
            return 1
        print(f"✅ 三方对照通过：canonical {n_cells} 格 / {n_merges} 处合并 —— Univer/HTML/xlsx 三通道逐格值、合并集合、尺寸（容差内）全部一致")
        if normalized_all:
            from collections import Counter
            rules = Counter(item[4] for item in normalized_all)
            print(f"ℹ️ 语义归一命中 {len(normalized_all)} 格（Univer 存储语义，非版式损坏）：{dict(rules)}")
            for ch, k, cv, chv, rule in normalized_all[:8]:
                print(f"   [{ch}] R{k[0]+1}C{k[1]+1} {rule}: {cv!r} → {chv!r}")
        return 0

    print(__doc__)
    return 2


if __name__ == "__main__":
    sys.exit(main())
