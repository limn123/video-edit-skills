# 口播动效工程模板

这是一条房产话题口播的完整示例工程（小区优缺点点评），去掉了 rough.mp4、音效和 node_modules，可以直接编译。用法见上一级 SKILL.md 第 2 步。

- `src/project.ts`：时长、`MODES`、`FULL_DY_SEG`、`FULL_TITLES`；`faceAt`（0.1s 人脸轨迹 + Catmull-Rom 插值 + 圆环半径跟脸宽 + 第 5 列补光伽马）；`toOld/SEGMAP`（动画写完后又改剪辑时的时间对照，新片从头做设 `[[0, 0]]`）。
- `src/engine/`：Presenter（全屏/圆环、全屏推近、圆环补光只在圆环状态）、缓动、字体（`fonts.ts` 按风格卡登记：SERIF=标题、SANS=标注、NUM=数字）、配色与版面分区。
- `src/bg.tsx`：固定背景，只改 WHIPS、RAIL、railOn。
- `src/fulltitle.tsx`：全屏纸条标题和开场封面；`src/hook.tsx`：开场道具和 PUNCH 推近；`src/teaser.tsx`：前置钩子 + 结尾评论卡；`src/overlay.tsx`：实景标注（湖面圈注示例）。
- `src/scenes/`：上一条的 S1_Good / S2_Fee / S3_Cold，作为写法参考，新视频整组重写。
- 全屏段的字：`combo.tsx`（字幕组合引擎，入场用剪映的名字，35 种 + 普通句用的“浅入”）+ `recipes.ts`（15 种句子组合 + 普通句 `line`），用法见 `../references/字幕组合库.md`。写法样例：`src/scenes/例_胸前字幕组合.tsx`（重点句轻组合、普通句浅入、字全部压在下巴下 50 像素的胸前带、字体按词混用）。`kin.tsx` / `plain.tsx` 是更早的写法（每句“上一句往上退”，看多了显土），只留作参考。
- `project.ts` 的 `ALT`（按句换景别）和 `DRIFT`（慢推慢拉），`Presenter` 已乘上。
- 积木：`kit.tsx`、`parts.tsx`、`parts2.tsx`、`parts3.tsx`、`parts4.tsx`。
- `scripts/sfx_v7.py` + `sfx_baokuan.py`：音效合成（含衣架音阶、木琴、两种消息/印章、闪白、打哆嗦、道闸等），每条复制成新版本再调。`scripts/cues.py`：音效时间表（钩子用新时间、正片用动画时间自动换算），每条重写。
- 准备：
  1. `public/rough.mp4`（2160 宽）
  2. `src/data/face.json`（`face_dense.py` + `face_gain.py` 生成，5 列）
  3. `public/clips/pXX.jpg`（只放本条素材）
  4. `python <skill>/scripts/subset_fonts.py . <字体完整路径…>` 生成 `public/fonts`
  5. 运行 sfx 脚本生成 `public/sfx`
