// 写法样例（2026-11-29 第三批积木）：Root 里 Ex-Batch3（34 秒，米白背景）。文字和地图都是示意，正片换成真实内容和核实过的地名距离。
//  0–6   说到词才亮（words.tsx GlowLine：普通版 + 卡拉 OK 版）
//  6–11  老虎机换词（SlotWord：带固定前缀 / 不带）
//  11–16 手画线条（mapdraw.tsx DrawPath：箭头、虚线、接着画）
//  16–24 示意地图（MapScene：河道和路自己画、落针、路线带小车、区块填色、推近）
//  24–34 转场（trans.tsx：模糊交叉 / 对焦拉 / 过一层颜色 / 过曝烧白 / 胶片烧）
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { E, clamp, invLerp } from "../engine/ease";
import { C } from "../engine/theme";
import { SANS, SONG, ensureFonts } from "../engine/fonts";
import { Backdrop } from "../bg";
import { GlowLine, SlotWord } from "../words";
import { DrawPath, MapScene } from "../mapdraw";
import { Block, Enter, Exit } from "../parts2";
import { Curtain, CurtainKind, curtainSwap } from "../trans";

const show = (t: number, a: number, b: number) => E.outCubic(clamp(invLerp(a, a + 0.3, t))) * (1 - E.inCubic(clamp(invLerp(b, b + 0.3, t))));

const Label: React.FC<{ t: number; a: number; b: number; text: string }> = ({ t, a, b, text }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: 420, textAlign: "center", fontFamily: SANS, fontSize: 40, color: C.muted, opacity: show(t, a, b) }}>{text}</div>
);

/* 转场：5 段，每段 2 秒 */
type Tr = { name: string; exit: Exit; enter: Enter; dout: number; din: number; delay: number; curtain?: CurtainKind; color?: string };
const TRS: Tr[] = [
  { name: "模糊交叉", exit: "blurCross", enter: "blurCross", dout: 0.5, din: 0.5, delay: 0.1 },
  { name: "对焦拉", exit: "focusPull", enter: "focusIn", dout: 0.55, din: 0.3, delay: 0.25 },
  { name: "过一层颜色", exit: "cut", enter: "cut", dout: 0.01, din: 0.01, delay: 0, curtain: "dip" },
  { name: "过曝烧白", exit: "overexpose", enter: "cut", dout: 0.55, din: 0.01, delay: 0.55, curtain: "whiteout" },
  { name: "胶片烧", exit: "cut", enter: "cut", dout: 0.01, din: 0.01, delay: 0, curtain: "filmburn" },
];
const T0 = 24.2, STEP = 1.9;
const BGS = [C.bg, "#26463C", "#F2E2CF", "#2F5A4A", "#EFE7DA", "#3B2F28"];
const FGS = [C.text, "#FFF8EC", C.text, "#FFF8EC", C.text, "#FFF8EC"];

const TransDemo: React.FC<{ t: number }> = ({ t }) => {
  if (t < T0 - 0.1) return null;
  const pages = [];
  for (let i = 0; i <= TRS.length; i++) {
    const tr = TRS[i], prev = TRS[i - 1];
    const swapAt = T0 + (i + 1) * STEP;
    const at = T0 + i * STEP + (prev ? prev.delay : 0);
    let out = swapAt, exit: Exit = tr ? tr.exit : "fade", dout = tr ? tr.dout : 0.3;
    if (!tr) out = T0 + i * STEP + 1.4;
    if (tr?.curtain) { exit = tr.curtain === "whiteout" ? "overexpose" : "cut"; out = tr.curtain === "whiteout" ? swapAt : swapAt; }
    const enter: Enter = !prev ? "fade" : prev.enter;
    // 遮挡类在 swapAt 时盖满：Curtain 要提前 curtainSwap 秒开始
    const leaving = t >= out;
    pages.push(
      <div key={i} style={{ position: "absolute", inset: 0, zIndex: leaving && exit !== "cut" ? 50 : i }}>
        <Block t={t} at={at} out={out} enter={enter} exit={exit} din={prev ? prev.din : 0.3} dout={dout}>
          <AbsoluteFill style={{ background: BGS[i % BGS.length], display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
            <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 140, color: FGS[i % FGS.length] }}>{tr ? tr.name : "完"}</div>
            {tr && <div style={{ fontFamily: SANS, fontSize: 46, color: FGS[i % FGS.length], opacity: 0.6, marginTop: 20 }}>↓ 这一页这样换走</div>}
          </AbsoluteFill>
        </Block>
      </div>,
    );
  }
  return (
    <>
      {pages}
      {TRS.map((tr, i) => tr.curtain ? (
        <div key={`c${i}`} style={{ position: "absolute", inset: 0, zIndex: 100 }}>
          <Curtain t={t} at={T0 + (i + 1) * STEP - (tr.curtain === "whiteout" ? 0 : curtainSwap(tr.curtain))} kind={tr.curtain} colors={tr.curtain === "dip" ? [C.text] : undefined} />
        </div>
      ) : null)}
    </>
  );
};

export const ExBatch3Comp: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  ensureFonts();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop t={t} />
      {/* 说到词才亮 */}
      <Label t={t} a={0.2} b={5.7} text="说到哪个词，哪个词亮一下，说完留一点余光" />
      {t < 6.2 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 760, display: "flex", flexDirection: "column", alignItems: "center", gap: 60 }}>
          <GlowLine t={t} out={5.7} size={92} hot={C.orange}
            words={[{ s: "其实", t0: 0.6, t1: 0.95 }, { s: "买房", t0: 0.95, t1: 1.35 }, { s: "最贵的", t0: 1.35, t1: 1.9 }, { s: "不是" , t0: 1.9, t1: 2.2 }, { s: "房子", t0: 2.2, t1: 2.7, hold: 0.3 }]} />
          <GlowLine t={t} out={5.7} size={92} karaoke hot={C.orange} at={2.9}
            words={[{ s: "而是", t0: 3.2, t1: 3.55 }, { s: "你", t0: 3.55, t1: 3.75 }, { s: "等的", t0: 3.75, t1: 4.15 }, { s: "时间", t0: 4.15, t1: 4.8, hold: 0.4 }]} />
        </div>
      )}
      {/* 老虎机换词 */}
      <Label t={t} a={6.2} b={10.7} text="同一个位置往上滚着换词，一格一下“咔哒”" />
      {t > 6.0 && t < 11.0 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 760, display: "flex", flexDirection: "column", alignItems: "center", gap: 80 }}>
          <SlotWord t={t} at={6.3} out={10.7} anchor="首付" items={["三成", "两成", "一成五"]} steps={[7.2, 8.4]} />
          <SlotWord t={t} at={8.8} out={10.7} items={["新房", "二手", "法拍", "都能看"]} steps={[9.2, 9.6, 10.0]} dur={0.45} />
        </div>
      )}
      {/* 手画线条 */}
      <Label t={t} a={11.2} b={15.7} text="线一笔一笔画出来，笔收尾慢下来，不回弹" />
      {t > 11.0 && t < 16.0 && (
        <>
          <div style={{ position: "absolute", left: 140, top: 700, fontFamily: SONG, fontWeight: 900, fontSize: 70, color: C.text, opacity: show(t, 11.3, 15.7) }}>现在</div>
          <div style={{ position: "absolute", left: 700, top: 1180, fontFamily: SONG, fontWeight: 900, fontSize: 70, color: C.orange, opacity: show(t, 13.2, 15.7) }}>交房</div>
          <DrawPath t={t} out={15.7} strokes={[
            { at: 11.7, pts: [[230, 800], [320, 950], [520, 1000], [640, 1120], [740, 1170]], dur: 0.9, arrow: true, color: C.text },
            { pts: [[700, 1270], [800, 1300], [900, 1260]], dur: 0.4, color: C.orange, w: 6 },
            { at: 13.8, pts: [[180, 1350], [880, 1350]], dur: 0.6, dashed: true, color: C.green, w: 6 },
          ]} />
        </>
      )}
      {/* 示意地图 */}
      <MapScene t={t} at={16.2} out={23.8}
        schematic={{
          river: [[[60, 520], [300, 640], [420, 860], [700, 980], [1040, 1060]]],
          mainRoads: [[[120, 1300], [500, 1200], [1000, 1180]], [[560, 440], [600, 800], [640, 1420]]],
          roads: [[[200, 900], [560, 960]], [[700, 700], [980, 760]], [[300, 1100], [420, 1400]]],
          names: [["示意地图", 900, 480], ["河", 230, 600]],
        }}
        pins={[
          { at: 16.8, x: 420, y: 1120, label: "小区", sub: "示意", color: C.red, big: true, side: "l" },
          { at: 17.4, x: 760, y: 1170, label: "地铁站", color: C.green, side: "r" },
          { at: 17.8, x: 820, y: 760, label: "学校", color: C.orange, side: "r" },
        ]}
        routes={[{ at: 18.4, dur: 1.4, pts: [[420, 1115], [520, 1160], [640, 1190], [760, 1170]], color: C.red, flyer: "car", label: "约 x 分钟（示意）", labelAt: [470, 1240] }]}
        regions={[{ at: 19.8, pts: [[700, 640], [960, 660], [990, 860], [720, 880]], color: C.orange, label: "学区" }]}
        cam={{ at: 21.2, x: 420, y: 1100, s: 1.7, dur: 1.2, back: 22.8 }}
      />
      {t > 15.9 && t < 24.0 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 1460, textAlign: "center", fontFamily: SANS, fontSize: 36, color: C.muted, opacity: show(t, 16.2, 23.6) }}>
          地图：落针、路线、区块、推近；截图当底时右下角自动带图源
        </div>
      )}
      <TransDemo t={t} />
    </AbsoluteFill>
  );
};
