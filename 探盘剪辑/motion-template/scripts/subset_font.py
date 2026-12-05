# -*- coding: utf-8 -*-
"""把京華老宋裁成只含本条用到的字（原文件 36MB）。build_main 之后跑：python scripts/subset_font.py"""
import json, os, subprocess
here = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(here, "..", "src", "data", "main.json"), encoding="utf-8"))
chars = set("0123456789FABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz·×—-+%㎡，。、！？：“”（）《》 ")
def walk(x):
    if isinstance(x, str): chars.update(x)
    elif isinstance(x, list): [walk(i) for i in x]
    elif isinstance(x, dict): [walk(v) for v in x.values()]
walk(d["ov"]); walk(d["subs"]); walk(d["ins"])
txt = os.path.join(here, "_chars.txt")
open(txt, "w", encoding="utf-8").write("".join(sorted(chars)))
subprocess.run(["pyftsubset", os.path.join(os.environ.get("LEAD_FONT_DIR", os.path.join(os.path.expanduser("~"), ".claude", "skills", "口播剪辑", "assets", "fonts")), "KingHwaOldSong.ttf"), f"--text-file={txt}",
                "--output-file=" + os.path.join(here, "..", "public", "fonts", "KHOS.ttf"), "--layout-features=*"], check=True)
print(len(chars), "chars ->", os.path.getsize(os.path.join(here, "..", "public", "fonts", "KHOS.ttf")) // 1024, "KB")
