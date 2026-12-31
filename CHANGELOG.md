# Changelog

## 0.7.2 — 2027-01-01

### Fixed

- **DSH 0.3.0-rc.5 下「收起头部内容」失效（⌘⇧B 后 header 不收起、只剩 36px 暗色渐变）**：
  - 0.3.0-rc.5 的 slot 渲染器给每个 slot 输出套一层 `display:contents` 锚点 div：header 在
    `div[data-slot="conversation.header"]` 里，`[data-conversation-region="chat"]` 在兄弟
    `div[data-slot-factory="conversation.content"]` 里。`conversationHeader()` 改用新的模块级纯函数
    `conversationHeaderFor(chat)`：`chat.closest('[data-phase]')` → `page.querySelector('header[data-window-drag]')`
    （再校验 header 仍在 `[data-slot=main]` 内）；不再用 `chat.parentElement`（rc.5 下它返回 null → 只挂
    `html[data-qa-hide-header]`，`header[data-qa-header-hidden]` 没打上，240ms 动画也没走）。
  - html 级防闪隐藏规则不再用 `div:has(> header[data-window-drag]):has([data-conversation-region=chat]) > header`
    （rc.5 下 0 命中）；改为 `html[data-qa-hide-header] [data-slot=main] [data-slot="conversation.header"] header[data-window-drag]`
    与 `html[data-qa-hide-header] [data-qa-page] header[data-window-drag]` 的后代作用域。
  - 快捷键（桌面 `⌘⇧B` / Web `⌥⌘⇧B`）、`localStorage['dsh-quick-action.hideheader']` 的 `'1'/'0'` 语义、240ms
    height/padding/border/opacity 过渡与隐藏态 36px `[data-qa-page]::after` 渐变遮罩都保持不变。
  - 新增 `tests/controller.test.mjs` 第 48 组：rc.5 锚点 fake DOM 下 `conversationHeaderFor` 能找到 header（旧
    `chat.parentElement` 写法为 null）；断言新选择器存在、旧 `:has` 直系选择器已移除。

### Verified

- `npm run verify` 全绿：check + controller + shell 184 项（含新增 `header collapse slot-anchor tests` 组）。
- rc.5 实机 DOM（会话第 63 任，active phase）注入新声明的对照实测：未隐藏时 `header display=grid / h=76 / chat top=120`；
  加 `data-qa-hide-header` 后新选择器 `matched=1/1`，`header display=none / h=0 / chat top=44`；撤销后恢复
  `grid / 76 / 120`；旧的 `chat.parentElement.querySelector('header')` 为 null，新的 `chat.closest('[data-phase]')`
  路径命中 header。
- 发布/安装状态见 README 与 `docs/diagnosis/2027-01-01-header-fix.md`（安装后需用户手动完全退出重开 DSH 才生效）。

## 0.7.1 — 2026-12-26

### Changed

- DSH 0.3.0-rc.5 compatibility declaration: the running host was read as `0.3.0-rc.5`; `include:quick-action` is active and the client slots `conversation.chat.commandview` (`cmd`), `conversation.composer.dock` (`shell-cmd-hint`) and `conversation.input.overlay` (`shell-cmd-terminal`) all have active occupants.
- `engines.dsh` explicitly adds the `>=0.3.0-rc.5 <0.4.0` clause: `<0.4.0 || >=0.3.0-rc.5 <0.4.0`. The previous range already accepted `0.3.0-rc.5` under DSH's `includePrerelease: true` gate; the explicit clause also makes default-semver consumers (npm/pnpm peer checks) accept rc.5 and records rc.5 support explicitly. The upper bound stays `<0.4.0`; nothing is widened to 0.4.
- Metadata only; no runtime behaviour changes.

## 0.7.0 — 2026-12-23

### Added

- 合并 `dsh-shell-cmd@0.3.20` 的可选 shell 子功能：`/cmd <命令>` 一次性执行并生成终端卡片（退出码 / 超时 / stderr / 展开模态 / 复制）、`/cmd` 裸命令的交互终端（`Enter` 执行、`Ctrl+C` 中断/清空、`Ctrl+Enter` 发送 transcript 并关闭、`Esc` 关闭不发送）、`agent.followup()` 交给模型、开局命令命名会话。整个包仍只有一个 `__ModuleLoader__` id（`dsh-quick-action`）、一个 Host `apply`、一个 `main`（`index.mjs`）。
- 保留原 `/cmd` 历史兼容标识：commandview `cmd`、composer.dock `shell-cmd-hint`、user.text.node key/id `shell-cmd-card`、overlay `shell-cmd-terminal`、userText rule id `shell-cmd-card`、`[[dsh-shell-cmd:message|card|terminal]]` 标记、`/api/cmd-terminal/rpc` 路由与 `dsc-` CSS 前缀。
- 配置迁到 `quick-action` 行：`enabled` / `timeoutMs` / `maxOutputChars` / `nameSession` / `useSessionPolicy`；缺省值与 0.3.20 一致（120000ms、24000 字符、命名开启、`danger-full-access`）。`enabled:false` 只停用 shell 命令与终端路由，不影响 quick-action 其它功能与历史卡片显示；`useSessionPolicy:true` 对一次性命令和交互终端都生效。
- 合并后 client 注入 `locale`，`dsh.client.inject` 合并为 `ui-conversation / ui-commands / locale`；`files`、`scripts`（check/test/verify）、`LICENSE`(MIT) 与包描述 / locale 元数据同步更新；迁移并扩充 shell Host/终端/回归测试。

### Changed

- Host 顶层 `inject` 保持 `[]`：shell 只在 `ctx.inject(['commands','shell','workingDirectory'], ...)` 子作用域安装，`connection` 仍为可选子注入，`agents/sessionTitle/sandboxPolicy` 通过 `ctx.get()` 读取；缺服务时 quick-action 主体仍 active。
- 新包 `cordis.patch.yml` 用 `- id: shell-cmd / disabled: true` 临时/防重地压住仍安装的旧 `dsh-shell-cmd` 行；卸载旧 bundle 后该 target 仅被警告跳过。升级与回滚流程写进 README（恢复 quick-action 0.6.6 + shell-cmd 0.3.20，重新启用旧行，数据格式不变）。
- quick-action 的 `MutationObserver` 忽略 shell 终端/卡片 DOM 子树，避免终端输出触发标签条整轮刷新。

### Fixed

- 模态快捷键门控：新增通用 `hasForeignDialog()`，`window` 全局快捷键兜底与宿主 `shortcut.resolve` 两处都在任意可见 `aria-modal` 对话框 / `<dialog open>` 打开时放行，避免在其它插件或终端/展开模态中触发 `⌘I/⌘J/⌘⇧H/⌘⇧B/⌘M/⌘⇧K` 等 quick-action 快捷键。
- 切换器关闭（Esc / 选中 / 同键）后宿主快捷键服务仍把隐藏的 `aria-modal` 面板当模态，导致后续快捷键全部失效：打开时恢复 `aria-modal=true`、关闭动画后设 `aria-modal=false`，并带 `data-shortcut-modal="quick-action-switcher"` / host `modals` 白名单；现在 Esc 后可再次打开切换器，同一个开关键可切换关闭。
- 修复超时时同时出现 commandview 兜底 `$ cmd` 卡片与带命令原文的 user 卡片（重复卡片）：当超时结果已由 `agent.followup()` 发出 user 消息时不再渲染无 args 的兜底卡片；只有 followup 失败（正文带 `could not be sent to the model`）才保留兜底。

### Verified

- 隔离 web profile（DSH 0.3.0-rc.4）安装 0.7.0 本地 tarball，经真实页面验证：`/cmd` 一次性执行、退出码 `exit 3`、`timeoutMs=1200` 超时、mock LLM followup、卡片复制、长输出展开模态+复制、终端 Enter/Ctrl+C/Ctrl+Enter/Esc、刷新后历史卡片回放（终端不自动重开）、模态快捷键门控、切换器（开/筛选/选择/Esc 后重开/同键关闭）、工作区筛选、权限循环、多个标签切换均通过且无 console/page error；`enabled=false` 时旧历史卡片仍显示、终端路由 404。`npm run verify` 全绿（184 node:test 用例）。
- 详细证据与安装状态见 README 与 `docs/verify/merge-0.7.0/REPORT.md`。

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
