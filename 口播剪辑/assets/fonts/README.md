# 字体

| 文件 | 用途 | 来源与许可 | 获取方式 |
| --- | --- | --- | --- |
| `IBMPlexSansSC-SemiBold.otf` | **字幕**（make_subtitles / final_compose 默认） | [IBM Plex](https://github.com/IBM/plex)，SIL OFL 1.1（`OFL-IBM-Plex.txt`） | 首次使用自动下载（清单 `fonts.json`），不进 git |
| `SmileySans-Oblique.ttf` | B-roll 标题（得意黑） | [Smiley Sans](https://github.com/atelier-anchor/smiley-sans)，SIL OFL 1.1 | 随仓库分发 |
| `NotoSansSC-Medium.otf` | B-roll 说明文字 | [Noto CJK](https://github.com/notofonts/noto-cjk)，SIL OFL 1.1 | 随仓库分发 |
| `InterTight-VF.ttf` | B-roll 数字与英文 | [Inter Tight](https://github.com/rsms/inter-tight)，SIL OFL 1.1 | 随仓库分发 |
| `fun/ZCOOLKuaiLe-Regular.ttf` | 站酷快乐体：活泼卡通，标题/标注/数字/字幕都能用 | [googlefonts/zcool-kuaile](https://github.com/googlefonts/zcool-kuaile)，SIL OFL 1.1 | 随仓库分发 |
| `fun/MaShanZheng-Regular.ttf` | 马善政毛笔：只做标题 | [googlefonts/mashanzheng](https://github.com/googlefonts/mashanzheng)，SIL OFL 1.1 | 随仓库分发 |
| `fun/ZhiMangXing-Regular.ttf` | 志莽行书：只做标题 | [googlefonts/zhimangxing](https://github.com/googlefonts/zhimangxing)，SIL OFL 1.1 | 随仓库分发 |
| `fun/LongCang-Regular.ttf` | 龙藏体：手写感，只做标题 | [googlefonts/longcang](https://github.com/googlefonts/longcang)，SIL OFL 1.1 | 随仓库分发 |

三款随仓库分发的字体许可原文见 `OFL-SmileySans-NotoSansSC-InterTight.txt`，`fun/` 下四款见 `fun/OFL.txt`。

每条视频用哪套字体，按 `references/风格与字体.md` 先看片定风格，再用 `scripts/font_samples.py` 出样张挑。

```bash
python scripts/fetch_fonts.py --check     # 哪些字体已就绪
python scripts/fetch_fonts.py --fetch     # 预先下载字幕字体（约 7 MB/个）
python scripts/fetch_fonts.py --install <文件夹或zip>   # 网络不通时手动安装
```

`make_subtitles.py`、`final_compose.py`、`subset_fonts.py` 找不到字体时会自己下载；下载失败会报错退出，不会静默换字体。动效工程里的 `public/fonts/` 是由 `subset_fonts.py` 按实际用字生成的子集，不要拿来当字幕字体。

## 剪映字幕预设常用字体的免费商用替代（字幕组合库用）

剪映字幕预设里最常用的 Aa研宋、造字工房俊雅体、方正粗金陵、华光大标宋、喜鹊古字典体、HelloFont 优其体、知新体，多是剪映内授权或付费字体，不能从剪映缓存拷出来在别的软件里商用。下面这些样子接近、可以免费商用，地址登记在 `fonts.json`，`fetch_fonts.py` / `subset_fonts.py` 用到时自动下载（不随仓库分发）：

| 文件 | 字体 | 替的是 | 许可 |
| --- | --- | --- | --- |
| `NotoSerifSC-VF.ttf` | 思源宋体可变（Bold–Heavy） | Aa研宋、华光大标宋 | SIL OFL 1.1 |
| `ChillJinshuSong-Heavy.otf` | 寒蝉锦书宋 Heavy | 造字工房俊雅体 | SIL OFL 1.1（[ChillJinshuSong](https://github.com/Warren2060/ChillJinshuSong)） |
| `XiangcuiDengcusong.ttf` | 香萃等粗宋 | 方正粗金陵、大标宋 | SIL OFL 1.1（[Xiangcui-Dengcusong](https://github.com/Miiiller/Xiangcui-Dengcusong)） |
| `KingHwaOldSong.ttf` | 京華老宋体 | 喜鹊古字典体、古印宋 | 作者声明免费商用（字体内无许可文本） |
| `YouSheBiaoTiHei.ttf` | 优设标题黑 | 优其体、方正超粗黑 | 优设网免费商用 |
| `ZcoolKuHei.ttf` | 站酷酷黑 | 知新体 | 站酷免费商用；缺“浏”等少数字，缺字回落优设标题黑 |
| `NotoSansSC-VF.ttf` | 思源黑体可变 | 抖音美好体（暂代） | SIL OFL 1.1 |

京華老宋体、优设标题黑、站酷酷黑的“免费商用”由厂商或作者声明，条款可能变，商用前以最新说明为准。这些文件都很大（15–36 MB），动效工程里必须先 `subset_fonts.py` 子集化，直接加载会让 Remotion 取消渲染。抖音美好体本身是 OFL，官方只在“抖音体验设计中心”公众号发布，想用就从官方渠道下载放进本目录，再在 `fonts.ts` 登记。
