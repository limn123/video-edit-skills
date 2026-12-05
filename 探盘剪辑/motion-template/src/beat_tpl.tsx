// 卡点模板 9 套 + 流场背景（2026-11-29 第三批，学 OpenMontage 的 music-to-video 模板库和 bg-flow-field，代码自己写）。
// 全部是“给时间就能画”的纯组件：t = 成片秒，所有时刻都填实测重音表里的秒（见 references/卡点时间规则.md），横竖屏都按画布宽高排。
// 探盘时间线用 kind "beat"（tpl = 下面的名字），星座 / 别的 Remotion 工程直接 import 组件。
//
//  名字             用在什么音乐段                         最佳长度   要点
//  flowfield        当底：整段会动的流场线条（不是一个动作）      4–12s    同一时间只铺一个会动的底
//  livingfield      安静 / 稀疏段：一个词停住，后面一团柔光慢慢变色   6–16s    唯一的“长段”模板；<4s 太短
//  strobe           密集滚奏：一个词不动，字里的纹理每 0.125s 换一张  1.2–3.5s  超过 4s 会腻，切走
//  cascade          开场一句话：一个词一个重音地蹦出来，最后一句带图标滑进来  3.5–7s
//  lockup           品牌 / 署名小段：两个括号分开 → 一个重音一个词 → 啪地合上 → 跟拍子跳   2–4s   >4.5s 拖
//  tiles            一连串可分配的重音：大小不一的拼贴墙，进场 / 换色 / 蛇形填 / 退场   4–7s
//  flipbook         很密的 16 分音符滚奏：中间一个词飞快翻，最后定在一句话上   1.2–3.8s   一个滚奏一组
//  slot             左边固定一列词 + 右边撕纸框里的词一拍一换 + 抖 + 最后框放大擦屏  3–6s
//  typeshuffle      稳定节拍：一个重音打一个词拼出一句，然后关键词每拍换一种字体   2.5–5s
//  flyby            越来越快的重音：一叠卡片往前翻，一拍一张，最后一张停住   4–6.5s
// 原规则：超过最佳长度别把每个动作放慢去撑，换下一组；同一组只有一个主系统，最多再叠一个纹理。
import React, { useLayoutEffect, useRef } from "react";
import { AbsoluteFill, Img, useVideoConfig } from "remotion";

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, k: number) => a + (b - a) * k;
const o2 = (x: number) => 1 - (1 - x) * (1 - x);
const o3 = (x: number) => 1 - Math.pow(1 - x, 3);
const i2 = (x: number) => x * x;
const io2 = (x: number) => (x < 0.5 ? 2 * x * x : 1 - Math.pow(-2 * x + 2, 2) / 2);
const oexpo = (x: number) => (x >= 1 ? 1 : 1 - Math.pow(2, -10 * x));
const oback = (x: number, s = 1.7) => 1 + (s + 1) * Math.pow(x - 1, 3) + s * Math.pow(x - 1, 2);
const hash = (n: number) => { const x = Math.sin(n * 127.1 + 311.7) * 43758.5453; return x - Math.floor(x); };
const lastIdx = (t: number, arr: number[]) => { let k = -1; arr.forEach((a, i) => { if (t >= a) k = i; }); return k; };
const SHADOW = "4px 5px 0 rgba(0,0,0,.55), 0 0 3px rgba(0,0,0,.6), 0 6px 22px rgba(0,0,0,.4)";

export type Pal = { bg: string; ink: string; accent: string; colors: string[] };
export const PAL_WARM: Pal = { bg: "#16130F", ink: "#FFF7EA", accent: "#FFC83C", colors: ["#E0612F", "#FFC83C", "#2F7A5B", "#C8412F", "#F2E2CF"] };
export const PAL_NIGHT: Pal = { bg: "#05060C", ink: "#F3EEFF", accent: "#B98CFF", colors: ["#3B2A7A", "#8C5CFF", "#E14F8A", "#2DB3C8", "#F3EEFF"] };

/* ================================================================ flowfield 流场背景 */
// 每一帧用“当前时刻的噪声场”从固定的种子点各走 N 步画流线（不积分历史，所以任何一帧都能单独渲染），场随时间慢慢变 → 线在流动。
// bass（0–1，可接 audio_react.ts 的低音）让线更亮、流得更快一点。
const vnoise = (x: number, y: number, z: number) => {
  const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
  const xf = x - xi, yf = y - yi, zf = z - zi;
  const s = (v: number) => v * v * (3 - 2 * v);
  const h = (a: number, b: number, c: number) => hash(a * 157 + b * 311 + c * 71);
  const l = (a: number, b: number, k: number) => a + (b - a) * k;
  const x0 = l(l(h(xi, yi, zi), h(xi + 1, yi, zi), s(xf)), l(h(xi, yi + 1, zi), h(xi + 1, yi + 1, zi), s(xf)), s(yf));
  const x1 = l(l(h(xi, yi, zi + 1), h(xi + 1, yi, zi + 1), s(xf)), l(h(xi, yi + 1, zi + 1), h(xi + 1, yi + 1, zi + 1), s(xf)), s(yf));
  return l(x0, x1, s(zf));
};
export const FlowField: React.FC<{ t: number; pal?: Pal; lines?: number; steps?: number; speed?: number; bass?: number; alpha?: number; bg?: boolean }> = ({
  t, pal = PAL_WARM, lines = 420, steps = 28, speed = 0.18, bass = 0, alpha = 0.42, bg = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const c = ref.current;
    if (!c) return;
    const x = c.getContext("2d")!;
    x.clearRect(0, 0, W, H);
    if (bg) { x.fillStyle = pal.bg; x.fillRect(0, 0, W, H); }
    const f = 1 / (Math.min(W, H) * 0.42);
    const z = t * speed * (1 + 0.6 * bass);
    const stepLen = Math.min(W, H) * 0.012;
    x.lineCap = "round";
    for (let i = 0; i < lines; i++) {
      let px = hash(i * 1.37 + 3) * W, py = hash(i * 2.11 + 9) * H;
      const col = pal.colors[i % pal.colors.length];
      x.strokeStyle = col;
      x.globalAlpha = alpha * (0.45 + 0.55 * hash(i + 5)) * (0.8 + 0.5 * bass);
      x.lineWidth = 1.2 + hash(i + 77) * 1.8;
      x.beginPath();
      x.moveTo(px, py);
      for (let s = 0; s < steps; s++) {
        const a = vnoise(px * f, py * f, z) * Math.PI * 4;
        px += Math.cos(a) * stepLen;
        py += Math.sin(a) * stepLen;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    x.globalAlpha = 1;
  }, [t, W, H, pal, lines, steps, speed, bass, alpha, bg]);
  return <canvas ref={ref} width={W} height={H} style={{ position: "absolute", left: 0, top: 0, width: W, height: H }} />;
};

/* ================================================================ livingfield 一个词停住，后面一团柔光慢慢变色 */
export const LivingField: React.FC<{ t: number; at: number; out?: number; mark: string; title?: string; tag?: string; pal?: Pal; font?: string; size?: number; flow?: number }> = ({
  t, at, out = Infinity, mark, title, tag, pal = PAL_WARM, font = "Smiley Sans", size, flow = 0.12,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.6) return null;
  const a = o3(clamp01((t - at) / 0.8)) * (1 - i2(clamp01((t - out) / 0.6)));
  const u = (t - at) * flow;
  const S = size ?? Math.min(W, H) * 0.2;
  return (
    <AbsoluteFill style={{ background: pal.bg, opacity: a, overflow: "hidden" }}>
      {pal.colors.map((c, i) => {
        const cx = W * (0.5 + 0.32 * Math.sin(u * 2.1 + i * 1.7)), cy = H * (0.5 + 0.3 * Math.cos(u * 1.6 + i * 2.3));
        const r = Math.max(W, H) * (0.38 + 0.08 * Math.sin(u * 3 + i));
        const ci = pal.colors[(i + Math.floor(u * 1.5)) % pal.colors.length];
        return <div key={i} style={{ position: "absolute", left: cx - r, top: cy - r, width: r * 2, height: r * 2, borderRadius: "50%",
          background: `radial-gradient(circle, ${ci} 0%, ${ci}00 65%)`, opacity: 0.55, filter: "blur(40px)", mixBlendMode: "screen" }} />;
      })}
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: S * 0.12 }}>
        {tag && <div style={{ fontFamily: font, fontSize: S * 0.22, color: pal.accent, letterSpacing: 6 }}>{tag}</div>}
        <div style={{ fontFamily: font, fontSize: S, color: pal.ink, textShadow: SHADOW, whiteSpace: "nowrap" }}>{mark}</div>
        {title && <div style={{ fontFamily: font, fontSize: S * 0.28, color: pal.ink, opacity: 0.8 }}>{title}</div>}
      </div>
    </AbsoluteFill>
  );
};

/* ================================================================ strobe 字里的纹理跟着滚奏闪 */
// bursts: [[开始, 结束, 每几秒换一张（默认 0.125）]…]；textures：图片（public 里的路径，用 url() 前先 staticFile）或 CSS 渐变串
export const StrobeWord: React.FC<{ t: number; at: number; out?: number; text: string; bursts: [number, number, number?][]; textures: string[]; pal?: Pal; font?: string; size?: number; flipBg?: boolean }> = ({
  t, at, out = Infinity, text, bursts, textures, pal = PAL_WARM, font = "Smiley Sans", size, flipBg = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const S = size ?? Math.min(W / (Array.from(text).length * 1.05), H * 0.32);
  let k = -1, bi = -1;
  let steps = 0;
  bursts.forEach(([b0, b1, st = 0.125], i) => {
    const n = Math.floor((Math.min(t, b1) - b0) / st);
    if (t >= b0 && t < b1) { k = steps + n; bi = i; }
    if (t >= b1) steps += Math.floor((b1 - b0) / st) + 1;
  });
  const live = k >= 0;
  const tex = live ? textures[k % textures.length] : null;
  const isGrad = tex && /gradient\(/.test(tex);
  return (
    <AbsoluteFill style={{ background: live && flipBg ? pal.colors[(k + 2) % pal.colors.length] : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: font, fontSize: S, lineHeight: 1, whiteSpace: "nowrap",
        ...(live ? { backgroundImage: isGrad ? tex! : `url(${tex})`, backgroundSize: "cover", backgroundPosition: "center", WebkitBackgroundClip: "text", backgroundClip: "text", color: "transparent",
          WebkitTextStroke: `${Math.max(2, S * 0.012)}px ${pal.ink}` } : { color: pal.ink, textShadow: SHADOW }) }}>{text}</div>
    </AbsoluteFill>
  );
};

/* ================================================================ cascade 开场一句话一个词一个重音 */
// phrases: [{ words: [[字, 重音秒, hero?]…] }…]，一个 phrase 是一张“海报”（每个词一行，hero 词放大 1.5 倍）；下一张 phrase 第一个词出来时硬切掉上一张。
// climax: 最后一句 { words, at, icon: "bell"|"spark"|"check"|"star" }，整句从右边 0.42 秒滑进（power3.out），图标轻晃
const Icon: React.FC<{ kind: string; s: number; c: string }> = ({ kind, s, c }) => (
  <svg width={s} height={s} viewBox="0 0 48 48" style={{ overflow: "visible" }}>
    {kind === "bell" && <path d="M24 6 C15 6 12 14 12 22 V31 L8 36 H40 L36 31 V22 C36 14 33 6 24 6 Z M19 39 A5 5 0 0 0 29 39" fill={c} />}
    {kind === "spark" && <path d="M24 2 L28 20 L46 24 L28 28 L24 46 L20 28 L2 24 L20 20 Z" fill={c} />}
    {kind === "check" && <path d="M8 26 L19 37 L41 12" fill="none" stroke={c} strokeWidth={7} strokeLinecap="round" strokeLinejoin="round" />}
    {kind === "star" && <path d="M24 3 L30 17 L45 18 L33 28 L37 43 L24 35 L11 43 L15 28 L3 18 L18 17 Z" fill={c} />}
  </svg>
);
export const Cascade: React.FC<{ t: number; at: number; out?: number; phrases: { words: [string, number, boolean?][] }[]; climax?: { words: [string, number, boolean?][]; at: number; icon?: string }; pal?: Pal; font?: string; size?: number; bgOn?: boolean }> = ({
  t, at, out = Infinity, phrases, climax, pal = PAL_WARM, font = "Smiley Sans", size, bgOn = false,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const S = size ?? Math.min(W, H) * 0.13;
  const starts = phrases.map((p) => p.words[0][1]);
  const cur = lastIdx(t, starts);
  const inClimax = climax && t >= climax.at;
  const words = inClimax ? climax!.words : cur >= 0 ? phrases[cur].words : [];
  const slide = inClimax ? o3(clamp01((t - climax!.at) / 0.42)) : 1;
  const wig = inClimax ? Math.sin((t - climax!.at - 0.42) * 22) * 14 * Math.exp(-Math.max(0, t - climax!.at - 0.42) * 3) : 0;
  return (
    <AbsoluteFill style={{ background: bgOn ? pal.bg : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start", transform: `translateX(${((1 - slide) * W * 0.75).toFixed(1)}px)`, opacity: inClimax ? Math.min(1, slide * 3) : 1 }}>
        {words.map(([s, wt, hero], i) => {
          const k = inClimax ? 1 : clamp01((t - wt) / 0.18);
          if (k <= 0) return null;
          return (
            <div key={i} style={{ fontFamily: font, fontSize: hero ? S * 1.5 : S, lineHeight: 1.05, color: hero ? pal.accent : pal.ink, textShadow: SHADOW, whiteSpace: "nowrap",
              opacity: o2(k), transform: `scale(${lerp(0.94, 1, o2(k))})`, transformOrigin: "left center", display: "flex", alignItems: "center", gap: S * 0.2 }}>
              {s}
              {inClimax && i === words.length - 1 && climax!.icon && <span style={{ display: "inline-block", transform: `rotate(${wig.toFixed(2)}deg)`, transformOrigin: "50% 10%" }}><Icon kind={climax!.icon} s={S} c={pal.accent} /></span>}
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

/* ================================================================ lockup 两个括号分开 → 一拍一个词 → 啪地合上 → 跟拍子跳 */
export const Lockup: React.FC<{ t: number; at: number; split: number; words: [string, number][]; close: number; pulses?: number[]; out?: number; left?: string; right?: string; pal?: Pal; font?: string; size?: number; bgOn?: boolean }> = ({
  t, at, split, words, close, pulses = [], out = Infinity, left = "【", right = "】", pal = PAL_WARM, font = "Smiley Sans", size, bgOn = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const S = size ?? Math.min(W, H) * 0.12;
  const gap = S * 0.3;
  const widthOf = (s: string) => Array.from(s).length * S * 1.0;
  const total = words.reduce((s, [w]) => s + widthOf(w), 0) + gap * (words.length - 1);
  const open = oexpo(clamp01((t - split) / 0.3));
  const shut = i2(clamp01((t - close) / 0.18));
  const halfOpen = (total / 2 + S * 0.35) * open * (1 - shut) + S * 0.08;
  const appear = oexpo(clamp01((t - at) / 0.3));
  let pulse = 1;
  pulses.forEach((p) => { const u = t - p; if (u >= 0 && u < 0.2) pulse = Math.max(pulse, 1 + 0.06 * (1 - u / 0.2)); });
  return (
    <AbsoluteFill style={{ background: bgOn ? pal.bg : "transparent" }}>
      <div style={{ position: "absolute", left: W / 2, top: H / 2, transform: `scale(${(lerp(0.72, 1, appear) * pulse).toFixed(4)})` }}>
        <span style={{ position: "absolute", right: halfOpen, top: -S * 0.62, fontFamily: font, fontSize: S * 1.1, color: pal.accent, lineHeight: 1 }}>{left}</span>
        <span style={{ position: "absolute", left: halfOpen, top: -S * 0.62, fontFamily: font, fontSize: S * 1.1, color: pal.accent, lineHeight: 1 }}>{right}</span>
        {t < close && (() => {
          let x = -total / 2;
          return words.map(([w, wt], i) => {
            const k = clamp01((t - wt) / 0.3);
            const xx = x;
            x += widthOf(w) + gap;
            if (k <= 0) return null;
            const key = i === words.length - 1;
            const surge = key ? 1 + 0.15 * (1 - o3(clamp01((t - wt) / 0.35))) : 1;
            return <span key={i} style={{ position: "absolute", left: xx, top: -S * 0.55, fontFamily: font, fontSize: S, color: key ? pal.accent : pal.ink, whiteSpace: "nowrap",
              opacity: o3(k), transform: `scale(${(lerp(0.9, 1, o3(k)) * surge).toFixed(4)})`, transformOrigin: "50% 60%" }}>{w}</span>;
          });
        })()}
      </div>
    </AbsoluteFill>
  );
};

/* ================================================================ tiles 拼贴墙 */
// 大小不一的格子铺满（按种子递归切，不重叠），program 依次执行：
//   {op:"enter", beats:[…]}  每个重音进一格（提前 0.12 秒出发、重音帧到位）
//   {op:"recolor", at, colors:[…]}  全部格子同一帧换一层颜色（0 毫秒，不缓动）
//   {op:"snake", beats:[…], label?}  按蛇形顺序每拍把一格涂满强调色（可带一个字）
//   {op:"exit", beats:[…]}  每拍掉一格（倒序）
type Rect = { x: number; y: number; w: number; h: number };
const tessellate = (r: Rect, n: number, seed: number): Rect[] => {
  let cells: Rect[] = [r];
  let s = seed;
  while (cells.length < n) {
    cells.sort((a, b) => b.w * b.h - a.w * a.h);
    const c = cells.shift()!;
    const k = 0.35 + hash(s++) * 0.3;
    const vert = c.w / c.h > 1.15 ? true : c.h / c.w > 1.15 ? false : hash(s++) > 0.5;
    if (vert) cells.push({ x: c.x, y: c.y, w: c.w * k, h: c.h }, { x: c.x + c.w * k, y: c.y, w: c.w * (1 - k), h: c.h });
    else cells.push({ x: c.x, y: c.y, w: c.w, h: c.h * k }, { x: c.x, y: c.y + c.h * k, w: c.w, h: c.h * (1 - k) });
  }
  return cells.sort((a, b) => a.y - b.y || a.x - b.x);
};
export type TileOp = { op: "enter" | "exit" | "snake"; beats: number[]; label?: string } | { op: "recolor"; at: number; colors: string[] };
export const Tiles: React.FC<{ t: number; at: number; out?: number; srcs?: string[]; n?: number; program: TileOp[]; pal?: Pal; gap?: number; box?: Rect; seed?: number; font?: string }> = ({
  t, at, out = Infinity, srcs = [], n = 12, program, pal = PAL_WARM, gap = 10, box, seed = 7, font = "Smiley Sans",
}) => {
  const { width: W, height: H } = useVideoConfig();
  const R = box ?? { x: W * 0.04, y: H * 0.08, w: W * 0.92, h: H * 0.84 };
  // hooks 必须在提前 return 之前
  const cells = React.useMemo(() => tessellate(R, n, seed), [R.x, R.y, R.w, R.h, n, seed]);
  const order = React.useMemo(() => cells.map((_, i) => i).sort((a, b) => hash(a * 9 + seed) - hash(b * 9 + seed)), [cells, seed]);
  const snakeOrder = React.useMemo(() => {
    const rows: number[][] = [];
    cells.forEach((c, i) => { const r = Math.floor(((c.y + c.h / 2 - R.y) / R.h) * 4); (rows[r] = rows[r] || []).push(i); });
    return rows.filter(Boolean).flatMap((row, ri) => { const s = row.sort((a, b) => cells[a].x - cells[b].x); return ri % 2 ? s.reverse() : s; });
  }, [cells]);
  if (t < at - 0.01 || t > out + 0.05) return null;
  const enter = program.find((p) => p.op === "enter") as any;
  const exit = program.find((p) => p.op === "exit") as any;
  const snake = program.find((p) => p.op === "snake") as any;
  const recolors = program.filter((p) => p.op === "recolor") as any[];
  const rc = recolors.filter((r) => t >= r.at).pop();
  return (
    <AbsoluteFill>
      {cells.map((c, ci) => {
        const ei = enter ? order.indexOf(ci) : -1;
        const eb = enter && ei >= 0 && ei < enter.beats.length ? enter.beats[ei] : enter ? Infinity : at;
        const kin = clamp01((t - (eb - 0.12)) / 0.12);
        if (kin <= 0) return null;
        const xi = exit ? order.length - 1 - order.indexOf(ci) : -1;
        const xb = exit && xi >= 0 && xi < exit.beats.length ? exit.beats[xi] : Infinity;
        const kout = clamp01((t - xb) / 0.18);
        if (kout >= 1) return null;
        const si = snake ? snakeOrder.indexOf(ci) : -1;
        const filled = snake && si >= 0 && si < snake.beats.length && t >= snake.beats[si];
        const settle = t >= eb && t < eb + 0.12 ? lerp(1.04, 1, (t - eb) / 0.12) : 1;
        const src = srcs.length ? srcs[ci % srcs.length] : null;
        return (
          <div key={ci} style={{ position: "absolute", left: c.x + gap / 2, top: c.y + gap / 2, width: c.w - gap, height: c.h - gap, overflow: "hidden",
            background: pal.colors[ci % pal.colors.length], opacity: o2(kin) * (1 - kout),
            transform: `scale(${(lerp(0.85, 1, o2(kin)) * settle * (1 - 0.2 * kout)).toFixed(4)})`, boxShadow: "0 8px 22px rgba(0,0,0,.35)" }}>
            {src && <Img src={src} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
            {rc && <div style={{ position: "absolute", inset: 0, background: rc.colors[ci % rc.colors.length], mixBlendMode: "multiply", opacity: 0.85 }} />}
            {filled && <div style={{ position: "absolute", inset: 0, background: pal.accent, display: "flex", alignItems: "center", justifyContent: "center",
              fontFamily: font, fontSize: Math.min(c.w, c.h) * 0.42, color: pal.bg }}>{snake.label ? Array.from(snake.label as string)[si % Array.from(snake.label as string).length] : ""}</div>}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

/* ================================================================ flipbook 一个词飞快翻，最后定住 */
export const Flipbook: React.FC<{ t: number; at: number; roll: [number, number]; words: string[]; resolve: string; out?: number; period?: number; periodChar?: string; pal?: Pal; font?: string; size?: number; bgOn?: boolean }> = ({
  t, at, roll, words, resolve, out = Infinity, period = 0.083, periodChar = "。", pal = PAL_WARM, font = "Smiley Sans", size, bgOn = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const S = size ?? Math.min(W, H) * 0.16;
  const rolling = t >= roll[0] && t < roll[1];
  const word = t < roll[0] ? words[0] : rolling ? words[Math.floor((t - roll[0]) / period) % words.length] : resolve;
  const pk = t >= roll[1] ? oback(clamp01((t - roll[1]) / 0.25), 2.2) : 0;
  return (
    <AbsoluteFill style={{ background: bgOn ? pal.bg : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ fontFamily: font, fontSize: S, color: t >= roll[1] ? pal.ink : pal.accent, textShadow: SHADOW, whiteSpace: "nowrap", display: "flex", alignItems: "baseline" }}>
        {word}
        {t >= roll[1] && <span style={{ color: pal.accent, display: "inline-block", transform: `scale(${pk.toFixed(3)})` }}>{periodChar}</span>}
      </div>
    </AbsoluteFill>
  );
};

/* ================================================================ slot 左边固定一列 + 右边撕纸框一拍一换 */
export const AnchorSlot: React.FC<{ t: number; at: number; anchors: [string, number][]; groups: { at: number; lines: [string, string?][] }[]; flips?: number[]; jitter?: [number, number]; exitAt?: number; out?: number; pal?: Pal; font?: string; size?: number }> = ({
  t, at, anchors, groups, flips = [], jitter, exitAt, out = Infinity, pal = PAL_WARM, font = "Smiley Sans", size,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const S = size ?? Math.min(W, H) * 0.085;
  const fi = lastIdx(t, flips);
  const bg = fi >= 0 ? pal.colors[fi % pal.colors.length] : pal.bg;
  const jit = jitter && t >= jitter[0] && t < jitter[1] ? [(hash(Math.floor(t * 15)) - 0.5) * 12, (hash(Math.floor(t * 15) + 7) - 0.5) * 12] : [0, 0];
  const gi = lastIdx(t, groups.map((g) => g.at));
  const g = gi >= 0 ? groups[gi] : null;
  const gk = g ? o3(clamp01((t - g.at) / 0.18)) : 0;
  const vertical = H > W;
  const colX = vertical ? W * 0.08 : W * 0.08, colY = vertical ? H * 0.2 : H * 0.28;
  const boxX = vertical ? W * 0.12 : W * 0.48, boxY = vertical ? H * 0.5 : H * 0.24, boxW = vertical ? W * 0.76 : W * 0.44, boxH = vertical ? H * 0.28 : H * 0.52;
  const ek = exitAt != null ? i2(clamp01((t - exitAt) / 0.35)) : 0;
  // 撕纸边：上下沿锯齿
  const torn = (() => {
    const pts: string[] = [];
    const n = 22;
    for (let i = 0; i <= n; i++) pts.push(`${(i / n) * 100}% ${(hash(i + 3) * 5).toFixed(1)}%`);
    for (let i = n; i >= 0; i--) pts.push(`${(i / n) * 100}% ${(100 - hash(i + 40) * 5).toFixed(1)}%`);
    return `polygon(${pts.join(",")})`;
  })();
  return (
    <AbsoluteFill style={{ background: bg, transform: `translate(${jit[0]}px, ${jit[1]}px)` }}>
      {anchors.map(([s, wt], i) => {
        const k = clamp01((t - wt) / 0.12);
        if (k <= 0) return null;
        return <div key={i} style={{ position: "absolute", left: colX, top: colY + i * S * 1.25, fontFamily: font, fontSize: S, color: pal.ink, whiteSpace: "nowrap",
          opacity: k, transform: `translateX(${((1 - o3(k)) * -40).toFixed(1)}px)` }}>{s}</div>;
      })}
      <div style={{ position: "absolute", left: boxX, top: boxY, width: boxW, height: boxH, background: pal.ink, clipPath: torn,
        transform: `scale(${(1 + 9 * ek).toFixed(3)})`, transformOrigin: "50% 50%", display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: S * 0.2 }}>
        {g && ek < 0.3 && g.lines.map(([s, c], i) => (
          <div key={`${gi}-${i}`} style={{ fontFamily: font, fontSize: S * 1.1, color: c || pal.bg, whiteSpace: "nowrap", opacity: gk, transform: `translateY(${((1 - gk) * 40).toFixed(1)}px)` }}>{s}</div>
        ))}
      </div>
    </AbsoluteFill>
  );
};

/* ================================================================ typeshuffle 一拍一个词拼成一句，然后关键词每拍换字体 */
export const TypeShuffle: React.FC<{ t: number; at: number; words: [string, number][]; keyword: number; shuffles: number[]; fonts: string[]; out?: number; periodChar?: string; pal?: Pal; size?: number; bgOn?: boolean }> = ({
  t, at, words, keyword, shuffles, fonts, out = Infinity, periodChar = "", pal = PAL_WARM, size, bgOn = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const S = size ?? Math.min(W / (words.reduce((s, [w]) => s + Array.from(w).length, 0) + 1), H * 0.14);
  const si = lastIdx(t, shuffles);
  return (
    <AbsoluteFill style={{ background: bgOn ? pal.bg : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }}>
      <div style={{ display: "flex", alignItems: "baseline", whiteSpace: "nowrap", fontSize: S, color: pal.ink, textShadow: SHADOW }}>
        {words.map(([w, wt], i) => t >= wt && (
          <span key={i} style={{ fontFamily: i === keyword && si >= 0 ? fonts[si % fonts.length] : fonts[0], color: i === keyword ? pal.accent : pal.ink, marginRight: S * 0.08 }}>{w}</span>
        ))}
        {periodChar && words.length && t >= words[words.length - 1][1] && <span style={{ fontFamily: fonts[0], color: pal.accent }}>{periodChar}</span>}
      </div>
    </AbsoluteFill>
  );
};

/* ================================================================ flyby 一叠卡片往前翻 */
// 每张卡在 landings[i] 落到最前面（越来越快的重音最合适）；后面几张按深度排队，前一张翻倒冲向镜头退场；落位的卡片一道斜色块擦出正面。
// 卡片内容：img（public 路径，传 staticFile 后的地址）+ title / tag
export type Card = { img?: string; title?: string; tag?: string; color?: string };
const SLOTS = {
  far: { x: 360, y: 380, z: -1080, rx: 84, s: 0.74, o: 0 },
  s3: { x: 280, y: 290, z: -820, rx: 66, s: 0.8, o: 0.32 },
  s2: { x: 195, y: 200, z: -560, rx: 46, s: 0.86, o: 0.58 },
  s1: { x: 105, y: 105, z: -290, rx: 22, s: 0.93, o: 0.85 },
  s0: { x: 0, y: 0, z: 0, rx: 0, s: 1, o: 1 },
  exit: { x: -90, y: 620, z: 420, rx: -88, s: 1.1, o: 0 },
};
const slotOf = (rel: number) => (rel <= -1 ? SLOTS.exit : rel === 0 ? SLOTS.s0 : rel === 1 ? SLOTS.s1 : rel === 2 ? SLOTS.s2 : rel === 3 ? SLOTS.s3 : SLOTS.far);
export const Flyby: React.FC<{ t: number; at: number; cards: Card[]; landings: number[]; out?: number; yaw?: number; pal?: Pal; font?: string; bgOn?: boolean }> = ({
  t, at, cards, landings, out = Infinity, yaw = -12, pal = PAL_WARM, font = "Smiley Sans", bgOn = true,
}) => {
  const { width: W, height: H } = useVideoConfig();
  if (t < at - 0.01 || t > out + 0.05) return null;
  const k0 = Math.min(W, H) / 1080;
  const cw = Math.min(W * 0.62, H * 0.62 * 0.75), ch = cw / 0.75;
  // 每张卡的“相对位置”随时间插值：第 L 次落位时，所有卡往前挪一格
  const pose = (ci: number) => {
    let rel = ci + 1;
    let p = slotOf(rel);
    let wipe = 0;
    for (let L = 0; L < landings.length; L++) {
      const gapT = L > 0 ? landings[L] - landings[L - 1] : 0.6;
      const dur = Math.min(0.5, Math.max(0.2, gapT * 0.8));
      const st = landings[L] - dur;
      if (t < st) break;
      const k = clamp01((t - st) / dur);
      const from = slotOf(ci - L + 1), to = slotOf(ci - L);
      const e = ci - L === 0 ? o3(k) : ci - L < 0 ? i2(k) : io2(k);
      p = { x: lerp(from.x, to.x, e), y: lerp(from.y, to.y, e), z: lerp(from.z, to.z, e), rx: lerp(from.rx, to.rx, e), s: lerp(from.s, to.s, e), o: lerp(from.o, to.o, e) };
      if (ci === L) wipe = io2(clamp01((t - st - dur * 0.15) / (dur * 0.85)));
      else if (ci < L) wipe = 1;
      rel = ci - L;
    }
    return { p, wipe, rel };
  };
  return (
    <AbsoluteFill style={{ background: bgOn ? pal.bg : "transparent", perspective: 1400 * k0, overflow: "hidden" }}>
      <div style={{ position: "absolute", left: W / 2, top: H / 2, transformStyle: "preserve-3d", transform: `rotateY(${yaw}deg)` }}>
        {cards.map((c, ci) => ({ c, ci, ...pose(ci) })).sort((a, b) => a.p.z - b.p.z).map(({ c, ci, p, wipe }) => (
          <div key={ci} style={{ position: "absolute", left: -cw / 2, top: -ch / 2, width: cw, height: ch, opacity: p.o, overflow: "hidden",
            transform: `translate3d(${(p.x * k0).toFixed(1)}px, ${(p.y * k0).toFixed(1)}px, ${(p.z * k0).toFixed(1)}px) rotateX(${p.rx.toFixed(2)}deg) scale(${p.s.toFixed(4)})`,
            background: c.color || pal.colors[ci % pal.colors.length], boxShadow: "0 30px 70px rgba(0,0,0,.5)" }}>
            {/* 落位时一道斜擦（约 72°，左上到右下）把正面擦出来：有图就擦出图，没图就是纯色卡 */}
            {c.img && <Img src={c.img} style={{ position: "absolute", inset: 0, width: "100%", height: "100%", objectFit: "cover",
              clipPath: `polygon(${(wipe * 200 - 30).toFixed(1)}% 0%, -100% 0%, -100% 100%, ${(wipe * 200 - 80).toFixed(1)}% 100%)` }} />}
            {(c.title || c.tag) && (
              <div style={{ position: "absolute", left: cw * 0.07, bottom: ch * 0.07, right: cw * 0.07, opacity: wipe, transform: `translateY(${((1 - wipe) * 20).toFixed(1)}px)` }}>
                {c.tag && <div style={{ fontFamily: font, fontSize: cw * 0.06, color: pal.accent, textShadow: SHADOW }}>{c.tag}</div>}
                {c.title && <div style={{ fontFamily: font, fontSize: cw * 0.12, color: "#fff", textShadow: SHADOW, lineHeight: 1.1 }}>{c.title}</div>}
              </div>
            )}
          </div>
        ))}
      </div>
    </AbsoluteFill>
  );
};
