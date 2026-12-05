// 说到词才亮 + 老虎机换词（2026-11-29 第三批，学 OpenMontage 的 asr-keyword-glow / vertical-spring-ticker / slot-machine-reveal /
// roll-flipbook-word-cycle / split-anchor-word-slot，代码自己写）
//
// GlowLine 说到词才亮：一行字，每个词按自己的开口时间（whisper 逐字时间，记得按“字和人声同步”核对）走一条包络：
//   起（0.1–0.25 秒直线升到满：发光 + 放大）→ 说话期间保持 → 说完 0.2–0.5 秒落到余光（0.15–0.4），留个“说过了”的痕迹，不归零
//   普通版：发光 15–25px、放大 3–10%；卡拉 OK 版：发光 30–45px、放大 15–25%、余光更暗——两种别混着用（中间值看着半吊子）
//   品牌词 / 最重的词持续 1.5–2 倍长
// SlotWord 老虎机换词：一个固定的窗口（高度 = 一个字行高），词一格格往上滚；每一格是一下“弹簧”：0.3–0.7 秒、back.out 1.4–2.0，
//   相邻两格隔 0.3–0.5 秒（比单格时长短，叠在一起才有“咔哒咔哒”的感觉；隔太开像懒洋洋地滑）；最后一格可以 2.5 落得更狠。
//   anchor：窗口左边固定一段不动的字（“首付 [三成 → 两成 → 一成五]”），只滚后半截。
import React from "react";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C } from "./engine/theme";
import { SONG } from "./engine/fonts";

export type GWord = { s: string; t0?: number; t1?: number; hold?: number }; // t0/t1 = 这个词开口 / 说完的秒；没有时间的词不参与

const envOf = (t: number, w: GWord, attack: number, release: number, rest: number) => {
  if (w.t0 == null) return 0;
  const t1 = (w.t1 ?? w.t0 + 0.4) + (w.hold ?? 0);
  if (t < w.t0) return 0;
  if (t < w.t0 + attack) return (t - w.t0) / attack;
  if (t < t1) return 1;
  if (t < t1 + release) return lerp(1, rest, (t - t1) / release);
  return rest;
};

export const GlowLine: React.FC<{
  t: number;
  words: GWord[];
  at?: number; // 整行出现
  out?: number;
  size?: number;
  font?: string;
  color?: string;
  glow?: string; // 发光色
  hot?: string; // 正在说的词的颜色（不给就不变色，只发光）
  karaoke?: boolean;
  style?: React.CSSProperties;
}> = ({ t, words, at = (words.find((w) => w.t0 != null)?.t0 ?? 0) - 0.2, out = Infinity, size = 84, font = SONG, color = C.text, glow = C.orange, hot, karaoke = false, style }) => {
  if (t < at - 0.01 || t > out + 0.3) return null;
  const attack = 0.15, release = karaoke ? 0.4 : 0.3, rest = karaoke ? 0.12 : 0.25;
  const maxBlur = karaoke ? 38 : 20, boost = karaoke ? 0.2 : 0.07;
  const a = E.outCubic(clamp(invLerp(at, at + 0.25, t))) * (1 - (Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.3, t))) : 0));
  return (
    <div style={{ fontFamily: font, fontSize: size, fontWeight: 900, color, whiteSpace: "nowrap", opacity: a, lineHeight: 1.2, ...style }}>
      {words.map((w, i) => {
        const k = envOf(t, w, attack, release, rest);
        const live = w.t0 != null && t >= w.t0 && t < (w.t1 ?? w.t0 + 0.4) + (w.hold ?? 0) + 0.05;
        return (
          <span key={i} style={{ display: "inline-block", transform: `scale(${(1 + boost * k).toFixed(4)})`, transformOrigin: "50% 70%",
            color: hot && live ? hot : karaoke && w.t0 != null && t < w.t0 ? C.muted : undefined,
            textShadow: k > 0.01 ? `0 0 ${(maxBlur * k).toFixed(1)}px ${glow}, 0 0 ${(maxBlur * k * 0.4).toFixed(1)}px ${glow}` : undefined }}>
            {w.s}
          </span>
        );
      })}
    </div>
  );
};

/* ---------------------------------------------------------------- 老虎机换词 */
export const SlotWord: React.FC<{
  t: number;
  items: string[]; // 依次出现的词（第 0 个开场就在）
  steps: number[]; // 每一格开始滚的秒（长度 = items.length - 1）
  at?: number;
  out?: number;
  anchor?: string; // 左边不动的字
  size?: number;
  font?: string;
  color?: string;
  accent?: string; // 滚动的词的颜色
  dur?: number; // 每格弹簧时长 0.3–0.7
  bounce?: number; // 1.4–2.0；最后一格自动 +0.5
  width?: number; // 窗口宽（不给按最长的词估）
  style?: React.CSSProperties;
}> = ({ t, items, steps, at = (steps[0] ?? 0) - 0.6, out = Infinity, anchor, size = 110, font = SONG, color = C.text, accent = C.orange, dur = 0.5, bounce = 1.7, width, style }) => {
  if (t < at - 0.01 || t > out + 0.3) return null;
  const lh = size * 1.25; // 窗口高 = 一行
  // 每一格是一个独立的弹簧，位移加起来（叠在一起才有咔哒感）
  let y = 0;
  steps.forEach((s, i) => {
    const raw = clamp((t - s) / dur);
    if (raw > 0) y += E.outBack(raw, i === steps.length - 1 ? bounce + 0.5 : bounce);
  });
  const longest = Math.max(...items.map((s) => Array.from(s).length));
  const ww = width ?? longest * size * 1.02 + size * 0.2;
  const a = E.outCubic(clamp(invLerp(at, at + 0.3, t))) * (1 - (Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.3, t))) : 0));
  return (
    <div style={{ display: "inline-flex", alignItems: "center", fontFamily: font, fontWeight: 900, fontSize: size, color, whiteSpace: "nowrap", opacity: a, ...style }}>
      {anchor && <span style={{ marginRight: size * 0.15 }}>{anchor}</span>}
      <span style={{ position: "relative", display: "inline-block", width: ww, height: lh, overflow: "hidden" }}>
        <span style={{ position: "absolute", left: 0, top: 0, width: ww, transform: `translateY(${(-y * lh).toFixed(2)}px)` }}>
          {items.map((s, i) => (
            <span key={i} style={{ display: "block", height: lh, lineHeight: `${lh}px`, color: accent, textAlign: anchor ? "left" : "center" }}>{s}</span>
          ))}
        </span>
        {/* 窗口上下沿淡出，像真的滚轮 */}
        <span style={{ position: "absolute", inset: 0, background: `linear-gradient(${C.bg}, transparent 18%, transparent 82%, ${C.bg})`, opacity: 0.55, pointerEvents: "none" }} />
      </span>
    </div>
  );
};
