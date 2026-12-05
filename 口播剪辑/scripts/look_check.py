# -*- coding: utf-8 -*-
"""画面自检（2026-11-29 学 OpenMontage 的 visual_qa + slideshow_risk，代码自己写）。跟 qa_check.py 互补：
qa_check 查流信息 / 解码 / 黑帧 / 响度 / 转写比对；这里查“看起来对不对”：

  python look_check.py <成片.mp4> --out <目录> [--mode koubo|tanpan|vibe] [--plan 分镜.json] [--lufs -13]

1. 技术：分辨率 / 帧率 / 像素格式 / 有没有标 bt709（全屏不加滤镜那条要求 --color-space=bt709）/ 有没有音轨
2. 白闪、黑场：亮度 >245 或 <12 持续超过 0.3 秒（片头片尾 0.3 秒内不算；有意的闪白一般 <0.15 秒）
3. 静止过久：画面几乎不动超过 3 秒（爆款规则：静止别超过 3 秒）
4. 太久没新画面：两次明显画面变化（切镜 / 大动作）之间超过 N 秒（口播 6、探盘 15、vibe 8）
5. 画面重复：按镜头切开，每个镜头取一张缩略指纹，算有多少镜头长得几乎一样
6. 声音：整体响度（默认目标 -13 LUFS，±1.5 以内算对）、真峰 >-1 dBTP 算爆、中途静音 >0.8 秒
7. 字压脸：每 0.5 秒找脸（OpenCV），脸框里有“白字 / 黄字 + 黑投影”的像素超过 1.2% 就记一条并存图（会有误报，要看图）
8. “像幻灯片”打分（OpenMontage 的 6 个方面，0–5 分越低越好，平均 <2 强、<3 可以、<4 要改、≥4 不行）：
   视频里能量的 3 项——重复、动得少、节奏拖；分镜里才看得出的 3 项（装饰性、没有镜头意图、靠字撑）用 --plan 给分镜 JSON：
   [{"类型": "实拍|动画|字卡|数字卡|清单|纯字|人物", "描述": "…", "景别": "近|中|远|特写", "运镜": "固定|推|拉|摇|移",
     "意图": "这一镜为什么这样拍（没有就空）", "作用": "这一镜交代什么信息 / 推进什么"}, …]
结果：<out>/look_report.md + look_report.json + 问题帧截图。
"""
import argparse
import json
import os
import re
import subprocess
import sys
from collections import Counter

import numpy as np

SW, SH = 144, 256  # 竖版缩略（横版自动换）


def run(cmd):
    return subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")


def probe(path):
    j = json.loads(run(["ffprobe", "-v", "error", "-show_entries",
                        "stream=codec_type,codec_name,width,height,r_frame_rate,pix_fmt,color_primaries,color_transfer,color_space,sample_rate,channels:format=duration",
                        "-of", "json", path]).stdout)
    v = next((s for s in j["streams"] if s["codec_type"] == "video"), {})
    a = [s for s in j["streams"] if s["codec_type"] == "audio"]
    num, den = (v.get("r_frame_rate", "0/1").split("/") + ["1"])[:2]
    return {"dur": float(j["format"]["duration"]), "w": v.get("width"), "h": v.get("height"), "fps": float(num) / float(den or 1),
            "vcodec": v.get("codec_name"), "pix": v.get("pix_fmt"), "prim": v.get("color_primaries"), "trc": v.get("color_transfer"),
            "space": v.get("color_space"), "audio": [(s.get("codec_name"), s.get("sample_rate"), s.get("channels")) for s in a]}


def frames_gray(path, fps, w, h):
    p = subprocess.Popen(["ffmpeg", "-v", "error", "-i", path, "-vf", f"fps={fps},scale={w}:{h}:flags=area,format=gray", "-f", "rawvideo", "-"],
                         stdout=subprocess.PIPE)
    buf = p.stdout.read()
    p.wait()
    n = len(buf) // (w * h)
    return np.frombuffer(buf[: n * w * h], np.uint8).reshape(n, h, w).astype(np.float32)


def spans(mask, dt, min_len):
    out, s = [], None
    for i, m in enumerate(list(mask) + [False]):
        if m and s is None:
            s = i
        if not m and s is not None:
            if (i - s) * dt >= min_len:
                out.append((round(s * dt, 2), round(i * dt, 2)))
            s = None
    return out


def audio_stats(path):
    r = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "ebur128=peak=true", "-f", "null", "-"]).stderr
    I = re.findall(r"I:\s+(-?[\d.]+) LUFS", r)
    P = re.findall(r"Peak:\s+(-?[\d.]+) dBFS", r)
    s = run(["ffmpeg", "-hide_banner", "-nostats", "-i", path, "-af", "silencedetect=noise=-45dB:d=0.8", "-f", "null", "-"]).stderr
    st = [float(x) for x in re.findall(r"silence_start: (-?[\d.]+)", s)]
    en = [float(x) for x in re.findall(r"silence_end: ([\d.]+)", s)]
    return (float(I[-1]) if I else None), (float(P[-1]) if P else None), list(zip(st, en + [None] * (len(st) - len(en))))


def is_face(small, x, y, w, h):
    """Haar 会把胸前的字幕当成脸（11.29 实测 6/6 都是误报）：脸框里肤色像素要 ≥35%，字和衣服过不了"""
    import cv2
    roi = cv2.cvtColor(small[y:y + h, x:x + w], cv2.COLOR_BGR2YCrCb)
    cr, cb = roi[..., 1].astype(int), roi[..., 2].astype(int)
    skin = (cr > 135) & (cr < 180) & (cb > 80) & (cb < 135)
    return float(skin.mean()) >= 0.35


def face_text_check(path, dur, out_dir, step=0.5):
    import cv2
    cas = cv2.CascadeClassifier(os.path.join(cv2.data.haarcascades, "haarcascade_frontalface_alt2.xml"))
    cap = cv2.VideoCapture(path)
    fps = cap.get(cv2.CAP_PROP_FPS) or 30
    hits, t = [], 0.3
    while t < dur - 0.2:
        cap.set(cv2.CAP_PROP_POS_MSEC, t * 1000)
        ok, fr = cap.read()
        if not ok:
            break
        sc = 540 / fr.shape[1]
        small = cv2.resize(fr, (540, int(fr.shape[0] * sc)))
        g = cv2.cvtColor(small, cv2.COLOR_BGR2GRAY)
        faces = [f for f in cas.detectMultiScale(g, 1.1, 5, minSize=(50, 50)) if is_face(small, *f)]
        faces = sorted(faces, key=lambda f: -f[2] * f[3])[:1]  # 只认最大的那张脸（出镜人）
        if len(faces):
            b, gch, r = small[..., 0].astype(int), small[..., 1].astype(int), small[..., 2].astype(int)
            white = (b > 225) & (gch > 225) & (r > 225)
            yellow = (r > 210) & (gch > 165) & (b < 120)
            dark = cv2.dilate(((b < 60) & (gch < 60) & (r < 60)).astype(np.uint8), np.ones((5, 5), np.uint8)) > 0
            textish = (white | yellow) & dark
            for (x, y, w, h) in faces:
                x0, y0 = max(0, x - w // 10), max(0, y - h // 8)
                x1, y1 = min(small.shape[1], x + w + w // 10), min(small.shape[0], y + h + h // 6)
                ratio = float(textish[y0:y1, x0:x1].mean())
                if ratio > 0.012:
                    shot = small.copy()
                    cv2.rectangle(shot, (x0, y0), (x1, y1), (0, 0, 255), 2)
                    fn = os.path.join(out_dir, f"face_{t:06.2f}.jpg")
                    cv2.imwrite(fn, shot)
                    hits.append({"t": round(t, 2), "ratio": round(ratio, 4), "img": fn})
                    break
        t += step
    cap.release()
    return hits


def shot_cuts(diff, dt, thr):
    cuts = [0.0]
    for i, d in enumerate(diff):
        if d > thr and (i + 1) * dt - cuts[-1] > 0.25:
            cuts.append(round((i + 1) * dt, 2))
    return cuts


def score_plan(shots):
    """OpenMontage slideshow_risk 的 6 个方面，字段换成中文分镜表"""
    n = len(shots)
    dims = {}
    if n < 3:
        dims["重复"] = (0.0, "镜头太少，不评")
    else:
        types = Counter(s.get("类型", "?") for s in shots)
        top, cnt = types.most_common(1)[0]
        desc = [str(s.get("描述", ""))[:25] for s in shots]
        sizes = Counter(s.get("景别", "?") for s in shots)
        sc, why = 0.0, []
        if cnt / n > 0.7:
            sc += 2.0; why.append(f"“{top}”占 {cnt / n:.0%}")
        if len(set(desc)) / n < 0.6:
            sc += 1.5; why.append(f"描述只有 {len(set(desc)) / n:.0%} 不重样")
        if sizes.most_common(1)[0][1] / n > 0.6:
            sc += 1.5; why.append(f"同一景别占 {sizes.most_common(1)[0][1] / n:.0%}")
        dims["重复"] = (min(5.0, sc), "；".join(why) or "变化够")
    deco = sum(1 for s in shots if not s.get("作用") and not s.get("意图")) / n
    dims["装饰性"] = (round(min(5.0, deco * 5), 1), f"{deco:.0%} 的镜头既没写作用也没写意图")
    moving = [s for s in shots if s.get("运镜") not in (None, "", "固定", "无")]
    if not moving:
        dims["运镜没目的"] = (1.5, "全是固定镜头（静态风格可以接受）")
    else:
        bad = sum(1 for s in moving if not s.get("意图")) / len(moving)
        dims["运镜没目的"] = (round(min(5.0, bad * 4), 1), f"{bad:.0%} 的运镜镜头没写为什么动")
    intent = sum(1 for s in shots if s.get("意图")) / n
    dims["没有镜头意图"] = (round(min(5.0, (1 - intent) * 5), 1), f"{intent:.0%} 的镜头写了意图")
    txt = sum(1 for s in shots if s.get("类型") in ("字卡", "数字卡", "清单", "纯字")) / n
    dims["靠字撑"] = (4.0 if txt > 0.6 else 2.5 if txt > 0.4 else 1.0 if txt > 0.2 else 0.0, f"{txt:.0%} 是纯字 / 数字卡")
    return dims


def verdict(avg):
    return "强" if avg < 2 else "可以" if avg < 3 else "要改" if avg < 4 else "不行，先改再合成"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("video")
    ap.add_argument("--out", required=True)
    ap.add_argument("--mode", default="koubo", choices=["koubo", "tanpan", "vibe"])
    ap.add_argument("--plan")
    ap.add_argument("--lufs", type=float, default=-13.0)
    ap.add_argument("--no-face", action="store_true")
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    info = probe(a.video)
    rep, issues = ["# 画面自检", f"文件：{a.video}", ""], []

    # 1 技术
    rep.append("## 1 技术参数")
    rep.append(f"- {info['w']}×{info['h']}，{info['fps']:.2f} fps，{info['vcodec']} / {info['pix']}，{info['dur']:.2f} 秒")
    rep.append(f"- 色彩标记：primaries={info['prim']} transfer={info['trc']} space={info['space']}")
    rep.append(f"- 音轨：{info['audio'] or '没有'}")
    want = {"koubo": [(1080, 1920), (2160, 3840)], "tanpan": [(1080, 1920), (2160, 3840)], "vibe": [(1920, 1080), (3840, 2160)]}[a.mode]
    if (info["w"], info["h"]) not in want:
        issues.append(f"分辨率 {info['w']}×{info['h']} 不是 {want}")
    if info["pix"] != "yuv420p":
        issues.append(f"像素格式 {info['pix']}（手机端最稳是 yuv420p；yuvj420p 是全范围色，从 jpeg 序列合成时常见，要转成 tv 范围：scale=in_range=full:out_range=tv,format=yuv420p）")
    if info["space"] not in ("bt709", None) or (info["prim"] and info["prim"] != "bt709"):
        issues.append("色彩没标 bt709（Remotion 要加 --color-space=bt709；ffmpeg 7 以后命令行的 -color_primaries 会被忽略，要在滤镜最后加 setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709）")
    elif info["prim"] is None:
        issues.append("色彩没有完整标记（primaries / transfer 是 unknown）：ffmpeg 合成时在滤镜最后加 setparams=range=tv:color_primaries=bt709:color_trc=bt709:colorspace=bt709（11.29 实测 ffmpeg 8 只认这个）")
    if not info["audio"]:
        issues.append("没有音轨")

    # 2–5 画面
    vertical = (info["h"] or 1) >= (info["w"] or 1)
    w, h = (SW, SH) if vertical else (SH, SW)
    fps = 10
    G = frames_gray(a.video, fps, w, h)
    dt = 1 / fps
    mean = G.mean(axis=(1, 2))
    D = np.abs(np.diff(G, axis=0)) if len(G) > 1 else np.zeros((0, h, w))
    diff = D.mean(axis=(1, 2))
    # 分块（竖屏 8×14、横屏 14×8）：一个词在滚、一条线在画，整屏变化很小但局部很大（11.29 用样片校准）
    bx, by = (8, 14) if vertical else (14, 8)
    bw_, bh_ = w // bx, h // by
    blk = D[:, : bh_ * by, : bw_ * bx].reshape(len(D), by, bh_, bx, bw_).mean(axis=(2, 4)).reshape(len(D), -1) if len(D) else np.zeros((0, 1))
    bmax = blk.max(axis=1) if len(blk) else np.zeros(0)
    edge = 0.3
    keep = (np.arange(len(mean)) * dt > edge) & (np.arange(len(mean)) * dt < info["dur"] - edge)
    white = spans((mean > 245) & keep, dt, 0.3)
    black = spans((mean < 12) & keep, dt, 0.3)
    static = spans(np.r_[(diff < 0.6) & (bmax < 1.5), False] & keep, dt, 3.0)
    gap_lim = {"koubo": 6.0, "tanpan": 15.0, "vibe": 8.0}[a.mode]
    # “新画面”= 明显的跳变（切镜 / 景别快切 / 换字）或一段持续的大动作。
    # 跳变按局部比较：比前后 1 秒的中位数大 2.5 倍且 >2.5，或者绝对值 >14（11.29 用 11.24 口播成片校准：推近 6% 的景别快切约 3–12）
    med = np.array([np.median(diff[max(0, i - 10): i + 10]) for i in range(len(diff))]) if len(diff) else diff
    bmed = np.array([np.median(bmax[max(0, i - 10): i + 10]) for i in range(len(bmax))]) if len(bmax) else bmax
    active = [(d > 14) or (d > 2.5 and d > 2.5 * m) or (m > 3.0) or (b > 12 and b > 3 * bm) for d, m, b, bm in zip(diff, med, bmax, bmed)]
    events = [0.0] + [round((i + 1) * dt, 2) for i, act in enumerate(active) if act] + [info["dur"]]
    ev = [events[0]]
    for e in events[1:]:
        if e - ev[-1] > 0.4:
            ev.append(e)
    gaps = [(ev[i], ev[i + 1]) for i in range(len(ev) - 1) if ev[i + 1] - ev[i] > gap_lim]
    cuts = shot_cuts(diff, dt, 28)
    rep += ["", "## 2–5 画面"]
    rep.append(f"- 白闪 >0.3 秒：{white or '没有'}")
    rep.append(f"- 黑场 >0.3 秒：{black or '没有'}")
    rep.append(f"- 静止超过 3 秒：{static or '没有'}")
    rep.append(f"- 超过 {gap_lim:.0f} 秒没有明显新画面：{gaps or '没有'}（共检到 {len(ev) - 2} 次画面变化，平均每 {info['dur'] / max(1, len(ev) - 2):.1f} 秒一次）")
    for s in white:
        issues.append(f"{s[0]}–{s[1]} 秒白闪偏长")
    for s in black:
        issues.append(f"{s[0]}–{s[1]} 秒黑场")
    for s in static:
        issues.append(f"{s[0]}–{s[1]} 秒画面几乎不动（{s[1] - s[0]:.1f} 秒）")
    for g in gaps:
        issues.append(f"{g[0]}–{g[1]} 秒 {g[1] - g[0]:.1f} 秒没有新画面")
    # 重复：每个镜头中间一帧的指纹
    sig = []
    for i in range(len(cuts)):
        s0, s1 = cuts[i], cuts[i + 1] if i + 1 < len(cuts) else info["dur"]
        k = min(len(G) - 1, int(((s0 + s1) / 2) / dt))
        f = G[k][:: max(1, h // 18), :: max(1, w // 10)]
        f = (f - f.mean()) / (f.std() + 1e-6)
        sig.append(f.ravel())
    dup = 0
    for i in range(len(sig)):
        for j in range(len(sig)):
            if i != j and abs(i - j) > 1 and len(sig[i]) == len(sig[j]) and float(np.mean(sig[i] * sig[j])) > 0.92:
                dup += 1
                break
    rep.append(f"- 切成 {len(cuts)} 个镜头，其中 {dup} 个和别的（不相邻）镜头几乎一样")

    # 6 声音
    I, P, sil = audio_stats(a.video)
    rep += ["", "## 6 声音", f"- 整体响度 {I} LUFS（目标 {a.lufs}），真峰 {P} dBFS"]
    if I is not None and abs(I - a.lufs) > 1.5:
        issues.append(f"响度 {I} LUFS，离目标 {a.lufs} 超过 1.5")
    if P is not None and P > -1.0:
        issues.append(f"真峰 {P} dBFS，可能爆音（压到 -1 以下）")
    mid_sil = [(round(s, 2), round(e, 2) if e else None) for s, e in sil if s > 0.3 and (e or info["dur"]) < info["dur"] - 0.5]
    rep.append(f"- 中途静音 >0.8 秒：{mid_sil or '没有'}")
    for s in mid_sil:
        issues.append(f"{s[0]}–{s[1]} 秒静音")

    # 7 压脸
    hits = [] if a.no_face or a.mode == "vibe" else face_text_check(a.video, info["dur"], a.out)
    rep += ["", "## 7 字压脸（疑似，要看图）", f"- {len(hits)} 处" + ("：" + "、".join(f"{x['t']}s" for x in hits[:30]) if hits else "")]
    if hits:
        issues.append(f"{len(hits)} 处疑似字压脸，看 {a.out}/face_*.jpg")

    # 8 像幻灯片
    rep += ["", "## 8 像幻灯片打分（0–5，越低越好）"]
    dims = {}
    ratio_dup = dup / max(1, len(cuts))
    dims["重复"] = (round(min(5.0, ratio_dup * 6 + (1.5 if len(cuts) < max(3, info["dur"] / 10) else 0)), 1),
                  f"{dup}/{len(cuts)} 个镜头和别处几乎一样" + ("；镜头太少" if len(cuts) < max(3, info["dur"] / 10) else ""))
    st_score = sum(1.0 + max(0.0, (s[1] - s[0] - 3) / 2) * 0.5 for s in static)
    dims["动得少"] = (round(min(5.0, st_score), 1), f"{len(static)} 段静止超过 3 秒")
    dims["节奏拖"] = (round(min(5.0, len(gaps) * 1.2), 1), f"{len(gaps)} 段超过 {gap_lim:.0f} 秒没有新画面")
    if a.plan:
        with open(a.plan, encoding="utf-8") as f:
            for k, v in score_plan(json.load(f)).items():
                dims["分镜·" + k] = v
    else:
        rep.append("- （装饰性 / 镜头意图 / 靠字撑要看分镜，加 --plan 分镜.json）")
    for k, (s, why) in dims.items():
        rep.append(f"- {k}：{s}（{why}）")
    avg = sum(v[0] for v in dims.values()) / len(dims)
    rep.append(f"- **平均 {avg:.2f} → {verdict(avg)}**")
    if avg >= 3:
        issues.append(f"像幻灯片打分 {avg:.2f}（{verdict(avg)}）")

    # 抽帧
    import shutil
    pts = [1.0, info["dur"] * 0.25, info["dur"] * 0.5, info["dur"] * 0.75, max(0.0, info["dur"] - 1.0)]
    files = []
    for i, t in enumerate(pts):
        fn = os.path.join(a.out, f"look_{i}_{t:.1f}s.jpg")
        run(["ffmpeg", "-v", "error", "-y", "-ss", f"{t:.2f}", "-i", a.video, "-frames:v", "1", "-vf", "scale=360:-2", fn])
        files.append(fn)
    sheet = os.path.join(a.out, "look_sheet.jpg")
    run(["ffmpeg", "-v", "error", "-y"] + sum([["-i", f] for f in files], []) + ["-filter_complex", f"hstack=inputs={len(files)}", sheet])

    rep = rep[:3] + ["## 要处理的", *(f"- {x}" for x in issues), "- （没有）" if not issues else "", ""] + rep[3:] + ["", f"抽帧拼图：{sheet}"]
    with open(os.path.join(a.out, "look_report.md"), "w", encoding="utf-8") as f:
        f.write("\n".join(rep) + "\n")
    with open(os.path.join(a.out, "look_report.json"), "w", encoding="utf-8") as f:
        json.dump({"info": info, "issues": issues, "white": white, "black": black, "static": static, "gaps": gaps, "cuts": cuts,
                   "dup": dup, "lufs": I, "peak": P, "silence": mid_sil, "face": hits, "slideshow": {k: v for k, v in dims.items()}, "avg": avg},
                  f, ensure_ascii=False, indent=1)
    print("\n".join(rep))


if __name__ == "__main__":
    sys.stdout.reconfigure(encoding="utf-8")
    main()
