import { cancelRender, continueRender, delayRender, staticFile } from "remotion";

// 本地字体（免费可商用，原文件在项目根 fonts/，按用字子集化后放 public/fonts，见 scripts/subset_fonts.py）
// 这条按用户要求（“用一些好看、搞怪的字体”）：标题、说明、数字都用站酷快乐体（OFL），思源黑体只作缺字回退
// 权重范围注册为 100–900：任何 fontWeight 都直接命中这一个字形文件，浏览器不会合成假粗体
const FONTS: [string, string, string][] = [
  ["ZCOOL KuaiLe", "fonts/ZCOOLKuaiLe-Regular.ttf", "100 900"],
  ["Noto Sans SC", "fonts/NotoSansSC-Medium.otf", "100 900"],
  ["NSS", "fonts/NotoSerifSC-VF.ttf", "200 900"], // 思源宋体 Black：开场标题、陈述 / 结论句（11.24，kin.tsx 用）
  // 字幕组合库（combo.tsx）用：思源黑可变字重（小字，代替预设里的抖音美好体）、得意黑（生活化短词）
  ["NSC", "fonts/NotoSansSC-VF.ttf", "100 900"],
  ["Smiley", "fonts/SmileySans-Oblique.ttf", "100 900"],
  // 11.24 字体（剪映预设常用字体的免费商用替代，见 references/字幕组合库.md 第六节）
  ["NSV", "fonts/NotoSerifSC-VF.ttf", "200 900"], // 思源宋体可变：Bold 700 小字 / Heavy 900 关键词（替 Aa研宋、华光大标宋）
  ["JinShu", "fonts/ChillJinshuSong-Heavy.otf", "100 900"], // 寒蝉锦书宋 Heavy（替 造字工房俊雅体、Aa研宋），OFL
  ["DengCu", "fonts/XiangcuiDengcusong.ttf", "100 900"], // 香萃等粗宋（替 方正粗金陵、大标宋），OFL
  ["KingHwa", "fonts/KingHwaOldSong.ttf", "100 900"], // 京華老宋体（替 喜鹊古字典体、古印宋，旧印刷味），作者声明免费商用
  ["YouShe", "fonts/YouSheBiaoTiHei.ttf", "100 900"], // 优设标题黑（替 优其体 / 超粗黑），免费商用
  ["KuHei", "fonts/ZcoolKuHei.ttf", "100 900"], // 站酷酷黑（替 知新体），缺“浏”等字，缺字回落优设标题黑
];

let loaded = false;
export const ensureFonts = () => {
  if (loaded || typeof document === "undefined") return;
  loaded = true;
  const h = delayRender("fonts");
  Promise.all(
    FONTS.map(([family, file, weight]) => {
      const f = new FontFace(family, `url(${staticFile(file)})`, { weight });
      return f.load().then((ff) => document.fonts.add(ff));
    }),
  )
    .then(() => continueRender(h))
    // 字体加载失败直接中止渲染，绝不静默回退
    .catch((e) => cancelRender(e));
};

// SERIF / SANS / NUM 沿用旧名，现在全是站酷快乐体
export const SERIF = '"ZCOOL KuaiLe", "Noto Sans SC", sans-serif';
export const SANS = '"ZCOOL KuaiLe", "Noto Sans SC", sans-serif';
export const NUM = '"ZCOOL KuaiLe", "Noto Sans SC", sans-serif';
export const SONG = '"NSV", "NSS", "NSC", serif';
export const HEI = '"NSC", "Noto Sans SC", sans-serif';
export const SMILEY = '"Smiley", "NSC", sans-serif';
export const KUAILE = '"ZCOOL KuaiLe", "NSC", sans-serif';
export const JINSHU = '"JinShu", "NSV", "NSS", serif';
export const DENGCU = '"DengCu", "NSV", "NSS", serif';
export const OLDSONG = '"KingHwa", "NSV", "NSS", serif';
export const YOUSHE = '"YouShe", "NSC", sans-serif';
export const KUHEI = '"KuHei", "YouShe", "NSC", sans-serif';
