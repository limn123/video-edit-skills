// 写法样例（2026-11-29，学 OpenMontage 动效包后加的）：巡游画布 + 定点推近。新视频照这个结构重写内容，别照搬文案。
// 0–7.2 s  巡游画布：“买二手房先看三样”——楼龄 → 物业 → 学区，三站斜着摆在一张大图上，镜头沿引导线一站站走过去，最后拉远看全图
// 7.2–12 s 定点推近：一张手画户型图，推到“主卧”落在讲解区中心，推稳后出小标注，再拉回
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { E, clamp, invLerp } from "../engine/ease";
import { C } from "../engine/theme";
import { SANS, SONG, ensureFonts } from "../engine/fonts";
import { Backdrop } from "../bg";
import { FocusZoom, Stop, TourCanvas, tourBgShift } from "../camera";
import { ICalendar, IChild, IHouse } from "../kit";

/** 一站的内容：线框圆里一个图标 + 编号，下面宋体大字 + 一行说明。k 是到站揭示进度 */
const StopCard: React.FC<{ k: number; n: string; title: string; sub: string; icon: React.ReactNode; color: string }> = ({ k, n, title, sub, icon, color }) => {
  const a = clamp(k * 1.6);
  return (
    <div style={{ display: "flex", flexDirection: "column", alignItems: "center", width: 760 }}>
      <div style={{ position: "relative", width: 210, height: 210, transform: `scale(${0.9 + 0.1 * k})`, opacity: a }}>
        <svg width={210} height={210} style={{ position: "absolute", left: 0, top: 0 }}>
          <circle cx={105} cy={105} r={96} fill="rgba(255,253,248,0.9)" stroke={color} strokeWidth={5} pathLength={1} strokeDasharray={`${clamp(k)} 2`} transform="rotate(-90 105 105)" />
        </svg>
        <div style={{ position: "absolute", inset: 0, display: "flex", alignItems: "center", justifyContent: "center" }}>{icon}</div>
        <div style={{ position: "absolute", right: -10, top: -6, fontFamily: SONG, fontWeight: 900, fontSize: 64, color, lineHeight: 1 }}>{n}</div>
      </div>
      <div style={{ marginTop: 26, fontFamily: SONG, fontWeight: 900, fontSize: 112, color: C.text, opacity: a, transform: `translateY(${(1 - k) * 26}px)`, whiteSpace: "nowrap" }}>{title}</div>
      <div style={{ marginTop: 10, fontFamily: SANS, fontSize: 46, color: C.sub, opacity: clamp((k - 0.35) * 2), whiteSpace: "nowrap" }}>{sub}</div>
    </div>
  );
};

// 三站斜着摆（世界坐标）：第 0 站开场就在讲解区中心；每站 at 是“说到这个词”的秒
export const STOPS: Stop[] = [
  { at: 0.4, x: 540, y: 960, node: (k) => <StopCard k={k} n="1" title="看楼龄" sub="2005 年以后的好贷款" color={C.orange} icon={<ICalendar s={110} c={C.text} w={3.2} />} /> },
  { at: 2.6, x: 1500, y: 1500, node: (k) => <StopCard k={k} n="2" title="看物业" sub="去小区门口站十分钟" color={C.green} icon={<IHouse s={110} c={C.text} w={3.2} />} /> },
  { at: 4.8, x: 600, y: 2200, node: (k) => <StopCard k={k} n="3" title="看学区" sub="对口小学问清楚" color={C.red} icon={<IChild s={110} c={C.text} w={3.2} />} /> },
  // 最后一站不放内容，只是镜头拉远看全图（倍率 0.5），当“一路讲过来”的回顾
  { at: 6.4, x: 880, y: 1560, s: 0.5, move: 1.1, line: false },
];

/** 手画户型图（屏幕坐标），主卧在右上角 */
const FloorPlan: React.FC<{ t: number }> = ({ t }) => {
  const k = E.outCubic(clamp(invLerp(7.2, 7.7, t)));
  const ink = C.text;
  const rooms: [number, number, number, number, string][] = [
    [140, 560, 420, 380, "客厅"],
    [560, 560, 380, 300, "主卧"],
    [560, 860, 380, 260, "次卧"],
    [140, 940, 260, 180, "厨房"],
    [400, 940, 160, 180, "卫"],
  ];
  return (
    <div style={{ position: "absolute", inset: 0, opacity: k }}>
      <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0 }}>
        <rect x={140} y={560} width={800} height={560} fill="rgba(255,253,248,0.92)" stroke={ink} strokeWidth={8} />
        {rooms.map(([x, y, w, h], i) => (
          <rect key={i} x={x} y={y} width={w} height={h} fill="none" stroke={ink} strokeWidth={4} />
        ))}
        {/* 主卧窗户 */}
        <path d="M700 556 H860" stroke="#7FB8D0" strokeWidth={10} />
      </svg>
      {rooms.map(([x, y, w, h, name], i) => (
        <div key={i} style={{ position: "absolute", left: x, top: y + h / 2 - 28, width: w, textAlign: "center", fontFamily: SANS, fontSize: name === "卫" ? 40 : 52, color: name === "主卧" ? C.orange : C.sub }}>
          {name}
        </div>
      ))}
    </div>
  );
};

/** 单独预览用的合成（Root 里注册为 Ex-Tour）：只有米白背景 + 这两段，没有人物 */
export const ExTourComp: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  ensureFonts();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop t={t} extra={t < 7.05 ? tourBgShift(t, STOPS) : 0} />
      <Ex_TourAndZoom t={t} />
    </AbsoluteFill>
  );
};

export const Ex_TourAndZoom: React.FC<{ t: number }> = ({ t }) => (
  <>
    <TourCanvas t={t} from={0} out={7.0} stops={STOPS} color={C.text} />
    {t >= 7.1 && (
      <FocusZoom
        t={t}
        at={8.0}
        dur={1.2}
        target={{ x: 750, y: 710 }}
        s={2.0}
        size={{ w: 380, h: 300 }}
        back={10.6}
        tag={<div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 60, color: C.text, marginTop: 190, whiteSpace: "nowrap" }}>朝南 · 带飘窗</div>}
      >
        <FloorPlan t={t} />
      </FocusZoom>
    )}
  </>
);
