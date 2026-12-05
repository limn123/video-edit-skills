# -*- coding: utf-8 -*-
"""把画面字钉在实拍的东西上（配合 Vlog 的 pintrack）：逐帧光流 + RANSAC 单应矩阵（手、门框这类前景动的东西是离群点，不跟它们走），
把每个锚点从它出现的那帧往后推到段尾。12.5 示例云苑厨房“洗 → 水槽、切 → 台面转角、炒 → 灶台”就是这么做的。

用法：改下面 SRC / T0 / T1 / ANCH（锚点 = 名字、出现的源秒、那一帧上的 1080×1920 坐标，先抽那一帧量好），然后
    python scripts/track_pins.py   → scripts/pins_kitchen.json（{"t": [源秒...], 名字: [[x,y] 或 null ...]}）+ ../chk/pins_track.jpg 核对图
build_main 里把源秒换成成片秒填进 pintrack 的 keys。
核对图每 3 帧一格，圆点要一直贴着那个东西；漂了就把段尾截短，或分两段各标一次锚点。
"""
import json
import os

import cv2
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, "..", "public", "clips", "t2.mp4")
T0, T1 = 59.0, 61.45
# 锚点：(名字, 出现的源秒, 那一帧上的 1080×1920 坐标)
ANCH = [("洗", 59.20, (470, 1225)), ("切", 59.85, (585, 1250)), ("炒", 60.18, (840, 1318))]

cap = cv2.VideoCapture(SRC)
fps = cap.get(cv2.CAP_PROP_FPS)
cap.set(cv2.CAP_PROP_POS_FRAMES, int(round(T0 * fps)))
frames, times = [], []
i0 = int(round(T0 * fps))
for k in range(int(round((T1 - T0) * fps)) + 1):
    ok, fr = cap.read()
    if not ok:
        break
    frames.append(fr)
    times.append((i0 + k) / fps)
gray = [cv2.cvtColor(f, cv2.COLOR_BGR2GRAY) for f in frames]

# 相邻帧单应矩阵 H[k]: 第 k 帧 → 第 k+1 帧
Hs = []
for k in range(len(gray) - 1):
    a, b = gray[k], gray[k + 1]
    p0 = cv2.goodFeaturesToTrack(a, maxCorners=1500, qualityLevel=0.005, minDistance=12)
    p1, st, _ = cv2.calcOpticalFlowPyrLK(a, b, p0, None, winSize=(31, 31), maxLevel=4)
    good = st.ravel() == 1
    H, inl = cv2.findHomography(p0[good], p1[good], cv2.RANSAC, 2.5)
    Hs.append(H)
    print(f"{times[k]:.3f} 特征 {good.sum()} 内点 {int(inl.sum())}")

out = {"t": [round(t, 4) for t in times]}
for nm, ta, (x, y) in ANCH:
    ka = int(np.argmin([abs(t - ta) for t in times]))
    pts = [None] * len(times)
    p = np.array([[[x, y]]], dtype=np.float64)
    pts[ka] = [x, y]
    for k in range(ka, len(times) - 1):
        p = cv2.perspectiveTransform(p, Hs[k])
        pts[k + 1] = [round(float(p[0, 0, 0]), 1), round(float(p[0, 0, 1]), 1)]
    out[nm] = pts
json.dump(out, open(os.path.join(HERE, "pins_kitchen.json"), "w", encoding="utf-8"), ensure_ascii=False)

# 核对图：每 3 帧画一次
os.makedirs(os.path.join(HERE, "..", "..", "chk"), exist_ok=True)
tiles = []
for k in range(0, len(frames), 3):
    f = frames[k].copy()
    for nm, col in zip(["洗", "切", "炒"], [(0, 255, 255), (255, 0, 255), (196, 226, 62)]):
        q = out[nm][k]
        if q:
            cv2.circle(f, (int(q[0]), int(q[1])), 22, col, -1)
    cv2.putText(f, f"{times[k]:.2f}", (20, 80), cv2.FONT_HERSHEY_SIMPLEX, 2.5, (0, 255, 255), 5)
    tiles.append(cv2.resize(f, (216, 384)))
while len(tiles) % 9:
    tiles.append(np.zeros_like(tiles[0]))
rows = [np.hstack(tiles[i:i + 9]) for i in range(0, len(tiles), 9)]
cv2.imencode(".jpg", np.vstack(rows))[1].tofile(os.path.join(HERE, "..", "..", "chk", "pins_track.jpg"))
print("ok", len(times))
