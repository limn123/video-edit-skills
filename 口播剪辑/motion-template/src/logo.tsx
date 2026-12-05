// logo 拼装（2026-11-29 第二批，学 OpenMontage 的 logo-assemble-lockup / brand-reveal-assemble-zoom，代码自己写）
// 片头片尾的署名：一个点亮起 → 一圈波纹扩开 → 圆环一笔画出 → 标志字落进圆里（轻回弹 + 一下暖光）→ 名字一个字一个字升上来 →
// 一条细线从中间往两边拉开 → 小字淡入 → 停住。全程约 2.4 秒，之后至少停 1 秒。
//   用户有真实 logo（图片）就传 img，替掉圆里的字；没有就用一个字（姓 / 店名首字）。
//   探盘“不做笑脸定格署名卡”，这个只给口播片头片尾或合集封面用；连着两条别都用。
import React from "react";
import { Img, staticFile } from "remotion";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C } from "./engine/theme";
import { SANS, SONG } from "./engine/fonts";

export const LogoLockup: React.FC<{
  t: number;
  at: number;
  out?: number;
  mark?: string; // 圆里的一个字
  img?: string; // 或者 public 里的 logo 图
  name: string;
  sub?: string;
  color?: string;
  x?: number;
  y?: number;
  d?: number; // 圆的直径
}> = ({ t, at, out = Infinity, mark = "凤", img, name, sub, color = C.orange, x = 540, y = 820, d = 260 }) => {
  if (t < at - 0.01 || t > out + 0.4) return null;
  const u = t - at;
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.35, t))) : 0;
  const seed = clamp(u / 0.3);
  const seedS = seed > 0 ? E.outBack(seed, 1.8) : 0;
  const seedFade = 1 - clamp((u - 0.55) / 0.2);
  const ring = clamp((u - 0.2) / 0.7); // 波纹
  const draw = E.outCubic(clamp((u - 0.35) / 0.6)); // 圆环描出
  const mk = clamp((u - 0.75) / 0.5);
  const mS = mk > 0 ? E.outBack(mk, 1.4) : 0;
  const glow = Math.sin(Math.PI * clamp((u - 0.85) / 0.7));
  const chars = Array.from(name);
  const lineK = E.inOutCubic(clamp((u - (1.15 + chars.length * 0.06)) / 0.5));
  const subK = E.outCubic(clamp((u - (1.45 + chars.length * 0.06)) / 0.5));
  const r = d / 2;
  return (
    <div style={{ position: "absolute", left: x, top: y, width: 0, height: 0, opacity: 1 - q }}>
      {/* 圆心亮点 */}
      <div style={{ position: "absolute", left: -14, top: -14, width: 28, height: 28, borderRadius: 14, background: color, transform: `scale(${seedS * seedFade})` }} />
      {/* 波纹 */}
      {ring > 0 && ring < 1 && (
        <div style={{ position: "absolute", left: -r, top: -r, width: d, height: d, borderRadius: "50%", border: `3px solid ${color}`,
          transform: `scale(${lerp(0.3, 1.7, E.outCubic(ring))})`, opacity: 0.6 * (1 - ring) }} />
      )}
      {/* 圆环一笔画出 + 暖光 */}
      <svg width={d + 40} height={d + 40} style={{ position: "absolute", left: -r - 20, top: -r - 20, overflow: "visible" }}>
        <circle cx={r + 20} cy={r + 20} r={r} fill={C.card} fillOpacity={draw} stroke={color} strokeWidth={7} pathLength={1} strokeDasharray={`${draw} 2`}
          transform={`rotate(-90 ${r + 20} ${r + 20})`} style={{ filter: glow > 0 ? `drop-shadow(0 0 ${(26 * glow).toFixed(1)}px ${color})` : undefined }} />
      </svg>
      {/* 标志字 / logo 图 */}
      <div style={{ position: "absolute", left: -r, top: -r, width: d, height: d, display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${mS})`, opacity: clamp(mk * 2) }}>
        {img ? <Img src={staticFile(img)} style={{ width: d * 0.7, height: d * 0.7, objectFit: "contain" }} /> : (
          <span style={{ fontFamily: SONG, fontWeight: 900, fontSize: d * 0.5, color: C.text, lineHeight: 1 }}>{mark}</span>
        )}
      </div>
      {/* 名字逐字升起 */}
      <div style={{ position: "absolute", left: -500, width: 1000, top: r + 50, display: "flex", justifyContent: "center" }}>
        {chars.map((ch, i) => {
          const k = E.outCubic(clamp((u - 1.05 - i * 0.06) / 0.45));
          return (
            <span key={i} style={{ fontFamily: SONG, fontWeight: 900, fontSize: 96, color: C.text, display: "inline-block", opacity: k, transform: `translateY(${(1 - k) * 40}px)`, letterSpacing: 8 }}>{ch}</span>
          );
        })}
      </div>
      {/* 细线从中间拉开 */}
      <div style={{ position: "absolute", left: -260, top: r + 175, width: 520, height: 4, background: color, transform: `scaleX(${lineK})`, borderRadius: 2 }} />
      {sub && (
        <div style={{ position: "absolute", left: -500, width: 1000, top: r + 200, textAlign: "center", fontFamily: SANS, fontSize: 44, color: C.sub, opacity: subK, transform: `translateY(${(1 - subK) * 12}px)` }}>{sub}</div>
      )}
    </div>
  );
};
