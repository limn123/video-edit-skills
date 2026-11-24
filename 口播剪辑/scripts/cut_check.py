# -*- coding: utf-8 -*-
"""剪点逐个体检（思路来自 browser-use/video-use 的 timeline_view 自检）：
在【成片】上把每个剪点 / 插入点前后各 1.5 秒拉出来，拼成「胶片条 + 波形」图，并自动标出三类问题：
  1. 剪点上还有声音（人声没落在静音谷里 → 可能截字、叠字、吞字）
  2. 剪点附近有咔哒/爆音（高频能量突然冲高）
  3. 单帧闪烁或黑帧（剪拼、转场、插入衔接出错）
自动判断只是“去听/去看这里”，最后以复听为准。我们听不到声音，所以把数字报出来。

剪点从哪来（三选一）：
  --edl  edl.json        口播：keep 片段 + speed，成片剪点 = 累计时长 / speed（钩子前置等也都在 keep 顺序里）
  --main main.json       探盘：base 段与段的接缝（声画都断，算“剪点”）+ ins 插入的起止（只换画面，算“插入”）
  --times 12.3 45.6 ...  直接给成片秒数
  --offset 秒            成片前面另加了片头时，把剪点整体往后挪
  --audio 人声.wav       推荐：用人声分轨查声音（时间轴与成片一致）。不给就用成片混音，插入点上配的嗖/快门
                         会被当成咔哒，所以用混音时插入点不报咔哒。口播用 工作素材/voice.wav，探盘用 audio_mix 出的人声分轨

python cut_check.py 成片.mp4 --edl 工作素材/edl.json --out 工作素材/look/cuts
python cut_check.py 成片_1080.mp4 --main $M/src/data/main.json --out ../cuts
输出：每个剪点一张 cut_XX_秒.jpg、问题在前的总览图 总览_N.jpg、报告 剪点报告.txt
"""
import argparse
import json
import os
import subprocess
import sys

import numpy as np
from PIL import Image, ImageDraw, ImageFont

SR = 48000
HERE = os.path.dirname(os.path.abspath(__file__))
FONT_CANDIDATES = [
    os.path.join(HERE, "..", "assets", "fonts", "NotoSansSC-Medium.otf"),
    os.path.join(HERE, "..", "motion-template", "public", "fonts", "NotoSansSC-Medium.otf"),
    "C:/Windows/Fonts/msyh.ttc",
    "C:/Windows/Fonts/simhei.ttf",
]


def font(size):
    for p in FONT_CANDIDATES:
        if os.path.exists(p):
            try:
                return ImageFont.truetype(p, size)
            except OSError:
                pass
    return ImageFont.load_default()


def probe(video):
    r = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                        "stream=width,height,r_frame_rate:format=duration", "-of", "json", video],
                       capture_output=True, text=True, encoding="utf-8")
    d = json.loads(r.stdout)
    st = d["streams"][0]
    n, m = st["r_frame_rate"].split("/")
    return st["width"], st["height"], float(n) / float(m), float(d["format"]["duration"])


def boundaries(a, dur):
    out = []  # (成片秒, 类型)
    if a.edl:
        e = json.load(open(a.edl, encoding="utf-8"))
        sp = float(e.get("speed", 1.0))
        t = 0.0
        for k in e["keep"][:-1]:
            t += (k["e"] - k["s"]) / sp
            out.append((t, "剪点"))
    if a.main:
        m = json.load(open(a.main, encoding="utf-8"))
        for b in m.get("base", [])[1:]:
            out.append((b["t0"], "剪点"))
        for s in m.get("ins", []):
            out.append((s["t0"], "插入"))
            out.append((s["t1"], "插入"))
    for t in a.times or []:
        out.append((t, "剪点"))
    out = [(t + a.offset, k) for t, k in out]
    out = [(t, k) for t, k in out if 0.2 < t < dur - 0.2]
    out.sort()
    merged = []  # 0.1 秒内的合并（剪点优先）
    for t, k in out:
        if merged and t - merged[-1][0] < 0.1:
            if k == "剪点":
                merged[-1] = (merged[-1][0], "剪点")
            continue
        merged.append((t, k))
    return merged


def read_audio(video, t0, t1):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t0:.3f}", "-t", f"{t1 - t0:.3f}", "-i", video,
                        "-vn", "-ac", "1", "-ar", str(SR), "-f", "f32le", "-"], capture_output=True)
    return np.frombuffer(r.stdout, dtype=np.float32)


def read_frames(video, t0, t1, w, h):
    r = subprocess.run(["ffmpeg", "-v", "error", "-ss", f"{t0:.3f}", "-t", f"{t1 - t0:.3f}", "-i", video,
                        "-an", "-vf", f"scale={w}:{h}", "-pix_fmt", "rgb24", "-f", "rawvideo", "-"],
                       capture_output=True)
    n = len(r.stdout) // (w * h * 3)
    return np.frombuffer(r.stdout[: n * w * h * 3], dtype=np.uint8).reshape(n, h, w, 3)


def db(x):
    return 20 * np.log10(max(float(x), 1e-9))


def analyse(audio, frames, t, a0, f0, fps, kind, voice_only=False):
    flags, info = [], {}
    # —— 声音：剪点 ±20ms 的电平，相对这段窗口里说话的电平 ——
    hop = int(0.02 * SR)
    if len(audio) > hop * 4:
        nfr = len(audio) // hop
        rms = np.sqrt(np.mean(audio[: nfr * hop].reshape(nfr, hop) ** 2, axis=1) + 1e-12)
        speech = np.percentile(rms, 95)
        c = int((t - a0) * SR)
        seg = audio[max(0, c - hop): c + hop]
        at_cut = np.sqrt(np.mean(seg ** 2) + 1e-12) if len(seg) else 1e-9
        rel = db(at_cut) - db(speech)
        info["剪点电平"] = f"{rel:+.1f} dB（相对说话）"
        if kind == "剪点" and db(speech) > -45 and rel > -14:
            flags.append(f"剪点上有声音（{rel:+.0f} dB），可能截字/叠字，去听")
        # —— 咔哒：一阶差分（高频）在 5ms 帧上的能量，剪点 ±15ms 的峰值 vs 整窗中位数 ——
        d = np.diff(audio)
        h5 = int(0.005 * SR)
        n5 = len(d) // h5
        hf = np.sqrt(np.mean(d[: n5 * h5].reshape(n5, h5) ** 2, axis=1) + 1e-12)
        ci = c // h5
        near = hf[max(0, ci - 3): ci + 4]
        if len(near):
            ratio = db(near.max()) - db(np.median(hf))
            info["高频冲击"] = f"{ratio:.1f} dB"
            ctx = np.concatenate([hf[max(0, ci - 40): max(0, ci - 3)], hf[ci + 4: ci + 40]])
            local = db(np.percentile(ctx, 90)) if len(ctx) else -200
            if (kind == "剪点" or voice_only) and ratio > 22 and db(near.max()) - local > 8:
                flags.append(f"剪点附近高频突然冲高 {ratio:.0f} dB，可能有咔哒声，戴耳机听")
    # —— 画面：剪点 ±0.5 秒逐帧亮度，找孤立的单帧闪/黑帧 ——
    if len(frames) >= 3:
        luma = frames.reshape(len(frames), -1, 3).mean(axis=1) @ np.array([0.299, 0.587, 0.114])
        times = f0 + np.arange(len(frames)) / fps
        sel = np.where(np.abs(times - t) <= 0.5)[0]
        for i in sel:
            if 0 < i < len(luma) - 1:
                if luma[i] - luma[i - 1] > 30 and luma[i] - luma[i + 1] > 30:
                    flags.append(f"{times[i]:.2f}s 单帧闪白")
                if luma[i - 1] - luma[i] > 30 and luma[i + 1] - luma[i] > 30:
                    flags.append(f"{times[i]:.2f}s 单帧闪黑")
            if luma[i] < 10:
                flags.append(f"{times[i]:.2f}s 黑帧")
        info["亮度跳变"] = f"{np.max(np.abs(np.diff(luma[sel]))) if len(sel) > 1 else 0:.0f}"
    return sorted(set(flags), key=flags.index), info


def draw(video_frames, f0, fps, audio, a0, t, win, kind, flags, info, nshow=8):
    fw = 1600 // nshow
    fh = int(fw * video_frames.shape[1] / video_frames.shape[2]) if len(video_frames) else 240
    W, WH, TH = fw * nshow, 220, 120
    img = Image.new("RGB", (W, TH + fh + WH), (24, 24, 24))
    dr = ImageDraw.Draw(img)
    f_big, f_small = font(30), font(22)
    head = f"{kind}  {t:.2f}s" + ("    ⚠ " + " / ".join(flags) if flags else "    ✓ 未发现明显问题")
    dr.text((14, 10), head, fill=(255, 120, 90) if flags else (140, 220, 140), font=f_big)
    dr.text((14, 62), "   ".join(f"{k}: {v}" for k, v in info.items()), fill=(200, 200, 200), font=f_small)
    # 胶片条：剪点前 nshow/2 张、后 nshow/2 张，越靠近剪点越密
    if len(video_frames):
        half = nshow // 2
        offs = [-win * (1 - i / half) ** 1.6 for i in range(half)] + [win * ((i + 1) / half) ** 1.6 for i in range(half)]
        offs = [o if abs(o) > 1 / fps else (-1 / fps if o < 0 else 0) for o in offs]
        for j, o in enumerate(offs):
            idx = int(round((t + o - f0) * fps))
            idx = min(max(idx, 0), len(video_frames) - 1)
            tile = Image.fromarray(video_frames[idx]).resize((fw, fh))
            img.paste(tile, (j * fw, TH))
            dr.text((j * fw + 6, TH + 4), f"{o:+.2f}s", fill=(255, 255, 0), font=f_small)
        dr.line([(half * fw, TH), (half * fw, TH + fh)], fill=(255, 40, 40), width=4)
    # 波形
    y0 = TH + fh
    if len(audio):
        n = W
        step = max(1, len(audio) // n)
        a = audio[: step * n].reshape(-1, step) if len(audio) >= step * n else audio.reshape(-1, 1)
        mx, mn = a.max(axis=1), a.min(axis=1)
        mid = y0 + WH // 2
        for x in range(len(mx)):
            dr.line([(x, mid - mx[x] * WH * 0.48), (x, mid - mn[x] * WH * 0.48)], fill=(110, 170, 255))
        cx = int((t - a0) / (len(audio) / SR) * W)
        dr.line([(cx, y0), (cx, y0 + WH)], fill=(255, 40, 40), width=3)
    return img


def overview(paths_flagged, out_dir):
    pages, per = [], 6
    for p in range(0, len(paths_flagged), per):
        ims = [Image.open(x) for x in paths_flagged[p: p + per]]
        w = ims[0].width // 2
        hs = [im.height // 2 for im in ims]
        page = Image.new("RGB", (w * 2, max(hs) * ((len(ims) + 1) // 2)), (0, 0, 0))
        for i, im in enumerate(ims):
            page.paste(im.resize((w, hs[i])), ((i % 2) * w, (i // 2) * max(hs)))
        path = os.path.join(out_dir, f"总览_{p // per + 1}.jpg")
        page.save(path, quality=85)
        pages.append(path)
    return pages


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--edl")
    ap.add_argument("--main")
    ap.add_argument("--times", type=float, nargs="*")
    ap.add_argument("--offset", type=float, default=0.0)
    ap.add_argument("--window", type=float, default=1.5)
    ap.add_argument("--audio", help="人声分轨 wav（推荐）")
    ap.add_argument("--out", required=True)
    a = ap.parse_args()
    if not (a.edl or a.main or a.times):
        sys.exit("要给 --edl / --main / --times 之一")
    os.makedirs(a.out, exist_ok=True)
    W, H, fps, dur = probe(a.video)
    sw = 200
    sh = int(sw * H / W) // 2 * 2
    cuts = boundaries(a, dur)
    print(f"{len(cuts)} 个剪点/插入点，成片 {dur:.1f}s {W}x{H} {fps:.0f}fps")
    rows, flagged, clean = [], [], []
    for i, (t, kind) in enumerate(cuts):
        a0, a1 = max(0, t - a.window), min(dur, t + a.window)
        audio = read_audio(a.audio or a.video, a0, a1)
        frames = read_frames(a.video, a0, a1, sw, sh)
        flags, info = analyse(audio, frames, t, a0, a0, fps, kind, voice_only=bool(a.audio))
        img = draw(frames, a0, fps, audio, a0, t, a.window, kind, flags, info)
        p = os.path.join(a.out, f"cut_{i + 1:02d}_{t:07.2f}s.jpg")
        img.save(p, quality=85)
        (flagged if flags else clean).append(p)
        rows.append(f"{i + 1:02d}  {t:7.2f}s  {kind}  " + ("⚠ " + "；".join(flags) if flags else "✓") +
                    "    " + "  ".join(f"{k}={v}" for k, v in info.items()))
        print(rows[-1])
    pages = overview(flagged + clean, a.out) if rows else []
    rep = os.path.join(a.out, "剪点报告.txt")
    with open(rep, "w", encoding="utf-8") as f:
        f.write(f"{a.video}\n{len(cuts)} 个点，{len(flagged)} 个要复查\n\n" + "\n".join(rows) + "\n")
    print(f"\n要复查 {len(flagged)} 个；报告 {rep}；总览 {len(pages)} 页（有问题的排在前面）")


if __name__ == "__main__":
    main()
