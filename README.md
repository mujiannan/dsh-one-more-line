# dsh-one-more-line

> **One More Line（又亿行）** —— “只是加个按钮。” 嵌在 DeepSeek Harness（DSH）右侧边栏里的代码库规模与结构观测面：用最便宜的行数信号，尽早暴露 vibecoding 下的「变胖」和「倾斜」。

[English](README.en.md) · MIT · 需要 DSH `>= 0.2.2-rc.2`（peer 下限；逐版本实测见 [COMPATIBILITY.md](COMPATIBILITY.md)）

[![CI](https://github.com/mujiannan/dsh-one-more-line/actions/workflows/ci.yml/badge.svg)](https://github.com/mujiannan/dsh-one-more-line/actions/workflows/ci.yml)
[![npm](https://img.shields.io/npm/v/dsh-one-more-line)](https://www.npmjs.com/package/dsh-one-more-line)
[![license](https://img.shields.io/npm/l/dsh-one-more-line)](LICENSE)

---

## 这个插件要解决什么

vibecoding 把迭代速度拉到极致，代价是**架构和代码规模最容易失控**：人没有时间逐行细看；AI 会顺着代码库已有的风格与趋势顺势堆叠，甚至能在一个错误的架构上把功能实现得似是而非。

架构图可能不被遵循，仓库规则可能被 AI 无视，但**规模变化绕不过去**：

- 行数是最容易统计、最简单粗暴、最直观的指标；
- 行数不代表质量，但架构错误、技术路线偏移会**非常快**地造成代码规模膨胀；
- 所以行数的异常增长不该当质量判决，它是**最便宜的早期信号**：先指出「哪里长得不对劲」，人再去看那一小块代码。

落到日常，就是这么几件事：

- 代码总量只涨不跌，删的比例长期接近零；
- 某个模块悄悄吃掉了越来越大的份额（架构倾斜）；
- AI 新建一整套平行目录（`xxx_v2/`、`legacy/`、生成的 SDK），而不是改现有结构；
- 文档、spec、规则文件越长越多，反过来挤占 agent 的上下文。

这些问题用单次快照回答不了，只能靠**持续的时间序列 + 结构分解**看出来。本插件把它做成常驻在 DSH 右侧边栏里的只读面板，把异常增长尽早摆到人眼前。

---

## 为什么值得装

- **用一个最便宜的数字，盯住最贵的错误。** 行数随手可测，而架构走偏最先表现成规模异常；面板不评判代码好坏，只把「哪里长得不对劲」尽早指给你。
- **零配置。** 语言 / 文档 / 配置按扩展名自动分类（数据来自 GitHub Linguist），不维护路径规则、不选文件、不配 glob。
- **跟着工作区走。** 挂在 DSH 官方右侧边栏，自动发现根仓库、子模块、工作树；按日或按提交，7–180 天 / 50–400 提交任意切。
- **只读、只在本地。** 只读本地 git；磁盘上只有一份可随时删的统计缓存（几百 KB），不联网、不上传任何内容，也不写仓库内文件。

名字的由来：vibecoding 里最常见的一句「只是加个按钮」，最后长出来的往往不止一行。

---

## 面板长什么样

挂**官方右侧边栏**（`@deepseek-ai/dsh-client-ui-sidebar-right`）的一个页面型标签，无需额外侧边栏插件：

![One More Line 面板上半部分：KPI、趋势图与悬停读数（以 vitejs/vite 为例）](docs/images/panel.png)

![One More Line 面板下半部分：目录、改动最频繁的文件、占比趋势与集中度（以 vitejs/vite 为例）](docs/images/panel-tables.png)

| 区域 | 内容 |
|---|---|
| KPI 条 | 总行数、较上一数据点涨跌、代码和文档的占比及行数；带点状下划线的缩写可点按查看精确值 |
| 趋势图 | 按提交 / 按日期的堆叠柱，切片是 top 5 语言 + 其他语言 + 文档 / 配置 / 未识别；范围可选 7/30/90/180 天或 50/150/400 个提交 |
| 悬停读数 | 触屏点按固定读数，再点同一点或空白处关闭。也可悬停或聚焦图表逐点查看：堆叠柱给出日期 / 提交（sha、时间、subject）、总行数、较上一数据点的涨跌、构成条和各切片明细（行数 + 占比）；折线图给出各序列当期值。方向键 / Home / End 逐点移动，Esc 关闭；悬停图例可单独点亮某个切片 |
| 目录 | 同一张表给出现状和变化：每个目录的当前行数、占比、主要构成（点按或悬停查看前 8 项和其余合计，窄屏每个目录分两行显示），以及所选期间**期末 − 期初**的行数 Δ 与占比 Δ（一级/二级可切）；期间新出现的目录带「新」角标；未识别后缀单独列出 |
| 改动最频繁的文件 | 所选期间被提交改动次数最多的文件排名（改了几次 / 占期间提交数），不设阈值、不做判断 |
| 漂移 | 占比趋势（文档/配置）、集中度（头部 10 文件占比） |
| 仓库选择器 | 工作区根仓库 / 子模块 / 工作树，按 git common dir 去重 |
| 分类口径 | 扩展名 → 语言 / 文档 / 配置 / 未识别，全部计入；语言数据来自 GitHub Linguist |
| 不做 | 不区分生成物与手写、不区分测试与源码、不做可配置规则、不引图表库 |

---

## 安装与卸载

```bash
dsh plugin --profile web add dsh-one-more-line
```

装完重启（或让宿主重载插件）后，在右侧边栏新建标签页（指南页）即可看到 **One More Line** 入口。

卸载：

```bash
dsh plugin --profile web remove dsh-one-more-line
```

统计缓存存在 `$DSH_HOME/one-more-line/`（只有数字与语言名，不含源码内容，总上限 20 MB），可随时删除，删掉只会让下次打开重新扫描。

---

## 实现要点与开发

| 层 | 做法 |
|---|---|
| Host | `index.js`：`ctx.connection.fetch.register` 提供 `GET /api/one-more-line/report`，读 git、算行数、分类、写磁盘缓存（`$DSH_HOME/one-more-line/`） |
| 分类 | `linguist-js`（GitHub Linguist 的 Node 移植，离线模式）：后缀 → 语言、语言 → type 与官方颜色；冲突后缀使用内置内容启发式 |
| Client | `client.js`：`ctx.sidebarRightTabs.register` + `sidebar.right.pane.tab` keyed 槽位，纯 React + 内联 SVG + 一份随面板渲染的 scoped 样式表（容器、控件、文字走宿主主题 token，明暗自动跟随），无前端构建步骤 |
| 工作区 | Client 从 `useWorkspaces()` 按 `sessionId` 找到当前会话的工作区路径，再向 Host 取报告 |
| 首扫预算 | 冷扫带 5s 预算，超大历史先返回最近的部分结果，缓存已完成的 blob 与提交，刷新接着扫 |
| 缓存 | 每仓库一个 JSON，只存数字与语言名（约 900 文件、3,000 blob 的仓库约 390 KB），总上限 20 MB |

详细的数据口径、缓存结构、仓库发现规则与宿主注册契约见 [docs/DETAIL.md](docs/DETAIL.md)；逐 DSH 版本实测记录见 [COMPATIBILITY.md](COMPATIBILITY.md)。

本地开发与离线测试（需要 Node `>= 18`）：

```bash
npm install
npm test
```

若以 `link:` 方式将本仓库挂入本地 DSH profile 开发，记得先在本仓库目录执行一次依赖安装，让 Host 能从真实路径解析 `linguist-js`。

README 里的两张图由 `npm run capture` 生成（`scripts/capture-panel.mjs`）：脚本在系统临时目录里起一个一次性的 DSH 实例（独立的 `DSH_HOME`，不碰你自己的 profile 和会话），把本仓库以 `link:` 挂进去，克隆 `vitejs/vite` 作示例，用无头 Chrome 打开真实面板并截图。需要 `dsh`（含 pnpm）、`git`、Node `>= 22` 和 Chrome / Chromium（`--chrome <路径>` 或 `CHROME_PATH`）。可选参数：`--repo <url>`、`--depth <n>`、`--width <px>`、`--out <目录>`、`--dark`（改拍暗色主题，输出 `*-dark.png`，用于检查）、`--keep`（保留临时目录便于排查）。

---

## 边界

- **只读**：不改仓库、不写仓库内文件，统计缓存存到插件自己的存储域。
- **不做质量判定**：不复刻 SonarQube 的规则引擎，不算「技术债分」。它量的是**形状**，不是对错。
- **不替代 PR 门禁**：可以作为门禁的数据源，但门禁逻辑属于 CI。
- **文档与配置计入总量**：它们单独成类，不再被丢弃——丢弃会让人误以为漏统计。

---

## License

MIT，见 [LICENSE](LICENSE)。
