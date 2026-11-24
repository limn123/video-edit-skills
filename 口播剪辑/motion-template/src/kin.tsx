// 文字积木（11.24 第三版：用户说“入场太单调、字太丑”，按剪映字幕预设包重做）
// - 字体按句子用途选，一条片两三种，不花哨：宋体 Black（陈述 / 结论 / 开场标题）、得意黑（生活化短词）、思源黑（打字疑问句）
// - 预设包的样子：白字为主 + 一个强调色；硬投影（黑、右下错开、几乎不虚）+ 一圈暗晕，不加粗描边
// - 入场按句子类型轮换：fade 模糊变清 / wipe 向右露出 / char 逐字显影 / type 打字光标 / slam 缩小到位 / rise 向上滑动；竖排落字用 Vert
// - 一句里每一段可以有自己的出现时间（一大一小：小字先铺垫，关键词说到时再到）
import React from "react";
import { E, clamp } from "./engine/ease";
import { NUM, SANS, SONG } from "./engine/fonts";

export const HARD = "4px 5px 0 rgba(0,0,0,.62), 0 0 3px rgba(0,0,0,.75), 0 6px 22px rgba(0,0,0,.5), 0 0 46px rgba(0,0,0,.28)";
export const WH = "#FFFFFF";
export const RED = "#D7372B"; // 别来 / 结论
export const SKY = "#7DB8EC"; // 上海（深色外套、浅色衬衫上都看得清的亮蓝）
export const LEAF = "#6CCB93"; // 本地
export const YEL = "#FFE27A";

export type FX = "fade" | "wipe" | "char" | "type" | "slam" | "rise";
export type KFont = "song" | "smiley" | "hei";
export type KPart = { s: string; c?: string; size?: number; font?: KFont; at?: number; fx?: FX; pulse?: number };

const fam = (f: KFont = "song") => (f === "song" ? SONG : f === "smiley" ? NUM : SANS);

const Part: React.FC<{ t: number; p: KPart; at: number; fx: FX; size: number; font: KFont; last: boolean; lineEnd: number }> = ({ t, p, at, fx, size, font, last, lineEnd }) => {
  const a = p.at ?? at;
  const f = p.fx ?? fx;
  const sz = p.size ?? size;
  const base: React.CSSProperties = { fontFamily: fam(p.font ?? font), fontWeight: 900, fontSize: sz, color: p.c ?? WH, textShadow: HARD, lineHeight: 1.05, whiteSpace: "nowrap", display: "inline-block" };
  const pulse = p.pulse === undefined ? 1 : (() => {
    const d = t - p.pulse!;
    return d > 0 && d < 0.32 ? 1 + 0.14 * Math.sin((d / 0.32) * Math.PI) : 1;
  })();
  const chars = Array.from(p.s);
  if (f === "char" || f === "type") {
    const step = f === "char" ? 0.06 : 0.075;
    const shown = f === "type" ? chars.filter((_, i) => t >= a + i * step).length : 0;
    const typingEnd = a + chars.length * step;
    const blink = f === "type" && last && t < Math.min(typingEnd + 0.5, lineEnd) && Math.floor(t * 6) % 2 === 0;
    return (
      <span style={{ ...base, transform: `scale(${pulse})`, transformOrigin: "50% 80%", position: "relative" }}>
        {chars.map((c, i) => {
          if (f === "type") return <span key={i} style={{ opacity: i < shown ? 1 : 0 }}>{c}</span>;
          const k = E.outCubic(clamp((t - a - i * step) / 0.2));
          return <span key={i} style={{ display: "inline-block", opacity: k, transform: `translateY(${(1 - k) * 18}px)`, filter: k < 1 ? `blur(${(1 - k) * 6}px)` : undefined }}>{c}</span>;
        })}
        {blink && shown > 0 && <span style={{ position: "absolute", right: -14, top: "16%", width: 7, height: "70%", background: YEL, boxShadow: HARD }} />}
      </span>
    );
  }
  if (t < a - 0.01) return <span style={{ ...base, opacity: 0 }}>{p.s}</span>;
  if (f === "wipe") {
    const k = E.outCubic(clamp((t - a) / 0.3));
    return <span style={{ ...base, clipPath: `inset(-80px calc(${(1 - k) * 100}% - ${k * 80}px) -80px -80px)`, transform: `scale(${pulse})`, transformOrigin: "50% 80%" }}>{p.s}</span>;
  }
  if (f === "slam") {
    const k = E.outQuart(clamp((t - a) / 0.17));
    return <span style={{ ...base, opacity: clamp(k * 3), transform: `scale(${(1.55 - 0.55 * k) * pulse})`, transformOrigin: "50% 70%", filter: k < 1 ? `blur(${(1 - k) * 10}px)` : undefined }}>{p.s}</span>;
  }
  if (f === "rise") {
    const k = E.outCubic(clamp((t - a) / 0.2));
    return <span style={{ ...base, opacity: clamp(k * 1.6), transform: `translateY(${(1 - k) * 46}px) scale(${pulse})`, filter: k < 1 ? `blur(${(1 - k) * 9}px)` : undefined }}>{p.s}</span>;
  }
  // fade：模糊变清
  const k = E.outCubic(clamp((t - a) / 0.27));
  return <span style={{ ...base, opacity: k, transform: `scale(${(1.05 - 0.05 * k) * pulse})`, transformOrigin: "50% 80%", filter: k < 1 ? `blur(${(1 - k) * 12}px)` : undefined }}>{p.s}</span>;
};

/** 一行字。x,y：y 是这一行的下边；anchor 决定 x 是左 / 中 / 右。
 *  next：下一句进来——up 往上退变小变淡（降级叠加，胸前大字幕用）/ ghost 原地放大变淡虚化（开场头顶用）；gone：彻底消失 */
export const KLine: React.FC<{
  t: number;
  at: number;
  parts: KPart[];
  fx?: FX;
  size?: number;
  font?: KFont;
  x?: number;
  y?: number;
  anchor?: "left" | "center" | "right";
  next?: number;
  recede?: "up" | "ghost";
  gone?: number;
  out?: number;
}> = ({ t, at, parts, fx = "fade", size = 84, font = "song", x = 540, y = 1680, anchor = "center", next, recede = "up", gone, out = Infinity }) => {
  if (t < at - 0.01 || t > out + 0.3 || (gone !== undefined && t > gone + 0.25)) return null;
  const r = next === undefined ? 0 : E.outCubic(clamp((t - next) / 0.28));
  const g = gone === undefined ? 0 : E.inCubic(clamp((t - gone) / 0.25));
  const o = E.inCubic(clamp((t - out) / 0.3));
  const tx = anchor === "center" ? "-50%" : anchor === "right" ? "-100%" : "0%";
  const ghost = recede === "ghost";
  const tr = ghost ? `scale(${1 + 0.28 * r})` : `translateY(${-128 * r}px) scale(${1 - 0.24 * r})`;
  const op = (1 - (ghost ? 0.9 : 0.68) * r) * (1 - g) * (1 - o);
  const blur = r * (ghost ? 8 : 1.5) + o * 8 + g * 4;
  const lineEnd = Math.min(next ?? Infinity, gone ?? Infinity, out);
  return (
    <div
      style={{
        position: "absolute",
        left: x,
        top: y,
        transform: `translate(${tx}, -100%) ${tr}`,
        transformOrigin: anchor === "center" ? "50% 100%" : anchor === "right" ? "100% 100%" : "0% 100%",
        opacity: op,
        filter: blur > 0.05 ? `blur(${blur}px)` : undefined,
        display: "flex",
        alignItems: "baseline",
        whiteSpace: "nowrap",
      }}
    >
      {parts.map((p, i) => (
        <Part key={i} t={t} p={p} at={at} fx={fx} size={size} font={font} last={i === parts.length - 1} lineEnd={lineEnd} />
      ))}
    </div>
  );
};

/** 竖排落字：一个字一个字从上面带模糊落下，旁边一根细线往下长（剪映预设“竖排大字 + 横排小字”） */
export const Vert: React.FC<{ t: number; at: number; out: number; text: string; x: number; y: number; size?: number; color?: string; line?: string }> = ({ t, at, out, text, x, y, size = 112, color = WH, line = RED }) => {
  if (t < at - 0.01 || t > out + 0.3) return null;
  const chars = Array.from(text);
  const step = 0.1;
  const lk = E.outCubic(clamp((t - at) / (chars.length * step + 0.25)));
  const o = E.inCubic(clamp((t - out) / 0.3));
  return (
    <div style={{ position: "absolute", left: x, top: y, display: "flex", gap: 16, opacity: 1 - o, filter: o > 0 ? `blur(${o * 8}px)` : undefined }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        {chars.map((c, i) => {
          const k = E.outCubic(clamp((t - at - i * step) / 0.25));
          return (
            <span key={i} style={{ fontFamily: SONG, fontWeight: 900, fontSize: size, lineHeight: 1.02, color, textShadow: HARD, opacity: k, transform: `translateY(${(1 - k) * -40}px)`, filter: k < 1 ? `blur(${(1 - k) * 7}px)` : undefined }}>
              {c}
            </span>
          );
        })}
      </div>
      <div style={{ width: 7, height: chars.length * size * 0.96, marginTop: size * 0.08, background: line, borderRadius: 3, transform: `scaleY(${lk})`, transformOrigin: "50% 0%", boxShadow: "3px 4px 0 rgba(0,0,0,.5), 0 0 14px rgba(0,0,0,.35)" }} />
    </div>
  );
};
