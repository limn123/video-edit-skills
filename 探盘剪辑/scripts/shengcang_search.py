# -*- coding: utf-8 -*-
"""按画面描述去声仓库里挑音效（先跑 shengcang_index.py 建索引）。

python shengcang_search.py <cues.json> [--out picks.json] [--index 索引.json，默认环境变量 SHENGCANG_INDEX 或 ~/音效包/声仓索引.json]
                           [--max-use 3] [--favorite "口播-12.01"]
python shengcang_search.py --q "照片落到桌上" [--weight 轻] [--maxlen 0.8]      # 单条试搜
探盘：--export $M/public/sfx_real（并进模板的 sfx_map，名字 sc01…），build_main 里照导出的 cues.json 写 tl.cue(t, "sc01", g)。

cues.json：[{"t": 3.2, "画面": "照片从上方落到桌上", "轻重": "轻", "最长": 0.8}, …]
  - 画面：这一帧画面里发生了什么（动作 + 物件 + 质感），别写“加个音效”。例：“镜头从人物全屏快速划到米白背景”。
  - 轻重：轻 / 中 / 重。最长：这一下最多几秒（下一处动作前要收住）。
  - 可选 类型："amb" 表示要垫一段环境音（雨、街道、鸟叫），默认只找“一下”的音效。
  - 可选 排除：["路径或名字片段", …]。
  - 试听后改：加 "选": 2 换第 2 名，加 "不要": true 这处不配，再跑一遍 --export。

打分 = 语义（文件名+分类+“听起来像”与画面描述的相似度，和“只看听起来像”的相似度，各自在候选里标准化）
      + 形状（第一下的长度是否放得下、起音快不快、轻重对不对、尖不尖、有没有音高）
      + 听感黑名单（YAMNet 听出人声、卡通、铃声、提示音、音乐的扣分）。
每处给前 3 名；同一个声音一条片子最多用 --max-use 次、不连着用；最高分低于门槛就留空（宁缺毋滥）。

--favorite：把选中的音效写进声仓的一个收藏夹（没有就新建），并在每个音效的备注里追加“【收藏夹】第几秒 画面”。
  声仓开着会把文件写回去盖掉，所以 SoundShelf.exe 在运行时拒绝写入；写之前备份 settings.json。

--export <工作目录/sfx>：把选中的音效切成“一下”（合辑只取第一下、截到“最长”、尾巴淡出），写出这条片子自己的
  sfx_map.json（tgt = 最响 100ms 相对人声说话音量：重 -2.5 / 中 -4 / 轻 -5.5 / 环境音 -12 dB），并写 <导出目录>/../cues.json：
  python mix_aligned.py --voice voice.wav --cues cues.json --sfx-dir sfx --out mix.wav
  python sfx_audit.py cues.json sfx      # 被盖住的在 cues 那一处加第三项增益（如 [12.3, "sc04", 3]）
"""
import argparse
import datetime
import json
import os
import random
import shutil
import subprocess
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from shengcang_index import APPDATA, E5  # noqa: E402

INDEX = os.environ.get("SHENGCANG_INDEX", os.path.expanduser("~/音效包/声仓索引.json"))
MIN_SCORE = 0.9          # 最高分低于这个就留空（见 references/音效规范.md 的“声仓搜索”）

# YAMNet 听出这些就扣分：(英文标签, 扣分)。分数 ≥0.2 才算。
BAD_TAGS = {
    "Speech": 1.5, "Child speech": 1.5, "Conversation": 1.5, "Narration": 1.2, "Male speech": 1.5, "Female speech": 1.5,
    "Singing": 1.5, "Laughter": 1.0, "Cartoon": 2.0, "Boing": 2.0, "Ringtone": 1.5, "Telephone bell ringing": 1.2,
    "Beep": 0.8, "Sine wave": 0.8, "Video game music": 1.5, "Music": 0.4, "Theme music": 1.0, "Musical instrument": 0.6,
    "Animal": 1.5, "Dog": 1.5, "Bird": 0.8, "Gunshot": 2.0, "Machine gun": 2.0, "Explosion": 0.6, "Siren": 1.5,
    "Alarm": 1.0, "Shatter": 1.2, "Glass": 0.8, "Breaking": 0.8, "Splash, splatter": 0.6, "Chime": 0.6, "Bell": 0.6, "Tick-tock": 2.0, "Tick": 1.0, "Typewriter": 2.0, "Burping": 2.0, "Fart": 2.0,
}
HEAVY_TAGS = {"Thump": 0.4, "Boom": 0.4, "Bang": 0.3, "Slam": 0.3, "Explosion": 0.2, "Thunder": 0.2}

# 画面动作 → 该去哪几类找 + 补充的声音词。e5 小模型读不懂“划到背景”和英文名 Whoosh 是一回事，靠这张表搭桥。
# 主动作的类别 +IN_MAIN、次要动作的类别 +IN_SUB，命中了意图但都不在的 -OUT_CAT。
INTENTS = [   # 顺序 = 动作的主次：一句命中几个时，排在前面的是主动作
    ("转场", r"唰|嗖|咻|飞过|放大回|缩成|缩到|回到全屏|划到|划过|划走|划入|划回|切到|切回|转场|甩|换到|换镜|掠过|滑入|滑出|飞入|飞出|切换|翻到下一", ("效果音效/Whoosh", "效果音效/Whooshes", "效果音效/快切转场"), "whoosh swoosh 嗖 风声 转场"),
    ("照片", r"照片|拍照|快门|相机|截图", ("操作音效/相机",), "相机 快门 shutter camera"),
    ("门", r"门", ("操作音效/门窗",), "door 门"),
    ("笔", r"笔|写字|划线|划一道|打叉|打勾|圈出|签字|勾掉", ("操作音效/办公/铅笔写字",), "pencil writing 写字 笔 划"),
    ("点击", r"移到|跳到|移动到|点击|鼠标|按下|按钮|咔嗒|光标|高亮|数字|跳出|弹出", ("操作音效/按钮", "操作音效/电脑", "操作音效/界面", "效果音效/Short Hit"), "click 咔嗒 轻点 tick button"),
    ("冲击", r"压下|砸|冲击|重重|一顿|震|落定|定格|拍下来|盖章", ("效果音效/hit", "效果音效/Short Hit", "效果音效/Sub Hit", "效果音效/定音", "效果音效/Booms", "效果音效/Drops"), "hit impact 冲击 闷响 thump"),
    ("收尾", r"收尾|余韵|结束|落幕|结尾|署名", ("效果音效/Booms", "效果音效/定音", "效果音效/Sub Hit", "低沉氛围", "效果音效/hit"), "boom 低沉 余韵 cinematic impact"),
    ("纸", r"纸|翻页|翻书|合同|文件|报告|单据|票据", ("动作音效/纸类", "网络音效", "操作音效/办公"), "paper 纸 翻书 翻页"),
    ("落下", r"落下|掉|落到|放下|丢|扔", ("动作音效/碰撞", "动作音效/坠落", "动作音效/手部"), "drop 掉落 落地 碰撞"),
    ("脚步", r"走|脚步|踩", ("动作音效/走路",), "footsteps 脚步"),
    ("手机", r"手机|消息|微信|通知|短信", ("操作音效/手机", "操作音效/消息"), "phone 手机 消息"),
    ("雨", r"雨", ("场景音效/天气/雨",), "rain 雨"),
    ("街", r"街|车流|城市|马路|路口|商圈", ("场景音效/城市",), "city traffic 城市 街道 车流"),
    ("水", r"河|江|湖|溪|流水|水边", ("场景音效/天气/水", "操作音效/流水", "场景音效/海边"), "water river 流水 河"),
    ("风", r"刮风|风声|大风", ("场景音效/天气/刮风",), "wind 风"),
    ("鸟", r"鸟|树林|公园|森林|绿化", ("场景音效/森林", "场景音效/户外"), "birds forest 鸟叫 树林"),
    ("掌声", r"掌声|鼓掌", ("人声音效/掌声",), "applause 掌声"),
    ("心跳", r"心跳|紧张", ("人声音效/心跳", "网络音效"), "heartbeat 心跳"),
]
IN_MAIN, IN_SUB, OUT_CAT = 1.5, 0.3, 0.4   # 主动作的类别 / 次要动作的类别 / 命中意图但不在这些类别


def intents_of(text):
    """返回 (主动作名, 主类别, 次类别, 补充词)"""
    import re
    hit = [(n, cs, w) for n, pat, cs, w in INTENTS if re.search(pat, text)]
    if not hit:
        return None, (), (), ""
    sub = tuple(c for _, cs, _ in hit[1:] for c in cs if c not in hit[0][1])
    return hit[0][0], hit[0][1], sub, " ".join(w for _, _, w in hit)


def load_index(path):
    rows = json.load(open(path, encoding="utf-8"))
    base = os.path.splitext(path)[0]
    return rows, np.load(base + "_A.npy"), np.load(base + "_B.npy")


def zs(x):
    return (x - x.mean()) / (x.std() + 1e-9)


def shape_score(r, weight, maxlen, amb):
    """返回 (分数, 理由片段列表, 硬性不行)。"""
    s, why = 0.0, []
    L, att = r["len"], r["attack"]
    if not amb:
        if L > maxlen * 2.5:
            return 0, ["太长"], True
        if L > maxlen:
            s -= 0.6 * (L / maxlen - 1); why.append(f"第一下 {L}s 要截")
        if L < 0.06:
            s -= 0.4
        if att > max(0.12, maxlen * 0.7):
            s -= 0.8; why.append(f"起音慢 {att}s")
        if r["events"] > 1 and r["len"] < 0.05:
            s -= 0.3
    if r["hf"] > 0.45 or r["centroid"] > 6500:
        s -= 1.0; why.append("偏尖")
    if r["flat"] < 0.002 and not amb:
        s -= 0.5; why.append("有音高像提示音")
    low_name = (r["name"] + " " + r["category"]).lower()
    for w in ("explosion", "爆炸", "对讲机", "stutter", "glitch", "laser", "sci-fi", "scifi", "magic", "魔法"):
        if w in low_name:
            s -= 1.0; why.append(f"名字带{w}，口播不自然")
            break
    tags = {t[2]: t[3] for t in r["tags"]}
    for en, pen in BAD_TAGS.items():
        if tags.get(en, 0) >= 0.2:
            s -= pen; why.append(f"听着像{en}")
    heavy = sum(v for en, v in HEAVY_TAGS.items() if tags.get(en, 0) >= 0.15)
    if weight == "重":
        s += 0.5 * min(1, r["low"] / 0.3) + heavy
        if r["centroid"] > 3000:
            s -= 0.4
    elif weight == "轻":
        if r["low"] > 0.35:
            s -= 0.6; why.append("低频太重")
        s -= heavy
        if r["loud"] > -8 and r["low"] > 0.2:
            s -= 0.2
    return s, why, False


def search(rows, A, B, e5, cue, used, prev_path, max_use):
    main_i, cats, subcats, words = intents_of(cue["画面"])
    q = e5.embed([f"query: {cue['画面']} {words}".strip()])[0]
    kind = "amb" if cue.get("类型") == "amb" else "one"
    amb = kind == "amb"
    weight = cue.get("轻重", "中")
    maxlen = float(cue.get("最长", 1.0))
    excl = cue.get("排除", [])
    pool = [i for i, r in enumerate(rows) if r.get("kind", "one") == kind and not any(e in r["path"] for e in excl)]
    if not pool:
        return []
    idx = np.array(pool)
    sA, sB = A[idx] @ q, B[idx] @ q
    sem = 0.6 * zs(sA) + 0.4 * zs(sB)
    out = []
    for k, i in enumerate(pool):
        r = rows[i]
        sh, why, bad = shape_score(r, weight, maxlen, amb)
        if bad:
            continue
        n = used.get(r["path"], 0)
        if n >= max_use or r["path"] == prev_path:
            continue
        score = float(sem[k]) + sh - 0.15 * n
        if cats:
            score += IN_MAIN if r["category"].startswith(cats) else (IN_SUB if subcats and r["category"].startswith(subcats) else -OUT_CAT)
        if main_i == "收尾":   # 收尾要有余韵
            score += 0.5 if r["tail"] >= 0.8 else -0.5
        sounds = "、".join(t[1] for t in r["tags"][:3] if t[3] >= 0.08)
        reason = f"名字「{r['name']}」({r['category']})；听着像 {sounds}；第一下 {r['len']}s 起音 {r['attack']}s"
        if why:
            reason += "；" + "，".join(why)
        out.append({"score": round(score, 2), "sem": round(float(sem[k]), 2), "path": r["path"], "name": r["name"],
                    "category": r["category"], "tags": [t[1] for t in r["tags"][:3]], "len": r["len"], "attack": r["attack"],
                    "align": "peak" if r["attack"] > 0.06 else "on", "intent": main_i, "max": round(min(maxlen, r["len"] + 0.3), 2),
                    "reason": reason})
    out.sort(key=lambda x: -x["score"])
    return out[:3]


def soundshelf_running():
    r = subprocess.run(["tasklist", "/FI", "IMAGENAME eq SoundShelf.exe", "/NH"], capture_output=True, text=True,
                       encoding="gbk", errors="ignore")
    return "soundshelf.exe" in r.stdout.lower()


def write_favorite(name, picks):
    if soundshelf_running():
        print("声仓（SoundShelf.exe）正在运行：请先关掉声仓再写收藏夹，不然它会把改动盖掉。没有写入。")
        return False
    sp = os.path.join(APPDATA, "settings.json")
    st = json.load(open(sp, encoding="utf-8"))
    bak = sp + ".bak-" + datetime.datetime.now().strftime("%Y%m%d-%H%M%S")
    shutil.copy2(sp, bak)
    folders = st.setdefault("folders", [])
    f = next((x for x in folders if x["name"] == name), None)
    if f is None:
        fid = "f" + np.base_repr(int(time.time() * 1000), 36).lower() + np.base_repr(random.randrange(10 ** 6), 36).lower()
        f = {"id": fid, "name": name, "paths": []}
        folders.append(f)
    tags = st.setdefault("tags", {})
    for p in picks:
        if p["path"] not in f["paths"]:
            f["paths"].append(p["path"])
        note = f"【{name}】{p['t']}s {p['画面']}"
        old = tags.get(p["path"], "").strip()
        if note not in old:
            tags[p["path"]] = (old + " | " + note).strip(" |") if old else note
    tmp = sp + ".tmp"
    json.dump(st, open(tmp, "w", encoding="utf-8"), ensure_ascii=False)
    os.replace(tmp, sp)
    print(f"已写进声仓收藏夹「{name}」：{len(picks)} 个（备份 {bak}）")
    return True


TARGET = {"重": -2.5, "中": -4.0, "轻": -5.5, "amb": -12.0}   # 最响 100ms 相对人声说话音量（dB），mix_aligned 读 tgt；转场风声固定 -4


def export(chosen, sfx_dir, cues_out):
    from sfx_add import first_hit, load, SR
    import wave
    os.makedirs(sfx_dir, exist_ok=True)
    mp = os.path.join(sfx_dir, "sfx_map.json")
    # 目录里已有 sfx_map（探盘模板的 public/sfx_real）就并进去：先清掉上次导出的 sc**，别的不动
    smap = {k: v for k, v in json.load(open(mp, encoding="utf-8")).items() if not k.startswith("sc")} if os.path.exists(mp) else {}
    names, cues = {}, []
    for p in chosen:
        amb = p.get("类型") == "amb"
        key = (p["path"], p["max"], amb)
        if key not in names:
            nm = f"sc{len(names) + 1:02d}"
            x = load(p["path"], max(30, p["max"] + 5))
            if amb:
                y = x[: int(p["max"] * SR)].copy()
                f = min(len(y) // 2, int(0.8 * SR)); y[:f] *= np.linspace(0, 1, f); y[-f:] *= np.linspace(1, 0, f)
                y = y / (np.abs(y).max() + 1e-9) * 0.89
            else:
                y = first_hit(x, p["max"])            # 只要第一下、截到最长、尾巴淡出
            with wave.open(os.path.join(sfx_dir, nm + ".wav"), "wb") as w:
                w.setnchannels(1); w.setsampwidth(2); w.setframerate(SR)
                w.writeframes((np.clip(y, -1, 1) * 32767).astype(np.int16).tobytes())
            smap[nm] = {"file": nm + ".wav", "max": round(len(y) / SR, 2), "align": "on" if amb else p["align"],
                        "tgt": TARGET["amb"] if amb else (-4.0 if p.get("intent") == "转场" and p.get("轻重") != "重" else TARGET[p.get("轻重", "中")]), "use": p["画面"], "source": p["path"]}
            names[key] = nm
        cues.append([p["t"], names[key]])
    json.dump(smap, open(mp, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(cues, open(cues_out, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"已导出 {len(names)} 个音效 → {sfx_dir}（sfx_map.json），{len(cues)} 处 → {cues_out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("cues", nargs="?")
    ap.add_argument("--q", help="单条试搜的画面描述")
    ap.add_argument("--weight", default="中")
    ap.add_argument("--maxlen", type=float, default=1.0)
    ap.add_argument("--amb", action="store_true")
    ap.add_argument("--index", default=INDEX)
    ap.add_argument("--out")
    ap.add_argument("--max-use", type=int, default=3)
    ap.add_argument("--min-score", type=float, default=MIN_SCORE)
    ap.add_argument("--favorite")
    ap.add_argument("--export", help="导出目录（工作目录/sfx）")
    a = ap.parse_args()

    rows, A, B = load_index(a.index)
    e5 = E5()
    if a.q:
        cues = [{"t": 0, "画面": a.q, "轻重": a.weight, "最长": a.maxlen, **({"类型": "amb"} if a.amb else {})}]
    else:
        cues = json.load(open(a.cues, encoding="utf-8"))
    cues = sorted(cues, key=lambda c: c.get("t", 0))

    used, prev, results, chosen = {}, None, [], []
    for c in cues:
        top = search(rows, A, B, e5, c, used, prev, a.max_use)
        pick = top[0] if top and top[0]["score"] >= a.min_score else None
        if c.get("选") and len(top) >= int(c["选"]):      # 试听后改选第 2 / 第 3 名
            pick = top[int(c["选"]) - 1]
        if c.get("不要"):                                  # 试听后觉得这处不配更好
            pick = None
        if pick:
            used[pick["path"]] = used.get(pick["path"], 0) + 1
            prev = pick["path"]
            chosen.append({**pick, "t": c.get("t", 0), "画面": c["画面"], "轻重": c.get("轻重", "中"), "类型": c.get("类型")})
        results.append({**c, "pick": pick, "top3": top})

    for r in results:
        print(f"\n▶ {r.get('t', 0)}s  {r['画面']}（{r.get('轻重', '中')}，≤{r.get('最长', 1.0)}s）")
        if not r["pick"]:
            print("   留空：没有够格的（最高分 %s）" % (r["top3"][0]["score"] if r["top3"] else "-"))
        for j, x in enumerate(r["top3"]):
            mark = "★" if r["pick"] and x["path"] == r["pick"]["path"] else " "
            print(f"  {mark}{j + 1}. {x['score']:>5}  {x['category']}/{x['name']}  [{x['align']} ≤{x['max']}s]")
            print(f"       {x['reason']}")
    if a.out:
        json.dump(results, open(a.out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
        print(f"\n结果 → {a.out}")
    if a.favorite and chosen:
        write_favorite(a.favorite, chosen)
    if a.export:
        export(chosen, a.export, os.path.join(os.path.dirname(os.path.abspath(a.export)), "cues.json"))


if __name__ == "__main__":
    main()
