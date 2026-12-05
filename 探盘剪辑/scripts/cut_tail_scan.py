# -*- coding: utf-8 -*-
"""按原片能量扫每个人声段的首尾，查“切掉半个字”。
python cut_tail_scan.py <main.json> <原素材目录> [--after 0.30] [--before 0.12]

为什么要它（11.27）：whisper 转写拼好的人声时，会按上下文把被切掉的字“脑补”回来，
verbatim_check 看不出截字。“喝茶聊天”的“天”（t 开头，前面有 0.1 秒闭塞静音，剪点落在静音里，整个字没了）、
“果……子”的“果”（第三声，又低又轻，被当成杂音剪掉）都是这样漏过去的。

输出每个段尾之后 / 段头之前有“说话级能量”的剪点。逐条判断：
- 是故意剪掉的下一句 / 重说 → 不用管；
- 是同一个字的后半（闭塞后的爆发、拖尾）→ 剪点往后放到能量掉进底噪；
- 很轻的一个音节 → 用音高判断是不是字（第三声低降，轻声在第三声后偏高），别当杂音。
同一素材首尾相接的两段不算剪点。
"""
import argparse
import json
import os
import subprocess

import numpy as np

SR, HOP = 16000, 160   # 10ms


def envelope(path):
    x = np.frombuffer(subprocess.run(["ffmpeg", "-v", "error", "-i", path, "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"],
                                     capture_output=True).stdout, np.float32)
    e = np.array([20 * np.log10(np.sqrt((x[i:i + HOP] ** 2).mean()) + 1e-9) for i in range(0, len(x) - HOP, HOP)])
    return e, float(np.percentile(e, 20)), float(np.percentile(e, 90))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("main")
    ap.add_argument("root")
    ap.add_argument("--after", type=float, default=0.30)
    ap.add_argument("--before", type=float, default=0.12)
    a = ap.parse_args()
    V = json.load(open(a.main, encoding="utf-8"))["voice"]
    cache = {}
    rows = []
    for i, v in enumerate(V):
        f, ss, to = v["file"], v["ss"], v["to"]
        if f not in cache:
            cache[f] = envelope(os.path.join(a.root, f))
        e, floor, sp = cache[f]
        thr = floor + 0.45 * (sp - floor)
        nxt = V[i + 1] if i + 1 < len(V) else None
        if not (nxt and nxt["file"] == f and abs(nxt["ss"] - to) < 0.02):
            seg = e[int(to * 100):int((to + a.after) * 100)]
            hit = np.where(seg > thr)[0]
            if len(hit):
                rows.append((v["t"] + (to - ss) / v.get("tempo", 1), "段尾", f, to, f"剪点后 {hit[0] / 100:.2f}s 有声音", seg.max() - floor))
        prv = V[i - 1] if i > 0 else None
        if not (prv and prv["file"] == f and abs(prv["to"] - ss) < 0.02):
            seg = e[max(0, int((ss - a.before) * 100)):int(ss * 100)]
            if len(seg) and seg.max() > thr:
                rows.append((v["t"], "段头", f, ss, f"剪点前 {a.before:.2f}s 内有声音", seg.max() - floor))
    print("成片秒  类型  素材  原片剪点  情况  比底噪高")
    for r in sorted(rows):
        print(f"{r[0]:7.2f}  {r[1]}  {r[2]}  {r[3]:.2f}  {r[4]}  {r[5]:.0f} dB")
    print(f"共 {len(V)} 段人声，要逐个看的 {len(rows)} 处。用 energy.py 打 10ms 能量表确认。")


if __name__ == "__main__":
    main()
