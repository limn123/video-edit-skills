// 跟着音乐动（2026-11-29 学 OpenMontage 动效包后自己写的）：把配乐拆成低 / 中 / 高三段能量，每帧 0–1，让画面“被音乐推着走”。
// 用法（卡点回顾、片头片尾有配乐的段落；星座卡点片的 3D 粒子也能直接用，复制这个文件过去即可）：
//   const b = useBands("music/xxx.mp3", 音乐在成片里开始的帧); // 返回 null = 还在解码，按 0 处理
//   低音 → 缩放呼吸：scale = 1 + 0.04 * b.bass（大块元素 ≤ 0.05，字 ≤ 0.03，再大就像在抖）
//   高音 → 发光强度：textShadow / drop-shadow 的发光透明度 = 0.15 + 0.5 * b.treble
//   整体音量 → 呼吸 / 抬升 / 粒子亮度：opacity、y 偏移、粒子 size
// 禁止：均衡器条、频谱、波形图、音符贴图、彩虹变色、每拍白闪、无意义发光圆球——音乐只给“时机和力度”，画什么由内容定。
// 实现：@remotion/media-utils 的 useAudioData + visualizeAudio（32 个频点，低→高）。
//   每个频段按整首歌的第 95 百分位单独归一化（安静的歌也能动起来，吵的歌不会一直顶满）；
//   快起慢落：取前 6 帧的值按 0.72^k 衰减后取最大，鼓点一下子冲上去、慢慢落下来（和逐帧渲染、跳帧都兼容）。
import { useAudioData, visualizeAudio } from "@remotion/media-utils";
import { useCurrentFrame, useVideoConfig } from "remotion";

export type Bands = { bass: number; mid: number; treble: number; level: number };

const N = 32;
const ZERO: Bands = { bass: 0, mid: 0, treble: 0, level: 0 };
const refCache = new WeakMap<object, number[]>();

const raw = (audio: any, fps: number, frame: number) =>
  frame < 0 ? new Array(N).fill(0) : visualizeAudio({ audioData: audio, fps, frame, numberOfSamples: N, optimizeFor: "speed" });

/** 每个频点在整首歌里的第 95 百分位（均匀取 240 个时间点） */
const refOf = (audio: any, fps: number) => {
  const hit = refCache.get(audio);
  if (hit) return hit;
  const total = Math.floor(audio.durationInSeconds * fps);
  const cols: number[][] = Array.from({ length: N }, () => []);
  for (let i = 0; i < 240; i++) {
    const v = raw(audio, fps, Math.floor(((i + 0.5) / 240) * total));
    for (let j = 0; j < N; j++) cols[j].push(v[j]);
  }
  const ref = cols.map((c) => {
    const s = [...c].sort((a, b) => a - b);
    return Math.max(1e-4, s[Math.floor(s.length * 0.95)]);
  });
  refCache.set(audio, ref);
  return ref;
};

const avg = (v: number[], a: number, b: number) => {
  let s = 0;
  for (let i = a; i < b; i++) s += v[i];
  return s / (b - a);
};

/** 某一帧的三段能量（已归一化，0–1） */
export const bandsAt = (audio: any, fps: number, frame: number): Bands => {
  const ref = refOf(audio, fps);
  const v = raw(audio, fps, frame).map((x, j) => Math.min(1, x / ref[j]));
  return { bass: avg(v, 0, 3), mid: avg(v, 3, 12), treble: avg(v, 12, N), level: avg(v, 0, N) };
};

/**
 * src：public 里的路径（staticFile 之前的相对路径也行，传完整 staticFile(...) 更稳）
 * startFrame：这首歌在成片里从第几帧开始响（成片帧 − startFrame = 歌里的帧）；歌从中间截取时再加 fromSec
 */
export const useBands = (src: string, startFrame = 0, fromSec = 0): Bands | null => {
  const audio = useAudioData(src);
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  if (!audio) return null;
  const f = frame - startFrame + Math.round(fromSec * fps);
  if (f < 0) return ZERO;
  const out = { ...ZERO };
  for (let k = 0; k < 6; k++) {
    const b = bandsAt(audio, fps, f - k);
    const w = Math.pow(0.72, k);
    out.bass = Math.max(out.bass, b.bass * w);
    out.mid = Math.max(out.mid, b.mid * w);
    out.treble = Math.max(out.treble, b.treble * w);
    out.level = Math.max(out.level, b.level * w);
  }
  return out;
};
