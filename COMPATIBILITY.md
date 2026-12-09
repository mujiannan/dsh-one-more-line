# DSH 兼容性表

每测过一个 DSH 版本就在下面加一行。**没测过的版本写「未验证」**，不要推测。

| DSH 版本 | 结果 | 日期 | 备注 |
|---|---|---|---|
| `0.2.2-rc.2`（Web） | 通过（本地 link 验证） | 2026-12-08 | DSH Web `0.2.2-rc.2`（Node 22.22.3）+ 本插件 `0.3.0`：右侧边栏注册「One More Line」页面型标签（`@deepseek-ai/dsh-client-ui-sidebar-right`）与指南页入口正常展示，点击打开面板加载 `/api/one-more-line/report` 正常渲染 KPI 条、趋势图、目录与变化表、高频文件、占比趋势与集中度；仓库选择器可发现子模块与工作树；`npm test` 8/8 通过，`npm install --engine-strict`（Node 22 + `linguist-js@2.9.2`）零警告通过。 |
| `0.2.2-rc.2`（Desktop） | 未验证 | — | 尚未在 DSH Desktop 实测右侧边栏样式与安装流程。 |
| `< 0.2.2-rc.2` | 未验证 | — | peer 下限当前锚定为 `>= 0.2.2-rc.2`；如需放宽，须先在目标版本实测右侧边栏扩展接口（`ctx.sidebarRightTabs.register` 与 `sidebar.right.pane.tab` 槽位）。 |

## 验收检查项

升级 DSH 或发布新版本时核对以下项目：

1. **安装与依赖解析**：在干净环境以 `dsh plugin --profile web add dsh-one-more-line` 安装，确认 `linguist-js` 正常解析且无 `EBADENGINE` 错误。
2. **入口与挂载**：右侧边栏指南页出现「One More Line」入口及图标；打开后加载对应会话工作区的 git 报告，无控制台报错。
3. **视图与交互**：按日 / 按提交切换、时间范围切换、一级 / 二级目录切换、仓库选择器切换、非 git 目录提示均正常。
4. **缓存与卸载**：缓存在 `$DSH_HOME/one-more-line/` 正常写入与命中；`dsh plugin --profile web remove dsh-one-more-line` 卸载后无残留报错。
