# Changelog

## 0.6.6 — 2026-12-19

### Fixed

- 适配 DSH 0.3.0-rc.3：`ctx.uiSession.sessionStatus` 自 0.3.0 起是独立的 `uiSession.sessionStatus` Cordis 服务，客户端 `inject` 列表补上 `'uiSession.sessionStatus'`，避免 Cordis 拒绝属性读取，恢复会话标签状态（运行中/待交互/完成未读）与订阅。

### Changed

- `package.json` 增加 `engines.dsh: "<0.4.0"`，使版本门禁明确覆盖 DSH 0.3.0-rc.3（同时保留原 node 约束）。

## 0.6.5 — 2026-12-11

### Fixed

- 搜索态的统一：工作区标题行的筛选漏斗与待处理铃铛现在会跟随宿主搜索框展开，作为搜索条尾部动作排在输入框之后、× 之前（不再用旧坐标压住输入文字）；输入框宽度自动让位，命中区、悬停/焦点态与头部一致。
- 搜索有查询词时漏斗不再被 `search-active` 分支移除：筛选入口始终可见，筛选条件、激活点、面板计数与头部共享同一份状态；面板里补了「搜索中」说明。
- 筛选面板挂在 body 上，宿主「搜索外点击收起」监听在 document；面板内点击（搜索框、空白、滚动条）不再把搜索条意外收掉。
- 搜索收起时两枚按钮先在搜索框内被裁掉，等 180ms 过渡结束再回到头部原位置，避免收起动画中落到错误坐标。

### Unchanged

- 搜索匹配逻辑、通知计数/已读状态、侧栏头部原有点击行为、其它插件与宿主均未改。

## 0.6.4 — 2026-12-08

### Fixed

- 工作区标题行的快捷动作按钮（筛选漏斗 `.qa-ws-head-filter`、待处理铃铛 `.qa-attn`）现在会与背景一起被任务详情遮罩模糊。修复方式是给标题行加 `isolation: isolate`，把按钮的 `z-index: 2/3` 收回侧栏局部的 stacking context。
- 此前按钮落在根 stacking context，而 commander 的 `.dshc-board { isolation: isolate }` 会把任务详情遮罩（`z-index: 40`）和详情卡（`z-index: 41`）收在 board 局部 context 里，导致按钮画在遮罩与卡片之上，既不跟随模糊，也会压住卡片边缘。

### Unchanged

- 按钮的点击、悬停和原生 title tooltip 不变；按钮仍在工作区标题行内，绝对定位与 `pointer-events` 未改。
- 宿主菜单（`z-index: 1100/1101`）与插件 body 级浮层（切换器 9999、筛选面板 10010、快速查看 10020、标签编辑器 10030）不受影响，仍在遮罩之上。
- 不改 dsh-commander 的 `.dshc-board { isolation: isolate }`；这是看板收口内部层级的正确做法。
