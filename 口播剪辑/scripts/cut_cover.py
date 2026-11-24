# -*- coding: utf-8 -*-
"""剪口有没有被“新东西”盖住（11.24 学爆款：剪口上同时出新东西，跳剪就看不出来）。

爆款口播的做法：人物全屏时，每个跳剪口都正好有一样新东西同时出现——换景别（ALT）、关键词入场、
标题出现、切到画面/圆环。眼睛被新东西吸走，就看不出人跳了一下。圆环段人很小，剪口本来就不明显，不查。

剪口从 edl.json 算（和 cut_check.py 一样：keep 片段累计时长 / speed）；“新东西”从动效工程里读：
  - project.ts：MODES 的切换时间、ALT 的换景别时间、FULL_TITLES 里的 at / chipTimes / strike.at
  - hook.tsx：PUNCH 推近的起点
  - src 下所有 .tsx 里写死的 at={秒} / at: 秒 / times={[…]}（场景、关键词、逐字换、纸张……）
project.ts 里如果有非恒等的 SEGMAP（动画按“旧时间”写），剪口时间先换算成旧时间再比。

python cut_cover.py --edl 工作素材/edl.json --motion $M [--tol 0.12] [--times 12.3 45.6]
输出：全屏段里每个剪口最近的“新东西”和差多少秒；差超过 tol 的标 ⚠，写分镜时补一个 ALT 或关键词入场。
"""
import argparse
import glob
import json
import os
import re
import sys


def cuts_from_edl(path):
    e = json.load(open(path, encoding="utf-8"))
    sp = float(e.get("speed", 1.0))
    t, out = 0.0, []
    for k in e["keep"][:-1]:
        t += (k["e"] - k["s"]) / sp
        out.append(round(t, 3))
    return out


def block(src, name):
    """取 `export const NAME ... = [ ... ];` 的方括号内容（按括号配对）"""
    m = re.search(r"(?:export\s+)?const\s+" + name + r"\b[^=]*=\s*\[", src)
    if not m:
        return ""
    i, depth = m.end() - 1, 0
    for j in range(i, len(src)):
        if src[j] == "[":
            depth += 1
        elif src[j] == "]":
            depth -= 1
            if depth == 0:
                return src[i + 1:j]
    return ""


def nums(s):
    return [float(x) for x in re.findall(r"-?\d+(?:\.\d+)?", s)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--edl")
    ap.add_argument("--times", type=float, nargs="*", help="直接给剪口的成片秒数")
    ap.add_argument("--motion", required=True, help="动效工程目录（含 src/project.ts）")
    ap.add_argument("--tol", type=float, default=0.12, help="剪口和新东西相差多少秒以内算盖住（默认 0.12≈4 帧）")
    a = ap.parse_args()

    cuts = (cuts_from_edl(a.edl) if a.edl else []) + list(a.times or [])
    if not cuts:
        sys.exit("没有剪口：给 --edl 或 --times")
    src_dir = os.path.join(a.motion, "src")
    proj = open(os.path.join(src_dir, "project.ts"), encoding="utf-8").read()

    # 新时间 → 旧时间（SEGMAP）
    seg = block(proj, "SEGMAP")
    pairs = [nums(p) for p in re.findall(r"\[([^\[\]]+)\]", seg)]
    pairs = [p for p in pairs if len(p) == 2]
    def to_old(t):
        if not pairs:
            return t
        k = 0
        for i, (n, _) in enumerate(pairs):
            if t >= n:
                k = i
        return pairs[k][1] + (t - pairs[k][0])

    # 人物全屏区间
    modes = re.findall(r"\{\s*t:\s*(-?[\d.]+)\s*,\s*mode:\s*\"(full|pip)\"(?:\s*,\s*dur:\s*([\d.]+))?", block(proj, "MODES"))
    modes = [(float(t), m, float(d) if d else 0.62) for t, m, d in modes]
    def is_full(t):
        cur = None
        for mt, m, d in modes:
            if t >= mt:
                cur = m
        return cur == "full"

    def in_switch(t):
        """剪口落在全屏↔圆环的切换过渡里：人正在缩放，本身就盖住了"""
        return any(mt <= t <= mt + d for mt, m, d in modes)

    events = []  # (时间, 来源)
    for mt, m, _ in modes:
        events.append((mt, f"切{'全屏' if m == 'full' else '圆环'}"))
    for p in re.findall(r"\[([^\[\]]+)\]", block(proj, "ALT")):
        v = nums(p)
        if len(v) >= 2:
            events.append((v[0], f"ALT 换景别→{v[1]:+.2f}"))
    ft = block(proj, "FULL_TITLES")
    for m in re.finditer(r"\bat:\s*(-?[\d.]+)", ft):
        events.append((float(m.group(1)), "全屏标题/划掉"))
    for m in re.finditer(r"chipTimes:\s*\[([^\]]*)\]", ft):
        events += [(v, "累积标签") for v in nums(m.group(1))]
    hook = os.path.join(src_dir, "hook.tsx")
    if os.path.exists(hook):
        for p in re.findall(r"\[([^\[\]]+)\]", block(open(hook, encoding="utf-8").read(), "PUNCH")):
            v = nums(p)
            if v:
                events.append((v[0], "PUNCH 推近"))
    for f in glob.glob(os.path.join(src_dir, "**", "*.tsx"), recursive=True):
        s = open(f, encoding="utf-8").read()
        name = os.path.relpath(f, src_dir)
        for m in re.finditer(r"\bat=\{\s*(-?[\d.]+)\s*\}", s):
            events.append((float(m.group(1)), name))
        for m in re.finditer(r"\btimes=\{\s*\[([^\]]*)\]\s*\}", s):
            events += [(v, name + " times") for v in nums(m.group(1))]
    events.sort()
    if not events:
        sys.exit("工程里没读到任何时间点")

    print(f"剪口 {len(cuts)} 个；工程里读到 {len(events)} 个“新东西”时间点；容差 ±{a.tol:.2f}s")
    print("成片秒   动画秒   人物  最近的新东西（差多少秒）")
    bad = 0
    nfull = 0
    for c in sorted(cuts):
        t = to_old(c)
        full = is_full(t)
        near = min(events, key=lambda e: abs(e[0] - t))
        dt = near[0] - t
        if in_switch(t):
            print(f"{c:7.2f} {t:8.2f}  切换  —（正在全屏↔圆环过渡，算盖住）")
            continue
        if not full:
            print(f"{c:7.2f} {t:8.2f}  圆环  —（圆环段不查）")
            continue
        nfull += 1
        ok = abs(dt) <= a.tol + 1e-6
        bad += 0 if ok else 1
        print(f"{c:7.2f} {t:8.2f}  全屏  {near[1]} {near[0]:.2f}（{dt:+.2f}s）{'' if ok else '  ⚠ 没盖住'}")
    print(f"\n全屏段剪口 {nfull} 个，没盖住 {bad} 个。"
          + ("" if not bad else "  在那一刻补一个 ALT 换景别或关键词入场（或把剪口挪进圆环段）。"))


if __name__ == "__main__":
    main()
