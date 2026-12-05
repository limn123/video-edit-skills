// 手画线条 + 地图（2026-11-29 第三批，学 OpenMontage 的 svg-path-draw 和 motion-graphics/maps，代码自己写）
//
// DrawPath 手画线条：一条或几条线一笔笔画出来（路线、箭头、圈重点、连线）。
//   每段 0.3–0.8 秒、power2.out（笔收尾时慢下来；**不用回弹**——笔不会弹）；几段接着画时，下一段在上一段画到 70–80% 时就起笔，
//   看起来是一口气画下来的；线头圆角；要箭头就在画完时长出箭头（0.15 秒）。
//   wobble = 手抖（0–3px），让线不像尺子画的。
// MapScene 地图：底图二选一——
//   img：用户给的地图截图（高德 / 百度 / 卫星图，放 public/clips/），右下角自动带“地图：xx”署名（原规则：真实底图一定要署名）；
//   schematic：米白示意图，河道 / 主路自己用几条折线画（坐标 = 画布像素），和 B-roll 背景同一套颜色。
//   上面叠：落针（掉下来 + 一圈波纹）、路线（描出 + 一个小点 / 小车沿线走）、区块（描边画出 + 色块填上）、标签（离开图形和别的标签，别压线）、推近（camera）。
//   原规则的硬要求：每个动的东西都要为信息服务——**不加装饰光斑、飘的粒子、镜头光晕**；标签不压别的标签和边线；距离和地名只写核实过的。
// 不在渲染时联网取地图瓦片（结果会变、渲染要可重复）：要真实底图就先截图存成文件。
import React from "react";
import { Img, staticFile } from "remotion";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C, H, W } from "./engine/theme";
import { SANS, SONG } from "./engine/fonts";
import { targetZoom, Pt } from "./camera";
import { rnd } from "./kit";

type P2 = [number, number];

/** 折线 → 带手抖的平滑路径（Catmull-Rom 转贝塞尔） */
export const smoothPath = (pts: P2[], wobble = 0, seed = 1) => {
  const q = pts.map(([x, y], i) => [x + (rnd(seed + i * 3.1) - 0.5) * wobble * 2, y + (rnd(seed + i * 7.7) - 0.5) * wobble * 2] as P2);
  if (q.length < 3) return `M${q[0][0]} ${q[0][1]} L${q[q.length - 1][0]} ${q[q.length - 1][1]}`;
  let d = `M${q[0][0].toFixed(1)} ${q[0][1].toFixed(1)}`;
  for (let i = 0; i < q.length - 1; i++) {
    const p0 = q[Math.max(0, i - 1)], p1 = q[i], p2 = q[i + 1], p3 = q[Math.min(q.length - 1, i + 2)];
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
};

/** 沿折线走到 k（0–1）的位置和方向（按长度均匀） */
export const alongPts = (pts: P2[], k: number) => {
  const L: number[] = [0];
  for (let i = 1; i < pts.length; i++) L.push(L[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
  const target = clamp(k) * L[L.length - 1];
  let i = 1;
  while (i < L.length - 1 && L[i] < target) i++;
  const u = (target - L[i - 1]) / Math.max(1e-6, L[i] - L[i - 1]);
  const [ax, ay] = pts[i - 1], [bx, by] = pts[i];
  return { x: lerp(ax, bx, u), y: lerp(ay, by, u), ang: Math.atan2(by - ay, bx - ax) };
};

export type Stroke = { at?: number; pts: P2[]; dur?: number; color?: string; w?: number; dashed?: boolean; arrow?: boolean; wobble?: number };

/** 一组线依次画出；at 不给就接在上一段画到 75% 的时候 */
export const DrawPath: React.FC<{ t: number; strokes: Stroke[]; out?: number; style?: React.CSSProperties }> = ({ t, strokes, out = Infinity, style }) => {
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.3, t))) : 0;
  let prevStart = -1, prevDur = 0;
  return (
    <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible", opacity: 1 - q, ...style }}>
      {strokes.map((s, i) => {
        const dur = s.dur ?? 0.55;
        const at = s.at ?? prevStart + prevDur * 0.75;
        prevStart = at;
        prevDur = dur;
        const k = E.outQuad(clamp(invLerp(at, at + dur, t)));
        if (k <= 0) return null;
        const c = s.color || C.orange;
        const w = s.w ?? 7;
        const d = smoothPath(s.pts, s.wobble ?? 1.5, i + 1);
        const id = `dp${i}`;
        const n = s.pts.length;
        const end = s.pts[n - 1], pre = s.pts[n - 2] || s.pts[0];
        const ang = Math.atan2(end[1] - pre[1], end[0] - pre[0]);
        const ak = E.outCubic(clamp(invLerp(at + dur * 0.92, at + dur * 0.92 + 0.15, t)));
        return (
          <g key={i}>
            {s.dashed ? (
              <>
                <defs>
                  <mask id={id} maskUnits="userSpaceOnUse" x={-W} y={-H} width={W * 3} height={H * 3}>
                    <path d={d} fill="none" stroke="#fff" strokeWidth={w * 3} strokeLinecap="round" pathLength={1} strokeDasharray={`${k} 2`} />
                  </mask>
                </defs>
                <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeDasharray={`${w * 2.4} ${w * 2}`} mask={`url(#${id})`} />
              </>
            ) : (
              <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={`${k} 2`} />
            )}
            {s.arrow && ak > 0 && (
              <path d={`M${-w * 3.2} ${-w * 2.2} L0 0 L${-w * 3.2} ${w * 2.2}`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
                transform={`translate(${end[0]} ${end[1]}) rotate(${(ang * 180) / Math.PI}) scale(${ak})`} />
            )}
          </g>
        );
      })}
    </svg>
  );
};

/* ---------------------------------------------------------------- 地图 */
export type MapPin = { at: number; x: number; y: number; label?: string; sub?: string; color?: string; side?: "r" | "l" | "t" | "b"; big?: boolean };
export type MapRoute = { at: number; dur?: number; pts: P2[]; color?: string; dashed?: boolean; flyer?: "dot" | "car" | false; label?: string; labelAt?: P2 };
export type MapRegion = { at: number; pts: P2[]; color?: string; label?: string; labelAt?: P2 };
export type MapSchem = { river?: P2[][]; roads?: P2[][]; mainRoads?: P2[][]; names?: [string, number, number][] }; // names: [字, x, y] 底图上的淡色地名

const Pin: React.FC<{ t: number; p: MapPin }> = ({ t, p }) => {
  const raw = clamp((t - p.at) / 0.45);
  if (raw <= 0) return null;
  const drop = E.outBack(raw, 1.6);
  const c = p.color || C.red;
  const ring = ((t - p.at - 0.35) % 1.6 + 1.6) % 1.6 / 1.6; // 落地后每 1.6 秒一圈波纹
  const r = p.big ? 30 : 22;
  const lk = E.outCubic(clamp((t - p.at - 0.3) / 0.4));
  const side = p.side || "r";
  const lx = side === "r" ? r + 18 : side === "l" ? -r - 18 : 0;
  const ly = side === "t" ? -r * 3.4 : side === "b" ? r * 1.4 : -r * 1.6;
  return (
    <div style={{ position: "absolute", left: p.x, top: p.y, width: 0, height: 0 }}>
      {t > p.at + 0.35 && (
        <div style={{ position: "absolute", left: -r * 2 * (0.4 + ring), top: -r * 0.7 * (0.4 + ring), width: r * 4 * (0.4 + ring), height: r * 1.4 * (0.4 + ring), borderRadius: "50%",
          border: `3px solid ${c}`, opacity: 0.6 * (1 - ring) }} />
      )}
      <svg width={r * 2} height={r * 2.8} viewBox="0 0 40 56" style={{ position: "absolute", left: -r, top: -r * 2.8 + (1 - drop) * -120, opacity: Math.min(1, raw * 3), overflow: "visible" }}>
        <path d="M20 55 C20 55 2 33 2 20 A18 18 0 0 1 38 20 C38 33 20 55 20 55 Z" fill={c} stroke="#fff" strokeWidth={3} />
        <circle cx={20} cy={20} r={7} fill="#fff" />
      </svg>
      {p.label && (
        <div style={{ position: "absolute", left: lx, top: ly, transform: side === "l" ? "translateX(-100%)" : side === "t" || side === "b" ? "translateX(-50%)" : undefined,
          whiteSpace: "nowrap", opacity: lk, textAlign: side === "l" ? "right" : side === "r" ? "left" : "center" }}>
          <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: p.big ? 56 : 44, color: C.text, textShadow: `0 0 8px ${C.bg}, 0 0 4px ${C.bg}` }}>{p.label}</div>
          {p.sub && <div style={{ fontFamily: SANS, fontSize: p.big ? 34 : 30, color: C.sub, textShadow: `0 0 6px ${C.bg}` }}>{p.sub}</div>}
        </div>
      )}
    </div>
  );
};

export const MapScene: React.FC<{
  t: number;
  at: number;
  out?: number;
  img?: string; // public 里的地图截图
  credit?: string; // 截图来源，例如“高德地图”
  box?: { x: number; y: number; w: number; h: number }; // 地图在画面里的框（默认讲解区）
  schematic?: MapSchem;
  pins?: MapPin[];
  routes?: MapRoute[];
  regions?: MapRegion[];
  cam?: { at: number; x: number; y: number; s: number; dur?: number; back?: number }; // 推近到地图上的某点（画布坐标）
}> = ({ t, at, out = Infinity, img, credit, box = { x: 60, y: 440, w: 960, h: 980 }, schematic, pins = [], routes = [], regions = [], cam }) => {
  if (t < at - 0.01 || t > out + 0.4) return null;
  const a = E.outCubic(clamp(invLerp(at, at + 0.5, t))) * (1 - (Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.35, t))) : 0));
  let tr = "";
  if (cam) {
    const k = E.inOutCubic(clamp(invLerp(cam.at, cam.at + (cam.dur ?? 1.2), t))) * (1 - (cam.back != null ? E.inOutCubic(clamp(invLerp(cam.back, cam.back + 0.9, t))) : 0));
    const z = targetZoom(k, { x: cam.x, y: cam.y }, cam.s, { x: box.x + box.w / 2, y: box.y + box.h / 2 } as Pt);
    tr = `translate(${z.tx.toFixed(2)}px, ${z.ty.toFixed(2)}px) scale(${z.S.toFixed(4)})`;
  }
  const kB = E.outCubic(clamp(invLerp(at, at + 0.8, t)));
  return (
    <div style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, overflow: "hidden", borderRadius: 18, opacity: a,
      boxShadow: "0 18px 40px rgba(70,50,20,0.18), 0 0 0 2px rgba(24,61,51,0.08)", background: "#F8F4EC" }}>
      <div style={{ position: "absolute", left: -box.x, top: -box.y, width: W, height: H, transformOrigin: "0 0", transform: tr }}>
        {img && <Img src={staticFile(img)} style={{ position: "absolute", left: box.x, top: box.y, width: box.w, height: box.h, objectFit: "cover" }} />}
        {schematic && (
          <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0 }}>
            {(schematic.river || []).map((r, i) => (
              <g key={`r${i}`} opacity={kB}>
                <path d={smoothPath(r, 0)} fill="none" stroke="#CFE3DA" strokeWidth={70} strokeLinecap="round" />
                <path d={smoothPath(r, 0)} fill="none" stroke="rgba(42,140,95,0.25)" strokeWidth={2} strokeDasharray="14 12" />
              </g>
            ))}
            {(schematic.roads || []).map((r, i) => <path key={`d${i}`} d={smoothPath(r, 0)} fill="none" stroke="#E4DBCB" strokeWidth={10} strokeLinecap="round" opacity={kB} />)}
            {(schematic.mainRoads || []).map((r, i) => (
              <g key={`m${i}`} opacity={kB}>
                <path d={smoothPath(r, 0)} fill="none" stroke="#D9CBB2" strokeWidth={22} strokeLinecap="round" />
                <path d={smoothPath(r, 0)} fill="none" stroke="#FFFDF8" strokeWidth={14} strokeLinecap="round" />
              </g>
            ))}
            {(schematic.names || []).map(([s, x, y], i) => (
              <text key={`n${i}`} x={x} y={y} fontFamily={SANS} fontSize={30} fill={C.muted} opacity={kB} textAnchor="middle">{s}</text>
            ))}
          </svg>
        )}
        <svg width={W} height={H} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
          {regions.map((r, i) => {
            const k1 = E.outQuad(clamp(invLerp(r.at, r.at + 0.7, t)));
            const k2 = E.outCubic(clamp(invLerp(r.at + 0.5, r.at + 0.9, t)));
            if (k1 <= 0) return null;
            const d = smoothPath([...r.pts, r.pts[0]], 1.2, 40 + i);
            const c = r.color || C.orange;
            return (
              <g key={i}>
                <path d={d} fill={c} fillOpacity={0.22 * k2} stroke="none" />
                <path d={d} fill="none" stroke={c} strokeWidth={5} strokeLinejoin="round" pathLength={1} strokeDasharray={`${k1} 2`} />
              </g>
            );
          })}
        </svg>
        <DrawPath t={t} strokes={routes.map((r) => ({ at: r.at, pts: r.pts, dur: r.dur ?? 1.2, color: r.color || C.red, dashed: r.dashed, w: 8, wobble: 0.6 }))} />
        {routes.map((r, i) => {
          if (r.flyer === false) return null;
          const k = E.outQuad(clamp(invLerp(r.at, r.at + (r.dur ?? 1.2), t)));
          if (k <= 0 || k >= 1) return null;
          const p = alongPts(r.pts, k);
          return r.flyer === "car" ? (
            <svg key={i} width={56} height={30} viewBox="0 0 56 30" style={{ position: "absolute", left: p.x - 28, top: p.y - 15, transform: `rotate(${(p.ang * 180) / Math.PI}deg)` }}>
              <rect x={4} y={6} width={48} height={18} rx={7} fill={r.color || C.red} stroke="#fff" strokeWidth={3} />
            </svg>
          ) : (
            <div key={i} style={{ position: "absolute", left: p.x - 12, top: p.y - 12, width: 24, height: 24, borderRadius: 12, background: "#fff", border: `6px solid ${r.color || C.red}` }} />
          );
        })}
        {routes.map((r, i) => {
          if (!r.label) return null;
          const k = E.outCubic(clamp(invLerp(r.at + (r.dur ?? 1.2), r.at + (r.dur ?? 1.2) + 0.4, t)));
          if (k <= 0) return null;
          const lp = r.labelAt || (() => { const m = alongPts(r.pts, 0.5); return [m.x + 30, m.y - 40] as P2; })();
          return (
            <div key={`rl${i}`} style={{ position: "absolute", left: lp[0], top: lp[1], opacity: k, transform: `translateY(${(1 - k) * 10}px)`, whiteSpace: "nowrap",
              fontFamily: SANS, fontSize: 38, color: "#fff", background: r.color || C.red, padding: "6px 16px", borderRadius: 10 }}>{r.label}</div>
          );
        })}
        {regions.map((r, i) => {
          if (!r.label) return null;
          const k = E.outCubic(clamp(invLerp(r.at + 0.6, r.at + 1.0, t)));
          const c = r.labelAt || [r.pts.reduce((s, p) => s + p[0], 0) / r.pts.length, r.pts.reduce((s, p) => s + p[1], 0) / r.pts.length];
          return (
            <div key={`gl${i}`} style={{ position: "absolute", left: c[0], top: c[1], transform: "translate(-50%, -50%)", opacity: k, whiteSpace: "nowrap",
              fontFamily: SONG, fontWeight: 900, fontSize: 46, color: r.color || C.orange, textShadow: `0 0 8px ${C.bg}` }}>{r.label}</div>
          );
        })}
        {pins.map((p, i) => <Pin key={i} t={t} p={p} />)}
      </div>
      {img && credit && (
        <div style={{ position: "absolute", right: 12, bottom: 8, fontFamily: SANS, fontSize: 20, color: "rgba(0,0,0,0.55)", background: "rgba(255,255,255,0.6)", padding: "2px 8px", borderRadius: 6 }}>
          地图：{credit}
        </div>
      )}
    </div>
  );
};
