// 数据条 / 进度环 / 星级 + 图表（2026-11-30 第四批 C7 / C9，学 OpenMontage 的 stat-bars-and-fills / dataviz-countup / charts 模块 /
// data-in-motion，代码自己写）。纯组件，t = 成片秒。数字一律示意，正片换核实过的数。
//
// 规矩（原规则整理）：
//  - 数字要有“分量”：一个数单独飘着很空，旁边配一个跟它成比例的东西（条、环、星、背景色块）
//  - 数字和图形“同一拍落定”：同一个起点、同一条缓动、同样时长（数 1.0–1.2 秒，环 1.1 秒 outQuad），说明文字等数落定后再出
//  - 只有一个强调色：最后一根 / 当前这根用橙，其余压成浅灰；一条片里几组数用同一种版式（单焦点 / 左数右图 选一种别混）
//  - 不要：饼图切很多块、双坐标轴、六宫格仪表盘、网格线、刻度、图例——3 秒里看不过来，像 PPT
//  - 条从底边长（transform-origin 在底），进度条从左边长；只用 scale / clip，不动宽高
//
//  CountUp   数字往上数（越数越大可选 grow），等宽数字
//  GrowBars  4–6 根条从底边长出来，每根隔 0.08 秒、0.7 秒 outCubic，最后一根强调色；条顶数值等条落定后淡入
//  Progress  进度条：1.0 秒 outQuad 长到百分比，数字同步数
//  Ring      进度环：从 12 点顺时针 1.1 秒画到百分比，环心数字同步数，说明文字落定后出
//  Stars     星级：灰星上面一层金星从左往右擦到 4.6 / 5（1.0 秒 outQuad）
//  LineChart 折线：线从左往右画出（1.4 秒），下面的面积跟着擦出，终点一个点弹出 + 数值；不画网格
//  Donut     环形占比：只给 2–3 份，一份强调；按顺序扫出来（每份 0.5 秒），强调那份往外弹一点
import React from "react";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C } from "./engine/theme";
import { HEI, NUM } from "./engine/fonts";

const seg = (t: number, a: number, d: number) => clamp((t - a) / d);
const fmtN = (v: number, dec: number) => v.toLocaleString("en-US", { minimumFractionDigits: dec, maximumFractionDigits: dec });

/* ---------------------------------------------------------------- 数字 */
export const CountUp: React.FC<{
  t: number; at: number; to: number; from?: number; dur?: number; dec?: number; prefix?: string; suffix?: string;
  size?: number; color?: string; font?: string; grow?: number; ease?: (x: number) => number; style?: React.CSSProperties;
}> = ({ t, at, to, from = 0, dur = 1.2, dec = 0, prefix = "", suffix = "", size = 160, color = C.text, font = NUM, grow = 0, ease = E.outQuad, style }) => {
  const k = ease(seg(t, at, dur));
  const v = lerp(from, to, k);
  const fs = size * (1 + grow * (k - 1)); // grow 0.3 = 从 0.7 倍字号长到 1 倍（数越大字越大）
  return (
    <span style={{ fontFamily: font, fontSize: fs, color, fontVariantNumeric: "tabular-nums", lineHeight: 1, whiteSpace: "nowrap", ...style }}>
      {prefix}{fmtN(v, dec)}<span style={{ fontSize: fs * 0.42, marginLeft: fs * 0.04 }}>{suffix}</span>
    </span>
  );
};

/* ---------------------------------------------------------------- C7 条 / 进度 / 环 / 星 */
export const GrowBars: React.FC<{
  t: number; at: number; values: number[]; labels?: string[]; unit?: string; w?: number; h?: number; gap?: number;
  accent?: string; muted?: string; stagger?: number; dur?: number; showVal?: boolean; font?: string; hi?: number;
}> = ({ t, at, values, labels, unit = "", w = 700, h = 420, gap = 26, accent = C.orange, muted = C.slab, stagger = 0.08, dur = 0.7, showVal = true, font = HEI, hi }) => {
  const n = values.length;
  const max = Math.max(...values);
  const bw = (w - gap * (n - 1)) / n;
  const H2 = labels ? h + 70 : h;
  const accentI = hi ?? n - 1;
  return (
    <div style={{ position: "relative", width: w, height: H2 }}>
      {values.map((v, i) => {
        const a = at + i * stagger;
        const k = E.outCubic(seg(t, a, dur));
        const bh = (v / max) * h;
        const isA = i === accentI;
        const vk = E.outCubic(seg(t, a + dur - 0.1, 0.3));
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", left: i * (bw + gap), top: h - bh, width: bw, height: bh, background: isA ? accent : muted, borderRadius: "6px 6px 0 0",
              transform: `scaleY(${k.toFixed(4)})`, transformOrigin: "50% 100%" }} />
            {showVal && <div style={{ position: "absolute", left: i * (bw + gap), width: bw, top: h - bh - 58, textAlign: "center", fontFamily: NUM, fontSize: isA ? 46 : 36,
              color: isA ? accent : C.sub, opacity: vk, transform: `translateY(${(1 - vk) * 12}px)`, fontVariantNumeric: "tabular-nums" }}>{v}{unit}</div>}
            {labels && <div style={{ position: "absolute", left: i * (bw + gap) - 20, width: bw + 40, top: h + 18, textAlign: "center", fontFamily: font, fontSize: 32,
              color: isA ? C.text : C.sub, opacity: E.outCubic(seg(t, a, 0.4)) }}>{labels[i]}</div>}
          </React.Fragment>
        );
      })}
      <div style={{ position: "absolute", left: -10, right: -10, top: h, height: 3, background: C.text, opacity: 0.5 * E.outCubic(seg(t, at - 0.2, 0.3)) }} />
    </div>
  );
};

export const Progress: React.FC<{
  t: number; at: number; pct: number; w?: number; h?: number; dur?: number; accent?: string; track?: string; label?: string; numSize?: number;
}> = ({ t, at, pct, w = 760, h = 26, dur = 1.0, accent = C.orange, track = C.slab, label, numSize = 120 }) => {
  const k = E.outQuad(seg(t, at, dur));
  const lk = E.outCubic(seg(t, at + dur, 0.4));
  return (
    <div style={{ width: w, display: "flex", flexDirection: "column", gap: 22 }}>
      <div style={{ display: "flex", alignItems: "baseline", justifyContent: "space-between" }}>
        <CountUp t={t} at={at} to={pct} dur={dur} suffix="%" size={numSize} color={C.text} />
        {label && <span style={{ fontFamily: HEI, fontSize: 36, color: C.sub, opacity: lk, transform: `translateY(${(1 - lk) * 10}px)` }}>{label}</span>}
      </div>
      <div style={{ width: w, height: h, borderRadius: h / 2, background: track, overflow: "hidden" }}>
        <div style={{ width: "100%", height: "100%", background: accent, borderRadius: h / 2, transform: `scaleX(${((pct / 100) * k).toFixed(4)})`, transformOrigin: "0 50%" }} />
      </div>
    </div>
  );
};

export const Ring: React.FC<{
  t: number; at: number; pct: number; r?: number; stroke?: number; dur?: number; accent?: string; track?: string; label?: string; suffix?: string; numSize?: number;
}> = ({ t, at, pct, r = 220, stroke = 34, dur = 1.1, accent = C.orange, track = C.slab, label, suffix = "%", numSize }) => {
  const k = E.outQuad(seg(t, at, dur));
  const L = 2 * Math.PI * r;
  const S = (r + stroke) * 2;
  const lk = E.outCubic(seg(t, at + dur, 0.4));
  const ink = E.outCubic(seg(t, at - 0.3, 0.3));
  return (
    <div style={{ position: "relative", width: S, height: S, opacity: ink }}>
      <svg width={S} height={S} style={{ position: "absolute", inset: 0, transform: "rotate(-90deg)" }}>
        <circle cx={S / 2} cy={S / 2} r={r} fill="none" stroke={track} strokeWidth={stroke} />
        <circle cx={S / 2} cy={S / 2} r={r} fill="none" stroke={accent} strokeWidth={stroke} strokeLinecap="round"
          strokeDasharray={L} strokeDashoffset={L * (1 - (pct / 100) * k)} opacity={k > 0.001 ? 1 : 0} />
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <CountUp t={t} at={at} to={pct} dur={dur} suffix={suffix} size={numSize ?? r * 0.62} ease={E.outQuad} />
        {label && <div style={{ fontFamily: HEI, fontSize: Math.min(r * 0.16, (r * 1.3) / Math.max(1, Array.from(label).length)), color: C.sub, marginTop: 10, whiteSpace: "nowrap", opacity: lk, transform: `translateY(${(1 - lk) * 10}px)` }}>{label}</div>}
      </div>
    </div>
  );
};

export const Stars: React.FC<{ t: number; at: number; rating: number; max?: number; size?: number; dur?: number; gold?: string; gray?: string; showNum?: boolean }> = ({
  t, at, rating, max = 5, size = 96, dur = 1.0, gold = "#F2B33D", gray = C.slab, showNum = true,
}) => {
  const k = E.outQuad(seg(t, at, dur));
  const right = 100 - (rating / max) * 100 * k;
  const star = (c: string) => (
    <div style={{ display: "flex", gap: size * 0.12 }}>
      {Array.from({ length: max }).map((_, i) => (
        <svg key={i} width={size} height={size} viewBox="0 0 24 24"><path d="M12 2.2l2.9 6.2 6.8.8-5 4.7 1.3 6.7L12 17.3l-6 3.3 1.3-6.7-5-4.7 6.8-.8z" fill={c} /></svg>
      ))}
    </div>
  );
  return (
    <div style={{ display: "flex", alignItems: "center", gap: size * 0.4, opacity: E.outCubic(seg(t, at - 0.3, 0.3)) }}>
      {showNum && <CountUp t={t} at={at} to={rating} dur={dur} dec={1} size={size * 1.1} />}
      <div style={{ position: "relative" }}>
        {star(gray)}
        <div style={{ position: "absolute", inset: 0, clipPath: `inset(0 ${right.toFixed(2)}% 0 0)` }}>{star(gold)}</div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- C9 折线 / 环形占比 */
export const LineChart: React.FC<{
  t: number; at: number; points: number[]; labels?: string[]; w?: number; h?: number; dur?: number; accent?: string; unit?: string; endLabel?: string; area?: boolean;
}> = ({ t, at, points, labels, w = 820, h = 420, dur = 1.4, accent = C.orange, unit = "", endLabel, area = true }) => {
  const n = points.length;
  const lo = Math.min(...points), hi = Math.max(...points);
  const pad = (hi - lo) * 0.15 || 1;
  const X = (i: number) => (i / (n - 1)) * w;
  const Y = (v: number) => h - ((v - lo + pad) / (hi - lo + pad * 2)) * h;
  // 平滑曲线（Catmull-Rom 转三次贝塞尔）
  let d = `M${X(0)} ${Y(points[0])}`;
  for (let i = 0; i < n - 1; i++) {
    const p0 = [X(Math.max(0, i - 1)), Y(points[Math.max(0, i - 1)])], p1 = [X(i), Y(points[i])], p2 = [X(i + 1), Y(points[i + 1])], p3 = [X(Math.min(n - 1, i + 2)), Y(points[Math.min(n - 1, i + 2)])];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6], c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  const k = E.inOutCubic(seg(t, at, dur));
  const dk = E.outBack(seg(t, at + dur - 0.05, 0.35), 2);
  const lk = E.outCubic(seg(t, at + dur, 0.4));
  const gid = `lg${Math.round(w + h + points[0] * 7)}`;
  return (
    <div style={{ position: "relative", width: w, height: h + (labels ? 60 : 0) }}>
      <svg width={w + 40} height={h + 40} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor={accent} stopOpacity={0.32} /><stop offset="1" stopColor={accent} stopOpacity={0} /></linearGradient>
          <clipPath id={gid + "c"}><rect x={-10} y={-40} width={(w + 20) * k} height={h + 80} /></clipPath>
        </defs>
        {area && <path d={`${d} L${w} ${h} L0 ${h} Z`} fill={`url(#${gid})`} clipPath={`url(#${gid}c)`} />}
        <path d={d} fill="none" stroke={accent} strokeWidth={9} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={1} strokeDashoffset={1 - k} />
        <line x1={0} y1={h} x2={w} y2={h} stroke={C.text} strokeOpacity={0.35} strokeWidth={3} />
        {dk > 0 && <circle cx={X(n - 1)} cy={Y(points[n - 1])} r={16 * dk} fill={accent} stroke="#fff" strokeWidth={5} />}
      </svg>
      <div style={{ position: "absolute", left: X(n - 1) - 200, width: 200, top: Y(points[n - 1]) - 92, textAlign: "right", fontFamily: NUM, fontSize: 56, color: accent, opacity: lk,
        transform: `translateY(${(1 - lk) * 10}px)`, fontVariantNumeric: "tabular-nums", whiteSpace: "nowrap" }}>{endLabel ?? `${points[n - 1]}${unit}`}</div>
      {labels && labels.map((s, i) => (
        <div key={i} style={{ position: "absolute", left: X(i) - 80, width: 160, top: h + 16, textAlign: "center", fontFamily: HEI, fontSize: 30, color: C.sub, opacity: E.outCubic(seg(t, at + (i / (n - 1)) * dur - 0.1, 0.3)) }}>{s}</div>
      ))}
    </div>
  );
};

export const Donut: React.FC<{
  t: number; at: number; parts: [string, number][]; hi?: number; r?: number; stroke?: number; per?: number; accent?: string; muted?: string[]; center?: React.ReactNode;
}> = ({ t, at, parts, hi = 0, r = 220, stroke = 70, per = 0.5, accent = C.orange, muted = [C.slab, C.bg2, "#CFC4B0"], center }) => {
  const total = parts.reduce((s, p) => s + p[1], 0);
  const S = (r + stroke) * 2 + 60;
  const L = 2 * Math.PI * r;
  let acc = 0;
  let mi = 0;
  return (
    <div style={{ position: "relative", width: S, height: S }}>
      <svg width={S} height={S} style={{ position: "absolute", inset: 0 }}>
        {parts.map(([, v], i) => {
          const frac = v / total;
          const start = acc;
          acc += frac;
          const k = E.outQuad(seg(t, at + i * per * 0.8, per));
          const isH = i === hi;
          const pop = isH ? E.outBack(seg(t, at + parts.length * per * 0.8 + 0.1, 0.4), 2.2) * 18 : 0;
          const mid = (start + frac / 2) * 2 * Math.PI - Math.PI / 2;
          const col = isH ? accent : muted[mi++ % muted.length];
          return (
            <circle key={i} cx={S / 2 + Math.cos(mid) * pop} cy={S / 2 + Math.sin(mid) * pop} r={r} fill="none" stroke={col} strokeWidth={stroke}
              strokeDasharray={`${(L * frac * k).toFixed(2)} ${L}`} strokeDashoffset={(-L * start).toFixed(2)} transform={`rotate(-90 ${S / 2 + Math.cos(mid) * pop} ${S / 2 + Math.sin(mid) * pop})`} />
          );
        })}
      </svg>
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center", flexDirection: "column" }}>{center}</div>
    </div>
  );
};
