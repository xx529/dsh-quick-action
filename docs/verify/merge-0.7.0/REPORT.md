# dsh-quick-action v0.7.0 合并验证报告

- 日期：2026-12-23
- 对象：`dsh-quick-action@0.7.0`（合并 `dsh-shell-cmd@0.3.20` 的可选 shell 子功能）
- 结论：**通过**（隔离 profile 单元测试 + 实机页面回归 + 升级/卸载演练）
- 被测 tarball：`dsh-quick-action-0.7.0.tgz`（`npm pack`，sha256 `c8f0924f1b1c4373f95ce269b615bd9c9b711dd07fbe3643f99549e304a1c04a`）

## 1. 环境

- macOS arm64；DSH 0.3.0-rc.4 桌面应用内置 Node/CLI（以 `ELECTRON_RUN_AS_NODE=1` 调用 `app.asar/dsh/node_modules/@deepseek-ai/dsh/lib/bin.js`）。
- 完全隔离的 `DSH_HOME=/tmp/dsh-qa-merge-20261223/home`，web profile `qa-merge`（从默认 `web` 模板新建，仅 `@deepseek-ai/dsh-base`、`@deepseek-ai/dsh-web-app`、`dsh-quick-action`），端口 `127.0.0.1:58147`。
- 实机页面用 Playwright 的 Chromium headless shell 驱动真实 DSH Web 页面（不 mock DOM）；模型 followup 由本地 mock `/v1/messages` SSE 服务返回 `MOCK_LLM_REPLY: command output received.`，通过 `DEEPSEEK_API_KEY` + `DEEPSEEK_BASE_URL` 注入。
- 升级演练使用第二个隔离 home `/tmp/dsh-qa-merge-20261223/upgrade-home`、profile `qa-upgrade`、端口 `127.0.0.1:58149`，安装顺序 `dsh-shell-cmd@0.3.20` → `dsh-quick-action@0.6.6` → `dsh-quick-action@0.7.0`（与真实 desktop profile 中 bundle 顺序一致）。

## 2. 单元测试 / 静态检查

```text
$ npm run verify
> node --check index.mjs && node --check lib/client.js && node --check lib/shell-host.mjs && node --check lib/terminal.mjs
...
# tests 184
# suites 32
# pass 184
# fail 0
```

- `tests/controller.test.mjs`：原 46 组 + 第 47 组新增模态门控、切换器宿主模态缓存修复、shell 输出忽略、`inject` 等断言全绿。
- `tests/shell-command.test.mjs`：原 command.test 迁移（Host 纯函数、执行、标题、followup、权限策略、apply/路由）+ 新增 `enabled=false`、`normalizeShellConfig`、Host 顶层可选服务隔离/`inject=[]` 用例。
- `tests/shell-terminal.test.mjs`：原 terminal.test 迁移 + 新增配置透传（`useSessionPolicy` / `timeoutMs` / `nameSession` / `maxOutputChars`）用例。
- `tests/shell-regression.test.mjs`：原独立回归测试迁移（51 个 node:test 断言；client 装配改为单一 `dsh-quick-action` 模块 + `shellFeature.apply`）。
- 另有静态契约：单 `window.__ModuleLoader__.load` id、旧 slot key/id、userText rule id、标记常量、`dsh.client.inject` 三项、`files` 包含 `lib/shell-host.mjs`/`lib/terminal.mjs`/`LICENSE`、超时去重等。

## 3. 隔离 profile 实机回归（最终 tarball）

主回归脚本全部 32 项 PASS，无 console/page error，截图见同目录 `01`–`11`、结果 JSON 见 [`full-results.json`](./full-results.json)。

| 验收项 | 实机结果 |
|---|---|
| `/cmd echo ...` 一次性执行 | 终端卡片渲染命令/输出、Done 状态；首次 `/cmd` 把会话标题命名为 `echo merge-smoke-<run>`；后续 `/cmd` 不再改名 |
| followup | `/cmd` 输出卡片后 mock 模型返回并渲染 `MOCK_LLM_REPLY: command output received.`；终端 Ctrl+Enter 同样 followup |
| 复制 | 卡片「Copy command and output」剪贴板内容含 `$ <命令>` 与输出；展开模态中的复制同验 |
| 长输出卡片 / 展开模态 | `seq 1 30` 出现 `Show all N lines` 按钮，点击打开 `.dsc-expand-card` 模态（role=dialog aria-modal=true），含最大行；Esc 关闭后恢复 |
| 退出码 / stderr | `sh -c 'echo bad-merge >&2; exit 3'` 卡片显示 `exit 3`、`[stderr]`、`bad-merge`，状态胶囊 `data-tone=error` |
| 裸 `/cmd` REPL | 输入 `/cmd` + Enter 打开交互终端模态，输入框自动聚焦；Enter 执行 `echo term-...` 并追加输出；状态 Ready |
| Ctrl+C | 运行 `sleep 12` 时状态 `Running…` 且输入行只读；Ctrl+C 后 transcript 出现 `[aborted]`，状态回 Ready；空闲 Ctrl+C 清空输入行 |
| Ctrl+Enter | 关闭终端模态，生成/持久化 user 消息终端卡片（含 `$ echo term-...` 与输出），mock 回复渲染，开场由首条命令命名会话 |
| Esc | 打开终端输入草稿后 Esc 关闭，无新卡片、不自动重开、composer 草稿清空 |
| 历史卡片回放 | 刷新页面后终端 user 卡片仍在，且不会自动打开终端；切回之前的会话，3 张一次性 `/cmd` 卡片完整回放 |
| 模态快捷键门控 | 展开模态 / 交互终端 / 注入的 `role=dialog aria-modal=true` 外来模态下，`Meta+Alt+J`、`Meta+Alt+Shift+H/B/K`、`Meta+Alt+M`、`Meta+Alt+I`（Web 端对应 ⌘ 系默认）全部不生效：不打开切换器、不改 readmode/header、不点亮 wake、不点 IDE 目标、焦点保持在模态内输入框；移除模态后六个快捷键全部恢复并真正生效 |
| 切换器 | `⌥⌘J` 打开，列出多会话；输入过滤词只剩匹配项；Enter 打开所选会话；Esc 关闭后再次打开成功；同一个开关键再次按下可关闭（修了宿主 modal 缓存坑） |
| 工作区筛选 | 打开 `[data-qa-ws-filter-entry]`，`[data-qa-ws-panel]` 可见、5 个种子标签；点 Clients 标签后共享 filter.tagIds 变 `['client']`，再点取消变 `[]`；Done 关闭 |
| 权限循环 | composer 聚焦下 Shift+Tab 循环 `workspace-write → danger-full-access → read-only → workspace-write`，最终恢复原始档位 |
| 标签条 | 多会话下点击标签切换 active；新建会话 / 刷新后标签仍正常 |

### 3.1 配置透传：timeoutMs=1200

用 `--patch /tmp/dsh-qa-merge-20261223/patch-timeout.yml` 覆盖 `quick-action` 行 config（`timeoutMs: 1200`）后重启：

- `/cmd sleep 5` 约 1.4–1.5s 返回 `Timed out`，卡片状态 `data-tone=warn`，**只渲染 1 张卡片**（修复了超时同时出现 commandview `$ cmd` 兜底卡片与 user 卡片的重复问题），随后 `/cmd echo after-timeout` 正常（截图 `10-timeout.png`）。

### 3.2 enabled=false

用 `--patch patch-disabled.yml`（`enabled: false`）重启：

- quick-action 主体仍工作：切换器可打开；通过切换器进入旧会话仍能回放历史 `.dsc-card`（历史兼容不依赖 Host 启用）。
- 新会话输入 `/cmd` Enter：不打开终端模态、不出现 `.dsc-card`；页面直接请求 `POST api/cmd-terminal/rpc` 返回 `404 not found`（Host 未注册命令/路由）；此时 console 的 404 resource 记录就是这条探测请求。
- 截图 `11-disabled.png`。

## 4. 升级路径真实演练（旧 bundle 仍安装 → 卸载）

1. `qa-upgrade` 的 `package.json` bundles 顺序为 `dsh-shell-cmd` → `dsh-quick-action`。安装 0.7.0 后 `--dump-config` 显示：

   ```yaml
   # == dsh-shell-cmd, patched by dsh-quick-action
   - id: shell-cmd
     name: dsh-shell-cmd
     disabled: true
   # == dsh-quick-action
   - id: quick-action
     name: dsh-quick-action
     config:
       enabled: true
       timeoutMs: 120000
       maxOutputChars: 24000
       nameSession: true
       useSessionPolicy: false
   ```

2. 旧 bundle 仍安装时打开页面执行 `/cmd echo upgrade-with-old-installed`：`.qa-host` 只有一个，`.dsc-card` 只有一张，浏览器网络请求中 **0 条 `dsh-shell-cmd` client 请求**，无 console error（截图 `12-upgrade-with-old-installed.png`）。
3. 执行 `dsh plugin --profile qa-upgrade remove dsh-shell-cmd`：`dependencies` 与 `dsh.profile.bundles` 均不再含 `dsh-shell-cmd`，`node_modules` 只剩 `dsh-quick-action`。`--dump-config` 仅警告 `dsh: [dsh-quick-action] patch: entry "shell-cmd" not found`（预期，不影响功能）。
4. 重新启动后执行 `/cmd echo upgrade-after-remove`：`.qa-host` 1 个、`.dsc-card` 1 张、0 条旧 client 请求、无 console error（截图 `12-upgrade-after-remove.png`）。

## 5. 证据文件

- `01-expand-modal.png`：长输出展开模态；`02-one-shot-cards.png`：三张一次性 `/cmd` 卡片（含退出码）；`03-terminal-repl.png`：交互终端执行；`04-terminal-card.png`：Ctrl+Enter 发送后的 user 卡片；`05-history-replay.png`：刷新回放；`06-foreign-modal.png`：外来模态门控测试；`07-switcher.png`：切换器；`08-filter-panel.png`：工作区筛选；`09-tabs-final.png`：标签切换；`10-timeout.png`：超时单卡；`11-disabled.png`：禁用配置；`12-upgrade-*.png`：升级/卸载旧 bundle 后。
- 原始完整输出与 mock LLM 日志在临时目录 `/tmp/dsh-qa-merge-20261223/e2e/final2-full.out`、`final2-timeout.out`、`final2-disabled.out`、`mock-llm.log`（非交付依赖，仅审计）。

## 6. 遗留风险 / 说明

- 以上实机回归在 DSH Web 页面（`qa-merge`）完成；桌面端 native 快捷键走 `priority` 分支时，模态判断由同一 `hasForeignDialog()` 的 `shortcut.resolve` 包装负责（有单测/静态断言），但本报告未在桌面 Electron 窗口逐键点验全部 6 个桌面键。
- `/cmd <命令>` 的一次性取消只有调用方 `AbortSignal` 路径，由 Host 单测覆盖；当前 UI 没有单独停止按钮。交互终端 Ctrl+C 已在实机验证。
- 交互终端 `cd` 仅更新展示快照中的 cwd（沿用 `dsh-shell-cmd@0.3.20` 行为，后续命令仍按 workingDirectory.ensure 的会话目录执行）；本次合并未扩大范围改它。
- 带 `[aborted]` 的终端 transcript 如果在紧接着的 Ctrl+Enter 前没有新的成功输出，整张 user 卡片的状态胶囊按末尾标记显示为 `Cancelled`（沿用 0.3.20 的解析，卡片内容仍完整）。
- 新包 `cordis.patch.yml` 长期保留 `- id: shell-cmd / disabled: true` 覆盖；卸载旧 bundle 后每次装载会有 `entry "shell-cmd" not found` 的 warning（仅噪声，无功能影响）。这是为了在旧包仍安装的升级窗口里防重复注册。
- 零运行时依赖保持不变；合并进来的 `dsh-shell-cmd` 代码为 MIT，原版权声明保留在根 `LICENSE`。


## 7. 发布与安装结果（2026-12-23）

- 代码/文档提交：`e3c61d5` `feat: merge dsh-shell-cmd 0.3.20 into quick-action (v0.7.0)`（已推送 `origin/master`）。
- Tag：`v0.7.0`（指向 `e3c61d5`，已推送）。
- GitHub Release：<https://github.com/xx529/dsh-quick-action/releases/tag/v0.7.0>；资产 `dsh-quick-action-0.7.0.tgz`（sha256 `c8f0924f1b1c4373f95ce269b615bd9c9b711dd07fbe3643f99549e304a1c04a`）与 `.tgz.sha256`；tarball 内 11 个 shipped 文件与 tag 内容逐字节一致。
- **desktop profile 安装前**：`dsh-quick-action@0.6.6` + `dsh-shell-cmd@0.3.20`（两者均已安装并在 bundles 中）。
- **安装操作**：`plugin_manager install_bundle`，target `github:xx529/dsh-quick-action#v0.7.0` → `application: applied`、`version: 0.7.0`、`warnings: []`。profile `dependencies["dsh-quick-action"]` 变为 `github:xx529/dsh-quick-action#v0.7.0`，`node_modules/dsh-quick-action` 版本 0.7.0。
- **安装后、下线旧包前**：`plugin_manager list_plugins` 显示 `include:shell-cmd` `enabled:false, fiberPhase:null, patchId:"shell-cmd"`（被 0.7.0 patch 覆写），`include:quick-action` `enabled:true, fiberPhase:"active"`。实时 client slots 中 `conversation.chat.commandview` key `cmd`、`conversation.input.overlay` id `shell-cmd-terminal`、`conversation.composer.dock` id `shell-cmd-hint`、`conversation.user.text.node` key `shell-cmd-card` 均 active（来自新 client）。
- **下线旧包**：`plugin_manager remove_bundle dsh-shell-cmd` → `changed:true, application: applied, warnings: []`。之后 `~/.dsh/profiles/desktop/package.json` 的 `dependencies` 与 `dsh.profile.bundles` 均无 `dsh-shell-cmd`，`node_modules/dsh-shell-cmd` 已不存在；`Config.listConfigs(name="dsh-shell-cmd")` 返回 `entries: [] / total: 0`；client slots `shell-cmd-terminal` 等仍 active（证明由 0.7.0 单一 client 提供）。
- **旧仓库归档**：`gh api -X PATCH repos/xx529/dsh-shell-cmd -f archived=true` 成功，随后 `gh api repos/xx529/dsh-shell-cmd` 返回 `archived: true`（默认分支 `main`）。
- 备份：安装前 profile 的 `package.json` / `cordis.patch.yml` / `pnpm-lock.yaml` 备份在 `/tmp/dsh-qa-merge-20261223/desktop-backup/`（临时审计用，不属于仓库交付）。
- 说明：desktop profile 的验证以 `install_bundle` 应用结果、行状态（旧行 disabled / 新行 active）、安装版本、实时 slot 注册为准；完整交互回归（含按键/复制/展开/回放等）在隔离 web profile 的同等代码包上由 Playwright 实机完成（见上）。没有在 desktop Electron 窗口内重新逐键点验；这一步在必要时可由用户在重启/刷新后做一次 `/cmd echo ok` 冒烟。
