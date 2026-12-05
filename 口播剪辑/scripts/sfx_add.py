# -*- coding: utf-8 -*-
"""从用户音效库挑一个文件，切成“一下”、截短尾巴，按参照音效对齐音量，加进工程的 sfx_map.json。

python sfx_add.py <音效文件> <新名字> --ref <参照名> --sfx <工程 public/sfx_real 目录> [--max 2.0] [--align peak|on] [--use "用途"]

- 11.30 起主要给 shengcang_search.py --export 切“第一下”用（first_hit / load）；旧音效库 11.30 已删除
- 参照名：sfx_map.json 里已经调好音量的同类音效（换镜头用 whoosh3 / lib_whoosh1，冲击用 hit / lib_hit1，轻闷响用 lpop，收尾用 impact，快门用 shutter…），
  新音效最响 100ms 会和参照一样响（参照已经按“比人声低 4–7 dB”调过）。
- align：嗖、冲击这类“最响那一下对准动作帧”用 peak；咔嗒、快门这类“一出声就是动作帧”用 on。
- 环境音（车流、鸟叫、地铁…）不用这个，直接 tl.ambient(原文件, 起, 止, t, gain=-13)。
"""
import argparse
import json
import os
import subprocess

import numpy as np

SR = 48000


def load(p, t=30):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-t", str(t), "-f", "f32le", "-"], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def first_hit(x, max_len):
    hop = int(0.01 * SR); n = len(x) // hop
    db = 20 * np.log10(np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12))
    act = np.where(db > db.max() - 30)[0]
    s = max(0, act[0] * hop - int(0.02 * SR))
    end = act[0]
    for a in act[1:]:                       # 只要第一下：静音超过 0.3 秒就断开（合辑文件只取第一个）
        if a - end > 30:
            break
        end = a
    e = min(len(x), end * hop + int(0.4 * SR), s + int(max_len * SR))
    y = x[s:e].copy()
    f = min(len(y), int(0.15 * SR)); y[-f:] *= np.linspace(1, 0, f)
    return y / (np.abs(y).max() + 1e-9) * 0.89


def rise_cut(x, rise, tail=0.6):
    """riser（越来越响、最后才到顶）：截“最响那一下之前 rise 秒 + 之后 tail 秒”，开头 0.1 秒淡入。"""
    hop = int(0.01 * SR); n = len(x) // hop
    db = 20 * np.log10(np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12))
    pk = int(np.argmax(db)) * hop
    s, e = max(0, pk - int(rise * SR)), min(len(x), pk + int(tail * SR))
    y = x[s:e].copy()
    fi = min(len(y), int(0.1 * SR)); y[:fi] *= np.linspace(0, 1, fi)
    fo = min(len(y), int(0.15 * SR)); y[-fo:] *= np.linspace(1, 0, fo)
    return y / (np.abs(y).max() + 1e-9) * 0.89


def crest(x, max_len):
    """按 audio_mix 的读法（去开头空白、截到 max）：最响 100ms RMS 比峰值低多少 dB。"""
    a = np.abs(x); on = int(np.argmax(a > a.max() * 10 ** (-36 / 20)))
    x = x[max(0, on - int(0.005 * SR)):][: int(max_len * SR)]
    k = int(0.1 * SR)
    loud = max(np.sqrt((x[i:i + k] ** 2).mean()) for i in range(0, max(1, len(x) - k), k // 4))
    return float(20 * np.log10(loud + 1e-9) - 20 * np.log10(np.abs(x).max() + 1e-9))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("name")
    ap.add_argument("--ref", required=True); ap.add_argument("--sfx", required=True)
    ap.add_argument("--max", type=float, default=2.0); ap.add_argument("--align", default="peak")
    ap.add_argument("--use", default="")
    ap.add_argument("--rise", type=float, default=0, help="riser 用：截最响前这么多秒（自动 align=peak）")
    a = ap.parse_args()
    mp = os.path.join(a.sfx, "sfx_map.json")
    smap = json.load(open(mp, encoding="utf-8"))
    r = smap[a.ref]
    if a.rise:
        y = rise_cut(load(a.src, 60), a.rise)
        a.align, a.max = "peak", len(y) / SR
    else:
        y = first_hit(load(a.src), a.max)
    fn = a.name + ".wav"
    raw = (np.clip(y, -1, 1) * 32767).astype("<i2").tobytes()
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-f", "s16le", "-ar", str(SR), "-ac", "1", "-i", "-", os.path.join(a.sfx, fn)], input=raw, check=True)
    g = r["gain"] + crest(load(os.path.join(a.sfx, r["file"])), r["max"]) - crest(y, a.max)
    smap[a.name] = {"file": fn, "max": round(min(a.max, len(y) / SR), 2), "align": a.align, "gain": round(g, 1),
                    "use": a.use or f"音效库：{os.path.basename(a.src)}", "source": a.src.replace("\\", "/")}
    json.dump(smap, open(mp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(f"{a.name}: {len(y) / SR:.2f}s, gain {g:.1f}（参照 {a.ref}）→ {mp}")


if __name__ == "__main__":
    main()
