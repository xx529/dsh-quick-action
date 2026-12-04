# 「按标签查看」分组视图可行性评估

- 评估日期：2026-12-04
- 被测环境：DSH Desktop（打包版 `app.asar`），宿主 `@deepseek-ai/dsh-client-ui-workspace@0.2.2-rc.3`、`@deepseek-ai/dsh-client-ui-sidebar`（同批 `0.2.2-rc.3`）
- 插件：`dsh-quick-action@0.5.12` + 本地提交 `aa09f84`（工作区筛选按钮移到标题行、标签开关；本文按当前工作树描述）
- 第 2 轮（2026-12-04）：按用户批注把入口改到**筛选面板**，并按路线 A 落地为 `dsh-quick-action@0.6.0`（§2.1、§5、§6 已更新）。
- 结论口径：**宿主代码与公开 API 为事实来源；交互效果由原型 + 本地 mock 侧栏 harness 验证；真实侧栏仍需重启后人工点验（原因见 §6.3）**

---

## 0. 结论（TL;DR）

| 问题 | 结论 |
|---|---|
| 能否往原生「分组方式」菜单里注入「按标签查看」？ | **不能**。菜单项是宿主组件里的硬编码数组，`SessionGroupBy` 是封闭联合类型；该区域没有 slot、没有 menu service、`ctx.contextMenus` 也不参与这个菜单（§1）。 |
| 「自绘入口 + 按标签分组渲染」是否可行？ | **可行**，但有两条路线，风险与表达力不同（§2、§4）。 |
| 推荐路线 | **路线 A（保留原生行 + 重排 `groupSection` + 注入组头）做 v1**：约 250–350 行、开发 1–1.5 人日、含验收约 1.5–2 人日，多标签按「首个标签」单归属；**路线 B（完全接管列表自绘行）**留给需要多标签重复展示的 v2（700–1000 行、合计 5–7 人日）。 |
| 原型与落地 | 原型已实现组头、折叠、`未标注`、筛选联动、`+N`（截图 `08–11`）；v0.6.0 已按路线 A 落地，入口在**筛选面板顶部**的「视图：宿主默认 / 按标签查看」（v0.6.2 起文案由「按工作区」改为「宿主默认」，组头标签名改为胶囊）。 |

**一句话**：菜单扩展这条路是死的；自绘入口 + 复用原生行重排是当前性价比最高的活路，代价是多标签工作区只在一个组里出现（按第一个标签归组）。

---

## 1. 「分组方式」菜单由谁渲染？有没有公开扩展点？

### 1.1 渲染者：`@deepseek-ai/dsh-client-ui-workspace`

菜单是 `WorkspaceBrowser.tsx` 内部组件 `ViewOptionsMenu`，不是一个可注册的菜单服务：

- 组件定义与 `items` 数组：
  `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar/dsh/node_modules/@deepseek-ai/dsh-client-ui-workspace/src/client/rows/WorkspaceBrowser.tsx:142-204`
  - 三个分组项硬编码在 `:156-170`：`workspace` / `workspace-tree` / `flat`
  - 选项分发在 `:176-183`：`if (id === 'workspace' || ...) onGroupPick(id)`
  - 渲染用 primitives 的 `Menu`（`:153`，`items` + `selectedIds` + `onSelect` 的纯 props 组件），`portal`、`align="end"`、`dense`
- 分组模式的类型是封闭联合：
  `/Applications/…/dsh-client-ui-workspace/src/client/stores.ts:16-17` → `type SessionGroupBy = 'workspace' | 'workspace-tree' | 'flat'`
- 视图状态存在宿主自己的持久化 store：`/Applications/…/src/client/stores.ts:91` → `persist: 'dsh.workspace.view.v5'`，`setGroupBy` 在 `:93`。插件无法在运行时扩展这个 union，也无法写入这个 store。
- 宿主把视图 store 的写集交给 `UiWorkspaceService` 时**只给了 `pinSessionOrder`**：
  `/Applications/…/dsh-client-ui-workspace/src/client/navigation.ts:192` → `private readonly view: Pick<WorkspaceViewStoreActions, 'pinSessionOrder'>`
  因此 `ctx.uiWorkspace` 没有 `setGroupBy` / `setOrderBy` / `setArchivedFilter`，插件连“程序化切到按工作区”都做不到（直接改 localStorage 里的 `dsh.workspace.view.v5` 也不会同步到已挂载的 store）。

### 1.2 公开扩展点盘点（该区域）

宿主声明的工作区相关插槽只有这些（`@deepseek-ai/dsh-client-ui-workspace/src/client/contract/slots.ts`）：

| 插槽 | 类型 | 位置/用途 | 能否加「分组方式」项 |
|---|---|---|---|
| `sidebar.workspaces` | **single** | 由 `ui-sidebar` 声明：`/Applications/…/dsh-client-ui-sidebar/src/client/index.ts:101`；已被 `ui-workspace` 的 `WorkspaceBrowser` 占据：`/Applications/…/dsh-client-ui-workspace/src/client/index.ts:368` | ❌ single 槽，不能再注册；整体替换等于重写原生列表 |
| `sidebar.workspaces.session.row.action` | list | 会话行 hover 按钮（归档/置顶），`slots.ts:224` | ❌ 只作用于会话行 |
| `sidebar.session.row.leading` / `.trailing` / `.hover` | list | 会话行状态位/尾部图标/悬停卡，`slots.ts:161-175` | ❌ 只作用于会话行 |
| `sidebar.workspaces.session.menu.item` | list | 会话行「⋯」菜单里的自定义项，`slots.ts:205-214` | ❌ 只作用于会话右键菜单 |
| `sidebar.workspaces.directoryFlow` | single | 目录选择流程，`slots.ts:143` | ❌ 与视图无关 |
| `ctx.contextMenus` | service | 工作区行 / 会话行右键菜单；target 家族可被插件扩展（`dsh-client-ui-context-menu/src/client/types.ts:27`、`:128`） | ❌ `ViewOptionsMenu` 根本不走 `contextMenus`，它自己拼 `Menu items` |
| 标题行 DOM | — | `header[class*="sectionHeader"]` 里只有宿主自己的搜索/视图/新建按钮；工作区插件没有 header 级 slot | ❌ 只能 DOM 注入 |

补充证据：

- 宿主侧栏的 section 注入面只有滚动 hook：`SIDEBAR_SECTION_INJECT = { hooks: { sectionScroller } }`（`/Applications/…/dsh-client-ui-sidebar/src/client/index.ts:29-31`），没有 header/actions 注入位。
- `ui-workspace` 的 README 也只列出了会话行插槽和目录流 hole，没有 view-options 扩展点：
  `/Applications/…/dsh-client-ui-workspace/README.md`（“Session row actions”与“The directory-flow hole”两节）。

### 1.3 不能注入的依据（结论）

1. 菜单项是宿主组件内部常量数组，不是 slot/service 的输出；
2. 分组模式是 TS 联合类型 + 宿主私有持久化 store，插件没有写入口；
3. 该区域唯一可写的宿主表面是 DOM（`sectionHeader` 和 `role="tree"` 列表），没有 header/menu 级 slot；
4. `ctx.contextMenus` 是右键菜单服务，`ViewOptionsMenu` 没有调用它，注册新 target 也不会出现在这个下拉里。

**可选但不可取的“绕过”**：监听 portal 出来的菜单 DOM，往里 `append` 一个“按标签查看”项。技术上能点，但存在这些硬伤，不建议：

- React 拥有该菜单的 children，下一次打开/重渲染可能被移除或错位；
- `Menu` 的键盘导航、`selectedIds`、焦点回收都不知道这一项，`role="menuitem"` 语义不完整；
- 点击后原生菜单会 `setOpen(false)`，我们的状态切换只能靠 DOM 事件旁路；
- 宿主升级改 class/structure 就失效，属于“不可维护的补丁”。

---

## 2. 替代入口：在标题行自绘「按标签分组」开关

> 用户提议的“插件接管列表”默认理解为**路线 B（自绘所有行）**。评估后发现可以只接管**顺序与组头**（路线 A）：视觉上同样是“按标签分组”，但行仍由宿主渲染，原生行为零改动。两条路线都在 §4 对比；本节先解决入口。

### 2.1 入口位置

标题行现状（当前工作树）：

- 宿主：`工作区` label（宽模式）、`searchSlot`（搜索）、`headerActions`（视图选项 + 新建）
  `/Applications/…/src/client/rows/WorkspaceBrowser.tsx:1220-1294`
- 插件已注入：铃铛 `ensureAttentionButton()`（搜索左侧 32px，`lib/client.js:3753`）、工作区筛选按钮 `ensureWsHeaderFilter()`（搜索左侧 60px，`lib/client.js:2038`）
- 两者都用 `position:absolute` 挂在 `sectionHeader` 上，不挤占 `headerActions`（其 `max-width:60px` + overflow 会压掉第三个图标）

**第 2 轮已按用户批注改为筛选面板入口**：不加标题行图标，在筛选面板顶部放「视图」分段控件（`宿主默认` / `按标签查看`，`data-qa-ws-view`；最初叫「按工作区」，v0.6.2 改为「宿主默认」），面板保持打开、切换后列表立即重排；树视图下按钮禁用并显示提示。标题行仍是铃铛 + 搜索 + 视图选项 + 新建，不新增绝对定位按钮，也就没有下面的宽度冲突问题。

> 下面是第 1 轮对标题行方案的宽度测算，保留供以后需要“快捷开关”时参考：按钮放筛选按钮左侧 28px（`search.left - 88`），窄侧栏时按 label 右缘回退/隐藏。

### 2.2 方案比较

| 入口方案 | 可发现性 | 布局风险 | 与原生菜单一致性 | 结论 |
|---|---|---|---|---|
| **A. 标题行新图标开关**（推荐） | 高，和铃铛/筛选同排 | 低–中（绝对定位 + 窄侧栏回退） | 中（不是菜单项，是一个开关） | ✅ v1 |
| B. 现有筛选按钮面板里加「视图：平铺 / 按标签」 | 中（需先开面板） | 极低 | 中 | ✅ 窄侧栏的兜底 |
| C. DOM 增补原生菜单项 | 最高（就在原菜单里） | 低（视觉）但 React 冲突高 | 高 | ❌ 不建议 |
| D. 替换 `sidebar.workspaces` 单槽整体自绘 | 高 | 高（重写列表） | 低 | ❌ 敌意且脆弱 |

推荐组合：**A 为主 + B 兜底**（头部图标放不下时，至少筛选面板里还有开关）。

---

## 3. 实现评估（以路线 A 为准）

### 3.1 标签 → 工作区映射

现有标签数据已经够用，不需要新存储：

- `localStorage['dsh-quick-action.workspaces.v1']`：`{ tags, tagOrder, assignment: { workspaceId: [tagId] }, ... }`
  `lib/client.js:24`（key）、`:25`（每工作区最多 3 个标签）、`:544`（`parseWorkspaceMeta`）
- 读取入口：`ctrl.tagList()`（`lib/client.js:1577`）、`ctrl.workspaceTags(id)`（`:1578`）、`ctrl.tagUsage(id)`
- 工作区列表：`ctx.workspaces.list.getSnapshot().items[]`，每项 `{ workspaceId, path, title, sessionIds, ... }`
- DOM 上的工作区 key：`row[data-row-key="workspace:<id>"]`（宿主 `Rows.tsx:298`），插件已有 `workspaceKeyOf(row)` 与 `info.rows`

**归组规则（v1）**：

1. `assignment[wid][0]` = 主标签 → 进该标签组；
2. 没有标签 → `未标注` 组（最后）；
3. 宿主自己的「未分组」section（不属于任何工作区的会话）→ 也放 `未标注` 组末尾；
4. 空标签组不渲染（没有可拖入的落点，展示只会制造噪音）；
5. 组顺序 = `tagOrder`，之后是 `tagOrder` 之外的新标签，最后 `未标注`。

> **取舍**：多标签工作区只出现一次。与插件现有行尾 chip 的语义一致（`decorateWsRows` 只显示 `tags[0]` + `+N`，`lib/client.js:2141-2201`），用户已经习惯“第一个标签是主标签”。如果要“同一工作区在多个标签组各出现一次”，必须走路线 B（克隆原生行不可行，克隆节点没有 React fiber，点击/菜单/状态全失效）。

### 3.2 视图切换与状态保持

- 开关状态持久化：建议新 key `dsh-quick-action.tagview.v1`，`{ version:1, enabled:boolean, collapsed:{ [tagId]:true } }`。
  - **不要**塞进 `workspaces.v1`（标签数据要跨窗口 LWW 合并，视图状态是纯本地 UI，混在一起会让墓碑/合并逻辑变复杂）。
  - 折叠状态按 tagId 存；标签删除后清理孤儿 key。
- 关闭开关时必须**恢复原 section 顺序**：第一次开启时记下 `info.sections` 的数组（宿主顺序），关闭/搜索/切树时按记录顺序 `insertBefore` 回去；记录里已断开的节点跳过，新出现的 section 追加到末尾。
- 状态保持：React 重挂列表后，`refreshWorkspaceOrganizer()` 每轮幂等重放（见 3.5）。
- 与原生 `groupBy` 无关：不改宿主的 `dsh.workspace.view.v5`，也不假装改了；插件只在“按工作区”模式下生效。

### 3.3 与原生命令的兼容

| 原生命令 | 交互结果 | 处理 |
|---|---|---|
| **搜索**（`Mod+K`，搜索会话） | 非空 query 时宿主用 `SearchResults` 替换整个 `role="tree"` 列表（`WorkspaceBrowser.tsx:1355-1356`） | 已有的 `workspaceOrganizerSupport()` 在 `searchActive` 时返回 `'search-active'`（`lib/client.js:839`、`:1805`），整个工作区组织器（含标签视图）收起；清空/Esc 后按保存的开关状态恢复。**不做**“搜索+标签”联合过滤（宿主没暴露查询过滤点）。 |
| **排序**（手动 / 最近更新） | 宿主决定 section 顺序 | 组内保持宿主顺序；组间顺序由标签决定。标签视图不改 `orderBy`，也不重写手动顺序。 |
| **归档筛选**（隐藏/全部/仅归档） | 宿主隐藏 section 或整个工作区 | 组头计数只统计**当前可见** section；所有成员都不可见的标签组隐藏。折叠用我们自己的 class（`display:none!important`），**不要用 `hidden` 属性**——`applyWsFiltering` 的 `setWsHidden(el,false)` 会把 `hidden` 一律设回 `false`（`lib/client.js:1817-1828`），会把折叠组误展开。 |
| **工作区拖拽排序** | 原生拖拽按 `groupSection` 计算落点并写 Host 顺序 | 拖拽期间不要重排 DOM（否则落点错乱）：在 `info.tree` 上监听 `dragstart` 暂停重放、`dragend` 后恢复；或至少在 `dragover` 期间不移动节点。 |
| **原生折叠/展开工作区** | 宿主 `aria-expanded` + 重渲染 session 行 | 不影响组头；组折叠只作用在自己的 section 上。 |
| **新建会话 / 打开会话** | 原生行事件 | 路线 A 完全保留原生行，零改动。 |

### 3.4 与行尾 chip / 筛选面板的关系

- **行尾 chip**：`decorateWsRows` 显示 `tags[0]` + `+N`。在标签视图里组头已经给出 `tags[0]`，建议**隐藏主 chip、只留 `+N`**（原型即如此），避免每行重复标签名；筛选用途不变（点 chip 仍会 AND 过滤）。
- **筛选面板 / 标签胶囊**：照常工作，过滤后：
  - 只渲染有命中成员的组；
  - 组头计数显示 `命中/总数`（如 `3/6`）；
  - 列表底部保留现有“已隐藏 N 个工作区 · 查看全部”；
  - 过滤逻辑本身（`filterWorkspaces` / `applyWsFiltering`）不变，标签视图只是在它之后决定“哪些 section 放哪个组、组头是否可见”。
- **快速查看 / 标签编辑器**：不需要改；标签改名/删除后，`refreshWorkspaceOrganizer` 会重建组头文本与顺序。

### 3.5 DOM 注入与 React 重建风险

**DOM 结构（宿主源码确认）**：

```
[data-sidebar-list-area]                 // WorkspaceBrowser.tsx:1354
  div[role="tree"].list                  // AnimatedRows 渲染的容器
    div.groupSection                     // 直接子节点，key = group.key（:519-526）
      div[role="treeitem"][data-row-key="workspace:<id>"]   // :298
      ...session rows / 子 groupSection（树模式）
    div.groupSection ...
```

- `AnimatedRows` 的 `render()` 直接输出 `<div role={role} className>{children}</div>` + 一个 `.exits` overlay，**不包裹每个 child**；FLIP 只按 `[data-row-key]` 读取/动画元素：
  `…/dsh-web-frontend/dist/assets/index-Ciz7DZxv.js` 中 `AnimatedRows`（压缩名 `pH`）的 `readPositions()` / `render()`。
- 结论：插件插进去的组头是 React 不认识的“额外 child”，React 的增删改只作用于它自己的 fiber 节点；重排 `groupSection` 是在**同一个父节点内移动**，不会跨容器。

**仍存在的风险与缓解**：

| 风险 | 说明 | 缓解 |
|---|---|---|
| React keyed 重排把节点移回去 | 原生拖拽、新增工作区、折叠/展开、搜索退出都可能让 React 按 fiber 顺序插入 | 每轮 `refresh()` 幂等重放；先比较“当前顺序是否已是目标顺序”，是则不动 DOM；MutationObserver 已监听 `childList+subtree`（`lib/client.js:4297-4304`），能捕获 React 的插入 |
| 插入位置错乱 | React 用 `getHostSibling` 找插入点；我们的组头不在 fiber 里，可能让新 section 落到组头之间 | 新 section 下一轮被重新归组；组头不参与 rowKeys，不影响原生行语义 |
| FLIP 动画抖一下 | `AnimatedRows` 在下一次 React update 时按旧位置做动画，可能看到 section 滑动 | 可接受（视觉过渡）；重放前先把目标顺序算好，避免多次移动 |
| 拖拽落点 | 组重排改变 section 屏幕位置，原生拖拽按位置算前后 | 拖拽期间暂停重放，`dragend` 后再归组 |
| 原生重渲染删掉组头 | React 只删自己的 children，通常不会；但整块列表重挂时组头会掉 | `host.isConnected` 检查 + 每轮 `ensure*` 重挂（与现有铃铛/筛选按钮同一套） |
| 树模式嵌套 | 树模式的 `groupSection` 里还嵌套子 `groupSection`，跨层归组会破坏父子结构 | v1 只支持 `!info.treeMode`；检测到树模式就禁用开关（保留开关状态） |
| 单列表无工作区行 | `groupBy === 'flat'` 时没有 `workspace:` 行 | `workspaceOrganizerSupport` 已返回 `no-workspace-rows`；同样禁用开关并提示切回“按工作区” |
| 无障碍 | `role="tree"` 的直接子节点里多出组头 | 组头用 `<button aria-expanded>`，不进入树的 roving tabindex；原生行键盘行为不变 |

### 3.6 与现有三种视图的切换逻辑

| 宿主模式 | DOM 特征 | 标签视图行为 |
|---|---|---|
| 按工作区 | sibling `groupSection`、`data-row-key="workspace:*"` | ✅ 生效 |
| 按工作区树 | `treeMode = true`（嵌套 `groupSection`） | ⏸ 暂停：移除组头、恢复原顺序；开关保留，切回“按工作区”自动恢复 |
| 单列表 | 没有 `workspace:` 行，行是 `session:*` | ⏸ 暂停（同上） |
| 搜索中 | `SearchResults` 替换列表 | ⏸ 暂停（同上） |

入口按钮在这三种暂停态下显示为禁用的图标 + tooltip「先切到“按工作区”」；不隐藏，避免用户以为功能消失。

---

## 4. 两条实现路线对比

| 维度 | **路线 A：复用原生行 + 重排 section**（推荐 v1） | **路线 B：插件接管列表自绘行** |
|---|---|---|
| 做法 | 组头是插件 DOM；原生 `groupSection` 在同一个 `[role=tree]` 里重新排序；折叠用 class 隐藏 | 隐藏原生 `role=tree`，插件渲染自己的工作区行 + 会话行 |
| 原生行行为（状态点、悬停操作、右键菜单、行内 +、重命名、归档、置顶、拖拽） | **全部保留** | 全部要重写，或降级缺失 |
| 多标签工作区 | 只出现一次（首个标签） | 可在多个标签组重复出现（表达力完整） |
| 折叠粒度 | 整个标签组 | 标签组 + 自绘工作区行 |
| 改动量 | ~250–350 行（含 CSS/WORDS/测试） | ~700–1000 行（行渲染、事件、菜单、拖拽、空态、a11y） |
| 风险 | 中：React 重排/拖拽的时序风险，可观测、可回退 | 高：行为分叉，宿主升级后原生能力（新行操作、状态、a11y）持续漂移 |
| 回退 | 关开关 + 恢复顺序，原生零改动 | 关开关后整个自绘列表卸载，但入口/状态逻辑更大 |
| 工期 | 1–1.5 人日 + 0.5 人日验收 | 3–4 人日 + 1 人日验收（另留 1–2 人日缓冲） |
| 适用 | 只要“按标签看到分组”，行内操作照旧 | 必须“多标签重复展示”或完全自定义行 |

> 长期正解仍是**请宿主开放一个 view-options 插槽**（例如 `sidebar.workspaces.viewOptions` 或允许 `SessionGroupBy` 扩展）。在宿主没开放之前，路线 A 是风险可控的过渡；不要把路线 B 当成“更彻底所以更好”——它的成本主要在复刻已有行为，而不是分组本身。

---

## 5. 推荐路线与落地计划

### 5.1 推荐

1. **v1 做路线 A（已落地 v0.6.0）**：筛选面板顶部「视图」分段控件 + 原生 section 重排 + 注入组头，按首个标签归组，`未标注` 兜底，组可折叠。
2. 入口固定在筛选面板里，不占标题行宽度。
3. 多标签重复、独立行渲染不做；等宿主扩展点或真实需求再评估路线 B。

### 5.2 文件清单与改动点

| 文件 | 改动 |
|---|---|
| `lib/client.js` | ① `WORDS.zh/en` 新增 `tagView*` 文案（开关、组头“未标注”、禁用提示）；<br>② `CSS` 新增 `.qa-tv-*`（按钮、组头、组体缩进、折叠 `display:none!important`、禁态）；<br>③ install 闭包新增 `tagViewEnabled` / `tagViewCollapsed` 状态 + `readTagView` / `saveTagView`；<br>④ `ensureTagViewButton(info)`（仿 `ensureWsHeaderFilter`，`:2000-2048`，放在 `refreshWorkspaceOrganizer` 的 `ensureWsHeaderFilter` 调用之后，`:2227`）；<br>⑤ `applyTagView(info)`（在 `applyWsFiltering(info)` 之后调用，`:2232`）：计算 `visibleSections`、按 `ctrl.tagList()` + `workspaceKeyOf` 归组、幂等重排、组头增删/计数/折叠、空组隐藏；<br>⑥ `clearTagView(info)`：移除组头、清折叠/隐藏标记、按快照顺序恢复 section；<br>⑦ `hideWorkspaceOrganizer` / `dispose` 里调用 `clearTagView`；<br>⑧ 拖拽暂停：`info.tree` 上 `dragstart`/`dragend` 开关；<br>⑨ 导出纯函数 `planTagGroups(tags, assignment, workspaceKeys)` 供单测。 |
| `tests/controller.test.mjs` | 新增一组 `tag view plan`：首个标签归组、未标注、空组过滤、tagOrder 外的新标签、组顺序、删除标签后的孤儿折叠状态清理；筛选后 `命中/总数`。 |
| `README.md` | 功能说明、入口位置、限制（仅“按工作区”、首个标签单归属）、截图。 |
| `AGENTS.md` | §10 增补「按标签查看」：数据不变、DOM 重排约束、开关/恢复顺序、禁用条件。 |
| `docs/prototype/workspace-organizer/` | 已更新：`tv=1` 视图、`ct=` 折叠、`08–10` 截图、README §5.5。 |
| `locale/*.json` | 仅在插件管理器文案需要提及时改；功能文案走 `WORDS`。 |
| `package.json` | 只在发版时改版本号；无新依赖。 |

**不改**：`index.mjs`、`cordis.patch.yml`、宿主包、profile。

### 5.3 验收清单（实现后）

1. ✅ `node --check lib/client.js`、`node tests/controller.test.mjs` 全绿（含 `tag view plan` / `tag view controller` / `tag view chrome` 三组新测）。
2. ✅ 开关关闭 = 原生 DOM 顺序完全恢复（mock harness 导出 section 序列对比 + 单测 `tagViewRestoreOrder`）。
3. ✅ 搜索展开/清空、切树、再切回：视图暂停/恢复且开关状态不丢（mock harness）。
4. ✅ 原生拖拽期间暂停重排、`dragend` 后恢复（mock harness 模拟 `dragstart`/`dragend`）。
5. ✅ 筛选 + 折叠组合：筛选不会展开折叠组；空组组头隐藏（mock harness）。
6. ⏳ 真实侧栏截图（`docs/verify/`），覆盖：全量、筛选后、折叠后、搜索中、树/单列表禁用态——需重启后人工补。
7. ⏳ 关掉开关后回归三种原生视图与既有标签 chip/筛选面板——重启后人工回归。

### 5.4 成本

| 路线 | 开发 | 自测/截图 | 风险缓冲 | 合计 |
|---|---|---|---|---|
| A | 1–1.5 人日 | 0.5 人日 | — | **1.5–2 人日** |
| B | 3–4 人日 | 1 人日 | 1–2 人日 | **5–7 人日** |

（宿主若开放 view-options 插槽，A 的入口与菜单项成本可再降，组头/归组逻辑不变。）

---

## 6. 原型与验证

### 6.1 已验证

原型在现有 `docs/prototype/workspace-organizer/index.html` 上增加了「按标签查看」视图（`tv=1`），并已用 Playwright 实操验证：

- 开关切换：`.tag-group` 数量 6 → 0 → 6，`aria-pressed` 同步；
- 组头折叠：`aria-expanded` true → false，组体 `offsetHeight = 0`；
- 筛选：客户 + 有未读 → 只剩 1 组、计数 `3/6`、底部“已隐藏 12 个工作区”；
- 多标签：`LiveShopping`（客户+实验）、`htdot-order-demand-skill`（客户+插件）只在首个标签组出现，行尾 `+1`；
- 未标注：`agent-workspace` 落在最后的「未标注」组。

截图：

- `docs/prototype/workspace-organizer/shots/08-tag-view.png`
- `docs/prototype/workspace-organizer/shots/09-tag-view-collapsed.png`
- `docs/prototype/workspace-organizer/shots/10-tag-view-filtered.png`

### 6.2 实现验证（v0.6.0，mock 侧栏 harness）

原型验证的是设计；路线 A 的 DOM 行为另用本地 mock 侧栏（`[data-slot="sidebar.workspaces"]` + `[role=tree]` + `groupSection` + 假 `ctx`，不入库）加载真实 `lib/client.js` 验证：

- 组头顺序：`HEAD:a → w1,w2 → HEAD:b → w3 → HEAD:未标注 → w4,ungrouped`，计数 `2 / 1 / 2`，a 组有未读点；
- 行尾 chip：w2（a+b）只剩 `+1`，单标签行无 chip；
- 折叠：点击组头后该组 section 带 `data-qa-tv-hidden`（`display:none!important`），再点恢复；折叠状态落盘；
- 筛选：面板点「客户」后 `filter.tagIds=['a']`，组头计数变 `2/2`、`0/1`、`0/2`，空组 `hidden=true`，清除筛选后恢复；
- 关闭视图：section 顺序回到宿主 `items` 顺序（`w1,w2,w3,w4,ungrouped`），组头与折叠标记清零；
- 持久化：`enabled=true` 写入 `dsh-quick-action.tagview.v1`，重新加载页面自动恢复分组；
- React 重挂：清空/替换 `[role=tree]`、重排 section 后，下一次 refresh 自动重建组头并归位（组内顺序跟宿主 `items`，不跟当前 DOM）；
- 树模式：把子 `groupSection` 嵌进父组后自动暂停（组头清除、按钮禁用 + 提示），移除嵌套后自动恢复；
- 搜索态：搜索框非空时组织器整体收起、组头清除，清空后恢复。

仍未覆盖：真实 `AnimatedRows` FLIP 与重排的时序、原生拖拽落点的真实几何、右键菜单/行内操作共存。这些留给重启后的真机验收。

### 6.3 原型未覆盖 / 为什么还要真机验收

- 真实宿主的 `groupSection` 重排（原型是自绘列表；mock harness 覆盖了 DOM 结构，但没有 React fiber/AnimatedRows）；
- 原生拖拽、右键菜单、行内操作的真实共存；
- `AnimatedRows` FLIP 与插件重排的时序。

### 6.4 为什么评估阶段没有在真实侧栏点验（仍成立）

- DSH Web GUI 需要 `dsh web` 打印的带 token URL；直接访问 `http://127.0.0.1:57900/` 返回 `dsh web authentication required`。
- Electron 未开远程调试端口（9222/9223/9333 无响应），`/bin/ps` 在本会话被系统策略拒绝，无法取到启动参数。
- 本机 `agent-desktop` 此前已确认不可用（`ps: Operation not permitted`）。
- 评估阶段没有修改 `lib/client.js`；第 2 轮落地后已安装 v0.6.0，但按要求**不自动重启**，真机效果待重启后验收。

因此本轮用**宿主源码 + 交互原型 + mock 侧栏 harness + 单测**验证可行性与效果；v0.6.0 安装后按 §5.3 在真实侧栏补截图并回归。

---

## 7. 未决问题

1. **多标签语义**：首个标签单归属 vs 多组重复。已按用户确认采用**首个标签单归属**；后者若要做必须路线 B。
2. **空标签组**：v1 不渲染。若希望“空标签也能当拖拽落点”，需要另做拖拽适配（把工作区拖到标签组 = 给该工作区打标签），成本另计。
3. **入口位置**：已按用户要求固定在筛选面板顶部，不再有标题行宽度问题。
4. **宿主升级**：`groupSection`/`[role=tree]`/`data-row-key` 都是未承诺的 DOM 细节；宿主大版本升级需回归（这些 DOM 细节不是公开契约，`research/native-ui-notes.md` 也只记录了实测事实）。
5. **a11y**：组头按钮与 `role="tree"` 的键盘顺序已按“普通 button、不注册 roving tabindex”实现，仍需真机确认 Tab 顺序不打断原生行。

---

## 附：关键证据索引

宿主（均为安装版 `app.asar` 内源码）：

- 菜单组件与硬编码项：`@deepseek-ai/dsh-client-ui-workspace/src/client/rows/WorkspaceBrowser.tsx:142-204`（items `:156-170`，dispatch `:176-183`）
- `SessionGroupBy` 联合与持久化：`src/client/stores.ts:16-17`、`:91`
- 视图写集只暴露 `pinSessionOrder`：`src/client/navigation.ts:192`
- `sidebar.workspaces` 为 single：`@deepseek-ai/dsh-client-ui-sidebar/src/client/index.ts:101`；占据者：`@deepseek-ai/dsh-client-ui-workspace/src/client/index.ts:368`
- 插槽清单：`@deepseek-ai/dsh-client-ui-workspace/src/client/contract/slots.ts:143/161/170/175/205/224`
- `contextMenus` 注册与 target 扩展：`@deepseek-ai/dsh-client-ui-context-menu/src/client/types.ts:27`、`:128`
- 列表结构：`WorkspaceBrowser.tsx:1354-1356`（`data-sidebar-list-area`、搜索替换）、`:519-526`（groupSection）、`Rows.tsx:298`（`data-row-key`）
- `AnimatedRows` 直接渲染 children + 按 `[data-row-key]` 做 FLIP：`@deepseek-ai/dsh-web-frontend/dist/assets/index-Ciz7DZxv.js`（压缩类 `pH` 的 `readPositions` / `render`）

本仓库：

- 标签存储与上限：`lib/client.js:24-25`；解析 `:544`；`tagList`/`workspaceTags` `:1577-1578`
- 支持探测：`lib/client.js:839`（`workspaceOrganizerSupport`）、`:1780-1818`（`workspaceOrganizerContext`）
- 现有行尾 chip：`lib/client.js:2141-2201`
- 刷新入口：`lib/client.js:2220-2237`（`refreshWorkspaceOrganizer`）
- 头部筛选按钮：`lib/client.js:2000-2048`（定位 `-60` 在 `:2038`）
- 铃铛定位：`lib/client.js:3753`（`-32`）
- 观察器：`lib/client.js:4297-4304`
