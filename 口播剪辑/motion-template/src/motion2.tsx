// 聚拢 / 散开、四面包围、撞开换场、多句轮换（2026-11-30 第四批 C15 / C16 / C17 / B18，学 OpenMontage 的 depth-scatter-assemble /
// center-outward-expansion / overwhelm-surround / reactive-displacement / scale-swap-transition / messaging-multi-phrase /
// dynamic-content-sequencing，代码自己写）。纯组件，t = 成片秒，坐标是画布像素（竖版 1080×1920）。
//
//  Scatter     C15 散开再聚拢：一组字 / 卡片从一团 3D 云里飞出来落成整齐的排版（或反过来散掉）。散开的位置按序号用黄金角算，
//              不用随机数（每次渲染一模一样）。4–9 块（字最多 14 个）；云半径 250–700；前后 +350 / −400；翻转 40–110°（卡片 ≤ 80°）；
//              每块 0.7–1.4 秒 outCubic；隔 0.03–0.09 秒；整团同时慢慢转 15–60°。别用 in 缓动（像被吸回去）
//  ScatterWord 上面的“字版”：一行字的每个字从云里落成一行
//  Expand      C15 从中心炸开：3–8 块从中心（0.6 倍、透明）甩到各自位置，1.0–1.8 秒 outCubic，隔 0.04–0.08 秒；炸开本身就是重点，
//              别在下面再放一行“真正的标题”抢眼；要标题就等炸完再出
//  Surround    C16 四面包围：中间的人 / 东西不动，一圈“要求 / 麻烦 / 账单”从四面八方往里挤（每个 0.5 秒 back.out 1.6、隔 0.12 秒），
//              落位后轻轻浮动；压迫感来自被围住，不是镜头推
//  Bump        C17 撞开换场：新内容带着 10° 的歪斜从侧面弹进来（0.9 秒 back.out 1.5），旧内容被它“撞”出去——旧的在一半时间就离场，
//              所以看起来是“因为被撞才走”；进来后至少停 1 秒给人看
//  Swap        C17 缩放换场：旧的缩到 0.7 倍淡掉（0.4 秒 in），新的从 0.7 倍弹到 1（0.55 秒 back.out 1.8），两段重叠 0.15 秒
//  PhraseCycle B18 多句轮换：同一个位置一句一句换——打字（每字 0.083 秒）+ 句尾一段强调色 + 闪烁光标（1 秒一闪），
//              每句停 1 秒、最后一句停 2 秒；或者 mode="rise" 整句升起（停留时间按字数算：0.6 秒 + 每字 0.045 秒）。3–6 句
import React from "react";
import { E, clamp, lerp } from "./engine/ease";
import { C, H, W } from "./engine/theme";
import { SONG } from "./engine/fonts";

const seg = (t: number, a: number, d: number) => clamp((t - a) / d);
const GOLD = 2.399963; // 黄金角

/* ---------------------------------------------------------------- C15 散开再聚拢 */
export type ScatterItem = { node: React.ReactNode; x: number; y: number }; // x / y = 落定后中心点（画布像素）
export const Scatter: React.FC<{
  t: number; at: number; items: ScatterItem[]; outAt?: number; radius?: number; zNear?: number; zFar?: number; tumble?: number;
  dur?: number; stagger?: number; spin?: number; cx?: number; cy?: number; ease?: (x: number) => number;
}> = ({ t, at, items, outAt = Infinity, radius = 480, zNear = 350, zFar = -400, tumble = 75, dur = 1.0, stagger = 0.05, spin = 30, cx = W / 2, cy = H / 2, ease = E.outCubic }) => {
  const n = items.length;
  if (t < at - 0.05) return null;
  const total = (n - 1) * stagger + dur;
  const outK = Number.isFinite(outAt) ? E.inOutCubic(seg(t, outAt, total)) : 0; // 散开 = 倒放
  const stageRot = spin * (1 - E.outQuad(seg(t, at, Math.max(dur, total)))) + spin * outK;
  return (
    <div style={{ position: "absolute", inset: 0, perspective: 1400, perspectiveOrigin: `${cx}px ${cy}px` }}>
      <div style={{ position: "absolute", inset: 0, transformStyle: "preserve-3d", transformOrigin: `${cx}px ${cy}px`, transform: `rotateY(${stageRot.toFixed(3)}deg)` }}>
        {items.map((it, i) => {
          const a = i * GOLD;
          const rr = radius * (0.55 + 0.45 * ((i * 0.618034) % 1));
          const dT = n > 1 ? i / (n - 1) : 0;
          const sx = cx + Math.cos(a) * rr, sy = cy + Math.sin(a) * rr;
          const sz = zNear - dT * (zNear - zFar);
          const rx = Math.sin(a) * tumble, ry = Math.cos(a) * tumble;
          let k = ease(seg(t, at + i * stagger, dur));
          if (outK > 0) k = Math.min(k, 1 - E.inCubic(seg(t, outAt + (n - 1 - i) * stagger * 0.6, dur * 0.8)));
          const x = lerp(sx, it.x, k), y = lerp(sy, it.y, k), z = lerp(sz, 0, k);
          const op = clamp(k * 3.3) * (outK > 0 ? clamp(k * 1.6) : 1);
          return (
            <div key={i} style={{ position: "absolute", left: 0, top: 0, transformStyle: "preserve-3d", opacity: op,
              transform: `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px) translate(-50%, -50%) rotateX(${(rx * (1 - k)).toFixed(2)}deg) rotateY(${(ry * (1 - k)).toFixed(2)}deg)` }}>
              {it.node}
            </div>
          );
        })}
      </div>
    </div>
  );
};

export const ScatterWord: React.FC<{ t: number; at: number; text: string; y?: number; size?: number; color?: string; font?: string; outAt?: number; hl?: number[]; hlColor?: string }> = ({
  t, at, text, y = H * 0.42, size = 150, color = C.text, font = SONG, outAt, hl = [], hlColor = C.orange,
}) => {
  const chars = Array.from(text);
  const step = size * 1.02;
  const x0 = W / 2 - ((chars.length - 1) * step) / 2;
  return (
    <Scatter t={t} at={at} outAt={outAt} cy={y} radius={Math.min(620, 260 + chars.length * 40)} tumble={95} stagger={0.045}
      items={chars.map((c, i) => ({ x: x0 + i * step, y, node: <span style={{ fontFamily: font, fontWeight: 900, fontSize: size, color: hl.includes(i) ? hlColor : color, lineHeight: 1, whiteSpace: "nowrap" }}>{c}</span> }))} />
  );
};

/* ---------------------------------------------------------------- C15 从中心炸开 */
export const Expand: React.FC<{ t: number; at: number; items: ScatterItem[]; cx?: number; cy?: number; dur?: number; stagger?: number; start?: number; float?: boolean }> = ({
  t, at, items, cx = W / 2, cy = H / 2, dur = 1.3, stagger = 0.06, start = 0, float = true,
}) => (
  <>
    {items.map((it, i) => {
      const k = E.outCubic(seg(t, at + i * stagger, dur));
      if (k <= 0) return null;
      const fx = lerp(lerp(cx, it.x, start), it.x, k), fy = lerp(lerp(cy, it.y, start), it.y, k);
      const fl = float && k >= 1 ? Math.sin((t - at) * 1.6 + i * 1.3) * 5 : 0;
      return (
        <div key={i} style={{ position: "absolute", left: fx, top: fy + fl, transform: `translate(-50%, -50%) scale(${lerp(0.6, 1, k).toFixed(4)})`, opacity: clamp(k * 2.5) }}>{it.node}</div>
      );
    })}
  </>
);

/* ---------------------------------------------------------------- C16 四面包围 */
export const Surround: React.FC<{
  t: number; at: number; center: React.ReactNode; bubbles: string[]; cx?: number; cy?: number; r?: number; r2?: number; stagger?: number; dur?: number;
  bubble?: (s: string, i: number) => React.ReactNode; squeeze?: boolean;
}> = ({ t, at, center, bubbles, cx = W / 2, cy = H * 0.46, r = 330, r2, stagger = 0.12, dur = 0.5, bubble, squeeze = true }) => {
  const n = bubbles.length;
  const inner = r2 ?? r * 0.72;
  const allIn = at + (n - 1) * stagger + dur;
  const sq = squeeze ? 1 - 0.04 * E.outCubic(seg(t, allIn - 0.3, 0.6)) : 1; // 全部围上来后中间被挤得缩一点
  const def = (s: string) => (
    <div style={{ padding: "16px 28px", borderRadius: 999, background: C.card, border: `3px solid ${C.text}`, fontFamily: SONG, fontWeight: 900, fontSize: 44, color: C.text, whiteSpace: "nowrap",
      boxShadow: "0 10px 24px rgba(24,61,51,.14)" }}>{s}</div>
  );
  return (
    <>
      <div style={{ position: "absolute", left: cx, top: cy, transform: `translate(-50%, -50%) scale(${sq})` }}>{center}</div>
      {bubbles.map((s, i) => {
        // 按罗盘方位交替：上、右下、左、右上、下、左上…（不是顺时针一圈，像四面八方乱涌）
        const ang = ((i * 137.5 + 90) % 360) * (Math.PI / 180);
        const rr = i % 2 ? inner : r;
        const tx = cx + Math.cos(ang) * rr * 1.15, ty = cy + Math.sin(ang) * rr; // 竖版稍微压扁一点
        const k = seg(t, at + i * stagger, dur);
        if (k <= 0) return null;
        const kk = E.outBack(k, 1.6);
        const far = Math.max(W, H) * 0.75;
        const x = lerp(cx + Math.cos(ang) * far, tx, kk), y = lerp(cy + Math.sin(ang) * far, ty, kk);
        const fl = k >= 1 ? Math.sin((t - at) * 2.1 + i * 2.2) * 4 : 0;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: y + fl, transform: `translate(-50%, -50%) scale(${lerp(0.6, 1, Math.min(1, kk)).toFixed(4)}) rotate(${((i % 3) - 1) * 4}deg)`,
            opacity: clamp(k * 4) }}>{bubble ? bubble(s, i) : def(s)}</div>
        );
      })}
    </>
  );
};

/* ---------------------------------------------------------------- C17 撞开换场 / 缩放换场 */
export const Bump: React.FC<{
  t: number; at: number; a: React.ReactNode; b: React.ReactNode; dur?: number; bounce?: number; dir?: 1 | -1; tilt?: number; victim?: number; sharp?: number; dist?: number;
}> = ({ t, at, a, b, dur = 0.9, bounce = 1.5, dir = 1, tilt = 10, victim = 0.5, sharp = 5, dist = W }) => {
  const raw = seg(t, at, dur);
  const k = E.outBack(raw, bounce);
  const vk = E.outCubic(clamp(raw / victim)); // 旧的在一半时间就被撞走
  return (
    <>
      {vk < 1 && <div style={{ position: "absolute", inset: 0, transform: `translateX(${(-dir * dist * vk).toFixed(1)}px) rotate(${(-dir * 8 * vk).toFixed(2)}deg)`, transformOrigin: "50% 60%" }}>{a}</div>}
      {raw > 0 && <div style={{ position: "absolute", inset: 0, opacity: clamp(raw * sharp), transform: `translateX(${(dir * dist * (1 - k)).toFixed(1)}px) rotate(${(dir * tilt * (1 - Math.min(1, k))).toFixed(2)}deg)`, transformOrigin: "50% 60%" }}>{b}</div>}
    </>
  );
};

export const Swap: React.FC<{ t: number; at: number; a: React.ReactNode; b: React.ReactNode; exitDur?: number; enterDur?: number; overlap?: number; exitScale?: number; bounce?: number }> = ({
  t, at, a, b, exitDur = 0.4, enterDur = 0.55, overlap = 0.15, exitScale = 0.7, bounce = 1.8,
}) => {
  const ko = Math.pow(seg(t, at, exitDur), 2); // power2.in
  const bAt = at + exitDur - overlap;
  const ki = seg(t, bAt, enterDur);
  return (
    <>
      {ko < 1 && <div style={{ position: "absolute", inset: 0, opacity: 1 - ko, transform: `scale(${lerp(1, exitScale, ko).toFixed(4)})` }}>{a}</div>}
      {ki > 0 && <div style={{ position: "absolute", inset: 0, opacity: clamp(ki * 2.5), transform: `scale(${lerp(exitScale, 1, E.outBack(ki, bounce)).toFixed(4)})` }}>{b}</div>}
    </>
  );
};

/* ---------------------------------------------------------------- B18 多句轮换 */
export type Phrase = { main: string; accent?: string; hold?: number };
/** 按字数排每句的起止（打字：每字 perChar 秒 + hold；整句升起：0.6 + 每字 0.045 秒） */
export const phraseTimes = (at: number, ps: Phrase[], mode: "type" | "rise" = "type", perChar = 0.083, hold = 1.0, lastHold = 2.0) => {
  let acc = at;
  return ps.map((p, i) => {
    const n = Array.from(p.main + (p.accent || "")).length;
    const body = mode === "type" ? n * perChar : 0.6 + n * 0.045;
    const h = p.hold ?? (i === ps.length - 1 ? lastHold : hold);
    const s = acc;
    acc += body + h;
    return { s, typed: s + (mode === "type" ? body : 0.35), e: acc };
  });
};

export const PhraseCycle: React.FC<{
  t: number; at: number; phrases: Phrase[]; mode?: "type" | "rise"; perChar?: number; hold?: number; lastHold?: number;
  x?: number; y?: number; size?: number; color?: string; accent?: string; font?: string; cursor?: boolean; align?: "left" | "center"; prefix?: string;
}> = ({ t, at, phrases, mode = "type", perChar = 0.083, hold = 1.0, lastHold = 2.0, x = 100, y = 820, size = 96, color = C.text, accent = C.orange, font = SONG, cursor = true, align = "left", prefix }) => {
  const tm = phraseTimes(at, phrases, mode, perChar, hold, lastHold);
  if (t < at) return null;
  let i = tm.findIndex((s) => t >= s.s && t < s.e);
  if (i < 0) i = phrases.length - 1;
  const p = phrases[i], s = tm[i];
  const mainC = Array.from(p.main), accC = Array.from(p.accent || "");
  let body: React.ReactNode;
  if (mode === "type") {
    const n = Math.floor((t - s.s) / perChar);
    const vm = mainC.slice(0, Math.min(n, mainC.length)).join("");
    const va = accC.slice(0, Math.max(0, n - mainC.length)).join("");
    const typing = t < s.typed;
    const blinkOn = typing || ((t - s.typed) % 1) < 0.5; // 打字时常亮，停下来 1 秒一闪
    body = (
      <>
        <span style={{ color }}>{vm}</span>
        <span style={{ color: accent }}>{va}</span>
        {cursor && <span style={{ display: "inline-block", width: size * 0.07, height: size * 0.95, marginLeft: size * 0.06, background: accent, verticalAlign: "-0.12em", opacity: blinkOn ? 1 : 0 }} />}
      </>
    );
  } else {
    const k = E.outCubic(seg(t, s.s, 0.45));
    const ko = i < phrases.length - 1 ? E.inCubic(seg(t, s.e - 0.25, 0.25)) : 0;
    body = (
      <span style={{ display: "inline-block", opacity: k * (1 - ko), transform: `translateY(${((1 - k) * 60 - ko * 40).toFixed(1)}px)`, filter: k < 1 ? `blur(${((1 - k) * 8).toFixed(1)}px)` : undefined }}>
        <span style={{ color }}>{p.main}</span><span style={{ color: accent }}>{p.accent}</span>
      </span>
    );
  }
  return (
    <div style={{ position: "absolute", left: align === "center" ? 0 : x, right: align === "center" ? 0 : undefined, top: y, textAlign: align, fontFamily: font, fontWeight: 900, fontSize: size, lineHeight: 1.15, whiteSpace: "nowrap" }}>
      {prefix && <div style={{ fontSize: size * 0.42, color: C.sub, fontWeight: 700, marginBottom: size * 0.2 }}>{prefix}</div>}
      {body}
    </div>
  );
};
