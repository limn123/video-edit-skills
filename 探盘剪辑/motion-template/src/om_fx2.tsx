// 探盘积木第二批（2026-11-29，学 OpenMontage 动效包，代码自己写）。Vlog.tsx 里按时间线 kind 分发：
//   pivot     实拍让位给数字（video-text-pivot）：整屏实拍缩成卡片上移，下半屏弹出大数字；可接一句打字 + 黄线
//   beatslam  一拍一砸字（kinetic-beat-slam）：一个重音换一句，每句换一种入场，带方向模糊，最后一拍叠回前面几句 + 黄线
//   typo      打字带错字（discrete-text-sequence）：打错、回删、停顿想一想
//   growcount 数字越数越大（counting-dynamic-scale）：数字一边数一边变大，落定后单位弹进
// 用法和参数见 references/时间线格式.md 的“11.29 第二批”一节。
import React from "react";
import { AbsoluteFill, Easing, interpolate, useVideoConfig } from "remotion";
import { CL, EIO, FxEnv, HARD, backOut, clamp01, exitK, inv, useFrame30 } from "./om_fx";

/* ---------------------------------------------------------------- pivot 实拍让位给数字 */
// {"kind":"pivot","t0":..,"t1":..,"slideAt":?,"stat":"128万","statSub":"总价（示意）","statY":1330,"pivotAt":?,"line":"到底值不值","hl":["值不值"],"cy":600,"s":0.58}
// 实拍卡片的动作在 om_fx.tsx 的 pivotCard（CamFx 里），这里只画数字和那句话。
// 参数（原例子）：卡片 0.8 秒 power3.out；数字晚 0.2 秒、0.6 秒 back.out(1.6) 从下面升上来，停住时轻呼吸；
//   退场 0.6 秒 power3.out（卡片往左半屏、数字往左 0.7 屏、缩 0.8、淡出）；0.5 秒后打字 30 字/秒；打完 0.1 秒黄线 0.5 秒拉开，光晕晚 0.18 秒
const DepthText: React.FC<{ text: string; size: number; font: string }> = ({ text, size, font }) => (
  <span style={{ position: "relative", display: "inline-block", fontFamily: font, fontSize: size, lineHeight: 1, whiteSpace: "nowrap" }}>
    {[4, 3, 2, 1].map((i) => (
      <span key={i} style={{ position: "absolute", left: i * size * 0.018, top: i * size * 0.022, color: `rgba(20,16,10,${(0.55 - i * 0.08).toFixed(2)})` }}>{text}</span>
    ))}
    <span style={{ position: "relative", color: "#fff", textShadow: "0 0 3px rgba(0,0,0,.6)" }}>{text}</span>
  </span>
);

const paintHl = (s: string, hl: string[], yel: string) => {
  const out: React.ReactNode[] = [];
  let rest = s;
  let key = 0;
  while (rest) {
    let best = -1;
    let w = "";
    for (const h of hl) {
      const p = rest.indexOf(h);
      if (p >= 0 && (best < 0 || p < best)) {
        best = p;
        w = h;
      }
    }
    if (best < 0) {
      out.push(rest);
      break;
    }
    if (best) out.push(rest.slice(0, best));
    out.push(<span key={key++} style={{ color: yel }}>{w}</span>);
    rest = rest.slice(best + w.length);
  }
  return out;
};

export const PivotFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const T = o.t0 + frame / 30;
  const sa = o.slideAt ?? o.t0 + 0.2;
  const fam = `"${o.font || env.title}", "Smiley Sans"`;
  const kIn = clamp01((T - (sa + 0.2)) / 0.6);
  const sIn = kIn > 0 ? backOut(1.6)(kIn) : 0;
  const kOut = o.pivotAt != null ? Easing.out(Easing.cubic)(inv(o.pivotAt, o.pivotAt + 0.6, T)) : EIO(inv(o.t1 - 0.6, o.t1 - 0.2, T));
  const breath = 1 + 0.012 * Math.sin((T - sa) * 4.2);
  const statY = o.statY ?? 1330;
  const lineAt = o.pivotAt != null ? o.pivotAt + 0.5 : Infinity;
  const chars = o.line ? Array.from(String(o.line)) : [];
  const nType = Math.max(0, Math.min(chars.length, Math.floor((T - lineAt) * 30)));
  const typed = chars.slice(0, nType).join("");
  const typeEnd = lineAt + chars.length / 30;
  const pill = Easing.out(Easing.cubic)(inv(typeEnd + 0.1, typeEnd + 0.6, T));
  const glow = Easing.out(Easing.quad)(inv(typeEnd + 0.28, typeEnd + 0.7, T));
  const q = exitK(frame, dur);
  const ls = o.lineSize || 104;
  return (
    <AbsoluteFill style={{ opacity: 1 - q }}>
      {o.stat && kIn > 0 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: statY, display: "flex", flexDirection: "column", alignItems: "center",
          opacity: Math.min(1, kIn * 3) * (1 - kOut),
          transform: `translate(${(-756 * (o.pivotAt != null ? kOut : 0)).toFixed(1)}px, ${((1 - sIn) * 60).toFixed(1)}px) scale(${((0.8 + 0.2 * sIn) * (1 - 0.2 * kOut) * breath).toFixed(4)})` }}>
          <DepthText text={o.stat} size={o.size || 230} font={fam} />
          {o.statSub && <span style={{ fontFamily: `"Smiley Sans"`, fontSize: o.subSize || 60, color: env.yel, textShadow: HARD, marginTop: 18 }}>{o.statSub}</span>}
        </div>
      )}
      {o.line && T >= lineAt && (
        <div style={{ position: "absolute", left: 0, right: 0, top: o.lineY ?? 880, display: "flex", flexDirection: "column", alignItems: "center" }}>
          <div style={{ fontFamily: fam, fontSize: ls, color: "#fff", textShadow: HARD, whiteSpace: "nowrap" }}>
            {paintHl(typed, o.hl || [], env.yel)}
            <span style={{ display: "inline-block", width: 8, height: ls * 0.9, marginLeft: 8, background: env.yel, verticalAlign: "middle",
              opacity: T < typeEnd + 0.6 && Math.sin(T * 7) > -0.3 ? 1 : 0 }} />
          </div>
          <div style={{ width: Math.min(980, chars.length * ls * 1.02), height: 12, borderRadius: 6, marginTop: 14, background: env.yel,
            transform: `scaleX(${pill})`, transformOrigin: "left center", boxShadow: glow > 0 ? `0 0 ${(30 * glow).toFixed(0)}px ${env.yel}` : undefined }} />
        </div>
      )}
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- beatslam 一拍一砸字 */
// {"kind":"beatslam","t0":..,"t1":..,"items":[[重音秒, "这房子", "房子"?], …],"y":?,"size":?,"font":?,"finale":true,"lead":0.12}
// 规则：重音表是实测的（不是均匀节拍）；每句提前 lead（0.04–0.19 秒，默认 0.12）出发、重音那帧到位（outQuad，速度留到最后 + 方向模糊），
//   到位后 0.15 秒从 1.06 压回 1；入场方向按句轮换（放大冲镜 / 左飞 / 下飞带转 / 掉落 / 右飞）——同一种入场用到底是“平庸但能用”的标志；
//   一种强调色只给关键词；最后一拍把前面几句叠回来（半大、淡）+ 黄线一扫，停住。横竖屏都能用。
const SLAM_ENT = ["scale", "x", "y", "drop", "xr"] as const;
export const BeatSlam: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const { width: VW, height: VH } = useVideoConfig();
  const T = o.t0 + frame / 30;
  const items: [number, string, string?][] = o.items || [];
  const lead = o.lead ?? 0.12;
  const size = o.size || Math.round(VW * 0.15);
  const fam = `"${o.font || env.title}", "Smiley Sans"`;
  const cy = o.y ?? VH * 0.46;
  let cur = -1;
  items.forEach((it, i) => {
    if (T >= it[0] - lead) cur = i;
  });
  if (cur < 0) return null;
  const fin = o.finale !== false && cur === items.length - 1 && T >= items[cur][0];
  const q = exitK(frame, dur);
  const paint = (text: string, hlw?: string) => (hlw ? paintHl(text, [hlw], env.yel) : text);
  const id = `slam${String(o.t0).replace(".", "_")}`;
  const [beat, text, hlw] = items[cur];
  const p = clamp01((T - (beat - lead)) / lead);
  const e = 1 - Math.pow(1 - p, 2);
  const ent = SLAM_ENT[cur % SLAM_ENT.length];
  const settle = interpolate(T - beat, [0, 0.15], [1.06, 1], CL);
  let tr = "";
  let bx = 0;
  let by = 0;
  if (ent === "scale") { tr = `scale(${(2.2 - 1.2 * e).toFixed(4)})`; bx = by = (1 - e) * 10; }
  if (ent === "x") { tr = `translateX(${(-VW * 0.6 * (1 - e)).toFixed(1)}px)`; bx = (1 - e) * 26; }
  if (ent === "xr") { tr = `translateX(${(VW * 0.6 * (1 - e)).toFixed(1)}px)`; bx = (1 - e) * 26; }
  if (ent === "y") { tr = `translateY(${(VH * 0.25 * (1 - e)).toFixed(1)}px) rotate(${(-8 * (1 - e)).toFixed(2)}deg)`; by = (1 - e) * 26; }
  if (ent === "drop") { tr = `translateY(${(-VH * 0.3 * (1 - e)).toFixed(1)}px)`; by = (1 - e) * 26; }
  const blurOn = bx + by > 0.1;
  const finK = fin ? Easing.out(Easing.cubic)(inv(beat, beat + 0.35, T)) : 0;
  const under = fin ? Easing.out(Easing.cubic)(inv(beat + 0.15, beat + 0.55, T)) : 0;
  const lineH = size * 1.18;
  return (
    <AbsoluteFill style={{ opacity: 1 - q }}>
      {blurOn && (
        <svg width={0} height={0} style={{ position: "absolute" }}>
          <defs>
            <filter id={id} x="-60%" y="-60%" width="220%" height="220%"><feGaussianBlur stdDeviation={`${bx.toFixed(2)} ${by.toFixed(2)}`} /></filter>
          </defs>
        </svg>
      )}
      {fin &&
        items.slice(0, -1).map((it, i) => {
          const n = items.length - 1;
          const yy = cy - size * 0.55 - 24 - lineH * 0.62 * (n - i); // 叠在主句上沿再往上，留 24px 不压主句
          return (
            <div key={i} style={{ position: "absolute", left: 0, right: 0, top: yy, textAlign: "center", fontFamily: fam, fontSize: size * 0.5, color: "#fff", textShadow: HARD,
              whiteSpace: "nowrap", opacity: 0.75 * finK, transform: `translateY(${((1 - finK) * 30).toFixed(1)}px)` }}>{paint(it[1], it[2])}</div>
          );
        })}
      <div style={{ position: "absolute", left: 0, right: 0, top: cy - size * 0.55, display: "flex", flexDirection: "column", alignItems: "center" }}>
        <div style={{ fontFamily: fam, fontSize: size, color: "#fff", textShadow: HARD, whiteSpace: "nowrap", lineHeight: 1.1,
          transform: `${tr} scale(${T >= beat ? settle : 1})`, filter: blurOn ? `url(#${id})` : undefined, opacity: Math.min(1, p * 4) }}>{paint(text, hlw)}</div>
        {fin && (
          <div style={{ width: Math.min(VW * 0.86, Array.from(text).length * size * 1.02), height: Math.max(8, size * 0.07), borderRadius: 6, marginTop: 6, background: env.yel,
            transform: `scaleX(${under})`, transformOrigin: "left center", boxShadow: "0 3px 8px rgba(0,0,0,.5)" }} />
        )}
      </div>
    </AbsoluteFill>
  );
};

/* ---------------------------------------------------------------- typo 打字带错字 */
// 和口播 typing.tsx 同一套脚本：steps = ["其实最该看的是", ["pause", 0.8], "地段", ["back", 2], "总价"]
//   字符串 = 一个个打（间隔 0.11 秒 ±35%）、pause = 停住想（0.8–2 秒）、back = 回删（每字 0.06 秒）、paste = 一下出一串
// {"kind":"typo","t0":..,"t1":..,"steps":[…],"y":820,"size":96,"font":?,"hl":["总价"],"rate":0.11,"delay":0.15}
const rndp = (i: number) => {
  const x = Math.sin(i * 127.1 + 311.7) * 43758.5453;
  return x - Math.floor(x);
};
export const typeStates2 = (start: number, steps: any[], rate = 0.11, jitter = 0.35) => {
  const out: { t: number; text: string }[] = [{ t: start, text: "" }];
  let cur = "";
  let t = start;
  let i = 0;
  for (const s of steps) {
    if (typeof s === "string") {
      for (const ch of Array.from(s)) {
        t += rate * (1 + (rndp(13 + i++) - 0.5) * 2 * jitter);
        cur += ch;
        out.push({ t, text: cur });
        if ("，。！？、,.!?".includes(ch)) t += 0.3;
      }
    } else if (s[0] === "pause") t += s[1];
    else if (s[0] === "back") {
      const arr = Array.from(cur);
      for (let k = 0; k < s[1]; k++) {
        t += 0.06;
        arr.pop();
        out.push({ t, text: arr.join("") });
      }
      cur = arr.join("");
      t += 0.12;
    } else if (s[0] === "paste") {
      t += rate;
      cur += s[1];
      out.push({ t, text: cur });
    }
  }
  return out;
};
export const TypoFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const T = o.t0 + frame / 30;
  const st = React.useMemo(() => typeStates2(o.t0 + (o.delay ?? 0.15), o.steps || [], o.rate ?? 0.11), [o]);
  let k = -1;
  st.forEach((s, i) => {
    if (T >= s.t) k = i;
  });
  const text = k >= 0 ? st[k].text : "";
  const since = k >= 0 ? T - st[k].t : 9;
  const done = k === st.length - 1;
  const blink = (since < 0.45 && !done) || Math.sin(((T - o.t0) / 0.9) * Math.PI * 2 + Math.PI / 2) > 0;
  const lastT = st[st.length - 1].t;
  const pk = T >= lastT ? Math.sin(Math.PI * clamp01((T - lastT) / 0.2)) : 0;
  const size = o.size || 96;
  const q = exitK(frame, dur);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 820, display: "flex", justifyContent: "center", opacity: 1 - q, transform: `translateY(${-q * 16}px)` }}>
      <div style={{ fontFamily: `"${o.font || env.title}", "Smiley Sans"`, fontSize: size, color: "#fff", textShadow: HARD, whiteSpace: "nowrap", display: "flex", alignItems: "center",
        transform: `scale(${1 + 0.05 * pk})` }}>
        <span>{paintHl(text, o.hl || [], env.yel)}</span>
        <span style={{ display: "inline-block", width: Math.max(5, size * 0.07), height: size * 0.92, marginLeft: size * 0.06, background: env.yel, boxShadow: "0 2px 6px rgba(0,0,0,.6)",
          opacity: blink && !(done && T > lastT + 1.2) ? 1 : 0 }} />
      </div>
    </div>
  );
};

/* ---------------------------------------------------------------- growcount 数字越数越大 */
// {"kind":"growcount","t0":..,"t1":..,"from":80,"to":300,"dur":1.8,"size":260,"sizeFrom":0.5,"suffix":"万","label":"小字","y":860,"decimals":0}
// 数字和字号走同一条 power2.out（1.2–2.5 秒），起始字号 = 落定的 40–60%；落定后单位 0.45 秒 back.out(1.6) 从右弹进，小字再晚 0.15 秒淡入
export const GrowFx: React.FC<{ o: any; dur: number; env: FxEnv }> = ({ o, dur, env }) => {
  const frame = useFrame30();
  const T = frame / 30;
  const d = o.dur ?? 1.8;
  const k = Easing.out(Easing.quad)(clamp01((T - 0.1) / d));
  const from = o.from ?? 0;
  const v = from + ((o.to ?? 100) - from) * k;
  const size = o.size || 260;
  const sf = o.sizeFrom ?? 0.5;
  const fs = size * (sf + (1 - sf) * k);
  const ks = clamp01((T - 0.1 - d) / 0.45);
  const sk = ks > 0 ? backOut(1.6)(ks) : 0;
  const kl = Easing.out(Easing.cubic)(clamp01((T - 0.25 - d) / 0.4));
  const q = exitK(frame, dur);
  return (
    <div style={{ position: "absolute", left: 0, right: 0, top: o.y ?? 860, display: "flex", flexDirection: "column", alignItems: "center", opacity: 1 - q, transform: "translateY(-50%)" }}>
      <div style={{ display: "flex", alignItems: "baseline", whiteSpace: "nowrap" }}>
        <span style={{ fontFamily: `"IT", "${env.title}"`, fontWeight: 900, fontSize: fs, color: "#fff", textShadow: HARD, lineHeight: 1, fontVariantNumeric: "tabular-nums" }}>{v.toFixed(o.decimals ?? 0)}</span>
        {o.suffix && (
          <span style={{ fontFamily: `"${env.title}"`, fontSize: size * 0.34, color: env.yel, textShadow: HARD, marginLeft: size * 0.05, display: "inline-block", opacity: Math.min(1, ks * 3),
            transform: `translateX(${((1 - sk) * 40).toFixed(1)}px) scale(${(0.6 + 0.4 * sk).toFixed(3)})`, transformOrigin: "left bottom" }}>{o.suffix}</span>
        )}
      </div>
      {o.label && (
        <div style={{ fontFamily: `"Smiley Sans"`, fontSize: size * 0.22, color: "#fff", textShadow: HARD, marginTop: size * 0.06, opacity: kl, transform: `translateY(${((1 - kl) * 14).toFixed(1)}px)` }}>{o.label}</div>
      )}
    </div>
  );
};
