# Changelog

## 0.6.4 — 2026-12-08

### Fixed

- 工作区标题行的快捷动作按钮（筛选漏斗 `.qa-ws-head-filter`、待处理铃铛 `.qa-attn`）现在会与背景一起被任务详情遮罩模糊。修复方式是给标题行加 `isolation: isolate`，把按钮的 `z-index: 2/3` 收回侧栏局部的 stacking context。
- 此前按钮落在根 stacking context，而 commander 的 `.dshc-board { isolation: isolate }` 会把任务详情遮罩（`z-index: 40`）和详情卡（`z-index: 41`）收在 board 局部 context 里，导致按钮画在遮罩与卡片之上，既不跟随模糊，也会压住卡片边缘。

### Unchanged

- 按钮的点击、悬停和原生 title tooltip 不变；按钮仍在工作区标题行内，绝对定位与 `pointer-events` 未改。
- 宿主菜单（`z-index: 1100/1101`）与插件 body 级浮层（切换器 9999、筛选面板 10010、快速查看 10020、标签编辑器 10030）不受影响，仍在遮罩之上。
- 不改 dsh-commander 的 `.dshc-board { isolation: isolate }`；这是看板收口内部层级的正确做法。
