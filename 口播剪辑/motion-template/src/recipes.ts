// 字幕组合配方（按句子类型）。每个函数返回一组 Blk，时间都是全片绝对秒，按口播字时间填。
// 来源：剪映字幕预设包 902 个工程 + 逐 0.1 秒看预览。
// 共同规则：一组只放大一个词；小字先出、关键词说到时再到；一组 1–2.5 秒后整组切掉；相邻两组换配方、换位置、换入场。
import { Blk, C, Ent, KF, endAll } from "./combo";

export const S = 80; // 小字 = 剪映 15 号
const len = (s: string) => Array.from(s.replace(/[{}]/g, "")).length;
/** 按字数收字号，保证一行不超过 maxW 像素 */
export const fit = (s: string, size: number, maxW = 900) => Math.min(size, Math.floor(maxW / Math.max(1, len(s))));
/** 中心点 x 夹在安全区里（左右 60–1000） */
const clampX = (x: number, s: string, size: number) => {
  const w = len(s) * size;
  return Math.max(60 + w / 2, Math.min(1000 - w / 2, x));
};

type Base = { cx?: number; cy?: number; end: number; font?: KF; keyFont?: KF; color?: string; accent?: string; ents?: Ent[] };

/** 两句替换（2句字幕）：第一句说完，第二句原地顶上；两句可以换颜色、换字体 */
export function swap2(o: Base & { a: string; b: string; at: [number, number]; colors?: [string, string] }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "缩小", e2 = "向下露出"] = o.ents ?? [];
  const s1 = fit(o.a, 150), s2 = fit(o.b, 150);
  return endAll([
    { text: o.a, at: o.at[0], x: cx, y: cy, size: s1, font: o.font ?? "song", color: o.colors?.[0] ?? C.white, accent: o.accent, ent: e1, out: { at: o.at[1] } },
    { text: o.b, at: o.at[1], x: cx, y: cy, size: s2, font: o.keyFont ?? o.font ?? "song", color: o.colors?.[1] ?? C.cream, accent: o.accent, ent: e2 },
  ], o.end);
}

/** 一大一小（简介 / 2句字幕）：小字先交代，关键词说到时以 2 倍大小到；layout = 关键词在小字的哪边 */
export function smallBig(o: Base & { small: string; key: string; at: [number, number]; layout?: "下" | "上" | "右下" | "左上" }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "向右露出", e2 = "缩小"] = o.ents ?? [];
  const ss = fit(o.small, S), ks = fit(o.key, S * 2.1);
  const L = o.layout ?? "下";
  const gap = ss * 0.25;
  let sy = cy - (ks + gap) / 2, ky = cy + (ss + gap) / 2, sx = cx, kx = cx;
  if (L === "上") { ky = cy - (ss + gap) / 2; sy = cy + (ks + gap) / 2; }
  if (L === "右下") { sx = cx - 120; kx = cx + 90; }
  if (L === "左上") { ky = cy - (ss + gap) / 2; sy = cy + (ks + gap) / 2; kx = cx - 90; sx = cx + 120; }
  return endAll([
    { text: o.small, at: o.at[0], x: clampX(sx, o.small, ss), y: sy, size: ss, font: o.font ?? "hei", weight: 800, color: o.color ?? C.white, accent: o.accent, ent: e1 },
    { text: o.key, at: o.at[1], x: clampX(kx, o.key, ks), y: ky, size: ks, font: o.keyFont ?? "song", color: o.accent ?? C.cream, ent: e2, z: 2 },
  ], o.end);
}

/** 变暗当底（2句覆盖 G8 / G58）：关键词先大大地出来，下一句来时它原地变暗到 0.28，小字压在它正上方 */
export function dimUnder(o: Base & { key: string; small: string; at: [number, number] }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "缩小", e2 = "向右缓入"] = o.ents ?? [];
  const ks = fit(o.key, S * 2.4), ss = fit(o.small, S * 1.05);
  return endAll([
    { text: o.key, at: o.at[0], x: cx, y: cy, size: ks, font: o.keyFont ?? "song", color: o.accent ?? C.amber, ent: e1, dim: [o.at[1] - 0.05, 0.28, 0.2] },
    { text: o.small, at: o.at[1], x: cx, y: cy + ks * 0.04, size: ss, font: o.font ?? "song", color: o.color ?? C.white, ent: e2, z: 3 },
  ], o.end);
}

/** 累加覆盖（3行覆盖 G13 / 3句覆盖 G48）：一两句铺垫叠起来，说到结论时前面的变暗，结论更大更亮压在上面 */
export function stackCover(o: Base & { lines: string[]; payoff: string; at: number[]; layout?: "叠" | "斜" }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const ents = o.ents ?? ["随机上升", "折叠", "开幕"];
  const n = o.lines.length;
  const ls = Math.min(...o.lines.map((l) => fit(l, S * 1.05)));
  const tP = o.at[n];
  const out: Blk[] = o.lines.map((l, i) => {
    const y = cy + (i - (n - 1) / 2) * ls * 1.3;
    const x = o.layout === "斜" ? cx + (i - (n - 1) / 2) * 170 : cx;
    return { text: l, at: o.at[i], x: clampX(x, l, ls), y, size: ls, font: o.font ?? "song", color: o.color ?? C.cream, ent: ents[Math.min(i, ents.length - 2)], dim: [tP - 0.05, 0.3, 0.2] };
  });
  const ps = fit(o.payoff, S * 1.6);
  out.push({ text: o.payoff, at: tP, x: cx, y: cy, size: ps, font: o.keyFont ?? "song", color: o.accent ?? C.white, ent: ents[ents.length - 1], z: 3 });
  return endAll(out, o.end);
}

/** 让位（开头组合 G5）：第一句居中；第二句（关键词）来时第一句缩小上移让位；可选第三句把整组换掉 */
export function makeRoom(o: Base & { first: string; second: string; third?: string; at: number[] }): Blk[] {
  const { cx = 540, cy = 1420 } = o;
  const [e1 = "向右缓入", e2 = "模糊发光", e3 = "呐喊声波"] = o.ents ?? [];
  const fs1 = fit(o.first, S * 1.5), fs2 = fit(o.second, S * 2.1);
  const out: Blk[] = [
    { text: o.first, at: o.at[0], x: cx, y: cy, size: fs1, font: o.font ?? "song", color: o.color ?? C.white, ent: e1, moves: [{ at: o.at[1] - 0.05, dy: -(fs2 * 0.5 + fs1 * 0.35), s: 0.62, dur: 0.3 }] },
    { text: o.second, at: o.at[1], x: cx, y: cy + fs1 * 0.25, size: fs2, font: o.keyFont ?? "song", color: o.accent ?? C.red, ent: e2 },
  ];
  if (o.third) {
    out.forEach((b) => (b.out = { at: o.at[2] }));
    out.push({ text: o.third, at: o.at[2], x: cx, y: cy, size: fit(o.third, S * 1.6), font: o.font ?? "song", color: C.white, ent: e3 });
  }
  return endAll(out, o.end);
}

/** 两个大字（2个大字 G38 / G42 / G43）：一个 2–3 字的词，超大、强调色，一下砸进来；可带一句小字在上面 */
export function big2(o: Base & { word: string; lead?: string; at: [number, number?] }): Blk[] {
  const { cx = 540, cy = 1430 } = o;
  const [e1 = "发光模糊", e2 = "渐显"] = o.ents ?? [];
  const ws = fit(o.word, 300, 880);
  const out: Blk[] = [{ text: o.word, at: o.at[0], x: cx, y: cy, size: ws, font: o.keyFont ?? "song", color: o.accent ?? C.red, ent: e1, dur: e1 === "发光模糊" ? 0.3 : undefined, spacing: 0.06, z: 2 }];
  if (o.lead) out.unshift({ text: o.lead, at: o.at[1] ?? o.at[0] - 0.4, x: cx, y: cy - ws * 0.62 - 40, size: fit(o.lead, S * 0.95), font: o.font ?? "hei", weight: 800, color: o.color ?? C.white, ent: e2 });
  return endAll(out, o.end);
}

/** 四个大字（4个大字 G12 / G21）：四字词拆两行两个字，第二行晚 0.3–0.5 秒到 */
export function four(o: Base & { w1: string; w2: string; at: [number, number] }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "吸入", e2 = "收拢"] = o.ents ?? [];
  const fs = Math.min(fit(o.w1, 210, 700), fit(o.w2, 210, 700));
  return endAll([
    { text: o.w1, at: o.at[0], x: cx, y: cy - fs * 0.58, size: fs, font: o.keyFont ?? "song", color: o.accent ?? C.cream, ent: e1, spacing: 0.08 },
    { text: o.w2, at: o.at[1], x: cx, y: cy + fs * 0.58, size: fs, font: o.keyFont ?? "song", color: o.accent ?? C.cream, ent: e2, spacing: 0.08 },
  ], o.end);
}

/** 疑问（G9 / G45 / G4 开头疑问）：小字引子先出；说到问点时，一个 3–4 倍大的半透明问号在一侧晕开，问点词放大换色压在问号旁边 */
export function question(o: Base & { lead: string; key: string; at: [number, number]; side?: "左" | "右" }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "向右露出", e2 = "晕开", e3 = "滚入"] = o.ents ?? [];
  const side = o.side ?? "右";
  const ls = fit(o.lead, S, 760), ks = fit(o.key, S * 1.55, 760), qs = S * 3.6;
  const qx = side === "右" ? 860 : 200;
  return endAll([
    { text: "？", at: o.at[1], x: qx, y: cy - 10, size: qs, font: "song", color: o.accent === C.cream || !o.accent ? C.white : o.accent, alpha: 0.62, ent: e2, z: 0 },
    { text: o.lead, at: o.at[0], x: clampX(cx - (side === "右" ? 70 : -70), o.lead, ls), y: cy - ks * 0.62, size: ls, font: o.font ?? "hei", weight: 800, color: o.color ?? C.white, ent: e1, z: 1 },
    { text: o.key, at: o.at[1] + 0.05, x: clampX(cx + (side === "右" ? -30 : 30), o.key, ks), y: cy + ls * 0.55, size: ks, font: o.keyFont ?? "song", color: o.accent ?? C.cream, ent: e3, z: 2 },
  ], o.end);
}

/** 金句（G35）：两个大引号左上、右下先出；第一句打字光标打出来，第二句错开一点轻微放大进来；句中关键词用 {} 换色 */
export function quote(o: Base & { l1: string; l2: string; at: [number, number] }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "打字光标", e2 = "轻微放大"] = o.ents ?? [];
  const fs = Math.min(fit(o.l1, S * 1.05, 760), fit(o.l2, S * 1.05, 760));
  const w = Math.max(len(o.l1), len(o.l2)) * fs;
  const qs = fs * 1.9;
  const qc = o.accent === C.red ? C.gray : C.red;
  return endAll([
    { text: "“", at: o.at[0] - 0.05, x: Math.max(60 + qs * 0.3, cx - w / 2 - qs * 0.15), y: cy - fs * 1.05, size: qs, font: "song", color: qc, ent: "渐显", dur: 0.15 },
    { text: "”", at: o.at[0] - 0.05, x: Math.min(1000 - qs * 0.3, cx + w / 2 + qs * 0.15 + 30), y: cy + fs * 1.35, size: qs, font: "song", color: qc, ent: "渐显", dur: 0.15 },
    { text: o.l1, at: o.at[0], x: cx - 25, y: cy - fs * 0.55, size: fs, font: o.font ?? "hei", weight: 800, color: C.white, accent: o.accent ?? C.amber, ent: e1, step: 0.09 },
    { text: o.l2, at: o.at[1], x: cx + 45, y: cy + fs * 0.65, size: fs, font: o.font ?? "hei", weight: 800, color: C.white, accent: o.accent ?? C.amber, ent: e2 },
  ], o.end);
}

/** 并列（2句并列 G54 / 3句并列 G8 / 序号并列 G1）：几个词一样大、一样的入场，依次出在错开的位置；可选最后一句总结把它们压暗 */
export function parallel(o: Base & { items: string[]; at: number[]; layout?: "斜" | "阶梯" | "左右"; summary?: string; sumAt?: number }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const n = o.items.length;
  const ents = o.ents ?? ["放大", "呐喊声波"];
  const L = o.layout ?? (n === 2 ? "斜" : "阶梯");
  const fs = Math.min(...o.items.map((s) => fit(s, n <= 2 ? S * 1.7 : S * 1.3, L === "左右" ? 860 / n : 640)));
  const out: Blk[] = o.items.map((s, i) => {
    let x = cx, y = cy;
    if (L === "斜") { x = cx + (i - (n - 1) / 2) * 330; y = cy + ((n - 1) / 2 - i) * fs * 1.15; }
    if (L === "阶梯") { x = cx + (i - (n - 1) / 2) * 110; y = cy + (i - (n - 1) / 2) * fs * 1.3; }
    if (L === "左右") { x = 540 + (i - (n - 1) / 2) * (900 / n); }
    return { text: s, at: o.at[i], x: clampX(x, s, fs), y, size: fs, font: o.font ?? "song", color: o.color ?? C.white, accent: o.accent, ent: ents[0], dim: o.summary ? [o.sumAt! - 0.05, 0.3, 0.2] as [number, number, number] : undefined };
  });
  if (o.summary) out.push({ text: o.summary, at: o.sumAt!, x: cx, y: cy, size: fit(o.summary, S * 1.9), font: o.keyFont ?? "song", color: o.accent ?? C.red, ent: ents[1] ?? "缩小", z: 3 });
  return endAll(out, o.end);
}

/** 序号（序号 G23 / 突出重点 J201）：序号竖排落在左边，标题大字在右边 */
export function ordinal(o: Base & { num: string; label: string; at: [number, number] }): Blk[] {
  const { cy = 1400 } = o;
  const [e1 = "向下露出", e2 = "雪光模糊"] = o.ents ?? [];
  const ns = S * 1.25, ls = fit(o.label, S * 1.75, 700);
  const nx = 150, lx = Math.min(1000 - (len(o.label) * ls) / 2, nx + ns * 0.8 + (len(o.label) * ls) / 2);
  return endAll([
    { text: o.num, at: o.at[0], x: nx, y: cy, size: ns, font: o.font ?? "song", color: o.accent ?? C.cream, vertical: true, ent: e1, under: undefined },
    { text: o.label, at: o.at[1], x: lx, y: cy, size: ls, font: o.keyFont ?? "song", color: o.color ?? C.white, ent: e2 },
  ], o.end);
}

/** 数字（发条滚动数字变化 G33）：旧数字横着冲进来；说到新数字时旧的向上滑走，新数字换亮色滚进来 */
export function numberRoll(o: Base & { to: string; from?: string; at: [number, number?]; unit?: string }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "向左模糊", e2 = "滚入"] = o.ents ?? [];
  const fs = fit((o.from ?? o.to) + (o.unit ?? ""), S * 2.2, 820);
  const out: Blk[] = [];
  const tTo = o.from ? o.at[1]! : o.at[0];
  if (o.from) out.push({ text: o.from, at: o.at[0], x: cx, y: cy, size: fs, font: o.keyFont ?? "song", color: C.white, ent: e1, out: { at: tTo, type: "向上滑动", dur: 0.22 } });
  out.push({ text: o.unit ? [{ s: o.to }, { s: o.unit, k: 0.5 }] : o.to, at: tTo, x: cx, y: cy, size: fs, font: o.keyFont ?? "song", color: o.accent ?? C.amber, ent: e2, step: undefined });
  return endAll(out, o.end);
}

/** 转折（G4 转折）：小字交代前情，说到转折词时小字切掉，转折词 3 倍大从上滑下来 */
export function turn(o: Base & { context: string; key: string; at: [number, number] }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "跃进", e2 = "向下滑动"] = o.ents ?? [];
  const cs = fit(o.context, S * 0.9), ks = fit(o.key, S * 2.8, 860);
  return endAll([
    { text: o.context, at: o.at[0], x: cx, y: cy + 120, size: cs, font: o.font ?? "hei", weight: 800, color: o.color ?? C.white, accent: o.accent ?? C.cream, ent: e1, out: { at: o.at[1] } },
    { text: o.key, at: o.at[1], x: cx, y: cy - 20, size: ks, font: o.keyFont ?? "song", color: o.accent ?? C.cream, ent: e2 },
  ], o.end);
}

/** 竖排组合（左侧两行竖版 / J201）：一个大词竖排在左，右边两行小字依次补充 */
export function sideVertical(o: Base & { word: string; lines: string[]; at: number[] }): Blk[] {
  const { cy = 1400 } = o;
  const [e1 = "生长", e2 = "向右露出"] = o.ents ?? [];
  const ws = Math.min(S * 2.2, Math.floor(520 / len(o.word)));
  const ls = Math.min(...o.lines.map((l) => fit(l, S, 640)));
  const wx = 60 + ws / 2 + 20;
  const lx0 = wx + ws / 2 + 40;
  const out: Blk[] = [{ text: o.word, at: o.at[0], x: wx, y: cy, size: ws, vertical: true, font: o.keyFont ?? "song", color: o.accent ?? C.cream, ent: e1 }];
  o.lines.forEach((l, i) => {
    const w = len(l) * ls;
    out.push({ text: l, at: o.at[i + 1], x: Math.min(1000 - w / 2, lx0 + w / 2), y: cy + (i - (o.lines.length - 1) / 2) * ls * 1.4, size: ls, font: o.font ?? "hei", weight: 800, color: o.color ?? C.white, accent: o.accent, ent: e2 });
  });
  return endAll(out, o.end);
}

/** 底纹大字（三排字幕 J42）：一个大词用暗色当底纹，两行白色小字错开压在上面 */
export function backdrop(o: Base & { word: string; lines: [string, string]; at: [number, number] }): Blk[] {
  const { cx = 540, cy = 1400 } = o;
  const [e1 = "缩小", e2 = "向下露出", e3 = "向上露出"] = o.ents ?? [];
  const ws = fit(o.word, 300, 880), ls = Math.min(fit(o.lines[0], S * 1.1, 640), fit(o.lines[1], S * 1.1, 640));
  return endAll([
    { text: o.word, at: o.at[0], x: cx, y: cy, size: ws, font: o.keyFont ?? "song", color: o.accent ?? C.dark, alpha: 0.9, ent: e1, z: 0 },
    { text: o.lines[0], at: o.at[1], x: clampX(cx - 60, o.lines[0], ls), y: cy - ls * 0.62, size: ls, font: o.font ?? "song", color: C.white, ent: e2, z: 2 },
    { text: o.lines[1], at: o.at[1] + 0.05, x: clampX(cx + 70, o.lines[1], ls), y: cy + ls * 0.62, size: ls, font: o.font ?? "song", color: C.white, ent: e3, z: 2 },
  ], o.end);
}

/** 普通句（不是重点的句子）：胸前一行字，短淡入或浅入，下一句来就原地换掉。重点句才用上面的组合（用户 11.24） */
export function line(o: { text: string; at: number; end: number; y?: number; size?: number; font?: KF; color?: string; accent?: string; ent?: Ent; dur?: number }): Blk[] {
  const size = fit(o.text, o.size ?? 84, 900);
  return [{ text: o.text, at: o.at, x: 540, y: o.y ?? 1580, size, font: o.font ?? "hei", weight: o.font && o.font !== "hei" ? undefined : 800, color: o.color ?? C.white, accent: o.accent ?? C.cream, ent: o.ent ?? "浅入", dur: o.dur, out: { at: o.end } }];
}
