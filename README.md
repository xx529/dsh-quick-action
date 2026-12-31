# dsh-quick-action

DeepSeek Harness 的快捷操作插件。当前功能：会话页顶部的**会话标签条**（复刻并改进 `dsh-session-tabs`）+ 居中**对话快速切换器**（`⌘J`）+ **工作区标签 / 筛选 / 批量开合 / 按标签查看** + `⇧Tab` **权限模式循环** + 可选 **`/cmd` 终端命令 / 交互终端**（v0.7.0 合并自 `dsh-shell-cmd` 0.3.20）。

- **对话快速切换器**：`⌘J`（Web `⌥⌘J`，可在设置改键）居中打开 640px 面板，分「置顶会话」「运行中」「已打开」「最近使用」四组；在 DSH 会话列表点过置顶（图钉）的会话整组排最前，行内也显示图钉标记，按宿主 `pinnedSessionIds` 的顺序稳定排列（最近置顶的在前），并从后续三组去重；置顶状态变化后，已打开的面板会在下一次刷新时立即重排。运行中（执行中 / 待审批 / 待回复 / 待评审 / 完成未读）排在置顶组之后；已打开与最近使用自动去重；标题与工作区名模糊搜索（连续子串优先、字符子序列兜底），命中字符高亮；`↑` `↓` 选择、`↵` 打开、`esc` / 点遮罩关闭；打开后自动切换会话并加入标签条。已打开组按标签顺序、最近使用按 `updatedAt` 倒序；运行中按 审批 > 评审 > 回复 > 执行中 > 未读 排序，同优先级按 `updatedAt` 倒序。排除 blank / 子智能体 / 归档会话。空闲会话不显示状态点；只有进行中 / 待审批 / 待回复 / 待评审 / 完成未读才显示彩色点（保留占位，标题不跳动）。鼠标滚动列表时不会被后台刷新拉回选中行；只有 `↑` `↓` / 搜索才定位选中项。可访问性：`role=dialog` + `aria-modal`、输入框 `combobox`、列表 `listbox`、关闭后焦点回到打开前元素。

- **工作区标签 / 筛选（v0.5.15，B 方案）**：工作区行「⋯」菜单新增「编辑标签」（走宿主 `ctx.contextMenus` 公开扩展点，未做 DOM 增补菜单）。每个工作区最多 3 个标签，保留 5 个语义色预设，同时支持完整取色器与十六进制颜色输入；默认标签为客户/插件/研究/实验/系统。筛选入口在原生「工作区」标题行的图标槽位（漏斗；激活时右上角蓝点，tooltip 显示匹配数），不再有独立工具条行；筛选面板含工作区搜索（名称/路径/标签/最近会话标题）、标签多选（任一命中即可）、有未读/运行中/未标注、结果计数和批量开合；行尾只露 1 个主标签 + `+N`；悬停工作区约 260ms 打开快速查看（路径、标签、会话数、最近 3 个会话、新建/展开/编辑标签）。面板内的批量按钮跟随当前筛选结果：有任一收起则「全部展开」，全展开则「全部收起」。编辑面板支持重命名、删除（删除前确认，并清理所有工作区的该标签 assignment）和自定义颜色。任意标签入口（面板标签、行尾 chip、快速查看 chip）都是 toggle：未选中则加入，已选中则取消；标签之间是 OR（任一命中即可），标签组与有未读/运行中/未标注/搜索等其它条件之间是 AND（全部满足）。「按工作区」与展开的「工作区树」都支持；树视图下父组不会因自身无标签而连坐隐藏子工作区，父组只要其下有匹配子组就保留为路径，但隐藏自己的会话行。单列表和原生会话搜索接管列表时仍收起筛选入口，筛选状态保留。v0.5.11 修复了宿主工作区数量与 DOM 行数不一致时工具条被误判隐藏；v0.5.12 补树视图过滤，并修复点击胶囊时侧栏焦点/滚动导致点击落到导航项、页面切走的问题；v0.5.13 去掉独立工具条，筛选并入工作区 header 槽位；v0.5.14 把面板标签改为 pointerdown 捕获处理（click 被宿主/重排吞掉时仍生效），并在 `workspaceOrganizer().lastPanelClick`/console.debug 暴露诊断；v0.5.15 将多标签关系改为 OR，标签组与智能筛选/搜索仍为 AND。标签数据存 `localStorage['dsh-quick-action.workspaces.v1']`，多窗口 LWW 合并，工作区删除后清理并写墓碑。 v0.6.0 新增**按标签查看**（路线 A）：在筛选面板顶部用「视图：宿主默认 / 按标签查看」切换；开启后复用原生工作区行，只在 `[role=tree]` 内按首个标签重排 `groupSection` 并插入可折叠组头（胶囊标签、计数、未读点），`未标注` 置底、空标签组不渲染、筛选后计数变 `命中/总数` 且空组隐藏；多标签工作区只进首个标签组，行尾只保留 `+N`。关闭后按宿主 `items` 顺序恢复；工作区树、单列表、原生搜索接管时自动暂停并保留开关，拖拽期间暂停重排。
- 双行标签：工作区名 9.5px 在上、标题 13px 在下，左对齐；标签高 36、顶部 10px 圆角，弹性宽度 124–260px。活动标签与标题行同色，底部用**向外翻的 16px 尾巴**接入标题行（不画分隔线），不再有外框；首屏/隐藏 header 时尾巴保留，直接接住下方内容。非活动标签只保留文字，悬停时出现内缩的圆角浅底。
- 状态只体现在 **session 标题**上（workspace 行保持原色、待处理 chip 不加底色）：运行中/连接中=标题彩色**扫光（走马灯）**；待审批/待回答/待评审=标题彩色**呼吸灯**；完成未读=标题加粗 + 标签右上角一个 6px 绿点（固定在关闭按钮左侧，悬浮时位置不变）；空闲无装饰。
- 关闭按钮仅悬浮/活动时出现；chip 最小宽度 124px（原 132px）。
- 相邻标签之间保留一条 1px 的淡竖向分隔线；当前/悬浮标签两侧的分隔线自动隐藏，避免视觉噪音。标签条与页头之间不画横线，靠表面色差和活动标签自然衔接。
- **标记完成未读**：标签条最右侧（+ 号右侧）有已阅按钮，只把「完成未读」的标签标记为本地已读（绿点和加粗消失），不会改动审批 / 回答 / 计划待审或运行中的状态；新一轮运行或出现待处理时会重新显示未读。宿主没有公开的 mark-read API，所以这个操作只作用于本插件的标签条 / 切换器和侧栏铃铛计数，宿主原生侧栏的未读点不会被清除。
- 标签支持**按住鼠标左右拖动排序**（移动超过 6px 才进入拖动，普通点击仍是切换会话）：拖动时 chip 跟着鼠标走、其它 chip 平滑让位（transform 过渡，不做硬切位）；拖到边缘自动横向滚动，`Esc` 取消；顺序写入 localStorage，重启后保留。
- 标签条挂在**会话页内部的最顶部、标题 / 视图标签行之上**：活动标签与标题行使用同一块表面色，底部通过向外翻的尾巴接入标题行，标签条背景与页面同色。首屏（新会话）没有有效标题行时，空的 header 直接收起，已有标签保留，新会话作为**最后一个活动标签**追加，标签条继续承担会话切换。收起 header（首屏或 ⌘⇧B）时，标签条底部保留 1px 细线（`--qa-surface`），其下接 36px **渐变遮罩**：从页面底色 `--dsw-alias-bg-base` 渐隐到透明，对话内容在分割处自然消失。
- 左侧栏打开**全局视图或配置**（插件、插件市场、自动化任务、上下文洞察、能力面板等，主面板带 `[data-global-panel]`）时，主面板没有会话页，**标签条整体隐藏**（不是只取消选中）；回到任意会话后恢复，不再在全局页面顶部留下一条标签。因为全局页面没有标签，返回会话需要用左侧栏的会话列表。
- `⌘⇧[` / `⌘⇧]` 切换上一个/下一个会话；标签栏内 `←` `→` 也可切换。这两个也已经注册进宿主快捷键表（Web 端默认 `⌥⌘⇧[` / `⌥⌘⇧]`），可在设置里改键。
- 向上翻阅对话（距底部 >88px、输入框为空且未聚焦）时，输入框**淡出隐藏**；滚回底部 / 聚焦输入框 / `⌘I` 时淡入。
  只做 `opacity`，不移动元素；**默认开启**（只有用 `⌘⇧H` 显式关闭才会记住 `off`）。崩溃自保护只压制「当次运行」，异常退出按「上次启动后 2 分钟内就结束」判定；**连续两次短命会话**才触发（正常关闭、长会话、偶发一次异常都不会关闭默认）；触发时在标签条下方提示原因并保持 10 秒，下一次正常启动即恢复。
  底部出现**审批卡片 / 回答卡片 / 计划待审卡片**时永不隐藏（这些卡片由宿主插件注入到输入框区域内，整块淡出会连卡片一起藏掉且点不到），状态恢复后自动回到正常逻辑。
- 侧栏「工作区」标题行右侧（搜索图标左侧）新增**注意力入口**（铃铛 + 右上角红点）：铃铛常显、与相邻图标同尺寸对齐；有会话需要处理（审批/回答/评审/未读）时红点亮起，不显示数量；点击跳到下一个待处理会话，tooltip 给出分类明细；绝对定位，不挤占原有图标位置。
- 左下角侧栏底部（设置图标右侧）新增**保持唤醒**按钮（太阳图标）：点击或 `⌘⇧K`（Web `⌥⌘⇧K`）切换；用浏览器 Screen Wake Lock 阻止锁屏/显示器休眠，**不修改系统设置**，DSH 关闭或页面隐藏时自动释放、恢复系统原状态；状态只看图标（开启为强调色），**不在标签条下方显示任何提示文案**。
- `⌘⇧B` / `⌥⌘⇧B`（Web）隐藏 / 显示**会话头部**（标题行 + 视图标签行，类似 Chrome 隐藏书签栏），带 240ms 高度 + 透明度过渡，向下展开 / 向上收起；状态存 localStorage，重启保持；隐藏后仍可从标签条空白处拖动窗口；切换会话不会再闪出头部。已注册进宿主快捷键表，可改键。
- `⌘M`（Web `⌥⌘M`）切换 **dsh-remote 的 IDE 模式 / 普通会话模式**：等价于点会话头部的「IDE 模式」或 IDE 顶栏的「返回普通模式」，只对存在该按钮的远端/本地工作区会话生效，没有按钮时保持原样。已注册进宿主快捷键表，可改键。桌面端 `⌘M` 原本是 macOS 菜单的「最小化」，注册后由宿主输入桥接优先接管；不想占用这个系统键的话可以在 设置 → 快捷键 里改键。
- `⌘1`–`⌘9` 跳到从左到右第 N 个会话标签（跟随拖动后的顺序；Web 端默认 `⌥⌘1`–`⌥⌘9`，避免和浏览器切标签冲突），已注册进宿主快捷键表可改键。
- `⌘I` 把焦点放到对话输入框（光标落在末尾），可以直接开始输入。已通过宿主 `ctx.shortcuts` 注册（设置 → 快捷键里可见、可改键）；焦点已经在输入框内时命令返回 `pass`，不拦截编辑器自己的 `⌘I`。
- `⇧Tab`（默认）循环切换**当前会话**的权限预设：仅可查看 → 工作区内修改 → 完全权限 → 仅可查看。命令「切换权限模式（默认 ⇧Tab）」已注册进 设置 → 快捷键，可另绑其它键；**默认的 ⇧Tab 由插件的 window 监听兜底，设置里的键位显示为空**（若把 ⇧Tab 写进宿主默认值，桌面端主进程会在 DOM 之前拦截，斜杠菜单 / 模型选择器里的 ⇧Tab 就会失效）。选项顺序取自宿主权限目录，`auto` / `custom` 不参与循环。**注意**：切到「完全权限」会直接生效（等同输入 `/permission danger-full-access`），不会弹宿主的风险确认框。
- `⌘⇧J` 跳到下一个「需要你」的会话：按 审批 > 计划评审 > 回答 > 未读 的优先级轮转，连按可逐个遍历（原 `⌘J` 已让给「打开对话列表」）。快捷键以**设置里的当前绑定为准**：改键后旧键立刻失效（例如改成 `⌘⇧G` 后按 `⌘⇧J` 什么都不做），插件自带的 DOM 兜底也按同一绑定匹配，不会出现「设置一个键、兜底另一个键」。
- 「关闭当前会话标签」默认**不占键**（`page.close` 占着 ⌘W 的默认位，注册自定义默认键会冲突）；需要 ⌘W 关闭标签的话，请在 设置 → 快捷键 里给它绑定 ⌘W。
- `⌘W` 关闭当前会话标签（等同点标签上的 ×；不停止会话）。`⌘⇧J` 已通过宿主 `ctx.shortcuts` 注册，可在「设置 → 快捷键」里改键；`⌘W` 当前版本的 `page.close` 默认键仍是 ⌘W（但未实际绑定），插件把「关闭当前会话标签」也注册进了设置（显示为「暂无快捷键」），运行时由插件的 window 监听兜底；可在设置里给它绑定 ⌘W。**注意**：DSH 桌面端默认把 `⌘W` 分给「关闭页面/窗口」，如果按下后关掉的是窗口而不是标签，请在 设置 → 快捷键 里把「关闭页面」改到别的键，`⌘W` 才会落到插件。
- 修复「新会话空标签」：新会话作为**影子标签**存在，转成真实会话后原地晋升，切走即收起，不写进持久化列表。
- 左栏页脚有开关可切回原生视图（不删除任何数据）。
- 标签条 tooltip 里的快捷键也是**实时读配置**生成的：改键后立刻变化，未绑定的命令不会出现在提示里。所有操作都**不产生通知文案**（隐藏头部/阅读收起/保持唤醒/无可跳转会话等），状态只体现在图标与控件本身。
- **快捷键作用域**：`⇧Tab`、`⌘W`、`⌘⇧J`、`⌘⇧[`/`⌘⇧]`、`⌘1–⌘9` 这些「会话级」快捷键只在**会话区**（对话内容或标签条）生效；焦点/最近一次点击在**左侧栏、右侧栏、全局视图/配置页、模态框**里时不响应，避免误关当前会话。`⌘I`（聚焦输入框）与 `⌘⇧H`（阅读收起）保持全局可用。
- 关闭标签 ≠ 停止会话；会话仍由宿主管理。

安装后本插件会禁用旧的 `dsh-session-tabs`（两者都会插入会话页标签条，同时开启会重叠）。在插件管理器里重新启用旧插件即可回退；本插件的开关在左栏页脚。

## 安装与兼容

DSH Web / Desktop profile 可直接安装 GitHub Release 的预构建 tarball（或 git tag）：

```sh
dsh plugin --profile web add -w "https://github.com/xx529/dsh-quick-action/releases/download/v0.7.2/dsh-quick-action-0.7.2.tgz"
# 或者
dsh plugin --profile web add github:xx529/dsh-quick-action#v0.7.2
```

- 当前版本 0.7.2。`engines.dsh` 为 `<0.4.0 || >=0.3.0-rc.5 <0.4.0`，`engines.node` 为 `^22.19.0 || >=24`；DSH 0.3.0-rc3 隔离验证通过，0.3.0-rc.5 已实读声明并实机冒烟。
- 本仓库未发布到 npm。旧的 `dsh-shell-cmd` 已归档，其 `/cmd` 与交互终端自 v0.7.0 起并入本插件。
- 截图由仓库根 `screenshots.json` 声明：`docs/verify/merge-0.7.0/07-switcher.png`、`08-filter-panel.png`、`09-tabs-final.png`、`04-terminal-card.png`（来自 `docs/verify/merge-0.7.0/REPORT.md` 的实机回归）。

## /cmd 终端命令（v0.7.0，合并自 dsh-shell-cmd 0.3.20）

`/cmd <shell 命令>` 在会话工作目录执行命令，把命令 + 退出码 + stdout/stderr 作为 user 消息发给模型，并在对话里渲染终端卡片（固定高度滚动区；长输出有「展开全部」大卡片模态；可复制命令与输出；状态胶囊显示 Done / exit N / Timed out / Cancelled / aborted）。单独输入 `/cmd` 打开交互终端模态：`Enter` 执行、`Ctrl+C` 中断运行中命令（空闲时清空输入行）、`Ctrl+Enter` 把整段 transcript 作为 user 消息发送给模型并关闭、`Esc` 关闭且不发送。交互终端按会话隔离，命令同样在 Host 侧经 `ctx.shell` 执行。输出在卡片中的 `[stderr]` 标记沿用 0.3.20。

- **历史兼容标识不变**：`/cmd` 命令名、`conversation.chat.commandview` key `cmd`、`conversation.composer.dock` id `shell-cmd-hint`、`conversation.user.text.node` key/id `shell-cmd-card`、`conversation.input.overlay` id `shell-cmd-terminal`、userText rule id `shell-cmd-card`、消息标记 `[[dsh-shell-cmd:message]]` / `[[dsh-shell-cmd:card]]` / `[[dsh-shell-cmd:terminal]]`、RPC `POST /api/cmd-terminal/rpc` 与 `[[dsh-shell-cmd:...]]` 开关终端标记均保持原值，旧会话的历史卡片可继续回放。整个包只有一个 `__ModuleLoader__` id（`dsh-quick-action`）、一个 Host `apply`、一个 `main`（`index.mjs`）。
- **行配置**在 `cordis.patch.yml` 的 `quick-action` 行（不是 `shell-cmd` 行）：

  ```yaml
  - id: quick-action
    name: dsh-quick-action
    config:
      enabled: true          # false = 不注册 /cmd 与终端 RPC；历史卡片仍能显示
      timeoutMs: 120000      # 单条命令超时（一次性 /cmd 与交互终端）
      maxOutputChars: 24000  # /cmd 输出与终端 transcript 的保留上限
      nameSession: true      # 对话开局用 /cmd 命令（或终端首条命令）命名会话
      useSessionPolicy: false
  ```

- **信任面**：`/cmd`（一次性命令与交互终端）默认显式使用 `danger-full-access`（人类显式输入的命令等价于在终端执行，可写工作区外、可联网），与 `dsh-shell-cmd 0.3.20` 一致。把 `useSessionPolicy` 设为 `true` 后改走当前会话的 `ctx.sandboxPolicy` 策略（一次性命令与交互终端都生效），让 `/cmd` 与模型 bash 工具保持同一边界。`enabled: false` 时 Host 不注册命令、不挂终端路由（`POST api/cmd-terminal/rpc` 实测返回 404），标签条 / 切换器 / 筛选等其它 quick-action 功能照常工作。
- **可选服务隔离**：`index.mjs` 仍导出 `inject = []`；shell 子功能在 `ctx.inject(['commands', 'shell', 'workingDirectory'], ...)` 就绪后才安装，交互终端的 `connection` 再经 `ctx.inject(['connection'])` 可选注入。缺任一可选服务时 quick-action 其余部分仍保持 active。
- **快捷键与模态**：新增通用 `hasForeignDialog()`：只要页面上有可见的 `aria-modal="true"` 对话框或 `<dialog open>`，`window` keydown 兜底与宿主注册的 `shortcut.resolve` 都放行，不触发 `⌘I/⌘J/⌘⇧H/⌘⇧B/⌘M/⌘⇧K` 等 quick-action 全局快捷键（避免在别人模态里抢键）。打开 `/cmd` 展开卡片、交互终端或宿主弹窗时均受此门控；quick-action 自己的切换器是唯一例外（打开时只响应 Esc 与同一个开关键）。`MutationObserver` 忽略 `.dsc-card` / `.dsc-user-card` / `[data-shell-cmd-terminal]` / `[data-shell-cmd-expand]` 内的变化，终端高频输出不会触发标签条整轮 `refresh()`。

### 升级（从 0.6.6 + dsh-shell-cmd 0.3.20）

1. 安装 `dsh-quick-action@0.7.0`。包内 `cordis.patch.yml` 带 `- id: shell-cmd / disabled: true` 覆盖：即使旧 `dsh-shell-cmd` bundle 仍在 profile 中，旧 Host 行也被停用，`/cmd` 与各 slot 只由新包注册一次，不会重复。浏览器模块扫描只发布 enabled 行的 client，因此旧的 `dsh-shell-cmd` client 不会加载。
2. 刷新 / 重启 DSH，验证 `/cmd echo ok`、裸 `/cmd` 终端与标签条正常、无重复命令 / 无控制台错误。
3. 确认后卸载旧 bundle（`plugin_manager remove_bundle dsh-shell-cmd` 或等效的 `dsh plugin remove`），并确认 profile 的 `dsh.profile.bundles` 与 `dependencies` 已移除 `dsh-shell-cmd`。旧行不存在后 patch 中对 `shell-cmd` 的覆写会被 Loader 以 warning 跳过（无功能影响）；保留它可防止误重装旧包造成重复注册。
4. 旧 `dsh-shell-cmd` 仓库在发布验证通过后归档（archived）；其 npm 包没有发布，仅通过 GitHub tag / release 安装。

### 回滚（恢复 quick-action 0.6.6 + shell-cmd 0.3.20）

1. 移除或禁用 `dsh-quick-action@0.7.0`，改回 `v0.6.6`（`github:xx529/dsh-quick-action#v0.6.6` 或 release tarball）；确保 profile 中不再有 `disabled: true` 的 `shell-cmd` 覆写（若自己加过就删掉；包自带的覆写在移除 0.7.0 后自然消失）。
2. 重新安装 / 重新启用 `dsh-shell-cmd@0.3.20`（`github:xx529/dsh-shell-cmd#v0.3.20` 或 release tarball），确认其 `include:shell-cmd` 行 enabled / active，且 `dsh.profile.bundles` 含 `dsh-shell-cmd`。若旧包仍在 `node_modules` 只是不在 bundles 列表，把它加回 `dsh.profile.bundles` 即可「重新启用 include:shell-cmd 行」。
3. 重启 / 刷新。数据格式**没有迁移**：localStorage 键仍为 `dsh-quick-action.*`，会话内 `/cmd` 消息标记与 UserText rule id 未变，历史会话仍可回放；回滚不需要改任何 session 数据。
4. 若只暂时关闭 shell 子功能而不回滚整个包：把 `quick-action` 行 `config.enabled` 设为 `false`（不注册 `/cmd` / 终端；历史卡片仍显示）。`/cmd` 输出与交互终端均会写入会话日志（user 消息），彻底移除前请知晓这些记录会留在历史中；回滚后旧包仍按原格式解析。

### 合并后已知限制（沿用 0.3.20）

- 一次性 `/cmd <命令>` 的取消只由调用方的 `AbortSignal` 触发（Host 单测覆盖）；当前 UI 没有给一次性命令单独的停止按钮；交互终端有 `Ctrl+C` 中断。
- 交互终端 `cd` 只更新快照里展示的 `cwd` / 发送卡片元数据，不对后续命令实际切换 `workingDirectory`（沿用 0.3.20 行为，本次合并未扩大范围修复）。
- 交互终端按行执行，不支持全屏交互程序（vim/top/需要 TTY 的程序）。

## 状态来源

- `ctx.uiSession.sessionStatus`（DSH 0.3.0 起同时注入 `'uiSession.sessionStatus'`）：`running` / `pendingInteraction.kind`（`approval` / `question` / `plan-review`）/ `completionUnread`
- `ctx.sessions.list`：`blank`、`title`、`cwd`、`retainedBy.mainView`
- `ctx.workspaces.list`：`items[].title`、`archivedSessionIds`
- `Session.projections.faceOf('permissions')`：当前会话权限预设 `currentValue`（`⇧Tab` 循环读取它，再通过 `Session.command('/permission <preset>')` 写入）

## 开发

```sh
npm run check   # node --check index.mjs lib/client.js lib/shell-host.mjs lib/terminal.mjs
npm test        # controller（纯逻辑）+ node:test 的 shell Host / 终端 / 回归测试
npm run verify  # check + test（当前 184 个 node:test 用例 + controller 断言全绿）
```

原型：Figma 文件 `action` 的页面「Session Tabs 交互原型」；切换器原型在本地 Figma 文档 `Untitled` 的页面「Quick Switcher · 对话切换器」（画板与规格见 `docs/figma/README.md`），截图在 `docs/prototype/`。
调研依据：`research/native-ui-notes.md`，实机截图在 `docs/verify/`。

## 当前安装状态（本机）

desktop profile 已改为**正式 bundle 安装**（v0.2.6 起）。当前状态（2027-01-01）：

- 本机已安装 `dsh-quick-action@v0.7.2`（profile 依赖 `github:xx529/dsh-quick-action#v0.7.2`）。`plugin_manager install_bundle` 因 DSH 进程代理连 GitHub 5s 超时失败，按 AGENTS 应急流程改用 DSH 自带 pnpm 去代理直连安装（`dsh-quick-action 0.7.1 → 0.7.2`）；`node_modules/dsh-quick-action/package.json` = 0.7.2，`lib/client.js` sha256 与仓库一致。**尚未重启 DSH：运行中的桌面进程仍加载 0.7.1 的旧 client 模块，需用户完全退出（⌘Q）重开后生效。** 修复 DSH 0.3.0-rc.5 下「收起头部内容」失效，证据见 `docs/diagnosis/2027-01-01-header-fix.md`。
- 发布：commit `69ffe08`，tag `v0.7.2`，GitHub Release `https://github.com/xx529/dsh-quick-action/releases/tag/v0.7.2`，release 资产 `dsh-quick-action-0.7.2.tgz`（sha256 `2e336760e87ecdbf53c60033449e3591aaf8bf9f1c2132cdb9036ed4f33bff57`）+ `.sha256`。`npm run verify` 184 pass / 0 fail；rc.5 实机 DOM 注入验证：隐藏后 header `display:none / h=0 / chat top 44`（new selector matched 1/1），撤销后恢复 `grid / 76 / 120`。
- 本机已安装 `dsh-quick-action@v0.7.0`（profile 依赖 `github:xx529/dsh-quick-action#v0.7.0`，`plugin_manager install_bundle` 返回 `application: applied`；`include:quick-action` 为 enabled=true / active）。含合并自 `dsh-shell-cmd@0.3.20` 的 `/cmd` 与交互终端、模态快捷键门控等，详见上方与 `docs/verify/merge-0.7.0/REPORT.md`。
- 安装 0.7.0 后、卸载旧包前：`plugin_manager` 显示 `include:shell-cmd` enabled=false / fiberPhase=null（被 0.7.0 patch 的 `shell-cmd disabled: true` 覆写），`include:quick-action` active。随后已卸载旧 `dsh-shell-cmd`（desktop profile 的 `dependencies` 与 `dsh.profile.bundles` 均不再包含它，`node_modules/dsh-shell-cmd` 已移除）；`https://github.com/xx529/dsh-shell-cmd` 仓库已 archived。卸载后 client slot `shell-cmd-terminal` / `shell-cmd-hint` / `shell-cmd-card` 仍 active（由 0.7.0 client 提供），Host `Config.listConfigs(name=dsh-shell-cmd)` 为空。
- 发布：commit `e3c61d5`，tag `v0.7.0`，GitHub Release `https://github.com/xx529/dsh-quick-action/releases/tag/v0.7.0`，release 资产 `dsh-quick-action-0.7.0.tgz`（sha256 `c8f0924f1b1c4373f95ce269b615bd9c9b711dd07fbe3643f99549e304a1c04a`）。隔离 web profile 实机回归通过；本机 desktop 做了安装状态 / 行状态 / slot 检查，完整交互证据见 `docs/verify/merge-0.7.0/REPORT.md`。
- 历史：v0.6.5 曾安装 `dsh-quick-action@0.6.5` Release 塔包（`https://github.com/xx529/dsh-quick-action/releases/download/v0.6.5/dsh-quick-action-0.6.5.tgz`）；含工作区标签 B 方案、原生「⋯」菜单「编辑标签」、标签删除/重命名/自定义颜色、树视图过滤、header 筛选入口、跟随筛选的批量开合与筛选面板内的「按标签查看」、搜索态筛选/通知图标对齐；
- `⇧Tab` 权限循环已用 GitHub tag 重新安装并刷新页面实测通过（工作区内修改 → 完全权限 → 仅可查看 → 工作区内修改，测试后已恢复原模式）；
- v0.5.7 关闭标签持久化修复已安装：关闭墓碑写入独立键、跨实例合并、关闭立即落盘；并用真实 47 个历史标签模拟验证旧快照不会复活已关闭标签；
- v0.5.8 补齐活动标签跟随：启动/resize/布局就绪后按 `.qa-tab[data-active=true]` 的位置精确调整 `.qa-list` 的 scrollLeft；实机关闭 1 个标签验证主键 47→46、独立墓碑键同步写入。
- v0.5.9 置顶会话：会话切换器新增「置顶会话」组，数据直接读 `ctx.workspaces.list.getSnapshot().pinnedSessionIds`，不改 DSH 置顶逻辑；行内图钉 + 分组标题双重标记；新增 `pinned switcher tests` 单测。
- v0.5.10 工作区标签：侧栏标签工具条 / 筛选面板 / 行尾胶囊 / 悬停快速查看 / 批量开合；原生工作区「⋯」菜单新增「编辑标签」（`ctx.contextMenus.register`，order 250）；补充工作区标签解析、AND 过滤、未标注、3 个上限、删除清理、批量开合跟随筛选等单测。
- v0.5.11 工作区标签修复：修正「workspaces.items 数量多于当前渲染行数」时工具条与行尾胶囊整体隐藏的误判（改为只看 DOM 行/嵌套组/搜索态）；编辑器补充删除标签（确认 + 清理 assignment + 墓碑）、重命名、五色预设 + 原生取色器 + hex 输入。
- v0.5.12 树视图与点击修复：工作区树展开时也显示工具条/筛选/行尾胶囊；过滤按节点自身标签判断，父组只要其下有匹配子组就保留为路径（自身会话行隐藏），不匹配的子树隐藏；批量开合只作用于筛选结果中的工作区。点胶囊时拦截 `pointerdown`/`mousedown`，避免侧栏焦点滚动把导航项移到鼠标下导致 click 落到「插件市场」；筛选后恢复列表与胶囊的滚动位置。
- v0.5.13 header 筛选：移除独立标签工具条，漏斗筛选按钮并入「工作区」header 图标行（激活蓝点 + 匹配数 tooltip），计数/批量开合移入筛选面板；面板标签、行尾 chip/快速查看 chip 都改为 toggle，再次点击取消当前标签筛选。
- v0.5.14 面板点击修复：面板标签不再依赖 click（会被宿主点击路径/重渲染吞掉），改为 document 捕获 pointerdown 直接 toggle；键盘/辅助技术用 detail=0 的 click 兜底；`window.__dshQuickAction.workspaceOrganizer().lastPanelClick` 与 `console.debug` 记录 tagId、before/after filter、changed、target，便于一次定位。
- v0.5.15 筛选语义：多个标签之间改为 OR（union），标签组与有未读/运行中/未标注/搜索之间保持 AND；同时更新面板标签组文案与 header 漏斗 tooltip，计数仍按实际匹配工作区计算。
- v0.6.0 按标签查看：筛选面板顶部新增视图切换（宿主默认 / 按标签查看）；开启后按首个标签重排原生 `groupSection`、插入可折叠组头（胶囊/计数/未读点），未标注置底、空标签组不渲染、筛选计数 N/M；关闭恢复宿主顺序；树/单列表/搜索暂停，拖拽期间暂停重排；修复筛选面板首个标签按钮不挂载的问题。
- v0.6.1 按标签查看补强：插件 dispose/停用时按宿主顺序恢复 section；组头读屏文案补充未读数量；单测补 dispose 恢复断言。
- v0.6.2 视图文案与组头：筛选面板视图名「按工作区」改为「宿主默认」（语义回到宿主原生列表）；标签组头名称改为与行尾 chip 同款的胶囊（复用 `.qa-ws-tag` 规格，保留箭头/计数/未读点），去掉独立色点。
- v0.6.3 外部打开恢复标签：关闭某个标签后，从看板「打开会话」、侧栏会话行等外部入口（宿主 `uiWorkspace.openSession`）再次打开该会话时，解除仅用于关闭瞬态的抑制标记，标签恢复并选中目标、标题跟随会话；补 `关闭标签后外部打开` 单测。
- v0.6.4 工作区标题行 isolation：给 header 增加 `isolation:isolate`，把筛选漏斗/待处理铃铛的 `z-index: 2/3` 收回侧栏局部 stacking context；commander 任务详情的 `.dshc-board{isolation:isolate}` 不再被这两个根级按钮压在下面，按钮与背景一起模糊。宿主菜单/插件 body 浮层不受影响。
- v0.6.5 搜索态筛选/通知图标对齐：搜索展开时漏斗/铃铛作为 `.search` pill 的 flex 子项排在输入框与 × 之间；query 非空时漏斗常驻；面板内点击不再触发宿主「搜索外点击收起」；收起延迟 230ms 回位。发布塔包 sha256 `922139194fca01e10de3ce7433583687a2e8c77c171b6628b936f8750573d3c4`，安装后需重启生效。
- v0.6.6 适配 DSH 0.3.0-rc.3：客户端 `inject` 增加 `'uiSession.sessionStatus'`（0.3.0 起该状态表是独立 Cordis 服务，不注入会被拒绝读取）；`engines.dsh` 增加 `"<0.4.0"`，版本门禁覆盖 0.3.0-rc.3。已在 DSH 0.3.0-rc3 隔离 profile 实机验证通过（2026-12-19）：会话标签条、工作区筛选面板、注意力铃铛、保持唤醒正常，无控制台错误。注意：DSH 0.2.2-rc.3 没有独立的 `uiSession.sessionStatus` 服务，需升级到 DSH 0.3.0-rc3 后再安装 v0.6.6。
- v0.7.1 DSH 0.3.0-rc.5 兼容声明：运行中的 rc.5 宿主实读 `include:quick-action` active，client 槽位 `conversation.chat.commandview`（`cmd`）、`conversation.composer.dock`（`shell-cmd-hint`）、`conversation.input.overlay`（`shell-cmd-terminal`）occupant 均 active；`engines.dsh` 改为 `<0.4.0 || >=0.3.0-rc.5 <0.4.0`（原范围在 includePrerelease 门禁下已覆盖 rc.5，显式补段让默认 semver 也认可 rc.5）。仅元数据，无运行时行为改动。
- v0.7.2 修复 DSH 0.3.0-rc.5「收起头部内容」失效：宿主 slot 锚点（`display:contents`）下 `conversationHeader()` 与 html 级隐藏选择器不再依赖 chat 父级/直系 `:has(> header)`；⌘⇧B 收起后 header 真正 `display:none`（76px），chat 上移到 44px，暗色 36px 渐变不再盖在未收起的 header 上。详见 `docs/diagnosis/2027-01-01-header-fix.md`。
- v0.7.0 合并 dsh-shell-cmd 0.3.20：可选 `/cmd` + 交互终端并入 quick-action，单一 client 模块 id / Host apply / main；旧历史标记与 slot key 保持不变；升级挂载/卸载旧包演练与隔离 web profile 实机验证见 `docs/verify/merge-0.7.0/REPORT.md`。
- 包本体在 `~/.dsh/profiles/desktop/node_modules/dsh-quick-action`，行插入由包内 `cordis.patch.yml` 提供；
- 旧的 vendor 克隆、`node_modules` 软链、profile `cordis.patch.yml` 里的手工 insert 段都已清理。

升级：

```sh
# 在本机用插件管理器（或面板）执行
plugin_manager install_bundle github:xx529/dsh-quick-action#vX.Y.Z
```

**不要**在 profile 的 `cordis.patch.yml` 里再手工 `insert: quick-action`：`insert` 不校验重复 id，会留下两条同 id 行。改完需要重启 DSH 才生效。

> 历史：早期 `plugin_manager install_bundle` 因 DSH 进程环境里的代理 `127.0.0.1:7897` 对 GitHub 报 `SSL_ERROR_SYSCALL` 而失败，当时改用「GitHub 克隆 + 软链 + 手工 insert」的等效安装；v0.2.6 推送后该问题消失，已恢复正式安装。
>
> **代理异常时的安装备注**：本机 DSH 进程曾出现 `install_bundle` 报 `connection to github.com timed out after 5000ms`（进程里的代理 `127.0.0.1:7897` 对 GitHub 不通，而 shell 去掉代理直连正常）。v0.2.7、v0.2.8 期间先用 `npm pack` 覆盖同步、再用内置 pnpm 直连（去掉代理环境变量后 `pnpm add github:xx529/dsh-quick-action#v0.2.8`）完成安装，`dependencies`、`pnpm-lock.yaml`、`node_modules` 三者已一致。

## 已知问题 / 待验证

- 「阅读收起」（输入框随滚动淡出）v0.2.5 重新启用，改用纯 `opacity`；v0.2.6 起在底部是审批/回答/计划待审卡片时禁用隐藏；v0.2.7 起**默认开启**；v0.2.20 起崩溃保护改为按「上次会话时长」判定（<2 分钟且连续两次才压制），并修复了误判把 streak 累加导致一直不开启的问题。若再出现渲染器黑屏，把 `localStorage["dsh-quick-action.readmode"]` 设为 `off`（或按 `⌘⇧H`），并回退该功能。
- 待处理卡片不隐藏的判定：DOM 标记 `[data-approval-key]` / `[data-question-key]` / `[data-plan-review-key]`（宿主插件稳定属性）+ 会话状态 `pendingInteraction` 双重兜底，两者任一命中即不隐藏。
- 左栏页脚的「切回原生视图」开关已按要求删除。



- 左栏页脚的「切回原生视图」开关注册在 `sidebar.footer.action`，在当前侧栏布局里没有渲染出来；暂时用上面的回退方式停用。
- 「需要你（回答/审批/计划评审）」与「完成未读」的角标已实现并有 controller 单测覆盖，但本次没有真实待审批/待回答会话可实测；等待中的视觉只做了代码层检查。
- agent-desktop 只能做 AXPress 语义点击，标签内的 × 关闭按钮未能在实机点击验证（快捷键切换、草稿生命周期已实机验证）。
