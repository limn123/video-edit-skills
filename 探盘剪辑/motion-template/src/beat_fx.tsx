// 卡点冲击 / 片头大字积木（2026-11-29 第四批，学 OpenMontage 的 crash-zoom-in / radial-burst-lines / braam-punch / dolly-zoom /
// palette-flip / system-replace / freeze-hold / negative-space-hold / text-spectral-rays / word-grid-burst / chrome-sweep / spotlight-sweep /
// 3d-text-depth-layers，代码自己写）。纯组件：t = 成片秒，时刻都填实测重音秒；横竖屏按画布宽高排。探盘时间线 kind 见 om_fx4.tsx。
//
//  Crash      E4 猛推冲镜：大字从 3% 大小、模糊 20 冲到满屏（0.32 秒 expo.in，**在重音那一帧落地**）→ 落地压一下 0.96 → 0.5 秒弹回；
//             落地那一下屏幕抖 3 帧（shakeAt），四周速度线 0.4 秒淡掉
//  Burst      E4 放射速度线：20 根线从内圈往外射，0.18 秒长出（power4.out），中间的字 0.15 秒弹到 1.1 再 0.4 秒弹回
//  Braam      E4 重击：字 0.12 秒顶到 1.18（power4.out）→ 0.7 秒弹回；身后一圈光 0.6→1.2；全屏闪一下 0.85 → 0.35 秒退掉
//  DollyZoom  E5 希区柯克变焦（2D 分层版）：远景放大 1→1.6 并稍虚、中景 1→1.4、近景 1→1.2，主体不动，整体略斜；1.2–2.5 秒
//  dollyFov   E5 希区柯克变焦（3D 版，给星座的 three.js 用）：镜头往前推时同时加大视角，主体大小不变
//  paletteAt  E9 整套换色：同一个版式在重音上 0 毫秒换一整套颜色（不缓动）；SystemCut 整套画面硬切成另一套
//  NegHold    E10 负空间停留：清掉所有忙的层，只留一个字在空的画面里停 1–6 秒（音乐空下来的地方）；实拍定格用时间线 base 的 freeze
//  Rays       B12 字发光束：一盏光从左扫到右，字往背后投出彩色光束（同一张字形做字和光，不会重影）；2.5–5 秒，只给主角大字
//  WordGrid   B17 词格爆开：一格格词每个起音弹出一个（0.22 秒 back.out 1.8），重拍上其余变暗 0.25、选中的那个放大 1.25
//  Sweep      B11 光扫过字：chrome = 金属高光带 1.4 秒扫过字面；spot = 一盏聚光从左扫到右，照到哪亮哪（1.4 秒 inOut）
//  DepthText  B8 立体叠层大字：同一行字往右下错开叠 4–6 层（每层 1–3px，太大像故障），后面的层依次淡入（每层隔 0.04–0.1 秒）
import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { AbsoluteFill, continueRender, delayRender, useVideoConfig } from "remotion";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const seg = (t: number, a: number, b: number) => clamp01((t - a) / (b - a || 1e-6));
const o3 = (x: number) => 1 - Math.pow(1 - x, 3);
const o4 = (x: number) => 1 - Math.pow(1 - x, 4);
const i2 = (x: number) => x * x;
const io2 = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const eIn = (x: number) => (x <= 0 ? 0 : Math.pow(2, 10 * x - 10)); // expo.in
const oback = (x: number, s = 1.7) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const elastic = (x: number, amp = 1, per = 0.5) => {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const s = (per / (2 * Math.PI)) * Math.asin(1 / amp);
  return amp * Math.pow(2, -10 * x) * Math.sin(((x - s) * (2 * Math.PI)) / per) + 1;
};
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const SHADOW = "4px 5px 0 rgba(0,0,0,.55), 0 0 3px rgba(0,0,0,.6), 0 6px 22px rgba(0,0,0,.4)";

/** 落地抖动：重音帧起 3 下、每下 0.03 秒、幅度 amp，然后 0.1 秒回正（返回 translate 字符串，套在要抖的层上） */
export const shakeAt = (t: number, beats: number[], amp = 14) => {
  for (const b of beats) {
    const u = t - b;
    if (u >= 0 && u < 0.09) { const i = Math.floor(u / 0.03); return `translate(${(i % 2 ? -1 : 1) * amp}px, ${(i % 2 ? 1 : -1) * amp * 0.5}px)`; }
    if (u >= 0.09 && u < 0.19) { const k = 1 - (u - 0.09) / 0.1; return `translate(${(amp * 0.3 * k).toFixed(1)}px, 0px)`; }
  }
  return "none";
};

/* ---------------------------------------------------------------- 速度线（Crash / Burst 共用） */
const Lines: React.FC<{ t: number; at: number; n?: number; inner: number; len: number; color: string; out?: number; w?: number }> = ({ t, at, n = 20, inner, len, color, out = 0.9, w = 6 }) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at || t > at + out + 0.45) return null;
  const fade = 1 - o3(seg(t, at + out, at + out + 0.4));
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
      {Array.from({ length: n }).map((_, i) => {
        const ang = (i / n) * Math.PI * 2 + hash(i) * 0.12;
        const k = o4(seg(t, at + hash(i + 9) * 0.05, at + 0.18 + hash(i + 9) * 0.05));
        const r0 = inner + k * len * 0.35, r1 = r0 + len * (0.5 + 0.5 * hash(i + 3)) * k;
        return <line key={i} x1={W / 2 + Math.cos(ang) * r0} y1={H / 2 + Math.sin(ang) * r0} x2={W / 2 + Math.cos(ang) * r1} y2={H / 2 + Math.sin(ang) * r1}
          stroke={color} strokeWidth={w * (0.6 + hash(i + 1))} strokeLinecap="round" opacity={0.85 * fade} />;
      })}
    </svg>
  );
};

/* ---------------------------------------------------------------- E4 猛推冲镜 */
export const Crash: React.FC<{ t: number; beat: number; text: string; out?: number; font?: string; size?: number; color?: string; accent?: string; lines?: boolean }> = ({
  t, beat, text, out = Infinity, font = "Smiley Sans", size, color = "#fff", accent = "#FFC83C", lines = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  const start = beat - 0.32;
  if (t < start || t > out + 0.3) return null;
  const S = size ?? Math.min(W / (Array.from(text).length * 1.05), H * 0.3);
  const k = eIn(seg(t, start, beat));
  let sc = lerp(0.03, 1, k);
  if (t >= beat) sc = t < beat + 0.08 ? lerp(1, 0.96, o3(seg(t, beat, beat + 0.08))) : lerp(0.96, 1, elastic(seg(t, beat + 0.08, beat + 0.58), 1, 0.55));
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  return (
    <AbsoluteFill style={{ transform: shakeAt(t, [beat], Math.min(W, H) * 0.013) }}>
      {lines && <Lines t={t} at={start + 0.15} inner={S * 0.9} len={Math.max(W, H) * 0.5} color={accent} out={0.25} w={5} />}
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: font, fontSize: S, color, textShadow: SHADOW, whiteSpace: "nowrap", transform: `scale(${sc.toFixed(4)})`,
          filter: k < 1 ? `blur(${(20 * (1 - k)).toFixed(1)}px)` : undefined, opacity: Math.min(1, k * 3) * (1 - q) }}>{text}</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- E4 放射速度线 */
export const Burst: React.FC<{ t: number; beat: number; text?: string; out?: number; font?: string; size?: number; color?: string; accent?: string }> = ({
  t, beat, text, out = Infinity, font = "Smiley Sans", size, color = "#fff", accent = "#FFC83C",
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < beat - 0.01 || t > out + 0.3) return null;
  const S = size ?? Math.min(W, H) * 0.16;
  const k1 = o4(seg(t, beat, beat + 0.15));
  const sc = t < beat + 0.15 ? lerp(0.7, 1.1, k1) : lerp(1.1, 1, elastic(seg(t, beat + 0.15, beat + 0.55), 1, 0.5));
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  return (
    <AbsoluteFill style={{ opacity: 1 - q }}>
      <Lines t={t} at={beat} inner={S * 0.8} len={Math.max(W, H) * 0.45} color={accent} />
      {text && <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: font, fontSize: S, color, textShadow: SHADOW, whiteSpace: "nowrap", opacity: k1, transform: `scale(${sc.toFixed(4)})` }}>{text}</div>
      </div>}
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- E4 重击 */
export const Braam: React.FC<{ t: number; beat: number; text: string; out?: number; font?: string; size?: number; color?: string; accent?: string; flash?: boolean }> = ({
  t, beat, text, out = Infinity, font = "Smiley Sans", size, color = "#fff", accent = "#FFC83C", flash = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  const st = beat - 0.25; // 字提前 0.25 秒淡进来，重音上顶一下
  if (t < st || t > out + 0.3) return null;
  const S = size ?? Math.min(W / (Array.from(text).length * 1.1), H * 0.26);
  const a = o3(seg(t, st, st + 0.18));
  const sc = t < beat ? 0.92 + 0.08 * a : t < beat + 0.12 ? lerp(1, 1.18, o4(seg(t, beat, beat + 0.12))) : lerp(1.18, 1, elastic(seg(t, beat + 0.12, beat + 0.82), 1, 0.5));
  const ring = o3(seg(t, st, st + 0.45));
  const fl = flash ? (t < beat ? 0 : t < beat + 0.06 ? 0.85 * seg(t, beat, beat + 0.06) : 0.85 * (1 - i2(seg(t, beat + 0.06, beat + 0.41)))) : 0;
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  return (
    <AbsoluteFill style={{ opacity: 1 - q, transform: shakeAt(t, [beat], Math.min(W, H) * 0.01) }}>
      <div style={{ position: "absolute", left: W / 2 - S * 1.6, top: H / 2 - S * 1.6, width: S * 3.2, height: S * 3.2, borderRadius: "50%",
        background: `radial-gradient(circle, ${accent}88 0%, ${accent}00 62%)`, transform: `scale(${lerp(0.6, 1.2, ring) * (t > beat ? lerp(1, 1.45, o3(seg(t, beat, beat + 1))) : 1)})`,
        opacity: ring * (t > beat ? lerp(1, 0.4, seg(t, beat, beat + 1)) : 1) }} />
      <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div style={{ fontFamily: font, fontSize: S, color, textShadow: SHADOW, whiteSpace: "nowrap", opacity: a, transform: `scale(${sc.toFixed(4)})` }}>{text}</div>
      </div>
      {fl > 0.001 && <AbsoluteFill style={{ background: "#FFF6E0", opacity: fl }} />}
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- E5 希区柯克变焦 */
/** 2D 分层版：far / mid / near 三层（图片地址或节点），主体 fg 不动；at 开始、dur 1.2–2.5 秒 inOut */
export const DollyZoom: React.FC<{ t: number; at: number; dur?: number; far: React.ReactNode; mid?: React.ReactNode; near?: React.ReactNode; fg: React.ReactNode; out?: number }> = ({
  t, at, dur = 1.8, far, mid, near, fg, out = Infinity,
}) => {
  if (t < at - 0.6 || t > out + 0.3) return null;
  const k = io2(seg(t, at, at + dur));
  const fin = o3(seg(t, at - 0.6, at));
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  return (
    <AbsoluteFill style={{ opacity: fin * (1 - q), overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${lerp(1, 1.6, k)}) skewY(${(-0.5 * k).toFixed(3)}deg)`, filter: `blur(${(2 + 2 * k).toFixed(2)}px)` }}>{far}</AbsoluteFill>
      {mid && <AbsoluteFill style={{ transform: `scale(${lerp(1, 1.4, k)}) skewY(${(-0.5 * k).toFixed(3)}deg)` }}>{mid}</AbsoluteFill>}
      {near && <AbsoluteFill style={{ transform: `scale(${lerp(1, 1.2, k)}) skewY(${(-0.5 * k).toFixed(3)}deg)` }}>{near}</AbsoluteFill>}
      <AbsoluteFill style={{ transform: `scale(${lerp(1.1, 1, o3(seg(t, at - 0.6, at)))})` }}>{fg}</AbsoluteFill>
    </AbsoluteFill>
  );
};
/** 3D 版：镜头从 d0 推到 d1 时，视角从 fov0（度）跟着变，让主体在画面里一样大：d·tan(fov/2) = 常数 */
export const dollyFov = (d: number, d0: number, fov0: number) => (2 * Math.atan((d0 * Math.tan((fov0 * Math.PI) / 360)) / d) * 180) / Math.PI;

/* ---------------------------------------------------------------- E9 整套换色 / 整套硬切 */
export type Swatch = { bg: string; fg: string; accent: string };
/** flips: [[重音秒, 一套颜色]…]，返回当前那一套（0 毫秒硬换，不缓动） */
export const paletteAt = (t: number, flips: [number, Swatch][], base: Swatch) => { let cur = base; for (const [ft, s] of flips) if (t >= ft) cur = s; return cur; };
/** 整套硬切：每到一个 cut 就整屏换成下一套画面（drop 上用，不是普通重拍） */
export const SystemCut: React.FC<{ t: number; cuts: number[]; scenes: ((t: number) => React.ReactNode)[] }> = ({ t, cuts, scenes }) => {
  let k = 0;
  cuts.forEach((c, i) => { if (t >= c) k = i + 1; });
  return <AbsoluteFill>{scenes[Math.min(k, scenes.length - 1)](t)}</AbsoluteFill>;
};
export const FlipWord: React.FC<{ t: number; at: number; out?: number; words: [number, string][]; flips: [number, Swatch][]; base: Swatch; font?: string; size?: number; kicker?: string }> = ({
  t, at, out = Infinity, words, flips, base, font = "Smiley Sans", size, kicker,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at || t > out + 0.05) return null;
  const s = paletteAt(t, flips, base);
  let w = words[0][1];
  for (const [wt, ww] of words) if (t >= wt) w = ww;
  const S = size ?? Math.min(W / (Array.from(w).length * 1.05 + 0.5), H * 0.24);
  return (
    <AbsoluteFill style={{ background: s.bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: S * 0.15 }}>
      {kicker && <div style={{ fontFamily: font, fontSize: S * 0.24, color: s.accent, letterSpacing: 6 }}>{kicker}</div>}
      <div style={{ fontFamily: font, fontSize: S, color: s.fg, whiteSpace: "nowrap" }}>{w}</div>
      <div style={{ width: S * 2.2, height: S * 0.08, background: s.accent }} />
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- E10 负空间停留 */
export const NegHold: React.FC<{ t: number; at: number; out?: number; mark: string; sub?: string; bg?: string; color?: string; accent?: string; font?: string; size?: number; plate?: boolean }> = ({
  t, at, out = Infinity, mark, sub, bg = "#0E0F11", color = "#F4F1EA", accent = "#FFC83C", font = "Smiley Sans", size, plate = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at || t > out + 0.4) return null;
  const S = size ?? Math.min(W, H) * 0.1; // 小而清楚：负空间里的那一个记号不用大，但手机上要看得清（≥100 号）
  const a = o3(seg(t, at + 0.05, at + 0.5));
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.4)) : 0;
  return (
    <AbsoluteFill style={{ background: plate ? bg : "transparent", opacity: 1 - q, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: S * 0.5 }}>
      <div style={{ fontFamily: font, fontSize: S, color, letterSpacing: S * 0.3, opacity: a, whiteSpace: "nowrap" }}>{mark}</div>
      {sub && <div style={{ width: S * 0.8 * a, height: 3, background: accent }} />}
      {sub && <div style={{ fontFamily: font, fontSize: Math.max(44, S * 0.42), color, opacity: 0.7 * o3(seg(t, at + 0.4, at + 0.9)), whiteSpace: "nowrap" }}>{sub}</div>}
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- B12 字发光束 */
// 同一张字形既画字、又往背后投光：先把字画进离屏画布，再从光点方向一层层放大叠加（越远越淡，红稍大、蓝稍小出彩色边），最后把实心字盖在上面。
export const Rays: React.FC<{ t: number; at: number; out?: number; text: string; font?: string; size?: number; color?: string; rays?: string[]; dur?: number; y?: number }> = ({
  t, at, out = Infinity, text, font = "Smiley Sans", size, color = "#FFFFFF", rays = ["#FFB347", "#FF6A3D", "#7FC8FF"], dur = 3.4, y,
}) => {
  const { width: W, height: H } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  const S = size ?? Math.min(W / (Array.from(text).length * 1.08), H * 0.28);
  const cy = y ?? H * 0.5;
  // 画布写字不会等网页字体，先等字体加载完再画（不然第一帧是系统黑体）
  const [ready, setReady] = useState(false);
  const [hd] = useState(() => delayRender(`font ${font}`));
  useEffect(() => {
    let done = false;
    const fin = () => { if (!done) { done = true; setReady(true); continueRender(hd); } };
    (document as any).fonts?.load(`${Math.round(S)}px "${font}"`, text).then(fin, fin) ?? fin();
    const to = setTimeout(fin, 4000);
    return () => clearTimeout(to);
  }, []);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c || !ready) return;
    const x = c.getContext("2d")!;
    x.clearRect(0, 0, W, H);
    if (t < at || t > out + 0.4) return;
    const prog = seg(t, at + 0.2, at + 0.2 + dur);
    const mix = o3(seg(t, at + 0.15, at + 0.6)) * (1 - i2(seg(t, at + dur + 0.2, at + dur + 0.6)));
    const reveal = o3(seg(t, at, at + 0.25));
    const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.4)) : 0;
    // 字形遮罩
    const m = document.createElement("canvas");
    m.width = W; m.height = H;
    const mx = m.getContext("2d")!;
    mx.font = `${Math.round(S)}px "${font}", "Smiley Sans", sans-serif`;
    mx.textAlign = "center";
    mx.textBaseline = "middle";
    mx.fillStyle = "#fff";
    mx.fillText(text, W / 2, cy);
    // 光点从左扫到右（在字的上方一点），光束往远离光点的方向投
    const lx = lerp(W * 0.12, W * 0.88, io2(prog)), ly = cy - S * 0.9;
    x.globalCompositeOperation = "lighter";
    const steps = 26;
    rays.forEach((col, ci) => {
      const tint = document.createElement("canvas");
      tint.width = W; tint.height = H;
      const tx = tint.getContext("2d")!;
      tx.drawImage(m, 0, 0);
      tx.globalCompositeOperation = "source-in";
      tx.fillStyle = col;
      tx.fillRect(0, 0, W, H);
      for (let i = 1; i <= steps; i++) {
        const s = 1 + i * 0.022 * (1 + (ci - 1) * 0.08);
        x.globalAlpha = (0.11 * (1 - i / steps) * mix) * (1 - q);
        x.setTransform(s, 0, 0, s, lx * (1 - s), ly * (1 - s));
        x.drawImage(tint, 0, 0);
      }
    });
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = "source-over";
    x.globalAlpha = reveal * (1 - q);
    const solid = document.createElement("canvas");
    solid.width = W; solid.height = H;
    const sx = solid.getContext("2d")!;
    sx.drawImage(m, 0, 0);
    sx.globalCompositeOperation = "source-in";
    sx.fillStyle = color;
    sx.fillRect(0, 0, W, H);
    x.shadowColor = "rgba(0,0,0,.55)";
    x.shadowBlur = 18;
    x.drawImage(solid, 0, 0);
    x.globalAlpha = 1;
    x.shadowBlur = 0;
  }, [t, W, H, S, text, font, color, at, out, dur, cy, ready]);
  return <canvas ref={ref} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, width: W, height: H }} />;
};

/* ---------------------------------------------------------------- B17 词格爆开 */
export const WordGrid: React.FC<{ t: number; at: number; out?: number; words: [string, number][]; focus: number; focusAt: number; cols?: number; font?: string; size?: number; color?: string; accent?: string; bg?: string }> = ({
  t, at, out = Infinity, words, focus, focusAt, cols, font = "Smiley Sans", size, color = "#fff", accent = "#FFC83C", bg,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at || t > out + 0.3) return null;
  const n = words.length;
  const C = cols ?? (W > H ? 4 : 3);
  const R = Math.ceil(n / C);
  const cw = (W * 0.86) / C, ch = Math.min((H * 0.6) / R, cw * 0.62);
  const S = size ?? Math.min(cw / 3.2, ch * 0.5);
  const x0 = W * 0.07, y0 = H / 2 - (R * ch) / 2;
  const dim = o3(seg(t, focusAt, focusAt + 0.18));
  const fk = clamp01((t - focusAt) / 0.22);
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  return (
    <AbsoluteFill style={{ background: bg, opacity: 1 - q }}>
      {words.map(([w, wt], i) => {
        const k = clamp01((t - wt) / 0.22);
        if (k <= 0) return null;
        const isF = i === focus;
        const sc = lerp(0.8, 1, oback(k, 1.8)) * (isF && t >= focusAt ? lerp(1, 1.25, oback(fk, 2)) : 1);
        return (
          <div key={i} style={{ position: "absolute", left: x0 + (i % C) * cw, top: y0 + Math.floor(i / C) * ch, width: cw, height: ch, display: "flex", alignItems: "center", justifyContent: "center",
            fontFamily: font, fontSize: S, color: isF && t >= focusAt ? accent : color, textShadow: SHADOW, whiteSpace: "nowrap",
            opacity: Math.min(1, k * 2) * (isF ? 1 : lerp(1, 0.25, dim)), transform: `scale(${sc.toFixed(4)})`, zIndex: isF ? 2 : 1 }}>{w}</div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- B11 光扫过字 */
// chrome：字面本身是金属渐变（银 / 金），一条更亮的高光带 1.4 秒扫过去——白字上扫白光是看不见的（11.30 试过），所以字面要先有明暗
// spot：字先是半透明白，一盏聚光从左扫到右，照到哪哪就亮、带一点暖色光晕
const METAL: Record<string, string> = {
  silver: "linear-gradient(180deg, #FFFFFF 0%, #E9ECEF 38%, #A9B0B8 52%, #D7DBDF 70%, #FFFFFF 100%)",
  gold: "linear-gradient(180deg, #FFF6D8 0%, #F6D27A 38%, #B8862B 54%, #E9C268 72%, #FFF1C4 100%)",
};
export const Sweep: React.FC<{ t: number; at: number; out?: number; text: string; mode?: "chrome" | "spot"; metal?: "silver" | "gold"; font?: string; size?: number; color?: string; y?: number; dur?: number }> = ({
  t, at, out = Infinity, text, mode = "chrome", metal = "silver", font = "Smiley Sans", size, color = "#FFFFFF", y, dur = 1.4,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at || t > out + 0.3) return null;
  const S = size ?? Math.min(W / (Array.from(text).length * 1.05), H * 0.2);
  const a = o3(seg(t, at, at + 0.3));
  const k = io2(seg(t, at + 0.2, at + 0.2 + dur));
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  const base: React.CSSProperties = { fontFamily: font, fontSize: S, whiteSpace: "nowrap", lineHeight: 1.15 };
  const band = `linear-gradient(105deg, rgba(255,255,255,0) 40%, rgba(255,255,255,.95) 49%, rgba(255,250,235,1) 50%, rgba(255,255,255,.9) 51%, rgba(255,255,255,0) 60%)`;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: (y ?? H / 2) - S * 0.55, display: "flex", justifyContent: "center", opacity: a * (1 - q) }}>
      {mode === "chrome" ? (
        <div style={{ filter: "drop-shadow(4px 5px 0 rgba(0,0,0,.5)) drop-shadow(0 6px 20px rgba(0,0,0,.45))" }}>
          <div style={{ ...base, color: "transparent", WebkitBackgroundClip: "text", backgroundClip: "text",
            backgroundImage: `${band}, ${METAL[metal]}`, backgroundSize: "300% 100%, 100% 100%", backgroundRepeat: "no-repeat",
            backgroundPosition: `${lerp(130, -30, k).toFixed(2)}% 0, 0 0` }}>{text}</div>
        </div>
      ) : (
        <div style={{ position: "relative" }}>
          <div style={{ ...base, color: "rgba(255,255,255,.38)", textShadow: "0 0 3px rgba(0,0,0,.5), 0 4px 18px rgba(0,0,0,.35)" }}>{text}</div>
          <div style={{ ...base, position: "absolute", left: 0, top: 0, color,
            WebkitMaskImage: `radial-gradient(circle ${S * 1.6}px at ${lerp(-20, 120, k)}% 50%, #000 0%, rgba(0,0,0,.6) 60%, transparent 80%)`,
            maskImage: `radial-gradient(circle ${S * 1.6}px at ${lerp(-20, 120, k)}% 50%, #000 0%, rgba(0,0,0,.6) 60%, transparent 80%)`,
            textShadow: `0 0 ${S * 0.12}px rgba(255,220,150,.8)` }}>{text}</div>
        </div>
      )}
    </div>
  );
};

/* ---------------------------------------------------------------- B8 立体叠层大字 */
// 同一行字往右下叠 4–6 层，每层错开 1–3px（按字号放大：100 号字 1–3px，200 号字 2–6px），透明度从 0.85 往后每层降 0.1；
// 后面几层按顺序隔 0.06 秒依次出现，像字“长出厚度”。实拍上要用有颜色的层（默认暖黄 → 深橙），用深褐色在实拍上看不出来（11.30 试过）
const mixHex = (a: string, b: string, k: number) => {
  const p = (h: string) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const x = p(a), y = p(b);
  return x.map((v, i) => Math.round(v + (y[i] - v) * k));
};
export const DepthText: React.FC<{ t: number; at: number; out?: number; text: string; layers?: number; off?: number; font?: string; size?: number; front?: string; near?: string; far?: string; y?: number }> = ({
  t, at, out = Infinity, text, layers = 5, off = 3, font = "Smiley Sans", size, front = "#FFFFFF", near = "#FFC83C", far = "#B4400E", y,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at || t > out + 0.3) return null;
  const S = size ?? Math.min(W / (Array.from(text).length * 1.05), H * 0.22);
  const fr = o3(seg(t, at, at + 0.35));
  const q = Number.isFinite(out) ? o3(seg(t, out, out + 0.3)) : 0;
  const offPx = Math.max(1, Math.min(3, off)) * (S / 100);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: (y ?? H / 2) - S * 0.55, display: "flex", justifyContent: "center", opacity: 1 - q }}>
      <div style={{ position: "relative", fontFamily: font, fontSize: S, lineHeight: 1.1, whiteSpace: "nowrap", letterSpacing: "-0.02em" }}>
        {Array.from({ length: layers - 1 }).map((_, j) => {
          const i = layers - 1 - j; // 最后面的先画
          const appear = clamp01((t - (at + 0.12 + (i - 1) * 0.06)) / 0.25);
          const grow = o3(appear);
          const al = Math.max(0.35, 0.85 - (i - 1) * 0.1) * appear;
          const [r, g, b] = mixHex(near, far, (i - 1) / Math.max(1, layers - 2));
          return <span key={i} style={{ position: "absolute", left: i * offPx * grow, top: i * offPx * grow, color: `rgba(${r},${g},${b},${al.toFixed(3)})`,
            textShadow: i === layers - 1 ? `0 ${S * 0.06}px ${S * 0.18}px rgba(0,0,0,${(0.45 * appear).toFixed(2)})` : undefined }}>{text}</span>;
        })}
        <span style={{ position: "relative", color: front, opacity: fr }}>{text}</span>
      </div>
    </div>
  );
};
