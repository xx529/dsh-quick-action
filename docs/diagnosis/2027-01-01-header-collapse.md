# 诊断报告：dsh-quick-action「收起头部内容」失效、只剩暗色块

- 日期：2027-01-01
- 任务：`task_mybrf6qz202483`（只诊断，不改代码 / 不装依赖 / 不改 profile）
- 被测仓库：`/Users/lzx/Documents/GitHub/dsh-quick-action`（HEAD `ff5f7c1`，v0.7.1）
- 运行宿主：DeepSeek Harness 桌面版，`@deepseek-ai/dsh-desktop-runtime` **0.3.0-rc.5**
- 复现会话：第 63 任（active phase），深色主题
- 结论：**已定位直接根因，并实机复现；未改任何源码。**

---

## 1. 结论先行

**根因（一句话）**：DSH 0.3.0-rc.5 的 slot 渲染器给每个 slot 的输出套了一层 `display:contents` 的锚点 `div`。会话头部现在在
`<div data-slot="conversation.header">` 这个锚点里，而 `[data-conversation-region="chat"]` 在它的兄弟锚点
`<div data-slot-factory="conversation.content">` 里。插件在
`lib/client.js:6001-6007` 的 `conversationHeader()` 仍然用「chat 的 `parentElement` 里找
`header[data-window-drag]`」；chat 的父级现在是 conversation.content 的锚点，**其中没有 header**，于是返回 `null`。

**为什么只剩暗色块**：`toggleHeader()` 拿不到 header 后走 `setHeaderInstant(next)`，只给
`<html>` 挂了 `data-qa-hide-header`（localStorage 的 `dsh-quick-action.hideheader` 也确实变成了 `1`）。
但该状态本应依靠的两条隐藏规则都不生效：

1. `header[data-qa-header-hidden]{display:none!important}`（`lib/client.js:115`）需要 `setHeaderInstant`
   把属性打到 header 上；header 为 `null` 时根本没打（live 实测 `headerAttr=null`）。
2. 兜底的 html 级防闪选择器（`lib/client.js:116`）
   `html[data-qa-hide-header] [data-slot=main] div:has(> header[data-window-drag]):has([data-conversation-region=chat]) > header[data-window-drag]`
   要求**同一个 div** 既是 header 的直系父级、又包含 chat。在 rc.5 的新 DOM 里没有任何元素满足：
   header 的父级是 `conversation.header` 锚点（不含 chat），页面根 div 含 chat 但 header 已不是它的直接子元素。
   **实机 `querySelectorAll(...)` = 0**（即使手动挂上 `data-qa-hide-header` 属性）。

此时**唯一生效的是隐藏态专用的 `[data-qa-page]::after`**（`lib/client.js:142`）：
`position:absolute; top:44px; height:36px; z-index:3`，平时是「标签条下的 36px 渐变遮罩」。
由于 header 没被藏掉且页头几何一像素没变（host 标签条 44px，header 44→120，chat 120 起），
这 36px 渐变就盖在了 header 的前 36px 上（标题行「第 63 任 · …｜标准模式｜IDE 模式」被压暗/遮住），
下方「对话/群聊/轨迹/上下文/终端」还露着（见截图）。**用户看到的「暗暗的色块」就是这层 `::after` 渐变。**

**结论关键词**：`slot anchor（display:contents 锚点）` / `conversationHeader() 返回 null` /
`div:has(> header[data-window-drag]):has([data-conversation-region=chat]) 选择器 0 命中` /
`只挂 html[data-qa-hide-header]` / `[data-qa-page]::after 36px 渐变遮罩盖住未收起的 76px header`。

---

## 2. 复现步骤（实机）

1. 在 DSH 桌面版 0.3.0-rc.5（本机：`/Applications/DeepSeek Harness.app`，app.asar mtime 2026-12-23 16:52）的会话页打开任一 **active phase** 会话（本轮是「第 63 任 · 2027-01-01」）。
2. 按 **⌘⇧B**（`quick-action.toggleHeader` 的 desktop 默认键；web 是 ⌥⌘⇧B）。
   - 也可以等价地用 `window.dispatchEvent(new KeyboardEvent('keydown',{bubbles:true,cancelable:true,code:'KeyB',key:'B',metaKey:true,shiftKey:true}))`
     走插件自己的 `globalKeydown → runSlot('header') → toggleHeader()`（本轮即用此方式，返回 `defaultPrevented=true`）。
3. 等 0.5s：header **没有收起**，仍是 76px（grid）；会话内容还在 y=120；标题行被 36px 渐变蒙暗 —— 就是反馈里的「暗暗的色块」。
4. 再按一次 ⌘⇧B：属性与 localStorage 复原，画面恢复正常（本轮已实测恢复）。

### 状态 / 几何实测（devtools console 读回）

| 阶段 | `localStorage['dsh-quick-action.hideheader']` | `<html data-qa-hide-header>` | `header[data-qa-header-hidden]` | header 计算样式 | `chat` rect top |
|---|---|---|---|---|---|
| 初始（展开） | `"0"` | 无 | 无 | `display:grid; height:76px` | 120 |
| ⌘⇧B 一次（收起） | `"1"` | `""`（已设置） | **null（没打上）** | `display:grid; height:76px` | 120 |
| 再按一次 | `"0"` | 无 | 无 | `display:grid; height:76px` | 120 |

- 触发后 header 上**没有任何 inline style**（`headerStyle:null`）：因为 `conversationHeader()==null`，
  `toggleHeader()` 第一分支直接 `setHeaderInstant(next)` 返回，240ms 的 height/padding/opacity 过渡完全没进入。
- `[data-qa-page]::after` 计算值（触发后）：`content:""`、`top:44px`、`height:36px`、`z-index:3`、
  `background-image: linear-gradient(... --qa-surface ..., --dsw-alias-bg-base ...)`。
- 像素亮度对比（同一区域 x 300-660 / y 46-80，标题行）：触发前 73.7 → 触发后 66.0（变暗）；恢复后回到 73.7。
- 收起态 `querySelectorAll(旧 html 选择器).length` = **0**；即使手动 `documentElement.setAttribute('data-qa-hide-header','')`，header 仍 `display:grid; height:76`（则排除「只是 flag 没写进去」）。

### 解读

- **状态是生效的**：localStorage 0→1 已写，`<html>` 属性也挂上了；不是状态没持久化，也不是快捷键没触发。
- **旧版能用的前提已被宿主改版破坏**：旧实现写死了「chat 的父级 div 同时包含 header，header 是它的直接子元素」。
  `docs/verify/71-header-hidden.png`（2026-11-12，模拟 harness）与 `AGENTS.md` 的 v0.2.33 / v0.2.34 记录表明这条路径曾经可用。
  本轮机器上只有 rc.5 的 app.asar，没有 rc.3/rc.4 旧宿主产物可对照，
  所以**无法把具体引入版本钉死**（不能断言是 rc.4 还是 rc.5），但可以确定 rc.5 的 DOM 已不满足这两个假设。

---

## 3. 源码地图（本次涉及的实现）

| 位置 | 作用 |
|---|---|
| `lib/client.js:115` | `header[data-qa-header-hidden]{display:none!important}`：元素级隐藏（需要 JS 找到 header 并打属性） |
| `lib/client.js:116` | html 级防闪选择器（`:has(> header[data-window-drag]):has([data-conversation-region=chat]) > header`）；**本轮 0 命中** |
| `lib/client.js:128` | `[data-qa-page][data-qa-hero] header[data-window-drag]{display:none!important}`：hero/settling 用，后代选择器，仍有效 |
| `lib/client.js:142` | 隐藏态/hero 的 36px 渐变遮罩 `[data-qa-page]::after`（本轮「暗暗色块」的来源） |
| `lib/client.js:3691` | `HIDEHEADER_KEY='dsh-quick-action.hideheader'` |
| `lib/client.js:5588` | `refresh()` 每轮调用 `applyHeaderVisibility()` |
| `lib/client.js:5595-5601` | `conversationPage()`：`chat.closest('[data-phase]')`，另一条仍能工作的定位路径 |
| `lib/client.js:5603-5608` | `markPage()`：给 page 打 `data-qa-page` / `data-qa-hero`，`page.querySelector('header[data-window-drag]')` 给 header 打 `data-qa-header-surface`（后代查询，仍有效） |
| `lib/client.js:6000` | `headerHidden()`：读 localStorage `=== '1'` |
| `lib/client.js:6001-6007` | **`conversationHeader()` 是根因点**：`chat.parentElement` 里 `querySelector('header[data-window-drag]')` → rc.5 下返回 `null` |
| `lib/client.js:6008-6013` | `applyHeaderVisibility()`：header 为 null 直接 return，永不打 `data-qa-header-hidden` |
| `lib/client.js:6014-6021` | `syncHeaderFlag()`：只负责 html 属性 + applyHeaderVisibility |
| `lib/client.js:6029-6040` | `setHeaderInstant(hidden)`：html 属性 + header 属性（header 为 null 时只做前半） |
| `lib/client.js:6042-6096` | `toggleHeader()`：`header==null` 时直接 `setHeaderInstant(next); return;`，跳过 240ms height/padding/opacity 动画与计时器 |
| `lib/client.js:6713` | 安装时 `setHeaderInstant(headerHidden())`（启动即隐藏的路径同样会失败，见影响范围） |
| `lib/client.js:7016-7026` | 快捷键注册：`quick-action.toggleHeader`，desktop `⌘⇧B` / web `⌥⌘⇧B`，`run: toggleHeader()` |

### 触发与持久化（回答「怎么触发、是否持久化」）

- **触发**：只有一个入口——快捷键 `quick-action.toggleHeader`（`ctx.shortcuts` 注册，`window` 的 `globalKeydown` 兜底；
  `lib/client.js:6648` 的 `runSlot('header')`，入口在 `:6683` 的 `globalKeydown`）。**没有**可点的按钮 / 菜单入口。
  desktop 默认 `⌘⇧B`（`primary+shift` + `KeyB`）；web 默认 `⌥⌘⇧B`。
- **持久化**：`localStorage['dsh-quick-action.hideheader']`，值 `'1'`/`'0'`
  （写：`toggleHeader()` 内 `localStorage.setItem(HIDEHEADER_KEY, next ? '1' : '0')`）。
  不是宿主 config/profile，是纯前端本地偏好；安装时 `setHeaderInstant(headerHidden())` 会按它恢复。

### 「收起后本应隐藏哪些头部区域、保留什么」

- **应隐藏**：整个 `<header data-window-drag>` —— 即宿主会话头和视图标签行：
  - 标题行：`第 63 任 · 2027-01-01`、`标准模式`、`IDE 模式`、右侧图标簇；
  - 视图标签行：`对话 / 群聊 / 轨迹 / 上下文 / 终端 / …`。
  （当前宿主渲染：`ConversationHeader.tsx:18` 单个 `<header data-window-drag>` 覆盖两行，`ConversationRoot.module.css` 里 `min-height:76px`。）
- **应保留**：伪标签条 `.qa-host`（44px：会话标签 + ＋ / 全读 / 拖拽 spacer）、下方会话内容；
  并在 strip 下（top:44px）显示 36px 渐变遮罩，让内容自然淡出。
- **现状**：header 没藏（仍 76px），内容没上移（chat 仍 y=120），而 36px 渐变已出现并盖住 header 前 36px。

---

## 4. 运行态证据

### 4.1 已安装产物 / 宿主版本（先排除「构建产物没带最新代码」）

| 项 | 值 |
|---|---|
| 仓库 `lib/client.js` sha256 | `1fe28ad180b214bf0a83f41cd235147f7fff3a443ba8dabec003d74b31f3669b` |
| 已安装 `~/.dsh/profiles/desktop/node_modules/dsh-quick-action/lib/client.js` sha256 | 同左，**完全一致** |
| 已安装 `package.json` version | `0.7.1`（与仓库一致；仓库 HEAD 是 `ff5f7c1`） |
| 宿主 app.asar | `/Applications/DeepSeek Harness.app/Contents/Resources/app.asar`，mtime 2026-12-23 16:52:14，sha256 `d3f3f7c4c953d81be1fe860cae81a8092a3d44536a5d8c99e0616def30036cf9` |
| 宿主 `dsh/package.json` | `@deepseek-ai/dsh-desktop-runtime` **0.3.0-rc.5**（asar 内 `dsh/package.json:4`） |
| 宿主 conversation UI 包 | `@deepseek-ai/dsh-client-ui-conversation` **0.3.0-rc.5** |

=> 不是「构建产物落后」：已安装 = 仓库 HEAD = 0.7.1。

### 4.2 live DOM 链（从 devtools console 读回；`docs/diagnosis/evidence/probe-dom-structure.json`）

```
header.kiGsTW_header[data-window-drag]                    display:grid  h=76
  ↑ parentElement
div[data-slot="conversation.header"][data-plugin="@deepseek-ai/dsh-client-ui-conversation"]   display:contents  h=0   ← 新增锚点
div.kiGsTW_root[data-phase="active"]                       display:flex  h=1080
div[data-slot="main.conversation"]                         display:contents
div[data-slot="main"]                                      display:contents
div.PIRFFq_mainPanel
div.PIRFFq_centerCol
div.PIRFFq_frame
div[data-slot="root"]
div#root
```

```
div.kiGsTW_body[data-conversation-region="chat"]           display:flex  h=960  ← chat 本体
  ↑ parentElement
div[data-slot-factory="conversation.content"]              display:contents  h=0   ← 新增锚点（chat 的父级，里面没有 header）
div.kiGsTW_root[data-phase="active"]
…（与上共链）
```

同一个 `div.kiGsTW_root` 的两个直接子节点：`div[data-slot="conversation.header"]` 和
`div[data-slot-factory="conversation.content"]`。`[data-qa-page]`（`data-qa-page` 属性）打在 `div.kiGsTW_root` 上；
`data-phase="active"`、`data-qa-hero` 不存在。

### 4.3 宿主侧源码依据（app.asar 内，未改）

- `dsh/node_modules/@deepseek-ai/dsh-client-ui-conversation/src/client/skeleton/ConversationMainPanel.tsx:38-46`
  - `<div className={css.root} data-phase={phase}>` 下并排渲染 `renderSlot('conversation.header', {})` 和 `renderFactorySlot('conversation.content', ...)`。
- `…/skeleton/ConversationHeader.tsx:18`：返回单个 `<header … data-window-drag>`。
- `…/skeleton/ConversationContent.tsx:219-225`：`<div data-conversation-content … data-conversation-region="chat" …>`。
- `dsh/node_modules/@deepseek-ai/dsh-client-ui-renderer/src/client/scoped-slots.tsx:1395`
  - `const ANCHOR_STYLE = { display: 'contents' } as const`
  - 同文件 `:1424-1442`：每个 slot outlet 都渲染 `<Anchor data-slot={slotKey} style={ANCHOR_STYLE}>…</Anchor>`；
    `:1081-1083`：factory slot 渲染 `<Anchor data-slot-factory={name} style={ANCHOR_STYLE}>`。
- 即：**每个 slot 的 output 外面都有 `display:contents` 的 div 锚点**，所以 `header` 的父节点是
  `div[data-slot="conversation.header"]` 而不是页面根 div。`display:contents` 让它不参与布局，
  视觉上和以前一样贴在一起，但 DOM 的直接父子关系已经变了 → `:has(> header…)` 与 `parentElement` 都失配。

### 4.4 截图

- `evidence/01-before-expanded.webp` —— 触发前：完整 header（标题行 + 视图标签行），正常。
- `evidence/02-after-collapse-bug.webp` —— 触发收起后的全宽画面（DevTools 已关）：header 仍在原位，标题行被 36px 渐变压暗/遮住。
- `evidence/03-after-collapse-top-crop.png` —— 触发后的顶部 560×150 裁切，便于看清「暗暗的色块」。
- `evidence/04-after-restore.webp` —— 再按一次 ⌘⇧B 后的恢复态（正常）。
- 另：本轮 DevTools Console 截图里可见触发后的状态输出（`{"prevented":true,"ls":"1","htmlAttr":"","headerAttr":null,"headerH":76,"headerDisplay":"grid"}`）。

> 说明：为了看得见 DOM，本轮用 ⌘⌥I 打开过 DSH 内置 DevTools（docked），观察完已关闭；截图 02 是关闭 DevTools 后的全宽画面。
> `data-qa-page::after` 的计算值来自 `getComputedStyle(page, '::after')`（见 `probe-after-trigger.json`）。

---

## 5. 影响范围

| 维度 | 结论 |
|---|---|
| 宿主版本 | **DSH 0.3.0-rc.5** 实测必现；同结构的其它版本应同样触发。旧版 rc.3/rc.4 未取得产物，无法回验。 |
| 主题 | **全部主题**（几何/选择器问题，与配色无关；暗色下看起来是「变暗的标题行」，浅色下同样有 36px 渐变带）。本轮只在深色主题观察。 |
| 会话类型 | **任一 active phase 会话**（有内容的会话，包括本轮第 63 任）；`hero` / `settling`（新空白会话）因为 `data-qa-hero` 走了 `lib/client.js:128` 的后代选择器，header 本来就被藏掉，**看不出这个 bug**。 |
| 全局面板 | 无关：`conversationPage()` 返回 null，标签条隐藏；不进这条路径。 |
| 重启/持久化 | 若 localStorage 里本来就是 `'1'`（旧版收起时留下的），安装时 `setHeaderInstant(headerHidden())`（`:6713`）同样因为 header=null 只挂 html 属性 → **下次启动就是「默认暗块」**（按代码静态推导，本轮未实机重启验证；本轮结束时已把 localStorage 恢复为 `'0'`）。 |
| 其它插件冲突 | 未见证据。属性/存储均按预期变化；选择器命中数为 0 是 DOM 结构造成，与主题、快捷键配置、其它插件无关。 |
| 触发面 | 仅快捷键 `⌘⇧B`（web `⌥⌘⇧B`）；没有按钮入口。 |

---

## 6. 修复方向（下一张卡做，本轮未改）

1. **改 `conversationHeader()` 的定位方式（主修）**：不要再 `chat.parentElement`；改用已经能工作的页面根定位：
   ```js
   // 推荐：与 conversationPage()/markPage() 同一套定位，不依赖 slot 锚点层级
   var page = chat.closest('[data-phase]');
   return page ? page.querySelector('header[data-window-drag]') : null;
   ```
   （`conversationPage()` 在 `lib/client.js:5595-5601` 已经用 `chat.closest('[data-phase]')`；
   `markPage()` `:5603-5608` 也是 `page.querySelector('header[data-window-drag]')` 才拿到
   `data-qa-header-surface`，这两条本轮仍正常。）
2. **改防闪 CSS 选择器（兜底，也必改）**：去掉 `div:has(> header…):has([data-conversation-region=chat]) > header` 直系组合，
   以插件自己打的 `[data-qa-page]` 为作用域做后代选择：
   ```css
   html[data-qa-hide-header] [data-qa-page] header[data-window-drag]{display:none!important}
   ```
   （`[data-qa-page]` 只标在会话页根上，范围仍受控；不会误伤其它 header。）
3. **防御**：`toggleHeader()` 里 `header===null` 时不要先改 html 属性（或立即回滚），避免只出遮罩不出隐藏的「暗块」状态；
   另外让 `applyHeaderVisibility()` 不依赖单一 DOM 祖先假设。
4. **补测试**：现有 `npm run verify` 是 controller 逻辑单测，不覆盖这条 DOM。建议加一个带
   `div[data-slot=…][style="display:contents"]` 锚点的 DOM harness/test，断言：
   - `conversationHeader()` 能穿过锚点找到 header；
   - `html[data-qa-hide-header]` 生效后 header 计算 `display` 为 `none`；
   - 收起后 `chat` 的 top 从 120 变为 44（header 让位），展开回 120。
5. **文档**：`AGENTS.md` §5「会话头部隐藏」里那段 `:has(> header…)` 的 CSS 与「`conversationHeader()` 用 chat 父级」的说明需要同步更新，
   避免下次照着旧 DOM 假设改。

### 修后验证建议

- 在 DSH 0.3.0-rc.5 上：按 ⌘⇧B → `getComputedStyle(header).display === 'none'`，header 的 `getBoundingClientRect().height === 0`，
  `[data-conversation-region=chat]` 的 top 从 120 变为 44（44px 标签条之下），不再有「header 还在、渐变盖上」的组合。
- 再按一次 → header 回到 `display:grid`、top 44 / height 76、chat top 120、无遗留 inline style。
- 持久化：`localStorage['dsh-quick-action.hideheader']='1'` 时刷新/重启，首屏即无 header（同时检查防闪：切会话不闪出 header）。
- 逐项回归：hero（新空白会话）、settling、隐藏状态下切换会话、浅色/深色主题、窄窗口（有/无 DevTools）。
- 另外确认非会话页（全局面板）header/标签条不受影响。
- 不要仅靠 `npm run verify` 判修好——它不含本条 DOM 回归（见上）。

---

## 7. 本轮边界与遗留

- **未改动任何源码/配置/profile**：仓库只新增本报告目录 `docs/diagnosis/`（含截图与探测 JSON）。
  没有 `install`/`npm i`，没有改 `~/.dsh/profiles/desktop`、没有改插件设置。
- 为取证打开过 DSH 内置 DevTools（⌘⌥I）并临时触发过两次 ⌘⇧B（一次收起、一次恢复），过程中把
  `localStorage['dsh-quick-action.hideheader']` 在 `0→1→0` 间往返，**结束时已读回 `ls=0, html=null`、header 可见、DevTools 已关闭**；
  剪贴板已从 `/tmp/clipboard_backup_qa_diag.txt` 还原。
- 触发用的是向 `window` 派发的**合成 KeyboardEvent**（code KeyB + meta + shift），命中的是插件自己的
  `globalKeydown → runSlot('header') → toggleHeader()`，与真按 ⌘⇧B 进入同一函数；`event.defaultPrevented` 为 true。
  没有验证宿主 `before-input-event` 那条派发链（不影响根因，因为问题出在 `toggleHeader()` 内部）。
- **未验证**：浅色主题实拍、重启后持久态实拍、旧版宿主（rc.3/rc.4）对照（本机无旧 app.asar）。
- **⚠ 本轮观察到的副作用（与本 bug 无已证实因果，需要知会）**：在多次开关 DevTools、切换右侧栏标签（「任务看板」↔「轮次轨迹」）之后，
  右侧栏的「任务看板」标签开始显示宿主的兜底文案「这类内容还没有可用的查看方式。」（`dsh-client-ui-sidebar-right` 的 `tab.unavailable`），
  执行过一次 `location.reload()` 后仍未恢复。本轮没有改代码或改动 profile；该标签的视图注册缺失原因未在本次诊断范围内定位。
  如果仍看到该现象，建议重开 DSH 或找负责 `dsh-better-sidebar` / 任务看板的同学看；它不影响本次头部收起根因的结论。

---

## 8. 证据文件清单

全部位于 `docs/diagnosis/evidence/`（相对仓库根）：

| 文件 | 内容 |
|---|---|
| `01-before-expanded.webp` | 触发前（全宽，header 正常展开） |
| `02-after-collapse-bug.webp` | ⌘⇧B 后（DevTools 已关，全宽）：header 仍在、标题行被 36px 渐变压暗 |
| `03-after-collapse-top-crop.png` | 同上的顶部裁切（560×150） |
| `04-after-restore.webp` | 再按一次 ⌘⇧B 恢复后的全宽画面 |
| `probe-dom-structure.json` | live DOM 链、header/chat 的祖先链、header 父级子节点、选择器匹配 0、手动属性前后对比 |
| `probe-after-trigger.json` | 触发后状态：ls=1、html attr、headerAttr=null、height=76、rects、`::after` 计算样式、`data-qa-page` 属性、命中数 0 |

复现/探测用 JS 片段（本轮在 DSH DevTools Console 里执行）：

```js
// 触发（与插件 globalKeydown 同一路径）
window.dispatchEvent(new KeyboardEvent('keydown', {
  bubbles: true, cancelable: true, code: 'KeyB', key: 'B', metaKey: true, shiftKey: true
}));

// 结构探测（核心）
const header = document.querySelector('header[data-window-drag]');
const chat = document.querySelector('[data-conversation-region="chat"]');
const sel = 'html[data-qa-hide-header] [data-slot=main] div:has(> header[data-window-drag]):has([data-conversation-region=chat]) > header[data-window-drag]';
document.querySelectorAll(sel).length;      // 0
chat.parentElement.querySelector('header[data-window-drag]'); // null（conversationHeader() 的行为）
```
