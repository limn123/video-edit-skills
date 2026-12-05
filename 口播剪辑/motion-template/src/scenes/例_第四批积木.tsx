// 写法样例（2026-11-30 第四批积木）：Root 里 Ex-Batch4（53 秒，米白背景）。所有数字都是示意，正片换成核实过的数。
//  0–6    C7 数据条（GrowBars + CountUp：单焦点版式，最后一根强调色）
//  6–12   C7 进度环 / 进度条 / 星级（数字和图形同一拍落定，说明文字后出）
//  12–20  C9 折线（线画出来 + 面积擦出 + 终点数值）、环形占比（只两份，一份强调）
//  20–29  C15 散开再聚拢（字从 3D 云里落成一行，再散掉）、从中心炸开
//  29–35  C16 四面包围
//  35–40  C17 撞开换场 → 缩放换场
//  40–46  B18 多句轮换（打字 + 句尾强调色 + 光标）
//  46–53  D5 圆形变色铺满、D6 弹性推挤（trans.tsx 的 Curtain kind="circle"、Block enter="pushIn" / exit="pushOut"）
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { E, clamp, invLerp } from "../engine/ease";
import { C, W } from "../engine/theme";
import { SANS, SONG, ensureFonts } from "../engine/fonts";
import { Backdrop } from "../bg";
import { CountUp, Donut, GrowBars, LineChart, Progress, Ring, Stars } from "../charts";
import { Bump, Expand, PhraseCycle, ScatterWord, Surround, Swap } from "../motion2";
import { Block } from "../parts2";
import { Curtain } from "../trans";
import { IPerson } from "../kit";

const show = (t: number, a: number, b: number) => E.outCubic(clamp(invLerp(a, a + 0.3, t))) * (1 - E.inCubic(clamp(invLerp(b, b + 0.3, t))));
const Label: React.FC<{ t: number; a: number; b: number; text: string }> = ({ t, a, b, text }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top: 430, textAlign: "center", fontFamily: SANS, fontSize: 40, color: C.muted, opacity: show(t, a, b) }}>{text}</div>
);
const Win: React.FC<{ t: number; a: number; b: number; children: React.ReactNode; style?: React.CSSProperties }> = ({ t, a, b, children, style }) =>
  t < a - 0.05 || t > b + 0.35 ? null : <div style={{ position: "absolute", inset: 0, opacity: 1 - E.inCubic(clamp(invLerp(b, b + 0.3, t))), ...style }}>{children}</div>;
const Center: React.FC<{ top: number; children: React.ReactNode; gap?: number }> = ({ top, children, gap = 40 }) => (
  <div style={{ position: "absolute", left: 0, right: 0, top, display: "flex", flexDirection: "column", alignItems: "center", gap }}>{children}</div>
);
const Big: React.FC<{ children: React.ReactNode; color?: string; size?: number }> = ({ children, color = C.text, size = 120 }) => (
  <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: size, color, lineHeight: 1.1, whiteSpace: "nowrap" }}>{children}</div>
);
const Page: React.FC<{ bg: string; fg: string; title: string; sub?: string }> = ({ bg, fg, title, sub }) => (
  <AbsoluteFill style={{ background: bg, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center", gap: 24 }}>
    <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 130, color: fg }}>{title}</div>
    {sub && <div style={{ fontFamily: SANS, fontSize: 46, color: fg, opacity: 0.65 }}>{sub}</div>}
  </AbsoluteFill>
);

export const ExBatch4Comp: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  ensureFonts();
  const t = frame / fps;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop t={t} />

      {/* C7 数据条 */}
      <Label t={t} a={0.2} b={5.7} text="条从底边长出来，数字和最后一根同一拍落定" />
      <Win t={t} a={0.2} b={5.7}>
        <Center top={640} gap={30}>
          <div style={{ fontFamily: SANS, fontSize: 44, color: C.sub, opacity: show(t, 0.3, 99) }}>近五年成交套数（示意）</div>
          {/* 数字和最后一根条同一个起点、同一条缓动、同时落定：条 0.6 起、隔 0.08、每根 0.7 → 最后一根 1.62 落定 */}
          <CountUp t={t} at={0.6} to={96} dur={1.02} suffix="套" size={170} color={C.orange} grow={0.3} ease={E.outCubic} />
          <GrowBars t={t} at={0.6} values={[62, 75, 58, 81, 96]} labels={["2021", "2022", "2023", "2024", "2025"]} w={760} h={420} unit="" />
        </Center>
      </Win>

      {/* C7 环 / 条 / 星 */}
      <Label t={t} a={6.0} b={11.7} text="进度环 · 进度条 · 星级：数和图一起落定，说明后出" />
      <Win t={t} a={6.0} b={8.9}>
        <Center top={700}><Ring t={t} at={6.4} pct={92} label="愿意推荐（示意）" /></Center>
      </Win>
      <Win t={t} a={9.0} b={11.7}>
        <Center top={720} gap={110}>
          <Progress t={t} at={9.2} pct={68} label="已售（示意）" />
          <Stars t={t} at={10.0} rating={4.6} />
        </Center>
      </Win>

      {/* C9 折线 / 环形占比 */}
      <Label t={t} a={12.0} b={16.4} text="折线：线画出来，面积跟着擦，终点给数；不画网格" />
      <Win t={t} a={12.0} b={16.4}>
        <Center top={640} gap={50}>
          <div style={{ fontFamily: SANS, fontSize: 44, color: C.sub }}>小区均价（万/㎡，示意）</div>
          <LineChart t={t} at={12.6} points={[1.92, 1.98, 2.05, 1.96, 1.88, 1.83]} labels={["20", "21", "22", "23", "24", "25"]} endLabel="1.83" />
        </Center>
      </Win>
      <Label t={t} a={16.6} b={19.7} text="占比只给两三份，强调一份" />
      <Win t={t} a={16.6} b={19.7}>
        <Center top={640}>
          <Donut t={t} at={16.9} parts={[["首付", 30], ["贷款", 70]]} hi={0}
            center={<><CountUp t={t} at={16.9} to={30} dur={0.9} suffix="%" size={130} color={C.orange} /><div style={{ fontFamily: SANS, fontSize: 40, color: C.sub, opacity: show(t, 18.0, 99) }}>首付（示意）</div></>} />
        </Center>
      </Win>

      {/* C15 散开再聚拢 / 从中心炸开 */}
      <Label t={t} a={20.0} b={24.6} text="字从 3D 云里飞来落成一行，最后再散掉" />
      {t > 19.9 && t < 25.2 && <ScatterWord t={t} at={20.3} outAt={23.7} text="先算总价再看房" y={900} size={118} hl={[2, 3]} />}
      <Label t={t} a={25.0} b={28.7} text="从中心炸开：炸开本身就是重点" />
      <Win t={t} a={25.0} b={28.7}>
        <div style={{ position: "absolute", left: 0, right: 0, top: 870, textAlign: "center", opacity: show(t, 25.1, 99) }}><Big color={C.orange} size={140}>总价</Big></div>
        <Expand t={t} at={25.4} cx={W / 2} cy={950}
          items={["首付", "月供", "税费", "装修", "物业", "车位"].map((s, i) => {
            const a = (i / 6) * Math.PI * 2 - Math.PI / 2;
            return { x: W / 2 + Math.cos(a) * 340, y: 950 + Math.sin(a) * 330, node: <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 64, color: C.text, padding: "12px 26px", background: C.card, borderRadius: 18, border: `3px solid ${C.text}`, whiteSpace: "nowrap" }}>{s}</div> };
          })} />
      </Win>

      {/* C16 四面包围 */}
      <Label t={t} a={29.0} b={34.4} text="人不动，事情从四面八方挤过来" />
      <Win t={t} a={29.0} b={34.4}>
        <Surround t={t} at={29.6} cy={960} r={360}
          center={<div style={{ width: 220, height: 220, borderRadius: "50%", background: C.card, border: `5px solid ${C.text}`, display: "flex", alignItems: "center", justifyContent: "center" }}><IPerson s={130} c={C.text} w={3} /></div>}
          bubbles={["月供", "学区", "通勤", "装修", "物业费", "车位", "税费", "贷款利率"]} />
      </Win>

      {/* C17 撞开 / 缩放换场 */}
      <Label t={t} a={34.8} b={39.7} text="撞开：新的撞进来，旧的被撞走；再接一个缩放换场" />
      <Win t={t} a={34.8} b={39.7}>
        {(() => {
          const A = <Center top={860}><Big>以为：买完就省心</Big></Center>;
          const B = <Center top={860}><Big color={C.red}>其实：账单才开始</Big></Center>;
          const Cc = <Center top={860}><Big color={C.green}>所以：先算清楚</Big></Center>;
          return t < 37.6 ? <Bump t={t} at={36.0} a={A} b={B} /> : <Swap t={t} at={38.0} a={B} b={Cc} />;
        })()}
      </Win>

      {/* B18 多句轮换 */}
      <Label t={t} a={40.0} b={45.9} text="同一个位置一句一句换：打字 + 句尾强调色 + 光标" />
      <Win t={t} a={40.0} b={45.9}>
        <PhraseCycle t={t} at={40.4} x={110} y={820} size={104} prefix="买房前先问自己："
          phrases={[{ main: "首付够不", accent: "够？" }, { main: "月供压不", accent: "压手？" }, { main: "五年后", accent: "还住吗？" }]} />
      </Win>

      {/* D5 圆形铺满 / D6 弹性推挤 */}
      {t > 46.0 && (
        <>
          <Block t={t} at={46.1} out={48.0 + 0.5} enter="fade" exit="cut" din={0.3} dout={0.01}>
            <Page bg={C.bg} fg={C.text} title="圆形变色铺满" sub="↓ 一个色点胀满整屏再换页" />
          </Block>
          <div style={{ position: "absolute", inset: 0, zIndex: 3 }}>
            <Block t={t} at={48.5} out={50.4} enter="cut" exit="pushOut" din={0.01} dout={0.45}>
              <Page bg="#26463C" fg="#FFF8EC" title="弹性推挤" sub="↓ 下一页撞进来把它推走" />
            </Block>
          </div>
          <div style={{ position: "absolute", inset: 0, zIndex: 4 }}>
            <Block t={t} at={50.4} out={60} enter="pushIn" exit="fade" din={0.9} dout={0.3}>
              <Page bg="#F2E2CF" fg={C.text} title="完" sub="第四批 · 口播积木" />
            </Block>
          </div>
          <div style={{ position: "absolute", inset: 0, zIndex: 10 }}>
            <Curtain t={t} at={48.0} kind="circle" colors={["#26463C"]} ox={W / 2} oy={1150} />
          </div>
        </>
      )}
    </AbsoluteFill>
  );
};
