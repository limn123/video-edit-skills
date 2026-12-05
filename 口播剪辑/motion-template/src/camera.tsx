// 镜头积木（2026-11-29 学 OpenMontage 动效包后自己重写的，只借思路和参数，代码是自己的）
//   TourCanvas 巡游画布：几站预先摆在一张大的米白网格画布上，镜头平移 / 斜移到站，到站再弹出这一站的说明；
//                        镜头边走边画一条引导线，非当前站轻微虚化变淡（景深），全程带极轻的呼吸漂移。
//                        用来替掉“一段一段换卡片 / 清单逐条翻入”，几个要点像在同一张图上一路讲过去。
//   FocusZoom 定点推近：画面里不在正中的某个点（户型图的某个房间、地图上的某个位置），推近后正好落到指定点（默认讲解区中心），
//                        一路走直线；可选推完再拉回。照片 / 实拍截图加 cover，保证推的过程中不露边。
// 参数来源（读的公开 GSAP 源码里的数，换成我们的缓动函数）：
//   镜头移动 0.7–1.2 s，缓动 inOut 三次方（power3.inOut）；<0.8 s 像瞬移，>2.5 s 拖；到站后至少停 1 s 让人看清
//   推近倍率：1.05–1.15 轻强调，1.15–1.3 聚焦区域，1.5–2.5 主体占满；目标推完别超过画面 88%（headroom）
//   到站揭示：原规则镜头走到 90% 时开始，0.4–0.8 s，轻回弹（back.out 1.2–1.6），起始缩放 0.85–0.95；我们提前到 55%（见下面）
//   漂移：X 2–8 px、Y 1–4 px，Y 频率是 X 的 1.3 倍（李萨如，不机械），整段 1–3 个周期
//   景深：非当前层模糊 4–8 px、透明度 0.55（不低于 0.35，太暗像被删了）；交出画面前要回到清楚
import React from "react";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C, H, W } from "./engine/theme";

export type Pt = { x: number; y: number };

/** 讲解区中心（竖版：标题下面到字幕上面、避开右上圆环）。巡游的每一站落在这里 */
export const VIEW: Pt = { x: 540, y: 960 };

/* ---------------------------------------------------------------- 巡游画布 */

export type Stop = {
  at: number; // 镜头到站（停稳）的秒：对齐说到这一站的那个字
  x: number; // 这一站在大画布上的中心（世界坐标，像素；画布可以远大于 1080×1920）
  y: number;
  s?: number; // 到站时的镜头倍率，默认 1
  move?: number; // 从上一站移过来的用时，默认 0.85 s（0.7–1.2）
  line?: boolean; // 从上一站画一条引导线过来，默认 true
  /** 这一站的内容（以站点中心为原点）。k = 到站揭示进度（已缓动，0→1，可略过冲），f = 景深焦点（1 当前站，0 不是） */
  node?: (k: number, f: number) => React.ReactNode;
};

type Cam = { x: number; y: number; s: number };

const DEF_MOVE = 0.85;
const moveOf = (s: Stop) => s.move ?? DEF_MOVE;

/** 第 i 站的镜头移动窗口 [a, b]（b = 到站） */
const win = (stops: Stop[], i: number): [number, number] => [stops[i].at - moveOf(stops[i]), stops[i].at];

/** t 时刻镜头在看哪（世界坐标）+ 倍率。远距离移动时中途轻微拉远再推回（像在地图上飞过去），dip ≤ 0.12 */
export const camAt = (t: number, stops: Stop[]): Cam => {
  const c0 = { x: stops[0].x, y: stops[0].y, s: stops[0].s ?? 1 };
  let cam = c0;
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = win(stops, i);
    if (t < a) break;
    const p = stops[i - 1];
    const n = stops[i];
    const s0 = p.s ?? 1;
    const s1 = n.s ?? 1;
    if (t >= b) {
      cam = { x: n.x, y: n.y, s: s1 };
      continue;
    }
    const k = E.inOutCubic(invLerp(a, b, t));
    const dist = Math.hypot(n.x - p.x, n.y - p.y);
    const dip = clamp(dist / 9000, 0, 0.12);
    cam = { x: lerp(p.x, n.x, k), y: lerp(p.y, n.y, k), s: lerp(s0, s1, k) * (1 - dip * Math.sin(Math.PI * k)) };
    break;
  }
  return cam;
};

/** 第 i 站的景深焦点 0–1：镜头离开上一站时它淡出焦点，到这一站时它进焦点 */
const focusOf = (t: number, stops: Stop[], i: number) => {
  const inK = i === 0 ? 1 : E.inOutCubic(invLerp(win(stops, i)[0], win(stops, i)[1], t));
  // 下一站没有内容（只是镜头拉远看全图）时，这一站不失焦
  const nx = i + 1 < stops.length ? stops[i + 1] : null;
  const outK = nx && nx.node ? E.inOutCubic(invLerp(win(stops, i + 1)[0], win(stops, i + 1)[1], t)) : 0;
  // 总览：镜头走向无内容的那一站时，前面所有站重新清楚
  let ov = 0;
  for (let j = 1; j < stops.length; j++) {
    if (stops[j].node) continue;
    let k = E.inOutCubic(invLerp(win(stops, j)[0], win(stops, j)[1], t));
    if (j + 1 < stops.length) k *= 1 - E.inOutCubic(invLerp(win(stops, j + 1)[0], win(stops, j + 1)[1], t));
    ov = Math.max(ov, k);
  }
  return Math.max(clamp(inK - outK), i < stops.length ? ov * (t >= stops[i].at - moveOf(stops[i]) ? 1 : 0) : 0);
};

/** 极轻的呼吸漂移（X 主频，Y 是 1.3 倍频） */
export const drift = (t: number, from: number, out: number, ampX = 5, ampY = 2.5, cycles = 2) => {
  const u = (t - from) / Math.max(0.001, out - from);
  return { dx: Math.sin(u * Math.PI * 2 * cycles) * ampX, dy: Math.sin(u * Math.PI * 2 * cycles * 1.3) * ampY };
};

/** 背景视差：把这个值传给 <Backdrop extra={…}>，背景网格 / 河道 / 等高线跟着镜头横移（前景的 1/8） */
export const tourBgShift = (t: number, stops: Stop[]) => {
  const c = camAt(t, stops);
  return ((c.x - stops[0].x) * c.s) / 8;
};

/** 引导线：上一站 → 这一站的一条缓弯虚线，镜头走到哪画到哪；线头是一个实心小点 */
const GuideLine: React.FC<{ a: Pt; b: Pt; p: number; i: number; color: string; inset: number }> = ({ a, b, p, i, color, inset }) => {
  if (p <= 0) return null;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  const L = Math.hypot(dx, dy) || 1;
  // 起止点从站点中心往里收 inset，别压在内容上
  const ax = a.x + (dx / L) * inset;
  const ay = a.y + (dy / L) * inset;
  const bx = b.x - (dx / L) * inset;
  const by = b.y - (dy / L) * inset;
  const bend = (i % 2 ? 1 : -1) * 0.14 * L; // 左右交替弯一点，像手画
  const cx = (ax + bx) / 2 + (-dy / L) * bend;
  const cy = (ay + by) / 2 + (dx / L) * bend;
  const d = `M${ax.toFixed(1)} ${ay.toFixed(1)} Q${cx.toFixed(1)} ${cy.toFixed(1)} ${bx.toFixed(1)} ${by.toFixed(1)}`;
  // 线头位置（二次贝塞尔）
  const u = p;
  const hx = (1 - u) * (1 - u) * ax + 2 * (1 - u) * u * cx + u * u * bx;
  const hy = (1 - u) * (1 - u) * ay + 2 * (1 - u) * u * cy + u * u * by;
  const id = `tourLine${i}`;
  return (
    <svg width={1} height={1} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <defs>
        <mask id={id} maskUnits="userSpaceOnUse" x={-20000} y={-20000} width={40000} height={40000}>
          <path d={d} fill="none" stroke="#fff" strokeWidth={14} strokeLinecap="round" pathLength={1} strokeDasharray={`${p} 2`} />
        </mask>
      </defs>
      <path d={d} fill="none" stroke={color} strokeOpacity={0.5} strokeWidth={4} strokeLinecap="round" strokeDasharray="16 14" mask={`url(#${id})`} />
      {p < 0.999 && <circle cx={hx} cy={hy} r={7} fill={color} fillOpacity={0.75} />}
    </svg>
  );
};

/**
 * 巡游画布。放在 B-roll 舞台里（Backdrop 之上），只在 [from, out] 显示。
 * stops 的坐标是世界坐标：第 0 站开场就在讲解区中心，后面每站在 at 秒停稳到讲解区中心。
 * children 也按世界坐标摆（不参与景深），适合放连接各站的大插画、底图。
 */
export const TourCanvas: React.FC<{
  t: number;
  from: number;
  out?: number;
  stops: Stop[];
  view?: Pt;
  color?: string; // 引导线颜色
  lineInset?: number; // 引导线离站点中心多远开始画，默认 300
  dof?: number; // 非当前站模糊像素，默认 5；0 = 不做景深
  dim?: number; // 非当前站透明度，默认 0.55
  driftAmp?: [number, number];
  children?: React.ReactNode;
}> = ({ t, from, out = Infinity, stops, view = VIEW, color = C.text, lineInset = 300, dof = 5, dim = 0.55, driftAmp = [5, 2.5], children }) => {
  if (t < from - 0.01 || t > out + 0.4) return null;
  const aIn = E.outCubic(clamp(invLerp(from, from + 0.35, t)));
  const aOut = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.35, t))) : 0;
  const cam = camAt(t, stops);
  const end = Number.isFinite(out) ? out : stops[stops.length - 1].at + 3;
  const { dx, dy } = drift(t, from, end, driftAmp[0], driftAmp[1]);
  const tx = view.x - cam.s * cam.x + dx;
  const ty = view.y - cam.s * cam.y + dy;
  return (
    <div style={{ position: "absolute", inset: 0, overflow: "hidden", opacity: aIn * (1 - aOut) }}>
      <div style={{ position: "absolute", left: 0, top: 0, transformOrigin: "0 0", transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${cam.s.toFixed(4)})` }}>
        {children}
        {stops.map((s, i) => {
          if (i === 0 || s.line === false) return null;
          const [a, b] = win(stops, i);
          // 线比镜头早一点出发、早一点到，镜头像是跟着线走
          const p = E.inOutCubic(invLerp(a - 0.12, b - 0.08, t));
          return <GuideLine key={`l${i}`} a={stops[i - 1]} b={s} p={p} i={i} color={color} inset={lineInset} />;
        })}
        {stops.map((s, i) => {
          if (!s.node) return null;
          // 到站揭示：镜头走到约 55% 时开始、0.6 s，内容边滑进画面边出现、到站时基本立住（原规则是 90% 才出，
          // 但站距 1000+ 时中途会空 0.3–0.4 s 只剩引导线，11.29 样片里看着断了，所以提前）；轻回弹
          const st = i === 0 ? from + 0.15 : s.at - moveOf(s) * 0.45;
          const raw = clamp(invLerp(st, st + 0.6, t));
          const k = raw <= 0 ? 0 : E.outBack(raw, 1.4);
          const f = focusOf(t, stops, i);
          const blur = dof * (1 - f);
          return (
            <div
              key={`n${i}`}
              style={{
                position: "absolute",
                left: s.x,
                top: s.y,
                transform: "translate(-50%, -50%)",
                opacity: lerp(dim, 1, f),
                filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined,
              }}
            >
              {s.node(k, f)}
            </div>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- 定点推近 */

/**
 * 推近的变换（纯函数，探盘时间线也能照抄这套数）：
 * 以左上角为变换原点，屏幕坐标 = S·p + T。要让目标点 p 在推完时落到 dest：T_end = dest − s·p。
 * S 和 T 用同一个进度 k 走，目标点在屏幕上沿直线从 p 走到 dest。
 * cover = true 时把 T 卡在不露边的范围里（照片 / 实拍截图用）。
 */
export const targetZoom = (k: number, p: Pt, s: number, dest: Pt, cover = false, w = W, h = H) => {
  const S = 1 + (s - 1) * k;
  let tx = k * (dest.x - s * p.x);
  let ty = k * (dest.y - s * p.y);
  if (cover) {
    tx = clamp(tx, w * (1 - S), 0);
    ty = clamp(ty, h * (1 - S), 0);
  }
  return { S, tx, ty };
};

/** 倍率上限：目标推完后不超过画面（讲解区）的 88% */
export const fitScale = (want: number, size: { w: number; h: number }, box = { w: 940, h: 1080 }) =>
  Math.min(want, (0.88 * box.w) / size.w, (0.88 * box.h) / size.h);

/**
 * 定点推近：children 按正常屏幕坐标摆，at 秒开始推，推到 target 点落在 dest（默认讲解区中心）。
 * back 给了就在 back 秒开始拉回原样（pull back）；不给就停在推近状态。
 * tag：推稳以后才出现的小标注（以 dest 为原点），dur 后 0.1 s 开始、0.4 s 淡入上浮。
 */
export const FocusZoom: React.FC<{
  t: number;
  at: number;
  target: Pt;
  s: number;
  dur?: number; // 推近用时，默认 1.2 s（1.0–2.0）
  dest?: Pt;
  back?: number;
  backDur?: number;
  cover?: boolean;
  size?: { w: number; h: number }; // 目标的大小，给了就按 88% 自动压倍率
  tag?: React.ReactNode;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ t, at, target, s, dur = 1.2, dest = VIEW, back, backDur = 0.9, cover = false, size, tag, style, children }) => {
  const sc = size ? fitScale(s, size) : s;
  const kin = E.inOutCubic(invLerp(at, at + dur, t));
  const kback = back != null ? E.inOutCubic(invLerp(back, back + backDur, t)) : 0;
  const k = kin * (1 - kback);
  const { S, tx, ty } = targetZoom(k, target, sc, dest, cover);
  const tagK = E.outCubic(clamp(invLerp(at + dur + 0.1, at + dur + 0.5, t))) * (1 - kback);
  return (
    <>
      <div style={{ position: "absolute", inset: 0, overflow: "hidden", ...style }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: W, height: H, transformOrigin: "0 0", transform: `translate(${tx.toFixed(2)}px, ${ty.toFixed(2)}px) scale(${S.toFixed(4)})` }}>
          {children}
        </div>
      </div>
      {tag && tagK > 0.001 && (
        <div style={{ position: "absolute", left: dest.x, top: dest.y, opacity: tagK, transform: `translate(-50%, ${(1 - tagK) * 14}px)` }}>{tag}</div>
      )}
    </>
  );
};
