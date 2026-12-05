# -*- coding: utf-8 -*-
"""给声仓（SoundShelf）管理的音效库建“按画面搜”用的索引。

python shengcang_index.py [--out 索引.json，默认环境变量 SHENGCANG_INDEX 或 ~/音效包/声仓索引.json] [--limit N] [--full]

- 读声仓的 catalog.json（%APPDATA%/声仓/），整类排除口播/探盘用不上的
  （武器、动物、体育、载具、复古 8bit、乐器、打斗、军事、宇宙、钟表秒针、riser、倒放蓄势、人声怪声……）
  和用户否掉的声音（硬币、秒针、打字机、riser、duang、卡通）。
- 内容相同的文件（库里“操作音效/介质”“细节音效/介质”“动作音效/碰撞”是同一批）只留一个。
- 每个文件测“第一下”（合辑只看第一个声音，sfx_add 也只切第一下）：
  起音 attack（出声到最响）、长度 len、峰后尾巴 tail、频谱重心 centroid、>5kHz 能量占比 hf、<200Hz 占比 low、
  频谱平坦度 flat（低=有音高，像提示音）、最响 400ms 的响度 loud（dBFS，近似 LUFS）。
- 用声仓自带的 YAMNet 听“第一下”到底是什么声，存前 5 个标签（中英）。
- 用声仓自带的 e5 模型算两个向量：A = 文件名 + 分类 + 听起来像；B = 只有“听起来像”（文件名不可信时靠它）。
- 结果存 <out>（列表）和 <out 去掉 .json>_A.npy / _B.npy（和列表同序）。按 路径+大小+修改时间 增量，--full 全部重算。
"""
import argparse
import hashlib
import json
import os
import subprocess
import sys
from concurrent.futures import ThreadPoolExecutor

import numpy as np

# 声仓（SoundShelf）的数据目录和安装目录：默认按 Windows 安装位置找，装在别处就设环境变量
APPDATA = os.environ.get("SHENGCANG_APPDATA", os.path.join(os.environ.get("APPDATA", ""), "声仓"))
PROG = os.environ.get("SHENGCANG_SMART", os.path.join(os.environ.get("LOCALAPPDATA", ""), "Programs", "SoundShelf", "resources", "smart"))
E5_DIR = os.path.join(APPDATA, "smart", "e5")
SR = 16000

# 整类不要（前缀匹配 category）
EXCLUDE_CAT = (
    "武器音效", "动物音效", "体育音效", "载具音效", "乐器音效",
    "操作音效/复古", "操作音效/界面/UI-选择(复古游戏)", "操作音效/手机/iPhone音效/Iphone1", "操作音效/手机/iPhone音效/Iphone2",
    "操作音效/烟花", "操作音效/电话", "动作音效/打斗", "场景音效/军事", "场景音效/天气/宇宙", "场景音效/天气/太空",
    "细节音效/时间", "细节音效/情绪", "效果音效/Rise", "效果音效/Reverse", "效果音效/Drones", "效果音效/Downers",
)
# 人声只留这几类，其余（咳嗽、放屁、喷嚏、尖叫、哭……）不要
KEEP_VOICE = ("人声音效/掌声", "人声音效/心跳", "人声音效/呼吸")
# 名字里带这些的不要（用户否过：硬币、秒针、打字机、riser、duang、卡通…）
BAN_WORDS = ("硬币", "金币", "收银", "秒针", "表针", "时钟", "钟表", "摆钟", "倒计时", "打字", "typewriter", "riser", "rise ",
             "duang", "弹簧", "boing", "卡通", "cartoon", "放屁", "呕吐", "尖叫", "割喉", "枪", "gun", "bullet", "monster",
             "undead", "nuclear", "black hole", "laser", "激光", "鬼", "恐怖", "horror", "订单")
AUD = (".wav", ".mp3", ".m4a", ".caf", ".wma", ".flac", ".aif", ".aiff")


def wanted(item):
    cat, name, path = item["category"], item["name"], item["path"]
    if os.path.basename(path).startswith("._") or not path.lower().endswith(AUD):
        return False
    if cat.startswith(EXCLUDE_CAT):
        return False
    if cat.startswith("人声音效") and not cat.startswith(KEEP_VOICE):
        return False
    low = (name + " " + cat).lower()
    return not any(w in low for w in BAN_WORDS)


def decode(p, t=20):
    raw = subprocess.run(["ffmpeg", "-v", "error", "-i", p, "-ac", "1", "-ar", str(SR), "-t", str(t), "-f", "f32le", "-"],
                         capture_output=True).stdout
    return np.frombuffer(raw, np.float32).copy()


def file_dur(p):
    r = subprocess.run(["ffprobe", "-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", p], capture_output=True, text=True)
    try:
        return round(float(r.stdout.strip()), 2)
    except ValueError:
        return None


def measure(p):
    """返回 (特征 dict, 第一下的波形)。"""
    x = decode(p)
    if len(x) < SR * 0.03 or not np.isfinite(x).all() or np.abs(x).max() < 1e-4:
        return None, None
    hop = SR // 100
    n = len(x) // hop
    db = 20 * np.log10(np.sqrt((x[: n * hop].reshape(n, hop) ** 2).mean(1) + 1e-12))
    act = np.where(db > db.max() - 30)[0]
    # 按 >0.3 秒的静音切成几下
    events, s, last = [], act[0], act[0]
    for i in act[1:]:
        if i - last > 30:
            events.append((s, last)); s = i
        last = i
    events.append((s, last))
    s, e = events[0]
    pk = s + int(np.argmax(db[s:e + 1]))
    seg = x[s * hop:(e + 1) * hop]
    # 频谱：第一下按 2048 点分帧平均
    w = 2048
    if len(seg) < w:
        seg_f = np.pad(seg, (0, w - len(seg)))[None]
    else:
        k = len(seg) // w
        seg_f = seg[: k * w].reshape(k, w)
    spec = (np.abs(np.fft.rfft(seg_f * np.hanning(w), axis=1)) ** 2).mean(0) + 1e-12
    f = np.fft.rfftfreq(w, 1 / SR)
    tot = spec.sum()
    win = max(1, min(40, e - s + 1))          # 最响 400ms
    rms = np.sqrt((10 ** (db[s:e + 1] / 10)).astype(np.float64))
    loud = 20 * np.log10(np.convolve(rms ** 2, np.ones(win) / win, "valid").max() ** 0.5 + 1e-12)
    feats = {
        "lead": round(s * 0.01, 2), "attack": round((pk - s) * 0.01, 2), "len": round((e - s + 1) * 0.01, 2),
        "tail": round((e - pk) * 0.01, 2), "events": len(events),
        "centroid": int((spec * f).sum() / tot), "hf": round(float(spec[f > 5000].sum() / tot), 3),
        "low": round(float(spec[f < 200].sum() / tot), 3),
        "flat": round(float(np.exp(np.log(spec).mean()) / spec.mean()), 4),
        "loud": round(float(loud), 1), "peak": round(float(20 * np.log10(np.abs(x).max())), 1),
        "body_ratio": round(float((e - s + 1) / max(1, n)), 2),
    }
    first = x[s * hop: min(len(x), (e + 1) * hop, s * hop + 10 * SR)]
    return feats, first


class Yamnet:
    def __init__(self):
        import onnxruntime as ort
        self.s = ort.InferenceSession(os.path.join(PROG, "yamnet.onnx"), providers=["CPUExecutionProvider"])
        self.labels = json.load(open(os.path.join(PROG, "labels.json"), encoding="utf-8"))

    def tags(self, wav, k=5):
        if len(wav) < SR:
            wav = np.pad(wav, (0, SR - len(wav)))
        wav = wav / (np.abs(wav).max() + 1e-9) * 0.9      # 太轻的声音 YAMNet 会听成“安静”
        sc = self.s.run(None, {"waveform": wav.astype(np.float32)})[0].mean(0)
        idx = np.argsort(-sc)[:k]
        out = []
        for i in idx:
            en = self.labels[i]["en"].split(",")[0].strip()
            out.append([int(i), self.labels[i]["zh"] or en, en, round(float(sc[i]), 3)])   # 少数类没有中文名
        return out


class E5:
    def __init__(self):
        import onnxruntime as ort
        from tokenizers import Tokenizer
        self.tok = Tokenizer.from_file(os.path.join(E5_DIR, "tokenizer.json"))
        self.s = ort.InferenceSession(os.path.join(E5_DIR, "model_int8.onnx"), providers=["CPUExecutionProvider"])

    def embed(self, texts, bs=32):
        out = []
        for i in range(0, len(texts), bs):
            encs = [self.tok.encode(t) for t in texts[i:i + bs]]
            L = min(128, max(len(e.ids) for e in encs))
            ids = np.zeros((len(encs), L), np.int64); mask = np.zeros_like(ids)
            for j, e in enumerate(encs):
                m = min(L, len(e.ids)); ids[j, :m] = e.ids[:m]; mask[j, :m] = 1
            ids[mask == 0] = 1                                         # <pad>
            h = self.s.run(None, {"input_ids": ids, "attention_mask": mask, "token_type_ids": np.zeros_like(ids)})[0]
            v = (h * mask[..., None]).sum(1) / mask.sum(1, keepdims=True)
            out.append(v / np.linalg.norm(v, axis=1, keepdims=True))
        return np.concatenate(out).astype(np.float32) if out else np.zeros((0, 384), np.float32)


def sound_words(tags):
    return " ".join(f"{z} {e}" for _, z, e, sc in tags[:3] if sc >= 0.08) or "未知"


def passage_a(r):
    cat = r["category"].replace("/", " ")
    return f"passage: {r['name']} {cat} 听起来像 {sound_words(r['tags'])}"


def passage_b(r):
    return f"passage: 听起来像 {sound_words(r['tags'])}"


def md5(p):
    h = hashlib.md5()
    with open(p, "rb") as fh:
        for b in iter(lambda: fh.read(1 << 20), b""):
            h.update(b)
    return h.hexdigest()


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=os.environ.get("SHENGCANG_INDEX", os.path.expanduser("~/音效包/声仓索引.json")))
    ap.add_argument("--limit", type=int, default=0, help="只跑前 N 个（试跑用）")
    ap.add_argument("--full", action="store_true", help="不用缓存，全部重算")
    a = ap.parse_args()

    cat = json.load(open(os.path.join(APPDATA, "catalog.json"), encoding="utf-8"))
    items = [c for c in cat if wanted(c)]
    if a.limit:
        items = items[: a.limit]
    print(f"声仓目录 {len(cat)} 个，要索引 {len(items)} 个", flush=True)

    base = os.path.splitext(a.out)[0]
    old = {}
    if os.path.exists(a.out) and not a.full:
        for r in json.load(open(a.out, encoding="utf-8")):
            old[r["path"]] = r

    # 去重：内容一样只留第一个
    def stat(c):
        st = os.stat(c["path"])
        return c, st.st_size, int(st.st_mtime)
    with ThreadPoolExecutor(8) as ex:
        stats = list(ex.map(stat, items))
    todo, rows, seen = [], [], {}
    for c, size, mt in stats:
        o = old.get(c["path"])
        if o and o.get("size") == size and o.get("mtime") == mt:
            h = o["md5"]
        else:
            h = md5(c["path"])
        if h in seen:
            seen[h].setdefault("dups", []).append(c["path"])
            continue
        if o and o.get("md5") == h and "tags" in o:
            r = dict(o); r.pop("dups", None)
        else:
            r = {"path": c["path"], "name": c["name"], "category": c["category"], "size": size, "mtime": mt, "md5": h}
            todo.append(r)
        seen[h] = r
        rows.append(r)
    print(f"去重后 {len(rows)} 个，其中新算 {len(todo)} 个", flush=True)

    yam = Yamnet()

    def work(r):
        try:
            f, first = measure(r["path"])
            return r, f, first, file_dur(r["path"])
        except Exception as e:                       # 坏文件跳过
            return r, None, None, str(e)
    done = 0
    with ThreadPoolExecutor(8) as ex:
        for r, f, first, d in ex.map(work, todo):
            if f is None:
                r["bad"] = True
            else:
                r["dur"] = d
                r.update(f)
                r["tags"] = yam.tags(first)
            done += 1
            if done % 200 == 0:
                print(f"  {done}/{len(todo)}", flush=True)
    rows = [r for r in rows if not r.get("bad")]
    for r in rows:
        r["kind"] = "amb" if (r.get("dur") or 0) > 6 and r["len"] > 4 else "one"

    e5 = E5()
    A = e5.embed([passage_a(r) for r in rows])
    B = e5.embed([passage_b(r) for r in rows])
    np.save(base + "_A.npy", A); np.save(base + "_B.npy", B)
    json.dump(rows, open(a.out, "w", encoding="utf-8"), ensure_ascii=False)
    print(f"完成：{len(rows)} 个 → {a.out}", flush=True)


if __name__ == "__main__":
    sys.exit(main())
