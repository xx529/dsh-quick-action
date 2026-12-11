# 搜索态筛选/通知图标行为对齐侧栏 — 验证记录

- 任务：task_mxiet30u54d534「改：quick-action 搜索态筛选/通知图标行为对齐侧栏」
- 日期：2026-12-11
- 改动版本：dsh-quick-action 0.6.4 → 0.6.5
- 改动文件：`lib/client.js`、`AGENTS.md`、`CHANGELOG.md`、`package.json`

## 1. 复现与根因

宿主 `WorkspaceBrowser` 在展开搜索时会：

1. 把 `.sectionHeader` 内的 `sectionLabel` / `headerActions` 收起，让 `searchSlot`（`max-width:28px`）在 180ms 内撑满整个 header；
2. 在 `.search` pill 内渲染 `input` 和 `.clearButton`（×）；
3. 在 `document` 上挂一个「搜索外点击收起」监听：搜索展开且 query 为空时，点击 `searchRoot`（即 `.search` pill）之外的任何位置，会 `blur()` 输入框并收起搜索。

插件此前把漏斗（`.qa-ws-head-filter`）和铃铛（`.qa-attn`）用 `position:absolute` 挂在 `.sectionHeader` 上，坐标取自 **收起态** 的 `searchSlot.left`。搜索一展开，pill 变宽、坐标变化，但按钮不会跟着 layout；它们就停在旧坐标上，压在输入框区域里（用户截图与 `01-before-search-overlap.png`）。

另外两个独立问题：

- `workspaceOrganizerContext()` 在 **query 非空** 时返回 `reason:'search-active'`，`hideWorkspaceOrganizer()` 会直接 `remove()` 漏斗。结果：搜索一输入文字，漏斗消失，只有铃铛留下，筛选激活点/条件不可见。
- 筛选面板挂在 `document.body`，而宿主的「搜索外点击收起」监听在 `document`。面板自身只对标签/开关/按钮的 click 做了 `stopPropagation`；点击面板的搜索框、空白或滚动条时，click 冒泡到 `document`，宿主把整个搜索条收起（`07-before-panel-input-closes-search.png`）。

## 2. 改前 / 改后差异清单

| 项目 | 改前（0.6.4） | 改后（0.6.5） |
|---|---|---|
| 搜索展开时两枚图标的位置 | 绝对定位在收起态坐标，压在输入框上；输入框 rect 34–264，漏斗 145–173、铃铛 173–201 | 作为 `.search` pill 的 flex 子项，排在 input 之后、× 之前；input 34–204、漏斗 206–234、铃铛 236–264、× 264–288，互不重叠 |
| 输入文字与图标 | 长 query 会渲染到图标下面 | 输入框自动收窄，文字只在自己的区域内滚动 |
| 漏斗在 query 非空时 | 被 `search-active` 分支移除 | 保留；激活点、title 计数、面板计数与头部同一份 controller 状态 |
| 两侧状态是否共享 | 筛选状态本身共享，但 query 非空时漏斗不可见；铃铛红点共享 | 筛选状态、激活点、面板计数、铃铛红点全部共享；仍是同一个 DOM 节点和同一个 handler，没有第二份状态 |
| 搜索态点漏斗 | 打开同一个筛选面板，但按钮在输入框上；面板输入框/空白点击会让宿主收起搜索 | 打开同一个筛选面板；面板内点击不再收起搜索；面板补「搜索中：视图切换不可用；筛选条件会保留，退出搜索后应用」提示 |
| 搜索态点铃铛 | 同一个 `ctrl.focusAttention()` 跳转；红点同一份 | 同上；按钮在 pill 内，不会被宿主「搜索外点击」误判 |
| 悬停 / 焦点 / 尺寸 | 宿主 `iconButton` class + 插件 class；但被输入框层级/命中区干扰 | 仍是同一套 class；28×28、radius 8、hover 背景、2px focus ring 与头部实测一致（见 §4） |
| 命中区 | 输入框 rect 覆盖按钮中心，真实鼠标点击可能落到 input | `elementFromPoint` 在按钮中心分别命中 filter / qa-attn / clearButton |
| 键盘可达 | 按钮在 header 末尾，搜索态下 Tab 顺序与视觉不一致 | 搜索态 Tab：input → 漏斗 → 铃铛 → ×；焦点环 2px 可见 |
| 搜索收起 | 按钮位置不会跟随 180ms 收起过渡，可能落错位 | 按钮先在 pill 内被裁掉，230ms 后按收起后的 `searchSlot.left` 搬回 header；实测 filter 148–176、bell 176–204、search 208–236 |
| Esc 后状态 | 漏斗若因 query 被移除，激活点不可见 | 搜索收起、query 清空；筛选条件/激活点/title 仍保留，再展开沿用同一状态 |

## 3. 实现要点

- 新增 `workspaceHeader()` / `headerContext()` / `searchExpandedIn()` / `searchPill()` / `layoutHeaderActions(force)`。
- 搜索展开：把两枚按钮 `insertBefore(clearButton)` 进 `.search`，加 `.qa-in-search`（flex 子项，清掉 inline left/top/right）；输入框由宿主 flex 自动让位。
- 搜索收起：按钮先留在 pill 内被 `overflow:hidden` 裁掉，230ms 后强制搬回 header，按 `searchSlot.left - 60 / -32` 重新绝对定位；面板若开着同步重定位。
- `refreshWorkspaceOrganizer()` 在 `search-active` 时不再走 `hideWorkspaceOrganizer()` 的移除分支，而是 `hideWorkspaceOrganizer(true)` 保留 header 入口，只清行装饰/批量；`ensureWsHeaderFilter({header})` + `renderWsHeader()` 继续刷新激活态。
- `wsPanel` 增加一个 click 监听，统一 `stopPropagation`（面板内任何点击都不触发宿主的搜索外点击收起）；已有控制项监听仍负责具体动作。
- 新增 `wsSearchHint` 中英文案，解释搜索态筛选的生效时机。
- 不改搜索匹配逻辑、通知计数/已读逻辑、侧栏头部原有点击行为；不新增第二份筛选/通知状态。

## 4. 验证

### 4.1 真实宿主复现（改前）

- 用户截图（280×101）：搜索条内漏斗/铃铛压在输入区。
- 本机 live v0.6.4 复现：点击搜索后，两枚按钮出现在「搜索会话名称」右侧输入区；输入「任务」后，AX 树中漏斗消失、只剩铃铛；点漏斗能打开筛选面板。
- 宿主源码 + 改前 harness 复现：面板挂在 body，宿主的「搜索外点击收起」监听在 document；点面板搜索框/空白时 click 冒泡到 document，宿主把整个搜索条收起（`07-before-panel-input-closes-search.png`）。
- 本机 live 的铃铛：点击后 `focusAttention()` 跳到下一个待处理会话；红点/标题与头部同一个 `attentionSummary()`。本机从 commander 跳到 dsh-commander 工作区后搜索条收起；宿主源码里导航会切换侧栏工作区上下文，这属于宿主导航行为，不是插件另存状态。

### 4.2 高保真 harness（改后）

`.tmp/search-harness/index.html`：直接加载真实 `lib/client.js`，宿主 DOM/CSS 按 `WorkspaceBrowser.tsx` + `WorkspaceBrowser.module.css` 复刻（含 `sectionHeader` / `searchSlot` / `searchExpanded` / `headerActionsHidden` / 180ms 过渡 / `document` 搜索外点击收起）。`before.html` 加载 `git show HEAD:lib/client.js` 作为改前对照。

自动化断言 14/14 PASS：

1. 搜索展开后两按钮在 pill 内；
2. 输入框不被按钮覆盖；
3. 鼠标命中区是 filter / bell / clear；
4. Tab 顺序 input → filter → bell → clear；
5. 点漏斗打开同一面板且不收起搜索；
6. 点面板搜索框不收起搜索；
7. 筛选后 `data-active=true`、title 2/4、面板计数 2/4；
8. 筛选后搜索仍展开；
9. 点搜索框关闭面板但保留搜索；
10. 点铃铛执行同一跳转（打开 s1）且不收起搜索；
11. 有 query 时漏斗仍常驻；
12. Esc 收起后两按钮回到 header 且不重叠；
13. Esc 后筛选状态/激活点保留；
14. 再次展开沿用同一筛选状态。

悬停/焦点实测（getComputedStyle）：

| 状态 | 搜索态 | 头部态 |
|---|---|---|
| 漏斗 hover 背景 | rgba(255,255,255,0.07) | rgba(255,255,255,0.07) |
| 漏斗 focus ring | 2px solid rgb(91,156,246) | 2px solid rgb(91,156,246) |
| 尺寸 / 圆角 | 28×28 / 8px | 28×28 / 8px |

### 4.3 截图

| 图 | 说明 |
|---|---|
| [01-before-search-overlap.png](01-before-search-overlap.png) | 改前：搜索条内两枚按钮压在输入区 |
| [02-after-header-normal.png](02-after-header-normal.png) | 改后：头部常态（漏斗、铃铛、搜索、视图、新建） |
| [03-after-search-expanded.png](03-after-search-expanded.png) | 改后：搜索展开，两枚按钮在输入框与 × 之间 |
| [04-after-search-panel.png](04-after-search-panel.png) | 改后：搜索态点漏斗打开同一面板，搜索条保持 |
| [05-after-search-filter-active.png](05-after-search-filter-active.png) | 改后：搜索态筛选激活（漏斗蓝点 + 铃铛红点） |
| [06-after-header-filter-active.png](06-after-header-filter-active.png) | 改后：Esc 收起后头部保留同一筛选激活点 |
| [07-before-panel-input-closes-search.png](07-before-panel-input-closes-search.png) | 改前：点面板搜索框，宿主收起搜索条 |
| [08-after-panel-input-keeps-search.png](08-after-panel-input-keeps-search.png) | 改后：点面板搜索框，搜索条保持 |

> 说明：本次未擅自重启/刷新用户正在使用的 DSH 桌面进程；改后截图来自加载真实 `lib/client.js` 的高保真 harness（宿主 DOM/CSS/事件已按源码复刻）。live 安装需按发版流程安装 0.6.5 后重启一次，重启后可按 §5 复查。

## 5. 回归步骤

1. **搜索**：点侧栏搜索 → 输入框展开，漏斗/铃铛出现在输入框右侧、× 左侧；输入「任务」，漏斗不消失；点 × 或 Esc 收起，两个按钮回到「工作区」标题行，位置在搜索图标左侧。
2. **筛选**：头部点漏斗 → 面板打开；选一个标签 → 列表按标签过滤，漏斗出现蓝点，title 显示 `n / total`；再点一次取消。搜索态点漏斗 → 同一面板打开，搜索条不收起；点面板搜索框/空白不收起搜索；选标签后搜索条仍在，漏斗蓝点同步；面板提示「退出搜索后应用到工作区列表」。
3. **通知**：头部点铃铛 → 跳到下一个待处理会话，红点计数与 title 一致；搜索态点铃铛 → 同一跳转、同一红点（同工作区跳转时搜索条保持；跨工作区跳转时宿主切换侧栏上下文，搜索条可能收起，属宿主导航行为）。
4. **Esc**：搜索输入框内按 Esc → 搜索收起、query 清空；筛选激活点和 title 保留；再展开搜索，激活点仍在。
5. **键盘**：搜索态从输入框按 Tab → 漏斗 → 铃铛 → ×；焦点环可见；Enter/Space 可打开面板/跳转。
6. **边界**：插件关闭/侧栏窄到 rail 时漏斗与铃铛按既有逻辑移除；不出现重复按钮或第二份状态。

## 6. 验收逐条

- [x] 搜索态漏斗与头部漏斗是同一个按钮/同一 handler，打开同一个筛选面板；
- [x] 搜索态铃铛与头部铃铛是同一个按钮/同一 handler，执行同一 `focusAttention()` 跳转；
- [x] 筛选条件、激活点、面板计数共享同一份 controller 状态；红点/已读共享同一份 `attentionSummary()`；
- [x] 搜索态两枚按钮不再压在输入文字上，输入框自动让位；
- [x] 鼠标命中区正确（filter / bell / clear），无点击无响应或只触发一半；
- [x] 悬停/焦点/尺寸/间距与头部一致；键盘可到达；
- [x] 点漏斗、点铃铛、点面板内任意位置不意外关闭搜索（面板内点击已阻断宿主 document 监听）；
- [x] 有 query 时漏斗不再消失，筛选状态不丢；
- [x] Esc 收起后不残留错误位置/错误状态；再展开沿用同一筛选；
- [x] 未改搜索匹配逻辑、未改通知计数/已读逻辑、未改侧栏头部原有点击行为、未动其它插件与宿主；
- [x] `node --check lib/client.js` + `node tests/controller.test.mjs` 全绿；
- [x] 改前/改后对照与高保真 harness 14/14 断言见 §4。

## 7. 改动文件

- `/Users/lzx/Documents/GitHub/dsh-quick-action/lib/client.js`
- `/Users/lzx/Documents/GitHub/dsh-quick-action/AGENTS.md`（新增 v0.6.5 搜索态约束）
- `/Users/lzx/Documents/GitHub/dsh-quick-action/CHANGELOG.md`
- `/Users/lzx/Documents/GitHub/dsh-quick-action/package.json`（0.6.5）
- 验证截图：`/Users/lzx/Documents/GitHub/dsh-quick-action/docs/verify/search-header-2026-12-11/`

## 8. 发版与安装（0.6.5）

- tag：`v0.6.5`，指向提交 `75f6104`（`fix(sidebar): align search-state filter and attention actions`）
- Release：https://github.com/xx529/dsh-quick-action/releases/tag/v0.6.5
- 塔包（本机）：`/Users/lzx/Documents/GitHub/dsh-quick-action/dsh-quick-action-0.6.5.tgz`
- sha256：`922139194fca01e10de3ce7433583687a2e8c77c171b6628b936f8750573d3c4`
- 资产回下载校验：`shasum -a 256 -c` OK，且与本地塔包 `cmp` 完全一致；Release 资产 digest 同为上述 sha256
- 安装 profile：`/Users/lzx/.dsh/profiles/desktop`
- 安装 spec：`https://github.com/xx529/dsh-quick-action/releases/download/v0.6.5/dsh-quick-action-0.6.5.tgz`
- 安装结果：`dsh-quick-action 0.6.5`，`application=restart-required`（未重启，用户自行重启）
- 安装位：`/Users/lzx/.dsh/profiles/desktop/node_modules/dsh-quick-action`（真实目录）
- 校验 1（版本）：读取安装位 `package.json` → `0.6.5`
- 校验 2（产物含改动）：安装位 `lib/client.js` SHA-256 = `8ef57d4cd019f28b4e7d9fd7ae975bd5bb5c729590a48975c7734913ca10da28`，与仓库 `lib/client.js`、塔包解包、tag 源码逐字节一致；`grep -c "headerContext\|searchExpandedIn\|qa-in-search\|wsSearchHint"` = 14
- 依赖边界：profile `package.json` 全量 diff 只有 `dsh-quick-action` spec/version 一行；`pnpm-lock.yaml` diff 只涉及 quick-action；33 个 dependency 目录全部存在
- 回滚：`plugin_manager install_bundle` 指向 `github:xx529/dsh-quick-action#v0.6.4` 后重启；本机安装前备份在 `/tmp/dsh-quick-action-before-0.6.5-20261211-115623/`（含 v0.6.4 包、profile package.json、pnpm-lock.yaml）
- 未做：未重启 DSH/Desktop、未动 live 会话数据、未改其它插件版本
