# -*- coding: utf-8 -*-
"""逐个音效量“听不听得见”：音效最响的 0.25 秒 vs 同一时刻的人声（全频 + 2–8kHz）。
python sfx_check.py <声音目录> <片名> [--main <工程>/src/data/main.json] [--write]
--write：把“还差多少”写进 scripts/sfx_boost.json（{"名字@秒": 加几 dB}，最多 +6），build_main 读它补增益。"""
import json
import os
import subprocess
import sys

import numpy as np

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))


def load(p):
    r = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True).stdout
    return np.frombuffer(r, np.float32).astype(np.float64)


def hp(x):
    X = np.fft.rfft(x)
    f = np.fft.rfftfreq(len(x), 1 / SR)
    X[(f < 2000) | (f > 8000)] = 0
    return np.fft.irfft(X, len(x))


def r(a):
    return 20 * np.log10(np.sqrt(np.mean(a ** 2)) + 1e-9)


D, name = sys.argv[1], sys.argv[2]
v = load(os.path.join(D, f"{name}_分轨_人声和现场声.wav"))
s = load(os.path.join(D, f"{name}_分轨_音效.wav"))
MAIN = sys.argv[sys.argv.index("--main") + 1] if "--main" in sys.argv else os.path.join(os.getcwd(), "src", "data", "main.json")
d = json.load(open(MAIN, encoding="utf-8"))
L = int(0.25 * SR)
rows = []
for c in d["sfx"]:
    t = c["t"]
    i0, i1 = int(max(0, t - 0.3) * SR), int((t + 0.6) * SR)
    seg = s[i0:i1]
    if len(seg) < L:
        continue
    e = np.convolve(seg ** 2, np.ones(L), "valid")
    j = int(np.argmax(e))
    a, b = seg[j:j + L], v[i0 + j:i0 + j + L]
    rows.append((t, c["name"], r(a) - r(b), r(hp(a)) - r(hp(b))))
boost = {}
bp = os.path.join(os.path.dirname(os.path.abspath(MAIN)), "..", "..", "scripts", "sfx_boost.json")
old = json.load(open(bp, encoding="utf-8")) if os.path.exists(bp) else {}
for t, nm, dd, dh in sorted(rows, key=lambda z: max(z[2], z[3])):
    m = max(dd, dh)
    flag = "  ← 被盖住" if m < 3 else ""
    print(f"{t:7.2f} {nm:12s} 全频 {dd:+6.1f}  高频 {dh:+6.1f}{flag}")
    k = f"{nm}@{t:.2f}"
    if m < 3:
        boost[k] = round(min(9.0, old.get(k, 0) + 3 - m), 1)
    elif k in old:
        boost[k] = old[k]
print(f"共 {len(rows)} 处，被盖住 {sum(1 for x in rows if max(x[2], x[3]) < 3)} 处")
if "--write" in sys.argv:
    json.dump(boost, open(bp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print("写入", bp)
