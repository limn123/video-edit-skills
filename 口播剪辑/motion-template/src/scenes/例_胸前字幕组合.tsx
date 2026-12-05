// 人物全屏段的字 · 第 5 版（用户 11.24：“还是老问题，字幕不要把人脸挡住，最好是放在胸前”）
// 第 4 版的组合中心在 y 1530，上沿到了 1340–1415；逐帧量下巴（工作素材/look/v4/chin.json）实际在 1370–1444（推近时最低）。
// 这版所有字都压在胸前一条带里：上沿 ≥ 1495（最低下巴 + 50），下沿 ≤ 1720；两行组合 = 上行小字 66 号 + 下行关键词约 118 号。
// 用户又说：“文字的动画太硬的没有必要，重点词、关键词稍微用一下我那些预设，没有的话就用简单一点的；字体可以多种用在一起，你看着办。”
// 所以：入场只用轻的（缩小 1.33→1、吸入、晕开、向右露出、轻微放大、打字光标、浅入、渐显），去掉缩小II 砸、呐喊声波、滚入、发光模糊、向右缓入这些硬的；
// 字体按词的性质混用：锦书宋（一般关键词）、等粗宋（最重的“别来”）、京華老宋（金句和结尾）、得意黑（买菜上班看病）、优设标题黑（没车的人 / 全靠别人）、思源黑（小字）。
import React from "react";
import { Blk, C, Combo } from "../combo";

const SKY = "#7DB8EC";
const RED = "#E0392E";
const R1 = 1548; // 上行（小字）中心
const R2 = 1650; // 下行（关键词）中心
const MID = 1612; // 单行中心
const SM = 66; // 小字
const KEY = 118; // 关键词

// 普通句：胸前一行，浅入，下一句原地换掉
const line = (text: string, at: number, end: number, accent: string = C.cream): Blk => ({ text, at, x: 540, y: MID, size: 80, font: "hei", weight: 800, accent, ent: "浅入", out: { at: end } });

const G: Blk[] = [
  // ===== 开场 0–6.1 =====
  // 头顶开场标题（在头发上方，不压脸）：第 0 帧起 5 帧落定，说到之前消散
  { text: [{ s: "只因", k: 0.58 }, { s: "上海买不了", c: SKY }], at: 0, x: 540, y: 230, size: 118, font: "jinshu", ent: "缩小", dur: 0.17, out: { at: 3.85, type: "消散", dur: 0.3 } },
  { text: [{ s: "那你", k: 0.5 }, { s: "别来", c: RED }], at: 0.12, x: 560, y: 400, size: 160, font: "jinshu", ent: "缩小", dur: 0.17, out: { at: 5.1, type: "消散", dur: 0.3 } },
  line("预算{一百来万}", 0.1, 0.98),
  line("在宝山嘉定上班的", 0.98, 2.4),
  // 重点：小字跟着说话打出来，说到“上海”时关键词缩小到位
  { text: "你来本地的理由要是只有", at: 2.4, x: 540, y: R1, size: SM, font: "hei", weight: 800, ent: "打字光标", step: 0.12, out: { at: 5.4 } },
  { text: "上海买不了", at: 4.14, x: 540, y: R2, size: KEY, font: "jinshu", color: SKY, ent: "缩小", out: { at: 5.4 } },
  // 重点：两个大字砸下来
  { text: "别来", at: 5.46, x: 540, y: MID, size: 200, font: "dengcu", color: RED, spacing: 0.06, ent: "缩小", out: { at: 6.1 } },

  // ===== 11.6–13.38 反问：大问号在右侧 =====
  { text: "那我回上海", at: 11.64, x: 455, y: R1, size: SM, font: "hei", weight: 800, ent: "向右露出", out: { at: 13.38 } },
  { text: "？", at: 12.48, x: 880, y: MID - 4, size: 210, font: "song", color: C.white, alpha: 0.62, ent: "晕开", z: 0, out: { at: 13.38 } },
  { text: "买不就行了", at: 12.5, x: 455, y: R2, size: 112, font: "jinshu", color: C.cream, ent: "向右露出", z: 2, out: { at: 13.38 } },

  // ===== 22.32–27.9 三种人 / 第一种 =====
  { text: "别乱 我只是说", at: 22.48, x: 540, y: R1, size: SM, font: "hei", weight: 800, ent: "渐显", dur: 0.2, out: { at: 24.9 } },
  { text: "三种人{别来}", at: 23.38, x: 540, y: R2, size: KEY, font: "jinshu", color: C.white, accent: RED, ent: "吸入", out: { at: 24.9 } },
  // 序号做成上行左边的标签；关键词说到时晕开，说到“这份钱”时原地变暗当底，小字压上去
  { text: "第一种", at: 24.96, x: 300, y: R1, size: 70, font: "jinshu", color: C.cream, ent: "向右露出", out: { at: 27.9 } },
  { text: "想赚", at: 25.28, x: 560, y: R1, size: SM, font: "hei", weight: 800, ent: "浅入", out: { at: 26.82 } },
  { text: "离上海近", at: 26.04, x: 540, y: R2, size: KEY + 8, font: "jinshu", color: SKY, ent: "晕开", dim: [26.8, 0.28, 0.2], out: { at: 27.9 } },
  { text: "这份钱的人", at: 26.82, x: 540, y: R2 + 4, size: 84, font: "hei", weight: 900, ent: "浅入", z: 3, out: { at: 27.9 } },

  // ===== 38.6–43.7 =====
  line("你图{离上海近}", 38.6, 39.74, SKY),
  line("以后想卖", 39.74, 40.5),
  // 重点：金句——引号在两行的左右两头，第一句打字，第二句轻微放大（京華老宋）
  { text: "“", at: 40.47, x: 250, y: R1 - 14, size: 120, font: "song", color: RED, ent: "渐显", dur: 0.15, out: { at: 42.2 } },
  { text: "没人再为这个", at: 40.52, x: 515, y: R1, size: 74, font: "oldsong", ent: "打字光标", step: 0.12, out: { at: 42.2 } },
  { text: "多掏{钱}了", at: 41.5, x: 585, y: R2, size: 74, font: "oldsong", accent: RED, ent: "轻微放大", out: { at: 42.2 } },
  { text: "”", at: 40.47, x: 830, y: R2 + 20, size: 120, font: "song", color: RED, ent: "渐显", dur: 0.15, out: { at: 42.2 } },
  // 重点：第二种 → 没车的人
  { text: "第二种", at: 42.26, x: 540, y: R1 - 8, size: SM, font: "hei", weight: 800, ent: "渐显", dur: 0.2, out: { at: 43.7 } },
  { text: "没车的人", at: 42.88, x: 540, y: R2, size: 132, font: "youshe", color: RED, spacing: 0.04, ent: "缩小", out: { at: 43.7 } },

  // ===== 52.15–54.65 并列一行 + 总结压上 =====
  { text: "买菜", at: 52.44, x: 290, y: R1 + 8, size: 100, font: "smiley", ent: "渐显", dur: 0.25, dim: [53.5, 0.3, 0.2], out: { at: 54.65 } },
  { text: "上班", at: 52.82, x: 540, y: R1 + 8, size: 100, font: "smiley", ent: "渐显", dur: 0.25, dim: [53.5, 0.3, 0.2], out: { at: 54.65 } },
  { text: "看病", at: 53.2, x: 790, y: R1 + 8, size: 100, font: "smiley", ent: "渐显", dur: 0.25, dim: [53.5, 0.3, 0.2], out: { at: 54.65 } },
  { text: "全靠别人", at: 53.56, x: 540, y: R2, size: 130, font: "youshe", color: RED, ent: "吸入", z: 3, out: { at: 54.65 } },

  // ===== 59.2–61 结尾 =====
  line("一家人等于", 59.2, 60.0),
  { text: "困在了镇上", at: 60.0, x: 540, y: MID, size: 166, font: "oldsong", color: RED, spacing: 0.04, ent: "收拢", out: { at: 61.5 } },
];

export const C_Combos: React.FC<{ t: number }> = ({ t }) => <Combo t={t} blocks={G} id="v5" />;
