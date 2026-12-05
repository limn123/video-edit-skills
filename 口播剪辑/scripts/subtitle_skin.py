# -*- coding: utf-8 -*-
"""给普通字幕（ASS 单行字幕）换外观、分三档轻重、只标一处重点、按句型入场。
替代旧的 highlight_subs.py + “sed 改字号 156”。在 restyle_subs.py（定好 B-roll / 全屏位置）之后运行。

外观（--skin，用户 11.30 认可四套，每条按风格卡挑一套，不和上一条一样）：
  S1 锦书宋 · 硬投影       重点换主色并放大一档     适合：语气硬、讲坑、讲结论
  S2 等粗宋 · 素字         重点马克笔底色           适合：算账、讲道理、信息多
  S3 得意黑 · 暗晕         数字换 Inter 粗体         适合：聊天口吻、轻松、数字多
  S4 京華老宋 · 无描边     重点下划线               适合：安静、走心、讲故事
三档：普通句（素着出）/ 重点句（含关键词，一句只标一处，相邻重点句至少隔 --key-gap 句）/
      结论问句（strong.txt 里列的句子 + 自动认出的问句，整句大一档）。
入场：普通句 4 帧淡入（和上一句贴着说时直接出）；重点句轻上浮 6 帧；结论问句逐字出。不弹、不砸、不震。

python subtitle_skin.py 字幕.ass 字幕.ass --skin S2 --project <motion>/src/project.ts \
    --keywords $W/keywords.txt [--strong $W/strong.txt] [--key-color "#D9483B"] [--key-color-face "#FFC83D"] \
    [--ink "#2B2B2B"] [--font XiangcuiDengcusong.ttf] [--fonts-out $W/sub_fonts] [--name 本地月供房租]
--fonts-out：把这套外观要用的字体拷到一个目录，直接给 final_compose.py 的 --fonts-dir；脚本最后打印 --expect-font 该填什么。
"""
import argparse, datetime, json, os, re, shutil, sys

from PIL import ImageFont
from fontTools.ttLib import TTFont

HERE = os.path.dirname(os.path.abspath(__file__))
FD = os.path.join(HERE, "..", "assets", "fonts")
HIST = os.path.join(HERE, "..", "assets", "字幕外观记录.json")
sys.path.insert(0, HERE)
from restyle_subs import pip_intervals, ts  # noqa: E402

# 参数按 1080 宽写，运行时乘 PlayResX/1080
INK = "#1F2D3D"
SKINS = {
    "S1": dict(name="锦书宋 · 硬投影", font="ChillJinshuSong-Heavy.otf", size=80,
               broll=dict(fill="#2B2420", bord=0, shad=4, shadc="#CDB68E"),
               face=dict(fill="#FFFFFF", bord=1.5, bordc="#111111", shad=5, shadc="#111111"),
               key=dict(mode="color", broll="#D9483B", face="#FFC83D", scale=1.18)),
    "S2": dict(name="等粗宋 · 素字 · 马克笔", font="XiangcuiDengcusong.ttf", size=78,
               broll=dict(fill="#2B2B2B", bord=0, glow=("#FFF8EC", 8, 0x30)),
               face=dict(fill="#FFFFFF", bord=0, shad=2, shadc="#000000", glow=("#000000", 12, 0x60)),
               key=dict(mode="marker", broll="#F2B33D", face="#F2B33D", scale=1.0, alpha=0x40, face_alpha=0x08,
                        keyfill_face="#1A1A1A")),
    "S3": dict(name="得意黑 · 暗晕 · 数字 Inter", font="SmileySans-Oblique.ttf", size=86,
               broll=dict(fill="#24313F", bord=0, glow=("#FFFFFF", 10, 0x20)),
               face=dict(fill="#FFFFFF", bord=0, shad=2, shadc="#000000", glow=("#000000", 16, 0x50)),
               key=dict(mode="numfont", broll="#D9483B", face="#FFC83D", scale=1.12, numfont="InterTight-VF.ttf")),
    "S4": dict(name="京華老宋 · 无描边 · 下划线", font="KingHwaOldSong.ttf", size=84,
               broll=dict(fill="#1E2A36", bord=0, glow=("#FFFFFF", 6, 0x30)),
               face=dict(fill="#FFFFFF", bord=0, shad=3, shadc="#000000", glow=("#000000", 12, 0x60)),
               key=dict(mode="underline", broll="#D9483B", face="#FFC83D", scale=1.0)),
}
STRONG_SCALE = 1.15
QUESTION = re.compile(r"(吗|呢|么|嘛|[吗呢]\S?|(\S)不\2|多少|怎么办|为什么|凭什么|行不行|对不对)$")


def c(hexrgb, a=0):
    h = hexrgb.lstrip("#")
    return f"&H{a:02X}{h[4:6]}{h[2:4]}{h[0:2]}&"


_fam, _ratio, _pil = {}, {}, {}


def font_path(f):
    p = f if os.path.isabs(f) else os.path.join(FD, f)
    if not os.path.exists(p):
        raise SystemExit(f"找不到字体 {p}")
    return p


def family(f):
    if f not in _fam:
        _fam[f] = TTFont(font_path(f), fontNumber=0)["name"].getDebugName(1)
    return _fam[f]


def ratio(f):
    # libass 的 \fs 是“上伸+下伸”的总高，不是 em，量宽度要换算
    if f not in _ratio:
        t = TTFont(font_path(f), fontNumber=0)
        o = t["OS/2"]; h = o.usWinAscent + o.usWinDescent or (t["hhea"].ascent - t["hhea"].descent)
        _ratio[f] = t["head"].unitsPerEm / h
    return _ratio[f]


def width(f, size, text):
    k = (f, int(round(size * ratio(f))))
    if k not in _pil:
        _pil[k] = ImageFont.truetype(font_path(f), max(1, k[1]))
    return _pil[k].getlength(text)


def fmt(t):
    t = max(0.0, t)
    return f"{int(t // 3600)}:{int(t % 3600 // 60):02d}:{t % 60:05.2f}"


def ev(layer, t0, t1, tags, text):
    return f"Dialogue: {layer},{fmt(t0)},{fmt(t1)},Default,,0,0,0,,{{{tags}}}{text}"


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("src"); ap.add_argument("dst")
    ap.add_argument("--skin", required=True, choices=sorted(SKINS))
    ap.add_argument("--project", required=True)
    ap.add_argument("--keywords", required=True)
    ap.add_argument("--strong", default=None, help="结论句清单，一行一句（写字幕里的原文或其中一段）")
    ap.add_argument("--key-color", default=None); ap.add_argument("--key-color-face", default=None)
    ap.add_argument("--ink", default=None, help="讲解段正文色，按风格卡")
    ap.add_argument("--font", default=None, help="换正文字体（assets/fonts 里的文件名或绝对路径）")
    ap.add_argument("--key-gap", type=int, default=2, help="两句重点之间至少隔几句")
    ap.add_argument("--max-width", type=float, default=880, help="单行最宽（1080 宽坐标）")
    ap.add_argument("--fonts-out", default=None)
    ap.add_argument("--name", default=None, help="片名，记进外观记录")
    ap.add_argument("--allow-repeat", action="store_true")
    a = ap.parse_args()

    sk = json.loads(json.dumps(SKINS[a.skin]))
    if a.font: sk["font"] = a.font
    if a.key_color: sk["key"]["broll"] = a.key_color
    if a.key_color_face: sk["key"]["face"] = a.key_color_face
    if a.ink: sk["broll"]["fill"] = a.ink

    # 不和上一条同一套
    hist = json.load(open(HIST, encoding="utf-8")) if os.path.exists(HIST) else []
    last = [h for h in hist if h.get("name") != a.name]
    if last and last[-1]["skin"] == a.skin and not a.allow_repeat:
        raise SystemExit(f"上一条（{last[-1].get('name')}）用的也是 {a.skin}，换一套；确实要用加 --allow-repeat")

    src = open(a.src, encoding="utf-8-sig").read().splitlines()
    resx = next(int(l.split(":")[1]) for l in src if l.startswith("PlayResX"))
    K = resx / 1080
    PIP = pip_intervals(a.project)
    on_broll = lambda s, e: any(x + 0.3 <= (s + e) / 2 <= y + 0.3 for x, y in PIP)

    kws = sorted({k.strip() for k in open(a.keywords, encoding="utf-8").read().splitlines() if k.strip()}, key=len, reverse=True)
    kpat = re.compile("|".join(map(re.escape, kws))) if kws else None
    strong = [s.strip() for s in open(a.strong, encoding="utf-8").read().splitlines() if s.strip()] if a.strong else []

    # 取主文字层（layer 1）的每一句
    lines = []
    for l in src:
        m = re.match(r"Dialogue: 1,([^,]+),([^,]+),.*?\{(.*?)\}(.*)$", l)
        if not m: continue
        s, e, tags, text = m.groups()
        text = re.sub(r"\{.*?\}", "", text)
        py = re.search(r"\\pos\(([\d.]+),([\d.]+)\)", tags)
        lines.append(dict(t0=ts(s), t1=ts(e), text=text, y=float(py.group(2)) if py else 3040.0))
    if not lines:
        raise SystemExit("没有找到主文字层（layer 1）的字幕")

    # 定档：结论问句 > 重点句 > 普通句；重点一句只标一处、相邻重点隔 key-gap 句
    last_key, dropped, used, recent = -99, [], set(), []
    for i, L in enumerate(lines):
        L["kind"] = "broll" if on_broll(L["t0"], L["t1"]) else "face"
        L["strong"] = any(s in L["text"] or L["text"] in s for s in strong) or bool(QUESTION.search(L["text"].strip()))
        L["key"] = None
        if kpat:
            # 一句有几个关键词时：数字优先，没标过的优先，再挑长的
            ms = list(kpat.finditer(L["text"]))
            m = max(ms, key=lambda x: (bool(re.search(r"\d", x.group(0))), x.group(0) not in used, len(x.group(0)))) if ms else None
            if m and not re.search(r"\d", m.group(0)) and m.group(0) in recent[-3:]:
                dropped.append(m.group(0)); m = None  # 同一个词刚标过，不连着标
            if m:
                used.add(m.group(0))
                if L["strong"] or i - last_key > a.key_gap:
                    L["key"] = (m.start(), m.end()); last_key = i; recent.append(m.group(0))
                else:
                    dropped.append(m.group(0))

    out_ev, stats = [], dict(普通=0, 重点=0, 结论问句=0)
    for i, L in enumerate(lines):
        kind, v, km = L["kind"], sk[L["kind"]], sk["key"]["mode"]
        scale = STRONG_SCALE if L["strong"] else 1.0
        base = sk["size"] * scale
        t = L["text"]
        runs = [(t, False)] if not L["key"] else [(t[:L["key"][0]], False), (t[L["key"][0]:L["key"][1]], True), (t[L["key"][1]:], False)]
        runs = [r for r in runs if r[0]]

        def build(k):
            segs = []
            for txt, isk in runs:
                f, size, col = sk["font"], base * k, v["fill"]
                if isk:
                    size *= sk["key"]["scale"]
                    if km in ("color", "numfont"): col = sk["key"][kind]
                    if km == "numfont" and re.search(r"\d", txt): f = sk["key"]["numfont"]
                    if km == "marker" and kind == "face": col = sk["key"]["keyfill_face"]
                segs.append(dict(text=txt, key=isk, font=f, size=size, col=col, w=width(f, size, txt)))
            return segs
        k = 1.0
        segs = build(k)
        while sum(s["w"] for s in segs) > a.max_width:
            k *= a.max_width / sum(s["w"] for s in segs); segs = build(k)
        x = 540 - sum(s["w"] for s in segs) / 2
        for s in segs: s["x"] = x; x += s["w"]

        # 入场
        prev_end = lines[i - 1]["t1"] if i else -1
        if L["strong"]:
            mode = "逐字"; stats["结论问句"] += 1
        elif L["key"]:
            mode = "上浮"; stats["重点"] += 1
        else:
            mode = "直接" if L["t0"] - prev_end < 0.12 else "淡入"; stats["普通"] += 1
        pieces = segs
        if mode == "逐字":  # 拆成单字，每字晚一点出
            pieces = []
            for s in segs:
                xx = s["x"]
                for ch in s["text"]:
                    w = width(s["font"], s["size"], ch); pieces.append(dict(s, text=ch, x=xx, w=w)); xx += w
            step = min(0.067, 0.35 * (L["t1"] - L["t0"]) / max(1, len(pieces)))
        y = L["y"]; dy = 16 * K

        for j, s in enumerate(pieces):
            t0 = L["t0"] + (j * step if mode == "逐字" else 0)
            X, Y = s["x"] * K, y
            pos = rf"\an1\pos({X:.1f},{Y:.0f})" if mode != "上浮" else rf"\an1\move({X:.1f},{Y + dy:.0f},{X:.1f},{Y:.0f},0,200)"
            anim = {"直接": "", "淡入": r"\fad(133,0)", "上浮": r"\fad(150,0)", "逐字": r"\fad(100,0)"}[mode]
            fnt = rf"\fn{family(s['font'])}\fs{s['size'] * K:.1f}\b0"
            if "glow" in v:
                gc, blur, al = v["glow"]
                out_ev.append(ev(0, t0, L["t1"], pos + fnt + rf"\1c{c(gc)}\1a&H{al:02X}&\3c{c(gc)}\3a&H{al:02X}&\bord{blur / 2 * K:.1f}\blur{blur * K:.1f}\shad0" + anim, s["text"]))
            if s["key"] and km in ("marker", "underline") and (mode != "逐字" or s is next(p for p in pieces if p["key"])):
                # 底色块 / 下划线：整段关键词一块，跟着第一个关键字出
                kseg = next(g for g in segs if g["key"])
                col = sk["key"][kind]
                if km == "marker":
                    face = kind == "face"
                    h = kseg["size"] * (0.92 if face else 0.46); x0, x1 = kseg["x"] - 8, kseg["x"] + kseg["w"] + 8
                    yb = y / K - kseg["size"] * (0.0 if face else 0.12); ya = yb - h
                    ex = rf"\1a&H{(sk['key']['face_alpha'] if face else sk['key']['alpha']):02X}&\shad0"
                else:
                    ya = y / K + 6; yb = ya + 9; x0, x1 = kseg["x"] + 2, kseg["x"] + kseg["w"] - 2
                    ex = rf"\shad{2 * K if kind == 'face' else 0}\4c&H000000&"
                mv = rf"\pos(0,0)" if mode != "上浮" else rf"\move(0,{dy:.0f},0,0,0,200)"
                pts = " ".join(f"{p * K:.0f}" for p in (x0, ya)) + " l " + " ".join(f"{p * K:.0f}" for p in (x1, ya, x1, yb, x0, yb))
                out_ev.append(ev(1, t0, L["t1"], rf"\an7{mv}\1c{c(col)}\bord0{ex}\p1" + anim, f"m {pts}{{\\p0}}"))
            inter = s["font"] == sk["key"].get("numfont")  # Inter 在 libass 里出不了粗，同色细描边加粗
            st = (rf"\1c{c(s['col'])}\bord{(1.6 if inter else v.get('bord', 0)) * K:.1f}\3c{c(s['col'] if inter else v.get('bordc', '#000000'))}"
                  rf"\shad{v.get('shad', 0) * K:.1f}\4c{c(v.get('shadc', '#000000'))}")
            out_ev.append(ev(2, t0, L["t1"], pos + fnt + st + anim, s["text"]))

    # 写文件：保留头部，Style 字体换成这套
    head = []
    for l in src:
        if l.startswith("Dialogue:"): continue
        if l.startswith("Style: Default,"):
            p = l.split(","); p[1] = family(sk["font"]); l = ",".join(p)
        head.append(l)
    open(a.dst, "w", encoding="utf-8").write("\n".join(head).rstrip() + "\n" + "\n".join(out_ev) + "\n")

    fonts = sorted({sk["font"]} | ({sk["key"]["numfont"]} if km == "numfont" else set()))
    if a.fonts_out:
        os.makedirs(a.fonts_out, exist_ok=True)
        for f in fonts: shutil.copy(font_path(f), a.fonts_out)
    hist = [h for h in hist if h.get("name") != a.name] + [dict(date=datetime.date.today().isoformat(), name=a.name, skin=a.skin, font=sk["font"])]
    json.dump(hist, open(HIST, "w", encoding="utf-8"), ensure_ascii=False, indent=1)

    print(f"{a.skin} {sk['name']}：普通 {stats['普通']} 句 / 重点 {stats['重点']} 句 / 结论问句 {stats['结论问句']} 句，共 {len(lines)} 句")
    if stats["重点"] > len(lines) / 4:
        print("⚠ 重点句超过 1/4，keywords.txt 删一些或调大 --key-gap")
    if dropped:
        print("隔得太近没标的关键词：", "、".join(dropped))
    ps = lambda f: TTFont(font_path(f), fontNumber=0)["name"].getDebugName(6).split("-")[0]  # libass 日志里报的是 PostScript 名
    print("final_compose 用：--fonts-dir", a.fonts_out or "<放这些字体的目录>", "--expect-font", '"' + ",".join(ps(f) for f in fonts) + '"')


if __name__ == "__main__":
    main()
