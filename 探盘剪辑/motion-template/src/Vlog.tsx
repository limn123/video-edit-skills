import React from "react";
import {
  AbsoluteFill, Freeze, Img, OffthreadVideo, Sequence, interpolate, spring, staticFile, useCurrentFrame, useVideoConfig, Easing,
} from "remotion";
// 11.29 学 OpenMontage 加的积木：描边变实心 / 字透实拍 / 虚化出字 / 定点推近 / 拼图回顾（见 om_fx.tsx 文件头）
import { CamFx, FxText, Knock, Mosaic, OutFill } from "./om_fx";
// 11.29 第二批：实拍让位给数字 / 一拍一砸字 / 打字带错字 / 数字越数越大（见 om_fx2.tsx 文件头）
import { BeatSlam, GrowFx, PivotFx, TypoFx } from "./om_fx2";
// 11.29 第三批：9 套卡点模板 + 流场背景（kind "beat"）/ 说到词才亮 / 老虎机换词 / 手画线条（见 om_fx3.tsx、beat_tpl.tsx）
import { BeatFx, DrawPathFx, GlowLineFx, SlotFx } from "./om_fx3";
// 11.30 第四批：猛推冲镜 / 放射线 / 重击 / 希区柯克变焦 / 整套换色 / 负空间停留 / 字发光束 / 词格爆开 / 光扫过字 / 立体叠层字 / 着色器转场（见 om_fx4.tsx）
import { Fx4 } from "./om_fx4";
// 12.5 示例云苑：两个词互换位置 / 一个字一个字跳进来（见 cj_fx.tsx）
import { FlowRow, Hop, PinTrack, RouteLine, SwapPair } from "./cj_fx";
const FX4 = new Set(["crash", "burst", "braam", "vertigo", "palflip", "hold", "rays", "wordgrid", "sweep", "depth", "shader"]);
// 画面全部由时间线 JSON 驱动（scripts/ 里的 Python 生成 src/data/main.json），格式见 skill 的 references/时间线格式.md
type TL = any;
const TLCtx = React.createContext<TL>(null);
const useTL = () => React.useContext(TLCtx);

let FPS = 30;          // 真实帧率（Sequence、裁剪起点用）
let CLIPDIR = "clips"; // 4K 渲染时切到 clips4k
const f = (t: number) => Math.round(t * FPS);
const f30 = (t: number) => Math.round(t * 30);   // 动画内部统一用 30 帧当量
const clip = (n: string) => staticFile(`${CLIPDIR}/${n}`);
// 动画用的"30 帧当量"当前帧：60 帧渲染时是小数，动画时长不变、更顺
const useFrame30 = () => {
  const fr = useCurrentFrame();
  const { fps } = useVideoConfig();
  return (fr * 30) / fps;
};

// 配色：每条按内容在时间线的 colors 里定（a/b = 两个对比对象或主次色，c = 第三色，hl = 重点黄，ink = 描边）
const COL_DEFAULT: Record<string, string> = { a: "#C8412F", b: "#2F7A5B", c: "#E09A2B", hl: "#FFD84D", ink: "#16181C" };
export let COL: Record<string, string> = { ...COL_DEFAULT };
const col = (k?: string) => (k && COL[k]) || k || COL.a;   // 颜色名或直接写色值都行
let TITLE = "Smiley Sans", TITLE_FILE = "SmileySans-Oblique.ttf";
let BODY = "Noto Sans SC", BODY_FILE = "NotoSansSC-Medium.otf";
let SUB_Y = 1470;      // 字幕底边（设计坐标）；人物近景大脸时往下放，别贴下巴

const Fonts: React.FC = () => (
  <style>{`
    @font-face { font-family: "${TITLE}"; src: url(${staticFile("fonts/" + TITLE_FILE)}); }
    @font-face { font-family: "${BODY}"; src: url(${staticFile("fonts/" + BODY_FILE)}); }
    @font-face { font-family: "SHSM"; src: url(${staticFile("fonts/SmileySans-Oblique.ttf")}); }
    @font-face { font-family: "Smiley Sans"; src: url(${staticFile("fonts/SmileySans-Oblique.ttf")}); }
    @font-face { font-family: "IT"; src: url(${staticFile("fonts/InterTight-VF.ttf")}); font-weight: 100 900; }
    @font-face { font-family: "LC"; src: url(${staticFile("fonts/LongCang-Regular.ttf")}); }
    @font-face { font-family: "KHOS"; src: url(${staticFile("fonts/KHOS.ttf")}); }
    @font-face { font-family: "NSS"; src: url(${staticFile("fonts/NotoSerifSC-Black.otf")}); }
  `}</style>
);

const pop = (frame: number, fps: number, delay = 0) =>
  spring({ frame: frame - delay, fps, config: { damping: 12, stiffness: 180, mass: 0.6 } });

/* ---------- 底层：人物口播 + 换场空镜 ---------- */
const Base: React.FC = () => {
  const tl = useTL();
  const frame = useFrame30();
  let s = 1;
  for (const o of tl.ov as any[]) {
    const a = f30(o.t0), b = f30(o.t1);
    if (o.kind === "push" && frame >= a - 1 && frame <= b + 9) {
      s = interpolate(frame, [a, a + 10, b, b + 8], [1, o.scale, o.scale, 1], {
        extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic),
      });
    }
    if (o.kind === "zoomcut" && frame >= a && frame < b) s = o.scale;
    if (o.kind === "dolly" && frame >= a && frame <= b + (o.back === 0 ? 0 : 36)) {
      s = frame <= b ? interpolate(frame, [a, b], [1, o.scale], { easing: Easing.inOut(Easing.sin) })
        : interpolate(frame, [b, b + 36], [o.scale, 1], { easing: Easing.inOut(Easing.sin) });
    }
  }
  return (
    <>
      {tl.base.map((b, i) => (
        <Sequence key={i} from={f(b.t0)} durationInFrames={f(b.t1) - f(b.t0)}>
          <AbsoluteFill style={{ transform: `scale(${s})`, transformOrigin: "50% 34%" }}>
            {(b as any).freeze ? (
              <Freeze frame={0}><OffthreadVideo src={clip(b.src)} trimBefore={f(b.from)} playbackRate={(b as any).rate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></Freeze>
            ) : (
              <OffthreadVideo src={clip(b.src)} trimBefore={f(b.from)} playbackRate={(b as any).rate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
            )}
          </AbsoluteFill>
        </Sequence>
      ))}
    </>
  );
};

/* ---------- 实拍插入 ---------- */
const Punch: React.FC<{ on?: number; children: React.ReactNode }> = ({ on, children }) => {
  const frame = useFrame30();
  const s = on ? interpolate(frame, [0, 7], [1.08, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 1;
  return <AbsoluteFill style={{ transform: `scale(${s})` }}>{children}</AbsoluteFill>;
};

const KenBurns: React.FC<{ src: string; zoom?: number[]; pos?: string; dur: number }> = ({ src, zoom = [1.06, 1], pos = "50% 50%", dur }) => {
  const frame = useFrame30();
  const z = interpolate(frame, [0, dur], zoom, { extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ overflow: "hidden" }}>
      <Img src={clip(src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: pos, transform: `scale(${z})` }} />
    </AbsoluteFill>
  );
};

const Arrow: React.FC<{ dir: "up" | "down"; color: string }> = ({ dir, color }) => (
  <svg width="54" height="64" viewBox="0 0 54 64" style={{ transform: dir === "up" ? "none" : "rotate(180deg)" }}>
    <path d="M27 2 L52 30 H36 V62 H18 V30 H2 Z" fill={color} stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
  </svg>
);

const PanTag: React.FC<{ text: string; arrow?: "up" | "down"; color: string; y: number }> = ({ text, arrow, color, y }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps, 2);
  const bob = arrow ? Math.sin(frame / 4) * 6 * (arrow === "up" ? -1 : 1) : 0;
  return (
    <div style={{
      position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center",
      transform: `scale(${p}) rotate(-2deg)`, opacity: p,
    }}>
      <div style={{
        display: "flex", alignItems: "center", gap: 18, background: color, color: "#fff", fontFamily: TITLE,
        fontSize: 76, padding: "16px 36px", borderRadius: 22, border: "5px solid #fff", boxShadow: "0 10px 30px rgba(0,0,0,.35)",
      }}>
        {text}
        {arrow && <span style={{ transform: `translateY(${bob}px)`, display: "flex" }}><Arrow dir={arrow} color={arrow === "down" ? "#2FB36B" : "#E5483A"} /></span>}
      </div>
    </div>
  );
};

const NameTag: React.FC<{ name: string; sub: string; color: string; top: number; delay?: number }> = ({ name, sub, color, top, delay = 2 }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps, delay);
  return (
    <div style={{
      position: "absolute", left: 60, top, transform: `translateX(${(1 - p) * -80}px)`, opacity: Math.min(1, p * 1.4),
      display: "flex", alignItems: "stretch", boxShadow: "0 10px 28px rgba(0,0,0,.35)", borderRadius: 18, overflow: "hidden",
    }}>
      <div style={{ background: color, color: "#fff", fontFamily: TITLE, fontSize: 72, padding: "12px 28px" }}>{name}</div>
      <div style={{ background: "rgba(255,255,255,.95)", color: COL.ink, fontFamily: BODY, fontSize: 40, padding: "0 24px", display: "flex", alignItems: "center" }}>{sub}</div>
    </div>
  );
};

const Split: React.FC<{ splitAt: number; dur: number; notags?: boolean; a: any; b: any }> = ({ splitAt, dur, notags, a, b }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [splitAt, splitAt + 9], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const topH = 1920 - 960 * k;
  return (
    <AbsoluteFill style={{ background: "#fff" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: topH, overflow: "hidden" }}>
        <KenBurns src={a.src} zoom={a.zoom || [1.1, 1.0]} pos={a.pos || "50% 50%"} dur={dur} />
      </div>
      <div style={{ position: "absolute", left: 0, top: topH + 6, width: 1080, height: 960, overflow: "hidden", transform: `translateY(${(1 - k) * 200}px)` }}>
        <KenBurns src={b.src} zoom={b.zoom || [1.0, 1.1]} pos={b.pos || "50% 50%"} dur={dur} />
      </div>
      {!notags && <Sequence from={0}><NameTag name={a.name} sub={a.sub} color={col(a.color || "a")} top={interpolate(k, [0, 1], [1120, 790])} /></Sequence>}
      {!notags && <Sequence from={splitAt}><NameTag name={b.name} sub={b.sub} color={col(b.color || "b")} top={1010} /></Sequence>}
    </AbsoluteFill>
  );
};

const Flash: React.FC<{ every: number; srcs: any[] }> = ({ every, srcs }) => {
  const frame = useFrame30();
  const n = Math.floor(frame / Math.max(1, Math.round(every * 30)));
  const rot = [-3, 2.5, -1.5, 3, -2.5, 1.5, -3][n % 7];
  return (
    <AbsoluteFill style={{ transform: `rotate(${rot}deg) scale(1.12)` }}>
      <Img src={clip(srcs[n % srcs.length].src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: srcs[n % srcs.length].pos || "50% 50%" }} />
    </AbsoluteFill>
  );
};

// 小图（网图、横拍照片）不铺满放大：左右铺满宽度，上下用它自己的模糊版垫底；前景慢推
const PhotoBlur: React.FC<{ src: string; dur: number; zoom?: number[]; cy?: number; dim?: number }> = ({ src, dur, zoom = [1.0, 1.06], cy = 860, dim = 0.78 }) => {
  const frame = useFrame30();
  const z = interpolate(frame, [0, dur], zoom, { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Img src={clip(src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", filter: `blur(${dim < 0.5 ? 70 : 42}px) brightness(${dim})`, transform: "scale(1.25)" }} />
      <div style={{ position: "absolute", left: 0, top: cy, width: 1080, transform: `translateY(-50%) scale(${z})`, boxShadow: "0 18px 60px rgba(0,0,0,.45)" }}>
        <Img src={clip(src)} style={{ width: 1080, display: "block" }} />
      </div>
    </AbsoluteFill>
  );
};

// 11.26 两张横拍小图上下叠放（学校：小学先出，说到初中时第二张从下面滑上来）。
// 都按原比例铺满宽度（不放大裁切，小图不糊），背后垫第一张的模糊版；各自慢推
const PhotoStack: React.FC<{ a: any; b: any; bAt: number; dur: number }> = ({ a, b, bAt, dur }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [bAt, bAt + 10], [0, 1], { ...CL, easing: EO });
  const za = interpolate(frame, [0, dur], [1.0, 1.05], CL);
  const zb = interpolate(frame, [bAt, dur], [1.0, 1.04], CL);
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Img src={clip(a.src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", filter: "blur(42px) brightness(.78)", transform: "scale(1.25)" }} />
      <div style={{ position: "absolute", left: 0, top: a.top, width: 1080, height: a.h, overflow: "hidden", boxShadow: "0 18px 60px rgba(0,0,0,.45)" }}>
        <Img src={clip(a.src)} style={{ width: 1080, height: a.h, display: "block", objectFit: "cover", objectPosition: a.pos || "50% 50%", transform: `scale(${za})`, transformOrigin: a.origin || "50% 50%" }} />
      </div>
      {frame >= bAt && (
        <div style={{ position: "absolute", left: 0, top: b.top + (1 - k) * 1100, width: 1080, height: b.h, overflow: "hidden", boxShadow: "0 -10px 50px rgba(0,0,0,.4)" }}>
          <Img src={clip(b.src)} style={{ width: 1080, height: b.h, display: "block", objectFit: "cover", objectPosition: b.pos || "50% 50%", transform: `scale(${zb})`, transformOrigin: b.origin || "50% 50%" }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

// 插入视频慢推：zoom=[起, 止]，整段匀速变化（像镜头慢慢往前凑）
const Creep: React.FC<{ zoom?: number[]; dur: number; children: React.ReactNode }> = ({ zoom, dur, children }) => {
  const frame = useFrame30();
  const z = zoom ? interpolate(frame, [0, dur], zoom, { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.sin) }) : 1;
  return <AbsoluteFill style={{ transform: `scale(${z})` }}>{children}</AbsoluteFill>;
};

// 插入画面的轻叠化：fi/fo 是淡入/淡出的帧数（30 帧当量），相邻插入之间不加，免得闪回底层
const Dissolve: React.FC<{ dur: number; fi?: number; fo?: number; children: React.ReactNode }> = ({ dur, fi = 0, fo = 0, children }) => {
  const frame = useFrame30();
  const a = fi ? interpolate(frame, [0, fi], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  const b = fo ? interpolate(frame, [dur - fo, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) : 1;
  return <AbsoluteFill style={{ opacity: Math.min(a, b) }}>{children}</AbsoluteFill>;
};

const Inserts: React.FC = () => {
  const tl = useTL();
  return (
  <>
    {tl.ins.map((it: any, i) => {
      const from = f(it.t0), dur = f(it.t1) - f(it.t0);
      const d30 = f30(it.t1) - f30(it.t0);
      let body: React.ReactNode = null;
      if (it.kind === "video") body = <Punch on={it.punch}><Creep zoom={it.zoom} dur={d30}><OffthreadVideo src={clip(it.src)} trimBefore={f(it.from)} playbackRate={it.rate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />{it.shade ? <AbsoluteFill style={{ background: `rgba(0,0,0,${it.shade})` }} /> : null}</Creep></Punch>;
      if (it.kind === "img") body = (
        <Punch on={it.punch}>
          <KenBurns src={it.src} zoom={it.zoom} pos={it.pos} dur={d30} />
          {it.tag && <PanTag text={it.tag.text} arrow={it.tag.arrow} color={col(it.tag.color)} y={760} />}
          {it.ring && <Ring dur={d30} />}
        </Punch>
      );
      if (it.kind === "split") body = <Split splitAt={f30(it.split_at) - f30(it.t0)} dur={d30} notags={!!it.notags} a={it.a} b={it.b} />;
      if (it.kind === "flash") body = <Flash every={it.every} srcs={it.srcs} />;
      if (it.kind === "table") body = <TableCard dur={d30} o={it} />;
      if (it.kind === "split2") body = <Split2 a={it.a} b={it.b} splitAt={f30(it.split_at) - f30(it.t0)} dur={d30} />;
      if (it.kind === "pan") body = <Pan src={it.src} h={it.h} x0={it.x0} x1={it.x1} y={it.y} dur={d30} />;
      if (it.kind === "stack2") body = <Stack2 a={it.a} b={it.b} bAt={f30(it.b_at) - f30(it.t0)} dur={d30} />;
      if (it.kind === "photo") body = <PhotoBlur src={it.src} dur={d30} zoom={it.zoom} cy={it.cy} dim={it.dim} />;
      if (it.kind === "pstack") body = <PhotoStack a={it.a} b={it.b} bAt={f30(it.b_at) - f30(it.t0)} dur={d30} />;
      if (it.kind === "plan") body = <PlanFull o={it} dur={d30} />;
      if (it.kind === "planhl") body = <PlanHL o={it} dur={d30} />;
      if (it.kind === "plan2") body = <PlanIntro o={it} dur={d30} />;
      if (it.kind === "planwind") body = <PlanWind o={it} dur={d30} />;
      if (it.fi || it.fo) body = <Dissolve dur={d30} fi={it.fi} fo={it.fo}>{body}</Dissolve>;
      return <Sequence key={i} from={from} durationInFrames={dur}>{body}</Sequence>;
    })}
  </>
  );
};

/* ---------- 叠加包装 ---------- */
// 第 0 帧就在的大标题：small 小标签，big 主标题，hl 是 big 里要标黄的词
const Cover: React.FC<{ dur: number; small?: string; big: string; hl?: string; size?: number }> = ({ dur, small, big, hl, size = 168 }) => {
  const k = hl ? big.indexOf(hl) : -1;
  const frame = useFrame30();
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const breathe = 1 + Math.sin(frame / 9) * 0.012;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 150, display: "flex", flexDirection: "column", alignItems: "center", gap: 18, opacity: out }}>
      {small && <div style={{ fontFamily: BODY, fontSize: 44, color: "#fff", background: "rgba(22,24,28,.78)", padding: "10px 28px", borderRadius: 40, letterSpacing: 2 }}>
        {small}
      </div>}
      <div style={{
        fontFamily: TITLE, fontSize: size, lineHeight: 1.05, color: "#fff", whiteSpace: "nowrap", transform: `scale(${breathe}) rotate(-2deg)`,
        WebkitTextStroke: `14px ${COL.ink}`, paintOrder: "stroke fill", textShadow: "0 12px 30px rgba(0,0,0,.45)",
      }}>
        {k < 0 ? big : <>{big.slice(0, k)}<span style={{ color: COL.hl }}>{hl}</span>{big.slice(k + hl!.length)}</>}
      </div>
    </div>
  );
};

const StopSign: React.FC<{ text?: string }> = ({ text = "停" }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const wob = Math.sin(frame / 3) * 4 * Math.max(0, 1 - frame / 20);
  return (
    <div style={{ position: "absolute", left: 48, top: 560, transform: `scale(${p}) rotate(${-8 + wob}deg)` }}>
      <svg width="230" height="230" viewBox="0 0 100 100">
        <polygon points="30,2 70,2 98,30 98,70 70,98 30,98 2,70 2,30" fill="#E23B2E" stroke="#fff" strokeWidth="5" />
        <text x="50" y="66" textAnchor="middle" fontFamily={TITLE} fontSize="46" fill="#fff">{text}</text>
      </svg>
    </div>
  );
};

const Chip: React.FC<{ text: string; y: number; dur: number }> = ({ text, y, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const out = interpolate(frame, [dur - 5, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center", opacity: out }}>
      <div style={{ transform: `scale(${p}) rotate(-1.5deg)`, fontFamily: TITLE, fontSize: 80, color: COL.ink, background: COL.hl, padding: "12px 40px", borderRadius: 20, border: "5px solid #fff", boxShadow: "0 10px 26px rgba(0,0,0,.3)" }}>
        {text}
      </div>
    </div>
  );
};

const Same: React.FC<{ items: [number, string][]; t0: number; dur: number }> = ({ items, t0, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 56, top: 215, display: "flex", flexDirection: "column", gap: 16, opacity: out }}>
      {items.map(([t, s], i) => {
        const p = pop(frame, fps, f30(t) - f30(t0));
        return (
          <div key={i} style={{
            display: "flex", alignItems: "center", gap: 14, transform: `translateX(${(1 - p) * -60}px)`, opacity: Math.min(1, p * 1.5),
            fontFamily: TITLE, fontSize: 64, color: "#fff", background: "rgba(22,24,28,.82)", padding: "8px 28px 8px 16px", borderRadius: 16, alignSelf: "flex-start",
          }}>
            <svg width="50" height="50" viewBox="0 0 50 50"><circle cx="25" cy="25" r="23" fill={COL.hl} /><path d="M13 26 L22 34 L37 17" stroke={COL.ink} strokeWidth="6" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
            {s}
          </div>
        );
      })}
    </div>
  );
};

const BridgeLabel: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps, 3);
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 56, top: 180, opacity: out * Math.min(1, p * 1.5), transform: `translateY(${(1 - p) * -30}px)` }}>
      <div style={{ fontFamily: TITLE, fontSize: 66, color: COL.ink, background: "#fff", padding: "12px 30px", borderRadius: 18, boxShadow: "0 10px 26px rgba(0,0,0,.3)", display: "flex", alignItems: "center", gap: 16 }}>
        <svg width="56" height="40" viewBox="0 0 56 40"><path d="M2 20 H44 M30 6 L46 20 L30 34" stroke={COL.a} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
        {text}
      </div>
    </div>
  );
};

const Three: React.FC<{ items: string[] }> = ({ items }) => {
  const frame = useFrame30();
  const fps = 30;
  const cols = [COL.a, COL.c, COL.b];
  return (
    <div style={{ position: "absolute", left: 40, width: 880, top: 1150, display: "flex", justifyContent: "space-between" }}>
      {items.map((s, i) => {
        const p = pop(frame, fps, i * 4);
        return (
          <div key={i} style={{ width: 280, display: "flex", flexDirection: "column", alignItems: "center", gap: 6, transform: `scale(${p}) translateY(${(1 - p) * 40}px)` }}>
            <div style={{ width: 118, height: 118, borderRadius: 60, background: cols[i], border: "6px solid #fff", color: "#fff", fontFamily: TITLE, fontSize: 84, display: "flex", alignItems: "center", justifyContent: "center", boxShadow: "0 8px 22px rgba(0,0,0,.35)" }}>{i + 1}</div>
            <div style={{ fontFamily: TITLE, fontSize: 50, color: "#fff", WebkitTextStroke: `9px ${COL.ink}`, paintOrder: "stroke fill", whiteSpace: "nowrap" }}>{s}</div>
          </div>
        );
      })}
    </div>
  );
};

/* 户型实拍：片头大字、左上户型牌、免责小字、房间标签 */
const TourTitle: React.FC<{ small: string; big: string; color: string; dur: number }> = ({ small, big, color, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center", opacity: out }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 14, transform: `scale(${0.8 + 0.2 * p})`, opacity: Math.min(1, p * 1.5) }}>
        <div style={{ fontFamily: BODY, fontSize: 48, color: "#fff", background: color, padding: "8px 28px", borderRadius: 40 }}>{small}</div>
        <div style={{ fontFamily: TITLE, fontSize: 156, color: "#fff", WebkitTextStroke: `14px ${COL.ink}`, paintOrder: "stroke fill", textShadow: "0 12px 30px rgba(0,0,0,.45)", whiteSpace: "nowrap" }}>{big}</div>
      </div>
    </AbsoluteFill>
  );
};

const Badge: React.FC<{ text: string; dur: number; label?: string; color?: string }> = ({ text, dur, label = "实拍", color }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps, 30);
  return (
    <div style={{ position: "absolute", left: 50, top: 205, transform: `translateX(${(1 - p) * -60}px)`, opacity: Math.min(1, p * 1.5),
      display: "flex", borderRadius: 16, overflow: "hidden", boxShadow: "0 8px 22px rgba(0,0,0,.3)" }}>
      <div style={{ background: col(color || "a"), color: "#fff", fontFamily: TITLE, fontSize: 52, padding: "8px 20px" }}>{label}</div>
      <div style={{ background: "rgba(255,255,255,.95)", color: COL.ink, fontFamily: TITLE, fontSize: 52, padding: "8px 22px" }}>{text}</div>
    </div>
  );
};

const Note: React.FC<{ text: string }> = ({ text }) => (
  <div style={{ position: "absolute", left: 50, top: 292, fontFamily: BODY, fontSize: 34, color: "#fff", background: "rgba(22,24,28,.62)", padding: "6px 18px", borderRadius: 12 }}>
    {text}
  </div>
);

const Room: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const out = interpolate(frame, [dur - 5, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 1180, display: "flex", justifyContent: "center", opacity: out }}>
      <div style={{ transform: `scale(${p}) rotate(-1.5deg)`, display: "flex", alignItems: "center", gap: 14, fontFamily: TITLE, fontSize: 74, color: COL.ink,
        background: "#fff", padding: "10px 34px 10px 22px", borderRadius: 50, boxShadow: "0 10px 26px rgba(0,0,0,.35)" }}>
        <svg width="46" height="58" viewBox="0 0 46 58"><path d="M23 56 C23 56 3 34 3 21 A20 20 0 0 1 43 21 C43 34 23 56 23 56 Z" fill={COL.a} /><circle cx="23" cy="21" r="8" fill="#fff" /></svg>
        {text}
      </div>
    </div>
  );
};

/* ---------- 全片新增包装 ---------- */
// 章节号：先在画面中间亮大号，再缩到左上角常驻
const Chapter: React.FC<{ n: number; text: string; color: string; dur: number }> = ({ n, text, color, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const k = interpolate(frame, [32, 44], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.inOut(Easing.cubic) });
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  const big = 1 - k;
  const x = interpolate(k, [0, 1], [540, 50]);
  const yy = interpolate(k, [0, 1], [700, 116]);
  const sc = interpolate(k, [0, 1], [1, 0.46]) * p;
  return (
    <div style={{ position: "absolute", left: x, top: yy, transform: `translate(${-50 * big}%, 0) scale(${sc})`, transformOrigin: "0 0", opacity: out }}>
      <div style={{ display: "flex", alignItems: "center", gap: 18, background: "rgba(255,255,255,.96)", padding: "14px 34px 14px 16px", borderRadius: 80, boxShadow: "0 12px 30px rgba(0,0,0,.35)", whiteSpace: "nowrap" }}>
        <div style={{ width: 110, height: 110, borderRadius: 60, background: color, color: "#fff", fontFamily: TITLE, fontSize: 80, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</div>
        <div style={{ fontFamily: TITLE, fontSize: 96, color: COL.ink }}>{text}</div>
      </div>
    </div>
  );
};

// 飘字：贴在实拍上的关键词，逐个弹出
const Floats: React.FC<{ items: [number, string, number, number][]; t0: number; dur: number }> = ({ items, t0, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const out = interpolate(frame, [dur - 5, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <>
      {items.map(([t, s, x, yy], i) => {
        const p = pop(frame, fps, f30(t) - f30(t0));
        const bob = Math.sin((frame + i * 9) / 10) * 5;
        return (
          <div key={i} style={{ position: "absolute", left: x, top: yy + bob, transform: `scale(${p}) rotate(${[-4, 3, -2][i % 3]}deg)`, opacity: out * Math.min(1, p * 1.5),
            fontFamily: TITLE, fontSize: 78, color: COL.ink, background: COL.hl, padding: "10px 30px", borderRadius: 18, border: "5px solid #fff", boxShadow: "0 10px 26px rgba(0,0,0,.3)", whiteSpace: "nowrap" }}>
            {s}
          </div>
        );
      })}
    </>
  );
};

// 大字冲击（全片 2 处），放在画面上半，不压脸
const Slam: React.FC<{ lines: string[]; hl: number; dur: number }> = ({ lines, hl, dur }) => {
  const frame = useFrame30();
  const s = interpolate(frame, [0, 5, 9], [2.2, 0.94, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) });
  const shake = frame < 9 ? Math.sin(frame * 3) * (9 - frame) : 0;
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 215, display: "flex", flexDirection: "column", alignItems: "center", opacity: out,
      transform: `translateX(${shake}px) scale(${s}) rotate(-2deg)` }}>
      {lines.map((l, i) => (
        <div key={i} style={{ fontFamily: TITLE, fontSize: 132, lineHeight: 1.1, color: i === hl ? COL.hl : "#fff", WebkitTextStroke: `13px ${COL.ink}`, paintOrder: "stroke fill", textShadow: "0 12px 30px rgba(0,0,0,.45)", whiteSpace: "nowrap" }}>{l}</div>
      ))}
    </div>
  );
};

// 两盘对照小表：每行一个盘
const Compare: React.FC<{ rows: [number, string, string, string][]; t0: number; dur: number }> = ({ rows, t0, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 50, top: 215, display: "flex", flexDirection: "column", gap: 14, opacity: out }}>
      {rows.map(([t, name, text, color], i) => {
        const p = pop(frame, fps, f30(t) - f30(t0));
        return (
          <div key={i} style={{ display: "flex", borderRadius: 16, overflow: "hidden", boxShadow: "0 8px 22px rgba(0,0,0,.3)", alignSelf: "flex-start",
            transform: `translateX(${(1 - p) * -80}px)`, opacity: Math.min(1, p * 1.5) }}>
            <div style={{ background: col(color), color: "#fff", fontFamily: TITLE, fontSize: 60, padding: "8px 22px" }}>{name}</div>
            <div style={{ background: "rgba(255,255,255,.96)", color: COL.ink, fontFamily: TITLE, fontSize: 60, padding: "8px 26px" }}>{text}</div>
          </div>
        );
      })}
    </div>
  );
};

// 参数卡：数字放大
const Stats: React.FC<{ items: [number, string, string][]; t0: number; color: string }> = ({ items, t0, color }) => {
  const frame = useFrame30();
  const fps = 30;
  return (
    <div style={{ position: "absolute", left: 60, right: 140, top: 560, display: "flex", flexDirection: "column", gap: 22 }}>
      {items.map(([t, k, v], i) => {
        const p = pop(frame, fps, f30(t) - f30(t0));
        return (
          <div key={i} style={{ display: "flex", alignItems: "baseline", gap: 20, alignSelf: "flex-start", background: "rgba(255,255,255,.95)", padding: "8px 34px", borderRadius: 20,
            borderLeft: `14px solid ${color}`, boxShadow: "0 10px 26px rgba(0,0,0,.3)", transform: `scale(${p})`, transformOrigin: "0 50%" }}>
            <span style={{ fontFamily: TITLE, fontSize: 56, color: COL.ink }}>{k}</span>
            <span style={{ fontFamily: TITLE, fontSize: 108, color }}>{v}</span>
          </div>
        );
      })}
    </div>
  );
};

// 价签：晃一晃的"单价"吊牌
const PriceTag: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const swing = Math.sin(frame / 5) * 14 * Math.exp(-frame / 30);
  const out = interpolate(frame, [dur - 5, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 70, top: 470, transformOrigin: "60px 0", transform: `rotate(${-12 + swing}deg) scale(${p})`, opacity: out }}>
      <svg width="300" height="230" viewBox="0 0 300 230">
        <line x1="60" y1="0" x2="60" y2="58" stroke="#fff" strokeWidth="5" />
        <path d="M20 70 L60 40 L280 40 Q292 40 292 52 L292 208 Q292 220 280 220 L60 220 L20 190 Z" fill={COL.hl} stroke={COL.ink} strokeWidth="6" />
        <circle cx="58" cy="70" r="10" fill={COL.ink} />
        <text x="175" y="160" textAnchor="middle" fontFamily={TITLE} fontSize="84" fill={COL.ink}>{text}</text>
      </svg>
    </div>
  );
};

// 沙盘推近时圈出一栋
const Ring: React.FC<{ dur: number }> = ({ dur }) => {
  const frame = useFrame30();
  const d = interpolate(frame, [dur * 0.45, dur * 0.8], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <svg width="1080" height="1920" style={{ position: "absolute", left: 0, top: 0 }}>
      <ellipse cx="540" cy="900" rx="230" ry="330" fill="none" stroke={COL.hl} strokeWidth="12" strokeDasharray="1800" strokeDashoffset={1800 * (1 - d)} strokeLinecap="round" />
    </svg>
  );
};

// 对照表预览：只露表头和比较项，内容虚化
// o: { title, cols: [{name, color}], rows: [比较项…], foot, bg }
const TableCard: React.FC<{ dur: number; o: any }> = ({ dur, o }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const rows: string[] = o.rows || [];
  const cols: any[] = o.cols || [];
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ filter: "blur(18px) brightness(.7)", transform: "scale(1.1)" }}>
        {o.bg && <Img src={clip(o.bg)} style={{ width: "100%", height: "100%", objectFit: "cover" }} />}
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 70, right: 70, top: 300, background: "#FBF8F2", borderRadius: 28, padding: "36px 34px", boxShadow: "0 24px 60px rgba(0,0,0,.45)",
        transform: `translateY(${(1 - p) * 900}px) rotate(${(1 - p) * 6 - 1}deg)` }}>
        <div style={{ fontFamily: TITLE, fontSize: 70, color: COL.ink, textAlign: "center" }}>{o.title}</div>
        <div style={{ display: "flex", marginTop: 26, gap: 12 }}>
          <div style={{ flex: 1.3 }} />
          {cols.map((c, j) => (
            <div key={j} style={{ flex: 1, background: col(c.color || (j ? "b" : "a")), color: "#fff", fontFamily: TITLE, fontSize: 50, textAlign: "center", borderRadius: 12, padding: "8px 0" }}>{c.name}</div>
          ))}
        </div>
        {rows.map((r, i) => (
          <div key={i} style={{ display: "flex", gap: 12, marginTop: 14, alignItems: "center", opacity: interpolate(frame, [12 + i * 3, 18 + i * 3], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp" }) }}>
            <div style={{ flex: 1.3, fontFamily: BODY, fontSize: 36, color: COL.ink }}>{r}</div>
            {cols.map((_, j) => (
              <div key={j} style={{ flex: 1, height: 58, borderRadius: 10, background: "#E9E3D8", display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                <div style={{ filter: "blur(7px)", fontFamily: BODY, fontSize: 34, color: "#555" }}>{["适合谁看", "要不要选", "细节对比"][(i + j) % 3]}</div>
              </div>
            ))}
          </div>
        ))}
        {o.foot && <div style={{ marginTop: 26, textAlign: "center", fontFamily: BODY, fontSize: 34, color: "#8A8172" }}>{o.foot}</div>}
      </div>
    </AbsoluteFill>
  );
};

// 评论区卡：箭头指向右侧评论按钮（y≈1215）
const CommentCard: React.FC<{ code: string; dur: number }> = ({ code, dur }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  const nudge = Math.sin(frame / 4) * 10;
  const out = interpolate(frame, [dur - 6, dur], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });
  return (
    <div style={{ position: "absolute", left: 90, top: 1130, display: "flex", alignItems: "center", gap: 16, opacity: out, transform: `scale(${p})`, transformOrigin: "100% 50%" }}>
      <div style={{ fontFamily: TITLE, fontSize: 76, color: COL.ink, background: COL.hl, padding: "12px 34px", borderRadius: 22, border: "5px solid #fff", boxShadow: "0 10px 26px rgba(0,0,0,.35)", whiteSpace: "nowrap" }}>
        评论区打「{code}」
      </div>
      <svg width="110" height="70" viewBox="0 0 110 70" style={{ transform: `translateX(${nudge}px)` }}>
        <path d="M4 35 H84 M60 10 L96 35 L60 60" stroke="#fff" strokeWidth="14" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        <path d="M4 35 H84 M60 10 L96 35 L60 60" stroke={COL.a} strokeWidth="7" fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </div>
  );
};

const DmCard: React.FC<{ text: string }> = ({ text }) => {
  const frame = useFrame30();
  const fps = 30;
  const p = pop(frame, fps);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: 200, display: "flex", justifyContent: "center" }}>
      <div style={{ transform: `scale(${p}) rotate(-1.5deg)`, display: "flex", alignItems: "center", gap: 16, fontFamily: TITLE, fontSize: 70, color: "#fff", background: COL.a,
        padding: "14px 36px", borderRadius: 22, border: "5px solid #fff", boxShadow: "0 10px 26px rgba(0,0,0,.35)", whiteSpace: "nowrap" }}>
        <svg width="62" height="52" viewBox="0 0 62 52"><path d="M6 6 H56 V38 H24 L12 48 V38 H6 Z" fill="#fff" /><circle cx="20" cy="22" r="4" fill={COL.a} /><circle cx="31" cy="22" r="4" fill={COL.a} /><circle cx="42" cy="22" r="4" fill={COL.a} /></svg>
        {text}
      </div>
    </div>
  );
};

/* ---------- 素版文字（这条用）：不加底框、不弹跳，白字 + 柔阴影 ---------- */
// 动效：入场"从模糊到清楚 + 轻轻上浮"（标题逐字、数字从左往右擦出），出场"往上飘 + 淡出 + 轻模糊"
const SOFT = "0 4px 4px rgba(0,0,0,.92), 0 0 3px rgba(0,0,0,.8), 0 6px 22px rgba(0,0,0,.62), 0 0 46px rgba(0,0,0,.32)";   // 11.27 加重（白墙天空上淡阴影看不清）
const CL = { extrapolateLeft: "clamp", extrapolateRight: "clamp" } as const;
const EO = Easing.bezier(0.22, 1, 0.36, 1);
// k：入场进度 0→1；o：出场进度 0→1（最后 outLen 帧）
const io = (frame: number, dur: number, delay = 0, inLen = 12, outLen = 8) => ({
  k: interpolate(frame - delay, [0, inLen], [0, 1], { ...CL, easing: EO }),
  o: interpolate(frame, [dur - outLen, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) }),
});
const ioStyle = ({ k, o }: { k: number; o: number }, rise = 18): React.CSSProperties => ({
  opacity: k * (1 - o), transform: `translateY(${(1 - k) * rise - o * 14}px)`, filter: `blur(${(1 - k) * 8 + o * 6}px)`,
});
// 从左往右擦出（clip-path 四周留 40px 给阴影）
const wipe = (k: number): React.CSSProperties => ({ clipPath: `inset(-40px calc(${(1 - k) * 100}% - ${k * 40}px) -40px -40px)` });

// 逐字出现：每个字错开 step 帧；出场一起往上飘
const Chars: React.FC<{ text: string; dur: number; delay?: number; step?: number; hl?: [number, number]; hlColor?: string }> = ({ text, dur, delay = 0, step = 2, hl, hlColor }) => {
  const frame = useFrame30();
  return (
    <>
      {Array.from(text).map((ch, i) => (
        <span key={i} style={{ display: "inline-block", whiteSpace: "pre", color: hl && i >= hl[0] && i < hl[1] ? hlColor : undefined, ...ioStyle(io(frame, dur, delay + i * step, 12, 8), 22) }}>{ch}</span>
      ))}
    </>
  );
};

// 标题：小字一行 + 大字逐字（hl 标色）。第 0 帧就要看得到字，所以 delay 给负数、从半透明起步
const Head: React.FC<{ small: string; big: string; hl?: string; dur: number; y?: number; instant?: boolean }> = ({ small, big, hl, dur, y = 150, instant }) => {
  const frame = useFrame30();
  const k = hl ? big.indexOf(hl) : -1;
  const d0 = instant ? -40 : 0;   // 片头第 0 帧的标题直接完整出现，只保留出场
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", color: "#fff", textShadow: SOFT }}>
      <div style={{ fontFamily: "SHSM", fontSize: 46, letterSpacing: 6, ...ioStyle(io(frame, dur, d0 - 4, 10, 8)) }}>{small}</div>
      <div style={{ fontFamily: TITLE, fontSize: 132, lineHeight: 1.15, marginTop: 6, whiteSpace: "nowrap" }}>
        <Chars text={big} dur={dur} delay={d0 - 3} step={1.6} hl={k < 0 ? undefined : [k, k + hl!.length]} hlColor={COL.hl} />
      </div>
    </div>
  );
};

// 左上地点：竖线先长出来，字从左擦出
const Place: React.FC<{ top: string; name: string; dur: number; y?: number; size?: number }> = ({ top, name, dur, y = 150, size = 64 }) => {
  const frame = useFrame30();
  const bar = interpolate(frame, [0, 10], [0, 1], { ...CL, easing: EO });
  const t = io(frame, dur, 4, 12, 8);
  return (
    <div style={{ position: "absolute", left: 60, top: y, display: "flex", gap: 18, color: "#fff", textShadow: SOFT, opacity: 1 - t.o, transform: `translateY(${-t.o * 14}px)` }}>
      <div style={{ width: 6, background: "#fff", borderRadius: 3, boxShadow: SOFT, transform: `scaleY(${bar})`, transformOrigin: "50% 0" }} />
      <div style={{ ...wipe(t.k), filter: `blur(${(1 - t.k) * 6}px)` }}>
        <div style={{ fontFamily: "SHSM", fontSize: Math.round(size * 0.56), letterSpacing: 4, color: YEL }}>{top}</div>
        <div style={{ fontFamily: TITLE, fontSize: size, lineHeight: 1.1 }}>{name}</div>
      </div>
    </div>
  );
};

// 段落标记：小字擦出 → 主题词逐字 → 色条长出；出场一起上飘
const Sec: React.FC<{ tag: string; n: string; text: string; color: string; dur: number }> = ({ tag, n, text, color, dur }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, 10, 8);
  const w = interpolate(frame, [10, 22], [0, 120], { ...CL, easing: EO });
  return (
    <div style={{ position: "absolute", left: 60, top: 150, color: "#fff", textShadow: SOFT }}>
      <div style={{ fontFamily: "SHSM", fontSize: 38, letterSpacing: 3, ...wipe(t.k), opacity: 1 - t.o, transform: `translateY(${-t.o * 14}px)` }}><span style={{ color }}>{tag}</span>　{n}</div>
      <div style={{ fontFamily: TITLE, fontSize: 82, lineHeight: 1.15, whiteSpace: "nowrap" }}><Chars text={text} dur={dur} delay={4} step={2} /></div>
      <div style={{ width: w, height: 8, background: color, borderRadius: 4, marginTop: 8, boxShadow: "0 3px 12px rgba(0,0,0,.35)", opacity: 1 - t.o }} />
    </div>
  );
};

// 数字批注：数字从左擦出（带一点模糊），说明晚 6 帧浮上来；居中的数字改成轻微缩放淡入
const Num: React.FC<{ v: string; cap?: string; x: number; y: number; color?: string; dur: number; align?: string; size?: number }> = ({ v, cap, x, y, color, dur, align = "left", size = 120 }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, 12, 8);
  const c = io(frame, dur, 6, 10, 8);
  const center = align === "center";
  const vs: React.CSSProperties = center
    ? { opacity: t.k * (1 - t.o), transform: `scale(${1.06 - 0.06 * t.k}) translateY(${-t.o * 14}px)`, filter: `blur(${(1 - t.k) * 8 + t.o * 6}px)` }
    : { ...wipe(t.k), opacity: 1 - t.o, transform: `translateY(${-t.o * 14}px)`, filter: `blur(${(1 - t.k) * 5 + t.o * 6}px)` };
  return (
    <div style={{ position: "absolute", left: center ? 0 : x, right: center ? 0 : undefined, top: y, textAlign: align as any, color: "#fff", textShadow: SOFT, whiteSpace: "nowrap" }}>
      <div style={{ fontFamily: TITLE, fontSize: size, lineHeight: 1, color: col(color || "#fff"), display: "inline-block", ...vs }}>{v}</div>
      {cap && <div style={{ fontFamily: "SHSM", fontSize: 40, marginTop: 10, letterSpacing: 2, ...ioStyle(c, 12) }}>{cap}</div>}
    </div>
  );
};

// 逐条出现的清单：每条前面的色线先长出来，字跟着从左擦出；出场整块上飘
const Lines: React.FC<{ title?: string; items: [number, string][]; t0: number; dur: number; color?: string; y?: number; size?: number }> = ({ title, items, t0, dur, color, y = 330, size = 62 }) => {
  const frame = useFrame30();
  const c = col(color || "hl");
  const all = io(frame, dur, 0, 10, 8);
  return (
    <div style={{ position: "absolute", left: 60, top: y, color: "#fff", textShadow: SOFT, opacity: 1 - all.o, transform: `translateY(${-all.o * 14}px)`, filter: `blur(${all.o * 6}px)` }}>
      {title && <div style={{ fontFamily: "SHSM", fontSize: 40, letterSpacing: 3, color: c, marginBottom: 14, opacity: all.k, filter: `blur(${(1 - all.k) * 6}px)`, transform: `translateY(${(1 - all.k) * 12}px)` }}>{title}</div>}
      {items.map(([t, s], i) => {
        const d = f30(t) - f30(t0);
        const dash = interpolate(frame - d, [0, 7], [0, 1], { ...CL, easing: EO });
        const k = interpolate(frame - d, [3, 15], [0, 1], { ...CL, easing: EO });
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: 18, fontFamily: TITLE, fontSize: size, lineHeight: 1.45, whiteSpace: "nowrap" }}>
            <div style={{ width: 26 * dash, height: 6, background: c, borderRadius: 3, opacity: dash }} />
            <div style={{ ...wipe(k), filter: `blur(${(1 - k) * 5}px)`, transform: `translateX(${(1 - k) * -8}px)` }}>{s}</div>
          </div>
        );
      })}
    </div>
  );
};

// 小字说明
const Small: React.FC<{ text: string; y: number; dur: number; size?: number }> = ({ text, y, dur, size = 32 }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, 12, 8);
  return <div style={{ position: "absolute", left: 60, top: y, fontFamily: "SHSM", fontSize: size, color: "#fff", textShadow: SOFT, ...ioStyle(t, 10), opacity: 0.92 * t.k * (1 - t.o) }}>{text}</div>;
};

// 房间标签：右上一行字，前面一小段横线先划出来，字从左擦出
const Spot: React.FC<{ text: string; dur: number }> = ({ text, dur }) => {
  const frame = useFrame30();
  const line = interpolate(frame, [0, 9], [0, 1], { ...CL, easing: EO });
  const t = io(frame, dur, 4, 12, 8);
  return (
    <div style={{ position: "absolute", right: 120, top: 165, display: "flex", alignItems: "center", gap: 14, color: "#fff", textShadow: SOFT, opacity: 1 - t.o, transform: `translateY(${-t.o * 14}px)` }}>
      <div style={{ width: 40 * line, height: 4, background: "#fff", borderRadius: 2, boxShadow: SOFT }} />
      <div style={{ fontFamily: TITLE, fontSize: 56, ...wipe(t.k), filter: `blur(${(1 - t.k) * 6}px)` }}>{text}</div>
    </div>
  );
};

// 口误更正：字幕下面一行小字，"口误"两个字用重点色
const Fix: React.FC<{ text: string; y: number; dur: number }> = ({ text, y, dur }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, 10, 8);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: "SHSM", fontSize: 36, color: "#fff", textShadow: SOFT, ...ioStyle(t, 10), opacity: t.k * (1 - t.o) }}>
      <span style={{ color: COL.hl }}>口误更正</span>　{text}
    </div>
  );
};

/* ---------- 11.17 楼中楼这条新写的积木：字写在白墙上（深色字 + 白色柔光），落定那一帧对准口播 ---------- */
const INK = "#231F1C";
const GLOW = "0 0 3px rgba(255,255,255,.95), 0 0 14px rgba(255,255,255,.85), 0 0 34px rgba(255,255,255,.6)";
const inkStyle = (ink?: string): React.CSSProperties => (ink === "light" ? { color: "#fff", textShadow: SOFT } : { color: INK, textShadow: GLOW });
const LAND = 10;   // 入场 10 帧（30 帧当量）：落定时间 = t0 + 1/3 秒，时间线里 t0 = 说到的时间 - LAND/30

// 墙上大字：tag 小标签（好处①/坑①）先擦出，主词从左往右写出来带一点模糊；出场上飘淡出
const Wall: React.FC<{ tag?: string; text: string; color?: string; x: number; y: number; size?: number; ink?: string; dur: number; align?: string; tc?: string }> = ({ tag, text, color, x, y, size = 150, ink, dur, align = "left", tc }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, LAND, 8);
  const g = io(frame, dur, 0, 7, 8);
  const center = align === "center";
  return (
    <div style={{ position: "absolute", left: center ? 0 : x, right: center ? 0 : undefined, top: y, textAlign: align as any, whiteSpace: "nowrap", opacity: 1 - t.o, transform: `translateY(${-t.o * 16}px)`, filter: `blur(${t.o * 6}px)` }}>
      {tag && <div><span style={{ fontFamily: TITLE, fontSize: 46, letterSpacing: 4, color: col(color || "a"), textShadow: ink === "light" ? SOFT : GLOW, display: "inline-block", ...wipe(g.k) }}>{tag}</span></div>}
      <div style={{ fontFamily: TITLE, fontSize: size, lineHeight: 1.08, ...inkStyle(ink), ...(tc ? { color: col(tc) } : {}) }}>
        <span style={{ display: "inline-block", ...wipe(t.k), filter: `blur(${(1 - t.k) * 6}px)` }}>{text}</span>
      </div>
    </div>
  );
};

// 小字说明（墙上版）
const InkSmall: React.FC<{ text: string; x?: number; y: number; ink?: string; dur: number }> = ({ text, x = 60, y, ink, dur }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, 12, 8);
  return <div style={{ position: "absolute", left: x, top: y, fontFamily: TITLE, fontSize: 52, ...inkStyle(ink), ...ioStyle(t, 10) }}>{text}</div>;
};

// 算式：第一行写出来，第二行数字从 0 滚到 v，在 land（成片秒）落定
const Calc: React.FC<{ a: string; v: number; pre?: string; unit?: string; cap?: string; land: number; t0: number; x: number; y: number; color?: string; ink?: string; dur: number; top?: string; aT?: number }> = ({ a, v, pre = "≈", unit = "", cap, land, t0, x, y, color, ink, dur, top, aT }) => {
  const frame = useFrame30();
  const t = io(frame, dur, aT !== undefined ? f30(aT) - f30(t0) - LAND : 0, LAND, 8);
  const tt = io(frame, dur, 0, LAND, 8);
  const L = f30(land) - f30(t0);
  const r = interpolate(frame, [L - 14, L], [0, 1], { ...CL, easing: EO });
  const c2 = io(frame, dur, L - 2, 10, 8);
  return (
    <div style={{ position: "absolute", left: x, top: y, whiteSpace: "nowrap", opacity: 1 - t.o, transform: `translateY(${-t.o * 16}px)`, filter: `blur(${t.o * 6}px)` }}>
      {top && <div style={{ fontFamily: TITLE, fontSize: 56, marginBottom: 6, ...inkStyle(ink), ...ioStyle(tt, 10) }}>{top}</div>}
      <div><span style={{ fontFamily: TITLE, fontSize: 66, display: "inline-block", ...inkStyle(ink), ...wipe(t.k) }}>{a}</span></div>
      <div style={{ fontFamily: TITLE, fontSize: 150, lineHeight: 1.05, ...inkStyle(ink), opacity: interpolate(r, [0, 0.1], [0, 1], CL), filter: `blur(${(1 - r) * 4}px)` }}>
        <span style={{ fontSize: 96 }}>{pre} </span><span style={{ color: col(color || "a") }}>{Math.round(v * r)}</span><span style={{ fontSize: 66 }}> {unit}</span>
      </div>
      {cap && <div style={{ fontFamily: TITLE, fontSize: 54, marginTop: 6, ...inkStyle(ink), ...ioStyle(c2, 10) }}>{cap}</div>}
    </div>
  );
};

// 逐行加长的式子：tag 一行，items 每行在自己的时间落定，note 小字最后出
const Stack: React.FC<{ tag?: string; color?: string; items: [number, string, string?][]; note?: [number, string]; t0: number; x: number; y: number; size?: number; ink?: string; dur: number; align?: string }> = ({ tag, color, items, note, t0, x, y, size = 104, ink, dur, align = "left" }) => {
  const frame = useFrame30();
  const all = io(frame, dur, 0, 7, 8);
  const at = (t: number) => f30(t) - f30(t0) - LAND;
  return (
    <div style={{ position: "absolute", left: align === "center" ? 0 : x, right: align === "center" ? 0 : undefined, textAlign: align as any, top: y, whiteSpace: "nowrap", opacity: 1 - all.o, transform: `translateY(${-all.o * 16}px)`, filter: `blur(${all.o * 6}px)` }}>
      {tag && <div><span style={{ fontFamily: TITLE, fontSize: 52, letterSpacing: 4, color: col(color || "b"), textShadow: ink === "light" ? SOFT : GLOW, display: "inline-block", ...wipe(all.k) }}>{tag}</span></div>}
      {items.map(([t, s, c], i) => {
        const k = interpolate(frame - at(t), [0, LAND], [0, 1], { ...CL, easing: EO });
        return <div key={i} style={{ fontFamily: TITLE, fontSize: size, lineHeight: 1.12, ...inkStyle(ink), ...(c ? { color: col(c) } : {}) }}>
          <span style={{ display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)` }}>{s}</span></div>;
      })}
      {note && <div style={{ fontFamily: TITLE, fontSize: 54, marginTop: 8, ...inkStyle(ink), ...ioStyle(io(frame, dur, at(note[0]), 12, 8), 10) }}>{note[1]}</div>}
    </div>
  );
};

// 对号入座：tick 组每条前一个方框，字写出后打勾；strike 组字写出，到 mark 时一起划掉
const Check: React.FC<{ groups: any[]; t0: number; x: number; y: number; ink?: string; dur: number }> = ({ groups, t0, x, y, ink, dur }) => {
  const frame = useFrame30();
  const all = io(frame, dur, 0, 7, 8);
  const at = (t: number) => f30(t) - f30(t0) - LAND;
  return (
    <div style={{ position: "absolute", left: x, top: y, whiteSpace: "nowrap", opacity: 1 - all.o, transform: `translateY(${-all.o * 16}px)`, filter: `blur(${all.o * 6}px)` }}>
      {groups.map((g: any, gi: number) => {
        const c = col(g.color || "a");
        const tk = interpolate(frame - (at(g.items[0][0]) - 6), [0, 8], [0, 1], { ...CL, easing: EO });
        return (
          <div key={gi} style={{ marginBottom: 22 }}>
            <div><span style={{ fontFamily: TITLE, fontSize: 58, letterSpacing: 4, color: c, textShadow: GLOW, display: "inline-block", ...wipe(tk) }}>{g.title}</span></div>
            {g.items.map(([t, s]: [number, string], i: number) => {
              const k = interpolate(frame - at(t), [0, LAND], [0, 1], { ...CL, easing: EO });
              const tick = interpolate(frame - at(t) - LAND - 4, [0, 7], [0, 1], { ...CL, easing: EO });
              const strike = g.mark ? interpolate(frame - (f30(g.mark) - f30(t0)), [0, 8], [0, 1], { ...CL, easing: EO }) : 0;
              return (
                <div key={i} style={{ display: "flex", alignItems: "center", gap: 22, fontFamily: TITLE, fontSize: 84, lineHeight: 1.3, ...inkStyle(ink) }}>
                  {g.kind === "tick" && (
                    <svg width="60" height="60" viewBox="0 0 52 52" style={{ opacity: k, filter: "drop-shadow(0 0 6px rgba(255,255,255,.9))" }}>
                      <rect x="4" y="4" width="44" height="44" rx="4" fill="none" stroke={INK} strokeWidth="4.5" />
                      <path d="M12 27 L22 37 L42 14" fill="none" stroke={c} strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="48" strokeDashoffset={48 * (1 - tick)} />
                    </svg>
                  )}
                  <span style={{ position: "relative", display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)`, opacity: g.kind === "strike" ? 1 - 0.35 * strike : 1 }}>
                    {s}
                    {g.kind === "strike" && <span style={{ position: "absolute", left: -6, top: "52%", height: 8, borderRadius: 4, background: c, width: `calc((100% + 12px) * ${strike})`, opacity: strike > 0 ? 1 : 0 }} />}
                  </span>
                </div>
              );
            })}
          </div>
        );
      })}
    </div>
  );
};

// 私信模板：标题先出，每行“我家 ____ 口人”说到时写出、横线画出来；最后一行“发给主播”
const Fill: React.FC<{ title: string; rows: [number, string, string][]; end?: [number, string]; t0: number; x: number; y: number; ink?: string; dur: number; color?: string }> = ({ title, rows, end, t0, x, y, ink, dur, color }) => {
  const frame = useFrame30();
  const all = io(frame, dur, 0, 8, 8);
  const at = (t: number) => f30(t) - f30(t0) - LAND;
  const c = col(color || "a");
  return (
    <div style={{ position: "absolute", left: x, top: y, whiteSpace: "nowrap", opacity: 1 - all.o, transform: `translateY(${-all.o * 16}px)`, filter: `blur(${all.o * 6}px)` }}>
      <div><span style={{ fontFamily: TITLE, fontSize: 58, letterSpacing: 3, color: c, textShadow: GLOW, display: "inline-block", ...wipe(all.k) }}>{title}</span></div>
      {rows.map(([t, a, b], i) => {
        const k = interpolate(frame - at(t), [0, LAND], [0, 1], { ...CL, easing: EO });
        const u = interpolate(frame - at(t) - 4, [0, 9], [0, 1], { ...CL, easing: EO });
        return (
          <div key={i} style={{ display: "flex", alignItems: "flex-end", gap: 14, fontFamily: TITLE, fontSize: 84, lineHeight: 1.3, ...inkStyle(ink) }}>
            <span style={{ display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)` }}>{a}</span>
            <span style={{ width: 170, height: 7, marginBottom: 22, background: INK, borderRadius: 4, transform: `scaleX(${u})`, transformOrigin: "left", boxShadow: "0 0 10px rgba(255,255,255,.9)" }} />
            <span style={{ display: "inline-block", opacity: u, filter: `blur(${(1 - u) * 6}px)` }}>{b}</span>
          </div>
        );
      })}
      {end && (() => {
        const k = interpolate(frame - at(end[0]), [0, LAND], [0, 1], { ...CL, easing: EO });
        return <div style={{ fontFamily: TITLE, fontSize: 70, marginTop: 10, color: c, textShadow: GLOW }}><span style={{ display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)` }}>{end[1]}</span></div>;
      })()}
    </div>
  );
};

// 对比两行：小字说明 + 大数字，各在自己的时间落定；v 是 {v, suf} 时从 0 滚上去
const Cmp: React.FC<{ rows: [number, string, any, string?][]; t0: number; x: number; y: number; ink?: string; dur: number; size?: number }> = ({ rows, t0, x, y, ink, dur, size = 120 }) => {
  const frame = useFrame30();
  const all = io(frame, dur, 0, 7, 8);
  const at = (t: number) => f30(t) - f30(t0) - LAND;
  return (
    <div style={{ position: "absolute", left: x, top: y, whiteSpace: "nowrap", opacity: 1 - all.o, transform: `translateY(${-all.o * 16}px)`, filter: `blur(${all.o * 6}px)` }}>
      {rows.map(([t, lab, v, c], i) => {
        const k = interpolate(frame - at(t), [0, LAND], [0, 1], { ...CL, easing: EO });
        const r = interpolate(frame - at(t), [-4, LAND + 4], [0, 1], { ...CL, easing: EO });
        const val = typeof v === "object" ? `${Math.round(v.v * r)}${v.suf || ""}` : v;
        return (
          <div key={i} style={{ marginBottom: 14, opacity: k > 0 ? 1 : 0 }}>
            <div style={{ fontFamily: TITLE, fontSize: 56, ...inkStyle(ink), ...ioStyle(io(frame, dur, at(t), 8, 8), 8) }}>{lab}</div>
            <div style={{ fontFamily: TITLE, fontSize: size, lineHeight: 1.02, ...inkStyle(ink), ...(c ? { color: col(c) } : {}) }}>
              <span style={{ display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)` }}>{val}</span>
            </div>
          </div>
        );
      })}
    </div>
  );
};

// 片头标题（深色字压在天空/白顶上）：第 0 帧就完整，开头 8 帧轻轻收一下
const Title2: React.FC<{ big: string; hl?: string; small?: string; y?: number; dur: number; hlColor?: string }> = ({ big, hl, small, y = 150, dur, hlColor }) => {
  const frame = useFrame30();
  const o = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const s = interpolate(frame, [0, 8], [1.04, 1], { ...CL, easing: EO });
  const k = hl ? big.indexOf(hl) : -1;
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", whiteSpace: "nowrap", opacity: 1 - o, transform: `translateY(${-o * 16}px) scale(${s})`, filter: `blur(${o * 6}px)` }}>
      <div style={{ fontFamily: TITLE, fontSize: 138, lineHeight: 1.08, color: INK, textShadow: GLOW }}>
        {k < 0 ? big : <>{big.slice(0, k)}<span style={{ color: col(hlColor || "b") }}>{hl}</span>{big.slice(k + hl!.length)}</>}
      </div>
      {small && <div style={{ fontFamily: TITLE, fontSize: 58, letterSpacing: 6, marginTop: 6, color: INK, textShadow: GLOW }}>{small}</div>}
    </div>
  );
};

// 结尾署名：定格画面上闪一下白（像按快门），“我是主播”和小字各在说到时写出
const Sign: React.FC<{ big: string; small: string; land1: number; land2: number; t0: number; y?: number; dur: number }> = ({ big, small, land1, land2, t0, y = 1180, dur }) => {
  const frame = useFrame30();
  const flash = interpolate(frame, [0, 2, 9], [0, 0.8, 0], CL);
  const k1 = interpolate(frame - (f30(land1) - f30(t0) - LAND), [0, LAND], [0, 1], { ...CL, easing: EO });
  const k2 = interpolate(frame - (f30(land2) - f30(t0) - LAND), [0, LAND], [0, 1], { ...CL, easing: EO });
  const line = interpolate(frame - (f30(land1) - f30(t0)), [0, 12], [0, 1], { ...CL, easing: EO });
  return (
    <AbsoluteFill>
      <AbsoluteFill style={{ background: "#fff", opacity: flash }} />
      <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", color: "#fff", textShadow: SOFT, whiteSpace: "nowrap" }}>
        <div style={{ fontFamily: TITLE, fontSize: 150, lineHeight: 1.05 }}><span style={{ display: "inline-block", ...wipe(k1), filter: `blur(${(1 - k1) * 6}px)` }}>{big}</span></div>
        <div style={{ width: 360 * line, height: 5, background: "#fff", margin: "14px auto 16px", borderRadius: 3, boxShadow: SOFT }} />
        <div style={{ fontFamily: TITLE, fontSize: 56, letterSpacing: 6 }}><span style={{ display: "inline-block", ...wipe(k2), filter: `blur(${(1 - k2) * 6}px)` }}>{small}</span></div>
      </div>
    </AbsoluteFill>
  );
};

// 上下分屏（两段都在动的实拍）：先 a 满屏，到 split_at 变成上下两半，各带一个墙上字标签
const Split2: React.FC<{ a: any; b: any; splitAt: number; dur: number }> = ({ a, b, splitAt, dur }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [splitAt, splitAt + 9], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const topH = 1920 - 957 * k;
  const la = io(frame, dur, splitAt + 2, LAND, 8), lb = io(frame, dur, splitAt + 6, LAND, 8);
  const vid = (it: any) => <OffthreadVideo src={clip(it.src)} trimBefore={f(it.from)} playbackRate={it.rate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: it.pos || "50% 50%" }} />;
  return (
    <AbsoluteFill style={{ background: "#F3F0EA" }}>
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: topH, overflow: "hidden" }}>{vid(a)}</div>
      <div style={{ position: "absolute", left: 0, top: topH + 6, width: 1080, height: 951, overflow: "hidden" }}>{vid(b)}</div>
      <div style={{ position: "absolute", right: 130, top: topH - 150, fontFamily: TITLE, fontSize: 96, color: a.light ? "#fff" : INK, textShadow: a.light ? HARD : GLOW, ...ioStyle(la, 12) }}>{a.label}</div>
      <div style={{ position: "absolute", right: 130, top: topH + 40, fontFamily: TITLE, fontSize: 96, color: b.light ? "#fff" : INK, textShadow: b.light ? HARD : GLOW, opacity: lb.k * (1 - lb.o), filter: `blur(${(1 - lb.k) * 6}px)` }}>{b.label}</div>
    </AbsoluteFill>
  );
};

/* ---------- 11.17 第 3 版补充积木 ---------- */
// 章节标签：楼上 / 楼下（大字 + 一行小字），右上角，写出来后停住
const Chapter2: React.FC<{ text: string; sub?: string; color?: string; x?: number; y?: number; ink?: string; dur: number }> = ({ text, sub, color, x = 120, y = 150, ink, dur }) => {
  const frame = useFrame30();
  const t = io(frame, dur, 0, LAND, 8);
  const s = io(frame, dur, 5, LAND, 8);
  const line = interpolate(frame, [2, 14], [0, 1], { ...CL, easing: EO });
  return (
    <div style={{ position: "absolute", right: x, top: y, textAlign: "right", whiteSpace: "nowrap", opacity: 1 - t.o, transform: `translateY(${-t.o * 16}px)`, filter: `blur(${t.o * 6}px)` }}>
      <div style={{ fontFamily: TITLE, fontSize: 132, lineHeight: 1.0, ...inkStyle(ink) }}>
        <span style={{ display: "inline-block", ...wipe(t.k), filter: `blur(${(1 - t.k) * 6}px)` }}>{text}</span>
      </div>
      <div style={{ width: 200 * line, height: 7, background: col(color || "a"), marginLeft: "auto", marginTop: 6, borderRadius: 4, boxShadow: "0 0 10px rgba(255,255,255,.8)" }} />
      {sub && <div style={{ fontFamily: TITLE, fontSize: 52, marginTop: 8, ...inkStyle(ink), ...ioStyle(s, 10) }}>{sub}</div>}
    </div>
  );
};

// 居中的私信模板：一句话分两行，空格处画横线
const Fill2: React.FC<{ title: string; lines: [number, string, string, string?][]; end?: [number, string]; t0: number; y: number; dur: number; color?: string }> = ({ title, lines, end, t0, y, dur, color }) => {
  const frame = useFrame30();
  const all = io(frame, dur, 0, 8, 8);
  const at = (t: number) => f30(t) - f30(t0) - LAND;
  const c = col(color || "a");
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", whiteSpace: "nowrap", opacity: 1 - all.o, transform: `translateY(${-all.o * 16}px)`, filter: `blur(${all.o * 6}px)` }}>
      <div><span style={{ fontFamily: TITLE, fontSize: 56, letterSpacing: 4, color: c, textShadow: GLOW, display: "inline-block", ...wipe(all.k) }}>{title}</span></div>
      {lines.map(([t, a, b, d], i) => {
        const k = interpolate(frame - at(t), [0, LAND], [0, 1], { ...CL, easing: EO });
        const u = interpolate(frame - at(t) - 4, [0, 9], [0, 1], { ...CL, easing: EO });
        return (
          <div key={i} style={{ display: "flex", justifyContent: "center", alignItems: "flex-end", gap: 12, fontFamily: TITLE, fontSize: 96, lineHeight: 1.3, color: INK, textShadow: GLOW, opacity: k > 0 ? 1 : 0 }}>
            <span style={{ display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)` }}>{a}</span>
            <span style={{ width: 150, height: 8, marginBottom: 26, background: INK, borderRadius: 4, transform: `scaleX(${u})`, transformOrigin: "left", boxShadow: "0 0 10px rgba(255,255,255,.9)" }} />
            <span style={{ display: "inline-block", opacity: u, filter: `blur(${(1 - u) * 6}px)` }}>{b}</span>
          </div>
        );
      })}
      {end && (() => {
        const k = interpolate(frame - at(end[0]), [0, LAND], [0, 1], { ...CL, easing: EO });
        return <div style={{ fontFamily: TITLE, fontSize: 76, marginTop: 14, color: c, textShadow: GLOW }}><span style={{ display: "inline-block", ...wipe(k), filter: `blur(${(1 - k) * 6}px)` }}>{end[1]}</span></div>;
      })()}
    </div>
  );
};

// 照片放大后横着慢慢扫：h 是照片放大后的高度（px），x0→x1 是左边缘的位置，y 是上边缘
const Pan: React.FC<{ src: string; h: number; x0: number; x1: number; y?: number; dur: number }> = ({ src, h, x0, x1, y = 0, dur }) => {
  const frame = useFrame30();
  const x = interpolate(frame, [0, dur], [x0, x1], { ...CL, easing: Easing.inOut(Easing.sin) });
  return (
    <AbsoluteFill style={{ overflow: "hidden", background: "#000" }}>
      <Img src={clip(src)} style={{ position: "absolute", height: h, width: "auto", left: x, top: y, maxWidth: "none" }} />
    </AbsoluteFill>
  );
};

// 两张照片上下叠（小学 / 中学）：先上面一张，到 b_at 下面一张从下往上推进来；各自慢推
const Stack2: React.FC<{ a: any; b: any; bAt: number; dur: number }> = ({ a, b, bAt, dur }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [bAt, bAt + 10], [0, 1], { ...CL, easing: EO });
  const za = interpolate(frame, [0, dur], [1.0, 1.06], CL);
  const zb = interpolate(frame, [bAt, dur], [1.0, 1.05], CL);
  const la = io(frame, dur, 4, LAND, 8), lb = io(frame, dur, bAt + 4, LAND, 8);
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <Img src={clip(a.src)} style={{ position: "absolute", width: "100%", height: "100%", objectFit: "cover", filter: "blur(42px) brightness(.8)", transform: "scale(1.25)" }} />
      <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 957, overflow: "hidden" }}>
        <Img src={clip(a.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: a.pos || "50% 50%", transform: `scale(${za})` }} />
        <div style={{ position: "absolute", left: 60, bottom: 40, fontFamily: TITLE, fontSize: 64, color: "#fff", textShadow: SOFT, ...ioStyle(la, 10) }}>{a.label}</div>
      </div>
      <div style={{ position: "absolute", left: 0, top: 963 + (1 - k) * 960, width: 1080, height: 957, overflow: "hidden" }}>
        <Img src={clip(b.src)} style={{ width: "100%", height: "100%", objectFit: "cover", objectPosition: b.pos || "50% 50%", transform: `scale(${zb})` }} />
        <div style={{ position: "absolute", left: 60, top: 40, fontFamily: TITLE, fontSize: 64, color: "#fff", textShadow: SOFT, ...ioStyle(lb, 10) }}>{b.label}</div>
      </div>
    </AbsoluteFill>
  );
};

/* ---------- 11.21 示例花园：倒计时包装（打字标题 / 角标 / 数字滚动 / 参数弹出 / 72万砸字 / 户型图 / 小地图） ---------- */
// 加重阴影：贴字紧阴影 + 大范围暗晕（用户 11.21：“不然不是很明显”）
const STRONG = "0 4px 4px rgba(0,0,0,.92), 0 0 3px rgba(0,0,0,.8), 0 6px 22px rgba(0,0,0,.62), 0 0 46px rgba(0,0,0,.32)";
const DROP = "drop-shadow(0 4px 3px rgba(0,0,0,.85)) drop-shadow(0 6px 16px rgba(0,0,0,.55))";
let YEL = "#FFC83C";   // 11.28 示例听澜：暖黄，跟 colors.hl 走
const FAM: Record<string, string> = { title: "Smiley Sans", num: "IT", label: "Smiley Sans", hand: "LC" };
const fstyle = (role: string, size: number, color = "#fff"): React.CSSProperties => ({
  fontFamily: `"${FAM[role] || role}", "Smiley Sans"`, fontSize: size, color, fontWeight: role === "num" ? 900 : 400, lineHeight: 1.1, whiteSpace: "nowrap", textShadow: STRONG,
});
const EIO = Easing.inOut(Easing.cubic);
const at30 = (t: number, t0: number) => f30(t) - f30(t0);   // 绝对秒 → 当前 Sequence 里的帧（30 当量）

// 打字标题：前 first 个字第 0 帧就在，其余每 step 帧出一个，光标跟着走；打完轻呼吸；exitAt 起上飘 + 模糊淡出
const TypeHead: React.FC<{ segs: [string, string, number, string?][]; y: number; t0: number; exitAt?: number; dur: number; first?: number; step?: number }> = ({ segs, y, t0, exitAt, dur, first = 3, step = 2 }) => {
  const frame = useFrame30();
  const chars: { ch: string; st: React.CSSProperties }[] = [];
  for (const [s, role, size, color] of segs) for (const ch of Array.from(s)) chars.push({ ch, st: fstyle(role, size, color ? col(color) : "#fff") });
  const n = chars.length;
  const shown = Math.min(n, first + Math.floor(frame / step));
  const done = (n - first) * step;
  const blink = frame < done + 12 && Math.floor(frame / 6) % 2 === 0;
  const br = interpolate(frame, [done, done + 4, done + 8], [1, 1.04, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const ex = exitAt != null ? at30(exitAt, t0) : dur + 99;
  const o = interpolate(frame, [ex, ex + 8], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, display: "flex", justifyContent: "center", alignItems: "baseline",
      transform: `translateY(-50%) translateY(${-o * 24}px) scale(${br})`, opacity: 1 - o, filter: `blur(${o * 8}px)` }}>
      {chars.map((c, i) => (
        <span key={i} style={{ ...c.st, position: "relative", opacity: i < shown ? 1 : 0 }}>
          {c.ch}
          {i === shown - 1 && blink && <span style={{ position: "absolute", right: -16, top: "12%", width: 8, height: "76%", background: "#fff", boxShadow: STRONG }} />}
        </span>
      ))}
    </div>
  );
};

// 通用单行字：enter = rise / blur / track（字距收紧）/ wipe（左→右）/ wipeR（右→左）/ write（手写擦出）/ glow（从光里亮出来）/ fade
const Txt: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const raw = useFrame30();
  const frame = raw - (o.delay || 0);
  const L = o.inLen || 10;
  const e = o.enter || "rise";
  const ease = e === "write" ? Easing.inOut(Easing.sin) : e === "track" ? Easing.out(Easing.cubic) : EO;
  const k = interpolate(frame, [0, L], [0, 1], { ...CL, easing: ease });
  const q = o.exit === "cut" ? 0 : interpolate(raw, [dur - 6, dur], [0, 1], CL);
  const dk = o.drift ? interpolate(raw, [0, dur], [0, 1], CL) : 0;
  let extra: React.CSSProperties = {};
  if (e === "blur") extra = { opacity: k, filter: `blur(${(1 - k) * 12}px)` };
  if (e === "rise") extra = { opacity: k, transform: `translateY(${(1 - k) * 10}px)`, filter: `blur(${(1 - k) * 6}px)` };
  if (e === "track") extra = { letterSpacing: `${0.6 - 0.52 * k}em`, opacity: interpolate(frame, [0, 6], [0, 1], CL) };
  if (e === "wipe" || e === "write") extra = { clipPath: `inset(-60px calc(${(1 - k) * 100}% - ${k * 60}px) -60px -60px)` };
  if (e === "wipeR") extra = { clipPath: `inset(-60px -60px -60px calc(${(1 - k) * 100}% - ${k * 60}px))` };
  if (e === "glow") extra = { filter: `brightness(${2.2 - 1.2 * k}) blur(${(1 - k) * 6}px)`, opacity: interpolate(frame, [0, 4], [0, 1], CL) };
  if (e === "fade") extra = { opacity: k };
  const center = o.align === "center";
  const dx = o.drift ? o.drift[0] * dk : 0, dy = o.drift ? o.drift[1] * dk : 0;
  const gs = o.grow ? interpolate(raw, [0, dur], [1, o.grow], { ...CL, easing: Easing.inOut(Easing.sin) }) : 1;
  const ul = o.underline ? interpolate(frame, [L, L + 10], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) }) : 0;
  return (
    <div style={{ position: "absolute", left: center ? 0 : o.x, right: center ? 0 : undefined, top: o.y, textAlign: center ? "center" : "left",
      transformOrigin: center ? "50% 50%" : "0% 50%", transform: `translate(${dx}px, ${dy}px) translateY(-50%) scale(${gs})`, opacity: (1 - q) * (frame < 0 ? 0 : 1) }}>
      <span style={{ position: "relative", display: "inline-block" }}>
        {o.bar && <span style={{ position: "absolute", left: -26, top: "12%", width: 9, height: "76%", borderRadius: 4, background: YEL, boxShadow: "0 3px 6px rgba(0,0,0,.55)",
          transform: `scaleY(${interpolate(frame, [0, 6], [0, 1], { ...CL, easing: EO })})`, transformOrigin: "50% 100%" }} />}
        <span style={{ display: "inline-block", ...fstyle(o.role || "label", o.size || 80, col(o.color || "#fff")), ...extra }}>{o.text}</span>
        {o.underline && <span style={{ position: "absolute", left: 2, right: 2, bottom: -10, height: 6, borderRadius: 3, background: col(o.color || "#fff"),
          transform: `scaleX(${ul})`, transformOrigin: "left", boxShadow: "0 3px 6px rgba(0,0,0,.6), 0 0 14px rgba(0,0,0,.3)" }} />}
      </span>
    </div>
  );
};

// 数字滚动：0 → v（easeOutExpo），后缀单位
const Count: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [0, o.inLen || 14], [0, 1], { ...CL, easing: Easing.out(Easing.exp) });
  return (
    <div style={{ position: "absolute", left: o.x, top: o.y, transform: "translateY(-50%)", display: "flex", alignItems: "baseline", gap: 14, opacity: interpolate(frame, [0, 3], [0, 1], CL) }}>
      <span style={{ ...fstyle("num", o.size || 230), fontVariantNumeric: "tabular-nums" }}>{Math.round(o.v * k)}</span>
      {o.suf && <span style={fstyle("label", o.sufSize || 90)}>{o.suf}</span>}
    </div>
  );
};

// 几组“数字 + 字”依次从下方弹上来，落定对准说到的那一帧
const Pops: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  return (
    <>
      {o.items.map(([t, n, w]: [number, string, string], i: number) => {
        const a = at30(t, o.t0) - 9;
        const k = interpolate(frame - a, [0, 9], [0, 1], { ...CL, easing: Easing.out(Easing.back(1.4)) });
        const b = interpolate(frame - a, [0, 4], [1, 0], CL);
        return (
          <div key={i} style={{ position: "absolute", left: o.x, top: o.y + i * o.gap, display: "flex", alignItems: "baseline", gap: 12,
            transform: `translateY(-50%) translateY(${(1 - k) * 40}px)`, opacity: frame - a < 0 ? 0 : Math.min(1, (frame - a) / 3), filter: `blur(${b * 5}px)` }}>
            <span style={fstyle("num", o.numSize || 160)}>{n}</span>
            <span style={fstyle("label", o.wordSize || 90)}>{w}</span>
          </div>
        );
      })}
    </>
  );
};

// 72万：说到“72”那一帧从 135% 砸到 100%；停一下后缩小飞进左上角角标
const Slam72: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const L = at30(o.land, o.t0);
  const s = interpolate(frame, [L - 5, L], [1.35, 1], { ...CL, easing: Easing.out(Easing.poly(4)) });
  const mb = interpolate(frame, [L - 5, L], [14, 0], CL);
  const F = at30(o.fly, o.t0);
  const fk = interpolate(frame, [F, F + 14], [0, 1], { ...CL, easing: EIO });
  const x = interpolate(fk, [0, 1], [540, Number(o.tx)]), y = interpolate(fk, [0, 1], [Number(o.y), Number(o.ty)]);
  const sm = interpolate(frame, [0, 6], [0, 1], CL) * (1 - fk);
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.y - 175, textAlign: "center", opacity: sm, transform: "translateY(-50%)" }}>
        <span style={fstyle("label", 56)}>{o.small}</span>
      </div>
      <div style={{ position: "absolute", left: x, top: y, display: "flex", alignItems: "baseline", gap: 6, transformOrigin: "50% 50%",
        transform: `translate(-50%, -50%) scale(${s * (1 - 0.8 * fk)})`, opacity: (frame >= L - 5 ? 1 : 0) * interpolate(fk, [0.75, 1], [1, 0], CL), filter: `blur(${mb * 0.5}px)` }}>
        <span style={fstyle("num", 260, YEL)}>{o.num}</span>
        <span style={fstyle("title", 130)}>{o.unit}</span>
      </div>
    </>
  );
};

// 左上角常驻角标：滑入 → “7”跳一下 → 换成“72万 · 限期7天” → 户型全屏时隐身 → 结尾移到中间放大
const CornerTag: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const kin = interpolate(frame, [0, 10], [0, 1], { ...CL, easing: Easing.out(Easing.poly(4)) });
  const pz = o.pulse != null ? interpolate(frame, [t(o.pulse), t(o.pulse) + 4, t(o.pulse) + 10], [1, 1.25, 1], { ...CL, easing: Easing.out(Easing.cubic) }) : 1;
  const sw = o.swap != null ? interpolate(frame, [t(o.swap), t(o.swap) + 6], [0, 1], CL) : 0;
  let hide = 1;
  for (const [a, b] of o.hides || []) hide *= interpolate(frame, [t(a), t(a) + 6, t(b), t(b) + 6], [1, 0, 0, 1], CL);
  const ck = o.center != null ? interpolate(frame, [t(o.center), t(o.center) + 18], [0, 1], { ...CL, easing: EIO }) : 0;
  const out = 1;
  const row = (p: string[], op: number) => (
    <div style={{ gridArea: "1 / 1", display: "flex", alignItems: "baseline", whiteSpace: "nowrap", opacity: op }}>
      <span style={fstyle("label", 56)}>{p[0]}</span>
      <span style={{ ...fstyle("num", 80, YEL), display: "inline-block", transform: `scale(${pz})`, margin: "0 5px" }}>{p[1]}</span>
      <span style={fstyle("label", 56)}>{p[2]}</span>
    </div>
  );
  return (
    <div style={{ position: "absolute", left: interpolate(ck, [0, 1], [60, 540]), top: interpolate(ck, [0, 1], [118, Number(o.cy || 600)]), display: "grid",
      transformOrigin: "50% 0%", transform: `translateX(${-50 * ck}%) translateX(${(1 - kin) * -20}px) scale(${1 + 0.85 * ck})`, opacity: kin * hide * out }}>
      {row(o.a, 1 - sw)}
      {row(o.b, sw)}
    </div>
  );
};

// 户型线稿（照用户发的户型图重画、对齐到同一套墙线；原图坐标 1440×1080）。[键, 名字, 顶点, 中心?]
type Room = [string, string, number[][], number[]?];
const R4 = (x0: number, y0: number, x1: number, y1: number) => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];
let ROOMS: Room[] = [
  ["客厅", "客厅", R4(825, 300, 1075, 825)],
  ["厨房", "厨房", R4(790, 130, 975, 300)],
  ["北阳台", "阳台", R4(690, 130, 790, 300)],
  ["卫2", "卫", R4(690, 300, 825, 485)],
  ["北卧", "北卧", R4(490, 300, 690, 485)],
  ["卫", "卫", R4(365, 300, 490, 485)],
  ["衣帽间", "衣帽间", R4(365, 485, 515, 605)],
  ["主卧", "主卧", [[365, 605], [515, 605], [515, 485], [600, 485], [600, 885], [365, 885]], [482, 745]],
  ["次卧", "次卧", R4(600, 570, 825, 885)],
  ["阳台", "阳台", R4(825, 825, 1075, 960)],
  ["过道", "", R4(600, 485, 825, 570)],
];
let MINI_ALWAYS = ["客厅", "厨房", "北卧", "主卧", "次卧", "阳台"];
let ORIGIN = [350, 112];   // 11.28：时间线 plan.origin 可改（各条户型图坐标系不同）
let OUTER = [[365, 300], [690, 300], [690, 130], [975, 130], [975, 300], [1075, 300], [1075, 960], [825, 960], [825, 885], [365, 885]];
const roomCenter = (k: string, ox: number, oy: number, s: number) => {
  const r = ROOMS.find((x) => x[0] === k)!;
  const xs = r[2].map((p) => p[0]), ys = r[2].map((p) => p[1]);
  const c = r[3] || [(Math.min(...xs) + Math.max(...xs)) / 2, (Math.min(...ys) + Math.max(...ys)) / 2];
  return [ox + (c[0] - ORIGIN[0]) * s, oy + (c[1] - ORIGIN[1]) * s];
};
const ptsPath = (pts: number[][], ox: number, oy: number, s: number) =>
  "M" + pts.map(([x, y]) => `${(ox + (x - ORIGIN[0]) * s).toFixed(1)} ${(oy + (y - ORIGIN[1]) * s).toFixed(1)}`).join(" L") + " Z";

// mini：小地图样式（无字、细内墙、粗外墙、毛玻璃底）；否则是全屏户型样式（有字、墙线可逐段画出）
const PlanSvg: React.FC<{ ox: number; oy: number; s: number; lw: number; fs: number; mini?: boolean; drawK?: (i: number) => number; lit?: Record<string, number>; nums?: Record<string, [string, number]>; textOp?: number; children?: React.ReactNode }> = ({ ox, oy, s, lw, fs, mini, drawK = () => 1, lit = {}, nums = {}, textOp = 1, children }) => {
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
      <defs>
        <filter id="litglow" x="-40%" y="-40%" width="180%" height="180%"><feGaussianBlur stdDeviation={mini ? 6 : 10} /></filter>
      </defs>
      {/* 亮起的房间：先一层柔光，再一层实色 */}
      {ROOMS.map(([k, , pts]) => (lit[k] || 0) > 0 && k !== "过道" ? (
        <g key={"l" + k} opacity={lit[k]}>
          <path d={ptsPath(pts, ox, oy, s)} fill={YEL} opacity={0.55} filter="url(#litglow)" />
          <path d={ptsPath(pts, ox, oy, s)} fill={YEL} fillOpacity={mini ? 0.92 : 0.75} />
        </g>
      ) : null)}
      <g style={{ filter: DROP }}>
        {ROOMS.map(([k, nm, pts], i) => {
          const dk = drawK(i);
          const bal = k === "阳台", hall = k === "过道";
          const d = ptsPath(pts, ox, oy, s);
          const [cx, cy] = roomCenter(k, ox, oy, s);
          return (
            <g key={k}>
              {!hall && <path d={d} fill="none" stroke="#fff" strokeWidth={lw} strokeLinejoin="round" pathLength={1}
                strokeDasharray={bal ? undefined : "1 1"} strokeDashoffset={bal ? undefined : 1 - dk}
                opacity={bal ? (mini ? 0.75 : dk) : 1} />}
              {!mini && nm && (
                <text x={cx} y={cy} fontFamily={TITLE} fontSize={fs * (nm.length === 1 || k === "衣帽间" ? 0.75 : 1)} fill="#fff"
                  textAnchor="middle" dominantBaseline="central" opacity={interpolate(dk, [0.6, 1], [0, 1], CL) * textOp}>{nm}</text>
              )}
              {!mini && nums[k] && (
                <text x={cx} y={cy + fs * 1.5} fontFamily="Smiley Sans" fontSize={fs * 1.3} fill="#fff" textAnchor="middle" dominantBaseline="central"
                  opacity={nums[k][1] * textOp}>{nums[k][0]}</text>
              )}
            </g>
          );
        })}
        {mini && <path d={ptsPath(OUTER, ox, oy, s)} fill="none" stroke="#fff" strokeWidth={lw * 1.9} strokeLinejoin="round" />}
        {mini && ROOMS.map(([k, nm]) => {
          if (!nm || (lit[k] || 0) > 0.5 || !MINI_ALWAYS.includes(k)) return null;
          const [cx, cy] = roomCenter(k, ox, oy, s);
          return <text key={"m" + k} x={cx} y={cy - fs * 0.35} fontFamily="Smiley Sans" fontSize={fs} fill="#fff" opacity={0.95} textAnchor="middle" dominantBaseline="central">{nm}</text>;
        })}
      </g>
      {mini && ROOMS.map(([k, nm]) => {
        const L = lit[k] || 0;
        if (!nm || L <= 0.5) return null;
        const [cx, cy] = roomCenter(k, ox, oy, s);
        return <text key={"c" + k} x={cx} y={cy - fs * 0.35} fontFamily="Smiley Sans" fontSize={fs * 1.12} fill="#2A2116" opacity={interpolate(L, [0.5, 1], [0, 1], CL)} textAnchor="middle" dominantBaseline="central">{nm}</text>;
      })}
      {children}
    </svg>
  );
};

// 11.28 示例听澜：户型全屏（自己按用户户型图重画，没有中介水印）——墙线画出 → 房间名 + 面积 → 顶上一行按说到的时间出（72㎡ / 两房一厅 / 46万）→ lights 依次亮
const PlanIntro: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const drawK = (i: number) => o.drawn ? 1 : interpolate(frame - 2, [i * 1.6, i * 1.6 + 11], [0, 1], { ...CL, easing: EIO });   // 12.2：drawn=1 第二次出现不再画墙
  const lit: Record<string, number> = {};
  const ls: [string, number][] = o.lights || [];
  ls.forEach(([k, tt], j) => {
    const on = interpolate(frame, [t(tt), t(tt) + 6], [0, 1], { ...CL, easing: EO });
    const off = j + 1 < ls.length && !o.keepLit ? interpolate(frame, [t(ls[j + 1][1]), t(ls[j + 1][1]) + 6], [0, 0.7], CL) : 0;
    lit[k] = Math.max(lit[k] || 0, on * (1 - off));
  });
  const nums: Record<string, [string, number]> = {};
  for (const [k, v] of Object.entries(o.areas || {})) nums[k] = [v as string, interpolate(frame, [14, 24], [0, 0.9], CL)];
  const op = interpolate(frame, [0, 5], [0, 1], CL) * (o.fo ? interpolate(frame, [dur - o.fo, dur], [1, 0], CL) : 1);
  return (
    <AbsoluteFill style={{ opacity: op, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: "scale(1.12)", filter: "blur(30px) brightness(.5)" }}>
        <OffthreadVideo src={clip(o.bg)} trimBefore={f(o.bgFrom)} playbackRate={o.bgRate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${interpolate(frame, [0, dur], [1, o.zoom || 1.04], { ...CL, easing: Easing.inOut(Easing.sin) })})` }}>
        <PlanSvg ox={o.ox} oy={o.oy} s={o.s} lw={o.lw || 7} fs={o.fs || 50} drawK={drawK} lit={lit} nums={nums} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.rowY || 220, display: "flex", justifyContent: "center", alignItems: "baseline", gap: o.rowGap || 34, transform: "translateY(-50%)" }}>
        {(o.row || []).map(([tt, text, color, size]: [number, string, string?, number?], i: number) => {
          const k = interpolate(frame - t(tt) + 8, [0, 9], [0, 1], { ...CL, easing: EO });
          return (
            <span key={i} style={{ display: "inline-flex", alignItems: "baseline", gap: o.rowGap || 34 }}>
              {i > 0 && <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: "#fff", boxShadow: STRONG, opacity: k * 0.8, transform: "translateY(-0.4em)" }} />}
              <span style={{ ...fstyle("title", size || 100, color ? col(color) : "#fff"), display: "inline-block", opacity: k,
                transform: `translateY(${(1 - k) * 18}px)`, filter: `blur(${(1 - k) * 6}px)` }}>{text}</span>
            </span>
          );
        })}
      </div>
      {o.note && <div style={{ position: "absolute", left: 0, right: 0, top: o.noteY || 1690, textAlign: "center", ...fstyle("label", 34), opacity: 0.85 }}>{o.note}</div>}
    </AbsoluteFill>
  );
};

// 户型全屏：墙线一段段画出 → 三开间依次亮黄 → “南”一行 → 以厨房为中心推进去
const PlanFull: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const drawK = (i: number) => interpolate(frame - 4, [i * 1.4, i * 1.4 + 10], [0, 1], { ...CL, easing: EIO });
  const lit: Record<string, number> = {}, nums: Record<string, [string, number]> = {};
  (o.lights as [string, number][]).forEach(([k, tt], j) => {
    const v = interpolate(frame, [t(tt), t(tt) + 6], [0, 1], { ...CL, easing: EO });
    lit[k] = v;
    nums[k] = [["①", "②", "③"][j], v];
  });
  const sk = interpolate(frame, [t(o.south), t(o.south) + 8], [0, 1], { ...CL, easing: EO });
  const tk = interpolate(frame, [8, 16], [0, 1], { ...CL, easing: EO });
  const Z = t(o.zoom);
  const zk = interpolate(frame, [Z, Z + 12], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const [kx, ky] = roomCenter("厨房", o.ox, o.oy, o.s);
  const op = interpolate(frame, [0, 4], [0, 1], CL) * interpolate(frame, [Z + 9, Z + 12], [1, 0], CL);
  const tOp = interpolate(frame, [Z - 6, Z], [1, 0], CL);   // 推进前 6 帧先让字让位
  return (
    <AbsoluteFill style={{ opacity: op, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: `translate(${(540 - kx) * zk}px, ${(960 - ky) * zk}px) scale(${1 + 5 * zk})`, transformOrigin: `${kx}px ${ky}px` }}>
        <AbsoluteFill style={{ transform: "scale(1.12)", filter: "blur(28px) brightness(.55)" }}>
          <Freeze frame={0}><OffthreadVideo src={clip(o.bg)} trimBefore={f(o.bgFrom)} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} /></Freeze>
        </AbsoluteFill>
        <PlanSvg ox={o.ox} oy={o.oy} s={o.s} lw={6} fs={46} drawK={drawK} lit={lit} nums={nums} textOp={tOp} />
        <div style={{ position: "absolute", left: 96, top: 150, display: "flex", alignItems: "baseline", gap: 40, opacity: tOp, clipPath: `inset(calc(${(1 - tk) * 100}% - ${tk * 60}px) -60px -60px -60px)` }}>
          <span style={fstyle("title", 96)}>三开间</span>
          <span style={fstyle("title", 96)}>朝南</span>
          <span style={fstyle("num", 64, YEL)}>109㎡</span>
        </div>
        <div style={{ position: "absolute", left: 0, right: 0, top: o.southY, display: "flex", justifyContent: "center", alignItems: "center", gap: 14,
          opacity: sk * tOp, transform: `translateY(${(1 - sk) * 12}px) translateY(-50%)` }}>
          <svg width={36} height={52} style={{ filter: DROP }}><path d="M18 4 V44 M5 31 L18 46 L31 31" stroke={YEL} strokeWidth={6} fill="none" strokeLinecap="round" strokeLinejoin="round" /></svg>
          <span style={fstyle("label", 52, YEL)}>南 · 阳光从这边进来</span>
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

// 右上角小地图：整套房子的轮廓下垫一层毛玻璃；当前房间亮黄带柔光；白点在房间中间一圈圈往外扩（“你在这里”），
// 换房间时白点沿直线滑过去（12 帧，带拖尾）；dims 段淡到指定透明度
const MiniMap: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const keys: [number, string][] = o.keys;
  let i = 0;
  for (let j = 0; j < keys.length; j++) if (frame >= t(keys[j][0])) i = j;
  const cur = keys[i][1], prev = keys[Math.max(0, i - 1)][1];
  const mk = i === 0 ? 1 : interpolate(frame, [t(keys[i][0]), t(keys[i][0]) + 12], [0, 1], { ...CL, easing: EIO });
  const [ax, ay] = roomCenter(prev, o.ox, o.oy, o.s), [bx, by] = roomCenter(cur, o.ox, o.oy, o.s);
  const lit: Record<string, number> = { [cur]: mk };
  if (prev !== cur) lit[prev] = 1 - mk;
  let a = interpolate(frame, [0, 8], [0, 1], CL) * interpolate(frame, [dur - 8, dur], [1, 0], CL);
  for (const [x, y, v] of o.dims || []) a *= interpolate(frame, [t(x), t(x) + 8, t(y) - 8, t(y)], [1, v, v, 1], CL);
  const glass = ptsPath(OUTER, o.ox, o.oy, o.s);
  const ring = (frame % 36) / 36;
  const DY = 19;   // 点放在房间名下面
  const px = ax + (bx - ax) * mk, py = ay + (by - ay) * mk + DY;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: a }}>
      <div style={{ position: "absolute", inset: 0, clipPath: `path("${glass}")`, backdropFilter: "blur(8px) brightness(.84)", WebkitBackdropFilter: "blur(8px) brightness(.84)", background: "rgba(15,15,18,.2)" }} />
      <PlanSvg ox={o.ox} oy={o.oy} s={o.s} lw={2.4} fs={o.fs || 25} mini lit={lit}>
        {mk < 1 && [0.55, 0.78].map((q, j) => {
          const kk = Math.max(0, mk - (1 - q) * 0.45);
          return <circle key={j} cx={ax + (bx - ax) * kk} cy={ay + (by - ay) * kk + DY} r={4.5} fill="#fff" opacity={0.45 * q} />;
        })}
        <circle cx={px} cy={py} r={5 + 11 * ring} fill="none" stroke="#fff" strokeWidth={2.5} opacity={0.85 * (1 - ring)} />
        <circle cx={px} cy={py} r={5.5} fill="#fff" stroke={YEL} strokeWidth={2.5} style={{ filter: "drop-shadow(0 2px 3px rgba(0,0,0,.6))" }} />
      </PlanSvg>
    </div>
  );
};

// 手绘箭头：一笔画出（3 个点 = 一段弧，否则折线），箭头头在最后 6 帧出来
const DrawArrow: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const raw = useFrame30();
  const frame = raw - (o.delay || 0);
  const L = o.inLen || 12;
  const k = interpolate(frame, [0, L], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const h = interpolate(frame, [L - 3, L + 3], [0, 1], CL);
  const q = interpolate(raw, [dur - 6, dur], [1, 0], CL);
  const p = o.pts as number[][];
  let d = `M${p[0][0]} ${p[0][1]}`;
  if (p.length === 3) d += ` Q${p[1][0]} ${p[1][1]} ${p[2][0]} ${p[2][1]}`;
  else for (const pt of p.slice(1)) d += ` L${pt[0]} ${pt[1]}`;
  const [x1, y1] = p[p.length - 1], [x0, y0] = p[p.length - 2];
  const ang = Math.atan2(y1 - y0, x1 - x0), HL = 40;
  const head = `M${x1 + HL * Math.cos(ang + 2.55)} ${y1 + HL * Math.sin(ang + 2.55)} L${x1} ${y1} L${x1 + HL * Math.cos(ang - 2.55)} ${y1 + HL * Math.sin(ang - 2.55)}`;
  const c = col(o.color || YEL), w = o.w || 9;
  return (
    <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, filter: DROP, opacity: q * (frame < 0 ? 0 : 1) }}>
      <path d={d} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k} />
      <path d={head} fill="none" stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" opacity={h} />
    </svg>
  );
};

// 270° 阳台：一条弧线从 135° 顺时针画到 45°（底部开口），和镜头横摇同步；中间数字跟着滚，画满后弹一下，下面出小字
const Arc270: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const a = at30(o.a, o.t0), b = at30(o.b, o.t0);
  const k = interpolate(frame, [a, b], [0, 1], { ...CL, easing: Easing.inOut(Easing.sin) });
  const bz = interpolate(frame, [b, b + 4, b + 8], [1, 1.12, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const sub = interpolate(frame, [b + 2, b + 10], [0, 1], { ...CL, easing: EO });
  const op = interpolate(frame, [0, 6], [0, 1], CL) * interpolate(frame, [dur - 6, dur], [1, 0], CL);
  const cx = Number(o.cx), cy = Number(o.cy), r = Number(o.r);
  const P = (deg: number) => [cx + r * Math.cos((deg * Math.PI) / 180), cy + r * Math.sin((deg * Math.PI) / 180)];
  const [sx, sy] = P(135), [ex, ey] = P(45);
  const d = `M${sx} ${sy} A${r} ${r} 0 1 1 ${ex} ${ey}`;
  const [hx, hy] = P(135 + 270 * k);
  return (
    <div style={{ position: "absolute", inset: 0, opacity: op }}>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, filter: DROP }}>
        <path d={d} fill="none" stroke="rgba(255,255,255,.22)" strokeWidth={6} strokeLinecap="round" />
        <path d={d} fill="none" stroke="#fff" strokeWidth={8} strokeLinecap="round" pathLength={1} strokeDasharray="1 1" strokeDashoffset={1 - k} />
        <circle cx={hx} cy={hy} r={12} fill={YEL} stroke="#fff" strokeWidth={3} />
      </svg>
      <div style={{ position: "absolute", left: 0, right: 0, top: cy, textAlign: "center", transform: `translateY(-50%) scale(${bz})` }}>
        <span style={{ ...fstyle("num", 200, YEL), fontVariantNumeric: "tabular-nums" }}>{Math.round(270 * k)}°</span>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.subY, textAlign: "center", opacity: sub, transform: `translateY(-50%) translateY(${(1 - sub) * 10}px)` }}>
        <span style={fstyle("label", 72)}>{o.sub}</span>
      </div>
    </div>
  );
};


/* ---------- 11.26 示例北区：宋体片头 / 户型图逐类高亮 ---------- */
// 宋体片头：第 0 帧完整出现，轻呼吸，最后 8 帧上飘模糊淡出
const SerifHead: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const br = 1 + 0.015 * Math.sin(frame / 10);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, display: "flex", flexDirection: "column", alignItems: "center",
      transform: `translateY(-50%) translateY(${-q * 22}px) scale(${br})`, opacity: 1 - q, filter: `blur(${q * 8}px)` }}>
      {o.small && <span style={{ ...fstyle("label", o.smallSize || 60, "#fff"), letterSpacing: 6, marginBottom: 6 }}>{o.small}</span>}
      <span style={serif(o.size || 190)}>{o.big}</span>
      {o.sub && <span style={{ ...fstyle("label", o.subSize || 84, YEL), letterSpacing: 4, marginTop: 10 }}>{o.sub}</span>}
    </div>
  );
};

// 户型图逐类高亮：底下是实拍虚化压暗，中间户型图，groups 依次亮（前一组淡到 45%），上方一行字跟着出
const PlanHL: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const W = o.w || 1040, sc = W / (o.iw || 1440), H = (o.ih || 1080) * sc, left = (1080 - W) / 2, top = o.cy - H / 2;
  const z = interpolate(frame, [0, dur], [1, o.zoom || 1.04], { ...CL, easing: Easing.inOut(Easing.sin) });
  const gs: any[] = o.groups || [];
  const starts = gs.map((g) => at30(g.t, o.t0));
  const inK = interpolate(frame, [0, 8], [0, 1], { ...CL, easing: EO });
  return (
    <AbsoluteFill style={{ background: "#000", overflow: "hidden" }}>
      <AbsoluteFill style={{ filter: "blur(34px) brightness(.5)", transform: "scale(1.15)" }}>
        <OffthreadVideo src={clip(o.bg)} trimBefore={f(o.bgFrom)} playbackRate={o.bgRate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <div style={{ position: "absolute", left, top, width: W, height: H, transform: `scale(${z * (0.96 + 0.04 * inK)})`, opacity: inK,
        boxShadow: "0 24px 70px rgba(0,0,0,.55)" }}>
        <Img src={clip(o.src)} style={{ width: W, height: H, display: "block" }} />
        {gs.map((g, i) => {
          const k = interpolate(frame - starts[i], [0, 8], [0, 1], { ...CL, easing: EO });
          const nxt = i + 1 < gs.length ? interpolate(frame - starts[i + 1], [0, 8], [0, 1], CL) : 0;
          const a = k * (1 - 0.55 * nxt);
          return (g.rects as number[][]).map((r, j) => (
            <div key={`${i}-${j}`} style={{ position: "absolute", left: r[0] * sc, top: r[1] * sc, width: (r[2] - r[0]) * sc, height: (r[3] - r[1]) * sc,
              background: g.color, opacity: a * 0.55, boxShadow: `inset 0 0 0 ${5 * k}px ${g.edge || g.color}`, transform: `scale(${1.06 - 0.06 * k})` }} />
          ));
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: top - (o.rowDy || 110), display: "flex", justifyContent: "center", alignItems: "baseline", gap: 26, transform: "translateY(-50%)",
        opacity: o.rowOut != null ? interpolate(frame, [at30(o.rowOut, o.t0), at30(o.rowOut, o.t0) + 6], [1, 0], CL) : 1 }}>
        {gs.map((g, i) => {
          const k = interpolate(frame - starts[i], [0, 9], [0, 1], { ...CL, easing: EO });
          if (!g.label) return null;   // 12.5：只亮房间、不加标签
          return (
            <span key={i} style={{ display: "inline-flex", alignItems: "baseline", gap: 26 }}>
              {i > 0 && <span style={{ ...serif(70), opacity: k * 0.8 }}>·</span>}
              <span style={{ ...serif(o.rowSize || 104, g.text_color || "#fff"), opacity: k, transform: `translateY(${(1 - k) * 18}px)`, filter: `blur(${(1 - k) * 6}px)`, display: "inline-block" }}>{g.label}</span>
            </span>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

// 整屏轻震（72万 砸下那一下）：ov kind "shake"
/* ---------- 11.22 练手：剪映预设包学来的版式（宋体 + 硬投影 / 引号框句 / 竖排 / 降级叠加 / 打字机疑问 / 一大一小 / 大字当底） ---------- */
// 硬投影（预设包里 2153 次的那种：黑、右下错开、几乎不虚）+ 保留一圈暗晕，白墙上也看得清
const HARD = "4px 5px 0 rgba(0,0,0,.62), 0 0 3px rgba(0,0,0,.75), 0 6px 22px rgba(0,0,0,.5), 0 0 46px rgba(0,0,0,.28)";
const serif = (size: number, color = "#fff"): React.CSSProperties => ({
  fontFamily: TITLE, fontWeight: 400, fontSize: size, color, lineHeight: 1.08, whiteSpace: "nowrap", textShadow: HARD,   // 11.28：这条统一用标题字（优设标题黑），不混宋体
});
// 一句话里只亮一个词：hl 那段换黄
const hlSpans = (text: string, hl?: string, color = YEL) => {
  if (!hl || !text.includes(hl)) return text;
  const i = text.indexOf(hl);
  return (<>{text.slice(0, i)}<span style={{ color }}>{hl}</span>{text.slice(i + hl.length)}</>);
};

// 引号框句：第 0 帧整句就在；引号从两边合拢、字从 108% 落到 100%；pulse 时“7”跳一下；exitAt 起 6 帧淡出
const QuoteHead: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [0, 10], [0, 1], { ...CL, easing: EO });
  const P = o.pulse != null ? at30(o.pulse, o.t0) : -99;
  const pz = interpolate(frame, [P, P + 4, P + 10], [1, 1.22, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const ex = o.exitAt != null ? at30(o.exitAt, o.t0) : dur + 99;
  const q = interpolate(frame, [ex, ex + 6], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const S = o.size || 132;
  const mark = (c: string, dx: number) => (
    <span style={{ ...serif(S * 1.25, YEL), lineHeight: 1, alignSelf: "flex-start", transform: `translateX(${dx}px) translateY(-8px)`, opacity: 0.35 + 0.65 * k }}>{c}</span>
  );
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, display: "flex", justifyContent: "center", transform: "translateY(-50%)", opacity: 1 - q }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "flex-start" }}>
        <span style={{ ...fstyle("label", o.labelSize || 58), marginLeft: S * 0.55, marginBottom: 4 }}>{o.label}</span>
        <div style={{ display: "flex", alignItems: "center" }}>
          {mark("“", -(1 - k) * 70)}
          <span style={{ ...serif(S), transform: `scale(${1.08 - 0.08 * k})`, display: "inline-flex", alignItems: "baseline" }}>
            <span style={{ color: YEL, display: "inline-block", transform: `scale(${pz})`, transformOrigin: "50% 80%" }}>{o.hl}</span>{o.rest}
          </span>
          {mark("”", (1 - k) * 70)}
        </div>
      </div>
    </div>
  );
};

// 竖排大字：一个字一个字从上面落下来（带模糊），旁边一根黄竖线从上往下长；不做出场，跟画面一起切
const Vert: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const chars = Array.from(o.text as string);
  const S = o.size || 150, step = o.step || 3, L = o.inLen || 8;
  const lk = interpolate(frame, [0, chars.length * step + L], [0, 1], { ...CL, easing: EO });
  return (
    <div style={{ position: "absolute", left: o.x, top: o.y, display: "flex", gap: 18 }}>
      <div style={{ display: "flex", flexDirection: "column", alignItems: "center" }}>
        {chars.map((c, i) => {
          const kk = interpolate(frame - i * step, [0, L], [0, 1], { ...CL, easing: EO });
          return <span key={i} style={{ ...serif(S), lineHeight: 1.02, opacity: kk, transform: `translateY(${(1 - kk) * -34}px)`, filter: `blur(${(1 - kk) * 6}px)` }}>{c}</span>;
        })}
      </div>
      <div style={{ width: 7, height: chars.length * S * 1.02 * 0.92, marginTop: S * 0.06, background: YEL, borderRadius: 3,
        transform: `scaleY(${lk})`, transformOrigin: "50% 0%", boxShadow: "3px 4px 0 rgba(0,0,0,.5), 0 0 14px rgba(0,0,0,.35)" }} />
    </div>
  );
};

// 72万（降级版）：说到“72”砸下来；demote 起退到后面——放大、压暗、轻虚、往下让，给下一句腾位置（不往上走，免得压到下巴）
const Slam72D: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const L = at30(o.land, o.t0);
  const s = interpolate(frame, [L - 5, L], [1.35, 1], { ...CL, easing: Easing.out(Easing.poly(4)) });
  const mb = interpolate(frame, [L - 5, L], [14, 0], CL);
  const D = at30(o.demote, o.t0);
  const dk = interpolate(frame, [D, D + 12], [0, 1], { ...CL, easing: EIO });
  const sm = (o.instant ? 1 : interpolate(frame, [0, 6], [0, 1], CL)) * (1 - (o.keepSmall ? 0 : dk));
  const smq = o.smallOut != null ? interpolate(frame, [at30(o.smallOut, o.t0), at30(o.smallOut, o.t0) + 6], [1, 0], CL) : 1;
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.y - (o.smallDy || 175), textAlign: "center", opacity: sm * smq, transform: "translateY(-50%)" }}>
        <span style={fstyle(o.smallRole || "label", o.smallSize || 56)}>{o.small}</span>
      </div>
      <div style={{ position: "absolute", left: 540, top: o.y + dk * (o.ddy || 110), display: "flex", alignItems: "baseline", gap: 6,
        transform: `translate(-50%, -50%) scale(${s * (1 + (o.grow || 0.5) * dk)})`, opacity: (frame >= L - 5 ? 1 : 0) * (1 - (1 - (o.ghost || 0.2)) * dk),
        filter: `blur(${mb * 0.5 + dk * 2.5}px)` }}>
        <span style={{ ...fstyle("num", o.numSize || 260, YEL), textShadow: dk > 0.5 ? "none" : STRONG }}>{o.num}</span>
        <span style={{ ...fstyle("title", o.unitSize || 130), textShadow: dk > 0.5 ? "none" : STRONG }}>{o.unit}</span>
      </div>
    </>
  );
};

// 打字机疑问句：先按整句量好宽度（每个字都占位，只改透明度），几组各自从说到的那一帧开始打，光标跟着走
const TypeQ: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const step = o.step || 2;
  const chars: { c: string; at: number; color: string }[] = [];
  for (const [t, text, color] of o.groups as [number, string, string?][]) {
    Array.from(text).forEach((c, i) => chars.push({ c, at: at30(t, o.t0) + i * step, color: color ? col(color) : "#fff" }));
  }
  const shown = chars.filter((x) => frame >= x.at).length;
  const last = chars[chars.length - 1].at;
  const blink = frame < last + 14 && Math.floor(frame / 6) % 2 === 0;
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 6, dur], [0, 1], CL);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, display: "flex", justifyContent: "center", transform: "translateY(-50%)", opacity: 1 - q }}>
      {chars.map((x, i) => (
        <span key={i} style={{ ...serif(o.size || 96, x.color), position: "relative", opacity: i < shown ? 1 : 0 }}>
          {x.c}
          {i === shown - 1 && blink && <span style={{ position: "absolute", right: -12, top: "14%", width: 7, height: "74%", background: YEL, boxShadow: HARD }} />}
        </span>
      ))}
    </div>
  );
};

// 一大一小：大字（宋体）从下面虚着升上来落定在 land1；小字在 land2 从左往右擦出，接在大字右下
const BigSmall: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const a = at30(o.land1, o.t0) - 10, b = at30(o.land2, o.t0) - 10;
  const k1 = interpolate(frame - a, [0, 10], [0, 1], { ...CL, easing: EO });
  const k2 = interpolate(frame - b, [0, 10], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const q = interpolate(frame, [dur - 6, dur], [0, 1], CL);
  const S = o.size || 170;
  return (
    <div style={{ position: "absolute", left: o.x, top: o.y, transform: "translateY(-50%)", opacity: 1 - q, display: "flex",
      flexDirection: o.below ? "column" : "row", alignItems: o.below ? "flex-start" : "flex-end", gap: o.below ? 2 : 16 }}>
      <span style={{ ...serif(S), opacity: k1, transform: `translateY(${(1 - k1) * 26}px)`, filter: `blur(${(1 - k1) * 8}px)` }}>{o.big}</span>
      <span style={{ ...fstyle("label", o.smallSize || 64, YEL), marginBottom: o.below ? 0 : S * 0.12, marginLeft: o.below ? 8 : 0,
        clipPath: `inset(-60px calc(${(1 - k2) * 100}% - ${k2 * 60}px) -60px -60px)` }}>{o.small}</span>
    </div>
  );
};

// 大字当底：一个超大的字压暗放在后面（从 125% 缩到位），上面一句逐字显影、亮一个词，再下面一行小字擦出
const Backdrop: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const gk = interpolate(frame, [0, 14], [0, 1], { ...CL, easing: EO });
  const lineAt = at30(o.lineAt, o.t0), smallAt = at30(o.smallAt, o.t0);
  const chars = Array.from(o.line as string);
  const hlStart = o.hl ? (o.line as string).indexOf(o.hl) : -1;
  const k2 = interpolate(frame - smallAt, [0, 10], [0, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  return (
    <>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.y, textAlign: "center", transform: `translateY(-50%) scale(${1.25 - 0.25 * gk})`,
        opacity: gk * (o.ghost || 0.24) }}>
        <span style={{ ...serif(o.ghostSize || 440, o.ghostColor || "#fff"), textShadow: "none" }}>{hlSpans(o.ghostText, o.ghostHl)}</span>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.y + (o.lineDy || 0), display: "flex", justifyContent: "center", transform: "translateY(-50%)" }}>
        {chars.map((c, i) => {
          const kk = interpolate(frame - lineAt - i * 2, [0, 8], [0, 1], { ...CL, easing: EO });
          const isHl = hlStart >= 0 && i >= hlStart && i < hlStart + o.hl.length;
          return <span key={i} style={{ ...serif(o.size || 110, isHl ? YEL : "#fff"), display: "inline-block", opacity: kk,
            transform: `translateY(${(1 - kk) * 16}px)`, filter: `blur(${(1 - kk) * 5}px)` }}>{c}</span>;
        })}
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.y + (o.smallDy || 130), textAlign: "center", transform: "translateY(-50%)" }}>
        <span style={{ ...fstyle("label", o.smallSize || 62), display: "inline-block", clipPath: `inset(-60px calc(${(1 - k2) * 100}% - ${k2 * 60}px) -60px -60px)` }}>{o.small}</span>
      </div>
    </>
  );
};

const Shake: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const tl = useTL();
  const frame = useFrame30();
  let amp = 0;
  for (const o of tl.ov as any[]) {
    if (o.kind !== "shake") continue;
    const d = frame - f30(o.t0);
    if (d >= 0 && d < 4) amp = [8, -6, 3, 0][Math.floor(d)];
  }
  return <AbsoluteFill style={{ transform: `translate(${amp}px, ${amp * 0.6}px)` }}>{children}</AbsoluteFill>;
};

// 11.28 示例听澜：三个需求一行（预算 · 上学 · 物业），说到哪个亮哪个；结尾总结时同一行回来，每个词下面落一个答案（46万 / 明德 / 绿城）
const Needs: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const S = o.size || 76;
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 7, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, display: "flex", justifyContent: "center", gap: o.gap || 70,
      opacity: 1 - q, transform: `translateY(${-q * 14}px)`, filter: `blur(${q * 6}px)` }}>
      {(o.items as any[]).map(([t, word, at, ans]: [number, string, number?, string?], i: number) => {
        const a = o.instant ? -99 : at30(t, o.t0);
        const k = interpolate(frame - a, [0, 9], [0, 1], { ...CL, easing: EO });
        const b = at != null ? at30(at, o.t0) : 9999;
        const ka = interpolate(frame - b, [0, 9], [0, 1], { ...CL, easing: EO });
        const lit = frame >= a && (o.litAll || (i + 1 >= o.items.length || frame < at30(o.items[i + 1][0], o.t0) || o.keepLit));
        const dot = i > 0 ? <span style={{ position: "absolute", left: -(o.gap || 70) / 2 - 5, top: S * 0.5, width: 10, height: 10, borderRadius: 5, background: "#fff", boxShadow: STRONG, opacity: 0.8 * k }} /> : null;
        return (
          <div key={i} style={{ position: "relative", display: "flex", flexDirection: "column", alignItems: "center" }}>
            {dot}
            <span style={{ ...fstyle("title", S, lit || ka > 0 ? "#fff" : "rgba(255,255,255,.62)"), display: "inline-block", opacity: k,
              transform: `translateY(${(1 - k) * 16}px) scale(${ka > 0 ? 1 - 0.18 * ka : 1})`, filter: `blur(${(1 - k) * 6}px)` }}>{word}</span>
            {ans && <span style={{ ...fstyle("title", o.ansSize || S * 1.25, YEL), display: "inline-block", marginTop: -4, opacity: ka,
              transform: `translateY(${(1 - ka) * -22}px) scale(${1.25 - 0.25 * ka})`, filter: `blur(${(1 - ka) * 6}px)` }}>{ans}</span>}
            {o.underline !== 0 && <span style={{ position: "absolute", left: 4, right: 4, top: S * 1.12, height: 6, borderRadius: 3, background: YEL,
              boxShadow: "0 3px 6px rgba(0,0,0,.55)", transform: `scaleX(${lit && ka === 0 ? interpolate(frame - a, [4, 12], [0, 1], { ...CL, easing: EO }) : 0})`, transformOrigin: "left" }} />}
          </div>
        );
      })}
    </div>
  );
};

// om_fx 积木拿字体 / 重点黄 / 素材路径用（CLIPDIR、YEL、TITLE 是运行时按时间线改的，所以每次现取）
const fxEnv = () => ({ title: TITLE, yel: YEL, clipUrl: clip, fps: FPS });

const Overlays: React.FC = () => {
  const tl = useTL();
  return (
  <>
    {tl.ov.map((o: any, i) => {
      const from = f(o.t0), dur = f(o.t1) - f(o.t0);
      const d30 = f30(o.t1) - f30(o.t0);
      let body: React.ReactNode = null;
      if (o.kind === "cover") body = <Cover dur={d30} small={o.small} big={o.big} hl={o.hl} size={o.size} />;
      if (o.kind === "stop") body = <StopSign text={o.text} />;
      if (o.kind === "chip") body = <Chip text={o.text} y={o.y} dur={d30} />;
      if (o.kind === "same") body = <Same items={o.items} t0={o.t0} dur={d30} />;
      if (o.kind === "bridge") body = <BridgeLabel text={o.text} dur={d30} />;
      if (o.kind === "three") body = <Three items={o.items} />;
      if (o.kind === "name") body = <NameTag name={o.name} sub={o.sub} color={col(o.color)} top={o.top || 1150} />;
      if (o.kind === "title") body = <TourTitle small={o.small} big={o.big} color={col(o.color)} dur={d30} />;
      if (o.kind === "badge") body = <Badge text={o.text} dur={d30} label={o.label} color={o.color} />;
      if (o.kind === "note") body = <Note text={o.text} />;
      if (o.kind === "room") body = <Room text={o.text} dur={d30} />;
      if (o.kind === "chapter") body = <Chapter n={o.n} text={o.text} color={col(o.color)} dur={d30} />;
      if (o.kind === "floats") body = <Floats items={o.items} t0={o.t0} dur={d30} />;
      if (o.kind === "slam") body = <Slam lines={o.lines} hl={o.hl} dur={d30} />;
      if (o.kind === "compare") body = <Compare rows={o.rows} t0={o.t0} dur={d30} />;
      if (o.kind === "stats") body = <Stats items={o.items} t0={o.t0} color={col(o.color)} />;
      if (o.kind === "pricetag") body = <PriceTag text={o.text} dur={d30} />;
      if (o.kind === "note2") body = <Chip text={o.text} y={210} dur={d30} />;
      if (o.kind === "comment") body = <CommentCard code={o.text} dur={d30} />;
      if (o.kind === "dm") body = <DmCard text={o.text} />;
      if (o.kind === "head") body = <Head small={o.small} big={o.big} hl={o.hl} dur={d30} y={o.y} instant={o.t0 === 0} />;
      if (o.kind === "place") body = <Place top={o.top} name={o.name} dur={d30} y={o.y} size={o.size} />;
      if (o.kind === "sec") body = <Sec tag={o.tag} n={o.n} text={o.text} color={col(o.color)} dur={d30} />;
      if (o.kind === "num") body = <Num v={o.v} cap={o.cap} x={o.x} y={o.y} color={o.color} dur={d30} align={o.align} size={o.size} />;
      if (o.kind === "lines") body = <Lines title={o.title} items={o.items} t0={o.t0} dur={d30} color={o.color} y={o.y} size={o.size} />;
      if (o.kind === "small") body = <Small text={o.text} y={o.y} dur={d30} size={o.size} />;
      if (o.kind === "spot") body = <Spot text={o.text} dur={d30} />;
      if (o.kind === "wall") body = <Wall tag={o.tag} text={o.text} color={o.color} x={o.x ?? 60} y={o.y} size={o.size} ink={o.ink} dur={d30} align={o.align} tc={o.tc} />;
      if (o.kind === "inksmall") body = <InkSmall text={o.text} x={o.x} y={o.y} ink={o.ink} dur={d30} />;
      if (o.kind === "calc") body = <Calc a={o.a} v={o.v} pre={o.pre} unit={o.unit} cap={o.cap} land={o.land} t0={o.t0} x={o.x ?? 60} y={o.y} color={o.color} ink={o.ink} dur={d30} top={o.top} aT={o.aT} />;
      if (o.kind === "stack") body = <Stack tag={o.tag} color={o.color} items={o.items} note={o.note} t0={o.t0} x={o.x ?? 60} y={o.y} size={o.size} ink={o.ink} dur={d30} align={o.align} />;
      if (o.kind === "check") body = <Check groups={o.groups} t0={o.t0} x={o.x ?? 60} y={o.y} ink={o.ink} dur={d30} />;
      if (o.kind === "fill") body = <Fill title={o.title} rows={o.rows} end={o.end} t0={o.t0} x={o.x ?? 60} y={o.y} ink={o.ink} dur={d30} color={o.color} />;
      if (o.kind === "cmp") body = <Cmp rows={o.rows} t0={o.t0} x={o.x ?? 60} y={o.y} ink={o.ink} dur={d30} size={o.size} />;
      if (o.kind === "title2") body = <Title2 big={o.big} hl={o.hl} small={o.small} y={o.y} dur={d30} hlColor={o.hlColor} />;
      if (o.kind === "sign") body = <Sign big={o.big} small={o.small} land1={o.land1} land2={o.land2} t0={o.t0} y={o.y} dur={d30} />;
      if (o.kind === "chapter2") body = <Chapter2 text={o.text} sub={o.sub} color={o.color} x={o.x} y={o.y} ink={o.ink} dur={d30} />;
      if (o.kind === "fill2") body = <Fill2 title={o.title} lines={o.lines} end={o.end} t0={o.t0} y={o.y} dur={d30} color={o.color} />;
      if (o.kind === "fix") body = <Fix text={o.text} y={o.y || 1530} dur={d30} />;
      if (o.kind === "typehead") body = <TypeHead segs={o.segs} y={o.y} t0={o.t0} exitAt={o.exitAt} dur={d30} first={o.first} />;
      if (o.kind === "txt") body = <Txt o={o} dur={d30} />;
      if (o.kind === "count") body = <Count o={o} dur={d30} />;
      if (o.kind === "pops") body = <Pops o={o} dur={d30} />;
      if (o.kind === "slam72") body = <Slam72 o={o} dur={d30} />;
      if (o.kind === "ctag") body = <CornerTag o={o} dur={d30} />;
      if (o.kind === "minimap") body = <MiniMap o={o} dur={d30} />;
      if (o.kind === "arrow") body = <DrawArrow o={o} dur={d30} />;
      if (o.kind === "arc270") body = <Arc270 o={o} dur={d30} />;
      if (o.kind === "quote") body = <QuoteHead o={o} dur={d30} />;
      if (o.kind === "vert") body = <Vert o={o} dur={d30} />;
      if (o.kind === "slam72d") body = <Slam72D o={o} dur={d30} />;
      if (o.kind === "typeq") body = <TypeQ o={o} dur={d30} />;
      if (o.kind === "bigsmall") body = <BigSmall o={o} dur={d30} />;
      if (o.kind === "backdrop") body = <Backdrop o={o} dur={d30} />;
      if (o.kind === "serifhead") body = <SerifHead o={o} dur={d30} />;
      if (o.kind === "oldhead") body = <OldHead o={o} dur={d30} />;
      if (o.kind === "tag2") body = <Tag2 o={o} dur={d30} />;
      if (o.kind === "vplace") body = <VPlace o={o} dur={d30} />;
      if (o.kind === "fillbar") body = <FillBar o={o} dur={d30} />;
      if (o.kind === "wallnum") body = <WallNum o={o} dur={d30} />;
      if (o.kind === "bigbg") body = <BigBg o={o} dur={d30} />;
      if (o.kind === "typeq2") body = <TypeQ2 o={o} dur={d30} />;
      if (o.kind === "floors") body = <Floors o={o} dur={d30} />;
      if (o.kind === "hookrow") body = <HookRow o={o} dur={d30} />;
      if (o.kind === "bigword") body = <BigWord o={o} dur={d30} />;
      if (o.kind === "roomidx") body = <RoomIdx o={o} dur={d30} />;
      if (o.kind === "ledger") body = <Ledger o={o} dur={d30} />;
      if (o.kind === "swapword") body = <SwapWord o={o} dur={d30} />;
      if (o.kind === "needs") body = <Needs o={o} dur={d30} />;
      if (o.kind === "outfill") body = <OutFill o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "knock") body = <Knock o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "mosaic") body = <Mosaic o={o} dur={d30} env={fxEnv()} />;
      if ((o.kind === "dof" && o.text) || (o.kind === "tzoom" && o.tag)) body = <FxText o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "pivot") body = <PivotFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "beatslam") body = <BeatSlam o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "typo") body = <TypoFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "growcount") body = <GrowFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "beat") body = <BeatFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "glowline") body = <GlowLineFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "slot") body = <SlotFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "drawpath") body = <DrawPathFx o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "swappair") body = <SwapPair o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "hop") body = <Hop o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "flowrow") body = <FlowRow o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "pintrack") body = <PinTrack o={o} dur={d30} env={fxEnv()} />;
      if (o.kind === "routeline") body = <RouteLine o={o} dur={d30} env={fxEnv()} />;
      if (FX4.has(o.kind)) body = <Fx4 o={o} dur={d30} env={fxEnv()} base={tl.base} />;
      if (!body) return null;
      return <Sequence key={i} from={from} durationInFrames={dur}>{body}</Sequence>;
    })}
  </>
  );
};

/* ---------- 11.27 示例假日：老宋片头 / 植物标注线 / 楼层条 ---------- */
const oldsong = (size: number, color = "#fff"): React.CSSProperties => ({
  fontFamily: "KHOS", fontSize: size, color, lineHeight: 1.1, whiteSpace: "nowrap", textShadow: HARD,
});
// 老宋片头：t0=0 时第 0 帧完整；否则大字从模糊里显出 + 字距收紧；黄色小字从左擦出；出场整块上飘淡出
const OldHead: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const instant = o.t0 === 0;
  const k = instant ? 1 : interpolate(frame, [0, 14], [0, 1], { ...CL, easing: EO });
  const k2 = instant ? 1 : interpolate(frame, [8, 20], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 300, display: "flex", flexDirection: "column", alignItems: "center",
      opacity: 1 - q, transform: `translateY(${-q * 20}px)`, filter: `blur(${q * 7}px)` }}>
      {o.small && <span style={{ ...fstyle("label", o.smallSize || 52), letterSpacing: 6, marginBottom: 8, ...wipe(k2) }}>{o.small}</span>}
      <span style={{ ...oldsong(o.size || 150), letterSpacing: (1 - k) * 30, opacity: k, filter: `blur(${(1 - k) * 10}px)` }}>
        {o.marks ? Array.from(o.big as string).map((c, i) => {
          const m = (o.marks as number[][]).find((mm) => i >= mm[0] && i < mm[1]);
          const since = m ? (o.t0 + frame / 30 - m[2]) * 30 : -1;
          const bump = since >= 0 ? 1 + 0.08 * Math.sin(Math.PI * Math.min(1, since / 8)) : 1;
          return <span key={i} style={{ display: "inline-block", color: since >= 0 ? YEL : "#fff", transform: `scale(${bump})` }}>{c}</span>;
        }) : o.big}
      </span>
      {o.sub && <span style={{ ...fstyle("label", o.subSize || 68, YEL), letterSpacing: 4, marginTop: 14, ...wipe(k2) }}>{o.sub}</span>}
    </div>
  );
};

// 植物标注线（像植物图鉴）：小白点先亮 → 细线从点画向字 → 名字从左擦出（+ 黄色小字）。
// pts=[[成片秒, x, y]…] 让点跟着镜头挪（缓动插值）；dx/dy 是字相对点的偏移
const Tag2: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const pts: number[][] = o.pts;
  const t = o.t0 + frame / 30;
  let x = pts[0][1], y = pts[0][2];
  for (let j = 0; j < pts.length - 1; j++) {
    if (t >= pts[j][0] && t <= pts[j + 1][0]) {
      const u = Easing.inOut(Easing.sin)((t - pts[j][0]) / Math.max(1e-6, pts[j + 1][0] - pts[j][0]));
      x = pts[j][1] + (pts[j + 1][1] - pts[j][1]) * u; y = pts[j][2] + (pts[j + 1][2] - pts[j][2]) * u;
    }
  }
  if (t > pts[pts.length - 1][0]) { x = pts[pts.length - 1][1]; y = pts[pts.length - 1][2]; }
  // lx/ly 给了就把字钉在固定位置（字块左下角），线从点连过去，镜头再怎么摇字也不出画
  const fixed = o.lx != null;
  const dx = fixed ? o.lx + 30 - x : o.dx ?? 120, dy = fixed ? o.ly - y : o.dy ?? -140;
  const dot = interpolate(frame, [0, 6], [0, 1], { ...CL, easing: Easing.out(Easing.back(2)) });
  const ln = interpolate(frame, [3, 12], [0, 1], { ...CL, easing: EO });
  const k = interpolate(frame, [9, 21], [0, 1], { ...CL, easing: EO });
  const k2 = interpolate(frame, [15, 27], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const L = Math.hypot(dx, dy), ang = (Math.atan2(dy, dx) * 180) / Math.PI;
  const right = dx >= 0;
  return (
    <div style={{ position: "absolute", left: 0, top: 0, width: 1080, height: 1920, opacity: 1 - q, filter: `blur(${q * 5}px)` }}>
      <div style={{ position: "absolute", left: x - 11, top: y - 11, width: 22, height: 22, borderRadius: 11, background: "#fff",
        boxShadow: "0 0 0 7px rgba(255,255,255,.3), 0 2px 10px rgba(0,0,0,.7)", transform: `scale(${dot})` }} />
      <div style={{ position: "absolute", left: x, top: y - 2.5, width: L * ln, height: 5, borderRadius: 3, background: "#fff",
        boxShadow: "0 2px 6px rgba(0,0,0,.6)", transform: `rotate(${ang}deg)`, transformOrigin: "0 50%" }} />
      <div style={fixed ? { position: "absolute", left: o.lx, top: o.ly - 14, transform: "translateY(-100%)" }
        : { position: "absolute", left: right ? x + dx + 16 : undefined, right: right ? undefined : 1080 - (x + dx) + 16, top: y + dy, transform: "translateY(-50%)", textAlign: right ? "left" : "right" }}>
        <div style={{ ...oldsong(o.size || 88), ...wipe(k) }}>{o.text}</div>
        {o.sub && <div style={{ ...fstyle("label", o.subSize || 46, YEL), marginTop: 6, ...wipe(k2) }}>{o.sub}</div>}
      </div>
    </div>
  );
};

// 楼层条：左上竖排 3F / 2F / 1F，当前层放大变白、黄条滑过去、右边擦出一行小字；keys=[[成片秒, 楼层, 小字]…]
const Floors: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const t = o.t0 + frame / 30;
  const keys = o.keys as [number, number, string][];
  let ci = 0;
  keys.forEach((k, i) => { if (t >= k[0]) ci = i; });
  const cur = keys[ci], prev = ci > 0 ? keys[ci - 1] : cur;
  const since = (t - cur[0]) * 30;
  const mv = ci > 0 ? interpolate(since, [0, 10], [0, 1], { ...CL, easing: EO }) : 1;
  const inK = interpolate(frame, [0, 10], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const n = o.n || 3, gap = 104;
  const posOf = (fl: number) => (n - fl) * gap;
  const hy = posOf(prev[1]) + (posOf(cur[1]) - posOf(prev[1])) * mv;
  const lab = interpolate(since, [4, 16], [0, 1], { ...CL, easing: EO });
  return (
    <div style={{ position: "absolute", left: o.x ?? 74, top: o.y ?? 160, opacity: inK * (1 - q), transform: `translateY(${(1 - inK) * 14 - q * 14}px)` }}>
      <div style={{ position: "absolute", left: -22, top: hy + 18, width: 7, height: gap - 36, background: YEL, borderRadius: 4, boxShadow: "0 2px 8px rgba(0,0,0,.55)" }} />
      {Array.from({ length: n }, (_, i) => n - i).map((fl) => {
        const w = fl === cur[1] ? mv : fl === prev[1] && ci > 0 ? 1 - mv : 0;
        return (
          <div key={fl} style={{ position: "absolute", left: 0, top: posOf(fl), height: gap, display: "flex", alignItems: "center", gap: 22 }}>
            <span style={{ ...oldsong(66 + 26 * w), opacity: 0.8 + 0.2 * w }}>{fl}F</span>
            {fl === cur[1] && cur[2] && <span style={{ ...fstyle("label", 50), ...wipe(lab) }}>{cur[2]}</span>}
          </div>
        );
      })}
    </div>
  );
};


// 竖排地点：大近景自拍胸前放不下时，贴在脸旁边的背景里。竖线先往下长，老宋大字从上往下擦出，黄色小字跟着
const VPlace: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const bar = interpolate(frame, [0, 10], [0, 1], { ...CL, easing: EO });
  const k = interpolate(frame, [4, 18], [0, 1], { ...CL, easing: EO });
  const k2 = interpolate(frame, [10, 22], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const vw = (kk: number): React.CSSProperties => ({ clipPath: `inset(-40px -40px calc(${(1 - kk) * 100}% - ${kk * 40}px) -40px)`, filter: `blur(${(1 - kk) * 6}px)` });
  return (
    <div style={{ position: "absolute", left: o.x ?? 70, top: o.y ?? 380, display: "flex", flexDirection: "row-reverse", gap: 14, opacity: 1 - q, transform: `translateY(${-q * 14}px)` }}>
      <div style={{ width: 6, background: "#fff", borderRadius: 3, boxShadow: SOFT, transform: `scaleY(${bar})`, transformOrigin: "50% 0" }} />
      <div style={{ ...oldsong(o.size || 92), writingMode: "vertical-rl", letterSpacing: 6, ...vw(k) }}>{o.name}</div>
      {o.top && <div style={{ ...fstyle("label", o.topSize || 44, YEL), writingMode: "vertical-rl", letterSpacing: 4, marginTop: 8, ...vw(k2) }}>{o.top}</div>}
    </div>
  );
};
/* ---------- 11.27 第 2 轮：进度条 / 墙上数字 / 大字当底 / 老宋打字机 ---------- */
// 进度条：老宋大字 + 一根细轨道，说到 f0 开始填、f1 填满，labelAt 时黄色小字轻轻跳一下（“拉满”）
const FillBar: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const k = interpolate(frame, [0, 12], [0, 1], { ...CL, easing: EO });
  const fill = interpolate(frame, [at30(o.f0, o.t0), at30(o.f1, o.t0)], [0, 1], { ...CL, easing: Easing.inOut(Easing.cubic) });
  const lk = interpolate(frame - at30(o.labelAt, o.t0), [0, 8], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const W = o.w || 640;
  return (
    <div style={{ position: "absolute", left: o.x ?? 80, top: o.y ?? 300, opacity: 1 - q, transform: `translateY(${-q * 14}px)`, filter: `blur(${q * 6}px)` }}>
      <div style={{ ...oldsong(o.size || 150), opacity: k, transform: `translateY(${(1 - k) * 16}px)`, filter: `blur(${(1 - k) * 8}px)` }}>{o.text}</div>
      <div style={{ position: "relative", marginTop: 30, width: W, height: 18 }}>
        <div style={{ position: "absolute", left: 0, top: 0, width: W * k, height: 18, borderRadius: 9, border: "3px solid #fff", boxSizing: "border-box",
          boxShadow: "0 3px 10px rgba(0,0,0,.6), 0 0 26px rgba(0,0,0,.35)" }} />
        <div style={{ position: "absolute", left: 5, top: 5, width: Math.max(0, (W - 10) * fill), height: 8, borderRadius: 4, background: YEL }} />
        <span style={{ position: "absolute", left: W + 26, top: 9, display: "inline-block", transform: `translateY(-50%) scale(${1 + 0.08 * Math.sin(Math.PI * lk)})`,
          transformOrigin: "0% 50%", opacity: lk, ...fstyle("label", o.labelSize || 66, YEL) }}>{o.label}</span>
      </div>
    </div>
  );
};

// 墙上数字：小字一行先擦出 → “做了” → 数字从大到正落定（不弹）→ “次”
const WallNum: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const sk = interpolate(frame, [0, 10], [0, 1], { ...CL, easing: EO });
  const rk = interpolate(frame - at30(o.rowAt, o.t0), [0, 10], [0, 1], { ...CL, easing: EO });
  const nk = interpolate(frame - at30(o.landAt, o.t0), [0, 9], [0, 1], { ...CL, easing: EO });
  const pk = interpolate(frame - at30(o.postAt ?? o.landAt, o.t0), [0, 8], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const rise = (kk: number): React.CSSProperties => ({ opacity: kk, transform: `translateY(${(1 - kk) * 14}px)`, filter: `blur(${(1 - kk) * 6}px)` });
  return (
    <div style={{ position: "absolute", left: o.x ?? 80, top: o.y ?? 620, opacity: 1 - q, transform: `translateY(${-q * 14}px)` }}>
      <div style={{ ...fstyle("label", o.smallSize || 60), display: "inline-block", ...wipe(sk) }}>{o.small}</div>
      <div style={{ display: "flex", alignItems: "baseline", gap: 14, marginTop: 4 }}>
        <span style={{ ...oldsong(o.size || 110), ...rise(rk) }}>{o.pre}</span>
        <span style={{ ...oldsong(o.numSize || 200, YEL), display: "inline-block", opacity: nk, transform: `scale(${1.22 - 0.22 * nk})`,
          transformOrigin: "50% 85%", filter: `blur(${(1 - nk) * 8}px)` }}>{o.num}</span>
        <span style={{ ...oldsong(o.size || 110), ...rise(pk) }}>{o.post}</span>
      </div>
    </div>
  );
};

// 大字当底：一个超大字压暗放后面（亮画面用深色半透明），前面一句逐字浮现
const BigBg: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const gk = interpolate(frame, [0, 14], [0, 1], { ...CL, easing: EO });
  const q = interpolate(frame, [dur - 6, dur], [0, 1], CL);
  const chars = Array.from(o.text as string);
  return (
    <AbsoluteFill style={{ opacity: 1 - q }}>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.ghostY ?? 820, textAlign: "center", transform: `translateY(-50%) scale(${1.12 - 0.12 * gk})`, opacity: gk }}>
        <span style={o.outline
          ? { fontFamily: "KHOS", fontSize: o.ghostSize || 980, lineHeight: 1, color: "rgba(255,255,255,.07)", WebkitTextStroke: `${o.stroke || 5}px rgba(255,255,255,.92)`,
              filter: "drop-shadow(0 0 5px rgba(0,0,0,.5)) drop-shadow(0 5px 16px rgba(0,0,0,.32))" }
          : { fontFamily: "KHOS", fontSize: o.ghostSize || 980, lineHeight: 1, color: o.ghostColor || "rgba(30,27,24,.42)" }}>{o.ghost}</span>
      </div>
      <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 1380, display: "flex", justifyContent: "center", transform: "translateY(-50%)" }}>
        {chars.map((c, i) => {
          const kk = interpolate(frame - 3 - i * 2, [0, 8], [0, 1], { ...CL, easing: EO });
          return <span key={i} style={{ ...oldsong(o.size || 140), display: "inline-block", opacity: kk, transform: `translateY(${(1 - kk) * 16}px)`, filter: `blur(${(1 - kk) * 5}px)` }}>{c}</span>;
        })}
      </div>
    </AbsoluteFill>
  );
};

// 老宋打字机疑问句：小字一行先出，大字整句先占位，几组各从说到的那一帧打出，黄光标跟着
const TypeQ2: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const step = o.step || 2;
  const chars: { c: string; at: number; color: string }[] = [];
  for (const [t, text, color] of o.groups as [number, string, string?][]) {
    Array.from(text).forEach((c, i) => chars.push({ c, at: at30(t, o.t0) + i * step, color: color ? col(color) : "#fff" }));
  }
  const shown = chars.filter((x) => frame >= x.at).length;
  const last = chars[chars.length - 1].at;
  const blink = frame < last + 16 && Math.floor(frame / 6) % 2 === 0;
  const sk = interpolate(frame - at30(o.smallAt ?? o.t0, o.t0), [0, 8], [0, 1], { ...CL, easing: EO });
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 6, dur], [0, 1], CL);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, display: "flex", flexDirection: "column", alignItems: "center", transform: "translateY(-50%)", opacity: 1 - q }}>
      {o.small && <span style={{ ...fstyle("label", o.smallSize || 56), display: "inline-block", marginBottom: 4, ...wipe(sk) }}>{o.small}</span>}
      <div style={{ display: "flex" }}>
        {chars.map((x, i) => (
          <span key={i} style={{ ...oldsong(o.size || 104, x.color), position: "relative", opacity: i < shown ? 1 : 0 }}>
            {x.c}
            {i === shown - 1 && blink && <span style={{ position: "absolute", right: -14, top: "12%", width: 8, height: "76%", background: YEL, boxShadow: HARD }} />}
          </span>
        ))}
      </div>
    </div>
  );
};

/* ---------- 11.29 示例花园边户：开头数字跟话落 / 户型上画风和窗 / 门牌号房间标签 / ＋－清单 / 逐词换 / 大字 ---------- */
// 开头：第 0 帧“小字 / 大标题”，boomAt 时标色那段猛跳一下；swapAt 起换成几行字，按说到的时间一个个落定（items: [[落定秒, [[字, 角色, 字号, 颜色?]…], 第几行]]）
const HookRow: React.FC<{ o: any; dur: number }> = ({ o }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const swap = t(o.swapAt);
  const bk = frame - t(o.boomAt);
  const bs = bk < 0 ? 1 : interpolate(bk, [0, 3, 10], [1, 1.32, 1], { ...CL, easing: Easing.out(Easing.cubic) });
  const br = bk < 0 ? 0 : interpolate(bk, [0, 3, 10], [0, -6, 0], CL);
  const glow = bk < 0 ? 1 : interpolate(bk, [0, 2, 9], [1, 1.5, 1], CL);
  const rows: any[][] = [];
  (o.items || []).forEach((it: any) => { (rows[it[2]] = rows[it[2]] || []).push(it); });
  return (
    <>
      {(o.ghost != null || frame < swap) && (
        <div style={{ position: "absolute", left: 0, right: 0, top: o.headY, textAlign: "center", transform: "translateY(-50%)" }}>
          {o.small && <div style={{ ...fstyle("title", o.smallSize || 64), marginBottom: 6 }}>{o.small}</div>}
          <div>
            {o.head.map(([s, c]: [string, string?], i: number) => (
              <span key={i} style={{ ...fstyle("title", o.headSize || 150, c ? col(c) : "#fff"), display: "inline-block",
                ...(c ? { transform: `scale(${bs}) rotate(${br}deg)`, filter: `brightness(${glow})`, transformOrigin: "50% 65%" } : {}) }}>{s}</span>
            ))}
          </div>
        </div>
      )}
      {(o.ghost != null || frame >= swap) && rows.map((its, r) => its && (
        <div key={r} style={{ position: "absolute", left: 0, right: 0, top: o.rowY[r], display: "flex", justifyContent: "center", alignItems: "baseline", gap: o.gap ?? 30, transform: "translateY(-50%)" }}>
          {its.map(([tt, parts]: [number, any[]], j: number) => {
            const L = o.inLen || 6;
            const a = t(tt) - L;
            const k = interpolate(frame - a, [0, L], [0, 1], { ...CL, easing: EO });
            const G = o.ghost;
            const pk = G != null ? interpolate(frame - a, [0, L, L + 6], [0, 1.22, 1], CL) : 0;
            const st: React.CSSProperties = G != null
              ? { opacity: G + (1 - G) * k, transform: `scale(${frame < a ? 1 : pk || 1})`, filter: frame < a ? "saturate(0) brightness(1.6)" : `saturate(${k})` }
              : { opacity: frame < a ? 0 : k, transform: `translateY(${(1 - k) * -40}px) scale(${1 + (1 - k) * 0.28})`, filter: `blur(${(1 - k) * 10}px)` };
            return (
              <span key={j} style={{ display: "inline-flex", alignItems: "baseline", transformOrigin: "50% 70%", ...st }}>
                {parts.map(([s, role, size, c]: [string, string, number, string?], m: number) => (
                  <span key={m} style={{ ...fstyle(role, size, c ? col(c) : "#fff"), marginLeft: m ? (o.unitGap ?? 6) : 0 }}>{s}</span>
                ))}
              </span>
            );
          })}
        </div>
      ))}
    </>
  );
};

// 大字冲击：land 落定（放大 + 模糊 → 清楚），可带一行小字 smallAt 擦出
const BigWord: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const L = o.inLen || 6;
  const a = at30(o.land, o.t0) - L;
  const k = interpolate(frame - a, [0, L], [0, 1], { ...CL, easing: EO });
  const sk = o.small ? interpolate(frame - at30(o.smallAt, o.t0), [0, 8], [0, 1], { ...CL, easing: EO }) : 0;
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 6, dur], [0, 1], CL);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, textAlign: "center", transform: "translateY(-50%)", opacity: (frame < a ? 0 : 1) * (1 - q) }}>
      <div style={{ ...fstyle("title", o.size || 240, col(o.color || "#fff")), display: "inline-block", opacity: k,
        transform: `scale(${1 + (1 - k) * 0.35})`, filter: `blur(${(1 - k) * 12}px)`, letterSpacing: o.ls ?? "0.04em" }}>{o.text}</div>
      {o.small && <div style={{ ...fstyle("label", o.smallSize || 56, col(o.smallColor || "#fff")), marginTop: 4, ...wipe(sk) }}>{o.small}</div>}
    </div>
  );
};

// 折线 → 平滑曲线（Catmull-Rom）
const smoothPath = (pts: number[][]) => {
  let d = `M${pts[0][0].toFixed(1)} ${pts[0][1].toFixed(1)}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    const c1 = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6];
    const c2 = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6];
    d += ` C${c1[0].toFixed(1)} ${c1[1].toFixed(1)} ${c2[0].toFixed(1)} ${c2[1].toFixed(1)} ${p2[0].toFixed(1)} ${p2[1].toFixed(1)}`;
  }
  return d;
};

// 户型全屏 + 风和窗：墙线画出 → winds（一阵风从南阳台穿过客厅从北 / 侧边的窗出去，虚线一直往前流）→ windows（外墙上的窗一扇扇亮）
// → rows（顶上一行，按 from 换组）→ lights（某间房填色）→ south（“南”指向）。坐标都是户型图像素（tl.plan.origin 起）
const PlanWind: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const drawK = (i: number) => interpolate(frame - 2, [i * 1.6, i * 1.6 + 11], [0, 1], { ...CL, easing: EIO });
  const lit: Record<string, number> = {};
  (o.lights || []).forEach(([k, tt]: [string, number]) => { lit[k] = interpolate(frame, [t(tt), t(tt) + 7], [0, 1], { ...CL, easing: EO }) * (o.litOp ?? 0.9); });
  const op = interpolate(frame, [0, 5], [0, 1], CL) * (o.fo ? interpolate(frame, [dur - o.fo, dur], [1, 0], CL) : 1);
  const P = (x: number, y: number) => [o.ox + (x - ORIGIN[0]) * o.s, o.oy + (y - ORIGIN[1]) * o.s];
  const WC = col(o.windColor || "c");
  const winds = (o.winds || []).map((w: any, i: number) => {
    const k = interpolate(frame, [t(w.t), t(w.t) + (w.len || 22)], [0, 1], { ...CL, easing: Easing.inOut(Easing.sin) });
    if (k <= 0) return null;
    const pts = w.pts.map(([x, y]: number[]) => P(x, y));
    const d = smoothPath(pts);
    const n = pts.length, a = pts[n - 2], b = pts[n - 1];
    const ang = Math.atan2(b[1] - a[1], b[0] - a[0]);
    const ah = 30, aw = 0.55;
    const head = `M${b[0] + Math.cos(ang) * 8} ${b[1] + Math.sin(ang) * 8} L${b[0] - Math.cos(ang - aw) * ah} ${b[1] - Math.sin(ang - aw) * ah} L${b[0] - Math.cos(ang + aw) * ah} ${b[1] - Math.sin(ang + aw) * ah} Z`;
    const flow = -(frame - t(w.t)) * (w.speed || 3.2);
    return (
      <g key={"w" + i}>
        <mask id={`wm${i}`} maskUnits="userSpaceOnUse" x={0} y={0} width={1080} height={1920}>
          <path d={d} fill="none" stroke="#fff" strokeWidth={60} strokeLinecap="round" pathLength={1} strokeDasharray={`${k} 1`} />
        </mask>
        <g mask={`url(#wm${i})`}>
          <path d={d} fill="none" stroke={WC} strokeWidth={30} strokeLinecap="round" opacity={0.28} filter="url(#windglow)" />
          <path d={d} fill="none" stroke={WC} strokeWidth={10} strokeLinecap="round" strokeDasharray="34 22" strokeDashoffset={flow} style={{ filter: DROP }} />
        </g>
        <path d={head} fill={WC} opacity={interpolate(k, [0.9, 1], [0, 1], CL)} style={{ filter: DROP }} />
      </g>
    );
  });
  const wins = (o.windows || []).map(([tt, x0, y0, x1, y1]: number[], i: number) => {
    const k = interpolate(frame, [t(tt), t(tt) + 7], [0, 1], { ...CL, easing: EO });
    if (k <= 0) return null;
    const [ax, ay] = P(x0, y0), [bx, by] = P(x1, y1);
    const fl = interpolate(frame - t(tt), [0, 4, 14], [0, 1.0, 0.45], CL);
    return (
      <g key={"n" + i}>
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke={WC} strokeWidth={34} strokeLinecap="round" opacity={0.35 + fl * 0.4} filter="url(#windglow)" pathLength={1} strokeDasharray={`${k} 1`} />
        <line x1={ax} y1={ay} x2={bx} y2={by} stroke={WC} strokeWidth={14} strokeLinecap="round" pathLength={1} strokeDasharray={`${k} 1`} />
      </g>
    );
  });
  let south: React.ReactNode = null;
  if (o.south) {
    const k = interpolate(frame, [t(o.south.t), t(o.south.t) + 9], [0, 1], { ...CL, easing: EO });
    const [sx, sy] = [o.south.x, o.south.y];
    south = (
      <g opacity={k} transform={`translate(0 ${(1 - k) * -16})`} style={{ filter: DROP }}>
        <text x={sx} y={sy} fontFamily={TITLE} fontSize={o.south.size || 70} fill={col(o.south.color || "hl")} textAnchor="middle" dominantBaseline="central">南</text>
        <path d={`M${sx} ${sy + 50} L${sx} ${sy + 120} M${sx - 18} ${sy + 100} L${sx} ${sy + 122} L${sx + 18} ${sy + 100}`} stroke={col(o.south.color || "hl")} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round" />
      </g>
    );
  }
  let grp: any = null;
  for (const g of (o.rows || []) as any[]) if (frame >= t(g.from)) grp = g;
  const gk = grp ? interpolate(frame - t(grp.from), [0, 5], [0, 1], CL) : 0;
  return (
    <AbsoluteFill style={{ opacity: op, overflow: "hidden" }}>
      <AbsoluteFill style={{ transform: "scale(1.12)", filter: `blur(30px) brightness(${o.dim ?? 0.5})` }}>
        <OffthreadVideo src={clip(o.bg)} trimBefore={f(o.bgFrom)} playbackRate={o.bgRate || 1} muted style={{ width: "100%", height: "100%", objectFit: "cover" }} />
      </AbsoluteFill>
      <AbsoluteFill style={{ transform: `scale(${interpolate(frame, [0, dur], [1, o.zoom || 1.03], { ...CL, easing: Easing.inOut(Easing.sin) })})` }}>
        <PlanSvg ox={o.ox} oy={o.oy} s={o.s} lw={o.lw || 6} fs={o.fs || 44} drawK={drawK} lit={lit}>
          <defs><filter id="windglow" x="-30%" y="-30%" width="160%" height="160%"><feGaussianBlur stdDeviation={9} /></filter></defs>
          {wins}
          {winds}
          {south}
        </PlanSvg>
      </AbsoluteFill>
      {grp && (
        <div style={{ position: "absolute", left: 0, right: 0, top: o.rowY || 200, display: "flex", justifyContent: "center", alignItems: "baseline", gap: o.rowGap || 26, transform: "translateY(-50%)", opacity: gk }}>
          {grp.items.map(([tt, text, color, size]: [number, string, string?, number?], i: number) => {
            const k = interpolate(frame - t(tt) + 7, [0, 8], [0, 1], { ...CL, easing: EO });
            return (
              <span key={i} style={{ display: "inline-flex", alignItems: "baseline", gap: o.rowGap || 26 }}>
                {i > 0 && <span style={{ display: "inline-block", width: 10, height: 10, borderRadius: 5, background: "#fff", boxShadow: STRONG, opacity: k * 0.85, transform: "translateY(-0.45em)" }} />}
                <span style={{ ...fstyle("title", size || 92, color ? col(color) : "#fff"), display: "inline-block", opacity: k,
                  transform: `translateY(${(1 - k) * 16}px)`, filter: `blur(${(1 - k) * 6}px)` }}>
                  {Array.isArray(text) ? (text as any[]).map(([s, role, sz]: [string, string, number?], m: number) => (
                    <span key={m} style={fstyle(role, sz || size || 92, color ? col(color) : "#fff")}>{s}</span>
                  )) : text}
                </span>
              </span>
            );
          })}
        </div>
      )}
      {(o.tags || []).map(([tt, text, x, y, color, size, role]: [number, any, number, number, string?, number?, string?], i: number) => {
        const k = interpolate(frame - t(tt) + 6, [0, 8], [0, 1], { ...CL, easing: EO });
        const parts: any[] = typeof text === "string" ? [[text, role || "title", size || 76]] : text;
        return (
          <div key={"tg" + i} style={{ position: "absolute", left: x - 300, width: 600, top: y, textAlign: "center", transform: `translateY(calc(-50% + ${(1 - k) * 14}px))`, opacity: k, filter: `blur(${(1 - k) * 5}px)` }}>
            {parts.map(([s2, r2, z2]: [string, string, number], m: number) => <span key={m} style={fstyle(r2, z2, color ? col(color) : "#fff")}>{s2}</span>)}
          </div>
        );
      })}
      {o.note && <div style={{ position: "absolute", left: 0, right: 0, top: o.noteY || 1455, textAlign: "center", ...fstyle("label", 32), opacity: 0.8, transform: "translateY(-50%)" }}>{o.note}</div>}
    </AbsoluteFill>
  );
};

// 门牌号房间标签（左上）：大号数字像门牌一样往上翻 01→02…，旁边房间名 + 一行小字；subs 让小字跟着话换（儿童房 → 书房 → 客房）
const RoomIdx: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const t = (x: number) => at30(x, o.t0);
  const keys = o.keys as [number, string, string, string?][];
  let cur = 0;
  keys.forEach(([tt], i) => { if (frame >= t(tt)) cur = i; });
  const since = frame - t(keys[cur][0]);
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 6, dur], [0, 1], CL);
  let sub = keys[cur][3] || "", subSince = since - 5;
  for (const [tt, s] of (o.subs || []) as [number, string][]) if (frame >= t(tt) - 3 && tt >= keys[cur][0]) { sub = s; subSince = frame - (t(tt) - 3); }
  const kN = interpolate(since, [0, 6], [0, 1], { ...CL, easing: EO });
  const prev = cur > 0 ? keys[cur - 1][1] : null;
  const kName = interpolate(since - 2, [0, 9], [0, 1], { ...CL, easing: EO });
  const kSub = interpolate(subSince, [0, 7], [0, 1], { ...CL, easing: EO });
  const NS = o.numSize || 150;
  return (
    <div style={{ position: "absolute", left: o.x ?? 60, top: o.y ?? 150, opacity: 1 - q, display: "flex", alignItems: "flex-start", gap: o.gapX ?? 20 }}>
      <div style={{ position: "relative", height: NS * 1.12, width: NS * 1.3, clipPath: "inset(-6px -60px -6px -60px)" }}>
        {prev && since < 8 && <span style={{ position: "absolute", left: 0, top: 0, ...fstyle("num", NS), transform: `translateY(${-kN * NS * 1.2}px)` }}>{prev}</span>}
        <span style={{ position: "absolute", left: 0, top: 0, ...fstyle("num", NS), opacity: cur === 0 ? kN : 1, transform: `translateY(${(1 - kN) * NS * 1.2}px)` }}>{keys[cur][1]}</span>
      </div>
      <div style={{ paddingTop: NS * (o.namePad ?? 0.06) }}>
        <div style={{ ...fstyle("title", o.nameSize || 92), ...wipe(kName) }}>{keys[cur][2]}</div>
        {sub && <div style={{ ...fstyle("label", o.subSize || 54, col(o.subColor || "c")), marginTop: 6, ...wipe(kSub) }}>{sub}</div>}
      </div>
    </div>
  );
};

// ＋/－ 清单：符号先划出（＋ 横一笔再竖一笔），字跟着擦出；items: [[落定秒, "+"|"-", 文字 或 [[字, 颜色?]…], 颜色?]]
const Ledger: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const S = o.size || 76;
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 6, dur], [0, 1], CL);
  const center = o.align === "center";
  return (
    <div style={{ position: "absolute", left: center ? 0 : o.x ?? 70, right: center ? 0 : undefined, top: o.y, opacity: 1 - q,
      display: "flex", flexDirection: "column", alignItems: center ? "center" : "flex-start", transform: o.vc ? "translateY(-50%)" : undefined }}>
      {o.items.map(([tt, sign, text, c]: [number, string, any, string?], i: number) => {
        const a = at30(tt, o.t0) - (o.lead ?? 8);
        const k1 = interpolate(frame - a, [0, 5], [0, 1], { ...CL, easing: EO });
        const k2 = interpolate(frame - a - 2, [0, 5], [0, 1], { ...CL, easing: EO });
        const k3 = interpolate(frame - a - 3, [0, 8], [0, 1], { ...CL, easing: EO });
        const color = col(c || (sign === "+" ? "c" : "hl"));
        const bw = S * 0.58, bt = Math.max(8, S * 0.14);
        const parts: [string, string?, string?][] = typeof text === "string" ? [[text]] : text;
        return (
          <div key={i} style={{ display: "flex", alignItems: "center", gap: S * 0.3, marginTop: i ? (o.gap ?? 14) : 0, opacity: frame < a ? 0 : 1 }}>
            <div style={{ position: "relative", width: bw, height: bw, flex: "none", filter: DROP }}>
              <div style={{ position: "absolute", left: 0, top: (bw - bt) / 2, width: bw, height: bt, borderRadius: bt / 2, background: color, transform: `scaleX(${k1})` }} />
              {sign === "+" && <div style={{ position: "absolute", top: 0, left: (bw - bt) / 2, width: bt, height: bw, borderRadius: bt / 2, background: color, transform: `scaleY(${k2})` }} />}
            </div>
            <span style={{ display: "inline-block", ...wipe(k3) }}>
              {parts.map(([s, pc, rl], m) => <span key={m} style={fstyle(rl || o.role || "title", rl === "num" ? S * 0.92 : S, pc ? col(pc) : "#fff")}>{s}</span>)}
            </span>
          </div>
        );
      })}
    </div>
  );
};

// 逐词换：同一个位置的字跟着话一个个换掉（硬切 + 4 帧轻放大落定）；small 是上面一行小字
const SwapWord: React.FC<{ o: any; dur: number }> = ({ o, dur }) => {
  const frame = useFrame30();
  const its = o.items as [number, string, string?][];
  const lead = o.lead ?? 2;
  let cur = -1;
  its.forEach(([tt], i) => { if (frame >= at30(tt, o.t0) - lead) cur = i; });
  const sk = o.small ? interpolate(frame - at30(o.smallAt ?? o.t0, o.t0), [0, 8], [0, 1], { ...CL, easing: EO }) : 0;
  const since = cur >= 0 ? frame - (at30(its[cur][0], o.t0) - lead) : 0;
  const k = interpolate(since, [0, 4], [0, 1], { ...CL, easing: EO });
  const q = o.exit === "cut" ? 0 : interpolate(frame, [dur - 5, dur], [0, 1], CL);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y, textAlign: "center", transform: "translateY(-50%)", opacity: 1 - q }}>
      {o.small && <div style={{ ...fstyle("label", o.smallSize || 52, col(o.smallColor || "#fff")), marginBottom: 4, ...wipe(sk) }}>{o.small}</div>}
      {cur >= 0 && <div style={{ ...fstyle("title", o.size || 130, col(its[cur][2] || "#fff")), display: "inline-block", transform: `scale(${1.1 - 0.1 * k})`, filter: `blur(${(1 - k) * 6}px)`, opacity: 0.35 + 0.65 * k }}>{its[cur][1]}</div>}
    </div>
  );
};

/* ---------- 字幕：单行、关键词标黄，底边 SUB_Y（默认 1470，时间线 sub_y 可改） ---------- */
const SubLine: React.FC<{ text: string; hl: string[]; instant?: boolean }> = ({ text, hl, instant }) => {
  const plain = !!useTL().plain_subs;   // 素版字幕：白字柔阴影，不描粗边、不弹
  const frame = useFrame30();
  const s = plain ? 1 : interpolate(frame, [0, 4], [0.9, 1], { extrapolateRight: "clamp", easing: Easing.out(Easing.back(2)) });
  const sk = plain && !instant ? interpolate(frame, [0, 5], [0, 1], { extrapolateLeft: "clamp", extrapolateRight: "clamp", easing: Easing.out(Easing.cubic) }) : 1;
  const parts: { s: string; h: boolean }[] = [];
  let rest = text;
  while (rest.length) {
    let hit = -1, word = "";
    for (const w of hl) { const k = rest.indexOf(w); if (k >= 0 && (hit < 0 || k < hit)) { hit = k; word = w; } }
    if (hit < 0) { parts.push({ s: rest, h: false }); break; }
    if (hit > 0) parts.push({ s: rest.slice(0, hit), h: false });
    parts.push({ s: word, h: true });
    rest = rest.slice(hit + word.length);
  }
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: SUB_Y - 104, height: 104, display: "flex", justifyContent: "center", alignItems: "flex-end" }}>
      <div style={{
        transform: `scale(${s}) translateY(${(1 - sk) * 8}px)`, opacity: 0.35 + 0.65 * sk, fontFamily: BODY, fontSize: plain ? 80 : 76, lineHeight: 1.2, color: "#fff", whiteSpace: "nowrap",
        ...(plain ? { textShadow: STRONG }
          : { WebkitTextStroke: `11px ${COL.ink}`, paintOrder: "stroke fill", textShadow: "0 4px 12px rgba(0,0,0,.35)" }),
      }}>
        {parts.map((p, i) => <span key={i} style={{ color: p.h ? COL.hl : "#fff" }}>{p.s}</span>)}
      </div>
    </div>
  );
};

const Subs: React.FC = () => {
  const tl = useTL();
  return (
  <>
    {tl.subs.map((s, i) => (
      <Sequence key={i} from={f(s.t0)} durationInFrames={Math.max(1, f(s.t1) - f(s.t0))}>
        <SubLine text={s.text} hl={s.hl} instant={s.t0 < 0.05} />
      </Sequence>
    ))}
  </>
  );
};

/* ---------- 外景打码：窗外/露台外能认出位置的地方，按关键帧移动的模糊块 ---------- */
// tl.masks: [{t0, t1, keys: [[成片秒, [[x0,y0,x1,y1], ...]], ...]}]，同一段里每个关键帧的块数一样，中间线性插值
const Masks: React.FC = () => {
  const tl = useTL();
  const frame = useCurrentFrame();
  const t = frame / FPS;
  return (
    <>
      {(tl.masks || []).map((m: any, i: number) => {
        if (t < m.t0 || t >= m.t1) return null;
        const ks = m.keys;
        let a = ks[0], b = ks[ks.length - 1];
        for (let j = 0; j < ks.length - 1; j++) if (t >= ks[j][0] && t <= ks[j + 1][0]) { a = ks[j]; b = ks[j + 1]; break; }
        const u = b[0] > a[0] ? Math.min(1, Math.max(0, (t - a[0]) / (b[0] - a[0]))) : 0;
        const fade = Math.min(1, (t - m.t0) / 0.15, (m.t1 - t) / 0.15);
        return a[1].map((r: number[], k: number) => {
          const q = r.map((v, n) => v + (b[1][k][n] - v) * u);
          if (q[2] - q[0] < 4 || q[3] - q[1] < 4) return null;
          return <div key={`${i}-${k}`} style={{ position: "absolute", left: q[0], top: q[1], width: q[2] - q[0], height: q[3] - q[1],
            backdropFilter: "blur(30px)", WebkitBackdropFilter: "blur(30px)", borderRadius: 36, opacity: fade }} />;
        });
      })}
    </>
  );
};

export const Vlog: React.FC<{ tl: TL }> = ({ tl }) => {
  const t = tl as any;
  FPS = t.fps || 30;
  CLIPDIR = t.clipdir || "clips";
  COL = { ...COL_DEFAULT, ...(t.colors || {}) };
  SUB_Y = t.sub_y || 1470;
  if (t.fonts?.title) { TITLE = t.fonts.title.family; TITLE_FILE = t.fonts.title.file; FAM.title = TITLE; }
  if (t.colors?.hl) YEL = t.colors.hl;
  if (t.plan) { ROOMS = t.plan.rooms; OUTER = t.plan.outer; MINI_ALWAYS = t.plan.always; ORIGIN = t.plan.origin; }
  if (t.fonts?.body) { BODY = t.fonts.body.family; BODY_FILE = t.fonts.body.file; }
  return (
  <TLCtx.Provider value={t}>
  <AbsoluteFill style={{ background: "#000" }}>
    <Fonts />
    <Shake>
      {/* dof 虚化 / tzoom 定点推近作用在实拍层上（打码层跟着一起动），字不受影响 */}
      <CamFx ov={t.ov}>
        <Base />
        <Inserts />
        <Masks />
      </CamFx>
      <Overlays />
      <Subs />
    </Shake>
  </AbsoluteFill>
  </TLCtx.Provider>
  );
};
