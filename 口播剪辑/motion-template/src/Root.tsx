import React from "react";
import { Composition } from "remotion";
import { Story } from "./Story";
import { DURATION, FPS } from "./project";
import { H, W } from "./engine/theme";
import { ExTourComp } from "./scenes/例_巡游画布";
import { ExBatch2Comp } from "./scenes/例_第二批积木";
import { ExBatch3Comp } from "./scenes/例_第三批积木";
import { ExBatch4Comp } from "./scenes/例_第四批积木";

export const Root: React.FC = () => (
  <>
    <Composition id="Final" component={Story} durationInFrames={Math.round(DURATION * FPS)} fps={FPS} width={W} height={H} />
    {/* 积木预览：巡游画布 + 定点推近（camera.tsx），不需要 rough.mp4 */}
    <Composition id="Ex-Tour" component={ExTourComp} durationInFrames={12 * 30} fps={30} width={W} height={H} />
    {/* 积木预览：第二批（荧光笔 / 打字错字 / 数字变大 / 星系环绕 / 头像网络 / 会动图标 / 运动模糊 / 转场库 / 手机界面 / 网页滚动 / logo 拼装） */}
    <Composition id="Ex-Batch2" component={ExBatch2Comp} durationInFrames={70 * 30} fps={30} width={W} height={H} />
    {/* 积木预览：第三批（说到词才亮 / 老虎机换词 / 手画线条 / 示意地图 / 溶解和光效转场） */}
    <Composition id="Ex-Batch3" component={ExBatch3Comp} durationInFrames={34 * 30} fps={30} width={W} height={H} />
    {/* 积木预览：第四批（数据条 / 进度环 / 星级 / 折线 / 占比 / 散开再聚拢 / 炸开 / 四面包围 / 撞开 / 缩放换场 / 多句轮换 / 圆形铺满 / 弹性推挤） */}
    <Composition id="Ex-Batch4" component={ExBatch4Comp} durationInFrames={53 * 30} fps={30} width={W} height={H} />
  </>
);
