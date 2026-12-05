# -*- coding: utf-8 -*-
"""参考片拆解（2026-11-29 学 OpenMontage 的 video-reference-analyst，代码自己写）。
把用户发来的参考片按镜头切开，每个镜头出一条“开头 / 中间 / 结尾”三帧图，判断是实拍运动、轻推拉还是静止，
（可选）配上台词，最后生成一份按“5 个方面”填的拆解骨架，Claude 看图逐镜头填。

  python ref_breakdown.py <参考片.mp4> --out <目录> [--asr] [--model large-v3-turbo]

不负责下载：链接里的片子先让用户下好给本地文件（下载前要问用户）。
输出：<out>/shot_XX.jpg（每镜三帧）、<out>/shots_sheet.jpg（全片镜头总览）、<out>/拆解.md（骨架）、<out>/shots.json
拆解方法见 references/参考片拆解.md。
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def probe(path):
    j = json.loads(run(["ffprobe", "-v", "error", "-show_entries", "stream=codec_type,width,height,r_frame_rate:format=duration", "-of", "json", path]).stdout)
    v = next(s for s in j["streams"] if s["codec_type"] == "video")
    return float(j["format"]["duration"]), v["width"], v["height"]


def gray(path, fps, w, h):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps={fps},scale={w}:{h}:flags=area,format=gray", "-f", "rawvideo", "-"], stdout=subprocess.PIPE)
    b = p.stdout.read()
    p.wait()
    n = len(b) // (w * h)
    return np.frombuffer(b[: n * w * h], np.uint8).reshape(n, h, w).astype(np.float32)


def font(size):
    for f in ["C:/Windows/Fonts/msyhbd.ttc", "C:/Windows/Fonts/msyh.ttc", "C:/Windows/Fonts/simhei.ttf"]:
        if os.path.exists(f):
            return ImageFont.truetype(f, size)
    return ImageFont.load_default()


def grab(path, t, width, ratio):
    from io import BytesIO
    for tt in (t, t - 0.15, t - 0.4):  # 片尾最后几帧有时取不到，往前退一点再取
        p = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{max(0.0, tt):.3f}", "-i", path, "-frames:v", "1", "-vf", f"scale={width}:-2", "-f", "image2pipe", "-vcodec", "png", "-"], capture_output=True)
        if p.stdout:
            return Image.open(BytesIO(p.stdout)).convert("RGB")
    return Image.new("RGB", (width, int(width * ratio)), (40, 40, 40))


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--out", required=True)
    ap.add_argument("--asr", action="store_true")
    ap.add_argument("--model", default="large-v3-turbo")
    ap.add_argument("--min", type=float, default=0.3, help="最短镜头秒数")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    dur, W, H = probe(a.video)
    vertical = H >= W
    sw, sh = (90, 160) if vertical else (160, 90)
    fps = 15
    G = gray(a.video, fps, sw, sh)
    d = np.abs(np.diff(G, axis=0)).mean(axis=(1, 2))
    med = np.array([np.median(d[max(0, i - 15): i + 15]) for i in range(len(d))])
    # 切点：比前后 1 秒的中位数大 3 倍且 >10，或者绝对值 >28；硬切之外的叠化会被当成一段动作，不另切
    cuts = [0.0]
    for i, (x, m) in enumerate(zip(d, med)):
        t = (i + 1) / fps
        if (x > 28 or (x > 10 and x > 3 * m)) and t - cuts[-1] >= a.min:
            cuts.append(round(t, 3))
    if len(cuts) > 1 and dur - cuts[-1] < a.min:  # 片尾碎镜头并进前一个
        cuts.pop()
    cuts.append(dur)
    shots = []
    for i in range(len(cuts) - 1):
        s0, s1 = cuts[i], cuts[i + 1]
        i0, i1 = int(s0 * fps) + 1, max(int(s0 * fps) + 2, int(s1 * fps) - 1)
        m = float(d[i0:i1].mean()) if i1 > i0 else 0.0
        # 运动分类（原规则：一定要分清“视频片段 / 静图推拉 / 静止”，决定用实拍还是动画去复刻）
        kind = "静止画面" if m < 0.8 else "轻微运动（推拉 / 静图动画 / 字在动）" if m < 3 else "明显运动（实拍运动 / 大动画）"
        shots.append({"i": i + 1, "t0": round(s0, 2), "t1": round(s1, 2), "len": round(s1 - s0, 2), "motion": round(m, 2), "kind": kind, "text": ""})
    # 台词（可选）
    if a.asr:
        import whisper
        wav = os.path.join(a.out, "audio.wav")
        run(["ffmpeg", "-v", "error", "-y", "-i", a.video, "-ac", "1", "-ar", "16000", wav])
        r = whisper.load_model(a.model).transcribe(wav, language="zh", initial_prompt="以下是普通话，使用简体中文。", condition_on_previous_text=False)
        for seg in r["segments"]:
            mid = (seg["start"] + seg["end"]) / 2
            for s in shots:
                if s["t0"] <= mid < s["t1"]:
                    s["text"] += seg["text"].strip()
    # 每镜三帧
    tw = 300 if vertical else 420
    f = font(22)
    thumbs = []
    for s in shots:
        ts = [s["t0"] + s["len"] * k for k in (0.12, 0.5, 0.88)]
        ims = [grab(a.video, min(t, dur - 0.05), tw, H / W) for t in ts]
        th = ims[0].height
        strip = Image.new("RGB", (tw * 3 + 20, th + 44), (24, 24, 24))
        for j, (im, t) in enumerate(zip(ims, ts)):
            strip.paste(im, (j * (tw + 10), 44))
        ImageDraw.Draw(strip).text((8, 8), f"#{s['i']}  {s['t0']:.2f}–{s['t1']:.2f}s（{s['len']:.2f}s）· {s['kind']}", fill=(255, 220, 90), font=f)
        fn = os.path.join(a.out, f"shot_{s['i']:02d}.jpg")
        strip.save(fn, quality=88)
        thumbs.append(ims[1])
    # 全片总览
    cols = 8 if vertical else 6
    cw = 180 if vertical else 240
    ch = int(cw * (thumbs[0].height / thumbs[0].width)) if thumbs else 100
    rows = (len(thumbs) + cols - 1) // cols
    sheet = Image.new("RGB", (cols * cw, rows * (ch + 26)), (20, 20, 20))
    dr = ImageDraw.Draw(sheet)
    f2 = font(18)
    for k, (im, s) in enumerate(zip(thumbs, shots)):
        x, y = (k % cols) * cw, (k // cols) * (ch + 26)
        sheet.paste(im.resize((cw, ch)), (x, y + 26))
        dr.text((x + 4, y + 3), f"#{s['i']} {s['t0']:.1f}s {s['len']:.1f}s", fill=(255, 220, 90), font=f2)
    sheet.save(os.path.join(a.out, "shots_sheet.jpg"), quality=88)
    # 拆解骨架
    n = len(shots)
    lens = [s["len"] for s in shots]
    md = [f"# 参考片拆解：{os.path.basename(a.video)}", "",
          f"- 片长 {dur:.1f} 秒，{'竖' if vertical else '横'}屏 {W}×{H}；{n} 个镜头，平均 {np.mean(lens):.2f} 秒一个，每分钟切 {n / dur * 60:.0f} 次；最长 {max(lens):.1f} 秒（#{lens.index(max(lens)) + 1}），最短 {min(lens):.2f} 秒",
          f"- 运动：静止 {sum(1 for s in shots if s['kind'].startswith('静止'))} / 轻微 {sum(1 for s in shots if s['kind'].startswith('轻微'))} / 明显 {sum(1 for s in shots if s['kind'].startswith('明显'))} 个镜头",
          "", "## 总体（看完全片再写，两句以内）",
          "- **内容**：", "- **风格**：（节奏、画面处理、劲头，一句话）", "- **结构**：（几段、每段干什么、钩子在几秒）",
          "- **画面构成**：（多少是实拍 / 多少是动画或静图推拉 / 字在画面里占多少）", "",
          "## 逐镜头 5 个方面（每格都要写；不适用就写“无”，不许空着——空着是最常见的拆解失误）", "",
          "| # | 时间 | 运动 | 台词 | 主体 | 主体动作 | 场景（叠加层单列） | 取景 | 运镜 |", "|---|---|---|---|---|---|---|---|---|"]
    for s in shots:
        md.append(f"| {s['i']} | {s['t0']:.2f}–{s['t1']:.2f}（{s['len']:.2f}s） | {s['kind'][:4]} | {s['text'] or '无'} | | | 叠加层： ／ 场景： | | |")
    md += ["", "## 好在哪（2–3 条，要具体：钩子怎么下的、节奏怎么变的、转场怎么接的、字怎么配的）", "1. ", "2. ", "3. ", "",
           "## 能力对照（我们的积木能做哪些、缺什么、缺的要不要新写）", "| 参考片里的手法 | 我们用什么做 | 差距 |", "|---|---|---|", "|  |  |  |", "",
           "## 借什么、改什么（给 2–3 个方案，推荐一个）", "- 保留：（节奏 / 结构 / 钩子方式 / 语气）", "- 改掉：（题材、画面处理、角度、字的写法）", "- 先出一小段样片给用户看，认可了再全做", ""]
    with open(os.path.join(a.out, "拆解.md"), "w", encoding="utf-8") as fp:
        fp.write("\n".join(md))
    with open(os.path.join(a.out, "shots.json"), "w", encoding="utf-8") as fp:
        json.dump(shots, fp, ensure_ascii=False, indent=1)
    print(f"{n} 个镜头 → {a.out}/拆解.md、shots_sheet.jpg、shot_XX.jpg")


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
