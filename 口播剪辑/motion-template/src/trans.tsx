// 转场库补齐（2026-11-29 第二批，学 OpenMontage 的 CSS 转场库，代码自己写）。两种用法：
// 1) 遮挡类 <Curtain t at kind>：一层东西盖住整屏 → 底下换段 → 再揭开。上一段的 Block 在 at + curtainSwap(kind) 切走（exit 不做动画），
//    下一段同一时刻 enter="cut" 进来。kind：
//      blocks2 / blocks5 色块横扫（2 块隔 0.06 s、5 块隔 0.04 s，每块 0.25 s power3.inOut）
//      blinds6 / blinds12 横百叶（每条 0.2 s，隔 0.03 / 0.018 s；平静用 6、带劲用 12）  vblinds 竖百叶 8 条
//      shutter 快门：上下两半 0.25 s 合上（power3.in）→ 换 → 0.25 s 打开（power3.out）
//      grid / grid-dense 网格碎开：格子从中心往外一圈圈盖上再一圈圈掀开（颜色轮换，不用单色）
// 2) Block 的新进出场（parts2.tsx 里调用这里的 enterFx / exitFx）：
//      进场 clock 钟表擦（从 12 点顺时针扫一圈，0.4 s）、diamond 菱形开幕（0.5 s power2.out）、squeeze 挤压（从右边撑开，0.4 s）、
//           blurIn 模糊里显出（din 0.9：0.2 s 糊着出现 + 0.7 s 慢慢清楚）、zoomIn2 从远处冲过来（0.5→1 倍 + 模糊 8→0，0.4 s）
//      出场 diagonal 对角缩成右上角三角（0.5 s）、squeeze 往左挤扁（0.4 s）、blurOut 糊掉（模糊 30 + 放大 1.08，dout 0.6）、
//           zoomThru 冲过镜头（放大 2.5 + 模糊 8，0.4 s power3.in，下一段晚 0.15 s 用 zoomIn2 进）、gravity 重力掉落（往下 + 转 4°，0.5 s power3.in）、
//           burn 烧纸（从右下角烧开，火线边缘不规则、焦黑边 + 一圈橙色火光，dout 1.0–1.4；最戏剧的一种，一条片最多 1 次，留给重点）
// 规则：转场跟着内容的劲走（平静段用 blurIn / diamond / squeeze，带劲段用 blinds12 / zoomThru / burn）；同一条片不重复用同一种；
//   出场用加速缓动、进场用减速缓动，最快的点对在切点上。
import React from "react";
import { AbsoluteFill } from "remotion";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C, H, W } from "./engine/theme";
import { rnd } from "./kit";

const p3io = E.inOutCubic;
const p3in = E.inCubic;
const p3out = E.outCubic;
const inQuad = (x: number) => x * x;

/* ================================================================ 遮挡类 */
// 11.29 第三批加：dip 过一层颜色（0.2 秒盖上、停 0.05、0.2 秒揭开）、whiteout 过曝烧白（配 Block 出场 overexpose，白在 0.55 秒最满）、
//   filmburn 胶片烧（琥珀 / 橙 / 红三团光从右边渗进来，0.35 秒换段，再依次退掉）
// 11.30 第四批加：circle 圆形变色铺满（D5：一个色点从 ox/oy 0.5 秒 power3.in 胀满整屏 → 换段 → 0.35 秒淡开）
export type CurtainKind = "blocks2" | "blocks5" | "blinds6" | "blinds12" | "vblinds" | "shutter" | "grid" | "grid-dense" | "dip" | "whiteout" | "filmburn" | "circle";

const PAL = () => [C.orange, C.text, C.green, C.red, C.slab];

const cfg = (kind: CurtainKind) => {
  if (kind === "blocks2") return { n: 2, stg: 0.06, d: 0.25 };
  if (kind === "blocks5") return { n: 5, stg: 0.04, d: 0.25 };
  if (kind === "blinds6") return { n: 6, stg: 0.03, d: 0.2 };
  if (kind === "blinds12") return { n: 12, stg: 0.018, d: 0.2 };
  if (kind === "vblinds") return { n: 8, stg: 0.025, d: 0.2 };
  if (kind === "shutter") return { n: 2, stg: 0, d: 0.25 };
  return { n: 0, stg: 0, d: 0.12 };
};

/** 从 at 起多少秒全屏被盖住（这时换段） */
export const curtainSwap = (kind: CurtainKind) => {
  if (kind === "circle") return 0.5;
  if (kind === "dip") return 0.22;
  if (kind === "whiteout") return 0.55;
  if (kind === "filmburn") return 0.35;
  if (kind === "shutter") return 0.25;
  if (kind === "grid" || kind === "grid-dense") return 0.38;
  const { n, stg, d } = cfg(kind);
  return (n - 1) * stg + d;
};
/** 整个转场多长 */
export const curtainDur = (kind: CurtainKind) => {
  if (kind === "circle") return 0.85;
  if (kind === "dip") return 0.47;
  if (kind === "whiteout") return 0.9;
  if (kind === "filmburn") return 0.85;
  if (kind === "shutter") return 0.55;
  if (kind === "grid" || kind === "grid-dense") return 0.8;
  const { n, stg, d } = cfg(kind);
  return curtainSwap(kind) + 0.06 + (n - 1) * stg + d;
};

export const Curtain: React.FC<{ t: number; at: number; kind: CurtainKind; colors?: string[]; ox?: number; oy?: number }> = ({ t, at, kind, colors, ox = W / 2, oy = H / 2 }) => {
  const dur = curtainDur(kind);
  if (t < at - 0.01 || t > at + dur + 0.02) return null;
  const pal = colors || PAL();
  const sw = curtainSwap(kind);
  const u = t - at;
  if (kind === "circle") {
    // 色点从 (ox, oy) 胀开：半径按到最远角的距离算，power3.in（越胀越快，最快的一下落在换段点上）
    const R = Math.max(Math.hypot(ox, oy), Math.hypot(W - ox, oy), Math.hypot(ox, H - oy), Math.hypot(W - ox, H - oy)) * 1.02;
    const r = R * p3in(clamp(u / 0.5));
    const a = 1 - p3out(clamp((u - 0.5) / 0.35));
    return (
      <AbsoluteFill style={{ pointerEvents: "none", opacity: a }}>
        <div style={{ position: "absolute", left: ox - r, top: oy - r, width: r * 2, height: r * 2, borderRadius: "50%", background: colors?.[0] || C.orange }} />
      </AbsoluteFill>
    );
  }
  if (kind === "dip") {
    const a = u < 0.2 ? p3in(u / 0.2) : u < 0.25 ? 1 : 1 - p3out(clamp((u - 0.25) / 0.22));
    return <AbsoluteFill style={{ background: colors?.[0] || C.text, opacity: a, pointerEvents: "none" }} />;
  }
  if (kind === "whiteout") {
    const a = u < 0.15 ? 0 : u < 0.4 ? 0.5 * inQuad((u - 0.15) / 0.25) : u < 0.55 ? 0.5 + 0.5 * p3in((u - 0.4) / 0.15) : 1 - p3out(clamp((u - 0.55) / 0.35));
    return <AbsoluteFill style={{ background: "#FFFDF6", opacity: a, pointerEvents: "none" }} />;
  }
  if (kind === "filmburn") {
    const blob = (delay: number, dist: number, inDur: number, outAt: number, c: string, y: number, r: number) => {
      const kin = inQuad(clamp((u - delay) / inDur));
      const kout = p3out(clamp((u - outAt) / 0.3));
      const a = kin * (1 - kout);
      return <div style={{ position: "absolute", left: W - r * 0.6 - dist * kin, top: y - r, width: r * 2, height: r * 2, borderRadius: "50%",
        background: `radial-gradient(circle, ${c} 0%, ${c}CC 35%, ${c}00 70%)`, opacity: a, mixBlendMode: "screen" }} />;
    };
    return (
      <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
        {blob(0, 300, 0.4, 0.45, "#FFB347", H * 0.3, H * 0.6)}
        {blob(0.05, 500, 0.5, 0.5, "#FF7A1A", H * 0.62, H * 0.55)}
        {blob(0.1, 200, 0.45, 0.55, "#E0301E", H * 0.85, H * 0.5)}
        <AbsoluteFill style={{ background: "#FFE2B0", opacity: 0.55 * Math.sin(Math.PI * clamp(u / 0.75)), mixBlendMode: "screen" }} />
      </AbsoluteFill>
    );
  }
  if (kind === "shutter") {
    const kin = p3in(clamp(u / 0.25));
    const kout = p3out(clamp((u - 0.3) / 0.25));
    const y = (1 - kin) * (H / 2) + kout * (H / 2);
    return (
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <div style={{ position: "absolute", left: 0, top: -y, width: W, height: H / 2, background: pal[1], borderBottom: `6px solid ${pal[0]}` }} />
        <div style={{ position: "absolute", left: 0, top: H / 2 + y, width: W, height: H / 2, background: pal[1], borderTop: `6px solid ${pal[0]}` }} />
      </AbsoluteFill>
    );
  }
  if (kind === "grid" || kind === "grid-dense") {
    const cols = kind === "grid" ? 3 : 8;
    const rows = kind === "grid" ? 4 : 12;
    const cw = W / cols, ch = H / rows;
    const dmax = Math.hypot(W / 2, H / 2);
    const cells = [];
    for (let r = 0; r < rows; r++)
      for (let c = 0; c < cols; c++) {
        const x = c * cw, y = r * ch;
        const d = Math.hypot(x + cw / 2 - W / 2, y + ch / 2 - H / 2) / dmax;
        const kin = p3out(clamp((u - d * 0.25) / 0.12));
        const kout = p3in(clamp((u - 0.42 - d * 0.25) / 0.12));
        const s = kin * (1 - kout);
        if (s <= 0.001) continue;
        cells.push(
          <div key={`${r}-${c}`} style={{ position: "absolute", left: x, top: y, width: cw + 1, height: ch + 1, background: pal[(r * 3 + c) % pal.length],
            opacity: kind === "grid" ? 1 : 0.92, transform: `scale(${(s * 1.02).toFixed(3)})` }} />,
        );
      }
    return <AbsoluteFill style={{ pointerEvents: "none" }}>{cells}</AbsoluteFill>;
  }
  const { n, stg, d } = cfg(kind);
  const vertical = kind === "vblinds";
  const blinds = kind.startsWith("blinds") || vertical;
  const items = Array.from({ length: n }).map((_, i) => {
    const kin = p3io(clamp((u - i * stg) / d));
    const kout = p3io(clamp((u - sw - 0.06 - i * stg) / d));
    const off = -(1 - kin) + kout; // -1 = 左/上 画外，0 = 盖住，1 = 右/下 画外
    if (blinds) {
      const style: React.CSSProperties = vertical
        ? { left: (i * W) / n, top: off * H, width: W / n + 1, height: H }
        : { left: off * W, top: (i * H) / n, width: W, height: H / n + 1 };
      return <div key={i} style={{ position: "absolute", background: pal[i % 2 ? 1 : 0], ...style }} />;
    }
    return <div key={i} style={{ position: "absolute", left: off * W, top: 0, width: W, height: H, background: pal[i % pal.length] }} />;
  });
  return <AbsoluteFill style={{ pointerEvents: "none" }}>{items}</AbsoluteFill>;
};

/* ================================================================ Block 新进出场 */
export type FxOut = { tx?: number; ty?: number; sc?: number; sx?: number; ox?: number; rot?: number; op?: number; clip?: string; filter?: string; over?: React.ReactNode };

/** 从中心向 θ（0 = 12 点，顺时针）方向的射线和画面边框的交点 */
const edgePt = (th: number, cx: number, cy: number) => {
  const dx = Math.sin(th), dy = -Math.cos(th);
  const tx = dx > 0 ? (W - cx) / dx : dx < 0 ? -cx / dx : Infinity;
  const ty = dy > 0 ? (H - cy) / dy : dy < 0 ? -cy / dy : Infinity;
  const k = Math.min(tx, ty);
  return [cx + dx * k, cy + dy * k];
};

export const enterFx = (name: string, ki: number): FxOut | null => {
  const cx = W / 2, cy = H / 2;
  switch (name) {
    case "clock": {
      if (ki >= 1) return {};
      const th = ki * Math.PI * 2;
      const corners: [number, number, number][] = [
        [Math.atan2(W - cx, cy), W, 0],
        [Math.PI - Math.atan2(W - cx, H - cy), W, H],
        [Math.PI + Math.atan2(cx, H - cy), 0, H],
        [2 * Math.PI - Math.atan2(cx, cy), 0, 0],
      ];
      const pts = [`${cx}px ${cy}px`, `${cx}px 0px`];
      for (const [a, x, y] of corners) if (a < th) pts.push(`${x}px ${y}px`);
      const [ex, ey] = edgePt(th, cx, cy);
      pts.push(`${ex.toFixed(1)}px ${ey.toFixed(1)}px`);
      return { clip: `polygon(${pts.join(", ")})` };
    }
    case "diamond": {
      if (ki >= 1) return {};
      const r = E.outQuad(ki) * (W / 2 + H / 2) * 1.02;
      return { clip: `polygon(${cx}px ${cy - r}px, ${cx + r}px ${cy}px, ${cx}px ${cy + r}px, ${cx - r}px ${cy}px)` };
    }
    case "squeeze":
      return { sx: Math.max(0.001, p3io(ki)), ox: W };
    case "blurIn": {
      // din 0.9：前 0.2/0.9 糊着出现，后面慢慢清楚
      const a = clamp(ki / 0.22);
      const r = E.outQuad(clamp((ki - 0.22) / 0.78));
      return { op: a, sc: lerp(0.92, 1, r), filter: r < 1 ? `blur(${(30 * (1 - r)).toFixed(2)}px)` : undefined };
    }
    case "zoomIn2": {
      const k = p3out(ki);
      return { sc: lerp(0.5, 1, k), op: Math.min(1, ki * 2.5), filter: k < 1 ? `blur(${(8 * (1 - k)).toFixed(2)}px)` : undefined };
    }
    // 11.29 第三批：溶解四式的进场
    case "blurCross": {
      // 模糊交叉：din 0.5，比上一段出场晚 0.1 秒进；模糊 10→0、0.97→1、淡入（inOut）
      const k = p3io(ki);
      return { op: k, sc: lerp(0.97, 1, k), filter: k < 1 ? `blur(${(10 * (1 - k)).toFixed(2)}px)` : undefined };
    }
    case "focusIn":
      // 对焦拉的进场：上一段开始虚化 0.25 秒后，0.3 秒清楚地淡入
      return { op: p3out(ki) };
    // 11.30 第四批 D6 弹性推挤：新的一页带 10° 歪斜从右边弹进来（din 0.9，back.out 1.5），上一页用 exit="pushOut"（dout 0.45）同一时刻被推走
    case "pushIn": {
      const k = E.outBack(ki, 1.5);
      return { tx: (1 - k) * W, rot: 10 * (1 - Math.min(1, k)), op: clamp(ki * 5) };
    }
  }
  return null;
};

const noise = (x: number) => {
  const i = Math.floor(x);
  const f = x - i;
  const s = f * f * (3 - 2 * f);
  return lerp(rnd(i * 1.7 + 11), rnd((i + 1) * 1.7 + 11), s) * 2 - 1;
};

export const exitFx = (name: string, ko: number): FxOut | null => {
  switch (name) {
    case "diagonal": {
      const k = p3io(ko);
      const P = (a: [number, number], b: [number, number]) => `${lerp(a[0], b[0], k).toFixed(1)}px ${lerp(a[1], b[1], k).toFixed(1)}px`;
      return { clip: `polygon(${P([0, 0], [0.6 * W, 0])}, ${P([W, 0], [W, 0])}, ${P([W, H], [W, 0.4 * H])}, ${P([0, H], [0.6 * W, 0])})`, op: ko > 0.98 ? 0 : 1 };
    }
    case "squeeze":
      return { sx: Math.max(0.001, 1 - p3io(ko)), ox: 0 };
    case "pushOut": {
      // 被推走：dout 取进场 din 的一半（0.45），所以“先被撞走、新的再落稳”
      const k = p3out(ko);
      return { tx: -k * W, rot: -6 * k };
    }
    case "blurOut": {
      const kb = inQuad(clamp(ko / 0.83)); // power1.in 近似
      return { filter: `blur(${(30 * kb).toFixed(2)}px)`, sc: lerp(1, 1.08, kb), op: 1 - clamp((ko - 0.5) / 0.5) };
    }
    case "zoomThru": {
      const k = p3in(ko);
      return { sc: lerp(1, 2.5, k), op: 1 - k, filter: `blur(${(8 * k).toFixed(2)}px)` };
    }
    case "gravity": {
      const k = p3in(ko);
      return { ty: k * (H + 200), rot: k * 4 };
    }
    // 11.29 第三批：溶解四式 / 光效的出场
    case "blurCross": {
      // 模糊交叉：dout 0.5，模糊 0→10、1→1.03、淡出（inOut）
      const k = p3io(ko);
      return { op: 1 - k, sc: lerp(1, 1.03, k), filter: `blur(${(10 * k).toFixed(2)}px)` };
    }
    case "focusPull": {
      // 对焦拉：dout 0.55，0.5 秒慢慢虚到 15px（power1.in），从 0.25 秒起 0.3 秒淡出；下一段 enter="focusIn" 晚 0.25 秒进
      const kb = inQuad(clamp(ko / 0.9));
      return { filter: `blur(${(15 * kb).toFixed(2)}px)`, op: 1 - inQuad(clamp((ko - 0.45) / 0.55)) };
    }
    case "overexpose": {
      // 过曝烧白：dout 0.55，亮度 1→1.5（前 0.2 秒）→3（再 0.2 秒），放大到 1.06；配 Curtain kind="whiteout" 同一时刻开始
      const b = ko < 0.36 ? lerp(1, 1.5, inQuad(ko / 0.36)) : lerp(1.5, 3, p3in(clamp((ko - 0.36) / 0.36)));
      return { filter: `brightness(${b.toFixed(3)})`, sc: lerp(1, 1.06, ko), op: ko > 0.98 ? 0 : 1 };
    }
    case "burn": {
      if (ko <= 0) return {};
      const k = inQuad(ko); // 火越烧越快
      const R = k * Math.hypot(W, H) * 1.12;
      const cx = W + 30, cy = H + 30;
      const pts: string[] = [];
      const edge: string[] = [];
      const steps = 72;
      for (let i = 0; i <= steps; i++) {
        const th = Math.PI * 0.92 + (i / steps) * Math.PI * 0.66; // 从左偏下扫到上偏右
        const r = R * (1 + 0.08 * noise(i * 0.55 + ko * 3) + 0.04 * noise(i * 1.9 + 7));
        const x = cx + Math.cos(th) * r, y = cy + Math.sin(th) * r;
        pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
        edge.push(`${x.toFixed(1)},${y.toFixed(1)}`);
      }
      const hole = `M${cx + 2000} ${cy + 2000} L${pts.join(" L")} Z`;
      const clip = `path(evenodd, "M-50 -50 H${W + 50} V${H + 50} H-50 Z ${hole}")`;
      const d = "M" + edge.join(" L");
      const over = (
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", pointerEvents: "none" }}>
          <defs>
            <filter id="burnSoft" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="7" /></filter>
            <filter id="burnGlow" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="2.2" /></filter>
          </defs>
          <path d={d} fill="none" stroke="#2B1A10" strokeWidth={46} strokeOpacity={0.85} filter="url(#burnSoft)" />
          <path d={d} fill="none" stroke="#6B3A1A" strokeWidth={18} strokeOpacity={0.9} filter="url(#burnGlow)" />
          <path d={d} fill="none" stroke="#FF8A2A" strokeWidth={5} strokeOpacity={0.95} filter="url(#burnGlow)" />
        </svg>
      );
      return { clip, over };
    }
  }
  return null;
};
