// 探盘积木（2026-11-29 学 OpenMontage 动效包后自己重写的，只借思路和参数，代码是自己的）。Vlog.tsx 里按时间线 kind 分发：
//   outfill  描边变实心：大字先出白色描边（浅色画面也看得清，带暗晕），再从下往上灌满白字，描边退到 0.35
//   knock    字透实拍：整屏压一块底板，大字是镂空的，字里透出正在播的实拍；出场时字放大、底板淡掉，实拍“吞”回整屏
//   dof      虚化出字：实拍层（Base + 空镜 + 打码层）模糊 + 极轻推近，字清楚；只模糊不调色，结束前回到清楚
//   tzoom    定点推近：把实拍 / 沙盘 / 户型图里不在中间的一点推到指定位置（默认画面中上），走直线、不露边，可拉回
//   mosaic   拼图回顾：片尾把这一条的镜头缩成小块，从四处飞进来拼成一张海报；给 beats 就每块落在一个重音上
// 参数来源（读的公开 GSAP 源码里的数，按 30 帧换算）：
//   描边 0.15 s 起、0.45 s 淡入（缩放 1.04→1）；实心 0.55 s 起、1.0 s 由下往上灌满（expo.out）；1.0 s 起描边 0.6 s 退到 0.35
//   擦出 0.75 s expo.out，扫光条提前 0.03 s 出发
//   景深模糊 8 软 / 16 默认 / 24 重（全屏大层别超 24），拉焦 0.5–1.2 s inOut；交出画面前回到 0
//   推近 1.0–2.0 s inOut（<0.8 像瞬移），推完目标别超过画面 88%，推稳后至少停 1 s
//   拼图：每块 0.6 s、对角线顺序每级隔 0.07 s，从散开（±900/±700 px、±40°、0.6 倍、0.15 透明）落位；全部落完轻呼吸 1.02
//   卡点：要“落在”重音上的动作提前 40–190 ms 出发，在重音那一帧到位
import React from "react";
import { AbsoluteFill, Img, OffthreadVideo, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig, Easing } from "remotion";
import { Bands, useBands } from "./audio_react";
import { shakeAt } from "./beat_fx";

export const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
export const EO = Easing.bezier(0.22, 1, 0.36, 1); // 和 Vlog.tsx 同一条出场缓动
const EXPO = (t: number) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
export const EIO = Easing.inOut(Easing.cubic);
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const inv = (a: number, b: number, x: number) => clamp01((x - a) / (b - a || 1e-6));
export const backOut = (s: number) => (t: number) => 1 + (s + 1) * Math.pow(t - 1, 3) + s * Math.pow(t - 1, 2);

export const HARD = "4px 5px 0 rgba(0,0,0,.62), 0 0 3px rgba(0,0,0,.75), 0 6px 22px rgba(0,0,0,.5), 0 0 46px rgba(0,0,0,.28)";
const HALO = "drop-shadow(0 2px 3px rgba(0,0,0,.8)) drop-shadow(0 0 14px rgba(0,0,0,.45))"; // 描边字在亮画面上的暗晕

/** 30 帧当量的当前帧（60 帧渲染时是小数） */
export const useFrame30 = () => {
  const fr = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (fr * 30) / fps;
};

/** 所有积木共用的出场：最后 8 帧上飘 + 模糊淡出（和 Vlog.tsx 的素版字一致） */
export const exitK = (frame: number, dur: number) => interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });

export type FxEnv = { title: string; yel: string; clipUrl: (n: string) => string; fps: number };

/* ================================================================ outfill 描边变实心 */
// {"kind":"outfill","t0":..,"t1":..,"text":"楼间距","sub":"黄色小字","y":760,"size":200,"font":"KHOS","hl":[1,3],"keep":false}
export const OutFill: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const size = o.size || 200;
  const fam = `"${o.font || env.title}", "Smiley Sans"`;
  const sw = Math.max(3, Math.round(size * 0.022));
  const kS = interpolate(frame, [4.5, 18], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) }); // 描边进
  const kF = o.keep ? 0 : EXPO(inv(16.5, 46.5, frame)); // 实心由下往上
  const kR = o.keep ? 0 : interpolate(frame, [30, 48], [0, 1], { ...CL, easing: Easing.out(Easing.quad) }); // 描边退
  const kSub = interpolate(frame, [34, 46], [0, 1], { ...CL, easing: EO });
  const q = exitK(frame, dur);
  const chars = Array.from(String(o.text));
  const hl: number[] | undefined = o.hl;
  const txt = (color: string, hlColor: string) =>
    hl ? chars.map((c, i) => <span key={i} style={{ color: i >= hl[0] && i < hl[1] ? hlColor : color }}>{c}</span>) : o.text;
  const base: React.CSSProperties = { fontFamily: fam, fontSize: size, lineHeight: 1.05, whiteSpace: "nowrap", letterSpacing: o.spacing ?? 2 };
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 760, display: "flex", flexDirection: "column", alignItems: "center",
      opacity: 1 - q, transform: `translateY(${-q * 18}px)`, filter: q > 0 ? `blur(${q * 7}px)` : undefined }}>
      <div style={{ position: "relative" }}>
        <span style={{ ...base, color: "transparent", visibility: "hidden" }}>{o.text}</span>
        <span style={{ ...base, position: "absolute", left: 0, top: 0, color: "transparent", WebkitTextStroke: `${sw}px #fff`, filter: HALO,
          opacity: kS * (1 - 0.65 * kR), transform: `scale(${1.04 - 0.04 * kS})` }}>{o.text}</span>
        <span style={{ ...base, position: "absolute", left: 0, top: 0, color: "#fff", textShadow: HARD, clipPath: `inset(${((1 - kF) * 100).toFixed(2)}% -60px -60px -60px)` }}>
          {txt("#fff", env.yel)}
        </span>
      </div>
      {o.sub && <span style={{ fontFamily: `"Smiley Sans"`, fontSize: o.subSize || 58, color: env.yel, textShadow: HARD, marginTop: 10, whiteSpace: "nowrap",
        opacity: kSub, transform: `translateY(${(1 - kSub) * 14}px)` }}>{o.sub}</span>}
    </div>
  );
};

/* ================================================================ knock 字透实拍 */
// {"kind":"knock","t0":..,"t1":..,"text":"江景","sub":"小字（在底板上）","y":860,"size":330,"font":"KHOS",
//  "plate":"#0F1012","alpha":0.94,"ent":"fade|wipe","exit":"zoom|fade"}
// 底板挡住整屏，只有字里看得到下面正在播的实拍（Base / 空镜照常播）。字要粗：老宋 / 粗宋 / 标题黑，2–4 个字最好看
export const Knock: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const size = o.size || 330;
  const y = o.y ?? 860;
  const fam = `"${o.font || env.title}", "Smiley Sans"`;
  const n = Array.from(String(o.text)).length;
  const tw = n * size * 1.02 + (n - 1) * (o.spacing ?? 0);
  const wipe = o.ent === "wipe";
  const plateA = wipe
    ? interpolate(frame, [0, 6], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) })
    : (o.plateIn ?? 10) <= 0 ? 1 : interpolate(frame, [0, o.plateIn ?? 10], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });   // plateIn 0：切镜那帧底板直接压上（12.5：从脸硬切过来，慢慢暗会先闪一下白）
  const kIn = wipe ? 1 : interpolate(frame, [0, 14], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const sIn = 1.12 - 0.12 * kIn; // 字从 1.12 收到 1
  // 擦出：0.75 s expo.out，第 6 帧开始；扫光条（白、细、不发光）比字早 1 帧出发、到头后淡掉
  const kW = wipe ? EXPO(inv(6.4, 28.9, frame)) : 1;
  const kBar = wipe ? EXPO(inv(5.5, 28, frame)) : 0;
  const barA = wipe ? interpolate(frame, [3, 5.5, 25.5, 34.5], [0, 1, 1, 0], CL) : 0;
  const x0 = 540 - tw / 2 - 40, x1 = 540 + tw / 2 + 40;
  // 出场：zoom = 最后 18 帧字放大 10 倍、底板后 10 帧淡掉（实拍吞回整屏）；fade = 最后 9 帧底板淡掉
  const zoomOut = (o.exit || "zoom") === "zoom";
  const kOut = zoomOut ? interpolate(frame, [dur - 18, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) }) : 0;
  const fadeOut = zoomOut ? interpolate(frame, [dur - 10, dur - 1], [0, 1], { ...CL, easing: Easing.out(Easing.quad) }) : interpolate(frame, [dur - 9, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const s = sIn * (1 + 9 * kOut);
  const kSub = interpolate(frame, [12, 24], [0, 1], { ...CL, easing: EO }) * (1 - Math.max(kOut, fadeOut));
  const id = `knock${o.t0}`.replace(/\./g, "_");
  return (
    <AbsoluteFill>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
        <defs>
          <clipPath id={`${id}c`}>
            <rect x={x0 - 1080} y={0} width={1080 + (x1 - x0) * kW} height={1920} />
          </clipPath>
          <mask id={`${id}m`} maskUnits="userSpaceOnUse" x={0} y={0} width={1080} height={1920}>
            <rect width={1080} height={1920} fill="#fff" />
            <g clipPath={wipe ? `url(#${id}c)` : undefined}>
              <text x={540} y={y} textAnchor="middle" dominantBaseline="central" fontFamily={fam} fontSize={size} letterSpacing={o.spacing ?? 0} fill="#000"
                transform={`translate(540 ${y}) scale(${s}) translate(-540 ${-y})`}>{o.text}</text>
            </g>
          </mask>
        </defs>
        <rect width={1080} height={1920} fill={o.plate || "#0F1012"} fillOpacity={(o.alpha ?? 0.94) * plateA * (1 - fadeOut)} mask={`url(#${id}m)`} />
        {wipe && barA > 0 && <rect x={x0 + (x1 - x0) * kBar - 3} y={y - size * 0.62} width={6} height={size * 1.24} fill="#fff" opacity={barA * 0.9} />}
      </svg>
      {o.sub && <div style={{ position: "absolute", left: 0, right: 0, top: y + size * 0.62 + 30, textAlign: "center", fontFamily: `"Smiley Sans"`,
        fontSize: o.subSize || 60, color: env.yel, opacity: kSub, transform: `translateY(${(1 - kSub) * 14}px)`, whiteSpace: "nowrap" }}>{o.sub}</div>}
    </AbsoluteFill>
  );
};

/* ================================================================ 实拍层的镜头效果：dof 虚化 + tzoom 定点推近 */
// 包在 Base / Inserts / Masks 外面（打码层要跟着画面一起推、一起虚）。ov 里的 dof / tzoom 在这里生效，字另外走 Overlays。
// {"kind":"dof","t0":..,"t1":..,"blur":14,"in":0.6,"out":0.4,"text":"可选大字","sub":"可选黄色小字","y":820}
// {"kind":"tzoom","t0":..,"t1":..,"x":820,"y":560,"s":2.2,"dur":1.2,"dest":[540,860],"back":0.9,"w":300,"h":260,"tag":"可选标注","sub":".."}
//   x/y = 目标在 1080×1920 画面里的位置；back = 拉回用时（0 = 不拉回，直接切走）；w/h 给了就按 88% 自动压倍率
export const tzoomAt = (T: number, o: any) => {
  const dur = o.dur ?? 1.2;
  const backDur = o.back === 0 ? 0 : o.back ?? 0.9;
  let sc = o.s ?? 1.8;
  if (o.w && o.h) sc = Math.min(sc, (0.88 * 1080) / o.w, (0.88 * 1920) / o.h);
  const kin = EIO(inv(o.t0, o.t0 + dur, T));
  const kb = backDur > 0 ? EIO(inv(o.t1 - backDur, o.t1, T)) : 0;
  const k = kin * (1 - kb);
  const dest = o.dest || [540, 860];
  const S = 1 + (sc - 1) * k;
  // 屏幕 = S·p + T；推完目标落在 dest。实拍不能露边：T 卡在 [画面·(1−S), 0]
  const tx = Math.min(0, Math.max(1080 * (1 - S), k * (dest[0] - sc * o.x)));
  const ty = Math.min(0, Math.max(1920 * (1 - S), k * (dest[1] - sc * o.y)));
  return { S, tx, ty, k, settled: inv(o.t0 + dur, o.t0 + dur + 0.4, T) * (1 - kb) };
};

/** pivot（实拍让位给数字，见 om_fx2.tsx）里实拍卡片的位置：slideAt 起 0.8 秒缩到 s 倍、中心移到 cy（power3.out）；
 *  有 pivotAt 就在那一刻 0.6 秒往左退场（缩 0.8、淡出）；没有就在 t1 前 0.6 秒放回整屏 */
export const pivotCard = (T: number, o: any) => {
  const sa = o.slideAt ?? o.t0 + 0.2;
  const s1 = o.s ?? 0.58;
  const cy = o.cy ?? 600;
  const k1 = Easing.out(Easing.cubic)(inv(sa, sa + 0.8, T));
  let x = 0, y = (cy - 960) * k1, s = 1 + (s1 - 1) * k1, a = 1, alive = true;
  let k = k1;
  if (o.pivotAt != null) {
    const k2 = Easing.out(Easing.cubic)(inv(o.pivotAt, o.pivotAt + 0.6, T));
    x = -540 * k2;
    s *= 1 - 0.2 * k2;
    a = 1 - k2;
    alive = k2 < 1;
  } else {
    const kb = EIO(inv(o.t1 - 0.6, o.t1, T));
    y *= 1 - kb;
    s = s + (1 - s) * kb;
    k = k1 * (1 - kb);
  }
  return { x, y, s, a, k, alive };
};

// 11.30 第四批：crash / braam 落地那一下整屏（连实拍底）抖 3 下，见 beat_fx.tsx 的 shakeAt；时间线里给 "shake": false 关掉
export const CamFx: React.FC<{ ov: any[]; children: React.ReactNode }> = ({ ov, children }) => {
  const fr = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = fr / fps;
  let shk = "none";
  for (const o of ov) if ((o.kind === "crash" || o.kind === "braam") && o.shake !== false && o.beat != null && T >= o.beat && T < o.beat + 0.2) shk = shakeAt(T, [o.beat], o.kind === "crash" ? 14 : 10);
  // 一直包一层（抖不抖只改 transform），免得树结构变了实拍层重新挂载
  return <AbsoluteFill style={{ transform: shk === "none" ? undefined : `${shk} scale(1.03)` }}><CamFxInner ov={ov}>{children}</CamFxInner></AbsoluteFill>;
};
const CamFxInner: React.FC<{ ov: any[]; children: React.ReactNode }> = ({ ov, children }) => {
  const fr = useCurrentFrame();
  const { fps } = useVideoConfig();
  const T = fr / fps;
  let blur = 0, push = 1;
  let zoom = { S: 1, tx: 0, ty: 0 };
  for (const o of ov) {
    if (o.kind === "dof" && T >= o.t0 && T <= o.t1) {
      const k = EIO(inv(o.t0, o.t0 + (o.in ?? 0.6), T)) * (1 - EIO(inv(o.t1 - (o.out ?? 0.4), o.t1, T)));
      blur = Math.max(blur, (o.blur ?? 14) * k);
      push = Math.max(push, 1 + 0.03 * k); // 轻推一点，顺便藏住模糊后的暗边
    }
    // 12.5：按帧判断起止（和 <Sequence> 的取整一致），免得推近比底下的插入早 / 晚一帧收、露出一帧没推近或被推近的画面
    if (o.kind === "tzoom" && fr >= Math.round(o.t0 * fps) && fr < Math.round(o.t1 * fps)) {
      const z = tzoomAt(T, o);
      zoom = { S: z.S, tx: z.tx, ty: z.ty };
    }
  }
  // pivot：实拍缩成一张卡片让位给数字，后面垫一层糊掉压暗的同一画面
  const pv = ov.find((o) => o.kind === "pivot" && T >= o.t0 && T <= o.t1);
  if (pv) {
    const c = pivotCard(T, pv);
    if (c.k > 0.001) {
      return (
        <AbsoluteFill style={{ overflow: "hidden" }}>
          <AbsoluteFill style={{ transform: "scale(1.15)", filter: "blur(30px) brightness(0.5)", opacity: Math.min(1, c.k * 1.5) }}>{children}</AbsoluteFill>
          {c.alive && (
            <AbsoluteFill style={{ transformOrigin: "540px 960px", transform: `translate(${c.x.toFixed(1)}px, ${c.y.toFixed(1)}px) scale(${c.s.toFixed(4)})`, opacity: c.a,
              boxShadow: `0 ${(60 * c.k).toFixed(0)}px ${(140 * c.k).toFixed(0)}px rgba(0,0,0,${(0.6 * c.k).toFixed(2)})`, overflow: "hidden" }}>
              {children}
            </AbsoluteFill>
          )}
        </AbsoluteFill>
      );
    }
  }
  if (blur < 0.05 && push === 1 && zoom.S === 1) return <AbsoluteFill>{children}</AbsoluteFill>;
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `scale(${push.toFixed(4)})`, filter: blur >= 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined }}>
        <AbsoluteFill style={{ transformOrigin: "0 0", transform: `translate(${zoom.tx.toFixed(2)}px, ${zoom.ty.toFixed(2)}px) scale(${zoom.S.toFixed(4)})` }}>
          {children}
        </AbsoluteFill>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

/** dof / tzoom 自带的字（白字 + 硬投影，淡入上浮，素版） */
export const FxText: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  // dof：拉焦一半时出字；tzoom：推稳后出字
  const start = o.kind === "tzoom" ? Math.round(((o.dur ?? 1.2) + 0.1) * 30) : Math.round((o.in ?? 0.6) * 15);
  const k = interpolate(frame, [start, start + 12], [0, 1], { ...CL, easing: EO });
  const k2 = interpolate(frame, [start + 6, start + 18], [0, 1], { ...CL, easing: EO });
  const endF = o.kind === "tzoom" && o.back !== 0 ? dur - Math.round((o.back ?? 0.9) * 30) : dur;
  const q = exitK(frame, endF);
  const text = o.kind === "tzoom" ? o.tag : o.text;
  if (!text) return null;
  const y = o.ty ?? o.textY ?? (o.kind === "tzoom" ? (o.dest?.[1] ?? 860) + 230 : o.y ?? 820);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", flexDirection: "column", alignItems: "center",
      opacity: 1 - q, transform: `translateY(${-q * 16}px)`, filter: q > 0 ? `blur(${q * 6}px)` : undefined }}>
      <span style={{ fontFamily: `"${o.font || env.title}", "Smiley Sans"`, fontSize: o.size || (o.kind === "tzoom" ? 96 : 150), color: "#fff", textShadow: HARD,
        whiteSpace: "nowrap", opacity: k, transform: `translateY(${(1 - k) * 16}px)`, filter: k < 1 ? `blur(${(1 - k) * 6}px)` : undefined }}>{text}</span>
      {o.sub && <span style={{ fontFamily: `"Smiley Sans"`, fontSize: o.subSize || 56, color: env.yel, textShadow: HARD, marginTop: 8, whiteSpace: "nowrap",
        opacity: k2, transform: `translateY(${(1 - k2) * 12}px)` }}>{o.sub}</span>}
    </div>
  );
};

/* ================================================================ mosaic 拼图回顾 */
// {"kind":"mosaic","t0":..,"t1":..,"tiles":[["IMG_0001.mp4",12.3],["sand.jpg"],…],"cols":3,"rows":3,"aspect":1.25,
//  "beats":[可选：每块落位的重音秒，按对角线顺序],"title":"可选海报大字","sub":"..","titleAt":可选秒,"bg":"#0E0F11"|"none"}
// 方角、不描边、不弹跳卡片：块是实拍画面本身，落位只有极轻的回弹（1.2）。最多 12 块（每块都在解码视频）
// "music":{"src":"music/xx.mp3","at":音乐在成片里开始的秒,"from":从歌的第几秒截} 给了就跟着音乐动：整块海报随低音呼吸、大字随高音发光（audio_react.ts）
export const Mosaic: React.FC<{ o: any; dur: number; env: FxEnv }> = (p) =>
  p.o.music ? <MosaicMusic {...p} /> : <MosaicBody {...p} b={null} />;

const MosaicMusic: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const { fps } = useVideoConfig();
  // 本组件在 Sequence 里，帧从 t0 起算
  const b = useBands(staticFile(o.music.src), Math.round(((o.music.at ?? o.t0) - o.t0) * fps), o.music.from || 0);
  return <MosaicBody o={o} dur={dur} env={env} b={b} />;
};

const MosaicBody: React.FC<{ o: any; dur: number; env: FxEnv; b: Bands | null }> = ({ o, dur, env, b }) => {
  const frame = useFrame30();
  const bass = b?.bass ?? 0, treble = b?.treble ?? 0;
  const tiles: any[] = (o.tiles || []).slice(0, 12);
  const cols = o.cols || 3;
  const rows = o.rows || Math.ceil(tiles.length / cols);
  const gap = o.gap ?? 12;
  const W0 = o.width || 1000;
  const tw = (W0 - gap * (cols - 1)) / cols;
  const th = tw * (o.aspect || 1.25);
  const H0 = rows * th + (rows - 1) * gap;
  const left0 = (1080 - W0) / 2;
  const top0 = (o.cy ?? 860) - H0 / 2;
  const t0 = o.t0;
  // 对角线落位顺序（col + row），同一级按列排
  const order = tiles.map((_, i) => ({ i, d: (i % cols) + Math.floor(i / cols) })).sort((a, b) => a.d - b.d || a.i - b.i).map((x) => x.i);
  const beats: number[] | undefined = o.beats;
  const land: number[] = []; // 每块到位的帧（30 当量）
  order.forEach((ti, rank) => {
    land[ti] = beats && beats[rank] != null ? (beats[rank] - t0) * 30 : 3 + ((ti % cols) + Math.floor(ti / cols)) * 2.1 + 18;
  });
  const lastLand = Math.max(...land.filter((v) => v != null));
  const breathe = interpolate(frame, [lastLand + 3, lastLand + 8.4, lastLand + 18], [1, 1.02, 1], { ...CL, easing: Easing.inOut(Easing.quad) });
  const bgA = o.bg === "none" ? 0 : interpolate(frame, [0, 9], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const titleF = o.titleAt != null ? (o.titleAt - t0) * 30 : lastLand + 9;
  const kT = interpolate(frame, [titleF, titleF + 13.5], [0, 1], { ...CL, easing: Easing.out(Easing.quad) });
  const kT2 = interpolate(frame, [titleF + 6, titleF + 18], [0, 1], { ...CL, easing: EO });
  const q = exitK(frame, dur);
  return (
    <AbsoluteFill style={{ opacity: 1 - q, filter: q > 0 ? `blur(${q * 6}px)` : undefined }}>
      {bgA > 0 && <AbsoluteFill style={{ background: o.bg || "#0E0F11", opacity: bgA }} />}
      <div style={{ position: "absolute", left: left0, top: top0, width: W0, height: H0, transform: `scale(${(breathe * (1 + 0.012 * bass)).toFixed(4)})` }}>
        {tiles.map((tile, i) => {
          const col = i % cols, row = Math.floor(i / cols);
          // 卡点：提前 0.16 s 出发、重音那帧到位（outQuad，速度留到最后一帧，冲击落在重音上；outQuart 会提前 2 帧就“到了”）；否则 0.6 s
          const flyDur = beats ? 4.8 : 18;
          const st = land[i] - flyDur;
          const p = clamp01((frame - st) / flyDur);
          if (p <= 0) return null;
          const e = beats ? 1 - Math.pow(1 - p, 2) : backOut(1.2)(p);
          const settle = beats ? interpolate(frame - land[i], [0, 4], [1.06, 1], CL) : 1;
          const dx = (((i * 53) % 200) - 100) * 9, dy = (((i * 89) % 200) - 100) * 7, rot = ((i * 37) % 80) - 40;
          const x = dx * (1 - e), y = dy * (1 - e), r = rot * (1 - e), sc = (0.6 + 0.4 * e) * (p >= 1 ? settle : 1);
          const a = 0.15 + 0.85 * clamp01(p * 1.6);
          const [src, from] = tile as [string, number?];
          const isImg = /\.(jpe?g|png|webp)$/i.test(src);
          // 视频块：从 from 秒开始播，进场前就开始解码（Sequence 从块出发那帧开始）
          const fromSrc = Math.round((from || 0) * env.fps);
          const startFrame = Math.max(0, Math.round((st / 30) * env.fps));
          return (
            <div key={i} style={{ position: "absolute", left: col * (tw + gap), top: row * (th + gap), width: tw, height: th, overflow: "hidden",
              opacity: a, transform: `translate(${x}px, ${y}px) rotate(${r}deg) scale(${sc})`, boxShadow: "0 10px 26px rgba(0,0,0,.45)",
              // 11.29 第二批：卡点飞入时带速度模糊（越快越糊、到位清楚；方块小，用各向同性模糊就够）
              filter: beats && p < 1 ? `blur(${((1 - e) * 12).toFixed(2)}px)` : undefined }}>
              {isImg ? (
                <Img src={env.clipUrl(src)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />
              ) : (
                <Sequence from={startFrame} layout="none">
                  <OffthreadVideo src={env.clipUrl(src)} trimBefore={fromSrc} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
                </Sequence>
              )}
            </div>
          );
        })}
      </div>
      {o.title && (
        <div style={{ position: "absolute", left: 0, right: 0, top: o.titleY ?? (o.cy ?? 860) - 90, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <span style={{ fontFamily: `"${o.font || env.title}", "Smiley Sans"`, fontSize: o.size || 150, color: "#fff", whiteSpace: "nowrap",
            textShadow: b ? `${HARD}, 0 0 ${(18 + 30 * treble).toFixed(1)}px rgba(255,214,120,${(0.15 + 0.5 * treble).toFixed(3)})` : HARD,
            opacity: kT, transform: `scale(${((1.12 - 0.12 * kT) * (1 + 0.03 * bass)).toFixed(4)})` }}>{o.title}</span>
          {o.sub && <span style={{ fontFamily: `"Smiley Sans"`, fontSize: o.subSize || 60, color: env.yel, textShadow: HARD, marginTop: 8, whiteSpace: "nowrap",
            opacity: kT2, transform: `translateY(${(1 - kT2) * 12}px)` }}>{o.sub}</span>}
        </div>
      )}
    </AbsoluteFill>
  );
};
