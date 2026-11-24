# -*- coding: utf-8 -*-
"""全库建索引：每个文件的目录、名字、时长；非音乐类再测起音 / 主体长度 / 频谱重心 / 是否带音高 / 声音段数。
python sfx_index_all.py <实用音效库> <out.json>"""
import json
import os
import subprocess
import sys

import numpy as np

ROOT, OUT = sys.argv[1], sys.argv[2]
AUD = (".wav", ".mp3", ".aac", ".m4a", ".flac", ".aif")
SR = 16000


def dur(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True)
    try:
        return round(float(r.stdout.strip()), 2)
    except ValueError:
        return None


def feats(p):
    x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-t", "20", "-f", "f32le", "-"],
                                     capture_output=True).stdout, np.float32)
    if len(x) < SR * 0.05:
        return {}
    hop = int(0.01 * SR); n = len(x) // hop
    db = 20 * np.log10(np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12))
    pk = int(np.argmax(db)); act = np.where(db > db[pk] - 30)[0]
    ev, st, last = 0, None, None
    for i in act:
        if st is None or i - last > 30:
            ev += 1; st = i
        last = i
    a = max(0, pk * hop - int(0.2 * SR)); seg = x[a:a + int(0.4 * SR)]
    seg = np.pad(seg, (0, max(0, 2048 - len(seg))))
    spec = np.abs(np.fft.rfft(seg * np.hanning(len(seg)))) + 1e-12
    f = np.fft.rfftfreq(len(seg), 1 / SR)
    return {"attack": round((pk - act[0]) * 0.01, 2), "body": round((act[-1] - act[0]) * 0.01, 2),
            "centroid": int((spec * f).sum() / spec.sum()), "flat": round(float(np.exp(np.log(spec).mean()) / spec.mean()), 3),
            "events": ev, "loud": round(float(np.median(db[act])), 1)}


rows = []
for dp, _, fs in os.walk(ROOT):
    for fn in sorted(fs):
        if not fn.lower().endswith(AUD):
            continue
        p = os.path.join(dp, fn)
        rel = os.path.relpath(p, ROOT).replace("\\", "/")
        r = {"file": rel, "dir": os.path.dirname(rel), "name": os.path.splitext(fn)[0], "dur": dur(p)}
        if not rel.startswith("4-短配乐"):
            try:
                r.update(feats(p))
            except Exception:
                pass
        rows.append(r)
        if len(rows) % 200 == 0:
            print(len(rows), flush=True)
json.dump(rows, open(OUT, "w", encoding="utf-8"), ensure_ascii=False)
print("done", len(rows))
