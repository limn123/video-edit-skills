// 打字带错字 + 数字越数越大（2026-11-29 第二批，学 OpenMontage 的 discrete-text-sequence / counting-dynamic-scale，代码自己写）
//
// typeStates：把“打字脚本”变成按时间切换的整句状态（不是逐字平滑切片），所以能打错、回删、停下来想、一下粘贴一串。
//   脚本：["其实最该看的是", ["pause", 0.6], "地段", ["back", 2], "总价"]
//     字符串 = 一个个打出来；["pause", 秒] = 停住像在想（0.8–2 秒，<0.5 秒像卡了）；["back", n] = 回删 n 个字（每个 0.06 秒）；
//     ["paste", "一串"] = 一下子出来一串
//   打字间隔 0.06–0.20 秒（默认 0.11 ± 35% 抖动，人打字不匀速）；逗号句号后多停 0.3 秒
// TypoLine：显示 + 光标（闪烁周期 0.9 秒；正在打字时光标常亮不闪）+ 打完轻跳 1.05（0.2 秒）
// GrowCount：数字从 from 数到 to，同时字号从 sizeFrom 倍长到满（同一条 power2.out 缓动），落定后单位 back.out(1.6) 弹进、小字淡入
import React from "react";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C } from "./engine/theme";
import { NUM, SANS } from "./engine/fonts";
import { rnd } from "./kit";

export type TypeStep = string | ["pause", number] | ["back", number] | ["paste", string];
export type TState = { t: number; text: string };

export const typeStates = (start: number, steps: TypeStep[], rate = 0.11, jitter = 0.35, seed = 1): TState[] => {
  const out: TState[] = [{ t: start, text: "" }];
  let cur = "";
  let t = start;
  let i = 0;
  for (const s of steps) {
    if (typeof s === "string") {
      for (const ch of Array.from(s)) {
        t += rate * (1 + (rnd(seed * 13 + i++) - 0.5) * 2 * jitter);
        cur += ch;
        out.push({ t, text: cur });
        if ("，。！？、,.!?".includes(ch)) t += 0.3;
      }
    } else if (s[0] === "pause") {
      t += s[1];
    } else if (s[0] === "back") {
      const arr = Array.from(cur);
      for (let k = 0; k < s[1]; k++) {
        t += 0.06;
        arr.pop();
        out.push({ t, text: arr.join("") });
      }
      cur = arr.join("");
      t += 0.12; // 删完愣一下再接着打
    } else if (s[0] === "paste") {
      t += rate;
      cur += s[1];
      out.push({ t, text: cur });
    }
  }
  return out;
};

export const stateAt = (t: number, st: TState[]) => {
  let k = -1;
  for (let i = 0; i < st.length; i++) if (t >= st[i].t) k = i;
  return { text: k >= 0 ? st[k].text : "", since: k >= 0 ? t - st[k].t : -1, done: k === st.length - 1, idx: k };
};

/** 关键词着色：hl 里的词出现在已打出的文字里就换色 */
const paint = (text: string, hl: string[] = [], accent: string) => {
  if (!hl.length) return text;
  const parts: React.ReactNode[] = [];
  let rest = text;
  let key = 0;
  while (rest.length) {
    let best = -1;
    let word = "";
    for (const w of hl) {
      const p = rest.indexOf(w);
      if (p >= 0 && (best < 0 || p < best)) {
        best = p;
        word = w;
      }
    }
    if (best < 0) {
      parts.push(rest);
      break;
    }
    if (best > 0) parts.push(rest.slice(0, best));
    parts.push(<span key={key++} style={{ color: accent }}>{word}</span>);
    rest = rest.slice(best + word.length);
  }
  return parts;
};

export const TypoLine: React.FC<{
  t: number;
  states: TState[];
  out?: number;
  size?: number;
  color?: string;
  accent?: string;
  hl?: string[];
  font?: string;
  pulse?: boolean;
  style?: React.CSSProperties;
}> = ({ t, states, out = Infinity, size = 84, color = C.text, accent = C.orange, hl, font = SANS, pulse = true, style }) => {
  if (t < states[0].t - 0.01 || t > out + 0.3) return null;
  const { text, since, done } = stateAt(t, states);
  const typing = since >= 0 && since < 0.45 && !done;
  const blinkOn = typing || Math.sin(((t - states[0].t) / 0.9) * Math.PI * 2 + Math.PI / 2) > 0;
  const lastT = states[states.length - 1].t;
  const pk = pulse && t >= lastT ? Math.sin(Math.PI * clamp(invLerp(lastT, lastT + 0.2, t))) : 0;
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.3, t))) : 0;
  return (
    <div style={{ fontFamily: font, fontSize: size, color, lineHeight: 1.2, whiteSpace: "nowrap", display: "inline-flex", alignItems: "center",
      transform: `scale(${1 + 0.05 * pk})`, opacity: 1 - q, ...style }}>
      <span>{paint(text, hl, accent)}</span>
      <span style={{ display: "inline-block", width: Math.max(4, size * 0.07), height: size * 0.95, marginLeft: size * 0.06, background: accent, opacity: blinkOn && !(done && t > lastT + 1.2) ? 1 : 0, borderRadius: 2 }} />
    </div>
  );
};

export const GrowCount: React.FC<{
  t: number;
  at: number;
  to: number;
  from?: number;
  dur?: number; // 1.2–2.5
  size?: number; // 落定字号
  sizeFrom?: number; // 起始字号 = 落定 × 0.4–0.6
  decimals?: number;
  suffix?: string;
  label?: string;
  color?: string;
  accent?: string;
  x?: number;
  y?: number;
  out?: number;
}> = ({ t, at, to, from = 0, dur = 1.8, size = 260, sizeFrom = 0.5, decimals = 0, suffix, label, color = C.text, accent = C.orange, x = 540, y = 900, out = Infinity }) => {
  if (t < at - 0.01 || t > out + 0.3) return null;
  const k = E.outQuad(clamp(invLerp(at, at + dur, t)));
  const v = lerp(from, to, k);
  const fs = size * lerp(sizeFrom, 1, k);
  const ks = clamp(invLerp(at + dur, at + dur + 0.45, t));
  const sk = ks > 0 ? E.outBack(ks, 1.6) : 0;
  const kl = E.outCubic(clamp(invLerp(at + dur + 0.15, at + dur + 0.55, t)));
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.3, t))) : 0;
  return (
    <div style={{ position: "absolute", left: x, top: y, transform: "translate(-50%, -50%)", display: "flex", flexDirection: "column", alignItems: "center", opacity: 1 - q }}>
      <div style={{ display: "flex", alignItems: "baseline", whiteSpace: "nowrap" }}>
        <span style={{ fontFamily: NUM, fontWeight: 700, fontSize: fs, color, fontVariantNumeric: "tabular-nums", lineHeight: 1 }}>{v.toFixed(decimals)}</span>
        {suffix && <span style={{ fontFamily: SANS, fontSize: size * 0.32, color: accent, marginLeft: size * 0.05, display: "inline-block", opacity: clamp(ks * 3),
          transform: `translateX(${(1 - sk) * 40}px) scale(${0.6 + 0.4 * sk})`, transformOrigin: "left bottom" }}>{suffix}</span>}
      </div>
      {label && <div style={{ fontFamily: SANS, fontSize: size * 0.2, color: C.sub, marginTop: size * 0.06, opacity: kl, transform: `translateY(${(1 - kl) * 14}px)` }}>{label}</div>}
    </div>
  );
};
