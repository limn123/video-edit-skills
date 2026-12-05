// 探盘积木第四批（2026-11-30，学 OpenMontage 第一档）：时间线 kind → beat_fx.tsx / shader_tr.tsx 里的组件。所有秒都是成片绝对秒。
//   crash    猛推冲镜   {"kind":"crash","t0":..,"t1":..,"beat":重音秒,"text":"别买","size":?,"lines":true,"shake":true}         t0 ≤ beat−0.35
//   burst    放射速度线 {"kind":"burst","t0":..,"t1":..,"beat":..,"text":"?"}                                                     t0 ≤ beat
//   braam    重击       {"kind":"braam","t0":..,"t1":..,"beat":..,"text":"真相","flash":true,"shake":true}                        t0 ≤ beat−0.3
//   vertigo  希区柯克变焦 {"kind":"vertigo","t0":..,"t1":..,"at":开始推秒,"dur":1.8,"far":"env1.mp4","from":秒,"mid":?,"near":"抠图.png"?,"text":"大字","sub":?}
//   palflip  整套换色   {"kind":"palflip","t0":..,"t1":..,"words":[[秒,"词"]…],"flips":[[秒,"dark"|{bg,fg,accent}]…],"base":"warm","kicker":?}
//   hold     负空间停留 {"kind":"hold","t0":..,"t1":..,"mark":"慢一点","sub":"小字?","plate":true}   1–6 秒；实拍定格用 base 的 "freeze": true
//   rays     字发光束   {"kind":"rays","t0":..,"t1":..,"text":"本地","dur":3.4,"y":?}                                         2.5–5 秒，只给主角大字
//   wordgrid 词格爆开   {"kind":"wordgrid","t0":..,"t1":..,"words":[["学区",秒]…],"focus":序号,"focusAt":重拍秒,"cols":3,"bg":"rgba(0,0,0,.55)"?}
//   sweep    光扫过字   {"kind":"sweep","t0":..,"t1":..,"text":"..","mode":"chrome"|"spot","metal":"silver"|"gold","y":?,"dur":1.4}
//   depth    立体叠层字 {"kind":"depth","t0":..,"t1":..,"text":"..","layers":5,"off":3,"near":"#FFC83C","farColor":"#B4400E","y":?}
//   shader   着色器转场 {"kind":"shader","t0":切点−0.35,"t1":切点+0.35,"fx":"warp|burn|lens|swirl|heat","a":"auto"|{"src","from"},"b":"auto"|{"src","from"}}
//   通用：任何一个加 "cut": true 就在 t1 硬切走（卡点 0 毫秒），不加就最后 0.3 秒淡出
//            a / b 写 "auto"（默认）就按 base 自动取：a = t0 时正在播的那段（接着往下播），b = t1 时的那段（从它 t0 时该播的位置起）
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo } from "remotion";
import { FxEnv, useFrame30 } from "./om_fx";
import { Braam, Burst, Crash, DepthText, DollyZoom, FlipWord, NegHold, Rays, Swatch, Sweep, WordGrid } from "./beat_fx";
import { ShaderTr, TrSrc } from "./shader_tr";

/** 9 套配色里各挑一组能直接换的（来源见 references/配色九套.md） */
export const SWATCH: Record<string, Swatch> = {
  bold: { bg: "#FF006E", fg: "#FFFFFF", accent: "#FFBE0B" },
  corp: { bg: "#EDF2F4", fg: "#2B2D42", accent: "#EF233C" },
  dark: { bg: "#14213D", fg: "#E5E5E5", accent: "#FCA311" },
  jewel: { bg: "#10002B", fg: "#E0B1CB", accent: "#FB8B24" },
  mono: { bg: "#212529", fg: "#F8F9FA", accent: "#ADB5BD" },
  earth: { bg: "#283618", fg: "#FEFAE0", accent: "#DDA15E" },
  neon: { bg: "#0B132B", fg: "#6FFFE9", accent: "#F72585" },
  pastel: { bg: "#FAEDCD", fg: "#5E6472", accent: "#F07167" },
  warm: { bg: "#F4F1DE", fg: "#3D405B", accent: "#E07A5F" },
};
const sw = (x: any, env: FxEnv): Swatch => (typeof x === "string" ? SWATCH[x] ?? SWATCH.dark : x && typeof x === "object" ? { ...SWATCH.dark, ...x } : { ...SWATCH.dark, accent: env.yel });
const isImg = (s: string) => /\.(jpe?g|png|webp)$/i.test(s);

export const Fx4: React.FC<{ o: any; dur: number; env: FxEnv; base?: any[] }> = ({ o, env, base }) => {
  const frame = useFrame30();
  const t = o.t0 + frame / 30;
  const font = o.font || env.title;
  const cut = !!o.cut; // "cut": true = 到 t1 硬切走（卡点上 0 毫秒），不淡出
  const out = cut ? Infinity : o.t1 - 0.3;
  const acc = o.accent || env.yel;
  switch (o.kind) {
    case "crash": return <Crash t={t} beat={o.beat} text={o.text} out={out} font={font} size={o.size} color={o.color} accent={acc} lines={o.lines !== false} />;
    case "burst": return <Burst t={t} beat={o.beat} text={o.text} out={out} font={font} size={o.size} color={o.color} accent={acc} />;
    case "braam": return <Braam t={t} beat={o.beat} text={o.text} out={out} font={font} size={o.size} color={o.color} accent={acc} flash={o.flash !== false} />;
    case "palflip": return <FlipWord t={t} at={o.t0} out={cut ? Infinity : o.t1 - 0.04} words={o.words} flips={(o.flips || []).map(([ft, s]: [number, any]) => [ft, sw(s, env)])} base={sw(o.base ?? "warm", env)} font={font} size={o.size} kicker={o.kicker} />;
    case "hold": return <NegHold t={t} at={o.t0} out={cut ? Infinity : o.t1 - 0.4} mark={o.mark} sub={o.sub} plate={o.plate !== false} bg={o.bg} color={o.color} accent={acc} font={font} size={o.size} />;
    case "rays": return <Rays t={t} at={o.t0} out={cut ? Infinity : o.t1 - 0.4} text={o.text} font={font} size={o.size} color={o.color} dur={o.dur ?? Math.max(2, o.t1 - o.t0 - 1)} y={o.y} rays={o.rays} />;
    case "wordgrid": return <WordGrid t={t} at={o.t0} out={out} words={o.words} focus={o.focus ?? 0} focusAt={o.focusAt} cols={o.cols} font={font} size={o.size} color={o.color} accent={acc} bg={o.bg} />;
    case "sweep": return <Sweep t={t} at={o.t0} out={out} text={o.text} mode={o.mode} metal={o.metal} font={font} size={o.size} color={o.color} y={o.y} dur={o.dur} />;
    case "depth": return <DepthText t={t} at={o.t0} out={out} text={o.text} layers={o.layers} off={o.off} font={font} size={o.size} y={o.y} near={o.near} far={o.farColor} />;
    case "vertigo": return <Vertigo o={o} t={t} env={env} font={font} out={out} />;
    case "shader": return <ShaderTr a={trSrc(o.a, o.t0, base, env)} b={trSrc(o.b, o.t1, base, env, o.t0)} kind={o.fx || "warp"} dur={o.t1 - o.t0} accent={acc} seed={o.seed} />;
  }
  return null;
};

/** shader 的两头：写了 {src, from} 就用；"auto" 就到 base 里找那一刻正在播的段 */
const trSrc = (x: any, at: number, base: any[] | undefined, env: FxEnv, start?: number): TrSrc => {
  const t0 = start ?? at; // 贴图都从转场开始那一刻对齐
  if (x && typeof x === "object") return isImg(x.src) ? { img: env.clipUrl(x.src) } : { video: env.clipUrl(x.src), from: x.from || 0 };
  const seg = (base || []).find((b) => at >= b.t0 - 1e-3 && at < b.t1) ?? (base || [])[0];
  if (!seg) return {};
  if (isImg(seg.src)) return { img: env.clipUrl(seg.src) };
  const rate = seg.rate || 1;
  return { video: env.clipUrl(seg.src), from: Math.max(0, (seg.from || 0) + (t0 - seg.t0) * rate) };
};

const Layer: React.FC<{ src: string; from?: number; env: FxEnv }> = ({ src, from = 0, env }) =>
  isImg(src) ? <Img src={env.clipUrl(src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
    : <OffthreadVideo src={env.clipUrl(src)} trimBefore={Math.round(from * env.fps)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />;

/* 希区柯克变焦（实拍版）：背景 far 从 1 推到 1.6 并稍虚，near 抠图（可选）推 1.2，大字不动——“周围在往里收，字站着不动” */
const Vertigo: React.FC<{ o: any; t: number; env: FxEnv; font: string; out: number }> = ({ o, t, env, font, out }) => {
  const fg = (
    <AbsoluteFill style={{ display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "flex-start", paddingTop: o.y ?? 760 }}>
      {o.text && <div style={{ fontFamily: `"${font}", "Smiley Sans"`, fontSize: o.size || 190, color: "#fff", whiteSpace: "nowrap",
        textShadow: "4px 5px 0 rgba(0,0,0,.62), 0 0 3px rgba(0,0,0,.75), 0 6px 22px rgba(0,0,0,.5)" }}>{o.text}</div>}
      {o.sub && <div style={{ fontFamily: `"${font}", "Smiley Sans"`, fontSize: (o.size || 190) * 0.34, color: env.yel, marginTop: 18, whiteSpace: "nowrap",
        textShadow: "3px 3px 0 rgba(0,0,0,.6), 0 0 12px rgba(0,0,0,.5)" }}>{o.sub}</div>}
    </AbsoluteFill>
  );
  return (
    <DollyZoom t={t} at={o.at ?? o.t0 + 0.6} dur={o.dur ?? 1.8} out={out} fg={fg}
      far={<Layer src={o.far} from={o.from} env={env} />}
      mid={o.mid ? <Layer src={o.mid} from={o.midFrom} env={env} /> : undefined}
      near={o.near ? <Img src={env.clipUrl(o.near)} style={{ width: "100%", height: "100%", objectFit: "contain" }} /> : undefined} />
  );
};
