// 字幕组合引擎（2026-11-24 第三遍拆剪映字幕预设包后写，给以后每条口播用）
// 一组字幕 = 几块字（Blk）：每块有自己的出现时间、位置、字号、字体、颜色、入场；之后可以“变暗当底 / 让位（缩小上移）/ 切掉 / 出场”。
// 入场直接用剪映的名字，参数是拆剪映字幕预设包时逐帧量出来的：
//   时长取 902 个预设里的中位数；缩放起点、位移、模糊、发光的曲线取 A 系列 83 个单动画示范的逐帧测量。
// 画布 1080×1920，x / y 都是字块中心点的像素坐标。
import React from "react";
import { E, clamp, lerp } from "./engine/ease";
import { DENGCU, HEI, JINSHU, KUAILE, KUHEI, OLDSONG, SMILEY, SONG, YOUSHE } from "./engine/fonts";

export type Ent =
  | "渐显" | "放大" | "缩小" | "缩小II" | "向右露出" | "向左露出" | "开幕" | "向上露出" | "向下露出" | "滚入"
  | "向右缓入" | "向左缓入" | "向下滑动" | "向上滑动" | "折叠" | "水平翻转" | "雪光模糊" | "收拢" | "生长" | "生长II"
  | "吸入" | "轻微放大" | "打字光标" | "逐字显影" | "随机上升" | "呐喊声波" | "向右模糊" | "向左模糊" | "模糊发光"
  | "发光模糊" | "晕开" | "辉光" | "激光雕刻" | "圆柱体滚动" | "跃进" | "日出" | "浅入" | "无";
export type Out = "切" | "渐隐" | "缩小" | "消散" | "向左滑动" | "向上滑动";
export type KF = "song" | "hei" | "smiley" | "kuaile" | "jinshu" | "dengcu" | "oldsong" | "youshe" | "kuhei";

/** 入场默认时长（秒）= 预设包里这种动画的时长中位数 */
export const DUR: Record<Ent, number> = {
  渐显: 0.5, 放大: 0.4, 缩小: 0.4, 缩小II: 0.4, 向右露出: 0.3, 向左露出: 0.4, 开幕: 0.5, 向上露出: 0.45, 向下露出: 0.4, 滚入: 0.45,
  向右缓入: 0.43, 向左缓入: 0.43, 向下滑动: 0.5, 向上滑动: 0.5, 折叠: 0.4, 水平翻转: 0.45, 雪光模糊: 0.5, 收拢: 0.4, 生长: 0.4, 生长II: 0.4,
  吸入: 0.4, 轻微放大: 0.45, 打字光标: 0.1, 逐字显影: 0.5, 随机上升: 0.35, 呐喊声波: 0.5, 向右模糊: 0.5, 向左模糊: 0.45, 模糊发光: 0.4,
  发光模糊: 0.35, 晕开: 0.3, 辉光: 0.5, 激光雕刻: 0.5, 圆柱体滚动: 0.45, 跃进: 0.35, 日出: 0.5, 浅入: 0.25, 无: 0.01,
};

export type Seg = { s: string; c?: string; k?: number; font?: KF };
export type Move = { at: number; dx?: number; dy?: number; s?: number; dur?: number };
export type Blk = {
  text: string | Seg[]; // 字符串里 {词} = 强调色
  at: number;
  x?: number; y?: number;
  size?: number; font?: KF; weight?: number;
  color?: string; accent?: string;
  ent?: Ent; dur?: number; step?: number; // step：打字光标 / 逐字显影每个字的间隔
  vertical?: boolean; rotate?: number; spacing?: number; // spacing：字间距（em）
  alpha?: number; // 常态透明度（问号、底纹字用 0.4–0.6）
  box?: { c: string; a?: number; pad?: number; r?: number }; // 字底色块（预设里黑底 50–100%）
  under?: { c: string; at?: number; dur?: number; h?: number }; // 下划线（向右长出来）
  dim?: [number, number?, number?]; // [开始, 变到多少=0.3, 用时=0.2]：旧词原地变暗当底
  moves?: Move[]; // 让位：缩小 / 上移
  out?: { at: number; type?: Out; dur?: number };
  z?: number;
  glow?: string; // 常态外发光颜色（少用）
};

export const C = { white: "#FFFFFF", cream: "#FFF589", red: "#B71C1C", amber: "#FFBF17", yellow: "#FFDE00", gold: "#FFDC8B", dark: "#7A0F0F", gray: "#D9D9D9" };
const FAM: Record<KF, string> = { song: SONG, hei: HEI, smiley: SMILEY, kuaile: KUAILE, jinshu: JINSHU, dengcu: DENGCU, oldsong: OLDSONG, youshe: YOUSHE, kuhei: KUHEI };

/** 预设包的投影：黑、右下错开、几乎不虚 + 一圈暗晕（字越大投影越远） */
export const hard = (fs: number) =>
  `${(fs * 0.035).toFixed(1)}px ${(fs * 0.045).toFixed(1)}px 0 rgba(0,0,0,.62), 0 0 ${(fs * 0.035).toFixed(1)}px rgba(0,0,0,.7), 0 ${(fs * 0.06).toFixed(1)}px ${(fs * 0.24).toFixed(1)}px rgba(0,0,0,.45)`;

const parse = (text: string | Seg[], accent: string): Seg[] => {
  if (typeof text !== "string") return text;
  const out: Seg[] = [];
  const re = /\{([^}]*)\}/g;
  let i = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > i) out.push({ s: text.slice(i, m.index) });
    out.push({ s: m[1], c: accent });
    i = m.index + m[0].length;
  }
  if (i < text.length) out.push({ s: text.slice(i) });
  return out;
};

const bump = (p: number, a: number, peak: number, b: number) => (p <= a || p >= b ? 0 : p < peak ? (p - a) / (peak - a) : 1 - (p - peak) / (b - peak));
// 简单的确定性伪随机（随机上升的字序）
const rnd = (i: number) => {
  const x = Math.sin(i * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};

type St = {
  op: number; s: number; sx: number; tx: number; ty: number; rotY: number; rotX: number; blur: number;
  mb: [number, number]; glow: number; glowC?: string; bright: number; mask?: string; clip?: string; ghosts?: { sx: number; op: number }[];
  per?: (i: number, n: number) => React.CSSProperties; cursor?: number; flare?: number; shiftChars?: number; origin?: string; persp?: number;
};

const base = (): St => ({ op: 1, s: 1, sx: 1, tx: 0, ty: 0, rotY: 0, rotX: 0, blur: 0, mb: [0, 0], glow: 0, bright: 1 });

/** 入场：t = 当前秒，b = 字块，fs = 字号，n = 字数 */
function enter(name: Ent, t: number, b: Blk, fs: number, n: number): St {
  const st = base();
  const dur = b.dur ?? (name === "打字光标" ? (b.step ?? 0.1) * n : DUR[name]);
  const p = clamp((t - b.at) / dur);
  const F = 14; // 擦除羽化（%）
  switch (name) {
    case "无": break;
    case "渐显": st.op = p; break;
    case "放大": st.op = p; st.s = 0.6 + 0.4 * E.outCubic(p); break; // 实测 0.6→1，透明度线性
    case "缩小": st.op = 1 - (1 - clamp(p / 0.65)) ** 2; st.s = 1.33 - 0.33 * E.outCubic(p); st.blur = fs * 0.09 * (1 - p) ** 2; break; // 实测 1.33→1，先糊后清
    case "缩小II": st.op = 0.3 + 0.7 * clamp(p / 0.3); st.s = Math.exp(3.2 * (1 - p) ** 1.25); st.blur = fs * 0.03 * (1 - p); break; // 实测：开头约 24 倍（满屏只看得见几笔），按对数近似匀速缩回，最后 20% 收住
    case "向右露出": { const r = E.outQuad(p) * (100 + F); st.mask = `linear-gradient(90deg, #000 ${r - F}%, transparent ${r}%)`; break; }
    case "向左露出": { const r = E.outQuad(p) * (100 + F); st.mask = `linear-gradient(270deg, #000 ${r - F}%, transparent ${r}%)`; break; }
    case "开幕": { const h = 50 * (1 - E.outCubic(clamp((p - 0.12) / 0.88))); st.clip = `inset(0 ${h}% 0 ${h}%)`; st.op = p > 0.12 ? 1 : 0; break; } // 从中间往两边打开
    case "向上露出": st.ty = fs * 1.0 * (1 - p) ** 1.6; st.clip = `inset(-60% -30% ${(fs * 0.34).toFixed(1)}px -30%)`; break; // 贴着字的底边一点点升出来（裁切线 = 字框底）
    case "向下露出": st.ty = -fs * 1.0 * (1 - p) ** 1.6; st.clip = `inset(${(fs * 0.34).toFixed(1)}px -30% -60% -30%)`; break; // 贴着字的顶边一点点降出来
    case "滚入": { const e = E.outCubic(p); st.ty = -fs * 1.6 * (1 - e); st.clip = "inset(0 -30% 0 -30%)"; st.mb = [0, fs * 0.16 * (1 - e)]; st.op = clamp(p / 0.2); st.ghosts = [{ sx: 1, op: 0.45 * (1 - e) }]; break; } // 竖着滚进来，带一个残影
    case "向右缓入": st.tx = -fs * 3 * (1 - E.outQuart(p)); st.op = clamp(p / 0.15); st.mb = [fs * 0.08 * (1 - p) ** 2, 0]; break; // 实测从左 3 个字宽缓到位
    case "向左缓入": st.tx = fs * 3 * (1 - E.outQuart(p)); st.op = clamp(p / 0.15); st.mb = [fs * 0.08 * (1 - p) ** 2, 0]; break;
    case "向下滑动": st.ty = -fs * 0.9 * (1 - E.outCubic(p)); st.op = clamp(p / 0.5); break;
    case "向上滑动": st.ty = fs * 0.9 * (1 - E.outCubic(p)); st.op = clamp(p / 0.5); break;
    case "折叠": st.rotY = 90 * (1 - E.outQuad(clamp((p - 0.2) / 0.8))); st.op = p > 0.2 ? 1 : 0; st.persp = fs * 8; break; // 前 20% 看不见（侧立），然后翻开
    case "水平翻转": st.rotY = -90 * (1 - E.outCubic(p)); st.op = clamp(p / 0.2); st.persp = fs * 8; break;
    case "雪光模糊": { // 一下亮成一团光（1.3 倍），亮着慢慢收，最后 30% 变清
      const g = p < 0.1 ? p / 0.1 : p < 0.7 ? 1 - 0.25 * (p - 0.1) / 0.6 : 0.75 * (1 - (p - 0.7) / 0.3) ** 2;
      st.op = clamp(p / 0.08); st.s = 1.3 - 0.3 * E.outCubic(p); st.glow = 0.75 * g; st.bright = 1 + 0.2 * g; st.blur = fs * 0.07 * g + fs * 0.2 * (1 - clamp(p / 0.15)); break;
    }
    case "收拢": { const ls = (0.22 * n) / Math.max(1, n - 1); st.op = clamp(p / 0.1); st.shiftChars = ls * (1 - E.outCubic(p)); break; } // 字距从宽收回，宽度 1.22→1
    case "生长": st.origin = "50% 100%"; st.s = 0.76 + 0.24 * E.outQuad(p); st.op = p; st.ty = fs * 0.1 * (1 - p); break;
    case "生长II": st.origin = "50% 100%"; st.s = 0.88 + 0.12 * E.outBack(p, 2.4); st.op = clamp(p / 0.4); break;
    case "吸入": { const q = clamp(p / 0.85); st.s = 0.72 + 0.28 * E.outBack(q, 1.6); st.op = clamp(p / 0.45); st.blur = fs * 0.07 * (1 - clamp(p / 0.45)); break; } // 0.72→1.04→1
    case "轻微放大": st.s = 0.91 + 0.09 * E.outCubic(p); st.ty = fs * 0.1 * (1 - E.outCubic(p)); st.op = 1 - (1 - clamp(p / 0.35)) ** 3; break;
    case "打字光标": { const step = b.step ?? 0.1; const shown = t < b.at ? 0 : Math.min(n, Math.floor((t - b.at) / step + 0.7)); st.per = (i) => ({ opacity: i < shown ? 1 : 0 }); const done = b.at + (n - 0.2) * step; const k = t - done; st.cursor = t < b.at ? -1 : k < 0 ? shown : k < 0.75 && Math.floor(k / 0.18) % 2 === 1 ? n : -1; break; }
    case "逐字显影": { const step = b.step ?? (dur * 0.8) / Math.max(1, n); const late = clamp((p - 0.7) / 0.3); st.s = 1.18 - 0.18 * E.inOutCubic(late); st.blur = fs * 0.09 * (1 - late); st.glow = 0.7 * (1 - late); st.per = (i) => { const q = clamp((t - b.at - i * step) / 0.1); return { opacity: q * (0.55 + 0.45 * late) }; }; break; } // 一个字一个字大而糊地亮出来（约 0.2 秒一个），最后整体变清
    case "随机上升": st.per = (i, nn) => { const s0 = b.at + rnd(i + nn * 7) * dur * 0.35; const q = clamp((t - s0) / (dur * 0.65)); const e = E.outCubic(q); return { opacity: q, transform: `translateY(${(fs * 0.6 * (1 - e)).toFixed(1)}px)`, filter: q < 1 ? `blur(${(fs * 0.06 * (1 - q)).toFixed(1)}px)` : undefined }; }; break;
    case "呐喊声波": { st.s = 0.15 + 0.85 * E.outCubic(clamp(p / 0.25)); const e1 = clamp((p - 0.28) / 0.55), e2 = clamp((p - 0.36) / 0.5); st.ghosts = [{ sx: 1 + 0.75 * E.outCubic(e1), op: e1 > 0 && e1 < 1 ? 0.75 * (1 - e1) : 0 }, { sx: 1 + 0.4 * E.outCubic(e2), op: e2 > 0 && e2 < 1 ? 0.6 * (1 - e2) : 0 }]; st.blur = fs * 0.025 * bump(p, 0.28, 0.5, 0.85); break; } // 先从小放大（0.13 秒），再横向震出两层亮回声
    case "向右模糊": { const x = p < 0.65 ? lerp(-1.75, 0.3, E.outCubic(p / 0.65)) : lerp(0.3, 0, E.inOutCubic((p - 0.65) / 0.35)); st.tx = fs * x; st.op = clamp(p / 0.12); st.mb = [fs * 0.7 * (1 - clamp(p / 0.8)) ** 0.8, 0]; st.blur = fs * 0.05 * (1 - clamp(p / 0.8)); break; } // 从左冲过头再回来，拖影很重，最后 20% 才变清
    case "向左模糊": { const x = p < 0.7 ? lerp(4, -0.15, E.outCubic(p / 0.7)) : lerp(-0.15, 0, E.inOutCubic((p - 0.7) / 0.3)); st.tx = fs * x; st.op = clamp(p / 0.1); st.mb = [fs * 0.8 * (1 - clamp(p / 0.75)) ** 0.8, 0]; st.blur = fs * 0.04 * (1 - clamp(p / 0.75)); break; } // 从右边 4 个字宽外快速冲进来
    case "模糊发光": { const y = p < 0.3 ? lerp(-1.0, 0.55, E.inOutCubic(p / 0.3)) : lerp(0.55, 0, E.outCubic(clamp((p - 0.3) / 0.25))); st.ty = fs * y; st.mb = [0, fs * 0.5 * (1 - clamp(p / 0.4))]; st.glow = 2.4 * bump(p, 0.3, 0.6, 0.92); st.bright = 1 + 0.3 * st.glow; st.op = clamp(p / 0.15); break; } // 竖着拖影掉下来、过头再弹回，然后亮一大团光再变清
    case "发光模糊": st.blur = fs * 0.28 * (1 - E.outQuad(p)); st.op = clamp(p / 0.3); st.glow = 0.7 * bump(p, 0.15, 0.45, 1); break; // 大糊变清，中间亮一下
    case "晕开": st.blur = fs * 0.2 * (1 - E.outCubic(p)); st.s = 1.12 - 0.12 * E.outCubic(p); st.op = E.outCubic(p); break;
    case "辉光": { const g = p < 0.3 ? p / 0.3 : 1 - E.outQuad((p - 0.3) / 0.7); st.op = clamp(p / 0.08); st.glow = 2.0 * g; st.glowC = "255,168,60"; st.bright = 1 + 0.5 * g; st.blur = fs * 0.03 * g; break; } // 暖色光一下炸开再收
    case "激光雕刻": { const r = clamp(p / 0.55); const rr = r * (100 + 4); st.mask = `linear-gradient(90deg, #000 ${rr - 4}%, transparent ${rr}%)`; st.flare = r < 1 ? r : -1; break; } // 一个亮点从左扫到右刻出字
    case "圆柱体滚动": st.rotX = -90 * (1 - E.outBack(p, 1.2)); st.op = clamp(p / 0.2); st.persp = fs * 6; break;
    case "跃进": { const e = E.outCubic(p); st.tx = fs * 1.2 * (1 - e); st.ty = fs * 0.6 * (1 - e) - fs * 0.12 * Math.sin(Math.PI * e); st.s = 1.09 - 0.09 * e; st.op = clamp(p / 0.5); break; } // 从右下跳着落位
    case "日出": st.ty = fs * 0.5 * (1 - E.outCubic(p)); st.bright = 0.3 + 0.7 * p; st.op = p; break;
    case "浅入": st.ty = fs * 0.25 * (1 - E.outCubic(p)); st.op = E.outCubic(p); break; // 普通句：上移四分之一个字高 + 渐显（用户 11.24：“正常就简短淡入或者浅入”）
  }
  return st;
}

function leave(st: St, t: number, b: Blk, fs: number) {
  if (!b.out) return st;
  const type = b.out.type ?? "切";
  if (type === "切") { if (t >= b.out.at) st.op = 0; return st; }
  const q = clamp((t - b.out.at) / (b.out.dur ?? 0.4));
  if (q <= 0) return st;
  const e = E.inCubic(q);
  if (type === "渐隐") st.op *= 1 - q;
  if (type === "缩小") { st.s *= 1 - 0.4 * e; st.op *= 1 - q; }
  if (type === "消散") { st.blur += fs * 0.15 * q; st.s *= 1 + 0.15 * q; st.op *= 1 - q; }
  if (type === "向左滑动") { st.tx -= fs * 1.5 * e; st.op *= 1 - q; }
  if (type === "向上滑动") { st.ty -= fs * 0.8 * e; st.op *= 1 - q; }
  return st;
}

const Block: React.FC<{ t: number; b: Blk; id: string }> = ({ t, b, id }) => {
  if (t < b.at - 1e-4) return null;
  if (b.out && (b.out.type ?? "切") === "切" && t >= b.out.at) return null;
  const fs = b.size ?? 80;
  const accent = b.accent ?? C.cream;
  const segs = parse(b.text, accent);
  const chars: { ch: string; c?: string; k?: number; font?: KF }[] = [];
  segs.forEach((sg) => Array.from(sg.s).forEach((ch) => chars.push({ ch, c: sg.c, k: sg.k, font: sg.font })));
  const n = chars.filter((c) => c.ch.trim()).length || 1;
  const st = leave(enter(b.ent ?? "渐显", t, b, fs, n), t, b, fs);
  // 变暗当底
  let dimK = 1;
  if (b.dim) { const [da, to = 0.3, dd = 0.2] = b.dim; dimK = lerp(1, to, E.outCubic(clamp((t - da) / dd))); }
  // 让位（缩小 / 上移），可以叠几次
  let mx = 0, my = 0, ms = 1;
  for (const m of b.moves ?? []) { const e = E.inOutCubic(clamp((t - m.at) / (m.dur ?? 0.3))); mx += (m.dx ?? 0) * e; my += (m.dy ?? 0) * e; ms *= lerp(1, m.s ?? 1, e); }
  const op = st.op * dimK * (b.alpha ?? 1);
  if (op <= 0.003) return null;
  const color = b.color ?? C.white;
  const gc = st.glowC ?? "255,255,255";
  const glowCss = st.glow > 0 ? `0 0 ${(fs * 0.18 * st.glow).toFixed(1)}px rgba(${gc},${Math.min(0.95, 0.8 * st.glow).toFixed(2)}), 0 0 ${(fs * 0.5 * st.glow).toFixed(1)}px rgba(${gc},${Math.min(0.8, 0.5 * st.glow).toFixed(2)}), ` : "";
  const shadow = glowCss + (b.glow ? `0 0 ${fs * 0.3}px ${b.glow}, ` : "") + hard(fs);
  const pad = fs * 0.3; // 给投影留地方，擦除 / 裁切时投影不被切掉
  const filters: string[] = [];
  if (st.blur > 0.05) filters.push(`blur(${st.blur.toFixed(2)}px)`);
  if (st.mb[0] > 0.3 || st.mb[1] > 0.3) filters.push(`url(#mb-${id})`);
  if (st.bright !== 1) filters.push(`brightness(${st.bright.toFixed(2)})`);
  const textStyle: React.CSSProperties = {
    fontFamily: FAM[b.font ?? "song"], fontWeight: b.weight ?? 900, fontSize: fs, lineHeight: 1.12, color, whiteSpace: "pre",
    textShadow: shadow, letterSpacing: `${(b.spacing ?? 0) + (st.shiftChars ?? 0)}em`, writingMode: b.vertical ? "vertical-rl" : undefined, textOrientation: b.vertical ? "upright" : undefined,
  };
  const charSpans = chars.map((c, i) => (
    <span key={i} style={{ display: "inline-block", color: c.c ?? undefined, fontSize: c.k ? fs * c.k : undefined, fontFamily: c.font ? FAM[c.font] : undefined, ...(st.per ? st.per(i, chars.length) : {}) }}>{c.ch}</span>
  ));
  const cursorIdx = st.cursor ?? -1;
  const inner = (sx: number, extra?: React.CSSProperties) => (
    <div style={{ ...textStyle, ...extra, transform: `scaleX(${sx})`, marginRight: st.shiftChars ? `-${st.shiftChars}em` : undefined, position: "relative" }}>
      {charSpans}
    </div>
  );
  // 打字光标：没打出来的字占位不显示，白色方块光标跟在已打出的字后面，打完闪两下消失
  const typed = st.cursor !== undefined;
  const body = typed ? (
    <div style={{ ...textStyle, position: "relative", display: "flex", alignItems: "center" }}>
      {chars.map((c, i) => (
        <span key={i} style={{ display: "inline-block", color: c.c ?? undefined, fontSize: c.k ? fs * c.k : undefined, visibility: st.per && (st.per(i, n).opacity as number) < 1 ? "hidden" : "visible" }}>{c.ch}</span>
      ))}
      {cursorIdx >= 0 && (
        <span style={{ position: "absolute", top: "6%", height: "92%", width: fs * 0.5, background: color, boxShadow: hard(fs * 0.6), left: `calc(${(cursorIdx / chars.length) * 100}% + ${fs * 0.06}px)` }} />
      )}
    </div>
  ) : inner(st.sx);
  const tf = `translate(-50%, -50%) translate(${(mx).toFixed(1)}px, ${(my).toFixed(1)}px) scale(${ms.toFixed(4)}) rotate(${b.rotate ?? 0}deg)`;
  const innerTf = `${st.persp ? `perspective(${st.persp}px) ` : ""}translate(${st.tx.toFixed(1)}px, ${st.ty.toFixed(1)}px) scale(${st.s.toFixed(4)}) rotateY(${st.rotY.toFixed(2)}deg) rotateX(${st.rotX.toFixed(2)}deg)`;
  const ul = b.under ? E.outCubic(clamp((t - (b.under.at ?? b.at + 0.2)) / (b.under.dur ?? 0.3))) : 0;
  return (
    <div style={{ position: "absolute", left: b.x ?? 540, top: b.y ?? 1400, transform: tf, zIndex: b.z ?? 1, opacity: op }}>
      {(st.mb[0] > 0.3 || st.mb[1] > 0.3) && (
        <svg width={0} height={0} style={{ position: "absolute" }}>
          <filter id={`mb-${id}`} x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation={`${st.mb[0].toFixed(1)} ${st.mb[1].toFixed(1)}`} /></filter>
        </svg>
      )}
      <div style={{ padding: pad, margin: -pad, clipPath: st.clip, WebkitMaskImage: st.mask, maskImage: st.mask, position: "relative" }}>
        <div style={{ transform: innerTf, transformOrigin: st.origin ?? "50% 55%", filter: filters.length ? filters.join(" ") : undefined, position: "relative" }}>
          {b.box && <div style={{ position: "absolute", inset: -(b.box.pad ?? fs * 0.18), background: b.box.c, opacity: b.box.a ?? 0.6, borderRadius: b.box.r ?? 0 }} />}
          {(st.ghosts ?? []).map((g, gi) => g.op > 0.01 && (
            <div key={gi} style={{ position: "absolute", inset: 0, opacity: g.op, transform: `scaleX(${g.sx}) ${st.ghosts && b.ent === "滚入" ? `translateY(${fs * 1.15}px)` : ""}`, pointerEvents: "none" }}>{inner(1, { textShadow: "none" })}</div>
          ))}
          {body}
          {b.under && ul > 0 && <div style={{ position: "absolute", left: 0, bottom: -fs * 0.06, height: b.under.h ?? fs * 0.08, width: `${ul * 100}%`, background: b.under.c, boxShadow: hard(fs * 0.5) }} />}
          {st.flare !== undefined && st.flare >= 0 && (
            <div style={{ position: "absolute", top: "50%", left: `${st.flare * 100}%`, width: fs * 2.2, height: fs * 2.2, transform: "translate(-50%,-50%)", background: "radial-gradient(circle, rgba(255,255,255,1) 0%, rgba(215,232,255,.9) 14%, rgba(150,190,255,.35) 38%, rgba(120,170,255,0) 66%)" }} />
          )}
        </div>
      </div>
    </div>
  );
};

/** 一组字幕：blocks 按 z 叠放。t = 当前秒（全片时间） */
export const Combo: React.FC<{ t: number; blocks: Blk[]; id?: string }> = ({ t, blocks, id = "c" }) => (
  <>
    {blocks.map((b, i) => <Block key={i} t={t} b={b} id={`${id}-${i}`} />)}
  </>
);

/** 整组结束：给每块补上同一个切掉时间（预设大多整组直接切，不做出场） */
export const endAll = (blocks: Blk[], at: number, type: Out = "切", dur?: number): Blk[] => blocks.map((b) => (b.out ? b : { ...b, out: { at, type, dur } }));
