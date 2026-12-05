// 运动模糊拖影（2026-11-29 第二批，学 OpenMontage 的 motion-blur-streak，代码自己写）
// 逐帧渲染没有真快门，所以“假”一个：快速入场时按速度加方向模糊，最快时最糊、到位那一刻清楚。
//   位置和模糊走同一条 out 缓动（速度前快后慢，模糊跟着从峰值降到 0）——这是关键，模糊要和速度绑在一起
//   用时 0.25–0.6 秒（>0.7 秒就不像速度模糊，像对焦）；模糊峰值 8 轻 / 18 默认 / 30 重（再大头几帧看不见东西）
//   起点离到位点 = 自身大小的 40–120%；只用在入场和中途快速移动，**出场不用**（出场糊着消失像渲染坏了）
//   到位后至少停 1 秒
// 用法：<Streak t={t} at={3.2} from={{ x: -600 }}>…</Streak>（横向飞入，横向模糊）；from={{ y: 300 }} 竖向；from={{ s: 2.2 }} 冲向镜头（两向都糊）
//   echo={3} 再加 3 个残影（速度线感更强，卡点片用）
import React from "react";
import { E, clamp, invLerp, lerp } from "./engine/ease";

type From = { x?: number; y?: number; s?: number };
const EASES = { expo: E.outExpo, quart: E.outQuart, cubic: E.outCubic } as const;

/** 方向模糊滤镜（SVG feGaussianBlur，X/Y 分开给），id 要唯一 */
export const BlurDef: React.FC<{ id: string; sx: number; sy: number }> = ({ id, sx, sy }) => (
  <svg width={0} height={0} style={{ position: "absolute" }}>
    <defs>
      <filter id={id} x="-60%" y="-60%" width="220%" height="220%" colorInterpolationFilters="sRGB">
        <feGaussianBlur stdDeviation={`${sx.toFixed(2)} ${sy.toFixed(2)}`} />
      </filter>
    </defs>
  </svg>
);

let seq = 0;
export const Streak: React.FC<{
  t: number;
  at: number;
  from: From;
  dur?: number;
  peak?: number;
  ease?: keyof typeof EASES;
  echo?: number;
  id?: string;
  style?: React.CSSProperties;
  children: React.ReactNode;
}> = ({ t, at, from, dur = 0.4, peak = 18, ease = "quart", echo = 0, id, style, children }) => {
  const fid = React.useMemo(() => id || `streak${seq++}`, [id]);
  if (t < at - 0.001) return null;
  const raw = clamp(invLerp(at, at + dur, t));
  const p = EASES[ease](raw);
  const fx = from.x ?? 0, fy = from.y ?? 0, fs = from.s ?? 1;
  const b = peak * (1 - p);
  const ax = Math.abs(fx), ay = Math.abs(fy);
  const tot = ax + ay || 1;
  // 横 / 竖 / 冲镜：模糊方向跟着运动方向；冲镜两向一样
  const sx = fs !== 1 && !ax && !ay ? b * 0.6 : (b * ax) / tot;
  const sy = fs !== 1 && !ax && !ay ? b * 0.6 : (b * ay) / tot;
  const tr = (k: number) => `translate(${((1 - k) * fx).toFixed(1)}px, ${((1 - k) * fy).toFixed(1)}px) scale(${lerp(fs, 1, k).toFixed(4)})`;
  const op = Math.min(1, raw * 5);
  const blurOn = b > 0.05;
  return (
    <div style={{ position: "relative", ...style }}>
      {blurOn && <BlurDef id={fid} sx={sx} sy={sy} />}
      {echo > 0 && raw < 1 &&
        Array.from({ length: echo }).map((_, i) => {
          // 残影落后主体一截、越后越淡，到位时收回主体
          const k = EASES[ease](clamp(raw - (i + 1) * 0.07));
          return (
            <div key={i} style={{ position: "absolute", inset: 0, transform: tr(k), opacity: (0.32 / (i + 1)) * (1 - raw), filter: blurOn ? `url(#${fid})` : undefined }}>
              {children}
            </div>
          );
        })}
      <div style={{ transform: tr(p), opacity: op, filter: blurOn ? `url(#${fid})` : undefined }}>{children}</div>
    </div>
  );
};

/** 给已有动画补速度模糊：传入这一帧和上一帧的位置（像素），返回 CSS filter（各向同性，便宜，用在小元素上） */
export const velBlur = (dx: number, dy: number, k = 0.35, max = 14) => {
  const v = Math.min(max, Math.hypot(dx, dy) * k);
  return v > 0.3 ? `blur(${v.toFixed(2)}px)` : undefined;
};
