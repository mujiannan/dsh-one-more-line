# DSH 兼容性表

每测过一个 DSH 版本就在下面加一行。**没测过的版本写「未验证」**，不要推测。

| DSH 版本 | 结果 | 日期 | 备注 |
|---|---|---|---|
| `0.2.2-rc.2`（Web，Windows x64） | 通过（npm 正式安装） | 2026-12-09 | Windows 侧 DSH Web `0.2.2-rc.2`（Node `24.19.0`，pnpm `10.30.1`）以 `dsh plugin --profile web add dsh-one-more-line` 直接从 npm 安装 `0.3.0`（解析 `linguist-js@2.9.2`，零 `EBADENGINE` 报错）：右侧边栏指南页英文标题与副标题零溢出（`306px` 卡片内无省略号）；实测扫描含子模块的多仓库工作区正常渲染英文界面、KPI、30 天堆叠柱、目录变化、高频文件及子模块切换。 |
| `0.2.2-rc.2`（Web，Linux） | 通过（本地 link 验证） | 2026-12-08 | Linux 侧 DSH Web `0.2.2-rc.2`（Node `22.22.3`）+ 本插件 `0.3.0`：右侧边栏注册「One More Line」页面型标签（`@deepseek-ai/dsh-client-ui-sidebar-right`）与指南页入口正常展示，加载 `/api/one-more-line/report` 正常渲染全部图表与表格；`npm test` 9/9 通过，`npm install --engine-strict`（Node 22 + `linguist-js@2.9.2`）零警告通过。 |
| `0.2.2-rc.2`（Desktop） | 未验证 | — | 尚未在 DSH Desktop 实测右侧边栏样式与安装流程。 |
| `< 0.2.2-rc.2` | 未验证 | — | peer 下限当前锚定为 `>= 0.2.2-rc.2`；如需放宽，须先在目标版本实测右侧边栏扩展接口（`ctx.sidebarRightTabs.register` 与 `sidebar.right.pane.tab` 槽位）。 |

## 验收检查项

升级 DSH 或发布新版本时核对以下项目：

1. **安装与依赖解析**：在干净环境以 `dsh plugin --profile web add dsh-one-more-line` 安装，确认 `linguist-js` 正常解析且无 `EBADENGINE` 错误。
2. **入口与挂载**：右侧边栏指南页出现「One More Line」入口及图标；打开后加载对应会话工作区的 git 报告，无控制台报错。
3. **视图与交互**：按日 / 按提交切换、时间范围切换、一级 / 二级目录切换、仓库选择器切换、非 git 目录提示均正常。
4. **缓存与卸载**：缓存在 `$DSH_HOME/one-more-line/` 正常写入与命中；`dsh plugin --profile web remove dsh-one-more-line` 卸载后无残留报错。
