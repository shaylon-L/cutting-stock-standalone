#!/usr/bin/env python3
"""从 sibling 仓 cutting_stock_dev 解析内核产物到 runtime/core。

用途：开发态消费内核的"版本化产物"，不复制内核源码、不入库。
步骤：
  1. 校验源产物存在、版本与 runtime/CORE_VERSION.txt 握手；
  2. 拷贝 dist/py 全部内容到 runtime/core（覆盖式，先清后拷）；
  3. 生成 runtime/kernel.lock.json（逐文件 sha256 清单）。

用法：python tools/resolve_kernel.py [--source ../cutting_stock_dev/dist/py]
"""
from __future__ import annotations

import argparse
import hashlib
import json
import shutil
import subprocess
import sys
from datetime import datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
RUNTIME = ROOT / "runtime"
CORE = RUNTIME / "core"
VERSION_FILE = RUNTIME / "CORE_VERSION.txt"
LOCK_FILE = RUNTIME / "kernel.lock.json"
DEFAULT_SOURCE = ROOT.parent / "cutting_stock_dev" / "dist" / "py"

SKIP_DIRS = {"__pycache__"}
SKIP_SUFFIX = {".pyc"}


def sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def probe_version(src: Path) -> str:
    exe = src / "pythonw.exe"
    if not exe.exists():
        exe = src / "python.exe"
    entry = src / "core" / "entry_exe.py"
    out = subprocess.run(
        [str(exe), str(entry), "--version"],
        capture_output=True, text=True, timeout=60,
    )
    return (out.stdout or out.stderr).strip().splitlines()[-1] if (out.stdout or out.stderr).strip() else ""


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--source", type=Path, default=DEFAULT_SOURCE)
    args = ap.parse_args()
    src: Path = args.source.resolve()

    if not src.is_dir():
        print(f"[FAIL] 源产物不存在: {src}")
        return 2
    expected = VERSION_FILE.read_text(encoding="utf-8").strip()
    actual = probe_version(src)
    if actual != expected:
        print(f"[FAIL] 版本握手失败: 期望 {expected!r}, 实际 {actual!r}")
        return 3
    print(f"[OK] 版本握手通过: {actual}")

    if CORE.exists():
        shutil.rmtree(CORE)
    CORE.mkdir(parents=True)
    for item in src.iterdir():
        if item.name in SKIP_DIRS:
            continue
        if item.is_dir():
            shutil.copytree(
                item, CORE / item.name,
                ignore=shutil.ignore_patterns("__pycache__", "*.pyc"),
            )
        elif item.is_file() and item.suffix not in SKIP_SUFFIX:
            shutil.copy2(item, CORE / item.name)
    print(f"[OK] 内核产物已解析到 {CORE}")

    files = []
    for p in sorted(CORE.rglob("*")):
        if p.is_file():
            files.append({
                "path": p.relative_to(CORE).as_posix(),
                "size": p.stat().st_size,
                "sha256": sha256(p),
            })
    lock = {
        "core_version": expected,
        "source": str(src),
        "resolved_at": datetime.now().isoformat(timespec="seconds"),
        "file_count": len(files),
        "files": files,
    }
    LOCK_FILE.write_text(json.dumps(lock, ensure_ascii=False, indent=2), encoding="utf-8")
    print(f"[OK] 哈希清单已生成: {LOCK_FILE} ({len(files)} 文件)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
