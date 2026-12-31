# 修复报告：dsh-quick-action「收起头部内容」失效（v0.7.2）

- 日期：2027-01-01
- 任务：`task_mybrf6qz202483`（第 2 轮：按第 1 轮诊断修复）
- 前一轮诊断：[2027-01-01-header-collapse.md](./2027-01-01-header-collapse.md)
- 结论：**已修复并发布 v0.7.2，已安装到 desktop profile；`npm run verify` 全绿；rc.5 实机 DOM 注入验证通过。运行中的 DSH 进程未重启，需用户完全退出重开后生效。**

---

## 1. 结论先行

- **根因（上一轮）**：DSH 0.3.0-rc.5 的 slot 渲染器给每个 slot 输出套 `display:contents` 锚点 div。
  `conversationHeader()` 仍用 `chat.parentElement` 找 `header[data-window-drag]` → `null`；旧的 html 级
  `div:has(> header…):has([data-conversation-region=chat]) > header` 选择器也 0 命中。`toggleHeader()` 只挂上
  `html[data-qa-hide-header]`，未给 header 打 `data-qa-header-hidden`；header 保持 76px 不收起，隐藏态专用的
  `[data-qa-page]::after` 36px 渐变反而盖在标题行上 → 用户看到的「暗暗的色块」。
- **修复（本轮，v0.7.2）**：
  1. 新增模块级纯函数 `conversationHeaderFor(chat)`：`chat.closest('[data-phase]')` 找会话页根 →
     `page.querySelector('header[data-window-drag]')`。`conversationHeader()` 改用它，再校验 header 在
     `[data-slot=main]` 内。不再依赖 slot 锚点的直系父子关系。
  2. html 级防闪隐藏选择器改为后代作用域：
     `html[data-qa-hide-header] [data-slot=main] [data-slot="conversation.header"] header[data-window-drag]` 与
     `html[data-qa-hide-header] [data-qa-page] header[data-window-drag]`。不再用 `div:has(> header)` 直系条件。
  3. 快捷键（桌面 `⌘⇧B` / Web `⌥⌘⇧B`）、`localStorage['dsh-quick-action.hideheader']`（`'1'/'0'`）、240ms
     height/padding/border/opacity 过渡、隐藏态的 36px `::after` 渐变遮罩**语义不变**。
- **验证**：`npm run verify` 全绿（`header collapse slot-anchor tests: ok`，184 pass / 0 fail）；在 rc.5 真实 DOM 上注入
  新声明实测：隐藏后 `header display=none / h=0 / chat top 120→44`、新选择器 matched **1/1**；撤销后恢复
  `grid / 76 / 120`。
- **发布 / 安装**：commit `69ffe08`，tag `v0.7.2`，GitHub Release `v0.7.2`（tarball sha256 `2e33676…bff57`）。
  desktop profile 依赖改为 `github:xx529/dsh-quick-action#v0.7.2`，已安装 0.7.2（client.js sha256 与本地一致）。
- **待用户做**：**完全退出 DSH（⌘Q）再重开**，然后用 ⌘⇧B 做一次桌面实机回归（见 §6）。未自动重启。

---

## 2. 改动清单（commit `69ffe08`）

`fix: restore header collapse under DSH 0.3.0-rc.5 slot anchors (v0.7.2)`

| 文件 | 改动 |
|---|---|
| `lib/client.js` | 1) 第 116 行：html 级隐藏选择器换成两个后代选择器（见下）<br>2) 新增 `conversationHeaderFor(chat)`（约 2884-2896）<br>3) `conversationHeader()`（约 6012-6017）改用它，并 `main.contains(header)` 守卫<br>4) 测试导出 `conversationHeaderFor`（7119 行） |
| `tests/controller.test.mjs` | 新增第 48 组 `header collapse slot-anchor tests`：锚点 fake DOM 下新 helper 能拿到 header、旧 `chat.parentElement` 写法为 null；断言新选择器存在、旧 `:has` 直系选择器已移除 |
| `tests/shell-regression.test.mjs` | R31 的版本断言 0.7.1 → 0.7.2 |
| `package.json` | `"version": "0.7.2"` |
| `CHANGELOG.md` | 新增 `## 0.7.2 — 2027-01-01`（Fixed + Verified） |
| `README.md` | 安装命令/当前版本改 0.7.2；历史列表新增 v0.7.2 条目 |
| `AGENTS.md` | 更新「会话头部隐藏」两段：写明 rc.5 slot 锚点结构、新选择器与「不要退回 chat.parentElement」 |

### 关键代码（修复后）

```css
/* lib/client.js:116 —— 不再依赖 div:has(> header) 直系结构 */
html[data-qa-hide-header] [data-slot=main] [data-slot="conversation.header"] header[data-window-drag],
html[data-qa-hide-header] [data-qa-page] header[data-window-drag]{display:none!important}
```

```js
// lib/client.js:2884-2896（模块级，供测试导出）
// DSH 0.3.0-rc.5 起，slot 渲染器会给每个 slot 输出套一层 display:contents 的锚点 div：
//   div[data-phase] > div[data-slot="conversation.header"] > header[data-window-drag]
//                   > div[data-slot-factory="conversation.content"] > … > [data-conversation-region=chat]
// 所以 header 已不是 chat 父级的直接子节点（chat.parentElement 现在是 conversation.content 的锚点）。
// 从 chat 向上找它所属的会话页根（[data-phase]），再在根内找 header，不再依赖 slot 锚点层级。
function conversationHeaderFor(chat) {
  if (!chat || typeof chat.closest !== 'function') return null;
  var page = chat.closest('[data-phase]');
  if (!page || typeof page.querySelector !== 'function') return null;
  return page.querySelector('header[data-window-drag]') || null;
}
```

```js
// lib/client.js:6012-6017（install 内）
function conversationHeader() {
  var main = document.querySelector('#root [data-slot="main"]');
  if (!main) return null;
  var chat = main.querySelector('[data-conversation-region="chat"]');
  var header = conversationHeaderFor(chat);
  return header && main.contains(header) ? header : null;
}
```

**为什么保留两条 html 级选择器**：
- `[data-slot=main] [data-slot="conversation.header"] header[...]` 用宿主稳定 slot 属性（slot 名 + 锚点），
  新挂载的 header 在样式计算时即隐藏（防闪，不等 16ms refresh 或 markPage）。
- `[data-qa-page] header[...]` 用插件自己打在会话页根上的标记当兜底（即便槽位属性变化也有后备）。
- 两者都不再用「必须是某个 div 的直接子元素」这一旧假设。

---

## 3. 测试与门禁

`npm run verify`（= `npm run check` + `npm test`）：**exit 0，全绿**。

```text
$ cd /Users/lzx/Documents/GitHub/dsh-quick-action && npm run verify
> npm run check && npm test
...
header collapse slot-anchor tests: ok          # controller.test.mjs 新增第 48 组
# tests 184
# pass 184
# fail 0
```

新增断言（`tests/controller.test.mjs` 第 48 组）：

- 构造 rc.5 形状的 fake DOM：`chat.parentElement` 是 conversation.content 锚点（其中无 header）；
  `chat.closest('[data-phase]')` → 页面根（其 `querySelector('header[data-window-drag]')` 返回 header）。
- `mod.conversationHeaderFor(chat)` === header；null/无根/根内无 header 都返回 null。
- `mod.CSS` 含两条新选择器；不含旧 `div:has(> header[data-window-drag])`；
  `clientSource` 不含 `chat && chat.parentElement`；`conversationHeaderFor` 已导出。
- 隐藏态的 `html[data-qa-hide-header] [data-qa-page]::after` 渐变与 `header[data-qa-header-hidden]` 规则仍在（语义不变）。

> 备注：现有 `npm run verify` 仍是 controller/shell 的纯逻辑单测，本组用 fake DOM + 源码选择器断言覆盖本次修复；
> **没有**引入 jsdom 之类新依赖（本轮边界：不安装其它依赖），真实 CSS 生效用 §4 的实机 DOM 注入验证补证。

---

## 4. 修复逻辑的实机 DOM 验证（rc.5，无需重启）

在正在运行的 DSH 0.3.0-rc.5（会话第 63 任，active phase）的内置 DevTools Console 里做了一次性对照实验：
不改页面文件、不重载插件；只用临时 `<style>` 注入**新声明的两条选择器**并临时加/移除
`html[data-qa-hide-header]`，测完删除 `<style>`、移除属性、恢复原状。

原始结果（`docs/diagnosis/evidence/probe-fix-validation.json`）：

```json
{"oldViaParent":false,"newViaPageRoot":true,"pageAttr":true,
 "before":{"display":"grid","h":76,"top":120},
 "afterHide":{"display":"none","h":0,"top":44,"matched":"1/1"},
 "afterRestore":{"display":"grid","h":76,"top":120}}
```

| 检查项 | 结果 |
|---|---|
| 旧的 `chat.parentElement.querySelector('header[data-window-drag]')` | `false`（仍为 null，印证根因） |
| 新的 `chat.closest('[data-phase]').querySelector('header[data-window-drag]')` | `true`（拿到 header） |
| 新选择器命中数（`[data-slot=main] [data-slot="conversation.header"] header…` / `[data-qa-page] header…`） | **1 / 1** |
| 隐藏前 | `display=grid, h=76, chat top=120` |
| 挂上 `data-qa-hide-header` + 新声明后 | **`display=none, h=0, chat top=44`**（header 让位，内容上移 76px） |
| 撤销后 | `display=grid, h=76, chat top=120`（恢复原状） |

结论：新选择器在 rc.5 的真实 DOM 上精确命中那 1 个会话 header；隐藏后 76px 的 header 真正消失、chat 从 120 上移到
44（44px 标签条之下），「暗色块盖在未收起 header 上」的组合不再出现。测试完已删除临时 style 与属性
（`document.querySelector('#qa-fix-probe-style') === null`、html 属性已移除、header 可见）。

---

## 5. 构建、发布与安装

### 5.1 构建产物

- 命令：`NPM_CONFIG_CACHE=/tmp/npm-cache-qa npm pack`（系统 npm cache 目录有 root-owned 文件导致 EPERM，换临时 cache 后成功）
- 产物：`/Users/lzx/Documents/GitHub/dsh-quick-action/dsh-quick-action-0.7.2.tgz`
  - sha256：`2e336760e87ecdbf53c60033449e3591aaf8bf9f1c2132cdb9036ed4f33bff57`
  - 校验文件：`dsh-quick-action-0.7.2.tgz.sha256`（同 sha256）
  - 大小 126449 bytes；11 项文件（含 `lib/client.js` / `lib/shell-host.mjs` / `lib/terminal.mjs` / `index.mjs` / `cordis.patch.yml` / `locale/*` / `README.md` / `LICENSE`）
  - 解包后的 `package/lib/client.js` sha256 = 仓库 `lib/client.js` sha256 = `200e877b…f6db1df`（一致）

### 5.2 Git / GitHub

- commit：`69ffe08`（`fix: restore header collapse under DSH 0.3.0-rc.5 slot anchors (v0.7.2)`），tag：`v0.7.2`（同 commit）
- 文档提交：`f3c37d3`（`docs: record header collapse diagnosis, v0.7.2 fix and install status`，README 安装状态 + docs/diagnosis 报告）。
- 推送：tag 直推成功；`git push origin master` 两次因去代理直连 GitHub 超时/失败 → 改用 `gh api -X PATCH …/git/refs/heads/master -f sha=69ffe08… -F force=false` 快进成功；随后文档提交 `git push origin master` 成功（`69ffe08..f3c37d3`）。**远端 master 最终 = `f3c37d3`**。
- GitHub Release：`https://github.com/xx529/dsh-quick-action/releases/tag/v0.7.2`（非 draft / 非 prerelease）
  - 资产：`dsh-quick-action-0.7.2.tgz`（126449 bytes）、`dsh-quick-action-0.7.2.tgz.sha256`
  - 已用 `gh release download` 回下载校验：sha256 一致
- 说明：仓库根目录历史遗留的 `dsh-quick-action-0.x.y.tgz(.sha256)` 是未跟踪构建物（`.gitignore` 未覆盖），按既有习惯未提交。

### 5.3 安装到 desktop profile

1. 先按仓库惯例调 `plugin_manager install_bundle` → `application: failed`，`dsh: connection to github.com timed out after 5000ms`
   （DSH 进程内代理 `127.0.0.1:7897` 连 GitHub 不通；`gh`/git 去代理后正常）。这一步**没有**改成功。
2. 按 `AGENTS.md` §3 的应急流程，用 DSH 自带 pnpm 去代理直连（需写 `~/.dsh/profiles/desktop`，沙箱授权后执行）：

   ```sh
   cd ~/.dsh/profiles/desktop
   env -u http_proxy -u https_proxy -u HTTP_PROXY -u HTTPS_PROXY -u ALL_PROXY -u all_proxy \
     node "/Applications/DeepSeek Harness.app/Contents/Resources/runtime/primary-runtime/dependencies/pnpm/dist/pnpm.mjs" \
     add "github:xx529/dsh-quick-action#v0.7.2"
   ```

   结果：`dsh-quick-action 0.7.1 → 0.7.2`，`Done in 37.2s`，exit 0。
3. 安装后读回：
   - `~/.dsh/profiles/desktop/package.json` 依赖 = `github:xx529/dsh-quick-action#v0.7.2`（bundles 列表仍含 `dsh-quick-action`）
   - `node_modules/dsh-quick-action/package.json` version = **0.7.2**
   - `node_modules/dsh-quick-action/lib/client.js` sha256 = `200e877b4b4702911afb2f5148efa2a935ab80a62a94c8e520600fb7ef6db1df` = 仓库 `lib/client.js`（一致）
   - `pnpm-lock.yaml` 的 dsh-quick-action 版本指向 commit `69ffe0879ed04cf30ab5861b952f5863548af011`
   - 其它依赖（33 个）在 `node_modules` 中仍全部存在（`missing=[]`）；`dsh-commander` / `dsh-better-sidebar` / `dsh-context` / `dsh-task-gantt` 等均还在
4. **没有重启 DSH**。当前运行中的桌面进程仍加载着 0.7.1 的旧 client 模块（内存里），所以现在按 ⌘⇧B 仍可能是旧行为；
   **请用户完全退出（⌘Q）再重开 DSH**，新版本 client 才会加载。没有「已生效」的假象需要说明。

---

## 6. 修后验收清单（需用户重启后做）

1. 完全退出 DSH（⌘Q）并重新打开；确认插件管理器里 `dsh-quick-action` 版本为 **0.7.2**。
2. 进入任一有内容的会话（active phase），按 **⌘⇧B**：
   - 期望：标题行 + 视图标签行（整条 header）收起消失，内容上移到 44px 标签条紧下方；
   - 检查 DevTools：`getComputedStyle(header).display === 'none'`、`header.offsetHeight === 0`、`[data-conversation-region=chat]` 的 `getBoundingClientRect().top === 44`；
   - 不应再出现「标题行被 36px 渐变压暗、header 还占着 76px」的画面。
3. 再按一次 **⌘⇧B**：header 恢复（`display:grid`、高 76、chat top 120），无残留 inline style。
4. 持久化：`localStorage['dsh-quick-action.hideheader']` 为 `'1'` 时刷新/重启，首屏即隐藏 header 且不闪；`'0'` 恢复。
5. 逐项回归：切换会话不闪 header；新空白会话（hero）正常；浅色/深色主题；窄窗口；全局面板不受影响。
6. 若需回滚：安装回 `github:xx529/dsh-quick-action#v0.7.1`（或 release tarball），完全退出重开即可。

**未覆盖 / 留待后续**：
- 重启后的桌面实机 UI 回归（⌘⇧B 真按、浅色主题、hero/settling、切换会话防闪、重启持久化）——需用户重启后确认，本轮未自动重启所以没做。
- 旧宿主 rc.3 / rc.4 无产物可对照，未验证跨版本。
- 上一轮诊断时曾遇到的右侧「任务看板」`tab.unavailable` 现象：本轮查看时已自行恢复显示（未做任何 profile 修改）；与本修复无关。

---

## 7. 证据文件

| 文件 | 内容 |
|---|---|
| `docs/diagnosis/2027-01-01-header-collapse.md` | 第 1 轮诊断报告（根因） |
| `docs/diagnosis/2027-01-01-header-fix.md` | 本报告 |
| `docs/diagnosis/evidence/probe-fix-validation.json` | §4 的实机 DOM 注入验证原始输出 |
| `docs/diagnosis/evidence/probe-dom-structure.json` | 第 1 轮 rc.5 DOM 祖先链探测 |
| `docs/diagnosis/evidence/probe-after-trigger.json` | 第 1 轮触发后状态（ls=1 / headerAttr=null / h=76 / chat top=120 / ::after 值） |
| `docs/diagnosis/evidence/01-04-*.webp/png` | 第 1 轮前后截图（展开 / 触发后暗块 / 顶部裁切 / 恢复） |
