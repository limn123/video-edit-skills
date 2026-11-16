# -*- coding: utf-8 -*-
"""用原片截图排一张“深色底 + 超大数字标题 + 胸前红条问句”的抖音参考封面（9:16，1080×1920）。

用户不想去 ChatGPT、要一张能直接用的成品图时用。版式：
  顶部小红标签 → 两行超大标题（每行可分色，关键数字换亮黄 / 红）→ 标题右侧红色下跌箭头（可关）
  → 人物缩到约 0.8 倍、双眼在画面高度约 56% → 胸口一条红色横条问句。
所有字都在中间 3:4 区域（y 240–1680），主页九宫格裁切不会切到。

python cover_example.py <原片截图.jpg> <输出.jpg>
    --tag "XX期房 · 真实案例"
    --line1 "交了|95万"      # 用 | 分段，第一段白色，第二段亮黄
    --line2 "只值|50多万"    # 第一段白色，第二段红色
    --banner "剩下|45万| 还交吗？"   # 白 / 亮黄 / 白
    [--eye-y 824]           # 截图缩到 1080×1920 后双眼的 y（先看一眼截图量出来）
    [--no-arrow]
每条照这条的钩子改文字、颜色和人物位置，做完模拟裁成 3:4 看一遍。
"""
import argparse
import os

from PIL import Image, ImageDraw, ImageEnhance, ImageFilter, ImageFont
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "..", "assets", "fonts")
F_HEAD = os.path.join(FONTS, "SmileySans-Oblique.ttf")  # 得意黑，OFL
F_SANS = os.path.join(FONTS, "NotoSansSC-Medium.otf")  # 思源黑 Medium，OFL
W, H = 1080, 1920
WHITE, YELLOW, RED, BANNER = "#FFFFFF", "#FFD93D", "#FF3B30", "#E62117"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src")
    ap.add_argument("out")
    ap.add_argument("--tag", default="")
    ap.add_argument("--line1", required=True)
    ap.add_argument("--line2", default="")
    ap.add_argument("--banner", default="")
    ap.add_argument("--eye-y", type=float, default=824, help="截图缩到 1080×1920 后双眼的 y")
    ap.add_argument("--scale", type=float, default=0.8, help="人物缩放")
    ap.add_argument("--no-arrow", action="store_true")
    a = ap.parse_args()

    src = Image.open(a.src).convert("RGB").resize((W, H), Image.LANCZOS)
    # 背景：同一帧放大、模糊、压暗（四周成深色暗角）
    bg = src.resize((int(W * 1.25), int(H * 1.25)), Image.LANCZOS).crop((135, 120, 135 + W, 120 + H))
    bg = ImageEnhance.Brightness(bg.filter(ImageFilter.GaussianBlur(28))).enhance(0.32)
    canvas = bg.copy()
    # 前景人物：缩小，双眼放到 y≈1080，左右和上沿羽化
    s = a.scale
    fg = src.resize((int(W * s), int(H * s)), Image.LANCZOS)
    ox, oy = (W - fg.width) // 2, int(1080 - a.eye_y * s)
    yy, xx = np.mgrid[0:fg.height, 0:fg.width]
    side = np.clip(np.minimum(xx, fg.width - 1 - xx) / 150.0, 0, 1)
    top = np.clip((yy - 40) / 320.0, 0, 1)
    canvas.paste(fg, (ox, oy), Image.fromarray((255 * (side * top) ** 1.2).astype("uint8"), "L"))
    # 顶部深色渐变（标题区）
    grad = Image.new("RGBA", (W, H), (0, 0, 0, 0))
    gd = ImageDraw.Draw(grad)
    for y in range(900):
        gd.line([(0, y), (W, y)], fill=(12, 14, 24, int(235 * (1 - y / 900) ** 1.3)))
    canvas = Image.alpha_composite(canvas.convert("RGBA"), grad)
    d = ImageDraw.Draw(canvas)

    def runs_of(text, colors):
        parts = text.split("|")
        return [(p, colors[min(i, len(colors) - 1)]) for i, p in enumerate(parts)]

    def draw_runs(x, y, runs, font, stroke, sc="#000000"):
        for t, c in runs:
            d.text((x, y), t, font=font, fill=c, stroke_width=stroke, stroke_fill=sc)
            x += d.textlength(t, font=font)

    def width(runs, font):
        return sum(d.textlength(t, font=font) for t, _ in runs)

    if a.tag:
        ft = ImageFont.truetype(F_SANS, 50)
        tw = d.textlength(a.tag, font=ft)
        d.rounded_rectangle([(W - tw) / 2 - 28, 262, (W + tw) / 2 + 28, 340], radius=14, fill=BANNER)
        d.text(((W - tw) / 2, 268), a.tag, font=ft, fill=WHITE)
    f1 = ImageFont.truetype(F_HEAD, 210)
    r1 = runs_of(a.line1, [WHITE, YELLOW])
    draw_runs((W - width(r1, f1)) / 2, 355, r1, f1, 12)
    if a.line2:
        f2 = ImageFont.truetype(F_HEAD, 180)
        r2 = runs_of(a.line2, [WHITE, RED])
        draw_runs((W - width(r2, f2)) / 2, 575, r2, f2, 12)
    if not a.no_arrow:
        ax, ay = 958, 440
        d.polygon([(ax - 24, ay), (ax + 24, ay), (ax + 24, ay + 105), (ax + 52, ay + 105), (ax, ay + 180), (ax - 52, ay + 105), (ax - 24, ay + 105)], fill=RED, outline="#000000")
    if a.banner:
        f3 = ImageFont.truetype(F_HEAD, 104)
        r3 = runs_of(a.banner, [WHITE, YELLOW, WHITE])
        w = width(r3, f3)
        bx0, by0 = (W - w) / 2 - 40, 1385
        d.rounded_rectangle([bx0, by0, bx0 + w + 80, by0 + 150], radius=24, fill=BANNER, outline=WHITE, width=6)
        draw_runs(bx0 + 40, by0 + 12, r3, f3, 6, "#7A0A05")
    canvas.convert("RGB").save(a.out, quality=95)
    print("ok", a.out)


if __name__ == "__main__":
    main()
