// 星系环绕 / 头像网络（2026-11-29 第二批，学 OpenMontage 的 constellation-hub + orbit-3d-entry + avatar-cloud-network，代码自己写）
// HubRing：中间一个核心（小区名 / 主播 / 一个数字），周围一圈节点（配套、客户头像），节点从 3D 深处翻进来落在椭圆上，
//   核心到节点画连线；之后可以慢慢绕着转（节点保持正立），最后可以“推进中心”——镜头推向核心、外圈虚掉变淡。
// 两种常用配置：
//   配套环绕：nodes = 学校 / 医院 / 商场 / 地铁…（图标 + 名字，可加一行距离），lines="solid"，orbit 18，finish push
//   头像网络（证据画面）：nodes 8–12 个头像（用户给的客户头像要打码；没有就用剪影），lines="dashed"，hub = “服务过 200+ 家庭”
// 参数（原规则）：核心 0.5 秒 back.out(1.6) 进；节点每个 0.6 秒、隔 0.09 秒，从 rotateX ±60–120° / rotateY ±45–120° / z −300 / 0.4 倍
//   back.out(1.6) 落位；连线在前 3 个节点落下后开始画，每条 0.55 秒、隔 0.035 秒；一圈转 4–25 秒（慢的当背景）；
//   椭圆 Y/X 0.4–0.7（透视感）；头像 8–12 个，少了空、多了挤；推进中心 1.6 秒 inOut，外圈模糊 6px、透明 0.55
// 距离、名字只写核实过的（守“本地本地配套用往期核实过的素材”），没核实的只写类别不写数字。
import React from "react";
import { E, clamp, invLerp, lerp } from "./engine/ease";
import { C } from "./engine/theme";
import { SANS, SONG } from "./engine/fonts";
import { IPerson, rnd } from "./kit";

export type HubNode = { label?: string; sub?: string; icon?: React.ReactNode; img?: string; color?: string };

export const HubRing: React.FC<{
  t: number;
  at: number;
  out?: number;
  hub: React.ReactNode;
  nodes: HubNode[];
  cx?: number;
  cy?: number;
  rx?: number;
  ry?: number;
  size?: number; // 节点直径
  lines?: "solid" | "dashed" | false;
  orbit?: number; // 一圈秒数，0 = 不转
  finish?: { at: number; s?: number; dur?: number }; // 推进中心
  entry?: "flip" | "pop";
}> = ({ t, at, out = Infinity, hub, nodes, cx = 540, cy = 900, rx = 360, ry = 230, size = 150, lines = "solid", orbit = 0, finish, entry = "flip" }) => {
  if (t < at - 0.01 || t > out + 0.4) return null;
  const n = nodes.length;
  const hubK = clamp(invLerp(at, at + 0.5, t));
  const hubS = hubK > 0 ? E.outBack(hubK, 1.6) : 0;
  const q = Number.isFinite(out) ? E.inCubic(clamp(invLerp(out, out + 0.35, t))) : 0;
  const rot = orbit > 0 ? (Math.max(0, t - at - 1.2) / orbit) * Math.PI * 2 : 0; // 落位后再开始转
  const fk = finish ? E.inOutCubic(clamp(invLerp(finish.at, finish.at + (finish.dur ?? 1.6), t))) : 0;
  const S = 1 + ((finish?.s ?? 2.2) - 1) * fk;
  const lineStart = at + 0.3 + Math.min(3, n) * 0.09 + 0.3;
  const pos = nodes.map((_, i) => {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2 + rot;
    return { a, x: cx + Math.cos(a) * rx, y: cy + Math.sin(a) * ry, depth: (Math.sin(a) + 1) / 2 }; // depth 0 = 后面（上方），1 = 前面
  });
  const order = pos.map((p, i) => ({ i, d: p.depth })).sort((a, b) => a.d - b.d);
  const nodeR = size / 2;
  return (
    <div style={{ position: "absolute", inset: 0, opacity: 1 - q, perspective: 1200 }}>
      <div style={{ position: "absolute", inset: 0, transformOrigin: `${cx}px ${cy}px`, transform: `scale(${S.toFixed(4)})` }}>
        {/* 连线 */}
        {lines && (
          <svg width={1080} height={1920} style={{ position: "absolute", left: 0, top: 0, overflow: "visible" }}>
            {pos.map((p, i) => {
              const k = E.outCubic(clamp(invLerp(lineStart + i * 0.035, lineStart + i * 0.035 + 0.55, t)));
              if (k <= 0) return null;
              const dx = p.x - cx, dy = p.y - cy;
              const L = Math.hypot(dx, dy) || 1;
              const r0 = 110, r1 = nodeR + 10;
              const x0 = cx + (dx / L) * r0, y0 = cy + (dy / L) * r0;
              const x1 = p.x - (dx / L) * r1, y1 = p.y - (dy / L) * r1;
              return (
                <line key={i} x1={x0} y1={y0} x2={lerp(x0, x1, k)} y2={lerp(y0, y1, k)} stroke={C.text} strokeOpacity={0.35 * (1 - fk * 0.6)} strokeWidth={3}
                  strokeDasharray={lines === "dashed" ? "10 10" : undefined} strokeLinecap="round" />
              );
            })}
          </svg>
        )}
        {/* 节点：按前后排序，后面的小一点、淡一点 */}
        {order.map(({ i }) => {
          const nd = nodes[i];
          const p = pos[i];
          const st = at + 0.3 + i * 0.09;
          const raw = clamp(invLerp(st, st + 0.6, t));
          if (raw <= 0) return null;
          const k = E.outBack(raw, 1.6);
          const flip = entry === "flip";
          const sgn = i % 2 ? 1 : -1;
          const rX = flip ? (1 - k) * 90 * sgn : 0;
          const rY = flip ? (1 - k) * 70 * -sgn : 0;
          const z = flip ? (1 - k) * -300 : 0;
          const s0 = flip ? 0.4 : 0;
          const depthS = orbit > 0 ? 0.86 + 0.14 * p.depth : 1;
          const blur = fk * 6;
          const color = nd.color || [C.orange, C.green, C.red, C.text][i % 4];
          return (
            <div key={i} style={{ position: "absolute", left: p.x, top: p.y, width: 0, height: 0, zIndex: Math.round(p.depth * 100) }}>
              <div style={{ position: "absolute", left: -nodeR, top: -nodeR, width: size, display: "flex", flexDirection: "column", alignItems: "center",
                opacity: Math.min(1, raw * 2.5) * lerp(1, 0.55, fk) * (orbit > 0 ? 0.75 + 0.25 * p.depth : 1),
                transform: `translateZ(${z}px) rotateX(${rX}deg) rotateY(${rY}deg) scale(${lerp(s0, 1, k) * depthS})`,
                filter: blur > 0.05 ? `blur(${blur.toFixed(2)}px)` : undefined }}>
                <div style={{ width: size, height: size, borderRadius: "50%", background: C.card, border: `4px solid ${color}`, boxShadow: "0 10px 24px rgba(70,50,20,0.16)",
                  display: "flex", alignItems: "center", justifyContent: "center", overflow: "hidden" }}>
                  {nd.img ? <img src={nd.img} style={{ width: "100%", height: "100%", objectFit: "cover" }} /> : nd.icon || <IPerson s={size * 0.55} c={color} w={3} />}
                </div>
                {nd.label && <div style={{ marginTop: 10, fontFamily: SANS, fontSize: 38, color: C.text, whiteSpace: "nowrap" }}>{nd.label}</div>}
                {nd.sub && <div style={{ fontFamily: SANS, fontSize: 28, color: C.sub, whiteSpace: "nowrap" }}>{nd.sub}</div>}
              </div>
            </div>
          );
        })}
      </div>
      {/* 核心：推进时跟着放大但不虚 */}
      <div style={{ position: "absolute", left: cx, top: cy, transform: `translate(-50%, -50%) scale(${(hubS * lerp(1, S * 0.9, fk)).toFixed(4)})`, opacity: Math.min(1, hubK * 2), zIndex: 200 }}>
        {hub}
      </div>
    </div>
  );
};

/** 现成的核心样式：宋体大字 + 一圈主色描边圆 + 小字 */
export const HubMark: React.FC<{ text: string; sub?: string; color?: string; d?: number }> = ({ text, sub, color = C.orange, d = 230 }) => (
  <div style={{ width: d, height: d, borderRadius: "50%", background: C.card, border: `6px solid ${color}`, boxShadow: `0 0 0 14px ${color}22, 0 16px 36px rgba(70,50,20,0.22)`,
    display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
    <div style={{ fontFamily: SONG, fontWeight: 900, fontSize: d * 0.24, color: C.text, whiteSpace: "nowrap" }}>{text}</div>
    {sub && <div style={{ fontFamily: SANS, fontSize: d * 0.13, color: C.sub, marginTop: 4, whiteSpace: "nowrap" }}>{sub}</div>}
  </div>
);

/** 头像剪影（没有真实头像时用；颜色按序号轮换，深浅略有不同） */
export const Silhouette: React.FC<{ i: number; size: number }> = ({ i, size }) => {
  const tone = ["#E8D9C2", "#D9E6DD", "#F0D8CC", "#DDE2EA"][i % 4];
  const ink = ["#B98E5A", "#4F8A6A", "#C0664F", "#5E7290"][i % 4];
  const hy = 0.36 + rnd(i) * 0.04;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <rect width={100} height={100} fill={tone} />
      <circle cx={50} cy={hy * 100} r={17} fill={ink} />
      <path d={`M18 100 C18 ${74 - rnd(i + 3) * 6} 34 64 50 64 C66 64 82 ${74 - rnd(i + 5) * 6} 82 100 Z`} fill={ink} />
    </svg>
  );
};
