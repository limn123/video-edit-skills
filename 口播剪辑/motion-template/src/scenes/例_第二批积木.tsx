// 写法样例（2026-11-29 第二批积木）：Root 里注册为 Ex-Batch2（70 秒，米白背景，没有人物）。新视频照写法用，别照搬文案和数字（这里的数字都是示意）。
//  0–6    荧光笔五式（marks.tsx）
//  6–10.5 打字带错字（typing.tsx TypoLine）    10.5–14 数字越数越大（GrowCount）
//  14–21  星系环绕：配套绕小区、最后推进中心（hub.tsx）    21–27 头像网络（剪影代替真头像）
//  27–31  会动的图标（icons_live.tsx）    31–37 运动模糊拖影（streak.tsx）
//  37–52  转场库：遮挡类 Curtain + Block 新进出场（trans.tsx / parts2.tsx）
//  52–60  手机界面 + 手指点击 + 按钮（ui.tsx）    60–66 斜放网页滚动 + 聚光    66–70 logo 拼装（logo.tsx）
import React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import { E, clamp, invLerp } from "../engine/ease";
import { C, H, W } from "../engine/theme";
import { NUM, SANS, SONG, ensureFonts } from "../engine/fonts";
import { Backdrop } from "../bg";
import { Mark } from "../marks";
import { GrowCount, TypoLine, typeStates } from "../typing";
import { HubMark, HubRing, Silhouette } from "../hub";
import { CalendarFlip, ClockLive, HouseLights, PinPulse, RouteFlow, ScissorsLive } from "../icons_live";
import { Streak } from "../streak";
import { Curtain, CurtainKind, curtainSwap } from "../trans";
import { Block, Enter, Exit } from "../parts2";
import { Cursor, Page3D, Phone, Press } from "../ui";
import { LogoLockup } from "../logo";

const fade = (t: number, a: number, b: number) => E.outCubic(clamp(invLerp(a, a + 0.3, t))) * (1 - E.inCubic(clamp(invLerp(b, b + 0.3, t))));

/* ---------------- A 荧光笔 ---------------- */
const MarksDemo: React.FC<{ t: number }> = ({ t }) => {
  if (t > 6.3) return null;
  const line = (at: number, node: React.ReactNode, y: number) => (
    <div style={{ position: "absolute", left: 0, right: 0, top: y, textAlign: "center", fontFamily: SONG, fontWeight: 900, fontSize: 96, color: C.text, opacity: fade(t, at - 0.3, 6.0) }}>{node}</div>
  );
  return (
    <>
      {line(0.5, <>先看<Mark t={t} at={0.8} mode="circle">楼龄</Mark></>, 380)}
      {line(1.3, <>首付<Mark t={t} at={1.6} mode="hl">三成</Mark>起</>, 560)}
      {line(2.1, <><Mark t={t} at={2.4} mode="burst">便宜</Mark>不等于划算</>, 740)}
      {line(2.9, <>物业要<Mark t={t} at={3.2} mode="under">靠得住</Mark></>, 920)}
      {line(3.7, <>别信<Mark t={t} at={4.0} mode="strike">一口价</Mark></>, 1100)}
      {line(4.5, <>原价<Mark t={t} at={4.8} mode="sketch">320 万</Mark></>, 1280)}
    </>
  );
};

/* ---------------- B 打字 + 数字 ---------------- */
const TYPE = typeStates(6.4, ["其实买房最该看的是", ["pause", 0.9], "地段", ["pause", 0.5], ["back", 2], "总价"]);

/* ---------------- C/D 星系 / 头像 ---------------- */
const icon = (n: React.ReactNode) => n;
const DemoHub: React.FC<{ t: number }> = ({ t }) => (
  <>
    <HubRing t={t} at={14.2} out={20.9} cx={540} cy={900} rx={350} ry={300} size={150} orbit={16} finish={{ at: 19.0, s: 2.3, dur: 1.6 }}
      hub={<HubMark text="小区" sub="示意" />}
      nodes={[
        { label: "学校", icon: icon(<CalendarFlip t={t} s={80} />) },
        { label: "医院", icon: icon(<PinPulse t={t} s={80} />) },
        { label: "商场", icon: icon(<HouseLights t={t} s={80} />) },
        { label: "地铁", icon: icon(<RouteFlow t={t} s={80} />) },
        { label: "公园", icon: icon(<PinPulse t={t + 0.7} s={80} accent={C.green} />) },
        { label: "菜场", icon: icon(<ClockLive t={t} s={80} />) },
      ]}
    />
    <HubRing t={t} at={21.2} out={26.8} cx={540} cy={900} rx={380} ry={330} size={118} lines="dashed" entry="pop"
      hub={<HubMark text="200+" sub="服务过的家庭" color={C.green} d={250} />}
      nodes={Array.from({ length: 10 }).map((_, i) => ({ icon: <Silhouette i={i} size={118} /> }))}
    />
    {t > 21 && t < 27.1 && (
      <div style={{ position: "absolute", left: 0, right: 0, top: 1380, textAlign: "center", fontFamily: SANS, fontSize: 36, color: C.muted, opacity: fade(t, 22.5, 26.8) }}>
        示意：真实使用时换成客户授权、打码的头像
      </div>
    )}
  </>
);

/* ---------------- E 图标 ---------------- */
const IconsDemo: React.FC<{ t: number }> = ({ t }) => {
  if (t < 26.9 || t > 31.3) return null;
  const items: [React.ReactNode, string][] = [
    [<ClockLive t={t} s={130} />, "时间"], [<ScissorsLive t={t} s={130} />, "砍价"], [<PinPulse t={t} s={130} />, "位置"],
    [<RouteFlow t={t} s={130} />, "通勤"], [<CalendarFlip t={t} s={130} />, "交房"], [<HouseLights t={t} s={130} />, "入住"],
  ];
  return (
    <>
      {items.map(([n, label], i) => {
        const k = E.outBack(clamp(invLerp(27.1 + i * 0.1, 27.6 + i * 0.1, t)), 1.3) * (1 - E.inCubic(clamp(invLerp(31.0, 31.3, t))));
        const x = 200 + (i % 3) * 340, y = 600 + Math.floor(i / 3) * 420;
        return (
          <div key={i} style={{ position: "absolute", left: x - 130, top: y - 130, width: 260, display: "flex", flexDirection: "column", alignItems: "center", opacity: clamp(k), transform: `scale(${k})` }}>
            <div style={{ width: 230, height: 230, borderRadius: "50%", background: C.card, border: `4px solid ${C.slab}`, display: "flex", alignItems: "center", justifyContent: "center" }}>{n}</div>
            <div style={{ marginTop: 14, fontFamily: SANS, fontSize: 44, color: C.text }}>{label}</div>
          </div>
        );
      })}
    </>
  );
};

/* ---------------- F 运动模糊 ---------------- */
const StreakDemo: React.FC<{ t: number }> = ({ t }) => {
  if (t < 31.2 || t > 37.2) return null;
  const big = (s: string, c: string) => <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 300, color: c, lineHeight: 1 }}>{s}</div>;
  const o = 1 - E.inCubic(clamp(invLerp(36.7, 37.0, t)));
  return (
    <div style={{ position: "absolute", inset: 0, opacity: o }}>
      <Streak t={t} at={31.6} from={{ x: -900 }} dur={0.38} style={{ position: "absolute", left: 120, top: 520 }}>{big("快", C.text)}</Streak>
      <Streak t={t} at={32.5} from={{ y: 700 }} dur={0.38} style={{ position: "absolute", left: 400, top: 820 }}>{big("准", C.orange)}</Streak>
      <Streak t={t} at={33.4} from={{ s: 3 }} dur={0.45} echo={3} style={{ position: "absolute", left: 680, top: 1120 }}>{big("稳", C.green)}</Streak>
      <Streak t={t} at={34.6} from={{ x: 1000 }} dur={0.34} peak={26} echo={3} style={{ position: "absolute", left: 0, right: 0, top: 1450, textAlign: "center" }}>
        <div style={{ fontFamily: SANS, fontSize: 64, color: C.sub }}>速度越快越糊，到位一下清楚</div>
      </Streak>
    </div>
  );
};

/* ---------------- G 转场库 ---------------- */
type Pg = { label: string; sub: string; enter: Enter; exit: Exit; at: number; out: number; din?: number; dout?: number };
const PAGE_BG = [C.bg, "#26463C", "#F2E2CF", "#2F5A4A", "#EFE7DA", "#3B2F28"];
const PAGE_FG = [C.text, "#FFF8EC", C.text, "#FFF8EC", C.text, "#FFF8EC"];
// 每个转场 1.25 秒一段；遮挡类在 curtain 时刻盖住，上一页 exit=cut、下一页 enter=cut
const TR: { kind: string; curtain?: CurtainKind; exit?: Exit; enter?: Enter; dout?: number; din?: number }[] = [
  { kind: "横百叶", curtain: "blinds12" },
  { kind: "快门", curtain: "shutter" },
  { kind: "网格碎开", curtain: "grid" },
  { kind: "色块横扫", curtain: "blocks5" },
  { kind: "钟表擦", exit: "cut", enter: "clock", din: 0.45 },
  { kind: "菱形开幕", exit: "cut", enter: "diamond", din: 0.5 },
  { kind: "挤压", exit: "squeeze", enter: "squeeze", dout: 0.4, din: 0.4 },
  { kind: "对角缩走", exit: "diagonal", enter: "cut", dout: 0.5 },
  { kind: "模糊穿越", exit: "blurOut", enter: "blurIn", dout: 0.6, din: 0.9 },
  { kind: "冲过镜头", exit: "zoomThru", enter: "zoomIn2", dout: 0.4, din: 0.4 },
  { kind: "重力掉落", exit: "gravity", enter: "cut", dout: 0.5 },
  { kind: "烧纸", exit: "burn", enter: "cut", dout: 1.2 },
];
const T0 = 37.3, STEP = 1.1;
const transPlan = () => {
  const pages: Pg[] = [];
  const curtains: { at: number; kind: CurtainKind }[] = [];
  // 第 i 页和第 i+1 页之间的转场 TR[i] 发生在 swapAt = T0 + (i+1)·STEP：
  //   遮挡类：swapAt 前开始盖，swapAt 时旧页切走、新页切进
  //   进场类（钟表擦 / 菱形）：新页从 swapAt 开始压在旧页上揭开，旧页等揭完（din）再切走
  //   出场类（挤压 / 对角 / 模糊 / 冲镜 / 重力 / 烧纸）：旧页从 swapAt 开始离场（叠在新页上面），新页在下面已经就位（挤压晚 0.1 s、模糊晚 0.5 s、冲镜晚 0.15 s 进）
  const REVEAL = ["clock", "diamond"];
  const DELAY: Record<string, number> = { squeeze: 0.1, blurIn: 0.5, zoomIn2: 0.15 };
  for (let i = 0; i <= TR.length; i++) {
    const tr = TR[i];
    const prev = TR[i - 1];
    const swapAt = T0 + (i + 1) * STEP;
    const startAt = T0 + i * STEP;
    let out = swapAt, exit: Exit = "cut", dout = 0.01;
    if (!tr) {
      exit = "fade";
      out = startAt + 1.4; // 等烧纸烧完再淡出
      dout = 0.3;
    } else if (tr.curtain) {
      curtains.push({ at: swapAt - curtainSwap(tr.curtain), kind: tr.curtain });
    } else if (tr.enter && REVEAL.includes(tr.enter)) {
      out = swapAt + (tr.din ?? 0.5);
    } else {
      exit = tr.exit || "cut";
      dout = tr.dout ?? 0.01;
    }
    const enter: Enter = !prev ? "fade" : prev.curtain ? "cut" : prev.enter || "cut";
    const at = startAt + (prev?.enter ? DELAY[prev.enter] ?? 0 : 0);
    pages.push({ label: tr ? tr.kind : "完", sub: tr ? "↓ 这一页这样换走" : "", enter, exit, at, out, din: prev?.din ?? 0.3, dout });
  }
  return { pages, curtains };
};
const PLAN = transPlan();
const TransDemo: React.FC<{ t: number }> = ({ t }) => {
  if (t < T0 - 0.1 || t > T0 + (TR.length + 1) * STEP + 1.2) return null;
  return (
    <>
      {PLAN.pages.map((p, i) => {
        // 后面的页叠在前面的页上（进场类转场需要新页在上；出场类需要旧页在上 → 出场时把旧页 zIndex 提高）
        const leaving = t >= p.out;
        return (
          <div key={i} style={{ position: "absolute", inset: 0, zIndex: leaving && p.exit !== "cut" ? 50 : i }}>
            <Block t={t} at={p.at} out={p.out} enter={p.enter} exit={p.exit} din={p.din} dout={p.dout}>
              <AbsoluteFill style={{ background: PAGE_BG[i % PAGE_BG.length], display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
                <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 150, color: PAGE_FG[i % PAGE_FG.length] }}>{p.label}</div>
                <div style={{ fontFamily: SANS, fontSize: 48, color: PAGE_FG[i % PAGE_FG.length], opacity: 0.6, marginTop: 20 }}>{p.sub}</div>
                <div style={{ position: "absolute", top: 260, fontFamily: NUM, fontSize: 40, color: PAGE_FG[i % PAGE_FG.length], opacity: 0.35 }}>{String(i).padStart(2, "0")}</div>
              </AbsoluteFill>
            </Block>
          </div>
        );
      })}
      {PLAN.curtains.map((c, i) => (
        <div key={`c${i}`} style={{ position: "absolute", inset: 0, zIndex: 100 }}>
          <Curtain t={t} at={c.at} kind={c.kind} />
        </div>
      ))}
    </>
  );
};

/* ---------------- H 手机 + 按钮 ---------------- */
const Photo: React.FC<{ w: number; h: number; hue: number }> = ({ w, h, hue }) => (
  <svg width={w} height={h} viewBox="0 0 200 120" preserveAspectRatio="xMidYMid slice">
    <rect width={200} height={120} fill={`hsl(${hue} 30% 82%)`} />
    <rect y={80} width={200} height={40} fill={`hsl(${hue} 25% 70%)`} />
    <path d="M60 80 V45 L100 22 L140 45 V80 Z" fill="#FFFDF8" stroke="#183D33" strokeWidth={2} />
    <rect x={88} y={56} width={24} height={24} fill={`hsl(${hue} 30% 60%)`} />
  </svg>
);
const ListScreen: React.FC<{ w: number }> = ({ w }) => (
  <div style={{ fontFamily: SANS, color: C.text }}>
    <div style={{ height: 70 }} />
    <div style={{ margin: "0 24px", height: 64, borderRadius: 32, background: "#F1F2F0", display: "flex", alignItems: "center", padding: "0 26px", fontSize: 28, color: C.muted }}>搜小区 / 地段（示意界面）</div>
    {[["两室一厅 · 89㎡", "南北通透 · 6/18 层", "128 万", 30], ["三室两厅 · 118㎡", "带车位 · 11/26 层", "176 万", 160], ["两室两厅 · 96㎡", "次新房 · 3/11 层", "139 万", 90], ["一室一厅 · 52㎡", "地铁口 · 8/24 层", "68 万", 210]].map(([a, b, p, h], i) => (
      <div key={i} style={{ display: "flex", gap: 18, margin: "22px 24px 0", paddingBottom: 22, borderBottom: "1px solid #EEE" }}>
        <div style={{ borderRadius: 12, overflow: "hidden", flex: "none" }}><Photo w={180} h={130} hue={h as number} /></div>
        <div style={{ flex: 1 }}>
          <div style={{ fontSize: 30 }}>{a}</div>
          <div style={{ fontSize: 24, color: C.muted, marginTop: 6 }}>{b}</div>
          <div style={{ fontSize: 34, color: C.red, marginTop: 10, fontFamily: NUM }}>{p}</div>
        </div>
      </div>
    ))}
  </div>
);
const DetailScreen: React.FC<{ w: number }> = ({ w }) => (
  <div style={{ fontFamily: SANS, color: C.text }}>
    <Photo w={w} h={360} hue={160} />
    <div style={{ padding: "22px 26px" }}>
      <div style={{ fontSize: 40, fontFamily: NUM, color: C.red }}>176 万 <span style={{ fontSize: 26, color: C.muted }}>1.49 万/㎡</span></div>
      <div style={{ fontSize: 32, marginTop: 10 }}>三室两厅 · 118㎡ · 带车位</div>
      <div style={{ display: "flex", gap: 10, marginTop: 14 }}>{["满五", "南北通透", "近学校"].map((s) => <span key={s} style={{ fontSize: 22, padding: "4px 12px", background: "#EEF5F0", color: C.green, borderRadius: 6 }}>{s}</span>)}</div>
      {["小区情况", "户型解读", "税费估算", "周边配套", "带看记录"].map((s, i) => (
        <div key={s} style={{ marginTop: 28 }}>
          <div style={{ fontSize: 30 }}>{s}</div>
          {[0, 1, 2].map((j) => <div key={j} style={{ height: 14, marginTop: 12, width: `${92 - j * 18 - i * 3}%`, background: "#ECEDEB", borderRadius: 7 }} />)}
        </div>
      ))}
    </div>
  </div>
);
const PhoneDemo: React.FC<{ t: number }> = ({ t }) => {
  const w = 560, sw = w - w * 0.09;
  // 手机在 x 540, y 820（上沿约 246、下沿约 1394），按钮放在手机下面 y 1530，不压手机
  const py = 820;
  const sx = 540 - w / 2 + w * 0.045, sy = py - (w * 2.05) / 2 + w * 0.045;
  return (
    <>
      <Phone t={t} at={52.2} out={59.7} x={540} y={py} w={w} tilt={-5} screens={[
        { at: 52.2, node: <ListScreen w={sw} /> },
        { at: 54.6, node: <DetailScreen w={sw} />, enter: "push", scroll: [[56.4, 300]] },
      ]} />
      <Cursor t={t} from={53.0} out={57.2} finger keys={[{ t: 53.3, x: sx + 380, y: sy + 820 }, { t: 54.2, x: sx + 250, y: sy + 380, click: true }, { t: 56.9, x: sx + 300, y: sy + 700 }]} />
      <Press t={t} at={58.6} show={57.4} out={59.6} label="预约看房" x={540} y={1530} w={500} h={120} />
      <Cursor t={t} from={57.5} out={59.5} keys={[{ t: 57.6, x: 900, y: 1750 }, { t: 58.45, x: 600, y: 1545, click: true }]} />
    </>
  );
};

/* ---------------- I 网页 ---------------- */
const PolicyPage: React.FC<{ w: number }> = ({ w }) => (
  <div style={{ padding: "50px 56px", fontFamily: SANS, color: "#222" }}>
    <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: 46, textAlign: "center", lineHeight: 1.4 }}>关于调整住房公积金<br />使用政策的通知（示意）</div>
    <div style={{ textAlign: "center", fontSize: 24, color: "#888", marginTop: 16 }}>发布日期：××××年××月××日</div>
    {Array.from({ length: 9 }).map((_, i) => (
      <div key={i} style={{ marginTop: 40 }}>
        <div style={{ fontSize: 32, fontWeight: 700 }}>{["一、适用范围", "二、提取条件", "三、贷款额度", "四、首付比例", "五、利率", "六、办理流程", "七、所需材料", "八、过渡安排", "九、施行日期"][i]}</div>
        {i === 3 ? (
          <div style={{ fontSize: 30, lineHeight: 1.7, marginTop: 12 }}>首套住房公积金贷款最低首付比例调整为<span style={{ color: C.red, fontWeight: 700 }}>××%</span>，二套调整为<span style={{ color: C.red, fontWeight: 700 }}>××%</span>。</div>
        ) : (
          [0, 1, 2].map((j) => <div key={j} style={{ height: 18, marginTop: 16, width: `${96 - j * 14}%`, background: "#E6E6E3", borderRadius: 9 }} />)
        )}
      </div>
    ))}
  </div>
);

export const ExBatch2Comp: React.FC = () => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  ensureFonts();
  const t = frame / fps;
  const typeOut = 10.3;
  return (
    <AbsoluteFill style={{ background: C.bg }}>
      <Backdrop t={t} />
      <MarksDemo t={t} />
      {t > 6.2 && t < 10.8 && (
        <div style={{ position: "absolute", left: 0, right: 0, top: 860, display: "flex", justifyContent: "center" }}>
          <TypoLine t={t} states={TYPE} out={typeOut} size={88} hl={["总价"]} font={SONG} style={{ fontWeight: 900 }} />
        </div>
      )}
      <GrowCount t={t} at={10.8} to={300} from={80} dur={2.0} suffix="万" label="示意数字：总价越数越大" out={13.8} y={900} />
      <DemoHub t={t} />
      <IconsDemo t={t} />
      <StreakDemo t={t} />
      <TransDemo t={t} />
      <PhoneDemo t={t} />
      <Page3D t={t} at={60.0} out={65.7} pageH={2400} w={800} viewH={1080} y={930} scroll={[[61.6, 760], [62.8, 760]]} spot={[[62.9, 65.3, 800, 200]]}>
        <PolicyPage w={800} />
      </Page3D>
      <LogoLockup t={t} at={66.1} mark="凤" name="本地房产" sub="主播 · 带你看房" />
    </AbsoluteFill>
  );
};
