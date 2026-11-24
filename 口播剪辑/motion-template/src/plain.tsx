// 素版字（11.24 第二轮爆款手法，SKILL.md 第 13–15、19 条）：不垫纸条、不垫底框，主色字 + 紧阴影 + 大暗晕。
// 入场 6 帧带运动模糊、减速停、不回弹；旧词放大 1.3 倍变淡虚化退到后面；退场模糊淡出 0.3 秒。
import React from "react";
import { E, clamp, lerp } from "./engine/ease";
import { SERIF } from "./engine/fonts";

export const DEEP = "#1F2D3D";
export const BLUE = "#3E7CB1";
export const GREEN = "#2A8C5F";
export const RED = "#D9483B";
export const WHITE = "#FFFFFF";

// 浅墙上：紧阴影 + 一圈很淡的暗晕（字是主色，本身够深）；深色衣服上用白字：紧阴影 + 大暗晕
const shadow = (c: string) =>
  c === WHITE
    ? "0 3px 4px rgba(0,0,0,0.55), 0 0 26px rgba(0,0,0,0.45)"
    : "0 3px 6px rgba(20,28,40,0.30), 0 0 30px rgba(20,28,40,0.16)";

export type Part = { s: string; c?: string };
type From = "l" | "r" | "u" | "d";

/** 一块素版字。x,y 是左上角（anchor=left）或上边中点（anchor=center） */
export const Word: React.FC<{
  t: number;
  at: number;
  out?: number;
  recede?: number; // 旧词退后：这一刻起放大、变淡、虚化，留在原地当底
  gone?: number; // 退后之后彻底淡掉
  x: number;
  y: number;
  size: number;
  parts: Part[];
  from?: From;
  anchor?: "left" | "center" | "right";
  dist?: number;
  relight?: number; // 回扣：再亮一下（放大 1.12 回落）
}> = ({ t, at, out = Infinity, recede, gone, x, y, size, parts, from = "l", anchor = "left", dist = 80, relight }) => {
  if (t < at - 0.01 || t > out + 0.35 || (gone !== undefined && t > gone + 0.35)) return null;
  const k = E.outCubic(clamp((t - at) / 0.2)); // 6 帧
  const r = recede === undefined ? 0 : E.outCubic(clamp((t - recede) / 0.3));
  const o = E.inCubic(clamp((t - out) / 0.3));
  const g = gone === undefined ? 0 : E.inCubic(clamp((t - gone) / 0.3));
  const rl = relight === undefined ? 0 : (() => {
    const d = t - relight;
    return d > 0 && d < 0.5 ? Math.sin((d / 0.5) * Math.PI) : 0;
  })();
  const dx = from === "l" ? -dist : from === "r" ? dist : 0;
  const dy = from === "u" ? -dist : from === "d" ? dist : 0;
  const op = clamp(k * 1.6) * (1 - 0.78 * r) * (1 - o) * (1 - g);
  const blur = (1 - k) * 8 + r * 6 + o * 8;
  const sc = 1 + 0.3 * r + 0.12 * rl;
  const tx = anchor === "center" ? "-50%" : anchor === "right" ? "-100%" : "0%";
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translateX(${tx}) translate(${dx * (1 - k)}px, ${dy * (1 - k) - 20 * r}px) scale(${sc})`,
        transformOrigin: anchor === "center" ? "50% 60%" : anchor === "right" ? "100% 60%" : "0% 60%",
        opacity: op,
        filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
        whiteSpace: "nowrap",
        fontFamily: SERIF,
        fontSize: size,
        lineHeight: 1.08,
        letterSpacing: size > 100 ? 2 : 1,
      }}
    >
      {parts.map((p, i) => (
        <span key={i} style={{ color: p.c ?? DEEP, textShadow: shadow(p.c ?? DEEP) }}>
          {p.s}
        </span>
      ))}
    </div>
  );
};

/** 大字幕（用户 11.24：上面的大字和下面字幕重复，干脆放到下面）：人物全屏段不再单独出字幕，
 *  正在说的这句放大放在胸前字幕位，关键词更大、换主色；下一句进来时这一句往上退、变小变淡。
 *  深蓝字 + 白描边（胸前有浅色衬衫也有深色外套，两种底都看得清），不垫底框。 */
export type BPart = { s: string; c?: string; big?: boolean };
export const BigLine: React.FC<{
  t: number;
  at: number;
  next?: number; // 下一句进来：往上退
  gone?: number; // 再下一句进来：消失
  out?: number; // 段落结束：模糊淡出
  parts: BPart[];
  size?: number;
  bigSize?: number;
  bottom?: number;
  pulse?: number; // 关键词说到时再砸一下
}> = ({ t, at, next, gone, out = Infinity, parts, size = 84, bigSize = 124, bottom = 1680, pulse }) => {
  if (t < at - 0.01 || t > out + 0.3 || (gone !== undefined && t > gone + 0.25)) return null;
  const k = E.outCubic(clamp((t - at) / 0.2));
  const r = next === undefined ? 0 : E.outCubic(clamp((t - next) / 0.25));
  const g = gone === undefined ? 0 : E.inCubic(clamp((t - gone) / 0.25));
  const o = E.inCubic(clamp((t - out) / 0.3));
  const p = pulse === undefined ? 0 : (() => {
    const d = t - pulse;
    return d > 0 && d < 0.35 ? Math.sin((d / 0.35) * Math.PI) : 0;
  })();
  const op = clamp(k * 1.6) * (1 - 0.68 * r) * (1 - g) * (1 - o);
  const blur = (1 - k) * 9 + r * 1.5 + o * 8 + g * 4;
  return (
    <div
      style={{
        position: "absolute",
        left: 540,
        top: bottom,
        transform: `translate(-50%, -100%) translateY(${(1 - k) * 46 - r * 128}px) scale(${(1 - 0.24 * r) * (1 + 0.08 * p)})`,
        transformOrigin: "50% 100%",
        opacity: op,
        filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
        whiteSpace: "nowrap",
        fontFamily: SERIF,
        lineHeight: 1,
        display: "flex",
        alignItems: "baseline",
      }}
    >
      {parts.map((q, i) => (
        <span
          key={i}
          style={{
            fontSize: q.big ? bigSize : size,
            color: q.c ?? DEEP,
            WebkitTextStroke: `${q.big ? 11 : 9}px #FFFFFF`,
            paintOrder: "stroke fill",
            textShadow: "0 6px 14px rgba(20,28,40,0.28)",
            letterSpacing: 1,
          }}
        >
          {q.s}
        </span>
      ))}
    </div>
  );
};

/** 逐字换词：每一段 a→b 在 at 那一刻换（说到哪个字换哪个字），2–3 帧模糊交叉；换上的字用主色 */
export type Swap = { a: string; b: string; at: number; ca?: string; cb?: string };
export const SwapLine: React.FC<{ t: number; segs: Swap[]; size: number; shadowed?: boolean }> = ({ t, segs, size, shadowed }) => (
  <span style={{ whiteSpace: "nowrap", fontFamily: SERIF, fontSize: size, lineHeight: 1.1 }}>
    {segs.map((s, i) => {
      const k = clamp((t - s.at) / 0.09);
      const showB = k >= 0.5;
      const blur = Math.sin(k * Math.PI) * 7;
      const ca = s.ca ?? DEEP;
      const cb = s.cb ?? s.ca ?? DEEP;
      const col = showB ? cb : ca;
      return (
        <span
          key={i}
          style={{
            display: "inline-block",
            color: col,
            filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
            opacity: lerp(1, 0.55, Math.sin(k * Math.PI)),
            textShadow: shadowed ? shadow(col) : undefined,
          }}
        >
          {showB ? s.b : s.a}
        </span>
      );
    })}
  </span>
);
