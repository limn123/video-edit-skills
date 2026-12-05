# -*- coding: utf-8 -*-
"""每条字幕的显示窗口单独听写，和字幕文字比对（字和人声同步，12.2）。
python sub_sync_check.py <工程>/src/data/main.json <片名>_人声16k.wav [--terms "示例花园 本地 主播"]
标 <<< 的逐条单独 listen 复核：转写常把轻字听漏，人声完整就不用改。"""
import json, re, sys, difflib
import whisper
d = json.load(open(sys.argv[1], encoding="utf-8"))
TERMS = sys.argv[sys.argv.index("--terms") + 1] if "--terms" in sys.argv else ""
m = whisper.load_model("large-v3-turbo")
a = whisper.load_audio(sys.argv[2])
cl = lambda s: re.sub(r"[^\u4e00-\u9fff0-9]", "", s)
# 相邻同一句被拆成两条的合起来听
groups, cur = [], None
for s in d["subs"]:
    if cur and abs(s["t0"] - cur["t1"]) < 0.02 and len(cl(cur["text"])) + len(cl(s["text"])) <= 22 and cur.get("n", 1) < 2:
        cur = {"t0": cur["t0"], "t1": s["t1"], "text": cur["text"] + s["text"], "n": 2}
        groups[-1] = cur
    else:
        cur = dict(s); groups.append(cur)
for g in groups:
    seg = a[int(g["t0"] * 16000):int(g["t1"] * 16000)]
    r = m.transcribe(seg, language="zh", initial_prompt="以下是普通话口播，使用简体中文。" + TERMS, condition_on_previous_text=False, temperature=0.0)
    heard = cl(r["text"])
    want = cl(g["text"])
    ratio = difflib.SequenceMatcher(None, heard, want).ratio()
    flag = "  <<<" if ratio < 0.6 or abs(len(heard) - len(want)) >= 3 else ""
    print(f"{g['t0']:6.2f}-{g['t1']:6.2f}  字幕[{want}]  听到[{heard}]  {ratio:.2f}{flag}")
