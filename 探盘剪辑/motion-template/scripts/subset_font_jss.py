# -*- coding: utf-8 -*-
"""12.2：把锦书宋 Heavy 裁成只含本条用到的字（原文件 15MB，不裁渲染时来不及加载）。build_main 会自动调。"""
import json, os, subprocess
here = os.path.dirname(os.path.abspath(__file__))
d = json.load(open(os.path.join(here, "..", "src", "data", "main.json"), encoding="utf-8"))
chars = set("0123456789FABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz·×—-+%㎡，。、！？：“”（）《》 ")
def walk(x):
    if isinstance(x, str): chars.update(x)
    elif isinstance(x, list): [walk(i) for i in x]
    elif isinstance(x, dict): [walk(v) for v in x.values()]
walk(d)   # 12.2：户型房间名在 d["plan"] 里，整份都走一遍
txt = os.path.join(here, "_chars.txt")
open(txt, "w", encoding="utf-8").write("".join(sorted(chars)))
subprocess.run(["pyftsubset", os.path.join(os.environ.get("LEAD_FONT_DIR", os.path.join(os.path.expanduser("~"), ".claude", "skills", "口播剪辑", "assets", "fonts")), "ChillJinshuSong-Heavy.otf"), f"--text-file={txt}",
                "--output-file=" + os.path.join(here, "..", "public", "fonts", "JSS.otf"), "--layout-features=*"], check=True)
print(len(chars), "chars ->", os.path.getsize(os.path.join(here, "..", "public", "fonts", "JSS.otf")) // 1024, "KB")
