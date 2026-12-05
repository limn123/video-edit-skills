// 探盘积木第三批（2026-11-29，学 OpenMontage）：时间线 kind "beat" → beat_tpl.tsx 里的 9 套卡点模板 + 流场背景；
// kind "glowline" 说到词才亮、"slot" 老虎机换词、"drawpath" 实拍 / 户型图上手画线条。用法见 references/时间线格式.md 的“第三批”一节。
import React from "react";
import { AbsoluteFill, staticFile, useVideoConfig } from "remotion";
import { FxEnv, HARD, exitK, useFrame30 } from "./om_fx";
import { useBands } from "./audio_react";
import { AnchorSlot, Cascade, FlowField, Flipbook, Flyby, LivingField, Lockup, PAL_NIGHT, PAL_WARM, Pal, StrobeWord, Tiles, TypeShuffle } from "./beat_tpl";

const palOf = (p: any, env: FxEnv): Pal => {
  if (p && typeof p === "object") return { ...PAL_WARM, ...p };
  if (p === "night") return PAL_NIGHT;
  return { ...PAL_WARM, accent: env.yel };
};

/* {"kind":"beat","t0":..,"t1":..,"tpl":"cascade|lockup|tiles|flipbook|slot|typeshuffle|flyby|strobe|livingfield|flowfield", "pal":"warm|night|{…}", …各模板的参数（秒都是成片绝对秒）} */
export const BeatFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  if (o.tpl === "flowfield" && o.music) return <FlowMusic o={o} env={env} />;
  return <BeatBody o={o} dur={dur} env={env} bass={0} />;
};
const FlowMusic: React.FC<{ o: any; env: FxEnv }> = ({ o, env }) => {
  const { fps } = useVideoConfig();
  const b = useBands(staticFile(o.music.src), Math.round(((o.music.at ?? o.t0) - o.t0) * fps), o.music.from || 0);
  return <BeatBody o={o} dur={0} env={env} bass={b?.bass ?? 0} />;
};
const BeatBody: React.FC<{ o: any; dur: number; env: FxEnv; bass: number }> = ({ o, env, bass }) => {
  const frame = useFrame30();
  const t = o.t0 + frame / 30;
  const pal = palOf(o.pal, env);
  const font = o.font || env.title;
  const img = (s: string) => (/^https?:|^\//.test(s) ? s : env.clipUrl(s));
  const common = { t, at: o.t0, out: o.t1 - 0.05, pal, font };
  switch (o.tpl) {
    case "flowfield": return <FlowField t={t} pal={pal} bass={bass} bg={o.bg !== false} alpha={o.alpha} speed={o.speed} />;
    case "livingfield": return <LivingField {...common} mark={o.mark} title={o.title} tag={o.tag} />;
    case "strobe": return <StrobeWord {...common} text={o.text} bursts={o.bursts} textures={(o.textures || []).map((s: string) => (/gradient\(/.test(s) ? s : img(s)))} flipBg={o.flipBg !== false} />;
    case "cascade": return <Cascade {...common} phrases={o.phrases} climax={o.climax} bgOn={!!o.bgOn} />;
    case "lockup": return <Lockup {...common} split={o.split} words={o.words} close={o.close} pulses={o.pulses} left={o.left} right={o.right} bgOn={o.bgOn !== false} />;
    case "tiles": return <Tiles {...common} srcs={(o.srcs || []).map(img)} n={o.n} program={o.program} gap={o.gap} />;
    case "flipbook": return <Flipbook {...common} roll={o.roll} words={o.words} resolve={o.resolve} period={o.period} periodChar={o.periodChar} bgOn={o.bgOn !== false} />;
    case "slot": return <AnchorSlot {...common} anchors={o.anchors} groups={o.groups} flips={o.flips} jitter={o.jitter} exitAt={o.exitAt} />;
    case "typeshuffle": return <TypeShuffle t={t} at={o.t0} out={o.t1 - 0.05} pal={pal} words={o.words} keyword={o.keyword} shuffles={o.shuffles} fonts={o.fonts || [font, "KHOS", "NSS", "Noto Sans SC"]} periodChar={o.periodChar} bgOn={o.bgOn !== false} />;
    case "flyby": return <Flyby {...common} cards={(o.cards || []).map((c: any) => ({ ...c, img: c.img ? img(c.img) : undefined }))} landings={o.landings} yaw={o.yaw} bgOn={o.bgOn !== false} />;
  }
  return null;
};

/* ---------------------------------------------------------------- glowline 说到词才亮（实拍上的白字版） */
// {"kind":"glowline","t0":..,"t1":..,"words":[["其实",开口秒,说完秒?],["最贵",…],["的是时间"]],"y":820,"size":96,"karaoke":false,"font":?}
export const GlowLineFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const t = o.t0 + frame / 30;
  const kar = !!o.karaoke;
  const attack = 0.15, release = kar ? 0.4 : 0.3, rest = kar ? 0.12 : 0.25, blurMax = kar ? 38 : 20, boost = kar ? 0.2 : 0.07;
  const q = exitK(frame, dur);
  const a = Math.min(1, frame / 6);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 820, display: "flex", justifyContent: "center", opacity: a * (1 - q) }}>
      <div style={{ fontFamily: `"${o.font || env.title}", "Smiley Sans"`, fontSize: o.size || 96, color: "#fff", whiteSpace: "nowrap" }}>
        {(o.words as [string, number?, number?][]).map(([s, w0, w1], i) => {
          let k = 0;
          if (w0 != null && t >= w0) {
            const e1 = w1 ?? w0 + 0.4;
            k = t < w0 + attack ? (t - w0) / attack : t < e1 ? 1 : t < e1 + release ? 1 - (1 - rest) * ((t - e1) / release) : rest;
          }
          const live = w0 != null && t >= w0 && t < (w1 ?? w0 + 0.4);
          return (
            <span key={i} style={{ display: "inline-block", transform: `scale(${(1 + boost * k).toFixed(4)})`, transformOrigin: "50% 70%", color: live ? env.yel : "#fff",
              textShadow: `${HARD}${k > 0.01 ? `, 0 0 ${(blurMax * k).toFixed(1)}px ${env.yel}` : ""}` }}>{s}</span>
          );
        })}
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- slot 老虎机换词（实拍上的白字版） */
// {"kind":"slot","t0":..,"t1":..,"anchor":"首付","items":["三成","两成","一成五"],"steps":[秒,…],"y":820,"size":120,"dur":0.5,"bounce":1.7}
export const SlotFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const t = o.t0 + frame / 30;
  const size = o.size || 120;
  const lh = size * 1.25;
  const d = o.dur ?? 0.5, b = o.bounce ?? 1.7;
  let y = 0;
  (o.steps as number[]).forEach((s, i) => {
    const raw = Math.min(1, Math.max(0, (t - s) / d));
    const bb = i === o.steps.length - 1 ? b + 0.5 : b;
    if (raw > 0) y += 1 + (bb + 1) * Math.pow(raw - 1, 3) + bb * Math.pow(raw - 1, 2);
  });
  const items: string[] = o.items;
  const ww = Math.max(...items.map((s) => Array.from(s).length)) * size * 1.02 + size * 0.2;
  const q = exitK(frame, dur);
  const fam = `"${o.font || env.title}", "Smiley Sans"`;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 820, display: "flex", justifyContent: "center", opacity: Math.min(1, frame / 6) * (1 - q) }}>
      <div style={{ display: "flex", alignItems: "center", fontFamily: fam, fontSize: size, color: "#fff", textShadow: HARD, whiteSpace: "nowrap" }}>
        {o.anchor && <span style={{ marginRight: size * 0.15 }}>{o.anchor}</span>}
        <span style={{ position: "relative", display: "inline-block", width: ww, height: lh, overflow: "hidden" }}>
          <span style={{ position: "absolute", left: 0, top: 0, width: ww, transform: `translateY(${(-y * lh).toFixed(2)}px)` }}>
            {items.map((s, i) => <span key={i} style={{ display: "block", height: lh, lineHeight: `${lh}px`, color: env.yel, textShadow: HARD, textAlign: o.anchor ? "left" : "center" }}>{s}</span>)}
          </span>
        </span>
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- drawpath 实拍 / 户型图上手画线条 */
// {"kind":"drawpath","t0":..,"t1":..,"strokes":[{"at":秒?,"pts":[[x,y],…],"dur":0.55,"color":"#FFC83C","w":9,"dashed":false,"arrow":true}],"label":{"text":"走过去 5 分钟","x":..,"y":..,"at":秒}}
// 每段 0.3–0.8 秒 power2.out（笔收尾慢下来，不回弹）；不给 at 就接在上一段画到 75% 时起笔；线带黑色描边阴影，在亮实拍上也看得清
export const DrawPathFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const t = o.t0 + frame / 30;
  const q = exitK(frame, dur);
  let prevStart = o.t0, prevDur = 0;
  const d2 = (pts: number[][]) => {
    if (pts.length < 3) return `M${pts[0][0]} ${pts[0][1]} L${pts[pts.length - 1][0]} ${pts[pts.length - 1][1]}`;
    let d = `M${pts[0][0]} ${pts[0][1]}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[Math.max(0, i - 1)], p1 = pts[i], p2 = pts[i + 1], p3 = pts[Math.min(pts.length - 1, i + 2)];
      d += ` C${p1[0] + (p2[0] - p0[0]) / 6} ${p1[1] + (p2[1] - p0[1]) / 6} ${p2[0] - (p3[0] - p1[0]) / 6} ${p2[1] - (p3[1] - p1[1]) / 6} ${p2[0]} ${p2[1]}`;
    }
    return d;
  };
  const lk = o.label ? Math.min(1, Math.max(0, (t - (o.label.at ?? o.t1 - 1)) / 0.35)) : 0;
  return (
    <AbsoluteFill style={{ opacity: 1 - q }}>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
        {(o.strokes as any[]).map((s, i) => {
          const sd = s.dur ?? 0.55;
          const at = s.at ?? (i === 0 ? o.t0 + 0.1 : prevStart + prevDur * 0.75);
          prevStart = at;
          prevDur = sd;
          const raw = Math.min(1, Math.max(0, (t - at) / sd));
          const k = 1 - (1 - raw) * (1 - raw);
          if (k <= 0) return null;
          const c = s.color || env.yel, w = s.w ?? 9;
          const d = d2(s.pts);
          const n = s.pts.length, end = s.pts[n - 1], pre = s.pts[n - 2] || s.pts[0];
          const ang = (Math.atan2(end[1] - pre[1], end[0] - pre[0]) * 180) / Math.PI;
          const ak = Math.min(1, Math.max(0, (t - (at + sd * 0.92)) / 0.15));
          const dash = s.dashed ? `${w * 2.4} ${w * 2}` : undefined;
          return (
            <g key={i} style={{ filter: "drop-shadow(0 3px 3px rgba(0,0,0,.7)) drop-shadow(0 0 10px rgba(0,0,0,.35))" }}>
              <mask id={`dpm${i}`} maskUnits="userSpaceOnUse" x={-1080} y={-1920} width={3240} height={5760}>
                <path d={d} fill="none" stroke="#fff" strokeWidth={w * 3} strokeLinecap="round" pathLength={1} strokeDasharray={`${k} 2`} />
              </mask>
              <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" strokeDasharray={dash} mask={`url(#dpm${i})`} />
              {s.arrow && ak > 0 && <path d={`M${-w * 3} ${-w * 2.1} L0 0 L${-w * 3} ${w * 2.1}`} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round"
                transform={`translate(${end[0]} ${end[1]}) rotate(${ang}) scale(${ak})`} />}
            </g>
          );
        })}
      </svg>
      {o.label && lk > 0 && (
        <div style={{ position: "absolute", left: o.label.x, top: o.label.y, fontFamily: `"${o.font || env.title}", "Smiley Sans"`, fontSize: o.label.size || 64, color: "#fff", textShadow: HARD,
          whiteSpace: "nowrap", opacity: lk, transform: `translateY(${((1 - lk) * 14).toFixed(1)}px)` }}>{o.label.text}</div>
      )}
    </AbsoluteFill>
  );
};
