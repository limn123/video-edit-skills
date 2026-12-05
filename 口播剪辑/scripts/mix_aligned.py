# -*- coding: utf-8 -*-
"""口播混音（按用户 11.21 定的音量）：人声 + 音效，每下音效最响 100ms 对齐“说话音量”（人声 100ms 响度的 90 分位）：
每个音效的目标写在 sfx_map 的 "tgt"（shengcang_search.py --export 按轻重写：重 -2.5 / 中 -4 / 轻 -5.5 / 环境音 -12 dB），
没写 tgt 的按名字猜（hit/end -2.5、whoosh -4、其它 -5.5）；cues 第三项是这一处的额外增益（sfx_audit 说被盖住时加）。
整体推到 -13 LUFS，ffmpeg 限幅器把峰压在约 -1.5 dBFS。同时检查密度（任意 10 秒 ≤6 下）和同一声音次数（≤3）。
11.30 起替代 mix_real.py（那个按峰值对齐、-16 LUFS，是旧做法）。

python mix_aligned.py --voice voice.wav --cues cues.json --sfx-dir sfx --out mix.wav [--lufs -13]
"""
import argparse
import collections
import json
import os
import subprocess

import numpy as np

SR = 48000


def db(v):
    return 10 ** (v / 20)


def load(src):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", src, "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def write(path, y):
    raw = np.clip(y, -1, 1).astype(np.float32).tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "f32le", "-ar", str(SR), "-ac", "1", "-i", "-", "-ac", "2", "-c:a", "pcm_s16le", path], input=raw, check=True)


def target(nm):
    if any(k in nm for k in ("hit", "slam", "impact", "end")):
        return -2.5
    if any(k in nm for k in ("whoosh", "swish", "sw_small", "sweep")):
        return -4.0
    return -5.5


def rms100_max(x):
    w = int(0.1 * SR)
    k = max(1, len(x) // w)
    return np.sqrt((x[: k * w].reshape(k, w) ** 2).mean(1)).max() if len(x) >= w else np.sqrt((x ** 2).mean())


def lufs_of(y, tmp):
    write(tmp, y)
    r = subprocess.run(["ffmpeg", "-i", tmp, "-af", "ebur128", "-f", "null", "-"], capture_output=True, text=True, encoding="utf-8", errors="ignore").stderr
    os.remove(tmp)
    return float([l for l in r.splitlines() if l.strip().startswith("I:")][-1].split()[1])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--voice", required=True)
    ap.add_argument("--cues", required=True)
    ap.add_argument("--sfx-dir", required=True)
    ap.add_argument("--out", required=True)
    ap.add_argument("--lufs", type=float, default=-13.0)
    a = ap.parse_args()
    voice = load(a.voice)
    n = len(voice)
    fr = voice[: n // 4800 * 4800].reshape(-1, 4800)
    vr = np.sqrt((fr ** 2).mean(1))
    vref = np.percentile(vr[vr > vr.max() * 0.05], 90)
    smap = json.load(open(os.path.join(a.sfx_dir, "sfx_map.json"), encoding="utf-8"))
    cues = json.load(open(a.cues, encoding="utf-8"))
    sfx = np.zeros(n)
    cache = {}
    for c in cues:
        t, nm = c[0], c[1]
        g = c[2] if len(c) > 2 else 0.0
        if nm not in cache:
            m = smap[nm]
            x = load(os.path.join(a.sfx_dir, m["file"]))
            ab = np.abs(x)
            on = int(np.argmax(ab > ab.max() * db(-36)))
            x = x[max(0, on - int(0.005 * SR)):][: int(m["max"] * SR)].copy()
            k = min(len(x), int(0.12 * SR))
            x[-k:] *= np.linspace(1, 0, k)
            pk = int(np.argmax(np.abs(x))) if m.get("align") == "peak" else 0
            x = x / (np.abs(x).max() + 1e-9)
            cache[nm] = (x, pk / SR, rms100_max(x))
        x, pk, xr = cache[nm]
        amp = vref * db(smap[nm].get("tgt", target(nm)) + g) / (xr + 1e-12)
        i = int(max(0, t - pk) * SR)
        m_ = min(len(x), n - i)
        if m_ > 0:
            sfx[i:i + m_] += amp * x[:m_]
    mix = voice + sfx
    tmp = a.out + ".probe.wav"
    lu = lufs_of(mix / (np.abs(mix).max() + 1e-9) * 0.5, tmp)
    gain = 0.5 / (np.abs(mix).max() + 1e-9) * db(a.lufs - lu)
    y = mix * gain
    # 限幅：峰压到 -1.5 dBFS
    tin, tout = a.out + ".lim_in.wav", a.out + ".lim_out.f32"
    write(tin, np.clip(y, -4, 4) / 4)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", tin, "-af", "volume=4,alimiter=limit=0.84:attack=5:release=60:level=disabled", "-f", "f32le", "-ac", "1", "-ar", str(SR), tout], check=True)
    z = np.fromfile(tout, np.float32).astype(np.float64)[:n]
    os.remove(tin)
    os.remove(tout)
    write(a.out, z)
    ts = sorted(c[0] for c in cues)
    dens = max(sum(1 for u in ts if s / 2 <= u < s / 2 + 10) for s in range(int(n / SR * 2)))
    cnt = collections.Counter(c[1] for c in cues)
    over = [k for k, v in cnt.items() if v > 3]
    print(f"ok {n / SR:.1f}s 音效 {len(cues)} 处，任意 10 秒最多 {dens} 下；超过 3 次：{over or '无'}；混音前 {lu:.1f} LUFS(0.5 峰) → 目标 {a.lufs}")
    if dens > 6:
        print("  ! 任意 10 秒超过 6 下，删几处")


if __name__ == "__main__":
    main()
