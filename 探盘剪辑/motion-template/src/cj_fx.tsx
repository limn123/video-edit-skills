// 12.5 示例云苑新加的小积木（Vlog.tsx 里按 kind 分发，写法见 references/时间线格式.md 的 12.5 一节）：
//   swappair   两个词并排，说到“切换”那一下沿弧线互换位置（儿童房 ⇄ 书房）
//   hop        一个字一个字跳进来，每个字落在口播说到它的那一帧（一 · 步 · 到 · 位）
//   flowrow    几个字排一行，说到哪个落哪个，中间箭头先画出来（洗 → 切 → 炒）
//   routeline  位置线路图：线画到哪站亮哪站，段上浮小字（小区 —400米— 汽车站 —班车直达— 上海）
//   pintrack   字钉在实拍的东西上、跟着镜头走（锚点由 scripts/track_pins.py 逐帧跟踪出来）
// 时间都是成片绝对秒；动画按 30 帧当量算，60 帧渲染时长不变。
import React from "react";
import { interpolate, Easing } from "remotion";
import { CL, EO, HARD, useFrame30 } from "./om_fx";

const f30 = (t: number) => Math.round(t * 30);
const at30 = (t: number, t0: number) => f30(t) - f30(t0);
const fam = (title: string) => `"${title}", "Smiley Sans"`;

type Env = { title: string; yel: string };

export const SwapPair: React.FC<{ o: any; dur: number; env: Env }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const size = o.size || 120;
  const y = o.y ?? 1180;
  const gap = o.gap ?? 150;                     // 两个词中心之间留给箭头的距离
  const wa = Array.from(String(o.a)).length * size, wb = Array.from(String(o.b)).length * size;
  // 左词中心、右词中心
  const xl = 540 - (wa + wb + gap) / 2 + wa / 2;
  const xr = 540 + (wa + wb + gap) / 2 - wb / 2;
  const xr2 = 540 + (wa + wb + gap) / 2 - wa / 2;   // 换完以后 a 在右边的中心
  const xl2 = 540 - (wa + wb + gap) / 2 + wb / 2;   // 换完以后 b 在左边的中心
  const S = at30(o.at, o.t0);
  const k = interpolate(frame, [S, S + 13], [0, 1], { ...CL, easing: Easing.inOut(Easing.cubic) });
  const lift = Math.sin(Math.PI * k) * (o.arc ?? 120);
  const ka = interpolate(frame, [0, 9], [0, 1], { ...CL, easing: EO });
  const kb = interpolate(frame, [o.bDelay ?? 5, (o.bDelay ?? 5) + 9], [0, 1], { ...CL, easing: EO });
  const out = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const ar = interpolate(frame, [7, 16], [0, 1], { ...CL, easing: EO });
  const spin = interpolate(frame, [S, S + 13], [0, 180], { ...CL, easing: Easing.inOut(Easing.cubic) });
  const land = interpolate(frame, [S + 13, S + 17, S + 22], [1, 1.07, 1], CL);
  const word = (t: string, x: number, dy: number, kk: number, color: string) => (
    <div style={{ position: "absolute", left: x, top: y + dy, transform: `translate(-50%, -50%) translateY(${(1 - kk) * 16}px) scale(${k > 0.99 ? land : 1})`,
      opacity: kk * (1 - out), filter: `blur(${(1 - kk) * 6}px)`, fontFamily: fam(env.title), fontSize: size, color, lineHeight: 1.1, whiteSpace: "nowrap", textShadow: HARD }}>{t}</div>
  );
  const ca = o.colorA || "#fff", cb = o.colorB || "#fff";
  return (
    <div style={{ position: "absolute", inset: 0 }}>
      {word(o.a, xl + (xr2 - xl) * k, -lift, ka, ca)}
      {word(o.b, xr + (xl2 - xr) * k, lift, kb, cb)}
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, opacity: ar * (1 - out), filter: "drop-shadow(0 3px 3px rgba(0,0,0,.7)) drop-shadow(0 0 10px rgba(0,0,0,.4))" }}>
        <g transform={`translate(${540 - (wa + wb + gap) / 2 + gap / 2 + wa + (wb - wa) * k} ${y}) rotate(${spin})`} stroke={env.yel} strokeWidth={8} fill="none" strokeLinecap="round" strokeLinejoin="round">
          <path d="M -34 -12 H 30 M 16 -26 L 32 -12 L 16 2" />
          <path d="M 34 14 H -30 M -16 0 L -32 14 L -16 28" />
        </g>
      </svg>
    </div>
  );
};

export const Hop: React.FC<{ o: any; dur: number; env: Env }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const size = o.size || 170;
  const y = o.y ?? 900;
  const items: [string, number, string?][] = o.items;
  const gap = o.gap ?? 14;
  const w = items.length * size + (items.length - 1) * gap;
  const x0 = 540 - w / 2 + size / 2;
  const out = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const L = 8;   // 起跳到落地 8 帧（落在说到这个字的那一帧）
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - out, transform: `translateY(${-14 * out}px)` }}>
      {items.map(([ch, t, c], i) => {
        const T = at30(t, o.t0);
        const k = interpolate(frame, [T - L, T], [0, 1], { ...CL, easing: Easing.out(Easing.quad) });
        if (k <= 0) return null;
        const x = x0 + i * (size + gap);
        const dx = (1 - k) * -90;
        const dy = -Math.sin(Math.PI * k) * 70 * (1 - k * 0.3) + (1 - k) * -30;
        const sq = interpolate(frame, [T, T + 3, T + 8], [0.86, 1.04, 1], CL);
        return (
          <div key={i} style={{ position: "absolute", left: x + dx, top: y + dy, transformOrigin: "50% 100%",
            transform: `translate(-50%, -50%) scale(${frame >= T ? 1 / Math.sqrt(sq) : 1}, ${frame >= T ? sq : 1})`,
            opacity: interpolate(k, [0, 0.35], [0, 1], CL), fontFamily: fam(env.title), fontSize: size, color: c || "#fff", lineHeight: 1, whiteSpace: "nowrap", textShadow: HARD }}>{ch}</div>
        );
      })}
      {o.small && (
        <div style={{ position: "absolute", left: 0, right: 0, top: y + size * 0.62 + 18, textAlign: "center", fontFamily: `"Smiley Sans"`, fontSize: o.smallSize || 56,
          color: env.yel, textShadow: HARD, opacity: interpolate(frame, [at30(o.smallAt ?? o.t1, o.t0), at30(o.smallAt ?? o.t1, o.t0) + 8], [0, 1], CL) }}>{o.small}</div>
      )}
    </div>
  );
};

// flowrow  厨房动线：几个字排一行，说到哪个字落哪个字（6 帧放大收回 + 模糊），前一个字到这个字之间的箭头在它落下前画出来
//   {"kind":"flowrow","items":[["洗", 秒], ["切", 秒], ["炒", 秒, "#3EE2C4"]],"y":1150,"size":130,"gap":150}
export const FlowRow: React.FC<{ o: any; dur: number; env: Env }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const items: [string, number, string?][] = o.items;
  const size = o.size || 130, y = o.y ?? 1150, gap = o.gap ?? 150;
  const n = items.length;
  const W = n * size + (n - 1) * gap;
  const xc = (i: number) => 540 - W / 2 + size / 2 + i * (size + gap);
  const out = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const L = 6;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - out }}>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, filter: "drop-shadow(0 3px 3px rgba(0,0,0,.7)) drop-shadow(0 0 10px rgba(0,0,0,.4))" }}>
        {items.slice(1).map((it, j) => {
          const i = j + 1;
          const T = at30(it[1], o.t0);
          const k = interpolate(frame, [T - L - 5, T - L + 1], [0, 1], { ...CL, easing: Easing.inOut(Easing.cubic) });
          if (k <= 0) return null;
          const xa = xc(i - 1) + size / 2 + 22, xb = xc(i) - size / 2 - 22;
          const xe = xa + (xb - xa) * k;
          return (
            <g key={i} stroke={env.yel} strokeWidth={9} fill="none" strokeLinecap="round" strokeLinejoin="round">
              <path d={`M ${xa} ${y} H ${xe}`} />
              {k > 0.85 && <path d={`M ${xe - 20} ${y - 18} L ${xe} ${y} L ${xe - 20} ${y + 18}`} opacity={(k - 0.85) / 0.15} />}
            </g>
          );
        })}
      </svg>
      {items.map(([ch, t, c], i) => {
        const T = at30(t, o.t0);
        const k = interpolate(frame, [T - L, T], [0, 1], { ...CL, easing: EO });
        if (k <= 0) return null;
        const pop = frame >= T ? interpolate(frame, [T, T + 3, T + 8], [1, 1.08, 1], CL) : 1.5 - 0.5 * k;
        return (
          <div key={i} style={{ position: "absolute", left: xc(i), top: y, transform: `translate(-50%, -52%) scale(${pop})`, opacity: k, filter: `blur(${(1 - k) * 8}px)`,
            fontFamily: fam(env.title), fontSize: size, color: c || "#fff", lineHeight: 1, whiteSpace: "nowrap", textShadow: HARD }}>{ch}</div>
        );
      })}
    </div>
  );
};

// routeline  位置线路图：一条横线连几站，说到哪站线画到哪站、那站点亮出站名；段上的小字（400米 / 班车直达）说到时浮出；
//   最后一站下面可以再出一行小字（7号线 · 美兰湖），最后一站一圈一圈往外扩
//   {"kind":"routeline","y":1260,"x0":160,"x1":860,"stations":[["小区", 秒], ["本地汽车站", 秒], ["上海", 秒, "7号线 · 美兰湖", 秒]],"segs":[["400米", 秒], ["班车直达", 秒]]}
export const RouteLine: React.FC<{ o: any; dur: number; env: Env }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const st: [string, number, string?, number?][] = o.stations;
  const segs: [string, number][] = o.segs || [];
  const y = o.y ?? 1260, x0 = o.x0 ?? 160, x1 = o.x1 ?? 860, fs = o.fs ?? 50;
  const xs = st.map((_, i) => x0 + ((x1 - x0) * i) / Math.max(1, st.length - 1));
  const T = st.map((s) => at30(s[1], o.t0));
  const out = interpolate(frame, [dur - 8, dur], [0, 1], { ...CL, easing: Easing.in(Easing.cubic) });
  const lit = st.map((_, i) => interpolate(frame, [T[i] - 3, T[i] + 3], [0, 1], { ...CL, easing: EO }));
  const D: (number | null)[] = o.draws || [];
  const draw = st.map((_, i) => (i === 0 ? 1 : interpolate(frame, [D[i] != null ? Math.min(at30(D[i] as number, o.t0), T[i] - 4) : T[i] - 10, T[i] - 1], [0, 1], { ...CL, easing: Easing.inOut(Easing.cubic) })));
  let front = xs[0];
  for (let i = 1; i < st.length; i++) if (draw[i] > 0) front = xs[i - 1] + (xs[i] - xs[i - 1]) * draw[i];
  const last = lit.reduce((a, v, i) => (v > 0.5 ? i : a), -1);
  const ring = (frame % 30) / 30;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - out }}>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, filter: "drop-shadow(0 3px 3px rgba(0,0,0,.65)) drop-shadow(0 0 12px rgba(0,0,0,.35))" }}>
        <path d={`M ${xs[0]} ${y} H ${front}`} stroke={env.yel} strokeWidth={13} strokeLinecap="round" fill="none" />
        {last >= 0 && <circle cx={xs[last]} cy={y} r={18 + 26 * ring} fill="none" stroke="#fff" strokeWidth={3} opacity={0.8 * (1 - ring)} />}
        {st.map((_, i) => (
          <circle key={i} cx={xs[i]} cy={y} r={19 * (0.6 + 0.4 * lit[i]) * (frame >= T[i] ? interpolate(frame, [T[i], T[i] + 3, T[i] + 8], [1, 1.35, 1], CL) : 1)}
            fill="#fff" stroke={env.yel} strokeWidth={6} opacity={lit[i]} />
        ))}
        {draw.some((d, i) => i > 0 && d > 0 && d < 1) && <circle cx={front} cy={y} r={9} fill="#fff" />}
      </svg>
      {st.map(([name, , sub, subT], i) => {
        const k = lit[i];
        const isLast = i === st.length - 1 && st.length > 1;
        const pos: React.CSSProperties = isLast ? { right: 1080 - Math.min(975, xs[i] + 140), textAlign: "right" } : { left: xs[i], transform: "translateX(-50%)" };
        const ks = sub != null ? interpolate(frame, [at30(subT ?? st[i][1], o.t0), at30(subT ?? st[i][1], o.t0) + 8], [0, 1], { ...CL, easing: EO }) : 0;
        return (
          <React.Fragment key={i}>
            <div style={{ position: "absolute", top: y + 44, ...pos, opacity: k, fontFamily: fam(env.title), fontSize: fs, color: "#fff", whiteSpace: "nowrap", lineHeight: 1.1, textShadow: HARD,
              filter: `blur(${(1 - k) * 5}px)` }}>
              <span style={{ display: "inline-block", transform: `translateY(${(1 - k) * 14}px)` }}>{name}</span>
            </div>
            {sub != null && (
              <div style={{ position: "absolute", top: y + 44 + fs * 1.25, ...pos, opacity: ks, fontFamily: `"Smiley Sans"`, fontSize: o.subFs ?? 44, color: env.yel, whiteSpace: "nowrap", textShadow: HARD,
                clipPath: `inset(-20px ${(1 - ks) * 100}% -20px -20px)` }}>{sub}</div>
            )}
          </React.Fragment>
        );
      })}
      {segs.map(([label, t], i) => {
        const S = at30(t, o.t0);
        const k = interpolate(frame, [S - 7, S + 1], [0, 1], { ...CL, easing: EO });
        const xm = (xs[i] + xs[i + 1]) / 2;
        return (
          <div key={`s${i}`} style={{ position: "absolute", left: xm, top: y - 50, transform: `translate(-50%, -100%) translateY(${(1 - k) * 16}px)`, opacity: k, fontFamily: fam(env.title),
            fontSize: o.segFs ?? 46, color: env.yel, whiteSpace: "nowrap", textShadow: HARD }}>{label}</div>
        );
      })}
    </div>
  );
};

// pintrack  字钉在实拍的东西上（12.5 厨房：洗 → 水槽、切 → 台面转角、炒 → 灶台）：scripts/track_pins.py 逐帧跟踪出锚点，
//   字在锚点上方、跟着镜头走；说到哪个字，就从上一个锚点顺着台面画一段线连过来（连起来是台面的 L 形）
//   {"kind":"pintrack","pins":[{"ch":"洗","t":秒,"color":"#..","keys":[[秒,x,y],...]}],"size":110,"dy":-100,"link":1}
const keyAt = (keys: number[][], T: number): [number, number] => {
  if (T <= keys[0][0]) return [keys[0][1], keys[0][2]];
  for (let i = 1; i < keys.length; i++) {
    if (T <= keys[i][0]) {
      const [t0, x0, y0] = keys[i - 1], [t1, x1, y1] = keys[i];
      const u = (T - t0) / Math.max(1e-6, t1 - t0);
      return [x0 + (x1 - x0) * u, y0 + (y1 - y0) * u];
    }
  }
  const l = keys[keys.length - 1];
  return [l[1], l[2]];
};
export const PinTrack: React.FC<{ o: any; dur: number; env: Env }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const T = o.t0 + frame / 30;
  const pins: any[] = o.pins;
  const size = o.size || 110, dy = o.dy ?? -100;
  const [xmin, xmax] = o.clampX || [110, 930];
  const out = interpolate(frame, [dur - 4, dur], [0, 1], CL);
  const L = 7;
  const pos = pins.map((p) => keyAt(p.keys, T));
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - out }}>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, filter: "drop-shadow(0 3px 3px rgba(0,0,0,.7)) drop-shadow(0 0 10px rgba(0,0,0,.4))" }}>
        {o.link ? pins.slice(1).map((p, j) => {
          const i = j + 1;
          const S = at30(p.t, o.t0);
          const k = interpolate(frame, [S - L - 2, S], [0, 1], { ...CL, easing: Easing.inOut(Easing.cubic) });
          if (k <= 0) return null;
          const [xa, ya] = pos[i - 1], [xb, yb] = pos[i];
          return <path key={i} d={`M ${xa} ${ya} L ${xa + (xb - xa) * k} ${ya + (yb - ya) * k}`} stroke={env.yel} strokeWidth={8} strokeLinecap="round" fill="none" />;
        }) : null}
        {pins.map((p, i) => {
          const S = at30(p.t, o.t0);
          const k = interpolate(frame, [S - L, S], [0, 1], { ...CL, easing: EO });
          const [x, y] = pos[i];
          if (k <= 0 || x > 1010 || x < 20) return null;
          const ring = interpolate(frame, [S, S + 12], [0, 1], CL);
          return (
            <g key={i}>
              {ring < 1 && <circle cx={x} cy={y} r={12 + 30 * ring} fill="none" stroke="#fff" strokeWidth={3} opacity={(1 - ring) * 0.9} />}
              <circle cx={x} cy={y} r={11 * k} fill="#fff" />
              <circle cx={x} cy={y} r={5 * k} fill={p.color || env.yel} />
            </g>
          );
        })}
      </svg>
      {pins.map((p, i) => {
        const S = at30(p.t, o.t0);
        const k = interpolate(frame, [S - L, S], [0, 1], { ...CL, easing: EO });
        if (k <= 0) return null;
        const [x, y] = pos[i];
        const tx = Math.min(xmax, Math.max(xmin, x + (p.dx || 0)));
        return (
          <div key={i} style={{ position: "absolute", left: tx, top: y + dy + (p.dy || 0), transform: `translate(-50%, -50%) translateY(${(1 - k) * -14}px)`, opacity: k, filter: `blur(${(1 - k) * 6}px)`,
            fontFamily: fam(env.title), fontSize: size, color: p.color || "#fff", lineHeight: 1, whiteSpace: "nowrap", textShadow: HARD }}>{p.ch}</div>
        );
      })}
    </div>
  );
};
