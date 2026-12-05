// 会动的图标（2026-11-29 第二批，学 OpenMontage 的 svg-icon-enrichment，代码自己写）
// 图标还是 kit.tsx 那套线框风（墨绿线、圆头），只让图标里的“零件”动：钟的指针转、剪刀开合、定位点脉冲、路线虚线流动、
// 日历翻页、房子窗户亮灯。规则：
//   零件动、整体不动（不放大不弹，图标只是配角）；幅度小：脉冲点 0.05–0.20、外圈 0.04–0.12
//   同一个图标里的零件错开相位（分针秒针速度不同、点和圈差 90°）——完全同步看着机械
//   全部用 t 算（不写 CSS 动画），任意一帧都能单独渲染
import React from "react";
import { C } from "./engine/theme";

type P = { t: number; s?: number; c?: string; w?: number; accent?: string };
const st = (c: string, w: number) => ({ fill: "none", stroke: c, strokeWidth: w, strokeLinecap: "round" as const, strokeLinejoin: "round" as const });
const box = (s: number, children: React.ReactNode) => (
  <svg width={s} height={s} viewBox="0 0 48 48" style={{ overflow: "visible" }}>
    {children}
  </svg>
);

/** 钟：分针每 8 秒一圈、秒针每 1.2 秒一圈（看着像时间在快进） */
export const ClockLive: React.FC<P & { minRev?: number; secRev?: number }> = ({ t, s = 48, c = C.text, w = 3, accent = C.orange, minRev = 8, secRev = 1.2 }) => {
  const am = ((t / minRev) * 360) % 360;
  const as = ((t / secRev) * 360) % 360;
  return box(s, <>
    <circle cx={24} cy={24} r={19} {...st(c, w)} />
    {[0, 90, 180, 270].map((a) => <path key={a} d="M24 7.5 V10" {...st(c, w * 0.8)} transform={`rotate(${a} 24 24)`} />)}
    <path d="M24 24 V13" {...st(c, w)} transform={`rotate(${am.toFixed(1)} 24 24)`} />
    <path d="M24 26 V9" {...st(accent, w * 0.6)} transform={`rotate(${as.toFixed(1)} 24 24)`} />
    <circle cx={24} cy={24} r={2} fill={c} />
  </>);
};

/** 剪刀：两片刀刃以 0.8 秒节奏开合（0–26°） */
export const ScissorsLive: React.FC<P & { period?: number }> = ({ t, s = 48, c = C.text, w = 3, period = 0.8 }) => {
  const a = 13 + 13 * Math.sin((t / period) * Math.PI * 2);
  return box(s, <>
    <g transform={`rotate(${-a} 24 26)`}>
      <circle cx={12} cy={38} r={5} {...st(c, w)} />
      <path d="M15.5 34.5 L40 10" {...st(c, w)} />
    </g>
    <g transform={`rotate(${a} 24 26)`}>
      <circle cx={36} cy={38} r={5} {...st(c, w)} />
      <path d="M32.5 34.5 L8 10" {...st(c, w)} />
    </g>
    <circle cx={24} cy={26} r={1.6} fill={c} />
  </>);
};

/** 定位点：针头下面一圈波纹扩散 + 中心点轻跳（两者差 90° 相位） */
export const PinPulse: React.FC<P & { period?: number }> = ({ t, s = 48, c = C.text, w = 3, accent = C.red, period = 1.4 }) => {
  const ph = ((t / period) % 1 + 1) % 1;
  const ringS = 0.5 + ph * 1.1;
  const dot = 1 + 0.14 * Math.sin((t / period) * Math.PI * 2 + Math.PI / 2);
  return box(s, <>
    <ellipse cx={24} cy={42} rx={10 * ringS} ry={3.4 * ringS} fill="none" stroke={accent} strokeWidth={2} opacity={0.6 * (1 - ph)} />
    <path d="M24 42 C24 42 11 28 11 19 A13 13 0 0 1 37 19 C37 28 24 42 24 42 Z" {...st(c, w)} />
    <circle cx={24} cy={19} r={4.5} fill={accent} transform={`translate(24 19) scale(${dot.toFixed(3)}) translate(-24 -19)`} />
  </>);
};

/** 路线：A 点到 B 点一条虚线一直往前流，终点小圈脉冲；d 可换成任意路径（48×48 坐标） */
export const RouteFlow: React.FC<P & { d?: string; speed?: number }> = ({ t, s = 48, c = C.text, w = 3, accent = C.orange, d = "M8 38 C16 38 14 22 24 22 C34 22 32 10 40 10", speed = 18 }) => {
  const off = -(t * speed) % 20;
  const ph = ((t / 1.2) % 1 + 1) % 1;
  return box(s, <>
    <path d={d} {...st(accent, w)} strokeDasharray="5 5" strokeDashoffset={off.toFixed(2)} />
    <circle cx={8} cy={38} r={3.4} fill={c} />
    <circle cx={40} cy={10} r={3.6} fill="none" stroke={c} strokeWidth={w} />
    <circle cx={40} cy={10} r={3.6 + ph * 6} fill="none" stroke={accent} strokeWidth={1.6} opacity={0.7 * (1 - ph)} />
  </>);
};

/** 日历：每 1.6 秒翻一页（上半页翻下来，压扁 + 变暗） */
export const CalendarFlip: React.FC<P & { period?: number }> = ({ t, s = 48, c = C.text, w = 3, accent = C.orange, period = 1.6 }) => {
  const ph = ((t / period) % 1 + 1) % 1;
  const k = ph < 0.35 ? ph / 0.35 : 1; // 前 35% 在翻，后面停住
  const sy = Math.cos(k * Math.PI); // 1 → -1
  return box(s, <>
    <rect x={6} y={10} width={36} height={32} rx={4} {...st(c, w)} />
    <path d="M15 5 V13 M33 5 V13" {...st(c, w)} />
    <path d="M6 19 H42" {...st(c, w)} />
    {k < 1 && <rect x={9} y={19} width={30} height={20} rx={2} fill={accent} opacity={0.25 + 0.25 * Math.abs(sy)} transform={`translate(0 19) scale(1 ${Math.max(0.02, Math.abs(sy)).toFixed(3)}) translate(0 -19)`} />}
    <path d="M14 27 H34 M14 33 H26" {...st(c, w * 0.8)} opacity={0.6} />
  </>);
};

/** 房子：窗户一格一格亮起来（入住感），屋顶不动 */
export const HouseLights: React.FC<P & { period?: number }> = ({ t, s = 48, c = C.text, w = 3, accent = "#F2C14E", period = 2.4 }) => {
  const ph = ((t / period) % 1 + 1) % 1;
  const lit = (i: number) => (ph * 4 > i + 0.2 ? 1 : 0);
  return box(s, <>
    <path d="M6 22 L24 7 L42 22" {...st(c, w)} />
    <path d="M11 19 V41 H37 V19" {...st(c, w)} />
    {[[15, 24], [27, 24], [15, 32], [27, 32]].map(([x, y], i) => (
      <rect key={i} x={x} y={y} width={6} height={5} rx={1} fill={lit(i) ? accent : "none"} stroke={c} strokeWidth={w * 0.6} />
    ))}
  </>);
};
