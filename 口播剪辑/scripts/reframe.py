#!/usr/bin/env python3
"""自动竖屏重构图（F4，2026-11-30 学 OpenMontage 的 auto_reframe 思路后自己写的）

把横屏素材（16:9 实拍、录屏、别人给的横版口播）裁成竖屏 9:16（或 3:4 / 4:5 / 1:1），裁框跟着人脸走。
比原版多做了几件事：
  - 人脸用 OpenCV 自带的 Haar（正脸 + 侧脸）找，再用肤色比例过滤假脸（胸前字幕、窗格常被当成脸），只取最大那张
  - 镜头切换（画面突变）处裁框直接跳过去，不从上一个镜头“滑”过来
  - 平滑用“死区 + 限速”：人在框中间一块区域里动，框不动；出了死区才跟，而且每帧最多走 crop 宽的 2%（像摄影师跟拍，不抖）
  - 空镜 / 没有人脸：可以用 --keys 手给“看哪儿”（秒:横向位置 0–1），中间平滑过渡；什么都没有就居中
  - 源分辨率不够时提醒（1080p 横屏裁出来只有 608 宽，放大到 1080 会糊；4K 横屏裁出来 1215 宽才够）

用法：
  python reframe.py 输入.mp4 输出.mp4                       # 默认 9:16、输出 1080×1920、跟人脸
  python reframe.py in.mp4 out.mp4 --aspect 3:4 --width 1080
  python reframe.py in.mp4 out.mp4 --mode keys --keys "0:0.5,3.2:0.7,6:0.3"   # 空镜手给位置
  python reframe.py in.mp4 out.mp4 --preview 预览.jpg       # 另存一张抽帧拼图，红框 = 裁框，绿框 = 找到的脸
  python reframe.py in.mp4 out.mp4 --dry                    # 只算轨迹和预览，不出视频
输出旁边会写一份 *.reframe.json（每帧裁框位置），想手改可以改了再用 --track 这个 json 重出。
依赖：opencv-python、numpy、ffmpeg（PATH 里）。
"""
import argparse
import json
import os
import subprocess
import sys

import cv2
import numpy as np


def probe(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "v:0", "-show_entries",
                          "stream=width,height,r_frame_rate,nb_frames:format=duration", "-of", "json", path],
                         capture_output=True, text=True, check=True).stdout
    j = json.loads(out)
    s = j["streams"][0]
    num, den = s["r_frame_rate"].split("/")
    fps = float(num) / float(den)
    dur = float(j["format"]["duration"])
    return int(s["width"]), int(s["height"]), fps, dur


def has_audio(path):
    out = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", path],
                         capture_output=True, text=True).stdout.strip()
    return bool(out)


def crop_size(w, h, aw, ah):
    r = aw / ah
    if w / h > r:  # 源更宽：裁宽度
        cw, ch = int(round(h * r)), h
    else:
        cw, ch = w, int(round(w / r))
    return cw - cw % 2, ch - ch % 2


CASC = None


def detect_face(frame):
    """返回最大的一张可信人脸 (cx, cy, w, h)（源像素），没有返回 None"""
    global CASC
    if CASC is None:
        d = cv2.data.haarcascades
        CASC = [cv2.CascadeClassifier(os.path.join(d, n)) for n in
                ("haarcascade_frontalface_default.xml", "haarcascade_frontalface_alt2.xml", "haarcascade_profileface.xml")]
    H, W = frame.shape[:2]
    sc = 640 / W if W > 640 else 1.0
    small = cv2.resize(frame, (int(W * sc), int(H * sc))) if sc < 1 else frame
    g = cv2.equalizeHist(cv2.cvtColor(small, cv2.COLOR_BGR2GRAY))
    ycc = cv2.cvtColor(small, cv2.COLOR_BGR2YCrCb)
    cands = []
    for i, c in enumerate(CASC):
        for flip in ((False, True) if i == 2 else (False,)):
            gg = cv2.flip(g, 1) if flip else g
            for (x, y, w, h) in c.detectMultiScale(gg, 1.1, 5, minSize=(24, 24)):
                if flip:
                    x = gg.shape[1] - x - w
                roi = ycc[y:y + h, x:x + w]
                if roi.size == 0:
                    continue
                cr, cb = roi[..., 1], roi[..., 2]
                skin = np.mean((cr > 133) & (cr < 178) & (cb > 77) & (cb < 128))
                if skin >= 0.35:
                    cands.append((w * h, x, y, w, h))
    if not cands:
        return None
    _, x, y, w, h = max(cands)
    return ((x + w / 2) / sc, (y + h / 2) / sc, w / sc, h / sc)


def smooth_track(xs, cuts, cw, src_w, fps, dead=0.12, vmax=0.02):
    """xs：每帧目标中心 x（可能有 None）。按镜头分段：段内先补齐、高斯平滑，再走“死区 + 限速”"""
    n = len(xs)
    out = [0.0] * n
    bounds = [0] + sorted(c for c in cuts if 0 < c < n) + [n]
    for a, b in zip(bounds[:-1], bounds[1:]):
        seg = xs[a:b]
        known = [(i, v) for i, v in enumerate(seg) if v is not None]
        if not known:
            arr = np.full(b - a, src_w / 2.0)
        else:
            ki = np.array([k[0] for k in known], float)
            kv = np.array([k[1] for k in known], float)
            arr = np.interp(np.arange(b - a), ki, kv)
            sig = max(1.0, fps * 0.35)  # 0.35 秒的高斯，去掉检测抖动
            r = int(sig * 3)
            ker = np.exp(-0.5 * (np.arange(-r, r + 1) / sig) ** 2)
            ker /= ker.sum()
            arr = np.convolve(np.pad(arr, r, mode="edge"), ker, mode="valid")
        # 死区 + 限速：框中心 c，目标偏出 ±dead·cw 才跟，每帧最多走 vmax·cw
        c = float(np.clip(arr[0], cw / 2, src_w - cw / 2))
        for i, v in enumerate(arr):
            d = v - c
            lim = dead * cw
            if abs(d) > lim:
                step = np.sign(d) * min(abs(d) - lim, vmax * cw)
                c += step
            c = float(np.clip(c, cw / 2, src_w - cw / 2))
            out[a + i] = c
    return out


def main():
    ap = argparse.ArgumentParser(description="横屏 → 竖屏 自动重构图（跟人脸 / 手给关键帧）")
    ap.add_argument("src")
    ap.add_argument("dst")
    ap.add_argument("--aspect", default="9:16")
    ap.add_argument("--width", type=int, default=1080, help="输出宽（高按比例）")
    ap.add_argument("--mode", choices=["face", "keys", "center"], default="face")
    ap.add_argument("--keys", default="", help='手给位置 "秒:x,秒:x"，x 是 0–1 的横向位置（mode keys 用，face 模式下没脸的段也用）')
    ap.add_argument("--sample", type=float, default=5.0, help="每秒抽几帧找脸")
    ap.add_argument("--dead", type=float, default=0.12, help="死区（crop 宽的比例）")
    ap.add_argument("--vmax", type=float, default=0.02, help="每帧最多走 crop 宽的多少")
    ap.add_argument("--cut", type=float, default=0.42, help="镜头切换阈值（抽帧灰度直方图差）")
    ap.add_argument("--track", default="", help="直接用改过的 *.reframe.json 出片")
    ap.add_argument("--preview", default="", help="另存抽帧拼图（红框裁框、绿框人脸）")
    ap.add_argument("--dry", action="store_true", help="只算轨迹和预览")
    ap.add_argument("--crf", type=int, default=16)
    a = ap.parse_args()

    W, H, fps, dur = probe(a.src)
    aw, ah = (int(x) for x in a.aspect.split(":"))
    cw, ch = crop_size(W, H, aw, ah)
    ow = a.width - a.width % 2
    oh = int(round(ow * ah / aw))
    oh -= oh % 2
    n = int(round(dur * fps))
    if cw < ow * 0.9:
        print(f"[提醒] 裁出来只有 {cw}×{ch}，放大到 {ow}×{oh} 会糊（{ow / cw:.2f} 倍）。有 4K 原片就用原片裁。")

    faces = {}
    if a.track:
        tr = json.load(open(a.track, encoding="utf-8"))
        cx_list = tr["cx"]
        cut_frames = tr.get("cuts", [])
    else:
        cap = cv2.VideoCapture(a.src)
        step = max(1, int(round(fps / a.sample)))
        xs = [None] * n
        cut_frames = []
        prev_hist = None
        for i in range(n):
            ok = cap.grab()
            if not ok:
                n = i
                xs = xs[:n]
                break
            if i % step:
                continue
            ok, fr = cap.retrieve()
            if not ok:
                continue
            g = cv2.cvtColor(cv2.resize(fr, (160, 90)), cv2.COLOR_BGR2GRAY)
            hist = cv2.calcHist([g], [0], None, [32], [0, 256]).ravel()
            hist /= hist.sum() + 1e-9
            if prev_hist is not None and 0.5 * np.abs(hist - prev_hist).sum() > a.cut:
                cut_frames.append(i - step // 2)  # 切点大约在两次抽帧中间
            prev_hist = hist
            if a.mode == "face":
                f = detect_face(fr)
                if f:
                    faces[i] = f
                    xs[i] = f[0]
        cap.release()
        # 手给关键帧：keys 模式全用；face 模式下只补没找到脸的地方
        keys = []
        for kv in filter(None, a.keys.split(",")):
            t, x = kv.split(":")
            keys.append((float(t) * fps, float(x) * W))
        if keys and (a.mode == "keys" or not faces):
            kf = np.array([k[0] for k in keys])
            kx = np.array([k[1] for k in keys])
            fill = np.interp(np.arange(n), kf, kx)
            for i in range(n):
                if xs[i] is None and (a.mode == "keys" or i % step == 0):
                    xs[i] = float(fill[i])
        if a.mode == "center" or all(v is None for v in xs):
            xs = [W / 2.0] * n
        cx_list = smooth_track(xs, cut_frames, cw, W, fps, a.dead, a.vmax)
        # 脸都在一小块里（<10% 画宽）就干脆用固定裁框（坐着的口播大多如此）
        if faces:
            fx = [f[0] for f in faces.values()]
            if max(fx) - min(fx) < W * 0.10 and not cut_frames:
                c = float(np.clip(np.mean(fx), cw / 2, W - cw / 2))
                cx_list = [c] * n
                print("[固定裁框] 人脸几乎不动，用一个固定位置")
        json.dump({"src": a.src, "w": W, "h": H, "fps": fps, "crop": [cw, ch], "cuts": cut_frames, "cx": [round(c, 1) for c in cx_list]},
                  open(os.path.splitext(a.dst)[0] + ".reframe.json", "w", encoding="utf-8"))
    # 竖直方向：裁高等于源高就是 0；否则让人脸落在上 35%（有脸时）或居中
    def cy_of(i):
        if ch >= H:
            return 0
        fy = [f[1] for f in faces.values()]
        y = (np.mean(fy) - ch * 0.35) if fy else (H - ch) / 2
        return int(np.clip(y, 0, H - ch))

    print(f"源 {W}×{H} {fps:.2f}fps {dur:.1f}s → 裁框 {cw}×{ch} → 输出 {ow}×{oh}；找到人脸的抽帧 {len(faces)}，镜头切换 {len(cut_frames)} 处")

    if a.preview:
        cap = cv2.VideoCapture(a.src)
        tiles = []
        picks = np.linspace(0, max(0, n - 1), 12).astype(int)
        for i in picks:
            cap.set(cv2.CAP_PROP_POS_FRAMES, int(i))
            ok, fr = cap.read()
            if not ok:
                continue
            x0 = int(cx_list[min(i, len(cx_list) - 1)] - cw / 2)
            y0 = cy_of(i)
            cv2.rectangle(fr, (x0, y0), (x0 + cw, y0 + ch), (40, 40, 230), max(4, W // 300))
            near = [f for k, f in faces.items() if abs(k - i) <= fps / a.sample]
            for f in near[:1]:
                cv2.rectangle(fr, (int(f[0] - f[2] / 2), int(f[1] - f[3] / 2)), (int(f[0] + f[2] / 2), int(f[1] + f[3] / 2)), (60, 200, 60), max(3, W // 400))
            cv2.putText(fr, f"{i / fps:.1f}s", (20, 60), cv2.FONT_HERSHEY_SIMPLEX, 2 * W / 1920, (255, 255, 255), 3)
            tiles.append(cv2.resize(fr, (480, int(480 * H / W))))
        cap.release()
        if tiles:
            while len(tiles) % 4:
                tiles.append(np.zeros_like(tiles[0]))
            rows = [np.hstack(tiles[r:r + 4]) for r in range(0, len(tiles), 4)]
            cv2.imencode(".jpg", np.vstack(rows))[1].tofile(a.preview)
            print("预览：", a.preview)
    if a.dry:
        return

    cap = cv2.VideoCapture(a.src)
    cmd = ["ffmpeg", "-v", "error", "-y", "-f", "rawvideo", "-pix_fmt", "bgr24", "-s", f"{ow}x{oh}", "-r", f"{fps:.6f}", "-i", "-"]
    if has_audio(a.src):
        cmd += ["-i", a.src, "-map", "0:v", "-map", "1:a", "-c:a", "aac", "-b:a", "192k", "-shortest"]
    cmd += ["-c:v", "libx264", "-crf", str(a.crf), "-preset", "medium", "-pix_fmt", "yuv420p",
            "-vf", "setparams=color_primaries=bt709:color_trc=bt709:colorspace=bt709", "-movflags", "+faststart", a.dst]
    p = subprocess.Popen(cmd, stdin=subprocess.PIPE)
    for i in range(n):
        ok, fr = cap.read()
        if not ok:
            break
        x0 = int(round(cx_list[min(i, len(cx_list) - 1)] - cw / 2))
        y0 = cy_of(i)
        crop = fr[y0:y0 + ch, x0:x0 + cw]
        interp = cv2.INTER_AREA if cw > ow else cv2.INTER_LANCZOS4
        p.stdin.write(cv2.resize(crop, (ow, oh), interpolation=interp).tobytes())
    p.stdin.close()
    p.wait()
    cap.release()
    print("完成：", a.dst)


if __name__ == "__main__":
    sys.exit(main())
