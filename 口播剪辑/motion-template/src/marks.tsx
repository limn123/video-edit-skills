// 荧光笔五式（2026-11-29 第二批，学 OpenMontage 动效包的 css-marker-patterns，代码自己写）：
//   hl 荧光笔扫底 / circle 手绘圈 / burst 放射短线 / under 波浪下划线 / strike 波浪划掉 / sketch 交叉划掉（旧价、旧观念）
// 用法：<Mark t={t} at={12.3} mode="circle">学区</Mark>，包在一行字里的某个词外面；尺寸全用 em，跟着字号走。
// 参数（原规则的数）：扫底 0.5 s power2.out、高亮透明 0.35–0.45；圈 0.6 s（原版缩放 + back.out 1.7 + 转 −3°，这里改成笔画描出来，
//   更像手画），圈比字宽 130%、高 160%；放射线 12 根、长短 40–80 px 不等（等长像机器）、0.4 s、每根隔 0.03 s；
//   波浪线 0.8 s power1.inOut；交叉划掉两笔各 0.3 s 先后画。
// 口播里一句只标一个词；同一条片里换着用，别每句都标（守“组合只给重点句”）。
import React from "react";
import { E, clamp, invLerp } from "./engine/ease";
import { C } from "./engine/theme";
import { rnd } from "./kit";

export type MarkMode = "hl" | "circle" | "burst" | "under" | "strike" | "sketch";

const DEF: Record<MarkMode, string> = { hl: "#FFD84D", circle: C.red, burst: C.orange, under: C.orange, strike: C.red, sketch: C.red };

// 笔画都画在“1em = 100 单位”的等比例画布上（宽度按字数估：汉字 1em、数字字母 0.55em、空格 0.3em），
// 这样线宽处处一样、按长度描线（pathLength）也准；拉伸画布 + 不缩放线宽会让描线只画出一截（11.29 测出来的坑）
const emWidth = (s: string) => Array.from(s).reduce((w, ch) => w + (ch === " " ? 0.3 : /[\x21-\x7e]/.test(ch) ? 0.56 : 1), 0);

/** 手画椭圆：半径带一点抖，起笔和收笔错开（多画 8% 盖过起点），像一笔圈出来的 */
const ellipsePath = (seed: number, w: number, h: number) => {
  const pts: string[] = [];
  const n = 56;
  const start = -100 + rnd(seed) * 20;
  for (let i = 0; i <= n; i++) {
    const a = ((start + (i / n) * 388) * Math.PI) / 180;
    const j = 1 + (rnd(seed * 7 + i) - 0.5) * 0.05 + (i / n) * 0.04; // 越画越往外一点
    const x = w / 2 + Math.cos(a) * (w / 2 - 8) * j;
    const y = h / 2 + Math.sin(a) * (h / 2 - 8) * j;
    pts.push(`${x.toFixed(1)} ${y.toFixed(1)}`);
  }
  return "M" + pts.join(" L");
};

const wave = (w: number, mid: number, amp: number) => {
  const seg = 60;
  const n = Math.max(2, Math.round(w / seg));
  const sw = w / n;
  let d = `M0 ${mid}`;
  for (let i = 0; i < n; i++) d += ` Q${(i * sw + sw / 2).toFixed(1)} ${i % 2 ? mid + amp : mid - amp} ${((i + 1) * sw).toFixed(1)} ${mid}`;
  return d;
};

export const Mark: React.FC<{
  t: number;
  at: number;
  mode: MarkMode;
  color?: string;
  seed?: number;
  out?: number; // 给了就在 out 秒淡掉标记（字留着）
  children: React.ReactNode;
}> = ({ t, at, mode, color, seed = 3, out, children }) => {
  const c = color || DEF[mode];
  const q = out != null ? E.inCubic(clamp(invLerp(out, out + 0.25, t))) : 0;
  const n = String(children).length || 2;
  let deco: React.ReactNode = null;
  let above = false;
  if (t >= at) {
    if (mode === "hl") {
      const k = E.outQuad(clamp(invLerp(at, at + 0.5, t)));
      deco = (
        <span style={{ position: "absolute", left: "-0.12em", right: "-0.12em", top: "0.32em", bottom: "0.02em", background: c, opacity: 0.45, borderRadius: "0.06em",
          transform: `scaleX(${k}) skewX(-4deg) rotate(-0.6deg)`, transformOrigin: "left center" }} />
      );
    }
    if (mode === "circle") {
      const k = E.outCubic(clamp(invLerp(at, at + 0.6, t)));
      const ew = emWidth(String(children)) * 1.3 + 0.4; // 比字宽 130%
      const eh = 1.6; // 比字高 160%
      deco = (
        <svg viewBox={`0 0 ${ew * 100} ${eh * 100}`} style={{ position: "absolute", left: "50%", top: "50%", width: `${ew}em`, height: `${eh}em`, overflow: "visible",
          transform: "translate(-50%, -50%) rotate(-3deg)" }}>
          <path d={ellipsePath(seed, ew * 100, eh * 100)} fill="none" stroke={c} strokeWidth={5} strokeLinecap="round" strokeLinejoin="round" pathLength={1} strokeDasharray={`${k} 2`} />
        </svg>
      );
    }
    if (mode === "burst") {
      const rx = n * 0.5 + 0.35;
      const ry = 0.78;
      deco = (
        <span style={{ position: "absolute", left: "50%", top: "50%", width: 0, height: 0 }}>
          {Array.from({ length: 12 }).map((_, i) => {
            const a = (i / 12) * Math.PI * 2 + 0.13;
            const k = E.outQuad(clamp(invLerp(at + i * 0.03, at + i * 0.03 + 0.4, t)));
            const len = 0.35 + rnd(seed + i) * 0.35; // em，长短不一
            const x = Math.cos(a) * rx;
            const y = Math.sin(a) * ry;
            return (
              <span key={i} style={{ position: "absolute", left: `${x}em`, top: `${y}em`, width: `${len}em`, height: "0.07em", background: c, borderRadius: "0.04em",
                opacity: k, transformOrigin: "0 50%", transform: `rotate(${a}rad) scaleX(${k})` }} />
            );
          })}
        </span>
      );
    }
    if (mode === "under" || mode === "strike") {
      const k = E.inOutCubic(clamp(invLerp(at, at + 0.8, t)));
      above = mode === "strike";
      const ew = emWidth(String(children)) + 0.1;
      deco = (
        <svg viewBox={`0 0 ${ew * 100} 30`} style={{ position: "absolute", left: "50%", width: `${ew}em`, height: "0.3em", overflow: "visible",
          ...(mode === "under" ? { bottom: "-0.18em", transform: "translateX(-50%)" } : { top: "50%", transform: "translate(-50%, -45%)" }) }}>
          <path d={wave(ew * 100, 15, mode === "under" ? 9 : 6)} fill="none" stroke={c} strokeWidth={mode === "under" ? 5.5 : 6.5} strokeLinecap="round" pathLength={1} strokeDasharray={`${k} 2`} />
        </svg>
      );
    }
    if (mode === "sketch") {
      const k1 = E.outCubic(clamp(invLerp(at, at + 0.3, t)));
      const k2 = E.outCubic(clamp(invLerp(at + 0.3, at + 0.6, t)));
      above = true;
      const ew = emWidth(String(children)) + 0.16;
      const W0 = ew * 100;
      deco = (
        <svg viewBox={`0 0 ${W0} 100`} style={{ position: "absolute", left: "50%", top: "50%", width: `${ew}em`, height: "1em", overflow: "visible", transform: "translate(-50%, -50%)" }}>
          <path d={`M4 88 L${W0 - 4} 14`} fill="none" stroke={c} strokeWidth={6.5} strokeLinecap="round" pathLength={1} strokeDasharray={`${k1} 2`} />
          <path d={`M8 16 L${W0 - 8} 90`} fill="none" stroke={c} strokeWidth={6.5} strokeLinecap="round" pathLength={1} strokeDasharray={`${k2} 2`} />
        </svg>
      );
    }
  }
  return (
    <span style={{ position: "relative", display: "inline-block" }}>
      {deco && !above && <span style={{ position: "absolute", inset: 0, opacity: 1 - q, zIndex: 0 }}>{deco}</span>}
      <span style={{ position: "relative", zIndex: 1, opacity: mode === "sketch" && t >= at ? 1 - 0.35 * clamp(invLerp(at, at + 0.6, t)) : 1 }}>{children}</span>
      {deco && above && <span style={{ position: "absolute", inset: 0, opacity: 1 - q, zIndex: 2 }}>{deco}</span>}
    </span>
  );
};
