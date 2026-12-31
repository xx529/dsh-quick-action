# AGENTS.md — dsh-quick-action 项目手册

> 给后续 AI 代理的入口文档。改代码前先读完本文件；需要宿主 API 依据时读
> `research/native-ui-notes.md`（每条结论都带 `app.asar` 内路径 + 行号证据）。

## 1. 项目定位

DSH（DeepSeek Harness）的 Web 客户端插件，包名/插件 id 均为 `dsh-quick-action`。
当前功能：**会话页顶部**的会话标签条（复刻并改进旧插件 `dsh-session-tabs`）：双行 chip
（工作区名 9px + 标题 13px）、状态字形、⌘⇧[ / ] 与 ⌘I 快捷键、修复"新会话空标签"；
v0.3.0 新增的居中**对话快速切换器**（⌘J）：置顶会话 / 运行中 / 已打开 / 最近使用分组、
标题模糊搜索、↑↓/↵/esc 键盘操作；v0.5.6 新增 **⇧Tab 权限模式循环**
（仅可查看 / 工作区内修改 / 完全权限）；v0.5.10 新增**工作区标签 / 筛选 / 批量开合**
（原生工作区「⋯」菜单「编辑标签」、顶部标签胶囊、筛选面板、行尾胶囊、悬停快速查看）。
v0.5.9 起置顶会话组排最前，并带行内图钉标记。
定位是"快捷操作"合集，后续继续加功能；新增功能沿用同一 host/client 两半身结构。v0.7.0 起并入原 `dsh-shell-cmd` 0.3.20 的可选 `/cmd` shell 命令与交互终端（`/cmd <命令>`、裸 `/cmd`、终端卡片、模型 followup），全包仍只有一个模块 id / 一个 Host apply / 一个 main。

## 2. 目录与职责

| 路径 | 职责 |
|---|---|
| `package.json` | 包声明。`exports["./client"]` 必须指向 `lib/client.js`，否则浏览器半身不会被发布；`dsh.bundle.patch` 指向 `cordis.patch.yml`。 |
| `cordis.patch.yml` | Bundle patch：`insert` 一行 Loader 条目 `id: quick-action`（带 shell 子功能默认 `config`：enabled/timeoutMs/maxOutputChars/nameSession/useSessionPolicy）；并用 `- id: shell-cmd / disabled: true` 覆盖旧 dsh-shell-cmd 行防重复注册（旧包卸载后该 target 会被 warning 跳过）。行 id 保持稳定。 |
| `index.mjs` | 唯一 Host 入口：`name='quick-action'`、`inject=[]`、`apply`。先打日志；`enabled=false` 直接返回；否则 `ctx.inject(['commands','shell','workingDirectory'], scope => installShellCommand(scope, config))`——可选服务缺失不影响 quick-action 主体。 |
| `lib/client.js` | 唯一浏览器半身（~7000 行）：`window.__ModuleLoader__.load({id:'dsh-quick-action', factory})` → `WORDS`、`CSS`、`parse/serialize`、`fuzzyMatch/filterSwitcher`、`createController`、`install`（标签条/切换器/工作区组织器）、`apply(ctx, config)`。顶部 `shellFeature = (function(){...})()` 是原 dsh-shell-cmd client 的隔离作用域（保留 `dsc-` CSS 前缀、旧 slot key/id、userText rule id、`[[dsh-shell-cmd:...]]` 标记），`apply` 末尾调用 `shellFeature.apply(ctx, config)`。 |
| `lib/shell-host.mjs` | 原 dsh-shell-cmd Host（纯函数 + `executeShellCommand` + `installShellCommand(ctx, config)` 与 `normalizeShellConfig`）；不要导出自己的 `apply`/`inject` 或 `name` 插件入口。`inject` 列表已删除，连接路由仍走 `ctx.inject(['connection'], ...)`。 |
| `lib/terminal.mjs` | 交互终端 Host 注册表 + `/api/cmd-terminal/rpc` 精确路由；`createTerminalRegistry` 现在额外读取 deps 里透传的 timeoutMs/maxOutputChars/nameSession/useSessionPolicy。 |
| `locale/{zh,en}.json` | 插件管理器里显示的标题/描述。 |
| `icon.svg` | 插件图标。 |
| `tests/controller.test.mjs` | 无依赖单测（node:assert + 假 window 与假 ctx），覆盖存储解析、状态映射、影子标签晋升、脏数据自愈、循环切换、关闭导航、hasForeignDialog 门控等。 |
| `tests/shell-command.test.mjs` / `tests/shell-terminal.test.mjs` / `tests/shell-regression.test.mjs` | 从 dsh-shell-cmd 0.3.20 迁入的 Host 命令/终端/独立回归测试；断言已改为合并后的单入口（Host `inject=[]`、`installShellCommand`、client id `dsh-quick-action` 等）。 |
| `LICENSE` | MIT；合并进来的 dsh-shell-cmd 代码保留其版权声明（`Copyright (c) 2026 dsh-shell-cmd contributors`）。 |
| `research/native-ui-notes.md` | 原生能力调研（sessionStatus/sessions.list 语义、空白标签根因、slot 清单、快捷键占用、主题 token），含证据；引用结论时优先信它。 |
| `docs/prototype/` | Figma 原型截图（14 张，01–08 标签条；09–14 切换器）。 |
| `docs/verify/` | 实机验证截图（20 张，含标签条迭代与 chrome-tabs 对比）。 |
| `docs/figma/` | 原型归档：标签条 7 张画板的矢量 PDF（`pdf/`）；切换器 6 张画板的规格 + PNG（`README.md` 新增章节）。 |

## 3. 开发与验证命令

```sh
npm run check     # node --check index.mjs lib/client.js lib/shell-host.mjs lib/terminal.mjs
npm test          # node tests/controller.test.mjs && node --test "tests/shell-*.test.mjs"
npm run verify    # check + test（2026-12-23 全绿：184 node:test + controller 断言）
```

安装（当前方式，v0.2.6 起已转为正式 bundle 安装）：
- 走 `plugin_manager install_bundle`，目标 `github:xx529/dsh-quick-action#vX.Y.Z`。
  它会写入 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 与 `dsh.profile.bundles`，
  包内 `cordis.patch.yml` 自带 `quick-action` 的 insert 段。
- **不要再在 profile 的 `cordis.patch.yml` 里手工 `insert: quick-action`**：`insert` 不校验重复 id，
  会变成两条同 id 行（可能双标签条）；bundle 段已覆盖该行。
- 旧的 vendor 克隆 + `node_modules` 软链方案已清理（v0.2.6 起不再需要）。
- 升级：`plugin_manager install_bundle` 换 tag 即可；改完 `lib/client.js` 需重启 Harness 才生效。
- 若 `install_bundle` 报 `connection to github.com timed out after 5000ms`（DSH 进程里的代理对 GitHub 不通，但 shell 去代理直连正常）：用 DSH 自带 pnpm 直连安装，等效且三者一致——
  `cd ~/.dsh/profiles/desktop && env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY node "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies/pnpm/dist/pnpm.mjs" add "github:xx529/dsh-quick-action#vX.Y.Z"`。
  （只在 CI/网络异常时应急；正常仍走 `install_bundle`。）

## 4. 关键约束与坑（改了会坏）

1. **模块注册**：必须走 `window.__ModuleLoader__.load({id: 'dsh-quick-action', factory})`，`id` 严格等于包名；
   `factory` 内 `require('react')`，但组件树全用原生 DOM 手写，React 只作为加载器依赖存在。
2. **inject 的服务**：`['slots','sessions','uiWorkspace','uiSession','uiSession.sessionStatus','workspaces']`；DSH 0.3.0 起
   `ctx.uiSession.sessionStatus` 是独立的 Cordis 子服务，必须把 `'uiSession.sessionStatus'` 写进客户端 `inject`
   （否则 Cordis 拒绝属性读取，插件也不会随状态表卸载/重载）；状态只从
   `ctx.uiSession.sessionStatus`（`running` / `completionUnread` / `pendingInteraction.kind` =
   `approval` / `question` / `plan-review`）与 `ctx.sessions.list`、`ctx.workspaces.list` 读快照，
   用 `subscribe()` 订阅，不要自己轮询。
3. **blank 会话是影子标签**：`startSession()` 会创建**真实持久化 id** 的 blank 会话。blank 绝不写进
   持久化 `ids`，只用内存 `draftId` 渲染一个占位标签；转正（`blank=false`/有标题）时**原地晋升**为正式标签；
   切走即收起。`sync()` 在 `phase==='ready'` 时还会剔除历史脏 blank/归档 id（自愈 localStorage）。
4. **没有官方 tab 插槽**：标签条只能 DOM 注入，但**必须挂在会话页内部**，不要挂到 `#root [data-slot="main"]` 的祖先 column（那个位置全局面板也会显示，正是 v0.3.x 之前的问题）。做法：`#root [data-slot="main"]` 内找 `[data-conversation-region="chat"]`，用 `closest('[data-phase]')` 拿会话页根节点（`kiGsTW_root`），把 host 作为**页面第一个子元素**（标题行 `header[data-window-drag]` 之上）。`markPage(page)` 打 `[data-qa-page]`，并按 phase 设置 `[data-qa-hero]`：`active` 时移除，`hero`/`settling` 时设置（CSS 收起空 header）；同时给页头打 `[data-qa-header-surface]`，让页头背景 = `--qa-surface`，活动标签使用同一变量，形成“标签与标题行连成一体、底部无缝”的视觉。`[data-global-panel]` 或找不到会话页时 `host.hidden = true`，标签条随会话页一起消失。`slot.firstElementChild`（跳过 `display:contents`）仍打 `data-qa-main` 撑高。**React 拥有 children**，会被 reconcile 移除，所以必须 `MutationObserver(document.body, {childList,subtree,attributes,attributeFilter:['hidden','aria-hidden','data-global-panel']})` + 幂等重挂（`host.isConnected` 检查；回调里先判 `!host`，否则初始安装早于 `chrome()` 时会抛 `isConnected of undefined`），不要只 `append` 一次。**状态表达（标题扫光、待处理呼吸灯、未读绿点、workspace/title 颜色）是硬约束，改外观时只动外壳，不要动这些规则。**
5. **快捷键**：用 `window.addEventListener('keydown', ..., false)`（bubble），先判
   `event.defaultPrevented || event.isComposing || keyCode===229`（中文组字不拦截）；⌘⇧[ / ] 切换、
   ⌘I 聚焦输入框（光标落末尾）、⌘⇧J 跳到待处理（⌘J 已让给对话列表）（审批>计划>回答>未读 轮转，候选来自全部会话而非仅标签）、⌘W 关闭当前标签（等同点 ×）、⌘M 切换 dsh-remote 的 IDE/普通模式。**快捷键机制**：⌘I、⌘⇧J、⌘⇧[ / ]、「关闭当前会话标签」与「切换 IDE 模式」通过 `ctx.inject(['shortcuts'])` + `scope.shortcuts.register(...)` 注册（⌘I/⌘⇧J 有默认键、设置面板可见可改键；⌘I 在输入框已聚焦时 resolve 返回 `pass` 放行）；`page.close` 的默认键仍占着 ⌘W，所以 closeTab 注册时不要设默认键（`defaults: {}`），否则注册抛 `Conflicting shortcut defaults`；⌘W 的实际触发靠 window keydown 兜底（page.close 当前未绑定，键能到 DOM），用户也可在设置里给 closeTab 绑 ⌘W。标签栏内 ←/→ 也切换。桌面端未注册键才会到达 DOM，避免硬编码
   ⌘W/⌘B/⌘⌥B/⌘T 等已占用键；宿主有 `ctx.shortcuts.register`，所有命令都走它注册。
   **⌘M 例外**：`quick-action.toggleIde` 桌面默认 `⌘M`——宿主主进程在 `before-input-event` 里对已注册命令 `preventDefault()` + `setIgnoreMenuShortcuts(true)`（防 macOS 菜单「最小化」抢键）再派发 IPC，所以能收到；实现只点 dsh-remote 的稳定标记（开着点 `[data-rw-ide-exit]`，否则点 `[data-rw-ide-toggle]:not([disabled])`），**不按会话区门控**（IDE 模式下焦点常在文件树/编辑器，不在会话区）。Web 浏览器抢不到 ⌘M，默认 `⌥⌘M`。
   **⇧Tab 权限模式循环（v0.5.6）**：`quick-action.cyclePermission` 在宿主注册时用 `defaults: {}`（**刻意不写默认键**）。原因：桌面端主进程 `before-input-event` 会拦截所有已注册默认键，Shift+Tab 一旦写进宿主默认值，斜杠菜单 / 模型选择器 / 权限菜单里的 Shift+Tab 就收不到；宿主 Web 运行时也直接拒绝 Shift+Tab（`bindingIssue` 的 `reserved`/`modifier-required`）。因此默认键由插件自己的 bubble `globalKeydown` 兜底（`LOCAL_PERMISSION_BINDING`），`fallbackBinding('permission')` 用 `permissionBindingFor(row, local)`：catalog 有绑定 → 跟随用户改键；`binding=null && modified=false` → 用插件默认 ⇧Tab；用户显式解绑 → 不响应。循环走 `Session.projections.faceOf('permissions').getSnapshot().currentValue` 读当前值、`Session.command('/permission <preset>')` 写值，选项优先取 `ctx.inject(['remote.permissionPresets'])` 的 `remote.permissionPresets.catalog()`，拿不到时退回 `read-only / workspace-write / danger-full-access`；`auto` 与 `custom` 永不进入循环。**完全权限直接生效**（等同 `/permission danger-full-access`，绕过宿主 GUI 风险确认），320ms 冷却 + `event.repeat` 拦截避免长按跳档。会话级门控（`scoped` + `sessionFocus`），焦点在侧栏/全局页/模态框不响应。
6. **主题 token**：只用 `--dsw-alias-state-{business,success,warn,error,done,idle}-*` 与
   `--dsw-alias-{bg,border,label,interactive}-*`；**没有 `warning`、没有 `danger`**（旧插件写
   `state-warning-primary` 实际一直走 fallback）。顶栏定位用 `--dsh-frame-leading-clearance` 等框架变量。
7. **关闭标签 ≠ 停止会话**；关掉最后一个标签会 `startSession()` 开新草稿。

## 4.1 可选 shell 子功能（v0.7.0 合并）

- 单包约束：只能有一个 `window.__ModuleLoader__.load({id:'dsh-quick-action'})`（不能保留 `dsh-shell-cmd` 的第二份注册）、一个 Host `apply`、一个 `main`。client 里 shell 代码在 `shellFeature` IIFE 中；它照旧 `require('react')` 与（可选）`require('react-dom')`，不要新增 require 其它核心包。
- **兼容键不要改**：`/cmd` 命令名；`conversation.chat.commandview` key `cmd`；`conversation.composer.dock` id `shell-cmd-hint`；`conversation.user.text.node` key/id `shell-cmd-card`；`conversation.input.overlay` id `shell-cmd-terminal`；userText rule id `shell-cmd-card`；`[[dsh-shell-cmd:message]]`、`[[dsh-shell-cmd:card]]`、`[[dsh-shell-cmd:terminal]]`；RPC `POST /api/cmd-terminal/rpc`（client 相对地址 `api/cmd-terminal/rpc`）；CSS 前缀 `dsc-` 也保留。这是旧会话历史回放的基础。
- **可选服务隔离**：Host 顶层 `inject` 必须保持 `[]`。shell 命令注册在 `ctx.inject(['commands','shell','workingDirectory'], scope => ...)` 内；终端路由在子作用域里再 `ctx.inject(['connection'])`；`agents`/`sessionTitle`/`sandboxPolicy` 通过 `ctx.get()` 可选读取。不要把 shell 服务加回顶层 inject，缺服务时整包会 inactive。
- **行配置**：`quick-action` 行 `config`：`enabled`（默认 true，false 不注册命令与路由）、`timeoutMs`（120000）、`maxOutputChars`（24000，/cmd 与终端都生效）、`nameSession`（true）、`useSessionPolicy`（false）。Host 没导出 Config（零运行时依赖、不 import schemastery），所以 client 的 `apply(ctx, config)` 拿不到这些值；UI 不按 Host config 动态 gating（历史卡片显示不依赖 enabled）。`normalizeShellConfig()` 是唯一归一化入口；修改默认值需同步 README/AGENTS/CHANGELOG。
- **权限语义**：`/cmd` 与交互终端默认 `danger-full-access`（人类命令等价终端；绕过 GUI 风险确认，与 0.3.20 一致）。`useSessionPolicy: true` 时 `resolveShellSandboxPolicy` 取 `ctx.sandboxPolicy.resolve({ session })`，一次性命令与终端 `runLine` 都传 `useSessionPolicy`。不要未经用户同意改默认值。
- **模态快捷键门控**：`hasForeignDialog(root?)` 查询可见 `[role=dialog][aria-modal=true]` / `[aria-modal=true]` / `<dialog open>`，忽略 `hidden`/`aria-hidden`/无布局盒节点与 `[data-dsh-quick-action="switcher"]` 内的自有切换器。`globalKeydown`（在 switcherOpen 分支之后）与宿主 `shortcuts.register` 的 `resolve` 包装两处都调用它，统一放行 `⌘I/⌘J/⌘⇧H/⌘⇧B/⌘M/⌘⇧K` 等全部 quick-action 全局快捷键。测试在 `controller.test.mjs` 第 47 组。
- **宿主快捷键模态缓存坑（v0.7.0 修）**：`dsh-client-shortcuts` 用 MutationObserver 缓存 `modalSelector = [role=dialog][aria-modal=true], [data-menu-popup], [role=menu]`，但它不观察 `hidden` 属性，且 quick-action 所有命令注册了 `modals: ['quick-action-switcher']`。因此切换器必须在打开时 `aria-modal=true`、关闭动画结束（timer 内）设 `aria-modal=false`，并带 `data-shortcut-modal="quick-action-switcher"`；否则隐藏后的切换器会被宿主一直当模态，所有快捷键被宿主消费掉（Esc 后快捷键全失效）。不要删这三处。不要用 `modals: []`：那样同一开关 ⌘J 在 Web 上关不掉切换器（宿主先于 resolve 拦截）。
- **MutationObserver 噪声**：quick-action 的 `MutationObserver(document.body, subtree)` 回调里用 `isShellUiMutation(target)` 忽略 `[data-shell-cmd-terminal]`、`[data-shell-cmd-expand]`、`.dsc-card`、`.dsc-user-card` 内的变化，避免终端高频输出触发整轮 refresh。shell 自己的 style 用独立 `style[data-plugin-css="dsh-shell-cmd/card.css"]` 标签，卸载时由 effect 清理。
- **server config 与 UI 偏好**：服务端行为用 Host 行 config；标签/筛选/阅读折叠等 UI 偏好继续 localStorage。不要从 client localStorage 读 Host 配置。
- **测试**：改 shell Host 逻辑同步 `tests/shell-*.test.mjs`；回归脚本曾用 vm 加载工厂并验证 slot/decorator/userText 规则。当前 0.7.0 合并测试全部通过（`npm run verify`）。
- **升级/回滚文档**：README 的「升级」「回滚」两节保留最新流程；新包 patch 对 `shell-cmd` 的 `disabled: true` 是故意长期保留的（防旧包重装重复注册；旧包卸载后仅 warning 跳过）。下线旧包用 `plugin_manager remove_bundle dsh-shell-cmd`；回滚需要重新安装 shell-cmd 0.3.20 + quick-action 0.6.6 并移除 profile 中任何 shell-cmd disable 覆写。数据格式不变。

## 5. 已知问题（别再踩）

- 滚动淡出输入框（阅读收起）：只对 `[data-composer-seat]` 做 `opacity`（**绝不加 transform / will-change**），滚动停下后淡入；**默认开启**（`readModeFrom(stored, suppressed)`：只有 `stored === 'off'` 才算用户显式关闭），`⌘⇧H` 手动开关，开关状态在 `localStorage["dsh-quick-action.readmode"]`。崩溃自保护用 `crashState(hadToken, streak, ageMs)` 计算：只有上次会话 token 的年龄 `<120000ms`（启动后 2 分钟内就结束，`tokenAge()` 解析 `qa-<毫秒>-<随机>`）**且连续两次**（`dsh-quick-action.crash-streak >= 2`）才把 `crashSuppressed` 置为本次运行有效；正常关闭/长会话（token 残留但跑了很久）一律把 streak 清零。**绝不要 `setReadMode(false)`**。历史教训：早期只看 token 是否存在，DSH 退出时 pagehide 不一定触发，streak 被累加到 19，导致阅读收起永远被压制、看起来“默认没开”。压制提示存到 `startupNotice` 并保留 10 秒（render 用 `snap.notice || startupNotice`，否则会被下一次 render 立刻藏掉）。若再出现黑屏，立刻设为 off 并回退。
  **不要再用 `transform`/`opacity` 动 `[data-composer-seat]`**。
- **全局面板不再显示标签条（v0.4.0，取代 v0.2.9 的“取消选中”）**：`ui-layout` 的 `renderSlot("main", {}, { entryKey: panelId ?? "conversation" })` 决定主面板内容；`panelId !== null` 时主面板 `<div class="…mainPanel" data-global-panel>` 带 `[data-global-panel]`，conversation 面板没有。侧栏的插件/插件市场/自动化任务/上下文洞察/能力面板都走这条。因为标签条现在挂在会话页根节点（`[data-phase]`）内部，全局页面没有会话页，标签条随 `conversationPage()` 返回 null 一起隐藏；`render()` 仍用 `stripActive(snap.active, globalPanelOpen())` 兜底（全局页面 active 置 null）。`MutationObserver` 的 `attributeFilter` 含 `data-global-panel`，切换即时隐藏/重挂。**不要改回“只在全局页面取消选中、标签条继续显示”**——验收要求全局面板无标签。
- **待处理卡片与阅读收起的冲突（v0.2.6 已修）**：宿主的审批卡片（`ui-approval`）、回答卡片与计划待审卡片（`ui-user-questions`）都通过 `conversation.composer` 槽注入，DOM 上位于 `[data-composer-seat]` **内部**；整块 seat 淡出会连卡片一起隐藏且 `pointer-events:none` 点不到。隐藏前必须双重判定：`hasPendingCard(seat)`（稳定属性 `[data-approval-key]` / `[data-question-key]` / `[data-plan-review-key]`）或 controller 的 `activePending()`（`uiSession.sessionStatus.get(active).pendingInteraction`）任一为真就 `showComposer()` 并跳过隐藏；`render()` 里也要补一次还原，避免卡片在已隐藏状态下出现。
- 左栏页脚"切回原生视图"开关已按要求删除；`sidebar.footer.action` 在当前侧栏布局下本来也渲染不出来。
- 未实测项：待审批/待回答的角标只有代码与单测覆盖；agent-desktop 只能 AXPress，标签内 × 未实机点验。
- 状态优先级：`approval > plan > answer > running > unread > loading > idle`；`question` 映射为
  `answer`，未知 pending kind 也归 `answer`。

## 6. 代码风格与数据

- vanilla DOM + CSS 字符串（`var CSS = \`...\``），**无运行时依赖**；逻辑集中在 `createController`，
  DOM 只在 `install` 里，保证可单测。
- 文案一律走 `WORDS.zh/en`，语言由 `document.documentElement.lang` 判断，别硬编码字符串。
- 持久化：`localStorage['dsh-quick-action.tabs.v1']`，格式 `{version:1, enabled, ids, active, read, at, closed}`；`read` 是本地「完成未读已读」覆盖列表，只影响本插件 `status()`（`unread -> idle`），不会清宿主 `completionUnread`；运行中/审批/回答/计划待审优先，仍显示原状态。`markAllRead()` 只遍历 `state.ids` 中当前 `unread` 的标签；`pruneRead()` 在 `phase==='ready'` 时剔除已运行/待处理/已打开/已离场的 id，让新一轮异常重新显示未读。
  另外把墓碑单独存到 `localStorage['dsh-quick-action.closed.v1']`（只有 id → 关闭时间）：旧版本插件只会整表覆盖主键、不会碰这个键，所以主键被旧实例写回后，重启时仍能拦住已关闭标签。`at`（id → 加入时间）与 `closed`（id → 关闭时间）是跨实例的 LWW 墓碑：`close()` 立即 `flush()` 写盘，并把关闭时间写成严格大于该 id 加入时间的值；`saveNow()` 每次写盘前先读回 localStorage 并 `mergeStates()`，旧窗口/旧快照整表写回时会带上本实例更新的墓碑，已关闭标签不会被复活；`storage` 事件也走 `mergeStorage()`，且对方把已关闭 id 写回来时会立即写回合并结果。`sync()` 剔除 blank/归档/离场 id 时也写墓碑。`parse()` 对旧格式（无 `at`/`closed`）保持兼容；`ids` 上限 50、墓碑上限 500。**不要把整表覆盖改回来**——这正是「重启后关闭的 session 又变成标签」的根因（2026-11-20 修复）。
  `ids` 去重、上限 50，`validId` 拒绝空/超长/控制字符。设备切换/调试用 `window.__dshQuickAction`
  （`dispose` / `snapshot`）。
- tab 拖动排序（v0.2.11 起；v0.2.12 改为跟随鼠标）：拖动中**不移动 DOM**，只写 inline `transform`：被拖 chip 跟随指针 `translateX(dx + Δscroll)`，其它 chip 按「移除原位置左移 / 目标位置右移」叠加 `translateX(±(宽度+间距))`，靠 `.qa-tab{transition:transform .18s}` 平滑让位；落点用 `pointer contentX` 与各 chip **拖动开始时测得的中心**比较得出 target，松手才把 target 顺序交给 `ctrl.reorder(ids)` 并 `render()` 重排 DOM。回落瞬间先给所有 chip `transition:none`、清 transform，再在下一帧恢复过渡，避免回弹动画。
- 拖动中的 chip **必须不透明**，且 hover/pending 的背景规则必须排除拖动态：`.qa-tab[data-active=false]:not([data-dragging=true]):hover` 与 `.qa-tab[data-pending=true][data-active=false]:not([data-dragging=true])` —— 否则非当前标签拖动时被 `:hover`（6% 透明）覆盖，又出现文字穿透；当前标签不中这条所以看起来是好的（v0.2.19 修）。`background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--qa-page))`（`--qa-page` 是不透明底色）；v0.2.12 曾用 9% 叠在 `transparent` 上，会透出下面 chip 的文字（用户报过）。另加 `0 0 0 1px var(--qa-line)` 描边以在重叠时区分边缘。
- 旧实现备忘（v0.2.11，已废弃）：`pointerdown` 落在 `.qa-tab`（`.qa-close` 与 `data-draft=true` 的影子标签除外），位移 >6px 且竖向 <10px 才进入拖动；拖动中用 `setPointerCapture` + `pointermove` 按各 tab 中点实时 `insertBefore`；松手收集 DOM 顺序交给 controller `reorder(ids)`（必须恰好覆盖全部持久化 id，否则返回 false）再 `render()`。`Esc` 取消（清 DOM 变更用 `lastSignature=''` 强制重排），取消/完成后 `suppressClickUntil` 350ms 拦截紧随的 click，避免拖动误导航。边缘 44px 内 rAF 自动 `scrollLeft`。**不要给 `.qa-tab` 加 transform 来做跟手动画**，只需 `data-dragging` 样式（z-index/背景/阴影）。
- 头部通知区已删除（v0.2.38）：标签条下方不再有 `.qa-notice`，`flashNotice`/`startupNotice`/`noticeEl` 全部移除；隐藏头部、阅读收起、保持唤醒、⌘⇧J 无可跳转等一律不显示文案，只用按钮/图标状态表达。新增功能不要再加提示行。
- 提示文案不许写死键名（v0.2.18）：标签条 `listEl.title` 由 `hintText(words)` 用当前配置生成（`keyLabel(binding, mac)` 格式化；未绑定的命令整段省略；`⌘1–⌘9` 仅在 tab1/tab9 都存在且修饰键相同才折叠成范围），并订阅 `shortcuts.catalog.subscribe(refreshHint)`，在设置里改键后立即刷新。新增命令时提示片段加到 `hintText` 与 WORDS 的 `hint*` 字段，不要在 `WORDS.hint` 里写键名。
- 工作区标题注意力入口（v0.2.45）：在 `[data-slot="sidebar.workspaces"]` 里找 `[class*="sectionHeader"]`，把铃铛按钮**绝对定位**挂到 sectionHeader 上、放在 `[class*="searchSlot"]` 左侧（`left = search.left - header.left - 30`，垂直居中）；**不要插进 headerActions**（它的 `max-width:60px` + overflow 会让第三个图标把原有 icon 挤重叠）。sectionHeader 若为 static 则补 `position:relative`；窗口 resize 时 `schedule()` 重新定位；**铃铛常显**（宽侧栏时一直显示，不因 0 待处理而消失）；按钮尺寸 28x28、与 host `.iconButton` 对齐（top 按 `(header.height-28)/2` 计算，垂直中心与搜索图标一致）；有需要处理时右上角显示 6px 红点（`.qa-attn-dot`，`--dsw-alias-state-error-primary`，带 1.5px 深色描边压边；定位 `top:2px; right:0`，是铃铛图形的右上角，不是按钮正上方——`top:4/right:4` 会看起来压在铃铛顶正中）；铃铛位置在搜索图标左侧、不占 headerActions 布局宽度（v0.2.48）；**注入到侧栏的组件不能使用 `.qa-host` 作用域的 `--qa-*` 变量**（不在该子树里，var() 会失效成透明/继承），hover 背景与颜色必须直接用宿主 token：`var(--dsw-alias-interactive-bg-hover)`、`var(--dsw-alias-label-tertiary)`→hover `label-primary`（v0.2.51）。**铃铛直接复用宿主图标按钮的 class**（`className = sampleButton.className + ' qa-attn'`，**每次 refresh 都补一次**：header 图标可能比插件晚挂载，首次创建时 sample 为空，之后必须再对齐，否则颜色停在继承的 tertiary、hover 时像多一层高亮 v0.2.54），只保留绝对定位与红点，颜色/hover/focus 全部由宿主样式决定——自己写 hover 会多出「图标变亮」的高亮（v0.2.53 定稿）。**不要自己加 `:focus-visible` 描边**：点击后按钮残留焦点会多出一圈高亮；鼠标点击后在 handler 里 `blur()`（`event.detail > 0`），保留键盘焦点态（v0.2.52）；**统计范围是全部会话（list.byId），不是仅标签条里的 rows**（避免只在侧栏存在的会话被漏算）；红点固定红色，分类明细放 title tooltip；宽模式（存在 `[class*="sectionLabel"]`）且 total>0 才显示，否则移除；点击 `ctrl.focusAttention()` 跳下一个。**铃铛计数必须用 `ctrl.status(id)`（不能用原始 `completionUnread`），否则本地已读的完成未读仍会点亮红点。**标题同时给出分类明细。
- 保持唤醒（v0.2.35；v0.2.36 改位置）：**DOM 注入**太阳按钮到 `[data-slot="settings.launcher"]`（头像/设置按钮）之后、同一行内（与 `dsh-mobile-plugin` 相同做法，另加 `outlet.closest('[data-slot="sidebar.settings"]')` 校验；行宽 <120 时退回 `sidebar.footer.action` 行）；`ensureAwakeButton()` 在每次 `refresh()` 调用，React 移除后会被 MutationObserver 补回；按钮点击 `wakeToggle`，状态由 `wakeNotify` 同步 `data-on/title/aria-pressed`。快捷键，快捷键 `quick-action.keepAwake`（桌面 ⌘⇧K / Web ⌥⌘⇧K），实现用 **`navigator.wakeLock.request('screen')`**（不写系统配置；DSH 退出/页面隐藏自动释放）。状态：`wake.on`（已拿到 sentinel）/`wake.wanted`（用户希望开）——系统收回时 on=false 但 wanted 保持，`visibilitychange` 回到 visible 时自动重新申请；`pagehide`/dispose 调 `wakeDisable()`；`prefers-reduced-motion` 无关。调试入口 `window.__dshQuickAction.wake()`。**不要再往 flashNotice/其它函数里塞清理代码**（v0.2.35 期间误把 dispose 清理插进了 `flashNotice`/`toggleReadMode`，导致每次提示都把唤醒释放掉；已修）。
- 标签过多提示（v0.2.42）：`.qa-list` 横向溢出时，`.qa-strip` 上挂 `data-more=right`，显示右侧 76px 渐隐层 `.qa-fade-right`（`linear-gradient(to right, transparent, var(--qa-strip) 72%)`，opacity 过渡），表示右边还有标签；`updateOverflowHint()` 在 render / listEl scroll / ResizeObserver 里更新；v0.2.43 起左右对称：`scrollLeft>1` 显示左渐隐、未到最右显示右渐隐，属性值 `left|right|both`，到两端时对应侧消失。渐隐层 pointer-events:none，不影响标签点击与 spacer 拖拽；标签条已不画横线，渐隐层直接铺满标签条高度。
- 标签外观（v0.4.1 定稿）：`.qa-tab` 高 36、基础 `border-radius:10px`；活动标签覆盖为顶部 10px、底部 0，背景 `var(--qa-surface)`，页头通过 `[data-qa-header-surface]` 使用同一变量；底部用 `.qa-tail` 的 16px **向外翻**圆弧接入页头（`fill:var(--qa-surface)`、不画线、无外框）；首屏/隐藏 header 时活动标签仍保留尾巴（直接接住下方内容），不改成四角卡片。非当前标签透明，hover 背景画在 `::before` 上（`left:0;right:0;top:0;bottom:0;border-radius:10px`，让文字上下各留 4px，不要内缩贴住文本）。`.qa-tab::after` 保留 chip 间 1px 淡竖线（`left:-3.5px;top:10px;height:16px;background:var(--qa-sep)`），仅在相邻标签之间显示；当前/悬浮标签及其后一条线隐藏。
- 会话头部隐藏（v0.2.33；v0.2.39 动画）：切换时 240ms 过渡 `height/padding-top/padding-bottom/border-bottom-width/opacity`。要点：① header 是 border-box，只把 height 设 0 会被 padding 夹住（残留 17px），必须同时收 padding 与 border；② 起始态先 `transition:none` 写好并 `void offsetHeight` 强制 reflow，再挂 easing + rAF 改目标值，否则从 display:none 恢复时会跳变；③ minHeight 动画期间置 0；④ 动画结束收起用 `setHeaderInstant(true)`（元素 attr + html 标记，防切会话闪），展开则清空内联样式回到 CSS。
- 会话头部隐藏（v0.2.33；v0.2.34 防闪；v0.7.2 修 DSH 0.3.0-rc.5 的 slot 锚点）：切换类提示统一走 `flashNotice(text, 2600ms)`，不要直接写 `noticeEl`（否则会一直挂着）。防闪双保险：① 隐藏状态同步到 `<html data-qa-hide-header>`，CSS 用 `html[data-qa-hide-header] [data-slot=main] [data-slot="conversation.header"] header[data-window-drag], html[data-qa-hide-header] [data-qa-page] header[data-window-drag]{display:none!important}` —— 新挂载的 header 在样式计算时就隐藏，不等 16ms 的 refresh；② MutationObserver 回调里同步 `applyHeaderVisibility()` 再 `schedule()`。**DSH 0.3.0-rc.5 起 slot 渲染器给每个 slot 输出套一层 `display:contents` 锚点 div**：`div[data-phase] > div[data-slot="conversation.header"] > header[data-window-drag]`，而 chat 在兄弟 `div[data-slot-factory="conversation.content"]` 里 → **旧 `div:has(> header[data-window-drag]):has([data-conversation-region=chat]) > header[data-window-drag]` 直系选择器 0 命中**，已换成上面的后代选择器（用宿主稳定 slot 属性 + 插件自己打的 `data-qa-page`）。
- 会话头部隐藏（v0.2.33 原始实现；v0.7.2 定位修复）：`⌘⇧B`（web `⌥⌘⇧B`）切换 `dsh-quick-action.hideheader`；`conversationHeader()` 走模块级纯函数 `conversationHeaderFor(chat)`：`chat.closest('[data-phase]')` 拿会话页根，再 `page.querySelector('header[data-window-drag]')`（再校验 header 在 `[data-slot=main]` 内），打 `data-qa-header-hidden`，CSS `header[data-qa-header-hidden]{display:none!important}`；`refresh()` 每次重挂（React 可能重建 header）。**不要退回 `chat.parentElement.querySelector(...)`**：rc.5 里 chat 的父级是 `div[data-slot-factory="conversation.content"]`，里面没有 header；旧写法返回 null → 只挂 html 属性、header 不藏，隐藏态 `::after` 的 36px 渐变反盖在未收起的 header 上 → 用户看到的「暗色块」正是它。`.qa-spacer` 设 `-webkit-app-region:drag`，隐藏 header 后仍可从标签条空白区拖动窗口。注意：会连同会话标题行与视图标签行一起隐藏；若只想藏第二行需另做。
- 快捷键作用域（v0.2.17）：session 级命令（close/next/prevSession/nextSession/tab1..9）只在会话区生效。`sessionRegionFor({modal,host,hasMain,inMain,globalPanel})` 判定：模态框 → false；标签条（host）→ true；无主面板 → true；否则必须在 `#root [data-slot=main]` 子树内且不是全局视图。状态由 `pointerdown`/`focusin`（capture）维护 `sessionFocus`（最近一次交互是否在会话区）；DOM 兜底在 `runSlot` 里门控，宿主派发的命令在 `run(context)` 里用 `sessionNow(context.target)` 门控（注册时 `resolve` 默认把 context 传给 run）。`⌘I`/`⌘⇧H` 不门控。
- 快捷键兜底必须跟随配置（v0.2.16，取代 v0.2.15 的「注册成功就禁用兜底」）：`globalKeydown` 不再硬编码按键，而是遍历槽位，取 `fallbackBindingFor(catalogRow, declared)` —— catalog 有该命令就用它**当前绑定**（`binding=null` 表示用户解绑，旧键失效），catalog 没有（服务不可用/注册失败）才退回插件声明的默认键；再用 `bindingMatches(event, binding, mac)` 做 `code + 精确修饰键` 匹配（mac primary=meta，其它平台=ctrl）后执行。绑定状态从注入 scope 的 `shortcuts.catalog.getSnapshot()`（行字段 `binding`）读；`ctx.shortcuts` 直接访问不到，必须 `shortcutScope = scope` 保存。新增快捷键 = 注册 + 在 `runSlot`/`fallbackSlots` 里加动作，不要另写 keydown 分支。`closeTab` 默认无绑定（page.close 占默认键会冲突），因此默认没有 ⌘W，需要用户在设置里绑。
- ⌘1–⌘9 跳转（v0.2.14）：controller `jumpTo(index)`（1 起算，走 `rows()` 顺序，因此跟随拖动后的排序；越界/非整数返回 false）；在 `ctx.inject(['shortcuts'])` 里循环注册 `quick-action.tab1..9`（桌面 `primary+DigitN`，Web `primary+alt+DigitN`），并在 `globalKeydown` 里保留同一映射的 DOM 兜底（`event.code === 'DigitN'`，`primary` 且无 shift/alt）。宿主已装的其它插件没有占用 Digit 键，注册应成功。
- 标签条分割线（v0.4.1；v0.4.4 补收起态）：页头可见时标签条与页头之间**不画横线**（不要给 `.qa-strip` 加 `border-bottom` 或 `::before` 横线），活动标签与页头同表面色、无缝衔接；页头收起（`html[data-qa-hide-header]` 或 `[data-qa-hero]`）时给 `[data-qa-page]::after` 加 36px 渐变遮罩（`top:44px`）：顶部 1px 用 `--qa-surface` 保留细线，1px 后从 `--dsw-alias-bg-base` 到 transparent 渐隐（`pointer-events:none;z-index:3`）；不要在 `.qa-host` 上加硬 `border-bottom`。chip 之间保留 1px 淡竖线（`.qa-tab::after`），当前/悬浮标签两侧自动隐藏；左右渐隐层铺满标签条高度即可。
- 状态表达（v0.2.30 定稿）：**workspace 行永远原色；任何状态都不加 chip 底色**。标题：`running/loading` 用 `qa-sweep` 扫光（状态色 + label 色高光，2.4s）；`approval/answer/plan` 用 `qa-breathe` 呼吸（opacity .58↔1，2.8s，标题用 `--qa-text` 72% 状态色柔化）；`unread` 特殊：标题用主色 + 600 字重，6px 绿点 `.qa-unread-dot` **绝对定位在标签右上角、关闭按钮左侧**（36px 标签下 `top:7px; right:26px`，固定不变；不要再用 hover 时改 right，否则会看到圆点跳动），仅 `[data-state=unread]` 显示；`idle` 原样。`prefers-reduced-motion` 下全部静态。历史：v0.2.21 横条→22 顶部线→23 整圈描边→24 文本下灯条→25 额外状态词→26 ws+title 扫光→27 仅 title 扫光→29 待处理呼吸、去底色→v0.2.30 未读改右上角绿点。

## 7. Figma 与设计

- 原型在 Figma 文件 `action` 的页面**「Session Tabs 交互原型」**；切换器原型在本地 Figma 文档 `Untitled` 的页面 **「Quick Switcher · 对话切换器」**（fileKey `local:996b5455-bec4-4f33-87a4-dd91aa93cf84`，画板 `01`–`06`，node id 见 `docs/figma/README.md`）；截图在 `docs/prototype/`。
- 归档（标签条 7 张矢量 PDF + 切换器画板尺寸/关键规格/恢复方式）在 `docs/figma/README.md`；改视觉前先对照 `docs/prototype` 与
  `docs/verify`，不要凭空重设计。
- 涉及 Figma 编辑时必须先读 `figma-workbench` skill，并确认目标文档；本仓库任务默认**不动 Figma**。

## 8. 修改后检查清单

1. `npm run verify` 全绿（check + controller + shell command/terminal/regression）；新逻辑补 controller / shell 单测。
2. 刷新 GUI 实测：标签条渲染、切换/关闭/新建、⌘⇧[ ]、⌘I 聚焦、⌘J 打开切换器并搜索/↑↓/↵/esc；截图存 `docs/verify/`。
3. 视觉改动必须真机截图验证（先 `agent-desktop skills get desktop` 再操作；它只支持 AXPress 语义点击）。
4. 确认没有改 profile、没有删除用户数据（关闭/禁用都要可回退）。
5. `⇧Tab` 权限循环（v0.5.6）已实测：在 composer 聚焦状态下连按依次得到「工作区内修改 → 完全权限 → 仅可查看 → 工作区内修改」，且最终恢复原模式。本机 `agent-desktop` 因 `ps: Operation not permitted` 不可用，改用 AppleScript `key code 48 using shift down` + `screencapture`；设置 > 快捷键里的卷标/改键未截图验证。

## 9. 会话快速切换器（v0.3.2）

- 设计：Figma 页面「Quick Switcher · 对话切换器」，6 张画板（打开 / 搜索 / 无结果 / 选择后 / 快捷键配置 / 动效分镜）；规格见 `docs/figma/README.md`。实现前先看 09–14 的 PNG，不要凭空改视觉。
- 入口：`quick-action.openSwitcher`，默认 desktop `⌘J`、web `⌥⌘J`；面板用 flex 垂直居中，`padding:2vh 2vw`、`max-height:72vh`，位置全部按视口比例计算，不写死 top/px；原 `⌘J` 的「跳到待处理」迁移到 `⌘⇧J`；通过 `ctx.inject(['shortcuts'])` 注册，可改键。`fallbackSlots` 第一项是 `switcher`，`globalKeydown` 面板打开时只响应 Esc 与同一个开关键（其它会话快捷键不执行）。
- 数据：`controller.switcherRows(query)`；`置顶会话` = `ctx.workspaces.list.getSnapshot().pinnedSessionIds` 中按宿主顺序（最近置顶在前）的会话，排除 blank / `origin==='subagent'` / `archived` / 重复 id，并从后续三组剔除；置顶状态由 `ctx.workspaces.list.subscribe(sync)` → `changed: schedule` → `refresh()` → `renderSwitcher()` 实时反映。`运行中` = 其余 `list.byId` 中 status 为 `approval/plan/answer/running/unread/loading` 的会话，按 approval > plan > answer > running > unread > loading 排序、同优先级按 `updatedAt` 倒序；`已打开` = `rows()`（标签顺序，含 draft 影子标签）中排除置顶/运行中 id；`最近使用` = 其余会话按 `updatedAt` 倒序，排除 blank / `origin==='subagent'` / `archived` / 置顶 / 运行中 / 已打开。置顶组的每行在**标题之后**带 `.qa-switcher-pin` 图钉（不能只靠分组位置暗示），分组标题不再额外加图标，行首状态点/行高/缩进与普通组共用同一套 `.qa-switcher-row`；行属性 `data-pinned=true` 便于验证。搜索用 `fuzzyMatch` 同时匹配**标题与工作区名**：连续子串优先，其次字符子序列；`positions` / `wsPositions` 分别用于标题与工作区名的 `<mark>` 高亮；过滤不重排。
- DOM：`install` 内懒创建 `.qa-switcher`，`position:fixed` 挂 `document.body`（不在 React 树内，无需 MutationObserver 重挂）；**不能用 `.qa-host` 作用域的 `--qa-*` 变量**，面板样式直接使用 `--dsw-alias-*` token + `color-mix`；`html[data-qa-switcher]` 只负责打开时锁滚动。
- 交互：打开时记录 `document.activeElement` 并在关闭（esc / 遮罩 / esc 键帽）后恢复；点行/↵ 时 `closeSwitcher(false)` 不恢复焦点，直接 `ctrl.open(id)` 并 `refresh()`。输入框 keydown 自己处理 ↑↓/↵/esc/Tab，并判 `isComposing || keyCode===229`；`Tab` 阻止焦点离开面板。
- 状态点：`idle` 用 `visibility:hidden` 保留 6px 占位，只有 `running/loading/approval/answer/plan/unread` 显示彩色点；**不要用 `display:none`**（标题会左右跳动）。
- 滚动：`renderSwitcher` 用数据签名（query + 三组的 id/title/workspace/status/current）判断是否需要重建；签名相同直接返回，不重建、不滚动。重建前保存 `switcherBody.scrollTop` 并在重建后恢复。`applySwitcherSelection(scroll)` 默认不滚动，只有 ↑↓（`moveSwitcher`）和搜索输入（`renderSwitcher(value, true)`）才把选中项滚入视口。**不要恢复以前「每次 render 都滚动到选中行」的行为**，否则鼠标滚动会被后台刷新拉回。
- 结构：`role=dialog` + `aria-modal`，输入框 `role=combobox` + `aria-activedescendant`，列表 `role=listbox`，行 `role=option` + `aria-selected`；空态不是列表项。打开动效：遮罩 120ms、面板 200ms `cubic-bezier(.2,.8,.2,1)`（y+8px、scale .98→1）；关闭 140ms；`prefers-reduced-motion` 只保留 120ms 透明度。
- 坑：面板的 `.qa-switcher-name` 用 `textContent`/`createTextNode` 构建，**不要用 innerHTML 拼标题**；Emoji/代理对的高亮索引按 UTF-16 与 `indexOf` 一致，若以后改 `Array.from` 要同步调整位置。
- 测试：`fuzzyMatch` / `filterSwitcher` / `switcherRows` 在 `tests/controller.test.mjs` 第 20–21 组；`markAllRead` 的「只清完成未读、不碰审批/回答/运行中」在第 2b 组。


## 10. 工作区标签 / 筛选（v0.5.15） / 按标签查看（v0.6.x）

- 设计原型：`docs/prototype/workspace-organizer/`（README 有 B 方案对比、交互规格与 7 张截图）；本功能按 B 标签方案实现，不新增用户自定义分组。
- 数据：`localStorage['dsh-quick-action.workspaces.v1']`，结构 `{version:1, updatedAt, tags{id:{name,color,at}}, tagOrder[], assignment{wid:[tagId]}, assignAt{wid:ms}, removed{wid:ms}, tagRemoved{tagId:ms}}`。只存 workspaceId / tagId，不存 path/title；每工作区最多 3 个标签（`WS_TAG_LIMIT`），颜色支持 `blue/violet/green/amber/gray` 语义色或 `#RRGGBB`（三位 hex 自动展开）。首次运行播种客户/插件/研究/实验/系统；显式空 `tags` 不重新播种。
- 纯逻辑全在 controller 外的 helper（`parseWorkspaceMeta` / `mergeWorkspaceMeta` / `pruneWorkspaceMeta` / `filterWorkspaces` / `batchExpansion` 等），`createController` 只代理状态；不要把这些逻辑搬进 `install`。多窗口按 `tag.at` / `assignAt` LWW；删除工作区写 `removed` 墓碑，删除标签写 `tagRemoved` 墓碑，否则旧窗口的 `saveWorkspaceNow()` 合并会把分配/标签复活。删除标签要同时清理所有 `assignment` 并把受影响工作区的 `assignAt` 提到删除时间。`sync()` 只在 workspaces `phase==='ready'` 且 `items.length>0` 时清理，避免启动瞬间误清空。
- 管理：编辑器支持重命名、删除（确认条 + usage 数 + 清理 assignment）和改色；删除默认种子标签同样允许。`tagUsageCount(meta,id)` 统计工作区数。颜色用原生 `<input type=color>` + hex 输入 + 5 个语义预设；自定义色通过 `paintTag()` 写元素内联 `--qa-ws-tag`，不要只依赖 `data-color`。
- 原生菜单：工作区行由 `@deepseek-ai/dsh-client-ui-workspace` 渲染，菜单由 `@deepseek-ai/dsh-client-ui-context-menu` 的 `ctx.contextMenus` 服务承载；没有 workspace 行级 slot。插件在 `ctx.inject(['contextMenus'])` 里 `register({id:'quick-action.workspace-tags', target:'workspace', order:250})`，顺序落在「在 Finder 中显示」(200) 与「删除工作区」(300) 之间；图标通过 `ctx.slots.inject('contextMenu.icon')` 注册。**不要改成 DOM 增补菜单**；服务不可用时由快速查看 / 行尾 `+N` 提供编辑入口。
- DOM：**不要独立工具条**（v0.5.13 删除 `.qa-ws-bar` 行）。筛选入口是 header 内的漏斗按钮 `[data-qa-ws-filter-entry]`：普通态绝对定位在 searchSlot 左侧（与铃铛同一行，按 search/header 的 rect 计算），搜索展开时搬进搜索框尾部（见下条 v0.6.5）；行尾胶囊 `.qa-ws-tags` 由 `placeWsTagHolder()` 固定为工作区行的**最后一个子元素**（排在原生 `rowActions` 的「⋯ / +」之后，行最右侧），有标签的行由 CSS `:has(> .qa-ws-tags)` 让 `rowActions` 常驻占位、未悬停时 `visibility:hidden`，悬停只切换可见性，**不要再插到 `projectText` 与 `rowActions` 之间**——否则悬停出现按钮时标签会被往左推。筛选面板 / 快速查看 / 编辑器均挂 `document.body`，不用 `.qa-host` 的 `--qa-*` 变量，直接用 `--dsw-alias-*` + `color-mix`。计数与批量开合在筛选面板 footer，不回到行内。**工作区标题行必须保持 `isolation:isolate`（`scopeWsHeaderStacking()`）**：漏斗/铃铛是 header 内的绝对定位按钮，z-index 2/3；宿主 header 不建立 stacking context，而 commander 的 `.dshc-board{isolation:isolate}` 会把任务详情遮罩的 z-index 40/41 收回局部——没有 header 的 isolation，这两个按钮会落到根级、浮在详情遮罩和卡片之上（2026-12-08 实机确认）。不要再把按钮挂到 body，也不要去掉这个 isolation；body 级 portal 面板（z-index 10010+）和宿主菜单（1100/1101）不受影响。
- **搜索态动作对齐（v0.6.5）**：宿主展开搜索时 `.sectionHeader` 被搜索框占满、`sectionLabel` / `headerActions` 收起。漏斗与铃铛不能继续用旧绝对坐标（会压在输入文字上）；`layoutHeaderActions()` 把它们搬进 `[class*="searchSlot"]` 的 `.search` pill 里，排在 input 之后、`clearButton` 之前，并加 `.qa-in-search` 改成普通 flex 子项（输入框自动让位，命中区/悬停/焦点态与头部一致）。搜索收起有 180ms 宽度过渡，按钮先在 pill 内被裁掉，230ms 后再搬回 header 绝对定位。**搜索有 query 时 `workspaceOrganizerContext()` 返回 `search-active`，不能因此移除漏斗**：`refreshWorkspaceOrganizer()` 用 `hideWorkspaceOrganizer(true)` 保留 header 入口，只清行装饰/面板批量；筛选条件、激活点、面板计数仍由同一个 controller 持有，不能另存一份。**筛选面板挂在 body，而宿主在 document 上监听「搜索外点击收起」；面板的 click 必须 `stopPropagation`**（已加），否则点面板搜索框/空白/滚动条会把搜索条意外收掉。搜索匹配结果本身不叠加标签筛选（宿主搜索接管列表），面板里用 `wsSearchHint` 说明「退出搜索后应用」；不要直接删掉搜索态的两枚图标，也不要改成两套状态。
- **按标签查看（v0.6.0，路线 A）**：视图切换在**筛选面板顶部**的「视图」分段控件（`[data-qa-ws-view]`，选项为「宿主默认 / 按标签查看」），不在标题行加图标。复用原生工作区行，只把 `groupSection` 在 `[role=tree]` 内重排、插入 `.qa-tv-head` 组头；**不要自绘行**。开关/折叠存 `localStorage['dsh-quick-action.tagview.v1']`（`{version:1, enabled, collapsed}`），不写进标签数据。
  - 归组：按 `assignment[0]`（首个标签）单归属（用户已接受）；`未标注` 组置底并包含宿主的 `ungrouped` section；空标签组不渲染；筛选后 `visible=0` 的组头隐藏（`hidden`），计数显示 `命中/总数`。
  - 组头：`.qa-tv-head` = 折叠箭头 + **胶囊标签**（`span.qa-ws-tag.qa-tv-tag`，复用行尾 chip 的圆角/内边距/字号/边框/语义色与自定义色，`paintTag` 着色，不要另造 `.qa-tv-dot`）+ 右侧 `.qa-tv-meta`（未读点 + 计数）；`aria-expanded` 表示折叠；点击只改 `collapsed` 并落盘。组顺序 `tagOrder`（新标签追加），**组内顺序跟 `ctx.workspaces.list.items`**（拖拽后的权威顺序），不要用当前 DOM 顺序——视图开启时 DOM 已被重排。
  - 折叠用 `data-qa-tv-hidden` + `[data-qa-tv-hidden]{display:none!important}`；**绝不能用 `hidden`**（`applyWsFiltering` 每轮会把 `hidden` 重置为 false）。批量开合跳过 `[data-qa-tv-hidden]` 里的行。
  - 兼容：只在「按工作区」生效（所有 section 都是 tree 直接子节点）；`treeMode`/单列表/搜索时 `clearTagView` 移除组头并保留开关，回来自动恢复；面板里 tag 按钮禁用 + `wsViewTreeHint`。原生拖拽期间 `wsTagViewDragging` 暂停重排，document `dragend`/`drop` 后恢复。
  - 关闭/暂停时按 `ctx.workspaces.list.items` 顺序恢复 section（`ungrouped` 置底，不在 items 里的 section 保持相对顺序）；不要在搜索/树模式强行恢复（React 会重建）。
  - 行尾 chip：标签视图下隐藏主标签 chip，只留 `+N`（主标签已由组头表达）；`decorateWsRows` 的签名要带标签视图状态，切回时重建。
  - 调试：`window.__dshQuickAction.workspaceOrganizer().tagView`（enabled/supported/applied/collapsed/groups）、`setTagView(true|false)`。顺手修了筛选面板首个标签按钮不挂载的问题（`wsPanelTagButton` 是 detached 节点，必须判 `btn.parentElement !== wsPanelTagsEl`）。
  - 测试：`tests/controller.test.mjs` 的 `tag view plan` / `tag view controller` / `tag view chrome` 三组；DOM 行为（重排、折叠、React 重挂、树/搜索暂停、恢复顺序）用本地 mock 侧栏 harness 验证过，harness 不入库。
- 视图支持：稳定判定在纯函数 `workspaceOrganizerSupport()`，只要求 seat/header/listArea/tree、有 `data-row-key^="workspace:"` 行且非搜索态；**不要再比较 `workspaces.items.length` 与 DOM 组数**。工作区树也启用（mode `workspace-tree`）。单列表没有工作区行、原生搜索接管时收起；筛选状态保留。
- 树过滤：`applyWsFiltering()` 用 `workspaceFilterVisibility(nodes)` 做祖先感知：节点 `{id,parentId,match}`；父组自身不匹配但有匹配后代时仍可见（作为路径），但只显示父行、隐藏父组自己的 session/overflow 行；不匹配且无匹配后代的整棵子树隐藏。匹配节点自己的会话照常显示。**不要**对整个 groupSection 一刀切隐藏父组。宿主折叠的树子节点不渲染，折叠子树无法被过滤展开；这是 v1 限制，需要展开后再筛。
- 点击稳定性：header 漏斗按钮拦截 `pointerdown`/`mousedown`（`stopPropagation` + mousedown `preventDefault`），否则宿主侧栏的焦点/滚动会让导航项在 pointerup 前移到鼠标下，click 落到「插件市场」之类导航项——v0.5.11 实测复现的「点胶囊自动跳」根因就是它。鼠标点击后 `blur()` 按钮；筛选变化时 `captureWsScroll()` 记录 listArea/滚动祖先/scrollTop/Left，`restoreWsScroll()` 在同步和 rAF 各恢复一次。
- 标签 toggle：面板/行尾/快速查看的标签都调 `ctrl.toggleFilterTag(id)`；选中再点取消，多选 OR 取消其中一个。面板标签**不要用 click 或父容器委托**（v0.5.12/13 两次实测面板点击会被宿主点击链/重排吞掉）；用 document 捕获 `pointerdown` 调 `handlePanelTagToggle()`，并 `preventDefault/stopPropagation`；键盘/辅助技术用 document 捕获 `click`（仅 `detail===0`）兜底。行尾/快速查看 chip 也不能再用 `setFilter({tagIds:[id]})`。
- 筛选语义：`tagIds` 之间是 **OR**（任一标签命中即通过），标签组与 `unread` / `running` / `untagged` / `q` 等其它条件之间是 **AND**。`filterWorkspaces()` 里不要恢复成遍历所有 tagIds 全部 `indexOf >= 0`；计数与 header tooltip 直接来自 `filteredWorkspaces().ids`，不要另算。
- 诊断：面板点击后 `wsLastPanelClick` 记录 `{tagId,source,before,after,changed,target,panelOpen,panelConnected}`，同时 `console.debug`；`window.__dshQuickAction.workspaceOrganizer().lastPanelClick` 可直接看。若 `lastPanelClick` 为空，说明 pointerdown 没到面板按钮；若 `changed:true` 但列表不变，问题在过滤/渲染而不是事件。
- 过滤：用 `data-qa-ws-hidden` + `[data-qa-ws-hidden]{display:none!important}` 标记具体节点（section/row/session/overflow），每轮先清后算；不要只靠 `hidden`（宿主 CSS 可能覆盖）。批量开合用 `wsBatchRows()`：只遍历未隐藏且**在 `filteredWorkspaces().ids` 中**的行（树视图祖先行可见但不匹配时不参与），调用原生 `row.click()`（ProjectRow 的 onClick 只切展开态），不要直接改 `aria-expanded` / React 状态。
- MutationObserver 幂等：`refreshWorkspaceOrganizer()` 每轮只做必要变更；文本用 `setText()`、属性用 `attr()` 先比较再写，批量按钮 SVG 只在 `data-icon` 变化时重建，避免 observer 自激。行点击、标签点击、菜单打开、右键、行操作 hover、滚动、筛选都要正确收/开浮层。
- 交互入口：`window.__dshQuickAction.workspaceOrganizer()` 查看 meta/filter/result/visible/batch；`window.__dshQuickAction.openTagEditor('<workspaceId>')` 可直接打开编辑器做人工验证。
- 测试：`tests/controller.test.mjs` 的 `workspace meta parse` / `workspace filter` / `workspace controller` / `workspace merge` / `workspace batch` / `workspace tag management` / `workspace tag controller management` / `workspace organizer support` / `workspace tree filter` / `workspace filter scroll` / `workspace tag toggle` / `workspace organizer chrome` 十二组；改数据/筛选/上限/清理/批量/颜色/删除语义时必须同步补测。
