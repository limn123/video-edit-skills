// 界面演示积木（2026-11-29 第二批，学 OpenMontage 的 cursor-click-ripple / press-release-spring / physics-press-reaction /
// 3d-page-scroll / device-surface-showcase / cursor-ui-demo，代码自己写）
//   Cursor   鼠标箭头沿关键点移动，到点停一下再点：箭头压到 0.85、目标压到 0.95，点下去冒 3 圈波纹
//   Press    一个按钮被按：0.15 秒压到 0.92 → 0.6 秒 back.out(2.0) 弹回，影子缩、松手时一圈光扩散
//   Phone    手机外框 + 屏幕：屏幕按时间换页（推入 / 上推 / 淡），长页可以往下滚，手指点击有波纹
//   Page3D   一张长网页斜着放（rotateY −8°、rotateX 4°、透视 1400），按关键帧往下滚，滚到的段落四周压暗（聚光）
// 用在：口播讲“打开 App 搜一下”“政策原文在这”“点预约看房”“聊天记录”时；截图要用户给（public/clips/ 里），
//   没有就用这里的示意界面并标“示意”。不画任何真实 App 的 logo 和名字。
// 参数（原规则）：鼠标移动 0.4–1.0 秒，到点后停 0–0.3 秒再点；按下半程 0.06–0.12 秒；波纹 3–6 圈、每圈 0.5–1.0 秒、隔 0.06–0.12 秒；
//   按钮压缩 0.88–0.96（默认 0.92），压 0.10–0.30 秒，回弹 0.40–0.90 秒；网页滚动每段 0.8–1.8 秒，聚光淡入 0.4–0.8 秒
import React from "react";
import { Img, staticFile } from "remotion";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C } from "./engine/theme";
import { SANS } from "./engine/fonts";

/* ---------------------------------------------------------------- 鼠标 / 手指 */
export type CurKey = { t: number; x: number; y: number; click?: boolean };

/** 关键点之间用 0.6 秒（或 move 给的时长）inOut 移过去，t 是“到达”时间；click 的点在到达后 0.15 秒点下 */
export const curAt = (t: number, keys: CurKey[], move = 0.6) => {
  let x = keys[0].x, y = keys[0].y;
  for (let i = 1; i < keys.length; i++) {
    const a = keys[i - 1], b = keys[i];
    const k = E.inOutCubic(clamp(invLerp(b.t - move, b.t, t)));
    if (t < b.t - move) break;
    x = lerp(a.x, b.x, k);
    y = lerp(a.y, b.y, k);
  }
  return { x, y };
};

/** 某个目标在 clicks 时刻被点时的压缩倍数（给按钮 / 卡片用）：0.12 秒压到 0.95 再回 */
export const pressK = (t: number, clicks: number[], depth = 0.05) => {
  let s = 1;
  for (const c of clicks) {
    const u = t - c;
    if (u >= 0 && u < 0.24) s = Math.min(s, 1 - depth * Math.sin((u / 0.24) * Math.PI));
  }
  return s;
};

export const Cursor: React.FC<{ t: number; keys: CurKey[]; from?: number; out?: number; move?: number; finger?: boolean; size?: number; color?: string }> = ({
  t, keys, from = keys[0].t - 0.3, out = Infinity, move = 0.6, finger = false, size = 64, color = C.orange,
}) => {
  if (t < from || t > out + 0.3) return null;
  const { x, y } = curAt(t, keys, move);
  const clicks = keys.filter((k) => k.click).map((k) => k.t + 0.15);
  let press = 1;
  for (const c of clicks) {
    const u = t - c;
    if (u >= 0 && u < 0.18) press = Math.min(press, 1 - 0.15 * Math.sin((u / 0.18) * Math.PI));
  }
  const a = Math.min(E.outCubic(clamp(invLerp(from, from + 0.25, t))), 1 - E.inCubic(clamp(invLerp(out, out + 0.25, t))));
  return (
    <>
      {clicks.map((c, i) => {
        const u = t - c;
        if (u < 0 || u > 1.1) return null;
        const pt = curAt(c, keys, move);
        return Array.from({ length: 3 }).map((_, j) => {
          const k = clamp((u - j * 0.09) / 0.7);
          if (k <= 0 || k >= 1) return null;
          const r = lerp(8, 70, E.outCubic(k));
          return (
            <div key={`${i}-${j}`} style={{ position: "absolute", left: pt.x - r, top: pt.y - r, width: r * 2, height: r * 2, borderRadius: "50%",
              border: `${3 - j * 0.6}px solid ${color}`, opacity: 0.75 * (1 - k) }} />
          );
        });
      })}
      <div style={{ position: "absolute", left: x, top: y, opacity: a, transform: `scale(${press})`, transformOrigin: "0 0", filter: "drop-shadow(0 4px 6px rgba(0,0,0,0.3))" }}>
        {finger ? (
          <div style={{ width: size * 0.7, height: size * 0.7, marginLeft: -size * 0.35, marginTop: -size * 0.35, borderRadius: "50%", background: "rgba(255,255,255,0.55)",
            border: `3px solid ${C.text}` }} />
        ) : (
          <svg width={size} height={size} viewBox="0 0 24 24">
            <path d="M3 2 L3 19 L7.6 14.8 L10.6 21.4 L13.4 20.2 L10.5 13.8 L16.6 13.4 Z" fill="#fff" stroke={C.text} strokeWidth={1.4} strokeLinejoin="round" />
          </svg>
        )}
      </div>
    </>
  );
};

/* ---------------------------------------------------------------- 按钮 */
export const Press: React.FC<{ t: number; at: number; label: string; x: number; y: number; w?: number; h?: number; color?: string; show?: number; out?: number }> = ({
  t, at, label, x, y, w = 520, h = 130, color = C.orange, show = at - 1, out = Infinity,
}) => {
  if (t < show || t > out + 0.3) return null;
  const inK = E.outCubic(clamp(invLerp(show, show + 0.4, t)));
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.3, t))) : 0;
  const down = clamp(invLerp(at, at + 0.15, t)); // 线性压下
  const up = clamp(invLerp(at + 0.15, at + 0.75, t));
  const s = t < at ? 1 : t < at + 0.15 ? lerp(1, 0.92, down) : lerp(0.92, 1, E.outBack(up, 2.0));
  const sh = t < at ? 1 : t < at + 0.15 ? 1 - down * 0.7 : 0.3 + 0.7 * up;
  const burst = clamp(invLerp(at + 0.15, at + 0.7, t));
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: y - h / 2, width: w, height: h, opacity: inK * (1 - q), transform: `translateY(${(1 - inK) * 30}px)` }}>
      {burst > 0 && burst < 1 && (
        <div style={{ position: "absolute", inset: -lerp(0, 40, E.outCubic(burst)), borderRadius: h, border: `4px solid ${color}`, opacity: 0.7 * (1 - burst) }} />
      )}
      <div style={{ position: "absolute", inset: 0, borderRadius: h / 2, background: color, color: "#fff", fontFamily: SANS, fontSize: h * 0.42, letterSpacing: 4,
        display: "flex", alignItems: "center", justifyContent: "center", transform: `scale(${s.toFixed(4)})`,
        boxShadow: `0 ${(14 * sh).toFixed(1)}px ${(30 * sh).toFixed(1)}px rgba(120,60,20,${(0.35 * sh).toFixed(3)})${burst > 0 && burst < 1 ? `, 0 0 ${60 * (1 - burst)}px ${color}` : ""}` }}>
        {label}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- 手机 */
export type Screen = { at: number; node: React.ReactNode; enter?: "push" | "up" | "fade"; scroll?: [number, number][] }; // scroll: [秒, 往下滚多少像素]

export const Phone: React.FC<{ t: number; at: number; out?: number; screens: Screen[]; x?: number; y?: number; w?: number; tilt?: number; float?: boolean; children?: React.ReactNode }> = ({
  t, at, out = Infinity, screens, x = 540, y = 930, w = 560, tilt = -6, float = true, children,
}) => {
  if (t < at - 0.01 || t > out + 0.4) return null;
  const h = w * 2.05;
  const inK = E.outCubic(clamp(invLerp(at, at + 0.7, t)));
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.35, t))) : 0;
  const fl = float ? Math.sin((t - at) * 1.3) * 6 : 0;
  const pad = w * 0.045;
  const sw = w - pad * 2, shh = h - pad * 2;
  let cur = 0;
  screens.forEach((s, i) => { if (t >= s.at) cur = i; });
  const scrollOf = (s: Screen) => {
    if (!s.scroll) return 0;
    let v = 0;
    let prevT = s.at, prevV = 0;
    for (const [kt, kv] of s.scroll) {
      const k = E.inOutCubic(clamp(invLerp(kt - 1.1, kt, t)));
      if (t >= kt - 1.1) v = lerp(prevV, kv, k);
      prevT = kt;
      prevV = kv;
    }
    return v;
  };
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: y - h / 2 + (1 - inK) * 160 + fl, width: w, height: h, opacity: inK * (1 - q), perspective: 1600 }}>
      <div style={{ position: "absolute", inset: 0, transform: `rotateY(${tilt * (1 - q)}deg) rotateX(3deg)`, transformStyle: "preserve-3d" }}>
        <div style={{ position: "absolute", inset: 0, borderRadius: w * 0.13, background: "#1E2422", boxShadow: "0 40px 80px rgba(40,30,10,0.35), inset 0 0 0 3px #3A4441" }} />
        <div style={{ position: "absolute", left: pad, top: pad, width: sw, height: shh, borderRadius: w * 0.1, overflow: "hidden", background: "#fff" }}>
          {screens.map((s, i) => {
            if (i < cur - 1 || i > cur) return null;
            const k = i === cur ? E.inOutCubic(clamp(invLerp(s.at, s.at + 0.45, t))) : 1;
            const nextK = i === cur - 1 ? E.inOutCubic(clamp(invLerp(screens[cur].at, screens[cur].at + 0.45, t))) : 0;
            const en = screens[cur].enter || "push";
            let tr = "", op = 1;
            if (i === cur && i > 0) {
              if (s.enter === "up") tr = `translateY(${(1 - k) * shh}px)`;
              else if (s.enter === "fade") op = k;
              else tr = `translateX(${(1 - k) * sw}px)`;
            }
            if (i === cur - 1) {
              if (en === "push") tr = `translateX(${-nextK * sw * 0.3}px)`;
              op = 1 - nextK * 0.4;
            }
            return (
              <div key={i} style={{ position: "absolute", inset: 0, transform: tr, opacity: op, background: "#fff", boxShadow: i === cur && i > 0 ? "-10px 0 30px rgba(0,0,0,0.12)" : undefined }}>
                <div style={{ position: "absolute", left: 0, top: -scrollOf(s), width: sw }}>{s.node}</div>
              </div>
            );
          })}
          {/* 刘海 */}
          <div style={{ position: "absolute", left: sw / 2 - w * 0.13, top: 10, width: w * 0.26, height: w * 0.055, borderRadius: 20, background: "#1E2422" }} />
        </div>
        <div style={{ position: "absolute", left: pad, top: pad, width: sw, height: shh }}>{children}</div>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- 3D 斜放网页 */
export const Page3D: React.FC<{
  t: number;
  at: number;
  out?: number;
  src?: string; // public 里的长截图；不给就用 children 当页面
  pageH?: number; // 页面总高（设计像素，宽 = w）
  w?: number;
  viewH?: number; // 卡片可见高度
  x?: number;
  y?: number;
  tiltY?: number;
  tiltX?: number;
  scroll?: [number, number][]; // [到达秒, 滚到页面 y]
  spot?: [number, number, number, number][]; // [开始秒, 结束秒, 页面 y, 高]：这一段四周压暗
  children?: React.ReactNode;
}> = ({ t, at, out = Infinity, src, pageH = 3000, w = 820, viewH = 1100, x = 540, y = 930, tiltY = -8, tiltX = 4, scroll = [], spot = [], children }) => {
  if (t < at - 0.01 || t > out + 0.4) return null;
  const inK = E.outCubic(clamp(invLerp(at, at + 0.8, t)));
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.35, t))) : 0;
  let sy = 0, prevV = 0;
  for (const [kt, kv] of scroll) {
    const k = E.inOutCubic(clamp(invLerp(kt - 1.2, kt, t)));
    if (t >= kt - 1.2) sy = lerp(prevV, kv, k);
    prevV = kv;
  }
  sy = Math.min(sy, pageH - viewH);
  return (
    <div style={{ position: "absolute", left: x - w / 2, top: y - viewH / 2 + (1 - inK) * 120, width: w, height: viewH, opacity: inK * (1 - q), perspective: 1400 }}>
      <div style={{ position: "absolute", inset: 0, transform: `rotateY(${tiltY}deg) rotateX(${tiltX}deg)`, borderRadius: 18, overflow: "hidden", background: "#fff",
        boxShadow: "0 40px 90px rgba(40,30,10,0.32), 0 0 0 2px rgba(24,61,51,0.08)" }}>
        <div style={{ height: 54, background: "#EEF0EE", display: "flex", alignItems: "center", gap: 10, padding: "0 20px", borderBottom: "1px solid #DADFDB" }}>
          {["#E0675A", "#E9B44C", "#5DB47A"].map((c) => <span key={c} style={{ width: 16, height: 16, borderRadius: 8, background: c }} />)}
          <span style={{ marginLeft: 16, flex: 1, height: 28, borderRadius: 14, background: "#fff", border: "1px solid #D5DAD6" }} />
        </div>
        <div style={{ position: "absolute", left: 0, top: 54 - sy, width: w }}>
          {src ? <Img src={staticFile(src)} style={{ width: w, display: "block" }} /> : children}
        </div>
        {spot.map(([a, b, py, ph], i) => {
          const k = E.outCubic(clamp(invLerp(a, a + 0.6, t))) * (1 - E.inCubic(clamp(invLerp(b, b + 0.4, t))));
          if (k <= 0) return null;
          const top = 54 + py - sy;
          return (
            <svg key={i} width={w} height={viewH} style={{ position: "absolute", left: 0, top: 0 }}>
              <defs>
                <mask id={`spot${i}`}>
                  <rect width={w} height={viewH} fill="#fff" />
                  <rect x={16} y={top} width={w - 32} height={ph} rx={10} fill="#000" />
                </mask>
              </defs>
              <rect width={w} height={viewH} fill="#0E1513" opacity={0.55 * k} mask={`url(#spot${i})`} />
              <rect x={16} y={top} width={w - 32} height={ph} rx={10} fill="none" stroke={C.orange} strokeWidth={4} opacity={k} />
            </svg>
          );
        })}
      </div>
    </div>
  );
};
