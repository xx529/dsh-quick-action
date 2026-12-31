// dsh-quick-action — browser half.
//
// One client, one native conversation. The strip never owns the sidebars and
// never replaces the native chat view: it only adds a tab row above the center
// column and asks the native navigation service to open a session.
//
// Status model (from ctx.uiSession.sessionStatus; DSH 0.3.0 split it into the
// separate injectable service `uiSession.sessionStatus`):
//   pendingInteraction.kind = "approval" | "question" | "plan-review"
//   running, completionUnread
//
// Empty-session model (from ctx.sessions.list):
//   a brand-new session is a persisted "blank" row with a real id. Native rules
//   show only the current blank. We keep that blank out of the persisted tab
//   list and render it as a shadow tab until it turns into a real session.

window.__ModuleLoader__.load({
  id: 'dsh-quick-action',
  factory: (require) => {
    var React = require('react');
    var KEY = 'dsh-quick-action.tabs.v1';
    // 独立墓碑键：旧版本只会整表覆盖 KEY，不会碰这个键；重启后靠它把被覆盖掉的关闭记录找回来。
    var CLOSED_KEY = 'dsh-quick-action.closed.v1';
    // 工作区标签（B 方案）：只存 workspaceId 与标签 id，不存 path/title，宿主重命名后仍然有效。
    var WS_KEY = 'dsh-quick-action.workspaces.v1';
    // 按标签查看（路线 A）：纯本地视图状态，只有开关与折叠；不写进标签数据。
    var TAGVIEW_KEY = 'dsh-quick-action.tagview.v1';
    var TAGVIEW_UNTAGGED = '__untagged__';
    var WS_TAG_LIMIT = 3;
    var WS_TAG_NAME_MAX = 24;
    var WS_COLORS = ['blue', 'violet', 'green', 'amber', 'gray'];
    var WS_DEFAULTS = {
      zh: [['client', '客户', 'blue'], ['plugin', '插件', 'violet'], ['research', '研究', 'green'], ['lab', '实验', 'amber'], ['system', '系统', 'gray']],
      en: [['client', 'Clients', 'blue'], ['plugin', 'Plugins', 'violet'], ['research', 'Research', 'green'], ['lab', 'Experiments', 'amber'], ['system', 'System', 'gray']]
    };
    var GLOBAL = '__dshQuickAction';
    var SOURCE = 'dsh-quick-action';

    var WORDS = {
      zh: {
        tabs: '会话标签', new: '新会话', unnamed: '未命名', close: '关闭标签',
        native: '切回原生视图', enable: '显示会话标签',
        running: '运行中', answer: '需要回答', approval: '需要审批', plan: '计划待审',
        unread: '已完成 · 未读', loading: '连接中', idle: '空闲',
        archived: '已归档，请先在左栏恢复', unavailable: '会话暂不可用', failed: '无法打开会话', noAttention: '目前没有需要处理的会话',
        hintSwitch: '切换会话', hintTabs: '跳到第 N 个标签', hintFocus: '聚焦输入框', hintNext: '跳到待处理', hintClose: '关闭当前标签',
        readOn: '阅读收起：已开启（上滚淡出输入框）', readOff: '阅读收起：已关闭', readPaused: '阅读收起：本次暂未启用（上次未正常退出），⌘⇧H 可开启',
        headerHidden: '会话头部：已隐藏（同一快捷键恢复）', headerShown: '会话头部：已显示', hintHeader: '隐藏/显示会话头部',
        hintIde: '切换 IDE 模式',
        hintPermission: '切换权限模式',
        awakeOn: '保持唤醒：已开启（阻止锁屏/休眠；DSH 关闭后自动失效）', awakeOff: '保持唤醒：已关闭', awakeUnsupported: '当前环境不支持保持唤醒', hintAwake: '保持唤醒',
        runningWord: '运行中', approvalWord: '待审批', answerWord: '待回答', planWord: '待评审', unreadWord: '未读', loadingWord: '连接中',
        add: '新建会话', markRead: '将完成未读标记为已读',
        wsAll: '全部', wsFilter: '筛选工作区', wsHasUnread: '有未读', wsRunning: '运行中', wsUntagged: '未标注',
        wsSearch: '搜索工作区…', wsCount: '{n} / {total} 个工作区', wsClear: '清除筛选', wsDone: '完成', wsOnly: '只看',
        wsView: '视图', wsViewGrouped: '宿主默认', wsViewTags: '按标签查看', wsViewTreeHint: '工作区树视图下不可用；切回「宿主默认」后自动恢复。', wsSearchHint: '搜索中：视图切换不可用；筛选条件会保留，退出搜索后应用到工作区列表。', wsTagViewGroupAria: '{name}，{n} 个工作区', wsTagViewUnread: '{n} 个工作区有未读/待处理',
        wsTags: '标签', wsTagsAny: '标签（任一）', wsTagAnyShort: '标签任一', wsEditTags: '编辑标签', wsClose: '关闭', wsAddTag: '新建标签', wsTagRename: '重命名', wsTagDelete: '删除', wsTagColor: '颜色', wsTagUsage: '{n} 个工作区', wsTagDeleteConfirm: '删除标签「{name}」？会从 {n} 个工作区移除，且不可撤销。', wsTagRenameSave: '保存', wsTagRenameCancel: '取消', wsTagCustomColor: '自定义颜色', wsTagHex: '#RRGGBB', wsTagColorInvalid: '请输入有效的十六进制颜色（如 #FF8800）', wsTagNewColor: '新标签颜色', wsTagColorFor: '「{name}」的颜色', wsTagRenamePlaceholder: '标签名称', wsTagName: '标签名称', wsTagLimit: '每个工作区最多 3 个标签', wsTagLimitReached: '已达到 3 个标签上限',
        wsTagDuplicate: '标签已存在', wsTagInvalid: '请输入 1–24 个字符的标签名', wsNoTags: '还没有标签',
        wsExpandAll: '全部展开', wsCollapseAll: '全部收起', wsBatchHint: '对当前筛选结果生效',
        wsSessions: '{n} 个会话', wsNoSessions: '暂无会话', wsNewSession: '新建会话',
        wsPath: '路径', wsCopyPath: '复制路径', wsCopied: '已复制', wsExpand: '展开', wsCollapse: '收起',
        wsColorBlue: '蓝', wsColorViolet: '紫', wsColorGreen: '绿', wsColorAmber: '琥珀', wsColorGray: '灰',
        switcherTitle: '搜索对话', switcherPlaceholder: '搜索对话…',
        switcherPinned: '置顶会话', switcherRunning: '运行中', switcherOpened: '已打开', switcherRecent: '最近使用',
        switcherEmpty: '没有找到对话', switcherEmptyHint: '换个标题关键词，或按 esc 关闭',
        switcherCurrent: '当前', switcherTotal: '{n} 个对话', switcherResults: '{n} 个结果',
        switcherHint: '↑↓ 选择 · ↵ 打开 · esc 关闭', hintSwitcher: '打开对话列表'
      },
      en: {
        tabs: 'Session tabs', new: 'New session', unnamed: 'Untitled', close: 'Close tab',
        native: 'Native view', enable: 'Show session tabs',
        running: 'Running', answer: 'Needs answer', approval: 'Needs approval', plan: 'Plan review',
        unread: 'Done · unread', loading: 'Connecting', idle: 'Idle',
        archived: 'Archived: restore it in the sidebar first', unavailable: 'Session unavailable', failed: 'Could not open session', noAttention: 'Nothing needs you right now',
        hintSwitch: 'switch sessions', hintTabs: 'jump to the Nth tab', hintFocus: 'focus the composer', hintNext: 'jump to what needs you', hintClose: 'close the current tab',
        readOn: 'Reading mode: on (composer fades when you scroll up)', readOff: 'Reading mode: off', readPaused: 'Reading mode: paused for this run after an unclean exit; Cmd/Ctrl+Shift+H turns it on',
        headerHidden: 'Conversation header: hidden (same shortcut restores)', headerShown: 'Conversation header: shown', hintHeader: 'hide/show conversation header',
        hintIde: 'toggle IDE mode',
        hintPermission: 'cycle permission mode',
        awakeOn: 'Keep awake: on (blocks lock/sleep; released when DSH closes)', awakeOff: 'Keep awake: off', awakeUnsupported: 'Keep awake is not supported in this environment', hintAwake: 'keep awake',
        runningWord: 'Running', approvalWord: 'Needs approval', answerWord: 'Needs answer', planWord: 'Plan review', unreadWord: 'Unread', loadingWord: 'Connecting',
        add: 'New session', markRead: 'Mark finished as read',
        wsAll: 'All', wsFilter: 'Filter workspaces', wsHasUnread: 'Has unread', wsRunning: 'Running', wsUntagged: 'Untagged',
        wsSearch: 'Search workspaces…', wsCount: '{n} / {total} workspaces', wsClear: 'Clear filters', wsDone: 'Done', wsOnly: 'Only',
        wsView: 'View', wsViewGrouped: 'Host default', wsViewTags: 'By tag', wsViewTreeHint: 'Unavailable in Workspace Tree; switch back to Host default to restore it.', wsSearchHint: 'Searching: view switching is unavailable; filters are kept and apply to the workspace list after you leave search.', wsTagViewGroupAria: '{name}, {n} workspaces', wsTagViewUnread: '{n} workspaces have unread or pending items',
        wsTags: 'Tags', wsTagsAny: 'Tags (any)', wsTagAnyShort: 'tags any', wsEditTags: 'Edit tags', wsClose: 'Close', wsAddTag: 'New tag', wsTagRename: 'Rename', wsTagDelete: 'Delete', wsTagColor: 'Color', wsTagUsage: '{n} workspaces', wsTagDeleteConfirm: 'Delete tag “{name}”? It will be removed from {n} workspaces and cannot be undone.', wsTagRenameSave: 'Save', wsTagRenameCancel: 'Cancel', wsTagCustomColor: 'Custom color', wsTagHex: '#RRGGBB', wsTagColorInvalid: 'Enter a valid hex color (e.g. #FF8800)', wsTagNewColor: 'New tag color', wsTagColorFor: 'Color for “{name}”', wsTagRenamePlaceholder: 'Tag name', wsTagName: 'Tag name', wsTagLimit: 'Up to 3 tags per workspace', wsTagLimitReached: 'Tag limit reached (3)',
        wsTagDuplicate: 'Tag already exists', wsTagInvalid: 'Enter a tag name of 1–24 characters', wsNoTags: 'No tags yet',
        wsExpandAll: 'Expand all', wsCollapseAll: 'Collapse all', wsBatchHint: 'applies to filtered workspaces',
        wsSessions: '{n} sessions', wsNoSessions: 'No sessions', wsNewSession: 'New session',
        wsPath: 'Path', wsCopyPath: 'Copy path', wsCopied: 'Copied', wsExpand: 'Expand', wsCollapse: 'Collapse',
        wsColorBlue: 'Blue', wsColorViolet: 'Violet', wsColorGreen: 'Green', wsColorAmber: 'Amber', wsColorGray: 'Gray',
        switcherTitle: 'Search sessions', switcherPlaceholder: 'Search sessions…',
        switcherPinned: 'Pinned', switcherRunning: 'Running', switcherOpened: 'Open', switcherRecent: 'Recent',
        switcherEmpty: 'No sessions found', switcherEmptyHint: 'Try another title, or press esc to close',
        switcherCurrent: 'Current', switcherTotal: '{n} sessions', switcherResults: '{n} results',
        switcherHint: '↑↓ select · ↵ open · esc close', hintSwitcher: 'open the session list'
      }
    };

    var AWAKE_ICON = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="8" cy="8" r="3.1" stroke="currentColor" stroke-width="1.3"/><path d="M8 1.3v1.7M8 13v1.7M1.3 8H3M13 8h1.7M3.2 3.2l1.2 1.2M11.6 11.6l1.2 1.2M3.2 12.8l1.2-1.2M11.6 4.4l1.2-1.2" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg>';
    var CSS = `
.qa-host{--qa-page:var(--dsw-alias-bg-base);--qa-surface:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--qa-page));--qa-line:var(--dsw-alias-border-l3);--qa-hover:color-mix(in srgb,var(--dsw-alias-label-primary) 10%,var(--qa-page));--qa-strip:var(--qa-page);--qa-run:var(--dsw-alias-state-business-primary);--qa-warn:var(--dsw-alias-state-warn-primary);--qa-plan:var(--dsw-alias-state-done-primary);--qa-done:var(--dsw-alias-state-success-primary);--qa-err:var(--dsw-alias-state-error-primary);--qa-ter:var(--dsw-alias-label-tertiary);--qa-sep:color-mix(in srgb,var(--dsw-alias-label-primary) 15%,transparent);box-sizing:border-box;flex:0 0 auto;min-width:0;max-width:100%;color:var(--dsw-alias-label-primary);background:var(--qa-page);font-family:inherit;font-size:14px;line-height:20px;-webkit-app-region:no-drag;padding-inline-start:var(--dsh-frame-leading-clearance,0px)}
.qa-host[hidden]{display:none!important}
[data-composer-seat]{transition:opacity .24s ease}
[data-composer-seat][data-qa-composer=hidden]{opacity:0!important;pointer-events:none!important}
.qa-strip{box-sizing:border-box;display:flex;align-items:stretch;min-width:0;height:44px;padding:8px 0 0 0;position:relative}
.qa-list{display:flex;flex:1 1 auto;min-width:0;gap:6px;padding:0 16px;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}
.qa-list::-webkit-scrollbar{display:none}
.qa-spacer{flex:1;min-width:8px;-webkit-app-region:drag}
.qa-fade{position:absolute;top:0;bottom:0;width:76px;pointer-events:none;opacity:0;transition:opacity .16s ease-out;z-index:2}
.qa-fade-right{right:0;background:linear-gradient(to right,transparent,var(--qa-strip) 72%)}
.qa-fade-left{left:0;background:linear-gradient(to left,transparent,var(--qa-strip) 72%)}
.qa-strip[data-more=right] .qa-fade-right,.qa-strip[data-more=both] .qa-fade-right{opacity:1}
.qa-strip[data-more=left] .qa-fade-left,.qa-strip[data-more=both] .qa-fade-left{opacity:1}
header[data-qa-header-hidden]{display:none!important}
html[data-qa-hide-header] [data-slot=main] [data-slot="conversation.header"] header[data-window-drag],html[data-qa-hide-header] [data-qa-page] header[data-window-drag]{display:none!important}
.qa-add{display:flex;align-items:center;justify-content:center;align-self:center;flex:0 0 auto;width:28px;height:28px;margin:0 0 0 4px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--qa-ter);cursor:pointer;-webkit-app-region:no-drag;z-index:4}
.qa-add:hover{background:var(--qa-hover);color:var(--dsw-alias-label-secondary)}
.qa-add svg{width:15px;height:15px;display:block}
.qa-readall{display:flex;align-items:center;justify-content:center;align-self:center;flex:0 0 auto;width:28px;height:28px;margin:0 6px 0 2px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--qa-ter);cursor:pointer;-webkit-app-region:no-drag;z-index:4}
.qa-readall:hover:not(:disabled){background:var(--qa-hover);color:var(--dsw-alias-label-secondary)}
.qa-readall:disabled{opacity:.35;cursor:default;background:transparent;color:var(--qa-ter)}
.qa-readall svg{width:16px;height:16px;display:block}
[data-qa-column]{min-height:0}
[data-qa-main]{flex:1 1 0!important;min-height:0!important;height:auto!important}
[data-qa-page]{--qa-surface:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-base))}
[data-qa-page] header[data-qa-header-surface]{background:var(--qa-surface);transition:background-color .18s ease-out}
[data-qa-page][data-qa-hero] header[data-window-drag]{display:none!important}
.qa-tab{box-sizing:border-box;position:relative;display:flex;align-items:stretch;flex:1 1 0;min-width:124px;max-width:260px;height:36px;border-radius:10px;color:var(--dsw-alias-label-secondary);background:transparent;transition:transform .18s cubic-bezier(.2,.8,.2,1),background-color .14s ease-out,border-radius .14s ease-out,color .14s ease-out;z-index:0}
.qa-tab[data-active=true]{background:var(--qa-surface);box-shadow:inset 0 1px 0 rgba(255,255,255,.07);color:var(--dsw-alias-label-primary);z-index:1;border-radius:10px 10px 0 0}
.qa-tail{position:absolute;bottom:0;width:16px;height:16px;pointer-events:none;display:none;z-index:0}
.qa-tab[data-active=true]:not([data-dragging=true]) .qa-tail{display:block}
.qa-tail-left{left:-15.5px}
.qa-tail-right{right:-15.5px}
.qa-tail svg{display:block;width:16px;height:16px;overflow:visible}
.qa-tail-fill{fill:var(--qa-surface)}
.qa-tail-line{display:none}
/* 相邻标签的 1px 淡分隔线；当前/悬浮标签及其相邻线自动隐藏 */
.qa-tab::after{content:"";position:absolute;left:-3.5px;top:10px;width:1px;height:16px;border-radius:1px;background:var(--qa-sep);pointer-events:none;display:none}
.qa-tab + .qa-tab::after{display:block}
.qa-tab[data-active=true]::after,.qa-tab:hover::after,.qa-tab[data-active=true] + .qa-tab::after,.qa-tab:hover + .qa-tab::after{display:none}
html[data-qa-hide-header] [data-qa-page]::after,[data-qa-page][data-qa-hero]::after{content:"";position:absolute;left:0;right:0;top:44px;height:36px;background:linear-gradient(to bottom,var(--qa-surface) 0,var(--qa-surface) 1px,var(--dsw-alias-bg-base) 1px,color-mix(in srgb,var(--dsw-alias-bg-base) 65%,transparent) 42%,transparent 100%);pointer-events:none;z-index:3}

/* 非当前标签 hover：内缩的圆角浅底，当前标签保持与页头同色 */
.qa-tab[data-active=false]:not([data-dragging=true])::before{content:"";position:absolute;left:0;right:0;top:0;bottom:0;border-radius:10px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);opacity:0;transition:opacity .14s ease-out;pointer-events:none}
.qa-tab[data-active=false]:not([data-dragging=true]):hover::before{opacity:1}
.qa-tab[data-active=false]:not([data-dragging=true]):hover{background:transparent}
.qa-tab[data-dragging=true]{border-radius:10px}
.qa-list[data-qa-dragging=true]{cursor:grabbing;user-select:none}
.qa-tab[data-dragging=true]{z-index:3;transition:none!important;background:color-mix(in srgb,var(--dsw-alias-label-primary) 8%,var(--qa-page));box-shadow:0 10px 26px rgba(0,0,0,.45),0 0 0 1px var(--qa-line)}
.qa-tab[data-dragging=true] .qa-tab-main{cursor:grabbing}
.qa-tab[data-dragging=true] .qa-close{display:none}
.qa-tab-main{position:relative;display:flex;flex-direction:row;align-items:center;justify-content:flex-start;flex:1;min-width:0;padding:0 24px 0 12px;border:0;background:none;color:inherit;font:inherit;text-align:left;cursor:pointer;border-radius:10px 10px 0 0}
.qa-tab-main:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:-3px}
@media (prefers-reduced-motion:reduce){.qa-tab{transition:none!important}.qa-title{animation:none!important;background:none!important;-webkit-text-fill-color:currentColor!important;opacity:1!important}.qa-tab[data-state=running] .qa-title,.qa-tab[data-state=loading] .qa-title{color:var(--qa-state)!important}.qa-tab[data-state=answer] .qa-title,.qa-tab[data-state=approval] .qa-title,.qa-tab[data-state=plan] .qa-title{color:var(--qa-text)!important}}
.qa-sep{display:none}
.qa-text{display:flex;flex-direction:column;align-items:flex-start;gap:0;min-width:0;max-width:100%}
.qa-title{display:block;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:13px;line-height:16px;color:var(--dsw-alias-label-secondary)}
/* 状态 = workspace 行的文字：状态词 + 颜色；运行中/待处理做文字扫光（走马灯）。 */
.qa-tab[data-active=true] .qa-title{color:var(--dsw-alias-label-primary)}
/* 状态 = 文本自身的扫光：workspace 行与标题都参与（不再有独立状态词/灯条）。 */
.qa-ws{display:block;max-width:100%;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:9.5px;line-height:12px;letter-spacing:.35px;color:var(--qa-ter)}
.qa-tab[data-active=true] .qa-ws{color:var(--dsw-alias-label-secondary)}
.qa-tab[data-state=running] .qa-title,.qa-tab[data-state=loading] .qa-title{background-image:linear-gradient(90deg,var(--qa-text,var(--qa-state)) 0%,var(--qa-text,var(--qa-state)) 36%,color-mix(in srgb,var(--qa-text,var(--qa-state)) 46%,var(--dsw-alias-label-primary)) 50%,var(--qa-text,var(--qa-state)) 64%,var(--qa-text,var(--qa-state)) 100%);background-size:220% 100%;-webkit-background-clip:text;background-clip:text;color:transparent;-webkit-text-fill-color:transparent;animation:qa-sweep 2.4s linear infinite}
.qa-tab[data-state=approval],.qa-tab[data-state=answer],.qa-tab[data-state=plan]{--qa-text:color-mix(in srgb,var(--qa-state) 72%,var(--dsw-alias-label-primary))}
.qa-tab[data-state=unread] .qa-title{color:var(--dsw-alias-label-primary);font-weight:600}
.qa-unread-dot{position:absolute;top:7px;right:26px;width:6px;height:6px;border-radius:50%;background:var(--qa-done);display:none;pointer-events:none;z-index:2}
.qa-tab[data-state=unread] .qa-unread-dot{display:block}
@keyframes qa-sweep{from{background-position:130% 0}to{background-position:-130% 0}}
.qa-tab[data-state=approval] .qa-title,.qa-tab[data-state=answer] .qa-title,.qa-tab[data-state=plan] .qa-title{color:var(--qa-text);animation:qa-breathe 2.8s ease-in-out infinite}
@keyframes qa-breathe{0%,100%{opacity:.58}50%{opacity:1}}
.qa-close{position:absolute;top:9px;right:6px;display:flex;align-items:center;justify-content:center;width:18px;height:18px;padding:0;border:0;border-radius:50%;background:transparent;color:var(--qa-ter);cursor:pointer;opacity:0;transition:opacity .12s ease-out,background-color .12s ease-out;-webkit-app-region:no-drag}
.qa-close svg{width:11px;height:11px;display:block}
.qa-tab:is(:hover,:focus-within) .qa-close{opacity:.7}
.qa-tab[data-active=true] .qa-close{opacity:.5}
.qa-tab:is(:hover,:focus-within) .qa-close:hover{opacity:1;background:var(--qa-hover)}
.qa-mode svg{display:block;width:18px;height:18px}
.qa-attn{position:absolute;z-index:2}
.qa-ws-head-filter{position:absolute;z-index:3;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--dsw-alias-label-tertiary);display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.qa-ws-head-filter:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-head-filter svg{display:block;width:16px;height:16px}
.qa-ws-head-filter .qa-ws-tool-dot{display:none;position:absolute;top:2px;right:2px;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary);box-shadow:0 0 0 1.5px var(--dsw-alias-bg-base)}
.qa-ws-head-filter[data-active=true] .qa-ws-tool-dot{display:block}
.qa-attn svg{display:block;width:16px;height:16px}
.qa-attn .qa-attn-dot{position:absolute;top:3px;right:1px;width:6px;height:6px;border-radius:50%;background:var(--dsw-alias-state-error-primary);box-shadow:0 0 0 1.5px color-mix(in srgb,#000 25%,var(--dsw-alias-bg-base))}
/* 搜索展开时，漏斗与铃铛作为搜索条里的尾部动作（排在输入框之后、× 之前），
   改回普通 flex 子项；几何由宿主的 search 弹性布局接管，不再绝对定位。 */
.qa-in-search{position:relative!important;left:auto!important;top:auto!important;right:auto!important;z-index:auto;flex:0 0 auto;margin-left:2px}
.qa-awake{display:flex;align-items:center;justify-content:center;width:28px;height:28px;padding:0;border:0;border-radius:8px;background:transparent;color:var(--qa-ter);cursor:pointer;-webkit-app-region:no-drag}
.qa-awake span{display:flex}
.qa-awake svg{display:block;width:16px;height:16px}
.qa-awake:hover{background:var(--qa-hover);color:var(--dsw-alias-label-secondary)}
.qa-awake[data-on=true]{color:var(--dsw-alias-state-business-primary)}
.qa-awake[data-on=true]:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 12%,transparent);color:var(--dsw-alias-state-business-primary)}
.qa-awake[data-unsupported=true]{opacity:.45;cursor:default}
/* ---------- 会话快速切换器（⌘J） ---------- */
.qa-switcher{position:fixed;inset:0;z-index:9999;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:2vh 2vw;background:rgba(0,0,0,.52);opacity:0;transition:opacity .12s ease-out;-webkit-app-region:no-drag;color:var(--dsw-alias-label-primary);font-family:inherit;font-size:14px;line-height:20px}
.qa-switcher[hidden]{display:none!important}
.qa-switcher[data-open=true]{opacity:1}
.qa-switcher-panel{box-sizing:border-box;width:640px;max-width:100%;max-height:72vh;display:flex;flex-direction:column;overflow:hidden;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-base));border:1px solid var(--dsw-alias-border-l3);border-radius:16px;box-shadow:0 24px 64px rgba(0,0,0,.55);opacity:0;transform:translateY(8px) scale(.98);transition:opacity .2s ease-out,transform .2s cubic-bezier(.2,.8,.2,1)}
.qa-switcher[data-open=true] .qa-switcher-panel{opacity:1;transform:none}
.qa-switcher[data-closing=true] .qa-switcher-panel{transition-duration:.14s}
.qa-switcher-search{display:flex;flex:0 0 auto;align-items:center;gap:10px;padding:18px 16px;border-bottom:1px solid var(--dsw-alias-border-l3)}
.qa-switcher-search svg{display:block;width:16px;height:16px;flex:0 0 auto;color:var(--dsw-alias-label-tertiary)}
.qa-switcher-input{flex:1 1 auto;min-width:0;border:0;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:15px;line-height:22px;outline:none;padding:0}
.qa-switcher-input::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.qa-switcher-kbd{flex:0 0 auto;padding:2px 6px;border:1px solid var(--dsw-alias-border-l3);border-radius:5px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent);color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:12px}
.qa-switcher-body{flex:1 1 auto;min-height:0;overflow-y:auto;overscroll-behavior:contain;padding:0 8px 4px;scrollbar-width:thin;position:relative}
.qa-switcher-group{margin-top:4px}
.qa-switcher-group-head{display:flex;align-items:center;gap:6px;padding:8px 8px 6px;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;letter-spacing:.5px}
.qa-switcher-group-head b{font-weight:500}
.qa-switcher-count{color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px;opacity:.7}
.qa-switcher-pin{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:12px;height:12px;color:var(--dsw-alias-label-tertiary)}
.qa-switcher-pin svg{display:block;width:12px;height:12px}
.qa-switcher-row .qa-switcher-pin{color:var(--dsw-alias-label-secondary)}
.qa-switcher-row[data-selected=true] .qa-switcher-pin{color:var(--dsw-alias-label-primary)}
.qa-switcher-row{display:flex;align-items:center;gap:10px;box-sizing:border-box;min-height:44px;padding:0 10px;border-radius:10px;cursor:pointer;color:var(--dsw-alias-label-secondary);user-select:none}
.qa-switcher-row:hover{background:color-mix(in srgb,var(--dsw-alias-label-primary) 6%,transparent)}
.qa-switcher-row[data-selected=true]{background:color-mix(in srgb,var(--dsw-alias-label-primary) 9%,transparent);color:var(--dsw-alias-label-primary)}
.qa-switcher-row[data-state=approval],.qa-switcher-row[data-state=answer]{--qa-sw-state:var(--dsw-alias-state-warn-primary)}
.qa-switcher-row[data-state=plan]{--qa-sw-state:var(--dsw-alias-state-done-primary)}
.qa-switcher-row[data-state=running],.qa-switcher-row[data-state=loading]{--qa-sw-state:var(--dsw-alias-state-business-primary)}
.qa-switcher-row[data-state=unread]{--qa-sw-state:var(--dsw-alias-state-success-primary)}
.qa-switcher-row[data-state=idle]{--qa-sw-state:var(--dsw-alias-label-tertiary)}
.qa-switcher-dot{flex:0 0 auto;width:6px;height:6px;border-radius:50%;background:var(--qa-sw-state,var(--dsw-alias-label-tertiary))}
/* 空闲会话不显示状态点；用 visibility 保留 6px 占位，避免标题左右跳动。 */
.qa-switcher-row[data-state=idle] .qa-switcher-dot{visibility:hidden}
.qa-switcher-name{flex:1 1 auto;min-width:0;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;font-size:14px;line-height:20px;color:inherit}
.qa-switcher-name mark{background:none;color:var(--dsw-alias-state-business-primary);font-weight:600}
.qa-switcher-ws mark{background:none;color:var(--dsw-alias-state-business-primary);font-weight:600}
.qa-switcher-badge{flex:0 0 auto;padding:1px 6px;border-radius:4px;background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent);color:var(--dsw-alias-state-business-primary);font-size:10px;line-height:14px;font-weight:500}
.qa-switcher-ws{flex:0 0 auto;max-width:140px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis;color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px;text-align:right}
.qa-switcher-foot{display:flex;flex:0 0 auto;align-items:center;gap:8px;padding:12px 16px;border-top:1px solid var(--dsw-alias-border-l3);color:var(--dsw-alias-label-tertiary);font-size:11px;line-height:16px}
.qa-switcher-spacer{flex:1 1 auto}
.qa-switcher-total{color:var(--dsw-alias-label-tertiary);opacity:.8}
.qa-switcher-empty{display:flex;flex-direction:column;align-items:center;justify-content:center;gap:8px;min-height:220px;padding:24px;color:var(--dsw-alias-label-tertiary);text-align:center}
.qa-switcher-empty svg{width:28px;height:28px;opacity:.55;color:var(--dsw-alias-label-tertiary)}
.qa-switcher-empty-title{color:var(--dsw-alias-label-secondary);font-size:14px;line-height:20px;font-weight:500}
.qa-switcher-empty-hint{font-size:12px;line-height:18px;color:var(--dsw-alias-label-tertiary)}
@media (prefers-reduced-motion:reduce){.qa-switcher,.qa-switcher-panel{transition:opacity .12s linear!important;transform:none!important}}
html[data-qa-switcher]{overflow:hidden}
/* ---------- 工作区标签 / 筛选（B 方案） ---------- */
.qa-ws-bar{display:flex;align-items:center;gap:6px;box-sizing:border-box;flex:0 0 auto;min-width:0;height:34px;padding:1px var(--dsh-sidebar-inline-padding,10px) 5px;color:var(--dsw-alias-label-secondary);font-family:inherit;font-size:11px;line-height:16px}
.qa-ws-bar[hidden]{display:none!important}
[data-qa-ws-hidden]{display:none!important}
.qa-ws-pills{display:flex;align-items:center;gap:4px;flex:1 1 auto;min-width:0;overflow-x:auto;overscroll-behavior-x:contain;scrollbar-width:none}
.qa-ws-pills::-webkit-scrollbar{display:none}
.qa-ws-pill{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto;height:22px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:20px;cursor:pointer;white-space:nowrap;transition:background-color .12s ease-out,border-color .12s ease-out,color .12s ease-out}
.qa-ws-pill:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-pill[data-active=true]{background:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 16%,transparent);border-color:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 42%,transparent);color:var(--dsw-alias-label-primary)}
.qa-ws-pill:focus-visible,.qa-ws-tool:focus-visible,.qa-ws-tag:focus-visible,.qa-ws-tag-more:focus-visible,.qa-tag-option:focus-visible,.qa-tag-swatch:focus-visible,.qa-ws-panel button:focus-visible,.qa-tag-editor button:focus-visible,.qa-tag-editor input:focus-visible{outline:2px solid var(--dsw-alias-state-business-primary);outline-offset:1px}
.qa-ws-dot{display:inline-block;flex:0 0 auto;width:6px;height:6px;border-radius:50%;background:var(--qa-ws-tag,var(--dsw-alias-label-tertiary))}
.qa-ws-pill[data-color=blue],.qa-ws-tag[data-color=blue],.qa-ws-dot[data-color=blue],.qa-ws-panel-tag[data-color=blue],.qa-tag-option[data-color=blue],.qa-tag-dot[data-color=blue],.qa-tag-swatch[data-color=blue]{--qa-ws-tag:var(--dsw-alias-state-business-primary)}
.qa-ws-pill[data-color=violet],.qa-ws-tag[data-color=violet],.qa-ws-dot[data-color=violet],.qa-ws-panel-tag[data-color=violet],.qa-tag-option[data-color=violet],.qa-tag-dot[data-color=violet],.qa-tag-swatch[data-color=violet]{--qa-ws-tag:var(--dsw-alias-state-done-primary)}
.qa-ws-pill[data-color=green],.qa-ws-tag[data-color=green],.qa-ws-dot[data-color=green],.qa-ws-panel-tag[data-color=green],.qa-tag-option[data-color=green],.qa-tag-dot[data-color=green],.qa-tag-swatch[data-color=green]{--qa-ws-tag:var(--dsw-alias-state-success-primary)}
.qa-ws-pill[data-color=amber],.qa-ws-tag[data-color=amber],.qa-ws-dot[data-color=amber],.qa-ws-panel-tag[data-color=amber],.qa-tag-option[data-color=amber],.qa-tag-dot[data-color=amber],.qa-tag-swatch[data-color=amber]{--qa-ws-tag:var(--dsw-alias-state-warn-primary)}
.qa-ws-pill[data-color=gray],.qa-ws-tag[data-color=gray],.qa-ws-dot[data-color=gray],.qa-ws-panel-tag[data-color=gray],.qa-tag-option[data-color=gray],.qa-tag-dot[data-color=gray],.qa-tag-swatch[data-color=gray]{--qa-ws-tag:var(--dsw-alias-label-tertiary)}
.qa-ws-tools{display:flex;align-items:center;gap:2px;flex:0 0 auto}
.qa-ws-count{flex:0 0 auto;min-width:34px;text-align:right;color:var(--dsw-alias-label-tertiary);font-variant-numeric:tabular-nums;font-size:10px;line-height:14px;white-space:nowrap}
.qa-ws-tool{position:relative;display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}
.qa-ws-tool:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-tool[data-active=true]{color:var(--dsw-alias-label-primary)}
.qa-ws-tool:disabled{opacity:.35;cursor:default}
.qa-ws-tool svg{display:block;width:14px;height:14px}
.qa-ws-tool-dot{display:none;position:absolute;top:2px;right:2px;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-business-primary)}
.qa-ws-tool[data-active=true] .qa-ws-tool-dot{display:block}
/* 行尾标签固定在原生「⋯ / +」右侧：有标签的行让操作区始终占位（仅悬停时可见），
   操作按钮出现时不会把标签往左推，悬停前后标签位置一致、可直接点击。 */
@media (hover: hover) {
  [class*="projectRow"]:has(> .qa-ws-tags) > [class*="rowActions"]{display:inline-flex;visibility:hidden}
  [class*="projectRow"]:has(> .qa-ws-tags):hover > [class*="rowActions"],
  [class*="projectRow"]:has(> .qa-ws-tags)[class*="menuOpen"] > [class*="rowActions"]{visibility:visible}
}
/* 行尾只露一个主标签 + N，完整标签在快速查看和编辑器里。 */
.qa-ws-tags{display:inline-flex;align-items:center;gap:3px;flex:0 0 auto;min-width:0;max-width:120px;margin-left:2px}
.qa-ws-tags[hidden]{display:none!important}
.qa-ws-tag{display:inline-flex;align-items:center;gap:4px;box-sizing:border-box;min-width:0;max-width:92px;height:18px;padding:0 6px;border:1px solid color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 30%,transparent);border-radius:999px;background:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 13%,transparent);color:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 72%,var(--dsw-alias-label-primary));font:inherit;font-size:10px;line-height:16px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;cursor:pointer}
.qa-ws-tag:hover{background:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 24%,transparent)}
.qa-ws-tag-more{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;height:18px;min-width:18px;padding:0 3px;border:0;border-radius:999px;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:10px;line-height:16px;cursor:pointer}
.qa-ws-tag-more:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-panel{position:fixed;z-index:10010;box-sizing:border-box;width:308px;max-width:calc(100vw - 16px);max-height:min(480px,calc(100vh - 24px));overflow:auto;padding:10px;border:1px solid var(--dsw-alias-border-l3);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-base));box-shadow:0 18px 44px rgba(0,0,0,.42);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px}
.qa-ws-panel[hidden]{display:none!important}
.qa-ws-panel-search{box-sizing:border-box;width:100%;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none}
.qa-ws-panel-search::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.qa-ws-panel-section{margin-top:10px}
.qa-ws-panel-label{display:block;margin-bottom:5px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px;letter-spacing:.4px}
.qa-ws-panel-tags{display:flex;flex-wrap:wrap;gap:4px}
.qa-ws-panel-tag{display:inline-flex;align-items:center;gap:5px;height:24px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:22px;cursor:pointer}
.qa-ws-panel-tag:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-panel-tag[data-active=true]{border-color:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 42%,transparent);background:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 16%,transparent);color:var(--dsw-alias-label-primary)}
.qa-ws-panel-toggles{display:flex;flex-wrap:wrap;gap:4px}
.qa-ws-toggle{height:24px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:22px;cursor:pointer}
.qa-ws-toggle:hover{background:var(--dsw-alias-interactive-bg-hover)}
.qa-ws-toggle[data-active=true]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent);color:var(--dsw-alias-label-primary)}
.qa-ws-panel-foot{display:flex;align-items:center;gap:8px;margin-top:12px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l3)}
.qa-ws-panel-count{flex:1 1 auto;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px}
.qa-ws-panel-btn{height:26px;padding:0 10px;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:24px;cursor:pointer}
.qa-ws-panel-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-panel-btn[data-primary=true]{border-color:transparent;background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base)}
.qa-ws-panel-btn[data-primary=true]:hover{background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 86%,#000)}
.qa-ws-panel-batch{white-space:nowrap;padding:0 7px;font-size:10px}
/* 按标签查看：筛选面板里的视图切换 + [role=tree] 内的标签组头 */
.qa-ws-panel-view{display:flex;gap:4px}
.qa-ws-view-btn{height:24px;padding:0 9px;border:1px solid var(--dsw-alias-border-l3);border-radius:999px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:22px;cursor:pointer}
.qa-ws-view-btn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.qa-ws-view-btn[data-active=true]{border-color:color-mix(in srgb,var(--dsw-alias-state-business-primary) 45%,transparent);background:color-mix(in srgb,var(--dsw-alias-state-business-primary) 16%,transparent);color:var(--dsw-alias-label-primary)}
.qa-ws-view-btn[disabled]{opacity:.45;cursor:not-allowed}
.qa-ws-view-btn[disabled]:hover{background:transparent}
.qa-ws-panel-hint{display:block;margin-top:6px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px}
.qa-ws-panel-hint[hidden]{display:none!important}
.qa-tv-head{display:flex;align-items:center;gap:6px;box-sizing:border-box;width:100%;height:26px;margin:8px 0 2px;padding:0 8px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:11px;line-height:16px;font-weight:600;text-align:left;cursor:pointer}
.qa-tv-head:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-secondary)}
.qa-tv-head[hidden]{display:none!important}
.qa-tv-caret{display:flex;flex:0 0 auto;align-items:center;justify-content:center;width:12px;height:12px;color:var(--dsw-alias-label-tertiary);transition:transform .15s ease}
.qa-tv-caret svg{display:block;width:10px;height:10px}
.qa-tv-head[aria-expanded=false] .qa-tv-caret{transform:rotate(-90deg)}
.qa-tv-tag{flex:0 1 auto;max-width:min(70%,200px);font-weight:400;cursor:inherit;pointer-events:none}
.qa-tv-meta{display:flex;flex:0 0 auto;align-items:center;gap:6px;margin-left:auto}
.qa-tv-unread{flex:0 0 auto;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-state-warn-primary)}
.qa-tv-unread[hidden]{display:none!important}
.qa-tv-count{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);font-size:10px;font-weight:400;font-variant-numeric:tabular-nums}
[data-qa-tv-hidden]{display:none!important}
.qa-ws-empty-note{margin-top:8px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px}
/* 悬停快速查看：挂在 body，避开宿主 800ms 的简易 hover card（更高层级覆盖）。 */
.qa-ws-card{position:fixed;z-index:10020;box-sizing:border-box;width:286px;max-width:calc(100vw - 16px);max-height:70vh;overflow:auto;padding:12px;border:1px solid var(--dsw-alias-border-l3);border-radius:12px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-base));box-shadow:0 20px 48px rgba(0,0,0,.45);color:var(--dsw-alias-label-primary);font-family:inherit;font-size:12px;line-height:18px}
.qa-ws-card[hidden]{display:none!important}
.qa-ws-card-title{display:block;font-size:14px;line-height:20px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qa-ws-card-path{display:block;box-sizing:border-box;width:100%;margin-top:2px;padding:0;border:0;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:10px;line-height:14px;text-align:left;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;cursor:copy}
.qa-ws-card-path:hover{color:var(--dsw-alias-label-secondary)}
.qa-ws-card-tags{display:flex;flex-wrap:wrap;gap:4px;margin-top:9px}
.qa-ws-card-tags .qa-ws-tag{cursor:pointer}
.qa-ws-card-meta{margin-top:9px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px}
.qa-ws-card-sessions{margin-top:8px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l3)}
.qa-ws-card-session{display:flex;align-items:center;gap:7px;width:100%;box-sizing:border-box;padding:3px 4px;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:16px;text-align:left;cursor:pointer}
.qa-ws-card-session:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-card-session-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qa-ws-card-session-dot{flex:0 0 auto;width:5px;height:5px;border-radius:50%;background:var(--dsw-alias-label-tertiary)}
.qa-ws-card-session[data-state=running] .qa-ws-card-session-dot,.qa-ws-card-session[data-state=loading] .qa-ws-card-session-dot{background:var(--dsw-alias-state-business-primary)}
.qa-ws-card-session[data-state=approval] .qa-ws-card-session-dot,.qa-ws-card-session[data-state=answer] .qa-ws-card-session-dot{background:var(--dsw-alias-state-warn-primary)}
.qa-ws-card-session[data-state=plan] .qa-ws-card-session-dot{background:var(--dsw-alias-state-done-primary)}
.qa-ws-card-session[data-state=unread] .qa-ws-card-session-dot{background:var(--dsw-alias-state-success-primary)}
.qa-ws-card-actions{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;padding-top:9px;border-top:1px solid var(--dsw-alias-border-l3)}
.qa-ws-card-btn{height:26px;padding:0 9px;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:24px;cursor:pointer}
.qa-ws-card-btn:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-ws-card-btn[data-primary=true]{border-color:transparent;background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base)}
.qa-ws-card-empty{color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px}
/* 标签编辑弹层（从原生「⋯」菜单打开）。 */
.qa-tag-editor-layer{position:fixed;inset:0;z-index:10030;display:flex;align-items:center;justify-content:center;box-sizing:border-box;padding:16px;background:rgba(0,0,0,.5);font-family:inherit;color:var(--dsw-alias-label-primary)}
.qa-tag-editor-layer[hidden]{display:none!important}
.qa-tag-editor{box-sizing:border-box;display:flex;flex-direction:column;width:430px;max-width:100%;max-height:84vh;padding:16px;border:1px solid var(--dsw-alias-border-l3);border-radius:14px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 4%,var(--dsw-alias-bg-base));box-shadow:0 26px 64px rgba(0,0,0,.55);font-size:12px;line-height:18px}
.qa-tag-editor-head{display:flex;align-items:flex-start;gap:8px;flex:0 0 auto}
.qa-tag-editor-heading{flex:1 1 auto;min-width:0}
.qa-tag-editor-title{display:block;font-size:15px;line-height:22px;font-weight:600}
.qa-tag-editor-sub{display:block;margin-top:1px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qa-tag-editor-close{display:flex;align-items:center;justify-content:center;flex:0 0 auto;width:24px;height:24px;padding:0;border:0;border-radius:6px;background:transparent;color:var(--dsw-alias-label-tertiary);cursor:pointer}
.qa-tag-editor-close:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-tag-editor-close svg{display:block;width:12px;height:12px}
.qa-tag-editor-list{flex:1 1 auto;min-height:0;max-height:300px;overflow:auto;margin-top:12px;display:flex;flex-direction:column;gap:3px}
.qa-tag-option{display:flex;align-items:center;gap:8px;flex:1 1 auto;min-width:0;width:auto;box-sizing:border-box;height:30px;padding:0 8px;border:1px solid transparent;border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;line-height:18px;text-align:left;cursor:pointer}
.qa-tag-option:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-tag-option[data-active=true]{border-color:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 36%,transparent);background:color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 13%,transparent);color:var(--dsw-alias-label-primary)}
.qa-tag-option:disabled{opacity:.38;cursor:default}
.qa-tag-row{display:flex;align-items:center;gap:3px;min-width:0}
.qa-tag-row-editing{background:color-mix(in srgb,var(--dsw-alias-label-primary) 5%,transparent);border-radius:7px;padding:2px}
.qa-tag-colorbtn{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;width:20px;height:26px;padding:0;border:0;border-radius:5px;background:transparent;cursor:pointer}
.qa-tag-colorbtn:hover{background:var(--dsw-alias-interactive-bg-hover)}
.qa-tag-colorbtn .qa-tag-dot{width:10px;height:10px;box-shadow:0 0 0 1px color-mix(in srgb,var(--qa-ws-tag,var(--dsw-alias-label-tertiary)) 45%,transparent)}
.qa-tag-usage{flex:0 0 auto;color:var(--dsw-alias-label-tertiary);font-size:9px;line-height:12px;white-space:nowrap}
.qa-tag-action{display:inline-flex;align-items:center;justify-content:center;flex:0 0 auto;min-width:22px;height:22px;padding:0 3px;border:0;border-radius:5px;background:transparent;color:var(--dsw-alias-label-tertiary);font:inherit;font-size:10px;cursor:pointer}
.qa-tag-action:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-tag-action svg{display:block;width:12px;height:12px}
.qa-tag-action-danger:hover{background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 14%,transparent);color:var(--dsw-alias-state-error-primary)}
.qa-tag-action-text{min-width:30px;height:26px;padding:0 5px}
.qa-tag-rename-input{flex:1 1 auto;min-width:0;height:26px;padding:0 7px;border:1px solid var(--dsw-alias-state-business-primary);border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none}
.qa-tag-confirm{display:flex;align-items:center;flex-wrap:wrap;gap:6px;margin-top:8px;padding:8px;border:1px solid color-mix(in srgb,var(--dsw-alias-state-error-primary) 40%,transparent);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-state-error-primary) 8%,transparent)}
.qa-tag-confirm[hidden]{display:none!important}
.qa-tag-confirm-text{flex:1 1 100%;color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.qa-tag-confirm-cancel,.qa-tag-confirm-delete{height:24px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:22px;cursor:pointer}
.qa-tag-confirm-delete{border-color:transparent;background:var(--dsw-alias-state-error-primary);color:var(--dsw-alias-bg-base)}
.qa-tag-confirm-cancel:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-tag-color-panel{display:flex;flex-direction:column;gap:7px;margin-top:10px;padding:9px;border:1px solid var(--dsw-alias-border-l3);border-radius:8px;background:color-mix(in srgb,var(--dsw-alias-label-primary) 3%,transparent)}
.qa-tag-color-panel[hidden]{display:none!important}
.qa-tag-color-panel-title{color:var(--dsw-alias-label-secondary);font-size:11px;line-height:16px}
.qa-tag-presets{display:flex;align-items:center;gap:8px}
.qa-tag-custom{display:flex;align-items:center;gap:5px}
.qa-tag-native-color{flex:0 0 auto;width:28px;height:26px;padding:1px;border:1px solid var(--dsw-alias-border-l3);border-radius:6px;background:transparent;cursor:pointer}
.qa-tag-hex{flex:1 1 auto;min-width:0;height:26px;padding:0 7px;border:1px solid var(--dsw-alias-border-l3);border-radius:6px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:11px;outline:none}
.qa-tag-hex::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.qa-tag-color-apply,.qa-tag-color-cancel{height:26px;padding:0 7px;border:1px solid var(--dsw-alias-border-l3);border-radius:6px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10px;cursor:pointer;white-space:nowrap}
.qa-tag-color-apply:hover,.qa-tag-color-cancel:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-tag-color-trigger{display:inline-flex;align-items:center;gap:5px;flex:0 0 auto;height:28px;padding:0 7px;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:10px;cursor:pointer;white-space:nowrap}
.qa-tag-color-trigger:hover{background:var(--dsw-alias-interactive-bg-hover)}
.qa-tag-color-trigger .qa-tag-dot{width:9px;height:9px}
.qa-tag-option-name{flex:1 1 auto;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.qa-tag-dot{display:inline-block;flex:0 0 auto;width:8px;height:8px;border-radius:50%;background:var(--qa-ws-tag,var(--dsw-alias-label-tertiary))}
.qa-tag-check{display:inline-flex;flex:0 0 auto;width:12px;height:12px;color:var(--dsw-alias-state-business-primary);opacity:0}
.qa-tag-option[data-active=true] .qa-tag-check{opacity:1}
.qa-tag-check svg{display:block;width:12px;height:12px}
.qa-tag-editor-hint{margin-top:8px;color:var(--dsw-alias-label-tertiary);font-size:10px;line-height:14px}
.qa-tag-form{display:flex;align-items:center;gap:6px;margin-top:10px;padding-top:10px;border-top:1px solid var(--dsw-alias-border-l3)}
.qa-tag-input{flex:1 1 auto;min-width:0;height:28px;padding:0 8px;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:transparent;color:var(--dsw-alias-label-primary);font:inherit;font-size:12px;outline:none}
.qa-tag-input::placeholder{color:var(--dsw-alias-label-tertiary);opacity:1}
.qa-tag-swatches{display:flex;align-items:center;gap:4px;flex:0 0 auto}
.qa-tag-swatch{width:16px;height:16px;padding:0;border:2px solid transparent;border-radius:50%;background:var(--qa-ws-tag,var(--dsw-alias-label-tertiary));cursor:pointer}
.qa-tag-swatch[data-active=true]{border-color:var(--dsw-alias-label-primary);box-shadow:0 0 0 1px var(--dsw-alias-bg-base) inset}
.qa-tag-add{height:28px;padding:0 9px;border:1px solid var(--dsw-alias-border-l3);border-radius:7px;background:transparent;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;line-height:26px;cursor:pointer;white-space:nowrap}
.qa-tag-add:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}
.qa-tag-error{min-height:14px;margin-top:5px;color:var(--dsw-alias-state-error-primary);font-size:10px;line-height:14px}
.qa-tag-editor-foot{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex:0 0 auto;margin-top:8px}
.qa-tag-done{height:28px;padding:0 14px;border:0;border-radius:7px;background:var(--dsw-alias-state-business-primary);color:var(--dsw-alias-bg-base);font:inherit;font-size:12px;line-height:28px;font-weight:500;cursor:pointer}
html[data-qa-tag-editor]{overflow:hidden}
`;

    // ================================================================
    // Optional shell sub-feature — merged from dsh-shell-cmd 0.3.20.
    // Marker strings, slot keys/ids, the userText rule id and CSS prefixes
    // intentionally keep their old dsh-shell-cmd names for history replay.
    // One module id (dsh-quick-action), one Host entry, one browser factory.
    // ================================================================
    var shellFeature = (function () {
      const h = React.createElement
      // dsh 0.2.2 起 docked composer 带 `will-change: transform`，成为 fixed 后代的
      // 包含块；宿主契约要求 `conversation.input.*` 里的 fixed 浮层 portal 到
      // document.body。缺失 react-dom 种子模块时退回旧的「渲染在插槽里」路径。
      let ReactDOM = null
      try {
        ReactDOM = require('react-dom')
      } catch {
        ReactDOM = null
      }

      const NS = 'dsh-shell-cmd'

      /** 文案字典：en 为兜底，zh 为中文界面。 */
      const en = {
        'status.running': 'Running…',
        'status.done': 'Done',
        'status.exit': 'exit {code}',
        'status.timedOut': 'Timed out',
        'status.aborted': 'Cancelled',
        'output.empty': '(no output)',
        'output.showAll': 'Show all {n} lines',
        'output.showLess': 'Collapse',
        'output.lines': '{n} lines',
        'output.truncated': 'output was truncated',
        'output.stderr': 'stderr included',
        'action.copy': 'Copy command and output',
        'action.copied': 'Copied',
        'action.copyFailed': 'Copy failed',
        'action.close': 'Close',
        'card.label': 'Shell command',
        'hint.active': 'Shell command mode: the command runs first, then the command and its output are sent to the model.',
        'terminal.title': 'Interactive terminal',
        'terminal.cwd': 'cwd {path}',
        'terminal.running': 'Running…',
        'terminal.idle': 'Ready',
        'terminal.sent': 'Sent to the model',
        'terminal.placeholder': 'Type a command and press Enter',
        'terminal.hint': 'Enter runs · Ctrl+C interrupts · Ctrl+Enter sends to the model · Esc closes',
        'terminal.send': 'Send to model (Ctrl+Enter)',
        'terminal.close': 'Close',
        'terminal.cancel': 'Interrupt',
        'terminal.empty': 'Run at least one command before sending.',
        'terminal.loading': 'Opening terminal…',
        'terminal.retry': 'Retry',
        'terminal.error.sessionNotFound': 'The session is not ready yet. Try again in a moment.',
        'terminal.error.busy': 'A command is still running. Wait for it to finish or interrupt it first.',
        'terminal.error.empty': 'Run at least one command before sending.',
        'terminal.error.unauthorized': 'Not authorized. Reload the page and try again.',
        'terminal.error.forbidden': 'The DSH host refused this request.',
        'terminal.error.badRequest': 'The DSH host rejected the terminal request as invalid.',
        'terminal.error.tooLarge': 'The request or its output is too large for the terminal.',
        'terminal.error.internal': 'The DSH host failed to handle the terminal request.',
        'terminal.error.network': 'Cannot reach the DSH host. Check the connection and try again.',
        'terminal.error.timeout': 'The DSH host did not answer in time. Try again.',
        'terminal.error.badResponse': 'The DSH host returned a response that could not be read.',
        'terminal.error.http': 'The DSH host answered with HTTP {status}.',
      }

      const zh = {
        'status.running': '执行中…',
        'status.done': '完成',
        'status.exit': '退出 {code}',
        'status.timedOut': '已超时',
        'status.aborted': '已取消',
        'output.empty': '（无输出）',
        'output.showAll': '展开全部 {n} 行',
        'output.showLess': '收起',
        'output.lines': '{n} 行',
        'output.truncated': '输出已截断',
        'output.stderr': '含 stderr',
        'action.copy': '复制命令与输出',
        'action.copied': '已复制',
        'action.copyFailed': '复制失败',
        'action.close': '关闭',
        'card.label': '终端命令',
        'hint.active': '终端命令模式：先执行命令，再把命令与输出一起发给模型。',
        'terminal.title': '交互终端',
        'terminal.cwd': 'cwd {path}',
        'terminal.running': '执行中…',
        'terminal.idle': '就绪',
        'terminal.sent': '已发送给模型',
        'terminal.placeholder': '输入命令后回车执行',
        'terminal.hint': 'Enter 执行 · Ctrl+C 中断 · Ctrl+Enter 发送给模型 · Esc 关闭',
        'terminal.send': '发送给模型 (Ctrl+Enter)',
        'terminal.close': '关闭',
        'terminal.cancel': '中断',
        'terminal.empty': '至少执行一条命令后才能发送。',
        'terminal.loading': '正在打开终端…',
        'terminal.retry': '重试',
        'terminal.error.sessionNotFound': '会话尚未就绪，请稍后重试。',
        'terminal.error.busy': '命令仍在执行，请等待结束或先中断。',
        'terminal.error.empty': '至少执行一条命令后才能发送给模型。',
        'terminal.error.unauthorized': '没有权限，请刷新页面后重试。',
        'terminal.error.forbidden': 'DSH 主机拒绝了该请求。',
        'terminal.error.badRequest': 'DSH 主机判定终端请求无效。',
        'terminal.error.tooLarge': '请求或输出超出终端上限。',
        'terminal.error.internal': 'DSH 主机处理终端请求时出错。',
        'terminal.error.network': '无法连接 DSH 主机，请检查连接后重试。',
        'terminal.error.timeout': 'DSH 主机响应超时，请重试。',
        'terminal.error.badResponse': 'DSH 主机返回了无法解析的响应。',
        'terminal.error.http': 'DSH 主机返回 HTTP {status}。',
      }

      /** 卡片与交互终端样式；颜色一律走宿主主题令牌，明暗主题自动跟随。 */
      const CSS = `
  .dsc-card {
    display: block;
    margin: 2px 0;
    border: 1px solid var(--dsw-alias-border-l1);
    border-radius: 10px;
    background: var(--dsw-alias-bg-layer-1);
    overflow: hidden;
    font-size: 12px;
  }
  /* 带标记的 /cmd 结果消息（user 气泡）里只有终端卡片：让宿主气泡退成透明容器。 */
  .dsc-user-card {
    display: block;
    width: 100%;
    min-width: 0;
  }
  [data-message-bubble]:has([data-shell-cmd-message-card]) {
    box-sizing: border-box;
    display: block;
    width: 100%;
    max-width: 100%;
    padding: 0;
    border: 0;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
  }
  [data-message-bubble]:has([data-shell-cmd-message-card]) > * {
    display: block;
    width: 100%;
    min-width: 0;
  }
  /*
   * 宿主把用户消息放在右对齐的 fit-content 列里（userStack 有 82% / 0.702 倍内容宽度的
   * max-width）。卡片需要像 command 卡片那样铺满整行：把承载气泡的父级撑到 100%，
   * 并解除 max-width 限制；只匹配「直接包裹卡片气泡」的父级，不影响普通消息。
   */
  div:has(> [data-message-bubble]:has([data-shell-cmd-message-card])) {
    box-sizing: border-box;
    width: 100%;
    max-width: 100%;
    align-items: stretch;
  }
  .dsc-head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 8px 10px;
  }
  .dsc-glyph {
    flex: none;
    display: flex;
    align-items: center;
    color: var(--dsw-alias-label-secondary);
    margin-top: 1px;
  }
  .dsc-cmd {
    flex: 1 1 auto;
    min-width: 0;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    line-height: 1.55;
    color: var(--dsw-alias-label-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .dsc-prompt {
    color: var(--dsw-alias-label-secondary);
    user-select: none;
  }
  .dsc-pill {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 1px 7px;
    border-radius: 999px;
    border: 1px solid var(--dsw-alias-border-l1);
    font-size: 11px;
    line-height: 18px;
    color: var(--dsw-alias-label-secondary);
    white-space: nowrap;
  }
  .dsc-pill[data-tone="success"] { color: var(--dsw-alias-state-success-primary); }
  .dsc-pill[data-tone="error"] { color: var(--dsw-alias-state-error-primary); }
  .dsc-pill[data-tone="warn"] { color: var(--dsw-alias-state-warn-primary); }
  .dsc-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: currentColor;
    animation: dsc-pulse 1.1s ease-in-out infinite;
  }
  @keyframes dsc-pulse { 0%, 100% { opacity: 0.35; } 50% { opacity: 1; } }
  @media (prefers-reduced-motion: reduce) { .dsc-dot { animation: none; } }
  .dsc-body-wrap {
    border-top: 1px solid var(--dsw-alias-border-l1);
    background: var(--dsw-alias-bg-layer-2);
  }
  .dsc-body {
    box-sizing: border-box;
    margin: 0;
    padding: 8px 10px;
    max-height: 320px;
    overflow: auto;
    /* 滚到边界后不要继续把滚动链传给对话列表 */
    overscroll-behavior: contain;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.55;
    color: var(--dsw-alias-label-primary);
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    tab-size: 2;
  }
  .dsc-body:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
  .dsc-body-empty { color: var(--dsw-alias-label-secondary); }
  .dsc-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 4px 8px;
    border-top: 1px solid var(--dsw-alias-border-l1);
    background: var(--dsw-alias-bg-layer-1);
  }
  .dsc-note {
    flex: 1 1 auto;
    min-width: 0;
    font-size: 11px;
    color: var(--dsw-alias-label-secondary);
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .dsc-btn {
    flex: none;
    appearance: none;
    border: 1px solid var(--dsw-alias-border-l1);
    border-radius: 6px;
    background: transparent;
    color: var(--dsw-alias-label-secondary);
    font-size: 11px;
    line-height: 18px;
    padding: 0 7px;
    cursor: pointer;
  }
  .dsc-btn:hover { background: var(--dsw-alias-bg-layer-2); color: var(--dsw-alias-label-primary); }
  .dsc-btn:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: 1px; }
  /* 「展开全部」：大卡片模态（背景模糊、可滚动、Esc / 点遮罩关闭）。 */
  .dsc-expand-backdrop {
    box-sizing: border-box;
    position: fixed;
    inset: 0;
    z-index: 240;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 32px;
    background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.45));
    -webkit-backdrop-filter: blur(8px) saturate(120%);
    backdrop-filter: blur(8px) saturate(120%);
    animation: dsc-fade-in 140ms ease-out;
  }
  .dsc-expand-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: min(940px, 100%);
    max-height: min(86vh, 860px);
    background: var(--dsw-alias-bg-layer-1);
    border: 1px solid var(--dsw-alias-border-l2);
    border-radius: 14px;
    box-shadow: var(--dsw-shadow-lv3, 0 18px 48px #0007);
    overflow: hidden;
    font-size: 12.5px;
    animation: dsc-pop-in 160ms cubic-bezier(0.2, 0.8, 0.2, 1);
  }
  .dsc-expand-head {
    display: flex;
    align-items: flex-start;
    gap: 8px;
    padding: 10px 14px;
    border-bottom: 1px solid var(--dsw-alias-border-l1);
  }
  .dsc-expand-close { padding: 0 6px; }
  .dsc-expand-body {
    box-sizing: border-box;
    flex: 1 1 auto;
    min-height: 0;
    margin: 0;
    padding: 12px 14px;
    overflow: auto;
    overscroll-behavior: contain;
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    line-height: 1.6;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
    tab-size: 2;
  }
  .dsc-expand-body:focus-visible { outline: 2px solid var(--dsw-alias-brand-primary); outline-offset: -2px; }
  .dsc-expand-body-empty { color: var(--dsw-alias-label-secondary); }
  .dsc-expand-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-top: 1px solid var(--dsw-alias-border-l1);
    background: var(--dsw-alias-bg-layer-1);
  }
  @keyframes dsc-fade-in { from { opacity: 0; } to { opacity: 1; } }
  @keyframes dsc-pop-in { from { opacity: 0; transform: translateY(6px) scale(0.985); } to { opacity: 1; transform: none; } }
  @media (prefers-reduced-motion: reduce) {
    .dsc-expand-backdrop, .dsc-expand-card { animation: none; }
  }
  .dsc-hint {
    display: inline-flex;
    align-items: center;
    gap: 6px;
    max-width: 100%;
    margin-top: 4px;
    padding: 2px 9px;
    border: 1px solid var(--dsw-alias-border-l1);
    border-radius: 999px;
    background: var(--dsw-alias-bg-layer-1);
    color: var(--dsw-alias-label-secondary);
    font-size: 11.5px;
    line-height: 18px;
  }
  .dsc-hint-dot {
    width: 6px;
    height: 6px;
    border-radius: 50%;
    background: var(--dsw-alias-state-success-primary);
    animation: dsc-pulse 1.1s ease-in-out infinite;
  }
  @media (prefers-reduced-motion: reduce) { .dsc-hint-dot { animation: none; } }
  .dsc-hint-text { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .dsc-term-backdrop {
    box-sizing: border-box;
    position: fixed;
    inset: 0;
    z-index: 200;
    display: flex;
    align-items: center;
    justify-content: center;
    padding: 24px;
    background: var(--dsw-alias-bg-mask-1, rgba(0, 0, 0, 0.45));
    -webkit-backdrop-filter: blur(3px);
    backdrop-filter: blur(3px);
  }
  .dsc-term-card {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    width: min(860px, 100%);
    max-height: min(82vh, 720px);
    background: var(--dsw-alias-bg-layer-1);
    border: 1px solid var(--dsw-alias-border-l2);
    border-radius: 12px;
    box-shadow: var(--dsw-shadow-lv3, 0 12px 32px #0006);
    overflow: hidden;
    font-size: 12px;
  }
  .dsc-term {
    box-sizing: border-box;
    display: flex;
    flex-direction: column;
    flex: 1 1 auto;
    min-height: 0;
    background: var(--dsw-alias-bg-layer-1);
    overflow: hidden;
    font-size: 12px;
  }
  .dsc-term-head {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px;
    border-bottom: 1px solid var(--dsw-alias-border-l1);
    color: var(--dsw-alias-label-secondary);
  }
  .dsc-term-title { flex: none; font-weight: 600; font-size: 12.5px; color: var(--dsw-alias-label-primary); }
  .dsc-term-cwd {
    flex: 1 1 auto;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 11px;
  }
  .dsc-term-status {
    flex: none;
    display: inline-flex;
    align-items: center;
    gap: 5px;
    padding: 1px 7px;
    border-radius: 999px;
    border: 1px solid var(--dsw-alias-border-l1);
    font-size: 11px;
    line-height: 18px;
    white-space: nowrap;
  }
  .dsc-term-status[data-tone="running"] { color: var(--dsw-alias-state-warn-primary); }
  .dsc-term-status[data-tone="sent"] { color: var(--dsw-alias-state-success-primary); }
  .dsc-term-body {
    display: block;
    flex: 1 1 auto;
    min-height: 160px;
    height: 340px;
    margin: 0;
    padding: 10px 12px;
    overflow: auto;
    background: var(--dsw-alias-bg-layer-2);
    color: var(--dsw-alias-label-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12px;
    line-height: 1.5;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
  .dsc-term-body-empty { color: var(--dsw-alias-label-secondary); }
  .dsc-term-error {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 6px 12px;
    border-top: 1px solid var(--dsw-alias-border-l1);
    color: var(--dsw-alias-state-error-primary);
    font-size: 11.5px;
  }
  .dsc-term-error-text { flex: 1 1 auto; min-width: 0; overflow-wrap: anywhere; }
  .dsc-term-foot {
    display: flex;
    align-items: center;
    gap: 8px;
    padding: 8px 12px 4px;
    border-top: 1px solid var(--dsw-alias-border-l1);
  }
  .dsc-term-prompt {
    flex: none;
    color: var(--dsw-alias-state-success-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
  }
  .dsc-term-input {
    flex: 1 1 auto;
    min-width: 0;
    appearance: none;
    border: none;
    outline: none;
    background: transparent;
    color: var(--dsw-alias-label-primary);
    font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace;
    font-size: 12.5px;
    padding: 2px 0;
  }
  .dsc-term-input[readonly] { color: var(--dsw-alias-label-secondary); }
  /* 交互终端是终端式输入行，只保留光标，不要浏览器/主题画的焦点环。
     外部 web 主题（如 dsh-markdown-xyy 的用户主题）会用
     :where(input:focus-visible){ outline: 2px solid accent !important }
     给全站输入框加环；普通 outline:none 压不住 !important，这里用更高的
     类+伪类特异性 + !important 显式退出。 */
  .dsc-term-input:focus,
  .dsc-term-input:focus-visible {
    outline: none !important;
    outline-offset: 0 !important;
    box-shadow: none;
  }
  .dsc-term-hint {
    padding: 0 12px 8px;
    color: var(--dsw-alias-label-secondary);
    font-size: 11px;
    line-height: 16px;
  }
  .dsc-term-note { padding: 4px 12px; color: var(--dsw-alias-state-success-primary); font-size: 11.5px; }
  `

      /** 注入卡片样式，返回卸载清理函数。 */
      function insertStyle() {
        const el = document.createElement('style')
        el.setAttribute('data-plugin-css', 'dsh-shell-cmd/card.css')
        el.textContent = CSS
        document.head.appendChild(el)
        return () => {
          el.remove()
        }
      }

      // ---- 模态定位：把遮罩限制在「会话区域」内 --------------------------------
      //
      // 宿主把 `conversation.input.overlay` 渲染在会话输入框里。模态若用
      // `position: fixed; inset: 0` 会铺满整个窗口：一旦右侧拉出侧栏（原生右栏
      // `sidebar.right`，或 better-sidebar 这类悬浮在会话区之上的侧栏），卡片右侧
      // 就会被压在侧栏下面。改成按会话区域定位后：
      // - 基准 = 插槽锚点最近的 `[data-conversation-content]` 祖先（宿主会话正文，
      //   右侧栏参与布局挤压时会跟着变窄）；找不到时退化为整个视口；
      // - 右边界再收窄到「贴右缘且可见」的侧栏浮层左缘，覆盖侧栏悬浮在会话区
      //   之上、不参与布局挤压的情况；
      // - `position: fixed` 的包含块未必是视口（宿主祖先可能带 transform / contain），
      //   所以先量一次自身矩形作为坐标原点，再按「目标矩形 - 原点」换算。
      //
      // dsh 0.2.2 起 docked composer（`composerSeat`）带 `will-change: transform`，
      // 成为 fixed 后代的包含块；若仍渲染在插槽里，`inset:0` 只覆盖输入框，
      // 会话区矩形也会被夹到输入框范围内。因此遮罩必须 portal 到 document.body，
      // 插槽里只保留一个隐藏锚点用于定位会话正文（宿主 README 的
      // 「fixed 浮层 portal 到 document body」契约）。

      /** 会话正文（聊天区）锚点；宿主 ui-conversation 的稳定 DOM 标记。 */
      const SESSION_ANCHOR_SELECTOR = '[data-conversation-content]'
      /** 原生右侧栏展开态的容器。 */
      const RIGHT_PANEL_SELECTOR = '[data-sidebar-right-panel][data-sidebar-right-open]'
      /** 浮层式侧栏（如 better-sidebar）的宿主层。 */
      const RIGHT_PANEL_HOST_SELECTOR = '[data-dsh-panel-host]'

      /**
       * 收集「贴在窗口右缘的可见侧栏」，用于收窄模态右边界。
       * @param {HTMLElement} overlay 模态遮罩自身（跳过自身与祖先）
       * @returns {Element[]}
       */
      function collectRightPanels(overlay) {
        const panels = []
        const push = (node) => {
          if (node === null || typeof node !== 'object' || node.nodeType !== 1) return
          if (node === overlay || node.contains(overlay) || overlay.contains(node)) return
          panels.push(node)
        }
        for (const node of document.querySelectorAll(RIGHT_PANEL_SELECTOR)) push(node)
        for (const host of document.querySelectorAll(RIGHT_PANEL_HOST_SELECTOR)) {
          // 退化模式下面板本身就是宿主；正常模式下宿主是全屏定位层，面板是其子节点。
          if (host.hasAttribute('data-dsh-panel-host-degraded')) {
            push(host)
            continue
          }
          for (const child of Array.from(host.children)) push(child)
        }
        return panels
      }

      /**
       * 计算模态应占用的会话区域矩形（视口坐标）。
       * @param {HTMLElement} overlay 模态遮罩自身（仅用于排除右侧栏面板）
       * @param {Element | null} anchor 会话正文锚点（`[data-conversation-content]`）
       * @param {{ left: number, top: number, right: number, bottom: number }} viewport
       *   `position: fixed` 实际包含块的视口矩形（默认 = 视口）
       * @returns {{ left: number, top: number, right: number, bottom: number }}
       */
      function resolveSessionFrame(overlay, anchor, viewport) {
        let frame = { ...viewport }
        if (anchor !== null && anchor !== undefined && typeof anchor.getBoundingClientRect === 'function') {
          const rect = anchor.getBoundingClientRect()
          if (rect.width >= 240 && rect.height >= 200) {
            frame = { left: rect.left, top: rect.top, right: rect.right, bottom: rect.bottom }
          }
        }
        frame.left = Math.max(viewport.left, frame.left)
        frame.top = Math.max(viewport.top, frame.top)
        frame.right = Math.min(viewport.right, frame.right)
        frame.bottom = Math.min(viewport.bottom, frame.bottom)
        // 只认贴右缘、够大、与会话区竖向重叠的面板；避免误伤浮动小工具条。
        const minPanelLeft = frame.left + (frame.right - frame.left) * 0.3
        for (const panel of collectRightPanels(overlay)) {
          const rect = panel.getBoundingClientRect()
          if (rect.width < 120 || rect.height < 120) continue
          if (rect.right < viewport.right - 8) continue
          if (rect.bottom <= frame.top || rect.top >= frame.bottom) continue
          if (rect.left < minPanelLeft) continue
          if (rect.left < frame.right) frame.right = rect.left
        }
        return frame
      }

      /**
       * 清空内联定位并量出 `position: fixed` 包含块原点（视口坐标 + 尺寸）。
       * 默认就是视口；宿主祖先带 transform / contain 时会是那个祖先。
       * @param {HTMLElement} overlay 模态遮罩自身
       */
      function measureFrameOrigin(overlay) {
        overlay.style.left = ''
        overlay.style.right = ''
        overlay.style.top = ''
        overlay.style.bottom = ''
        overlay.style.width = ''
        overlay.style.height = ''
        const rect = overlay.getBoundingClientRect()
        return { left: rect.left, top: rect.top, width: rect.width, height: rect.height }
      }

      /**
       * 把遮罩对齐到会话区域（右侧拉出侧栏时卡片随之变窄 / 左移，不会被遮挡）。
       * @param {HTMLElement} overlay 模态遮罩自身
       * @param {{ left: number, top: number, width: number, height: number }} origin
       *   `measureFrameOrigin` 的结果
       * @param {Element | null} anchor 会话正文锚点
       */
      function applySessionFrame(overlay, origin, anchor) {
        const viewport = {
          left: origin.left,
          top: origin.top,
          right: origin.left + origin.width,
          bottom: origin.top + origin.height,
        }
        const frame = resolveSessionFrame(overlay, anchor, viewport)
        overlay.style.left = `${frame.left - viewport.left}px`
        overlay.style.top = `${frame.top - viewport.top}px`
        overlay.style.right = 'auto'
        overlay.style.bottom = 'auto'
        overlay.style.width = `${Math.max(0, frame.right - frame.left)}px`
        overlay.style.height = `${Math.max(0, frame.bottom - frame.top)}px`
      }

      /** 清掉模态上的内联定位（关闭 / 卸载时恢复 CSS 里的 inset:0 兜底）。 */
      function clearSessionFrame(overlay) {
        overlay.style.left = ''
        overlay.style.right = ''
        overlay.style.top = ''
        overlay.style.bottom = ''
        overlay.style.width = ''
        overlay.style.height = ''
      }

      /** 尾部状态标记行 → 结构化状态。标记由 Host 半端在文本末尾追加。 */
      const MARKER_RE =
        /^\[(?:exit code: (\d+)|timed out after (\d+)ms|aborted|killed by signal: ([^\]\n]+)|output truncated before display|some output was truncated by the executor)\]$/

      /**
       * 从命令输出文本中剥离尾部状态标记。
       * @param {string} text `CommandNode.outcome.text`
       * @returns {{ body: string, exitCode: number | null, timedOut: boolean, aborted: boolean, signal: string | null, truncated: boolean }}
       */
      function parseCommandText(text) {
        const lines = String(text ?? '').split('\n')
        const state = { exitCode: null, timedOut: false, aborted: false, signal: null, truncated: false }
        while (lines.length > 0) {
          const match = MARKER_RE.exec(lines[lines.length - 1])
          if (match === null) break
          if (match[1] !== undefined) state.exitCode = Number(match[1])
          else if (match[2] !== undefined) state.timedOut = true
          else if (lines[lines.length - 1] === '[aborted]') state.aborted = true
          else if (match[3] !== undefined) state.signal = match[3]
          else state.truncated = true
          lines.pop()
        }
        return { body: lines.join('\n'), ...state }
      }

      /**
       * `/cmd` 结果 user 消息的首行标记（与 Host 的 `USER_MESSAGE_MARKER` 一致）。
       * 聊天里的 user 消息带这个标记时，把整个气泡渲染成终端卡片。
       */
      const USER_MESSAGE_MARKER = '[[dsh-shell-cmd:message]]'

      /** 消息末尾的元数据前缀（与 Host 的 `USER_CARD_META` 一致）。 */
      const USER_CARD_META = '[[dsh-shell-cmd:card]]'

      /** UserText 规则 ID，同时也是 `conversation.user.text.node` 的 key。 */
      const USER_CARD_RULE_ID = 'shell-cmd-card'

      /**
       * 解析带标记的 user 消息，取出卡片需要的命令与输出正文。
       *
       * 消息形态（Host `composeModelText` 生成，首行是标记）：
       * ```text
       * [[dsh-shell-cmd:message]]
       *
       * The user ran the following shell command…
       * $ git pull
       * cwd: /path
       * exit: 0
       *
       * <输出正文 + 状态标记>
       * [[dsh-shell-cmd:card]]{"command":"git pull","bodyStart":184,"truncated":false}
       * ```
       * 解析失败（例如旧版本消息 / 手工粘贴的标记）返回 `null`，规则不匹配，
       * 气泡退回普通文本渲染，不会吞掉用户输入。
       *
       * @param {unknown} raw 消息正文
       * @returns {{ command: string, body: string } | null}
       */
      function parseUserCommandText(raw) {
        if (typeof raw !== 'string' || raw.length === 0) return null
        if (!raw.startsWith(USER_MESSAGE_MARKER)) return null
        const metaIndex = raw.lastIndexOf(`\n${USER_CARD_META}`)
        if (metaIndex < 0) return null
        let meta = null
        try {
          meta = JSON.parse(raw.slice(metaIndex + 1 + USER_CARD_META.length))
        } catch {
          return null
        }
        if (meta === null || typeof meta !== 'object') return null
        const command = typeof meta.command === 'string' ? meta.command : ''
        if (command.trim().length === 0) return null
        const bodyStart = Number.isInteger(meta.bodyStart) ? meta.bodyStart : -1
        if (bodyStart < 0 || bodyStart > metaIndex) return null
        let body = raw.slice(bodyStart, metaIndex)
        // 传输层的截断提示只对模型有意义；卡片用状态标记表达。
        // `/cmd` 输出与交互终端 transcript 各有一种措辞。
        body = body.replace('\n\n[the output above was truncated for transport]', '')
        body = body.replace('\n\n[the transcript above was truncated for transport]', '')
        if (meta.truncated === true) body = `${body.replace(/\s+$/u, '')}\n[output truncated for display]`
        return { command, body }
      }

      /**
       * UserText 规则：整条带标记的 user 消息替换为终端卡片节点。
       *
       * 从 `0` 开始匹配、吃掉整段文本；`order` 取负值以在同起点（trim 空白）时胜出。
       * 只有 Host 生成的新式 `/cmd` 结果消息会命中，普通用户输入不受影响。
       */
      const userCommandCardRule = {
        id: USER_CARD_RULE_ID,
        order: -1000,
        match(text, from) {
          if (from !== 0) return undefined
          const card = parseUserCommandText(text)
          if (card === null) return undefined
          return { id: USER_CARD_RULE_ID, start: 0, end: text.length, data: card }
        },
      }

      /** 终端小图标（纯装饰）。 */
      function TerminalGlyph() {
        return h(
          'svg',
          { width: 14, height: 14, viewBox: '0 0 16 16', 'aria-hidden': 'true', focusable: 'false' },
          h('path', {
            d: 'M2.5 3.5h11a1 1 0 0 1 1 1v7a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-7a1 1 0 0 1 1-1Z',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.2,
          }),
          h('path', {
            d: 'M4.6 6.4 6.4 8l-1.8 1.6M7.8 9.9h3',
            fill: 'none',
            stroke: 'currentColor',
            strokeWidth: 1.2,
            strokeLinecap: 'round',
            strokeLinejoin: 'round',
          }),
        )
      }

      /**
       * 「展开全部」大卡片模态：展示完整输出，可滚动，背景模糊。
       *
       * 与交互终端模态同款约束：
       * - 背景 `position: fixed; inset: 0`，`backdrop-filter: blur(8px)` 模糊底层；
       * - `Esc` / 点遮罩关闭，卡片内点击不误关；
       * - portal 到 `document.body`（宿主 composer 是 fixed 包含块，见
       *   `conversation.input.overlay` 相关注释）；`react-dom` 缺失时退回就地渲染。
       *
       * @param {{
       *   tr: Function,
       *   command: string,
       *   body: string,
       *   lineCount: number,
       *   tone: string,
       *   statusText: string,
       *   running: boolean,
       *   notes: string,
       *   copyState: string,
       *   onCopy: Function,
       *   onClose: Function,
       * }} props
       */
      function OutputModal(props) {
        const { tr, command, body, lineCount, tone, statusText, running, notes, copyState, onCopy, onClose } = props
        const closeRef = React.useRef(null)

        // Esc 关闭：document 捕获阶段监听（与交互终端模态一致）。
        React.useEffect(() => {
          const onKeyDown = (event) => {
            if (event.key !== 'Escape' || event.isComposing === true) return
            event.preventDefault()
            event.stopPropagation()
            onClose()
          }
          document.addEventListener('keydown', onKeyDown, true)
          return () => document.removeEventListener('keydown', onKeyDown, true)
        }, [onClose])

        // 打开后把焦点交给关闭按钮，键盘用户能立刻 Esc 退出。
        React.useEffect(() => {
          if (closeRef.current !== null && typeof closeRef.current.focus === 'function') closeRef.current.focus()
        }, [])

        const modal = h(
          'div',
          {
            className: 'dsc-expand-backdrop',
            'data-shell-cmd-expand': 'overlay',
            onMouseDown: (event) => {
              if (event.target === event.currentTarget) onClose()
            },
          },
          h(
            'div',
            {
              className: 'dsc-expand-card',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': tr('card.label'),
              onMouseDown: (event) => event.stopPropagation(),
            },
            h(
              'div',
              { className: 'dsc-expand-head' },
              h('span', { className: 'dsc-glyph', title: tr('card.label') }, h(TerminalGlyph)),
              h(
                'div',
                { className: 'dsc-cmd' },
                h('span', { className: 'dsc-prompt' }, `${tr('card.label')}  $ `),
                h('span', { className: 'dsc-cmd-text' }, command),
              ),
              h(
                'span',
                { className: 'dsc-pill', 'data-tone': tone },
                running ? h('span', { className: 'dsc-dot', 'aria-hidden': 'true' }) : null,
                statusText,
              ),
              h(
                'button',
                {
                  type: 'button',
                  className: 'dsc-btn dsc-expand-close',
                  ref: closeRef,
                  onClick: onClose,
                  'aria-label': tr('action.close'),
                  title: tr('action.close'),
                },
                '\u2715',
              ),
            ),
            h(
              'pre',
              {
                className: body.length > 0 ? 'dsc-expand-body' : 'dsc-expand-body dsc-expand-body-empty',
                tabIndex: 0,
                'aria-label': tr('card.label'),
              },
              body.length > 0 ? body : tr('output.empty'),
            ),
            h(
              'div',
              { className: 'dsc-expand-foot' },
              h('span', { className: 'dsc-note' }, [tr('output.lines', { n: lineCount }), notes].filter(Boolean).join(' · ')),
              h(
                'button',
                { type: 'button', className: 'dsc-btn', onClick: onCopy, 'aria-label': tr('action.copy') },
                copyState === 'copied'
                  ? tr('action.copied')
                  : copyState === 'failed'
                    ? tr('action.copyFailed')
                    : tr('action.copy'),
              ),
              h('button', { type: 'button', className: 'dsc-btn', onClick: onClose }, tr('action.close')),
            ),
          ),
        )
        return ReactDOM !== null && typeof ReactDOM.createPortal === 'function'
          ? ReactDOM.createPortal(modal, document.body)
          : modal
      }

      /**
       * `/cmd` 命令行渲染器。
       * @param {{ node: object }} props `CommandRowOwnerProps`
       */
      function ShellCommandCard(props) {
        const node = props.node ?? {}
        const outcome = node.outcome ?? null
        const args = typeof node.args === 'string' ? node.args : ''
        const command = args.trim().length > 0 ? args.trim() : 'cmd'
        const parsed = parseCommandText(outcome?.text ?? '')
        const body = parsed.body.length > 0 ? parsed.body : ''
        const lines = body.length > 0 ? body.split('\n') : []
        const long = lines.length > 10 || body.length > 1200
        // 展开只是「更大的查看状态」，默认卡片自身就渲染完整输出并在 320px 滚动区内滚动，
        // 「展开全部」按钮打开大卡片模态，不再是行内换显隐。
        const [expandOpen, setExpandOpen] = React.useState(false)
        const [copyState, setCopyState] = React.useState('idle')
        const expandButtonRef = React.useRef(null)

        // 裸 /cmd 的 CommandResult 只用来打开交互终端：**任何**这种结果都不渲染卡片
        // （否则按 Esc 关闭终端后，对话记录里会留下一条奇怪的 cmd 卡片）。
        // 只有“刚发生”的结果才触发打开，避免回放历史时误开终端；同一个
        // commandId/seq 只打开一次（槽位重渲染/回放时不会重复打开）。
        const isTerminalResult =
          args.trim().length === 0 &&
          typeof outcome?.text === 'string' &&
          outcome.text.startsWith(TERMINAL_MARKER)
        const opensTerminal =
          isTerminalResult &&
          typeof node.time === 'number' &&
          Date.now() - node.time < TERMINAL_OPEN_FRESH_MS
        React.useEffect(() => {
          if (!opensTerminal) return
          const key = `${typeof node.commandId === 'string' ? node.commandId : ''}:${typeof node.seq === 'number' ? node.seq : ''}`
          if (key === ':' || openedTerminalMarkers.has(key)) return
          openedTerminalMarkers.add(key)
          if (openedTerminalMarkers.size > 64) {
            const oldest = openedTerminalMarkers.values().next().value
            openedTerminalMarkers.delete(oldest)
          }
          setTerminalOpen(props.sessionId, true)
        }, [opensTerminal, props.sessionId, node.seq, node.commandId])
        if (isTerminalResult) return null
        // 新式 /cmd 用 `recordInput:false` 把载荷放进权威的 user 消息里（气泡渲染成卡片）。
        // 成功/执行中的 command 节点不再重复渲染卡片；出错时没有 user 消息，保留兜底卡片。
        if ((node.args === null || node.args === undefined) && (outcome === null || outcome.kind === 'success')) return null
        // 超时已经通过 agent.followup() 发出了带命令原文的 user 卡片（kind 仍按 error 上报），
        // 但 commandview 会再渲染一张无 args 的兜底 `$ cmd` 卡片造成重复。只有 followup
        // 失败（正文带 "could not be sent to the model"）时才需要保留这张兜底卡片。
        if (
          (node.args === null || node.args === undefined) &&
          outcome?.kind === 'error' &&
          parsed.timedOut &&
          !/could not be sent to the model/.test(String(outcome?.text ?? ''))
        ) {
          return null
        }

        const t = typeof props.t === 'function' ? props.t : null
        const tr = (key, params) => {
          if (t !== null) {
            try {
              return t(key, params)
            } catch {
              /* 宿主 locale 未就绪时回退到内置英文，避免整张卡片崩溃 */
            }
          }
          const dict = en
          let value = dict[key] ?? key
          if (params !== undefined && params !== null) {
            for (const name of Object.keys(params)) value = value.split(`{${name}}`).join(String(params[name]))
          }
          return value
        }

        const running = outcome === null
        const tone = running
          ? 'idle'
          : parsed.timedOut
            ? 'warn'
            : parsed.aborted
              ? 'error'
              : parsed.exitCode !== null
                ? parsed.exitCode === 0
                  ? 'success'
                  : 'error'
                : outcome?.kind === 'error'
                  ? 'error'
                  : 'success'
        const statusText = running
          ? tr('status.running')
          : parsed.timedOut
            ? tr('status.timedOut')
            : parsed.aborted
              ? tr('status.aborted')
              : parsed.exitCode !== null
                ? tr('status.exit', { code: parsed.exitCode })
                : outcome?.kind === 'error'
                  ? tr('status.aborted')
                  : tr('status.done')

        const copy = () => {
          const payload = `$ ${command}\n${body}`
          const done = () => {
            setCopyState('copied')
            window.setTimeout(() => setCopyState('idle'), 1200)
          }
          const failed = () => {
            setCopyState('failed')
            window.setTimeout(() => setCopyState('idle'), 1200)
          }
          try {
            const clipboard = navigator.clipboard
            if (clipboard !== undefined && typeof clipboard.writeText === 'function') {
              const pending = clipboard.writeText(payload)
              if (pending !== undefined && typeof pending.then === 'function') pending.then(done, failed)
              else done()
            } else {
              failed()
            }
          } catch {
            failed()
          }
        }

        const notes = []
        if (parsed.signal !== null) notes.push(`signal ${parsed.signal}`)
        if (parsed.truncated) notes.push(tr('output.truncated'))

        const closeExpand = () => {
          setExpandOpen(false)
          // 关闭后把焦点还给触发按钮（portal 从 body 移除后卡片里的按钮仍在）。
          if (expandButtonRef.current !== null && typeof expandButtonRef.current.focus === 'function') {
            expandButtonRef.current.focus()
          }
        }

        return h(
          React.Fragment,
          null,
          h(
            'div',
            { className: 'dsc-card', 'data-command': 'cmd' },
            h(
              'div',
              { className: 'dsc-head' },
              h('span', { className: 'dsc-glyph', title: tr('card.label') }, h(TerminalGlyph)),
              h(
                'div',
                { className: 'dsc-cmd' },
                h('span', { className: 'dsc-prompt' }, `${tr('card.label')}  $ `),
                h('span', { className: 'dsc-cmd-text' }, command),
              ),
              h(
                'span',
                { className: 'dsc-pill', 'data-tone': tone },
                running ? h('span', { className: 'dsc-dot', 'aria-hidden': 'true' }) : null,
                statusText,
              ),
            ),
            h(
              'div',
              { className: 'dsc-body-wrap' },
              // 完整输出始终渲染在固定高度的滚动区里：卡片状态下即可上下滚动查看。
              h('pre', {
                className: body.length > 0 ? 'dsc-body' : 'dsc-body dsc-body-empty',
                tabIndex: 0,
                'aria-label': tr('card.label'),
              }, body.length > 0 ? body : tr('output.empty')),
            ),
            h(
              'div',
              { className: 'dsc-foot' },
              h('span', { className: 'dsc-note' }, notes.join(' · ')),
              long
                ? h(
                    'button',
                    {
                      type: 'button',
                      className: 'dsc-btn',
                      ref: expandButtonRef,
                      onClick: () => setExpandOpen(true),
                      'aria-haspopup': 'dialog',
                      'aria-expanded': expandOpen,
                    },
                    tr('output.showAll', { n: lines.length }),
                  )
                : null,
              h(
                'button',
                { type: 'button', className: 'dsc-btn', onClick: copy, 'aria-label': tr('action.copy') },
                copyState === 'copied'
                  ? tr('action.copied')
                  : copyState === 'failed'
                    ? tr('action.copyFailed')
                    : tr('action.copy'),
              ),
            ),
          ),
          expandOpen
            ? h(OutputModal, {
                tr,
                command,
                body,
                lineCount: lines.length,
                tone,
                statusText,
                running,
                notes: notes.join(' · '),
                copyState,
                onCopy: copy,
                onClose: closeExpand,
              })
            : null,
        )
      }

      /**
       * 聊天里带标记的 `/cmd` 结果消息：把 user 气泡内容渲染成同一张终端卡片。
       *
       * 数据来自 UserText 规则解析出的 `node.data`（command + body）；这里复用
       * `ShellCommandCard` 的完整卡片（滚动区 / 展开模态 / 复制 / 状态胶囊），
       * 只是换成伪 `CommandNode` 输入。
       *
       * @param {{ node: { data?: { command?: string, body?: string } }, t?: Function }} props
       */
      function ShellCmdUserCard(props) {
        const data = props.node !== null && typeof props.node === 'object' ? props.node.data : null
        if (data === null || typeof data !== 'object') return null
        const command = typeof data.command === 'string' ? data.command : ''
        const body = typeof data.body === 'string' ? data.body : ''
        const node = {
          kind: 'command',
          seq: 0,
          time: Date.now(),
          commandId: '',
          name: 'cmd',
          args: command,
          outcome: { kind: 'success', text: body },
        }
        return h(
          'div',
          { className: 'dsc-user-card', 'data-shell-cmd-message-card': '' },
          h(ShellCommandCard, { node, t: props.t }),
        )
      }

      /**
       * 判断当前草稿是否已经进入 `/cmd` 模式（下拉菜单认领或直接键入）。
       * @param {unknown} draft 输入框的 clipboard-text 投影
       * @param {unknown} claimName 已认领的命令名（`InputState.claim.name`）
       * @returns {boolean}
       */
      function isShellCommandDraft(draft, claimName) {
        if (claimName === 'cmd') return true
        if (typeof draft !== 'string') return false
        return /^\/cmd(?:\s|$)/i.test(draft.trimStart())
      }

      /**
       * 输入框下方的“终端命令模式”提示条：只在草稿进入 /cmd 模式时出现。
       * @param {{ useInput: Function, t?: Function }} props
       */
      function ShellCmdHint(props) {
        if (typeof props.useInput !== 'function') return null
        const draft = props.useInput((state) => (typeof state?.draft === 'string' ? state.draft : ''))
        const claimName = props.useInput((state) => (typeof state?.claim?.name === 'string' ? state.claim.name : ''))
        const active = isShellCommandDraft(draft, claimName)
        if (!active) return null
        const label = typeof props.t === 'function' ? props.t('hint.active') : en['hint.active']
        return h(
          'div',
          { className: 'dsc-hint', role: 'status' },
          h('span', { className: 'dsc-hint-dot', 'aria-hidden': 'true' }),
          h('span', { className: 'dsc-hint-text' }, label),
        )
      }

      // ------------------------------------------------------------------
      // 交互终端：打开状态（按 session）、RPC 客户端与模态面板
      // ------------------------------------------------------------------

      /**
       * 终端 RPC 的**页面相对**路径（与 terminal.js 的 TERMINAL_FETCH_PATH 对应）。
       *
       * 必须保持相对地址：Desktop 页面 origin 是 `dsh-app://app`，而
       * `__DSH_TRANSPORT__.streamBaseUrl` 是 `http://127.0.0.1:<port>`。用后者拼
       * 绝对地址会变成跨源请求（浏览器直接 TypeError: Failed to fetch）。
       * Web 与 Desktop 壳都会把非静态路径 forward 给 Host 并注入认证 cookie，
       * 所以这里只用 `api/...`（与 dsh-context 的 `api/dsh-context/…` 同款）。
       */
      const TERMINAL_RPC = 'api/cmd-terminal/rpc'

      /** 轻量 RPC（open/status/close/cancel/finish）超时：失败尽快暴露，不要无限转圈。 */
      const TERMINAL_RPC_TIMEOUT_MS = 15000

      /**
       * `send` 会在同一个 HTTP 请求里真正执行命令，Host 侧单条命令的默认超时是
       * 120s，所以等待时间必须覆盖它，否则长命令会被前端 15s 超时截断。
       */
      const TERMINAL_SEND_TIMEOUT_MS = 130000

      /** 裸 /cmd 的打开标记（与 terminal.js 的 OPEN_MARKER 一致）。 */
      const TERMINAL_MARKER = '[[dsh-shell-cmd:terminal]]'
      /** 只对“刚发生”的命令行打开终端，避免回放历史时误触发。 */
      const TERMINAL_OPEN_FRESH_MS = 15000

      /** 已消费过的裸 /cmd 标记（`commandId:seq`），避免同一条记录重复打开。 */
      const openedTerminalMarkers = new Set()

      /** Host 错误码 → 本地化文案 key。 */
      const TERMINAL_ERROR_TEXT = Object.freeze({
        'session-not-found': 'terminal.error.sessionNotFound',
        busy: 'terminal.error.busy',
        empty: 'terminal.error.empty',
        unauthorized: 'terminal.error.unauthorized',
        forbidden: 'terminal.error.forbidden',
        'bad-request': 'terminal.error.badRequest',
        'too-large': 'terminal.error.tooLarge',
        internal: 'terminal.error.internal',
        network: 'terminal.error.network',
        timeout: 'terminal.error.timeout',
        'bad-response': 'terminal.error.badResponse',
        http: 'terminal.error.http',
      })

      /** sessionId → 是否打开终端面板。 */
      const terminalOpenState = new Map()
      const terminalListeners = new Set()

      function notifyTerminalListeners() {
        for (const listener of terminalListeners) {
          try {
            listener()
          } catch {
            /* 单个订阅者异常不影响其它订阅者 */
          }
        }
      }

      /** 设置某个会话的终端面板开关。 */
      function setTerminalOpen(sessionId, open) {
        if (typeof sessionId !== 'string' || sessionId.length === 0) return
        const previous = terminalOpenState.get(sessionId) === true
        terminalOpenState.set(sessionId, open)
        if (previous !== open) notifyTerminalListeners()
      }

      /** 订阅某个会话的终端面板开关。 */
      function useTerminalOpen(sessionId) {
        const subscribe = (listener) => {
          terminalListeners.add(listener)
          return () => terminalListeners.delete(listener)
        }
        const getSnapshot = () => typeof sessionId === 'string' && terminalOpenState.get(sessionId) === true
        return React.useSyncExternalStore(subscribe, getSnapshot)
      }

      /** 构造带 `code` 的终端错误（供 UI 按 code 本地化）。 */
      function terminalError(code, message) {
        const error = new Error(typeof message === 'string' && message.length > 0 ? message : code)
        error.code = code
        return error
      }

      /** 错误 → 本地化文案：已知 code 走字典，未知 code 退回原始 message。 */
      function terminalErrorMessage(tr, cause) {
        const code = cause !== null && typeof cause === 'object' && typeof cause.code === 'string' ? cause.code : ''
        const key = Object.prototype.hasOwnProperty.call(TERMINAL_ERROR_TEXT, code) ? TERMINAL_ERROR_TEXT[code] : ''
        if (key !== '') {
          if (key === 'terminal.error.http') return tr(key, { status: cause.status ?? '' })
          return tr(key)
        }
        return cause instanceof Error ? cause.message : String(cause)
      }

      /**
       * 调用 Host 的终端 RPC（相对页面地址的同源请求）。
       * @param {string} sessionId 会话 id
       * @param {string} method open | read | status | send | cancel | finish | close
       * @param {object} [params] 额外参数
       * @param {{ timeoutMs?: number }} [options] 超时覆盖（send 用更长的执行超时）
       * @returns {Promise<any>}
       */
      async function terminalRpc(sessionId, method, params, options) {
        const timeoutMs =
          options !== null && typeof options === 'object' && Number.isFinite(options.timeoutMs)
            ? options.timeoutMs
            : TERMINAL_RPC_TIMEOUT_MS
        const payload = { method, params: { sessionId, ...(params ?? {}) } }
        const signal =
          typeof AbortSignal !== 'undefined' && typeof AbortSignal.timeout === 'function' ? AbortSignal.timeout(timeoutMs) : undefined
        let response
        try {
          response = await fetch(TERMINAL_RPC, {
            method: 'POST',
            credentials: 'same-origin',
            cache: 'no-store',
            headers: { 'content-type': 'application/json' },
            body: JSON.stringify(payload),
            ...(signal === undefined ? {} : { signal }),
          })
        } catch (cause) {
          const name = cause !== null && typeof cause === 'object' && typeof cause.name === 'string' ? cause.name : ''
          if (name === 'TimeoutError' || name === 'AbortError') throw terminalError('timeout', 'terminal request timed out')
          throw terminalError('network', cause instanceof Error ? cause.message : String(cause))
        }
        let json = null
        try {
          json = await response.json()
        } catch {
          json = null
        }
        if (json === null || typeof json !== 'object') {
          const error = terminalError(response.ok ? 'bad-response' : 'http', `HTTP ${response.status}`)
          error.status = response.status
          throw error
        }
        if (json.ok !== true) {
          const detail = json.error !== null && typeof json.error === 'object' ? json.error : {}
          throw terminalError(typeof detail.code === 'string' ? detail.code : 'internal', typeof detail.message === 'string' ? detail.message : '')
        }
        return json.value
      }

      /** 与卡片一致的翻译函数（带英文兜底）。 */
      function makeTranslator(t) {
        return (key, params) => {
          if (typeof t === 'function') {
            try {
              return t(key, params)
            } catch {
              /* 宿主 locale 未就绪时回退到内置英文 */
            }
          }
          let value = en[key] ?? key
          if (params !== undefined && params !== null) {
            for (const name of Object.keys(params)) value = value.split(`{${name}}`).join(String(params[name]))
          }
          return value
        }
      }

      /**
       * 交互终端面板内容：输出滚动区 + 单行输入 + 快捷键。
       * Enter 执行、Ctrl+C 中断、Ctrl+Enter 发送给模型、Esc 关闭。
       * @param {{ sessionId: string, tr: Function, onClose: Function }} props
       */
      function TerminalView(props) {
        const { sessionId, tr, onClose } = props
        const [lines, setLines] = React.useState([])
        const [cwd, setCwd] = React.useState('')
        const [busy, setBusy] = React.useState(false)
        const [sent, setSent] = React.useState(false)
        const [error, setError] = React.useState(null)
        const [value, setValue] = React.useState('')
        const [loading, setLoading] = React.useState(true)
        const [reloadKey, setReloadKey] = React.useState(0)
        const bodyRef = React.useRef(null)
        const inputRef = React.useRef(null)
        const retryRef = React.useRef(null)
        // tr 每次渲染可能是新函数；用 ref 固定，避免把它塞进 effect 依赖导致重复 open。
        const trRef = React.useRef(tr)
        trRef.current = tr

        const applySnapshot = (snapshot) => {
          if (snapshot === null || typeof snapshot !== 'object') return
          if (Array.isArray(snapshot.lines)) setLines(snapshot.lines)
          if (typeof snapshot.cwd === 'string' && snapshot.cwd.length > 0) setCwd(snapshot.cwd)
          if (snapshot.sent === true) setSent(true)
        }

        const fail = (cause, retry) => {
          retryRef.current = typeof retry === 'function' ? retry : null
          setError(terminalErrorMessage(trRef.current, cause))
        }

        React.useEffect(() => {
          let cancelled = false
          setLoading(true)
          retryRef.current = null
          setError(null)
          setSent(false)
          setLines([])
          terminalRpc(sessionId, 'open').then(
            (snapshot) => {
              if (cancelled) return
              applySnapshot(snapshot)
              setLoading(false)
            },
            (cause) => {
              if (cancelled) return
              fail(cause, () => setReloadKey((key) => key + 1))
              setLoading(false)
            },
          )
          return () => {
            cancelled = true
          }
          // applySnapshot / fail 只调用 setState；随渲染变化但无需作为依赖。
        }, [sessionId, reloadKey])

        React.useEffect(() => {
          const element = bodyRef.current
          if (element !== null) element.scrollTop = element.scrollHeight
        }, [lines, busy, loading])

        React.useEffect(() => {
          // 打开完成 / 命令执行结束（busy 变 false）后把焦点还给输入行。
          if (!loading && !sent && !busy) inputRef.current?.focus()
        }, [loading, sent, busy])

        const send = async (rawText) => {
          if (busy || sent) return
          const text = typeof rawText === 'string' ? rawText : value
          if (text.trim().length === 0) return
          setBusy(true)
          retryRef.current = null
          setError(null)
          try {
            applySnapshot(await terminalRpc(sessionId, 'send', { text }, { timeoutMs: TERMINAL_SEND_TIMEOUT_MS }))
            setValue('')
          } catch (cause) {
            fail(cause, () => {
              void send(text)
            })
          } finally {
            setBusy(false)
          }
        }

        const finish = async () => {
          if (busy) {
            fail(terminalError('busy'), null)
            return
          }
          if (sent) return
          const hasCommand = lines.some((line) => typeof line === 'string' && line.startsWith('$ '))
          if (!hasCommand) {
            fail(terminalError('empty'), null)
            return
          }
          retryRef.current = null
          setError(null)
          try {
            applySnapshot(await terminalRpc(sessionId, 'finish'))
            setSent(true)
            // Ctrl+Enter 发送成功后终端模态直接消失，把位置还给输入框。
            onClose()
          } catch (cause) {
            fail(cause, () => {
              void finish()
            })
          }
        }

        const interrupt = () => {
          if (busy) {
            terminalRpc(sessionId, 'cancel').catch(() => {})
            return
          }
          setValue('')
        }

        const retry = () => {
          const action = retryRef.current
          retryRef.current = null
          setError(null)
          if (typeof action === 'function') action()
        }

        const onKeyDown = (event) => {
          if (event.nativeEvent !== undefined && event.nativeEvent.isComposing === true) return
          if (event.key === 'Enter' && (event.ctrlKey || event.metaKey)) {
            event.preventDefault()
            event.stopPropagation()
            void finish()
            return
          }
          if (event.key === 'Escape') {
            event.preventDefault()
            event.stopPropagation()
            onClose()
            return
          }
          if (event.key === 'Enter') {
            event.preventDefault()
            event.stopPropagation()
            void send(value)
            return
          }
          if ((event.key === 'c' || event.key === 'C') && event.ctrlKey) {
            event.preventDefault()
            interrupt()
          }
        }

        const statusText = sent ? tr('terminal.sent') : busy ? tr('terminal.running') : tr('terminal.idle')
        const tone = sent ? 'sent' : busy ? 'running' : 'idle'

        return h(
          'div',
          { className: 'dsc-term', 'data-terminal': sessionId },
          h(
            'div',
            { className: 'dsc-term-head' },
            h('span', { className: 'dsc-term-title' }, tr('terminal.title')),
            h('span', { className: 'dsc-term-cwd', title: cwd }, tr('terminal.cwd', { path: cwd.length > 0 ? cwd : '…' })),
            h('span', { className: 'dsc-term-status', 'data-tone': tone }, statusText),
            h('button', { type: 'button', className: 'dsc-btn', onClick: onClose }, tr('terminal.close')),
          ),
          h(
            'pre',
            {
              className: lines.length === 0 ? 'dsc-term-body dsc-term-body-empty' : 'dsc-term-body',
              ref: bodyRef,
              'aria-label': tr('terminal.title'),
              'aria-busy': busy,
            },
            loading ? tr('terminal.loading') : lines.length > 0 ? lines.join('\n') : tr('terminal.placeholder'),
          ),
          error !== null
            ? h(
                'div',
                { className: 'dsc-term-error', role: 'alert' },
                h('span', { className: 'dsc-term-error-text' }, error),
                retryRef.current !== null
                  ? h('button', { type: 'button', className: 'dsc-btn', onClick: retry }, tr('terminal.retry'))
                  : null,
              )
            : null,
          sent ? h('div', { className: 'dsc-term-note' }, tr('terminal.sent')) : null,
          h(
            'div',
            { className: 'dsc-term-foot' },
            h('span', { className: 'dsc-term-prompt', 'aria-hidden': 'true' }, '$'),
            h('input', {
              className: 'dsc-term-input',
              ref: inputRef,
              value,
              // 执行中保持可聚焦（用 readOnly 而不是 disabled），避免焦点被浏览器移走。
              readOnly: busy || sent,
              placeholder: tr('terminal.placeholder'),
              'aria-label': tr('terminal.placeholder'),
              'aria-busy': busy,
              autoComplete: 'off',
              spellCheck: false,
              onChange: (event) => setValue(event.target.value),
              onKeyDown,
            }),
            h(
              'button',
              { type: 'button', className: 'dsc-btn', disabled: busy || sent, onClick: () => void finish() },
              tr('terminal.send'),
            ),
          ),
          h('div', { className: 'dsc-term-hint' }, tr('terminal.hint')),
        )
      }

      /**
       * `conversation.input.overlay` 条目：`/context` 式模态。
       *
       * 打开触发：
       * 1. 主路径：`ctx.commandUi.decorate` 给 Host 命令 `cmd` 挂的 bare action
       *    直接 `setTerminalOpen(sessionId, true)`（token 已被消费，草稿清空）；
       * 2. 兜底 1：commandview 看到裸 `/cmd` 的 OPEN_MARKER（按 commandId/seq 去重）；
       * 3. 兜底 2：面板关闭时低频轮询 Host `status` 的 `pendingOpen`。
       *
       * 关闭：best-effort RPC close（失败忽略）→ 收起模态 → 防御性清理残留的 `/cmd` 草稿。
       *
       * @param {{ sessionId?: string, useInput?: Function, inputActions?: object, t?: Function }} props
       */
      function TerminalOverlay(props) {
        const sessionId = typeof props.sessionId === 'string' ? props.sessionId : ''
        const open = useTerminalOpen(sessionId)
        const useInput = typeof props.useInput === 'function' ? props.useInput : null
        const inputActions = props.inputActions
        const phase = useInput === null ? '' : useInput((state) => (typeof state?.phase === 'string' ? state.phase : ''))
        const draft = useInput === null ? '' : useInput((state) => (typeof state?.draft === 'string' ? state.draft : ''))
        const fastUntilRef = React.useRef(0)
        // 同一 Esc 可能同时被 document 捕获监听和输入框 onKeyDown 触达；80ms 内幂等去重，
        // 避免重复 close RPC / 重复 setDraft。
        const closeGuardRef = React.useRef(0)
        const draftRef = React.useRef(draft)
        draftRef.current = draft
        // 插槽里的隐藏锚点：portal 后遮罩不在插槽 DOM 内，靠它找到会话正文矩形。
        const anchorHostRef = React.useRef(null)
        const backdropRef = React.useRef(null)

        // 刚提交过 /cmd 时快速轮询（180ms），其余时间低频兜底（1.2s）。
        React.useEffect(() => {
          if (phase === 'submitting' || phase === 'claimed') fastUntilRef.current = Date.now() + 8000
        }, [phase])

        const close = React.useCallback(() => {
          if (sessionId.length === 0) return
          const now = Date.now()
          if (now - closeGuardRef.current < 80) return
          closeGuardRef.current = now
          // best-effort：Host 侧 close 失败（例如状态已随 finish 删除）不影响收起模态。
          terminalRpc(sessionId, 'close').catch(() => {})
          setTerminalOpen(sessionId, false)
          // 防御：正常 action 路径下 token 已被消费、草稿为空；旧 Host / 旧路径可能残留 `/cmd`。
          if (draftRef.current.trim() !== '/cmd') return
          if (inputActions === null || typeof inputActions !== 'object') return
          if (typeof inputActions.setDraft !== 'function') return
          try {
            inputActions.setDraft('')
          } catch {
            /* 草稿清理失败不影响关闭 */
          }
        }, [sessionId, inputActions])

        // Esc 关闭：document 捕获阶段监听，确保焦点在终端输入框还是别处都能关掉。
        React.useEffect(() => {
          if (!open) return undefined
          const onKeyDown = (event) => {
            if (event.key !== 'Escape' || event.isComposing === true) return
            event.preventDefault()
            event.stopPropagation()
            close()
          }
          document.addEventListener('keydown', onKeyDown, true)
          return () => document.removeEventListener('keydown', onKeyDown, true)
        }, [open, close])

        // 会话区域定位：右侧拉出侧栏时，遮罩/卡片只占会话区并随布局缩放（见上方
        // resolveSessionFrame 注释）。只读会话正文矩形，不改宿主 DOM。
        React.useLayoutEffect(() => {
          if (!open) return undefined
          const overlay = backdropRef.current
          if (overlay === null) return undefined
          // 遮罩已 portal 到 body，插槽内的隐藏锚点仍能定位当前会话正文。
          const host = anchorHostRef.current
          const anchor =
            host !== null && typeof host.closest === 'function' ? host.closest(SESSION_ANCHOR_SELECTOR) : null
          let raf = 0
          let disposed = false
          let origin = null
          const sync = () => {
            if (disposed) return
            if (origin === null) origin = measureFrameOrigin(overlay)
            applySessionFrame(overlay, origin, anchor)
          }
          const schedule = () => {
            if (disposed || raf !== 0) return
            raf = window.requestAnimationFrame(() => {
              raf = 0
              sync()
            })
          }
          // 窗口 / 会话区尺寸变化时重测包含块原点；拖动右侧栏只改会话区矩形，
          // 由 pointermove 走轻量路径（不重测原点）。
          const onResize = () => {
            if (disposed) return
            origin = null
            schedule()
          }
          sync()
          window.addEventListener('resize', onResize)
          window.addEventListener('orientationchange', onResize)
          // 浮层式侧栏拖动时不改会话正文宽度，靠指针移动兜底刷新。
          document.addEventListener('pointermove', schedule, { passive: true })
          let observer = null
          if (typeof ResizeObserver === 'function') {
            // 会话区尺寸变化时连原点一起重测（包含块偶发不是视口时也能纠正）。
            observer = new ResizeObserver(onResize)
            if (anchor !== null) observer.observe(anchor)
            for (const panel of collectRightPanels(overlay)) observer.observe(panel)
          }
          return () => {
            disposed = true
            if (raf !== 0) window.cancelAnimationFrame(raf)
            window.removeEventListener('resize', onResize)
            window.removeEventListener('orientationchange', onResize)
            document.removeEventListener('pointermove', schedule)
            if (observer !== null) observer.disconnect()
            clearSessionFrame(overlay)
          }
        }, [open, sessionId])

        // 轮询兜底：只在面板关闭时跑，取走 Host 记录的 pendingOpen（不消费请求）。
        React.useEffect(() => {
          if (open || sessionId.length === 0) return undefined
          let cancelled = false
          let timer = 0
          const run = async () => {
            if (cancelled) return
            try {
              const status = await terminalRpc(sessionId, 'status')
              if (!cancelled && status !== null && status.pendingOpen === true) {
                setTerminalOpen(sessionId, true)
                return
              }
            } catch {
              /* 轮询失败静默；下一个周期重试 */
            }
            if (!cancelled) timer = window.setTimeout(run, Date.now() < fastUntilRef.current ? 180 : 1200)
          }
          timer = window.setTimeout(run, Date.now() < fastUntilRef.current ? 150 : 400)
          return () => {
            cancelled = true
            window.clearTimeout(timer)
          }
        }, [open, sessionId])

        if (!open || sessionId.length === 0) return null
        const tr = makeTranslator(props.t)
        const modal = h(
          'div',
          {
            className: 'dsc-term-backdrop',
            'data-shell-cmd-terminal': 'overlay',
            ref: backdropRef,
            // 点遮罩关闭；卡片内点击 stopPropagation，不会误关。
            onMouseDown: (event) => {
              if (event.target === event.currentTarget) close()
            },
          },
          h(
            'div',
            {
              className: 'dsc-term-card',
              role: 'dialog',
              'aria-modal': 'true',
              'aria-label': tr('terminal.title'),
              onMouseDown: (event) => event.stopPropagation(),
            },
            h(TerminalView, { sessionId, tr, onClose: close }),
          ),
        )
        // portal 到 document.body（见上方定位注释）；插槽里只留隐藏锚点。
        // react-dom 不可用时退回旧路径：遮罩仍渲染在插槽内。
        return h(
          React.Fragment,
          null,
          h('span', {
            key: 'anchor',
            ref: anchorHostRef,
            hidden: true,
            'aria-hidden': 'true',
          }),
          ReactDOM !== null && typeof ReactDOM.createPortal === 'function'
            ? ReactDOM.createPortal(modal, document.body)
            : modal,
        )
      }

      /**
       * 插件装配：一切注册都走 `ctx.effect`，卸载时全部撤销。
       * @param {any} ctx 插件根上下文（inject: slots / locale）
       */
      function apply(ctx) {
        ctx.effect(() => insertStyle(), 'dsh-shell-cmd: card styles')
        let translate = null
        try {
          ctx.effect(() => ctx.locale.register(NS, { en, zh }), 'dsh-shell-cmd: dictionaries')
          translate = ctx.locale.bind(NS)
        } catch {
          translate = null
        }
        /** 渲染入口：把翻译函数通过 props 传给卡片，自身保持稳定引用。 */
        const View = (props) => h(ShellCommandCard, translate === null ? props : { ...props, t: translate })
        View.displayName = 'DshShellCmdCard'
        ctx.slots.inject('conversation.chat.commandview', () =>
          ctx.slots.register(
            {
              name: 'conversation.chat.commandview',
              key: 'cmd',
            },
            View,
          ),
        )

        const HintView = (props) => h(ShellCmdHint, translate === null ? props : { ...props, t: translate })
        HintView.displayName = 'DshShellCmdHint'
        ctx.slots.inject('conversation.composer.dock', () =>
          ctx.slots.register(
            {
              name: 'conversation.composer.dock',
              id: 'shell-cmd-hint',
              order: 20,
            },
            HintView,
          ),
        )

        // 带标记的 `/cmd` 结果消息：注册 UserText 匹配规则 + 气泡内卡片渲染器。
        // Host 把结果作为 source.kind='user' 的普通用户消息发来，首行带标记；
        // 这里把整条消息替换成终端卡片，宿主气泡样式由 CSS 退成透明容器。
        ctx.inject(['uiConversation'], (scope) => {
          scope.effect(
            () => scope.uiConversation.userText.register(userCommandCardRule),
            'dsh-shell-cmd: user-text card rule',
          )
          const UserCardEntry = (props) => h(ShellCmdUserCard, translate === null ? props : { ...props, t: translate })
          UserCardEntry.displayName = 'DshShellCmdUserCard'
          ctx.slots.inject('conversation.user.text.node', () =>
            ctx.slots.register(
              {
                name: 'conversation.user.text.node',
                key: USER_CARD_RULE_ID,
                priority: 100,
              },
              UserCardEntry,
            ),
          )
        })

        // 裸 /cmd 打开交互终端：给 Host 命令 `cmd` 挂 bare 调用装饰（与 /context 同款）。
        // 触发时 commands 客户端会先消费掉 `/cmd` token（草稿清空、不提交消息），
        // 再执行 run —— 这就是「面板提前打开 / Esc 后又被 claim 重开」的正确修法。
        ctx.inject(['commandUi'], (scope) => {
          scope.effect(
            () =>
              scope.commandUi.decorate({
                name: 'cmd',
                available: () => true,
                ui: {
                  kind: 'action',
                  run: (session) => {
                    const id = typeof session?.sessionId === 'string' ? session.sessionId : ''
                    if (id.length > 0) setTerminalOpen(id, true)
                  },
                },
              }),
            'dsh-shell-cmd: /cmd bare action',
          )
        })

        const TerminalEntry = (props) => h(TerminalOverlay, translate === null ? props : { ...props, t: translate })
        TerminalEntry.displayName = 'DshShellCmdTerminal'
        ctx.slots.inject('conversation.input.overlay', () =>
          ctx.slots.register(
            {
              name: 'conversation.input.overlay',
              id: 'shell-cmd-terminal',
              order: 20,
              inject: (sessionId) => ({ sessionId }),
            },
            TerminalEntry,
          ),
        )
      }

      return { apply: apply }
    })();

    function validId(id) { return typeof id === 'string' && id.length > 0 && id.length <= 512 && id !== '__proto__' && id !== 'constructor' && id !== 'prototype' && !/[\u0000-\u001f]/.test(id); }
    function stampOf(value) { return typeof value === 'number' && isFinite(value) && value > 0 ? value : 0; }
    function capStamps(map, limit) {
      var ids = Object.keys(map);
      if (ids.length <= limit) return map;
      ids.sort(function (a, b) { return map[b] - map[a]; });
      var out = {};
      ids.slice(0, limit).forEach(function (id) { out[id] = map[id]; });
      return out;
    }
    // 时间戳表（id -> 毫秒）：at 记录加入标签的时间，closed 记录关闭的时间。
    function stampMap(value, limit) {
      var out = {};
      if (!value || typeof value !== 'object') return out;
      Object.keys(value).forEach(function (id) {
        if (!validId(id)) return;
        var at = stampOf(value[id]);
        if (at) out[id] = at;
      });
      return capStamps(out, limit);
    }
    function isClosed(id, at, closed) { return !!(closed[id] && closed[id] >= (at[id] || 0)); }
    function parseClosed(raw) {
      var value; try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { return {}; }
      return stampMap(value, 500);
    }
    // 旧格式（只有 ids）继续可读：缺少 at 的一律按 0 处理，只要没有关闭墓碑就保留。
    function parse(raw) {
      var value; try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { value = null; }
      if (!value || value.version !== 1) return { version: 1, enabled: true, ids: [], active: null, read: [], at: {}, closed: {} };
      var at = stampMap(value.at, 500), closed = stampMap(value.closed, 500);
      var ids = []; var seen = {};
      (Array.isArray(value.ids) ? value.ids : []).forEach(function (id) {
        if (!validId(id) || seen[id] || isClosed(id, at, closed)) return;
        seen[id] = true; ids.push(id);
      });
      ids = ids.slice(0, 50);
      var read = [], seenRead = {};
      (Array.isArray(value.read) ? value.read : []).forEach(function (id) { if (validId(id) && !seenRead[id]) { seenRead[id] = true; read.push(id); } });
      return { version: 1, enabled: value.enabled !== false, ids: ids, active: ids.indexOf(value.active) >= 0 ? value.active : null, read: read.slice(0, 50), at: at, closed: closed };
    }
    function serial(s) {
      return JSON.stringify({ version: 1, enabled: s.enabled, ids: s.ids, active: s.active, read: s.read || [], at: s.at || {}, closed: s.closed || {} });
    }
    // 跨实例合并：同一个 id 用「加入时间 vs 关闭时间」做后写优先（LWW）。
    // 旧页面/旧窗口写回整表时，只要本实例有更新的关闭墓碑，被关闭的标签就不会复活；
    // 另一个窗口新开的标签照样会并进来。纯函数，便于单测。
    function mergeStates(local, remote) {
      local = local || parse(null); remote = remote || parse(null);
      var at = {}, closed = {}, read = [], seenRead = {}, ids = [], seen = {};
      [local.at || {}, remote.at || {}].forEach(function (src) {
        Object.keys(src).forEach(function (id) { if (!at[id] || src[id] > at[id]) at[id] = src[id]; });
      });
      [local.closed || {}, remote.closed || {}].forEach(function (src) {
        Object.keys(src).forEach(function (id) { if (!closed[id] || src[id] > closed[id]) closed[id] = src[id]; });
      });
      [local.ids || [], remote.ids || []].forEach(function (list) {
        list.forEach(function (id) {
          if (!validId(id) || seen[id] || isClosed(id, at, closed)) return;
          seen[id] = true; ids.push(id);
        });
      });
      ids = ids.slice(0, 50);
      [local.read || [], remote.read || []].forEach(function (list) {
        list.forEach(function (id) { if (validId(id) && !seenRead[id]) { seenRead[id] = true; read.push(id); } });
      });
      var active = local.active && ids.indexOf(local.active) >= 0 ? local.active
        : (remote.active && ids.indexOf(remote.active) >= 0 ? remote.active : null);
      return { version: 1, enabled: local.enabled !== false, ids: ids, active: active, read: read.slice(0, 50), at: capStamps(at, 500), closed: capStamps(closed, 500) };
    }

    // ---------- 工作区标签（B 方案）纯逻辑 ----------
    // 数据：tags{id:{name,color,at}} + tagOrder[] + assignment{wid:[tagId]} +
    // assignAt{wid:ms}。只存 workspaceId，不存 path/title；未标注保持中性。
    function wsStamp(value) { return typeof value === 'number' && isFinite(value) && value > 0 ? Math.floor(value) : 0; }
    function isHexColor(value) { return typeof value === 'string' && /^#[0-9a-f]{6}$/i.test(value); }
function normalizeColorInput(value) {
  if (WS_COLORS.indexOf(value) >= 0) return value;
  if (typeof value !== 'string') return '';
  var text = value.trim();
  if (/^#[0-9a-f]{3}$/i.test(text)) return ('#' + text[1] + text[1] + text[2] + text[2] + text[3] + text[3]).toLowerCase();
  if (/^#[0-9a-f]{6}$/i.test(text)) return text.toLowerCase();
  return '';
}
function wsColor(value) {
  var color = normalizeColorInput(value);
  return color || 'gray';
}
    function tagColorCss(value) {
      var color = wsColor(value);
      if (color === 'blue') return 'var(--dsw-alias-state-business-primary)';
      if (color === 'violet') return 'var(--dsw-alias-state-done-primary)';
      if (color === 'green') return 'var(--dsw-alias-state-success-primary)';
      if (color === 'amber') return 'var(--dsw-alias-state-warn-primary)';
      if (color === 'gray') return 'var(--dsw-alias-label-tertiary)';
      return color;
    }
    var SEMANTIC_PICKER_HEX = { blue: '#4f7cff', violet: '#9b6cff', green: '#3fb950', amber: '#d29922', gray: '#8b949e' };
    function colorPickerHex(value) {
      var color = wsColor(value);
      return isHexColor(color) ? color : (SEMANTIC_PICKER_HEX[color] || '#4f7cff');
    }
    function validTagName(name) {
      if (typeof name !== 'string') return '';
      var text = name.replace(/[\u0000-\u001f\u007f]/g, ' ').replace(/\s+/g, ' ').trim();
      if (!text || text.length > WS_TAG_NAME_MAX) return '';
      return text;
    }
    function emptyWorkspaceMeta() { return { version: 1, updatedAt: 0, tags: {}, tagOrder: [], assignment: {}, assignAt: {}, removed: {}, tagRemoved: {} }; }
    function defaultWorkspaceMeta(lang) {
      var out = emptyWorkspaceMeta(), rows = WS_DEFAULTS[lang === 'en' ? 'en' : 'zh'];
      rows.forEach(function (row) {
        out.tags[row[0]] = { name: row[1], color: row[2], at: 1 };
        out.tagOrder.push(row[0]);
      });
      out.updatedAt = 1;
      return out;
    }
    // 深拷贝并做一次自愈：未知标签 id、超限分配、非法颜色/名称都在这里收敛。
    function cloneWorkspaceMeta(meta) {
      var out = emptyWorkspaceMeta();
      meta = meta || out;
      out.updatedAt = wsStamp(meta.updatedAt);
      Object.keys(meta.tags || {}).forEach(function (id) {
        var tag = meta.tags[id];
        if (!validId(id) || !tag || typeof tag !== 'object') return;
        var name = validTagName(tag.name);
        if (!name) return;
        out.tags[id] = { name: name, color: wsColor(tag.color), at: wsStamp(tag.at) };
      });
      (meta.tagOrder || []).forEach(function (id) { if (out.tags[id] && out.tagOrder.indexOf(id) < 0) out.tagOrder.push(id); });
      Object.keys(out.tags).forEach(function (id) { if (out.tagOrder.indexOf(id) < 0) out.tagOrder.push(id); });
      Object.keys(meta.assignment || {}).forEach(function (wid) {
        if (!validId(wid)) return;
        var ids = [], seen = {};
        (meta.assignment[wid] || []).forEach(function (id) {
          if (out.tags[id] && !seen[id] && ids.length < WS_TAG_LIMIT) { seen[id] = true; ids.push(id); }
        });
        out.assignment[wid] = ids;
        out.assignAt[wid] = wsStamp((meta.assignAt || {})[wid]);
      });
      Object.keys(meta.removed || {}).forEach(function (wid) {
        if (!validId(wid)) return;
        out.removed[wid] = wsStamp(meta.removed[wid]);
      });
      Object.keys(out.assignment).forEach(function (wid) {
        if (out.removed[wid] && out.removed[wid] >= out.assignAt[wid]) { delete out.assignment[wid]; delete out.assignAt[wid]; }
        else if (out.removed[wid]) delete out.removed[wid];
      });
      out.removed = capStamps(out.removed, 500);
      Object.keys(meta.tagRemoved || {}).forEach(function (id) {
        if (validId(id)) out.tagRemoved[id] = wsStamp(meta.tagRemoved[id]);
      });
      Object.keys(out.tagRemoved).forEach(function (id) {
        var tag = out.tags[id];
        if (!tag) return;
        if (out.tagRemoved[id] >= tag.at) delete out.tags[id];
        else delete out.tagRemoved[id];
      });
      out.tagOrder = out.tagOrder.filter(function (id, index) { return !!out.tags[id] && out.tagOrder.indexOf(id) === index; });
      Object.keys(out.assignment).forEach(function (wid) {
        out.assignment[wid] = out.assignment[wid].filter(function (id) { return !!out.tags[id]; });
      });
      out.tagRemoved = capStamps(out.tagRemoved, 500);
      return out;
    }
    // 没有 tags 字段的旧/坏数据重新播种；显式空 tags 尊重用户清空（v1.1 标签管理会用到）。
    function parseWorkspaceMeta(raw, lang) {
      if (!raw) return defaultWorkspaceMeta(lang);
      var value; try { value = typeof raw === 'string' ? JSON.parse(raw) : raw; } catch (_) { return defaultWorkspaceMeta(lang); }
      if (!value || typeof value !== 'object' || value.version !== 1) return defaultWorkspaceMeta(lang);
      if (!value.tags || typeof value.tags !== 'object') return defaultWorkspaceMeta(lang);
      var out = emptyWorkspaceMeta();
      Object.keys(value.tags).forEach(function (id) {
        if (!validId(id)) return;
        var tag = value.tags[id];
        if (!tag || typeof tag !== 'object') return;
        var name = validTagName(tag.name);
        if (!name) return;
        out.tags[id] = { name: name, color: wsColor(tag.color), at: wsStamp(tag.at) };
      });
      (Array.isArray(value.tagOrder) ? value.tagOrder : []).forEach(function (id) {
        if (out.tags[id] && out.tagOrder.indexOf(id) < 0) out.tagOrder.push(id);
      });
      Object.keys(out.tags).forEach(function (id) { if (out.tagOrder.indexOf(id) < 0) out.tagOrder.push(id); });
      var assignment = value.assignment && typeof value.assignment === 'object' ? value.assignment : {};
      var assignAt = value.assignAt && typeof value.assignAt === 'object' ? value.assignAt : {};
      Object.keys(assignment).forEach(function (wid) {
        if (!validId(wid)) return;
        var ids = [], seen = {};
        (Array.isArray(assignment[wid]) ? assignment[wid] : []).forEach(function (id) {
          if (out.tags[id] && !seen[id] && ids.length < WS_TAG_LIMIT) { seen[id] = true; ids.push(id); }
        });
        out.assignment[wid] = ids;
        out.assignAt[wid] = wsStamp(assignAt[wid]);
      });
      Object.keys(value.removed && typeof value.removed === 'object' ? value.removed : {}).forEach(function (wid) {
        if (validId(wid)) out.removed[wid] = wsStamp(value.removed[wid]);
      });
      Object.keys(value.tagRemoved && typeof value.tagRemoved === 'object' ? value.tagRemoved : {}).forEach(function (id) {
        if (validId(id)) out.tagRemoved[id] = wsStamp(value.tagRemoved[id]);
      });
      out.updatedAt = wsStamp(value.updatedAt);
      return cloneWorkspaceMeta(out);
    }
    // 多窗口合并：标签按 tag.at、工作区分配按 assignAt 做 LWW；标签并集，顺序保持。
    function mergeWorkspaceMeta(local, remote) {
      var a = cloneWorkspaceMeta(local), b = cloneWorkspaceMeta(remote), out = emptyWorkspaceMeta();
      out.updatedAt = Math.max(a.updatedAt, b.updatedAt);
      var ids = a.tagOrder.concat(b.tagOrder);
      Object.keys(a.tags).concat(Object.keys(b.tags)).forEach(function (id) { if (ids.indexOf(id) < 0) ids.push(id); });
      ids.forEach(function (id) {
        if (out.tags[id]) return;
        var one = a.tags[id], two = b.tags[id];
        if (!one) { if (two) out.tags[id] = two; return; }
        if (!two) { out.tags[id] = one; return; }
        out.tags[id] = two.at > one.at ? two : one;
      });
      out.tagOrder = ids.filter(function (id, index) { return !!out.tags[id] && ids.indexOf(id) === index; });
      var wids = Object.keys(a.assignment).concat(Object.keys(b.assignment));
      wids.forEach(function (wid) {
        if (out.assignment[wid]) return;
        var one = a.assignment[wid], two = b.assignment[wid];
        var stampA = a.assignAt[wid] || 0, stampB = b.assignAt[wid] || 0;
        var pick = two === undefined ? one : (one === undefined ? two : (stampB > stampA ? two : one));
        if (!pick) return;
        out.assignment[wid] = pick.slice();
        out.assignAt[wid] = Math.max(stampA, stampB);
      });
      // 工作区删除墓碑：删除时间不早于分配时间时压掉分配；更新过的分配反过来让墓碑失效。
      Object.keys(a.removed).concat(Object.keys(b.removed)).forEach(function (wid) {
        out.removed[wid] = Math.max(out.removed[wid] || 0, a.removed[wid] || 0, b.removed[wid] || 0);
      });
      Object.keys(out.assignment).forEach(function (wid) {
        if (out.removed[wid] && out.removed[wid] >= out.assignAt[wid]) { delete out.assignment[wid]; delete out.assignAt[wid]; }
        else if (out.removed[wid]) delete out.removed[wid];
      });
      out.removed = capStamps(out.removed, 500);
      // 标签删除墓碑：删除时间不早于标签更新时间时压掉标签；更新过的标签反过来让墓碑失效。
      Object.keys(a.tagRemoved).concat(Object.keys(b.tagRemoved)).forEach(function (id) {
        out.tagRemoved[id] = Math.max(out.tagRemoved[id] || 0, a.tagRemoved[id] || 0, b.tagRemoved[id] || 0);
      });
      Object.keys(out.tagRemoved).forEach(function (id) {
        var tag = out.tags[id];
        if (!tag) return;
        if (out.tagRemoved[id] >= tag.at) delete out.tags[id];
        else delete out.tagRemoved[id];
      });
      out.tagOrder = out.tagOrder.filter(function (id) { return !!out.tags[id]; });
      Object.keys(out.assignment).forEach(function (wid) {
        out.assignment[wid] = out.assignment[wid].filter(function (id) { return !!out.tags[id]; });
      });
      out.tagRemoved = capStamps(out.tagRemoved, 500);
      return out;
    }
    // 宿主工作区被删除后剔除分配；返回 changed 让 controller 决定是否落盘。
    function pruneWorkspaceMeta(meta, workspaceIds) {
      var out = cloneWorkspaceMeta(meta), keep = {}, changed = false;
      (workspaceIds || []).forEach(function (id) { if (validId(id)) keep[id] = true; });
      Object.keys(out.assignment).forEach(function (wid) {
        if (keep[wid]) return;
        var stamp = Math.max(Date.now(), (out.assignAt[wid] || 0) + 1, (out.removed[wid] || 0) + 1);
        delete out.assignment[wid];
        delete out.assignAt[wid];
        out.removed[wid] = stamp;
        if (out.updatedAt < stamp) out.updatedAt = stamp;
        changed = true;
      });
      return { meta: out, changed: changed };
    }
    function workspaceTagsOf(meta, workspaceId) {
      var ids = (meta && meta.assignment && meta.assignment[workspaceId]) || [], out = [];
      ids.forEach(function (id) {
        var tag = meta.tags && meta.tags[id];
        if (tag) out.push({ id: id, name: tag.name, color: tag.color });
      });
      return out;
    }
    function workspaceTagList(meta) {
      var out = [];
      ((meta && meta.tagOrder) || []).forEach(function (id) {
        var tag = meta.tags && meta.tags[id];
        if (tag) out.push({ id: id, name: tag.name, color: tag.color });
      });
      return out;
    }
    function withWorkspaceTags(meta, workspaceId, tagIds, at) {
      if (!validId(workspaceId)) return meta;
      var out = cloneWorkspaceMeta(meta), next = [], seen = {};
      (tagIds || []).forEach(function (id) {
        if (out.tags[id] && !seen[id] && next.length < WS_TAG_LIMIT) { seen[id] = true; next.push(id); }
      });
      var before = out.assignment[workspaceId] || [];
      var same = before.length === next.length && before.every(function (id, index) { return id === next[index]; });
      if (same) return meta;
      var stamp = Math.max(wsStamp(at), Date.now(), (out.assignAt[workspaceId] || 0) + 1, (out.removed[workspaceId] || 0) + 1);
      out.assignment[workspaceId] = next;
      out.assignAt[workspaceId] = stamp;
      delete out.removed[workspaceId];
      if (out.updatedAt < stamp) out.updatedAt = stamp;
      return out;
    }
    function withNewWorkspaceTag(meta, name, color, at) {
      var text = validTagName(name);
      if (!text) return { meta: meta, error: 'invalid' };
      var out = cloneWorkspaceMeta(meta);
      var lower = text.toLowerCase(), existing = null;
      Object.keys(out.tags).forEach(function (id) { if (!existing && out.tags[id].name.toLowerCase() === lower) existing = id; });
      if (existing) return { meta: out, id: existing, created: false };
      var stamp = Math.max(wsStamp(at), Date.now(), out.updatedAt + 1);
      var id = 'tag-' + stamp.toString(36) + '-' + Math.random().toString(36).slice(2, 7);
      while (out.tags[id]) id += 'x';
      out.tags[id] = { name: text, color: wsColor(color), at: stamp };
      out.tagOrder.push(id);
      if (out.updatedAt < stamp) out.updatedAt = stamp;
      return { meta: out, id: id, created: true };
    }
    function tagUsageCount(meta, tagId) {
      var count = 0;
      Object.keys((meta && meta.assignment) || {}).forEach(function (wid) {
        if ((meta.assignment[wid] || []).indexOf(tagId) >= 0) count += 1;
      });
      return count;
    }
    function renameWorkspaceTag(meta, tagId, name, at) {
      var out = cloneWorkspaceMeta(meta);
      if (!out.tags[tagId]) return { meta: meta, error: 'missing' };
      var text = validTagName(name);
      if (!text) return { meta: meta, error: 'invalid' };
      var lower = text.toLowerCase(), duplicate = null;
      Object.keys(out.tags).forEach(function (id) {
        if (id !== tagId && !duplicate && out.tags[id].name.toLowerCase() === lower) duplicate = id;
      });
      if (duplicate) return { meta: meta, error: 'duplicate' };
      var stamp = Math.max(wsStamp(at), Date.now(), out.updatedAt + 1, out.tags[tagId].at + 1);
      out.tags[tagId] = { name: text, color: out.tags[tagId].color, at: stamp };
      delete out.tagRemoved[tagId];
      if (out.updatedAt < stamp) out.updatedAt = stamp;
      return { meta: out, id: tagId, created: false };
    }
    function setWorkspaceTagColor(meta, tagId, color, at) {
      var out = cloneWorkspaceMeta(meta);
      if (!out.tags[tagId]) return { meta: meta, error: 'missing' };
      var next = normalizeColorInput(color);
      if (!next) return { meta: meta, error: 'color' };
      var stamp = Math.max(wsStamp(at), Date.now(), out.updatedAt + 1, out.tags[tagId].at + 1);
      out.tags[tagId] = { name: out.tags[tagId].name, color: next, at: stamp };
      delete out.tagRemoved[tagId];
      if (out.updatedAt < stamp) out.updatedAt = stamp;
      return { meta: out, id: tagId };
    }
    // 删除标签：标签定义、顺序、所有工作区 assignment 一起清理，并写 tagRemoved 墓碑。
    function deleteWorkspaceTag(meta, tagId, at) {
      var out = cloneWorkspaceMeta(meta);
      if (!out.tags[tagId]) return meta;
      var stamp = Math.max(wsStamp(at), Date.now(), out.updatedAt + 1, out.tags[tagId].at + 1);
      delete out.tags[tagId];
      out.tagOrder = out.tagOrder.filter(function (id) { return id !== tagId; });
      Object.keys(out.assignment).forEach(function (wid) {
        if (out.assignment[wid].indexOf(tagId) < 0) return;
        out.assignment[wid] = out.assignment[wid].filter(function (id) { return id !== tagId; });
        out.assignAt[wid] = Math.max(out.assignAt[wid] || 0, stamp);
      });
      out.tagRemoved[tagId] = stamp;
      if (out.updatedAt < stamp) out.updatedAt = stamp;
      return out;
    }
    function normalizeWorkspaceFilter(filter) {
      filter = filter || {};
      var q = typeof filter.q === 'string' ? filter.q.trim() : '', tagIds = [], seen = {};
      (Array.isArray(filter.tagIds) ? filter.tagIds : []).forEach(function (id) {
        if (validId(id) && !seen[id]) { seen[id] = true; tagIds.push(id); }
      });
      return { q: q, tagIds: tagIds, unread: !!filter.unread, running: !!filter.running, untagged: !!filter.untagged };
    }
    function workspaceFilterActive(filter) {
      var f = normalizeWorkspaceFilter(filter);
      return !!(f.q || f.tagIds.length || f.unread || f.running || f.untagged);
    }
    function workspaceStatusActive(status) {
      return status === 'running' || status === 'loading' || status === 'approval' || status === 'answer' || status === 'plan';
    }
    // 筛选：标签之间 OR（任一命中），标签组与智能筛选/搜索之间 AND；tagIds 空 = 不按标签筛。
    function filterWorkspaces(meta, workspaces, sessions, statusOf, filter) {
      meta = meta || emptyWorkspaceMeta();
      var items = Array.isArray(workspaces) ? workspaces : ((workspaces && workspaces.items) || []);
      var f = normalizeWorkspaceFilter(filter), q = f.q.toLowerCase(), active = workspaceFilterActive(f);
      var status = typeof statusOf === 'function' ? statusOf : function () { return 'idle'; };
      var byId = (sessions && sessions.byId) || {};
      var known = {}, owned = {}, ids = [], total = 0;
      items.forEach(function (ws) {
        if (!ws || !validId(ws.workspaceId) || known[ws.workspaceId]) return;
        known[ws.workspaceId] = true;
        total += 1;
        (ws.sessionIds || []).forEach(function (sid) { owned[sid] = true; });
        var assignment = (meta.assignment && meta.assignment[ws.workspaceId]) || [];
        var tags = workspaceTagsOf(meta, ws.workspaceId);
        var match = true;
        if (f.tagIds.length) {
          match = false;
          for (var i = 0; i < f.tagIds.length; i++) {
            if (assignment.indexOf(f.tagIds[i]) >= 0) { match = true; break; }
          }
        }
        if (match && f.untagged) match = assignment.length === 0;
        var hasUnread = false, hasRunning = false;
        if (match && (f.unread || f.running)) {
          (ws.sessionIds || []).forEach(function (sid) {
            var st = status(sid);
            if (st === 'unread') hasUnread = true;
            if (workspaceStatusActive(st)) hasRunning = true;
          });
          if (f.unread && !hasUnread) match = false;
          if (f.running && !hasRunning) match = false;
        }
        if (match && q) {
          var hay = [ws.title || '', ws.path || ''].concat(tags.map(function (tag) { return tag.name; })).join('\n').toLowerCase();
          (ws.sessionIds || []).forEach(function (sid) {
            var row = byId[sid];
            if (row && row.title) hay += '\n' + String(row.title).toLowerCase();
          });
          match = hay.indexOf(q) >= 0;
        }
        if (match) ids.push(ws.workspaceId);
      });
      // 未分组桶没有 workspaceId：标签筛选下永不显示；其余条件按桶内会话判断。
      var stray = [];
      Object.keys(byId).forEach(function (sid) {
        var row = byId[sid];
        if (owned[sid] || !row || row.blank || row.origin === 'subagent') return;
        stray.push(sid);
      });
      var ungrouped = !f.tagIds.length;
      if (ungrouped && (f.unread || f.running)) {
        var ugUnread = false, ugRunning = false;
        stray.forEach(function (sid) {
          var st = status(sid);
          if (st === 'unread') ugUnread = true;
          if (workspaceStatusActive(st)) ugRunning = true;
        });
        if (f.unread && !ugUnread) ungrouped = false;
        if (f.running && !ugRunning) ungrouped = false;
      }
      if (ungrouped && q) {
        var unHay = '未分组\nungrouped';
        stray.forEach(function (sid) {
          var row = byId[sid];
          if (row && row.title) unHay += '\n' + String(row.title).toLowerCase();
        });
        ungrouped = unHay.indexOf(q) >= 0;
      }
      return { ids: ids, total: total, ungrouped: ungrouped, active: active, filter: f };
    }
    // 批量开合：只要还有收起的工作区就全部展开；全展开时变成全部收起。
    function batchExpansion(rows) {
      rows = rows || [];
      if (!rows.length) return null;
      for (var i = 0; i < rows.length; i++) if (!rows[i] || !rows[i].expanded) return 'expand';
      return 'collapse';
    }
    // 行尾标签 Holder 必须是工作区行的最后一个子元素：排在原生「⋯ / +」之后，
    // 固定在行最右侧；操作区占位由 CSS 保留，悬停只切换可见性，标签不漂移。
    function placeWsTagHolder(row, holder) {
      if (!row || !holder) return null;
      if (holder.parentNode !== row || row.lastElementChild !== holder) row.append(holder);
      return holder;
    }
    // 视图支持判定（纯函数，便于单测）：v0.5.10 曾用「DOM 组数 < workspaces.items 数」
    // 判断工作区树，结果在部分工作区未渲染时误杀整个工具条。这里只依赖 DOM 事实：
    // 有工作区行、不是搜索态即可启用；工作区树也支持，只是过滤要按祖先感知处理。
    function workspaceOrganizerSupport(info) {
      info = info || {};
      if (!info.hasSeat || !info.hasHeader) return { ok: false, reason: 'missing-sidebar' };
      if (info.searchActive) return { ok: false, reason: 'search-active' };
      if (!info.hasListArea) return { ok: false, reason: 'missing-list-area' };
      if (!info.hasTree) return { ok: false, reason: 'missing-tree' };
      if (!info.workspaceRows) return { ok: false, reason: 'no-workspace-rows' };
      return { ok: true, reason: 'workspace', mode: info.nestedSections ? 'workspace-tree' : 'workspace' };
    }
    // 祖先感知过滤：节点按 parentId 组成树；父节点只要有一个匹配后代就保持可见，
    // 但父节点自身不匹配时不展示自己的会话行（只作为到子节点的路径）。
    function workspaceFilterVisibility(nodes) {
      var byId = {}, children = {}, roots = [], out = {};
      (nodes || []).forEach(function (node) {
        if (!node || !validId(node.id)) return;
        byId[node.id] = node;
      });
      Object.keys(byId).forEach(function (id) {
        var parentId = byId[id].parentId;
        if (parentId && parentId !== id && byId[parentId]) {
          if (!children[parentId]) children[parentId] = [];
          children[parentId].push(id);
        } else {
          roots.push(id);
        }
      });
      function visit(id, seen) {
        if (out[id]) return out[id].visible;
        if (seen[id]) return false;
        seen[id] = true;
        var node = byId[id], descendant = false;
        (children[id] || []).forEach(function (childId) { if (visit(childId, seen)) descendant = true; });
        var own = !!node.match;
        out[id] = { visible: own || descendant, own: own, descendant: descendant };
        return out[id].visible;
      }
      roots.forEach(function (id) { visit(id, {}); });
      Object.keys(byId).forEach(function (id) { if (!out[id]) visit(id, {}); });
      return out;
    }
    // 批量开合的候选集合：筛选态只保留匹配工作区（树视图祖先路径不参与），
    // 无筛选时保留全部可见行。
    function workspaceBatchSelection(keys, result) {
      var set = {}, active = !!(result && result.active);
      ((result && result.ids) || []).forEach(function (id) { set[id] = true; });
      return (keys || []).filter(function (key) {
        if (!active) return true;
        if (key === 'ungrouped') return !!result.ungrouped;
        return !!set[key];
      });
    }
    // ---------- 按标签查看（路线 A）的纯逻辑 ----------
    // 视图状态只存开关与折叠；collapsed 里的 key 是 tagId 或 TAGVIEW_UNTAGGED。
    // tagIds 非空时才清理孤儿 key；标签列表尚未加载时保留原样，避免启动瞬间丢折叠。
    function normalizeTagViewState(raw, tagIds) {
      raw = raw && typeof raw === 'object' ? raw : {};
      var known = null;
      if (Array.isArray(tagIds) && tagIds.length) {
        known = {};
        tagIds.forEach(function (id) { if (validId(id)) known[id] = true; });
        known[TAGVIEW_UNTAGGED] = true;
      }
      var collapsed = {};
      var src = raw.collapsed && typeof raw.collapsed === 'object' ? raw.collapsed : {};
      Object.keys(src).forEach(function (id) {
        if (!src[id]) return;
        if (!validId(id) && id !== TAGVIEW_UNTAGGED) return;
        if (known && !known[id]) return;
        collapsed[id] = true;
      });
      return { version: 1, enabled: !!raw.enabled, collapsed: collapsed };
    }
    function toggleTagViewCollapse(collapsed, groupId) {
      var next = {}, src = collapsed || {};
      Object.keys(src).forEach(function (id) { if (src[id]) next[id] = true; });
      if (!groupId) return next;
      if (next[groupId]) delete next[groupId];
      else next[groupId] = true;
      return next;
    }
    // entries: [{ key, tagIds:[...], visible, unread }]，顺序 = 当前 DOM 顺序。
    // 返回按标签顺序排列的组；空标签组丢弃；未标注组（id=TAGVIEW_UNTAGGED）置底。
    // 多标签工作区只进第一个命中当前标签列表的标签组（主标签取舍，用户已确认）。
    function planTagView(tags, entries) {
      var groups = [], byId = {};
      (Array.isArray(tags) ? tags : []).forEach(function (tag) {
        if (!tag || !validId(tag.id) || tag.id === TAGVIEW_UNTAGGED || byId[tag.id]) return;
        var group = {
          id: tag.id, name: tag.name || tag.id, color: tag.color || 'gray', untagged: false,
          entries: [], total: 0, visible: 0, unread: 0
        };
        byId[tag.id] = group;
        groups.push(group);
      });
      var untagged = null, seen = {};
      (Array.isArray(entries) ? entries : []).forEach(function (entry) {
        if (!entry) return;
        var key = typeof entry.key === 'string' ? entry.key : '';
        if (key && seen[key]) return;
        if (key) seen[key] = true;
        var ids = Array.isArray(entry.tagIds) ? entry.tagIds : [];
        var target = null;
        for (var i = 0; i < ids.length; i++) { if (byId[ids[i]]) { target = byId[ids[i]]; break; } }
        if (!target) {
          if (!untagged) untagged = { id: TAGVIEW_UNTAGGED, name: null, color: null, untagged: true, entries: [], total: 0, visible: 0, unread: 0 };
          target = untagged;
        }
        target.entries.push(entry);
      });
      groups = groups.filter(function (group) { return group.entries.length > 0; });
      if (untagged && untagged.entries.length) groups.push(untagged);
      groups.forEach(function (group) {
        group.total = group.entries.length;
        group.visible = group.entries.filter(function (entry) { return !!entry.visible; }).length;
        group.unread = group.entries.filter(function (entry) { return !!entry.unread; }).length;
      });
      return groups;
    }
    // 关闭标签视图时恢复宿主顺序：hostKeys = ctx.workspaces.list.items 的 workspaceId 顺序。
    // 不在宿主列表里的 section 保持当前相对顺序；「未分组」放最后。
    function tagViewRestoreOrder(sectionKeys, hostKeys) {
      sectionKeys = Array.isArray(sectionKeys) ? sectionKeys : [];
      var present = {}, hasUngrouped = false;
      sectionKeys.forEach(function (key) {
        if (key === 'ungrouped') { hasUngrouped = true; return; }
        if (key) present[key] = true;
      });
      var out = [], added = {};
      (Array.isArray(hostKeys) ? hostKeys : []).forEach(function (key) {
        if (!key || !present[key] || added[key]) return;
        added[key] = true;
        out.push(key);
      });
      sectionKeys.forEach(function (key) {
        if (!key || key === 'ungrouped' || added[key]) return;
        added[key] = true;
        out.push(key);
      });
      if (hasUngrouped) out.push('ungrouped');
      return out;
    }
    function clampScroll(value, max) {
      var top = typeof value === 'number' && isFinite(value) ? value : 0;
      var limit = typeof max === 'number' && isFinite(max) && max > 0 ? max : 0;
      return Math.max(0, Math.min(top, limit));
    }
    function basename(p) {
      if (typeof p !== 'string' || !p) return '';
      var parts = p.replace(/[\\/]+$/, '').split(/[\\/]/);
      return parts[parts.length - 1] || '';
    }
    function currentMain(list) {
      var byId = list && list.byId ? list.byId : {};
      var ids = Object.keys(byId);
      for (var i = 0; i < ids.length; i++) {
        var r = byId[ids[i]];
        if (r && r.retainedBy && (r.retainedBy.mainView || 0) > 0) return ids[i];
      }
      return null;
    }
    // 宿主把「审批 / 回答 / 计划待审」卡片注入到 conversation.composer 槽，
    // 也就是挂在 [data-composer-seat] 内部：整块 seat 淡出时卡片会一起消失且不可点击。
    // 下面三个属性是宿主插件（ui-approval / ui-user-questions）的稳定 DOM 标记（不是哈希类名）。
    var PENDING_CARD_SELECTOR = '[data-approval-key],[data-question-key],[data-plan-review-key]';
    function hasPendingCard(root) {
      return !!(root && typeof root.querySelector === 'function' && root.querySelector(PENDING_CARD_SELECTOR));
    }
    // 阅读收起的开关注解：默认开（stored 缺失或不是 'off'），崩溃保护只压制当次运行。
    function readModeFrom(stored, suppressed) { return !suppressed && stored !== 'off'; }
    // 主面板被侧栏的全局视图/配置占用时（[data-global-panel]），当前没有「当前会话」，
    // 标签条不应把任何 chip 标成选中。
    function stripActive(active, globalView) { return globalView ? null : active; }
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
    // 让 chip 完整落在可见区（左右各留 pad）需要调整的 scrollLeft 增量；0 表示已可见。
    function scrollAdjust(rect, box, pad) {
      pad = pad || 0;
      if (!rect || !box) return 0;
      if (rect.left < box.left + pad) return rect.left - box.left - pad;
      if (rect.right > box.right - pad) return rect.right - box.right + pad;
      return 0;
    }
    // 会话切换器的标题匹配：子串优先；不连续时退回字符子序列。positions 是高亮区间（UTF-16 索引）。
    function fuzzyMatch(text, query) {
      var source = String(text == null ? '' : text);
      var q = String(query == null ? '' : query).trim().toLowerCase();
      if (!q) return { score: 0, positions: [] };
      var lower = source.toLowerCase();
      var at = lower.indexOf(q), i, positions = [];
      if (at >= 0) {
        for (i = 0; i < q.length; i++) positions.push(at + i);
        return { score: 1000 - Math.min(at, 240), positions: positions };
      }
      var from = 0, gaps = 0, last = -1;
      for (i = 0; i < q.length; i++) {
        var hit = lower.indexOf(q.charAt(i), from);
        if (hit < 0) return null;
        if (last >= 0) gaps += hit - last - 1;
        positions.push(hit); last = hit; from = hit + 1;
      }
      var span = positions[positions.length - 1] - positions[0] + 1;
      return { score: 500 - gaps * 4 - (span - q.length) * 3 - positions[0], positions: positions };
    }
    // 过滤一组会话行：标题与工作区名都参与匹配；标题命中优先。不重排，保持调用方给的顺序。
    function filterSwitcher(rows, query) {
      var q = String(query == null ? '' : query).trim();
      if (!q) return (rows || []).map(function (row) { return { row: row, positions: [], wsPositions: [], score: 0 }; });
      var out = [];
      (rows || []).forEach(function (row) {
        var titleHit = fuzzyMatch(row && row.title, q);
        var wsHit = fuzzyMatch(row && row.workspace, q);
        if (!titleHit && !wsHit) return;
        out.push({
          row: row,
          positions: titleHit ? titleHit.positions : [],
          wsPositions: wsHit ? wsHit.positions : [],
          score: titleHit ? titleHit.score : wsHit.score - 200
        });
      });
      return out;
    }
    // 切换器的分组/行结构与普通会话行共用：置顶行只多一个标题后的图钉，不改变行首状态点。
    function switcherPinIcon() { return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M9.6 1.6l4.8 4.8-2.1.5-2.4 2.4-.3 2.5-5.4-5.4 2.5-.3L9.1 3.7l.5-2.1z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><path d="M6.7 9.3L2.4 13.6" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>'; }
    function switcherHighlighted(doc, text, positions) {
      var frag = doc.createDocumentFragment(), value = String(text == null ? '' : text);
      var marks = {}, i;
      (positions || []).forEach(function (at) { marks[at] = true; });
      var buffer = '', inMark = false;
      function flush() {
        if (!buffer) return;
        if (inMark) { var m = doc.createElement('mark'); m.textContent = buffer; frag.appendChild(m); }
        else frag.appendChild(doc.createTextNode(buffer));
        buffer = '';
      }
      for (i = 0; i < value.length; i++) {
        var next = !!marks[i];
        if (next !== inMark) { flush(); inMark = next; }
        buffer += value.charAt(i);
      }
      flush();
      return frag;
    }
    function buildSwitcherGroup(doc, label, rows, prefix, currentLabel) {
      if (!rows || !rows.length) return null;
      var head = doc.createElement('div');
      head.className = 'qa-switcher-group-head';
      var name = doc.createElement('b');
      name.textContent = label;
      var count = doc.createElement('span');
      count.className = 'qa-switcher-count';
      count.textContent = String(rows.length);
      // 所有分组标题都只有「名称 + 数量」；置顶不额外加图标，避免标题缩进和字号不一致。
      head.append(name, count);
      var group = doc.createElement('div');
      group.className = 'qa-switcher-group';
      group.setAttribute('role', 'group');
      group.setAttribute('aria-label', label);
      group.appendChild(head);
      rows.forEach(function (row, index) {
        var el = doc.createElement('div');
        el.className = 'qa-switcher-row';
        el.id = 'qa-switcher-' + prefix + '-' + index;
        el.setAttribute('role', 'option');
        el.setAttribute('data-id', row.id);
        el.setAttribute('data-state', row.status);
        if (prefix === 'pinned') el.setAttribute('data-pinned', 'true');
        el.setAttribute('aria-selected', 'false');
        var dot = doc.createElement('span');
        dot.className = 'qa-switcher-dot';
        dot.setAttribute('aria-hidden', 'true');
        var title = doc.createElement('span');
        title.className = 'qa-switcher-name';
        title.appendChild(switcherHighlighted(doc, row.title, row.positions));
        // 行首始终保持「状态点 → 标题」；图钉放在标题之后，不影响跨分组的左对齐。
        el.append(dot, title);
        if (prefix === 'pinned') {
          var rowPin = doc.createElement('span');
          rowPin.className = 'qa-switcher-pin qa-switcher-row-pin';
          rowPin.innerHTML = switcherPinIcon();
          rowPin.setAttribute('role', 'img');
          rowPin.setAttribute('aria-label', label);
          rowPin.title = label;
          el.appendChild(rowPin);
        }
        if (row.current) {
          var badge = doc.createElement('span');
          badge.className = 'qa-switcher-badge';
          badge.textContent = currentLabel;
          el.appendChild(badge);
        }
        var ws = doc.createElement('span');
        ws.className = 'qa-switcher-ws';
        ws.appendChild(switcherHighlighted(doc, row.workspace, row.wsPositions));
        el.appendChild(ws);
        el.title = (row.workspace ? row.workspace + ' · ' : '') + row.title;
        group.appendChild(el);
      });
      return group;
    }
    // 权限模式循环：宿主目录里的顺序就是用户看到的顺序；auto/custom 不参与循环。
    // 切到 danger-full-access 会直接写值（等同 /permission danger-full-access，宿主 GUI 的风险确认不经过这里）。
    var LOCAL_PERMISSION_BINDING = { code: 'Tab', modifiers: ['shift'] };
    var FALLBACK_PERMISSION_PRESETS = ['read-only', 'workspace-write', 'danger-full-access'];
    function nextPermissionPreset(values, current) {
      var list = [], i, value;
      for (i = 0; i < (values || []).length; i++) {
        value = values[i];
        if (typeof value !== 'string' || !value || value === 'custom' || value === 'auto') continue;
        if (list.indexOf(value) < 0) list.push(value);
      }
      if (!list.length) return null;
      var at = current ? list.indexOf(current) : -1;
      return at < 0 ? list[0] : list[(at + 1) % list.length];
    }
    function permissionPresetValues(catalog) {
      var out = [], options = catalog && catalog.options, i, value;
      for (i = 0; i < (options || []).length; i++) {
        value = options[i] && options[i].value;
        if (typeof value !== 'string' || !value || value === 'custom' || value === 'auto') continue;
        if (out.indexOf(value) < 0) out.push(value);
      }
      return out;
    }
    // 权限命令在宿主里不设默认键（Shift+Tab 经宿主原生键盘桥接会抢走菜单/编辑器的 Shift+Tab），
    // 所以由插件自己的 window keydown 兜底；用户在设置里改了键就以宿主的绑定为准。
    function permissionBindingFor(row, local) {
      if (!row) return local || null;
      if (row.binding) return row.binding;
      return row.modified ? null : (local || null);
    }
    // DOM 兜底必须与宿主配置一致：catalog 里有该命令 → 用它当前的绑定（binding=null 表示用户解绑，旧键即失效）；
    // catalog 里没有该命令（快捷键服务不可用/注册失败）→ 才退回插件声明的默认键。
    function fallbackBindingFor(row, declared) {
      if (row) return row.binding || null;
      return declared || null;
    }
    // 事件是否命中一条宿主 binding（code + 精确修饰键集合；mac 的 primary=meta，其它平台=ctrl）。
    function bindingMatches(event, binding, mac) {
      if (!binding || !binding.code || binding.code !== event.code) return false;
      var want = [], have = [], i, m, mods = binding.modifiers || [];
      for (i = 0; i < mods.length; i++) {
        m = mods[i];
        if (m === 'primary') want.push(mac ? 'meta' : 'ctrl');
        else if (m === 'meta' || m === 'cmd' || m === 'command') want.push('meta');
        else if (m === 'ctrl' || m === 'control') want.push('ctrl');
        else want.push(m);
      }
      if (event.shiftKey) have.push('shift');
      if (event.altKey) have.push('alt');
      if (event.metaKey) have.push('meta');
      if (event.ctrlKey) have.push('ctrl');
      want.sort();
      have.sort();
      if (want.length !== have.length) return false;
      for (i = 0; i < want.length; i++) if (want[i] !== have[i]) return false;
      return true;
    }
    function keyLabel(binding, mac) {
      if (!binding || !binding.code) return null;
      var parts = [], mods = binding.modifiers || [], i, m;
      for (i = 0; i < mods.length; i++) {
        m = mods[i];
        if (m === 'primary') parts.push(mac ? '⌘' : 'Ctrl');
        else if (m === 'shift') parts.push(mac ? '⇧' : 'Shift');
        else if (m === 'alt') parts.push(mac ? '⌥' : 'Alt');
        else if (m === 'meta' || m === 'cmd' || m === 'command') parts.push(mac ? '⌘' : 'Meta');
        else if (m === 'ctrl' || m === 'control') parts.push(mac ? '⌃' : 'Ctrl');
      }
      var code = binding.code, name = code;
      if (code.indexOf('Key') === 0) name = code.slice(3);
      else if (code.indexOf('Digit') === 0) name = code.slice(5);
      else if (code === 'BracketLeft') name = '[';
      else if (code === 'BracketRight') name = ']';
      else if (code === 'Enter') name = 'Enter';
      else if (code === 'Escape') name = 'Esc';
      parts.push(name);
      return parts.join(mac ? '' : '+');
    }
    // dsh-remote IDE 切换按钮的选择器（纯函数）：IDE 开启时优先「返回普通模式」。
    function ideToggleTarget(root) {
      if (!root || typeof root.querySelector !== 'function') return null;
      return root.querySelector('[data-rw-ide-exit]') || root.querySelector('[data-rw-ide-toggle]:not([disabled])');
    }
    // 会话区域判定（纯函数）：栈内仍是主面板的会话区才允许 session 级快捷键。
    function sessionRegionFor(flags) {
      flags = flags || {};
      if (flags.modal) return false;
      if (flags.host) return true;
      if (!flags.hasMain) return true;
      if (!flags.inMain) return false;
      return !flags.globalPanel;
    }
    // 模态门控（纯查询）：页面上只要有一个可见的 aria-modal / <dialog open> 模态，
    // quick-action 的全局快捷键与宿主注册的 resolve 都必须放行，不能抢焦点、切标签
    // 或切 IDE。quick-action 自己的切换器由 switcherOpen 分支单独处理，这里跳过它的
    // 节点，避免「用同一个键关闭切换器」被误挡；其它插件与宿主模态都算外来模态。
    function hasForeignDialog(root) {
      var scope = root || (typeof document !== 'undefined' ? document : null);
      if (!scope || typeof scope.querySelectorAll !== 'function') return false;
      var nodes;
      try {
        nodes = scope.querySelectorAll('[role="dialog"][aria-modal="true"], [role="alertdialog"][aria-modal="true"], [aria-modal="true"], dialog[open]');
      } catch (_) { return false; }
      for (var i = 0; i < nodes.length; i++) {
        var el = nodes[i];
        if (!el || typeof el !== 'object') continue;
        if (typeof el.closest === 'function') {
          if (el.closest('[data-dsh-quick-action="switcher"]')) continue;
          if (el.closest('[hidden],[aria-hidden="true"]')) continue;
        }
        if (el.hidden === true) continue;
        if (typeof el.getAttribute === 'function' && el.getAttribute('aria-hidden') === 'true') continue;
        if (typeof el.getClientRects === 'function') {
          try { if (el.getClientRects().length === 0) continue; } catch (_) {}
        } else if (typeof el.getBoundingClientRect === 'function') {
          try {
            var rect = el.getBoundingClientRect();
            if (rect && rect.width === 0 && rect.height === 0) continue;
          } catch (_) {}
        }
        if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
          try {
            var computed = window.getComputedStyle(el);
            if (computed && (computed.display === 'none' || computed.visibility === 'hidden')) continue;
          } catch (_) {}
        }
        return true;
      }
      return false;
    }
    function isMacPlatform() {
      try {
        var nav = typeof navigator === 'undefined' ? null : navigator;
        return /Mac|iPhone|iPad|iPod/.test(String((nav && nav.platform) || '') + ' ' + String((nav && nav.userAgent) || ''));
      } catch (_) { return false; }
    }
    // 崩溃保护：只有「上次启动后 2 分钟内就结束」才算异常退出；正常关闭/长会话即使残留 token 也按正常算。
    // 连续两次异常才压制本次运行，避免崩溃循环，同时不再把普通重启误判成崩溃（之前会把 streak 累加到永远关闭）。
    function crashState(hadToken, storedStreak, ageMs) {
      var streak = Number(storedStreak || 0) || 0;
      var crashed = !!hadToken && typeof ageMs === 'number' && ageMs >= 0 && ageMs < 120000;
      streak = crashed ? streak + 1 : 0;
      return { streak: streak, suppress: streak >= 2 };
    }
    // session token 形如 qa-<启动毫秒>-<随机串>，用来算上次运行持续了多久。
    function tokenAge(token, now) {
      if (typeof token !== 'string') return -1;
      var parts = token.split('-');
      var at = Number(parts[1]);
      if (!at || !isFinite(at)) return -1;
      return (typeof now === 'number' ? now : Date.now()) - at;
    }
    function createController(ctx, options) {
      options = options || {};
      var ls = options.storage, state, lastClosedRaw = '';
      var changed = options.changed || function () {}, getLang = options.lang || function () { return 'en'; };
      var wsMeta;
      try { wsMeta = parseWorkspaceMeta(ls && ls.getItem(WS_KEY), getLang()); } catch (_) { wsMeta = defaultWorkspaceMeta(getLang()); }
      var wsFilter = normalizeWorkspaceFilter({});
      try { state = parse(ls && ls.getItem(KEY)); } catch (_) { state = parse(null); }
      // 独立墓碑键优先于主键里的状态：旧版本整表覆盖 KEY 后，关闭记录仍能找回来。
      if (ls) {
        try {
          var storedClosed = parseClosed(ls.getItem(CLOSED_KEY));
          if (Object.keys(storedClosed).length) {
            state = mergeStates(state, { version: 1, enabled: true, ids: [], active: null, read: [], at: {}, closed: storedClosed });
          }
        } catch (_) {}
      }
      var observers = new Set(), disposers = [], alive = true, notice = '', lastMain = null;
      var dismissed = new Set(Array.isArray(state.read) ? state.read : []);
      var list = ctx.sessions.list.getSnapshot(), suppressed = null, draftId = null, syncing = false, again = false, saveTimer = null, restored = false;
      var ATTENTION = { approval: 0, plan: 1, answer: 2, unread: 3 }; var lastAttention = null;
      function words() { return WORDS[getLang()] || WORDS.en; }
      // 同一毫秒里的加入/关闭必须分先后：后发生的动作拿严格更大的时间戳。
      function stampAfter(previous) { var now = Date.now(); return now > previous ? now : previous + 1; }
      // 关闭墓碑：记录 id 被关闭的时刻，合并时压过更早的「加入」记录，旧快照就复活不了它。
      function tombstone(id) {
        state.closed = state.closed || {};
        var previous = Math.max((state.at && state.at[id]) || 0, state.closed[id] || 0);
        state.closed[id] = stampAfter(previous);
        if (state.at) delete state.at[id];
      }
      function clearTombstone(id) { if (state.closed && state.closed[id]) delete state.closed[id]; }
      // 加入标签：清墓碑、记加入时间；超过 50 个时丢最早的一个（与 parse 的上限一致）。
      function addId(id) {
        if (!validId(id) || state.ids.indexOf(id) >= 0) return false;
        state.at = state.at || {};
        var previous = Math.max(state.at[id] || 0, (state.closed && state.closed[id]) || 0);
        state.ids.push(id);
        state.at[id] = stampAfter(previous);
        clearTombstone(id);
        while (state.ids.length > 50) {
          var dropped = state.ids.shift();
          if (state.at && state.at[dropped]) delete state.at[dropped];
        }
        return true;
      }
      function removeId(id) {
        var at = state.ids.indexOf(id);
        if (at < 0) return false;
        state.ids.splice(at, 1);
        tombstone(id);
        return true;
      }
      // 写盘前先读回最新值做合并：任何旧实例保存时都会带上别人更新的关闭墓碑，不会整表覆盖。
      function writeState() {
        try {
          ls.setItem(KEY, serial(state));
          var closedRaw = JSON.stringify(state.closed || {});
          if (closedRaw !== lastClosedRaw) { lastClosedRaw = closedRaw; ls.setItem(CLOSED_KEY, closedRaw); }
        } catch (_) {}
      }
      function workspaceSerial() { return JSON.stringify(wsMeta); }
      // 标签数据同样先读回远端再合并，避免两个窗口互相整表覆盖。
      function saveWorkspaceNow() {
        if (!ls) return;
        try {
          var raw = ls.getItem(WS_KEY);
          if (raw) wsMeta = mergeWorkspaceMeta(wsMeta, parseWorkspaceMeta(raw, getLang()));
          ls.setItem(WS_KEY, workspaceSerial());
        } catch (_) {}
      }
      function saveNow() {
        state.read = Array.from(dismissed);
        if (!ls) return;
        try {
          var remoteRaw = ls.getItem(KEY);
          if (remoteRaw) {
            var merged = mergeStates(state, parse(remoteRaw));
            merged.enabled = state.enabled;
            state = merged;
            dismissed = new Set(state.read);
          }
          writeState();
          saveWorkspaceNow();
        } catch (_) {}
      }
      function persist() { if (!ls || saveTimer !== null) return; saveTimer = setTimeout(function () { saveTimer = null; saveNow(); }, 60); }
      // 关键路径（关闭/退出）立即落盘，不等 60ms 防抖。
      function flush() { if (saveTimer !== null) { clearTimeout(saveTimer); saveTimer = null; } saveNow(); }
      // 另一个客户端改写了 localStorage：合并进本地状态，不写回（避免两个窗口互相 ping-pong）。
      // 例外：如果对方把已关闭的标签写回来了（老版本/旧快照），立刻把带墓碑的合并结果写回磁盘。
      function mergeStorage(raw) {
        if (!raw) return false;
        var remote; try { remote = parse(raw); } catch (_) { return false; }
        var merged = mergeStates(state, remote);
        merged.enabled = state.enabled;
        var before = serial(state), after = serial(merged);
        state = merged;
        dismissed = new Set(state.read);
        var resurrected = (remote.ids || []).some(function (id) {
          return !!(merged.closed[id] && merged.closed[id] >= (merged.at[id] || 0));
        });
        if (resurrected && ls && after !== raw) writeState();
        if (after !== before) { emit(); return true; }
        return false;
      }
      function mergeWorkspaceStorage(raw) {
        if (!raw) return false;
        var before = workspaceSerial();
        try { wsMeta = mergeWorkspaceMeta(wsMeta, parseWorkspaceMeta(raw, getLang())); } catch (_) { return false; }
        if (workspaceSerial() !== before) { emit(); return true; }
        return false;
      }
      function emit() { observers.forEach(function (fn) { try { fn(); } catch (_) {} }); changed(); }
      function archived(id) { var snap = ctx.workspaces.list.getSnapshot(); return (snap.archivedSessionIds || []).indexOf(id) >= 0; }
      function rawStatus(id) {
        var live = ctx.uiSession.sessionStatus.getSnapshot().get(id);
        var row = list.byId[id];
        if (live && live.pendingInteraction) {
          var kind = live.pendingInteraction.kind;
          if (kind === 'approval') return 'approval';
          if (kind === 'plan-review') return 'plan';
          if (kind === 'question') return 'answer';
          return 'answer';
        }
        if (live && live.running === true) return 'running';
        if (row && row.running) return 'running';
        if (live && live.completionUnread) return 'unread';
        if (!row) return 'loading';
        return 'idle';
      }
      function status(id) { var value = rawStatus(id); return value === 'unread' && dismissed.has(id) ? 'idle' : value; }
      // 工作区筛选里的「有未读 / 运行中」不把已归档会话算进去（宿主列表本身也不显示）。
      function workspaceStatus(id) { return archived(id) ? 'idle' : status(id); }
      function pruneRead() {
        var liveMap = ctx.uiSession.sessionStatus.getSnapshot(), changed = false;
        dismissed.forEach(function (id) {
          var row = list.byId[id], live = liveMap.get(id);
          var keep = !!row && state.ids.indexOf(id) >= 0 && live && live.completionUnread === true && !live.pendingInteraction && live.running !== true && !row.running;
          if (!keep) { dismissed.delete(id); changed = true; }
        });
        if (changed) { state.read = Array.from(dismissed); persist(); }
      }
      function markAllRead() {
        var marked = 0;
        state.ids.forEach(function (id) { if (status(id) === 'unread') { dismissed.add(id); marked += 1; } });
        if (!marked) return 0;
        state.read = Array.from(dismissed);
        persist(); emit();
        return marked;
      }
      function workspaceName(id) {
        var snap = ctx.workspaces.list.getSnapshot(), items = snap.items || [], row = list.byId[id], i;
        for (i = 0; i < items.length; i++) {
          if ((items[i].sessionIds || []).indexOf(id) >= 0) return items[i].title || basename(items[i].path);
        }
        if (row && row.cwd) {
          for (i = 0; i < items.length; i++) if (items[i].path === row.cwd) return items[i].title || basename(items[i].path);
          return basename(row.cwd);
        }
        return '';
      }
      function titleOf(id) {
        var row = list.byId[id];
        if (!row) return words().loading;
        if (row.blank) return words().new;
        return row.title || words().unnamed;
      }
      function rows() {
        var out = [];
        state.ids.forEach(function (id) { out.push({ id: id, draft: false, workspace: workspaceName(id), title: titleOf(id), status: status(id) }); });
        if (draftId && state.ids.indexOf(draftId) < 0) out.push({ id: draftId, draft: true, workspace: workspaceName(draftId), title: titleOf(draftId), status: status(draftId) });
        return out;
      }
      function activeId() { return lastMain; }
      // 当前会话是否正在等用户处理（审批 / 回答 / 计划待审）。用于阻止输入框淡出把卡片一起藏掉。
      function activePending() {
        if (!lastMain || lastMain === draftId) return false;
        var live = ctx.uiSession.sessionStatus.getSnapshot().get(lastMain);
        return !!(live && live.pendingInteraction);
      }
      function sync() {
        if (!alive) return;
        if (syncing) { again = true; return; }
        syncing = true;
        try {
          do {
            again = false;
            list = ctx.sessions.list.getSnapshot();
            var main = currentMain(list);
            if (list.phase === 'ready') {
              var keep = [];
              state.ids.forEach(function (s) {
                var r = list.byId[s];
                if (r && !r.blank && !archived(s)) keep.push(s);
                else tombstone(s);
              });
              if (keep.length !== state.ids.length) { state.ids = keep; persist(); }
            }
            // 宿主删除工作区后，清掉它的标签分配；只在 workspace 快照 ready 时做，避免启动期误删。
            var wsSnap = ctx.workspaces.list.getSnapshot();
            if (wsSnap && wsSnap.phase === 'ready') {
              var keepWs = (wsSnap.items || []).map(function (item) { return item && item.workspaceId; });
              // 空工作区列表可能是启动/加载瞬间；没有可保留的 id 时不动标签，避免误清空。
              if (keepWs.length) {
                var pruned = pruneWorkspaceMeta(wsMeta, keepWs);
                if (pruned.changed) { wsMeta = pruned.meta; persist(); }
              }
            }
            // 主选择已经离开刚关闭的标签：解除关闭抑制，之后外部打开同一会话
            // （看板「打开会话」/ 侧栏等走的宿主 uiWorkspace.openSession）应恢复标签。
            if (main && main !== suppressed && suppressed !== null) suppressed = null;
            if (main && main !== suppressed) {
              var row = list.byId[main];
              if (row && row.blank) {
                if (removeId(main)) persist();
                draftId = main;
              } else if (row) {
                if (draftId === main) draftId = null;
                if (addId(main)) persist();
              }
            }
            if (draftId && draftId !== main) draftId = null;
            if (main && main !== suppressed && main !== lastMain) lastMain = main;
            if (main && main !== suppressed && state.active !== main) { state.active = main; persist(); }
            if (list.phase === 'ready') pruneRead();
            if (!restored && list.phase === 'ready') {
              restored = true;
              var saved = state.active;
              if (saved && state.enabled && state.ids.indexOf(saved) >= 0 && main !== saved && list.byId[saved] && !list.byId[saved].blank) {
                try { ctx.uiWorkspace.openSession(saved); } catch (_) {}
              }
            }
          } while (again);
        } finally { syncing = false; }
        emit();
      }
      function navigate(id) {
        if (!validId(id)) { notice = words().unavailable; emit(); return false; }
        var row = list.byId[id];
        if (!row && id !== draftId) { notice = words().unavailable; emit(); return false; }
        if (row && row.blank && id !== draftId) { notice = words().unavailable; emit(); return false; }
        if (archived(id)) { notice = words().archived; emit(); return false; }
        try { ctx.uiWorkspace.openSession(id); return true; } catch (_) { notice = words().failed; emit(); return false; }
      }
      function open(id) {
        notice = '';
        suppressed = null;
        if (id !== draftId && validId(id)) {
          if (state.ids.indexOf(id) < 0) { if (addId(id)) persist(); }
          else clearTombstone(id);
        }
        return navigate(id);
      }
      function close(id) {
        if (id === draftId) {
          if (!state.ids.length) return false;
          draftId = null;
          suppressed = id;
          tombstone(id);
          flush();
          open(state.ids[state.ids.length - 1]);
          sync();
          return true;
        }
        var index = state.ids.indexOf(id);
        if (index < 0) return false;
        removeId(id);
        // 关闭是用户明确动作：立即落盘，避免「刚关掉就退出」时防抖定时器来不及写。
        flush();
        if (id === lastMain) {
          suppressed = id;
          var next = state.ids[Math.min(index, state.ids.length - 1)];
          if (next) navigate(next);
          else { try { ctx.uiWorkspace.startSession(); } catch (_) { notice = words().failed; } }
        }
        sync();
        return true;
      }
      function newSession() {
        notice = '';
        suppressed = null;
        try { ctx.uiWorkspace.startSession(); } catch (_) { notice = words().failed; }
        sync();
      }
      function attentionRows() {
        var byId = list.byId || {}, out = [];
        Object.keys(byId).forEach(function (id) {
          var row = byId[id];
          if (!row || row.blank || row.origin === 'subagent') return;
          if (archived(id)) return;
          var st = status(id);
          if (ATTENTION[st] === undefined) return;
          out.push({ id: id, status: st, updatedAt: row.updatedAt || 0 });
        });
        out.sort(function (a, b) {
          var d = ATTENTION[a.status] - ATTENTION[b.status];
          return d !== 0 ? d : (b.updatedAt - a.updatedAt);
        });
        return out;
      }
      function focusAttention() {
        var list = attentionRows();
        if (!list.length) { notice = words().noAttention; emit(); return false; }
        var index = -1;
        for (var i = 0; i < list.length; i++) if (list[i].id === lastAttention) { index = i; break; }
        var next = list[(index + 1) % list.length];
        lastAttention = next.id;
        return open(next.id);
      }
      // 拖动排序：ids 必须恰好覆盖当前已持久化的标签（draft 影子标签不参与）。
      function reorder(ids) {
        if (!Array.isArray(ids) || ids.length !== state.ids.length) return false;
        var seen = {}, next = [];
        for (var i = 0; i < ids.length; i++) {
          var id = ids[i];
          if (!validId(id) || seen[id] || state.ids.indexOf(id) < 0) return false;
          seen[id] = true;
          next.push(id);
        }
        var same = true;
        for (var j = 0; j < next.length; j++) if (next[j] !== state.ids[j]) { same = false; break; }
        if (same) return false;
        state.ids = next;
        persist();
        emit();
        return true;
      }
      function switchBy(delta) {
        var order = rows().map(function (r) { return r.id; });
        if (order.length < 2) return false;
        var i = order.indexOf(lastMain);
        if (i < 0) i = 0;
        var next = order[(i + delta + order.length) % order.length];
        if (!next || next === lastMain) return false;
        return open(next);
      }
      // ⌘1–⌘9：按标签从左到右的顺序跳到第 index 个会话（含「新会话」影子标签）。
      function jumpTo(index) {
        var list = rows();
        if (typeof index !== 'number' || index % 1 !== 0 || index < 1 || index > list.length) return false;
        return open(list[index - 1].id);
      }
      // 快速切换器数据：置顶会话（DSH 原生星标）+ 运行中（审批 > 评审 > 回复 > 执行中）+ 已打开（标签顺序）+ 最近使用（updatedAt 倒序）。
      // 置顶组排最前，组内沿用 Host 的 pinnedSessionIds 顺序（最近置顶在前）；置顶 id 从后续三组剔除，
      // 运行中再从已打开/最近使用剔除；已打开再剔除最近使用；最后统一按标题 / 工作区过滤。
      function switcherRows(query) {
        var q = String(query == null ? '' : query).trim();
        var byId = list.byId || {}, pinned = [], pinnedIds = {}, running = [], runningIds = {};
        var order = { approval: 0, plan: 1, answer: 2, running: 3, unread: 4, loading: 5 };
        var workspaceSnap = ctx.workspaces.list.getSnapshot();
        (workspaceSnap.pinnedSessionIds || []).forEach(function (id) {
          if (pinnedIds[id]) return;
          pinnedIds[id] = true;
          var row = byId[id];
          if (!row || row.blank || row.origin === 'subagent' || archived(id)) return;
          pinned.push({ id: id, title: titleOf(id), workspace: workspaceName(id), status: status(id), updatedAt: row.updatedAt || 0, draft: false, current: id === lastMain });
        });
        Object.keys(byId).forEach(function (id) {
          if (pinnedIds[id]) return;
          var row = byId[id];
          if (!row || row.blank || row.origin === 'subagent' || archived(id)) return;
          var st = status(id);
          if (order[st] === undefined) return;
          running.push({ id: id, title: titleOf(id), workspace: workspaceName(id), status: st, updatedAt: row.updatedAt || 0, draft: false, current: id === lastMain });
          runningIds[id] = true;
        });
        running.sort(function (a, b) {
          var d = order[a.status] - order[b.status];
          return d !== 0 ? d : (b.updatedAt || 0) - (a.updatedAt || 0);
        });
        var opened = rows().filter(function (r) { return !runningIds[r.id] && !pinnedIds[r.id]; }).map(function (r) {
          return { id: r.id, title: r.title, workspace: r.workspace, status: r.status, draft: r.draft, current: r.id === lastMain };
        });
        var seen = {};
        opened.forEach(function (r) { seen[r.id] = true; });
        var recent = [];
        Object.keys(byId).forEach(function (id) {
          if (runningIds[id] || pinnedIds[id] || seen[id]) return;
          var row = byId[id];
          if (!row || row.blank || row.origin === 'subagent' || archived(id)) return;
          recent.push({ id: id, title: titleOf(id), workspace: workspaceName(id), status: status(id), updatedAt: row.updatedAt || 0, draft: false, current: false });
        });
        recent.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
        var pinnedHit = filterSwitcher(pinned, q), runningHit = filterSwitcher(running, q), openHit = filterSwitcher(opened, q), recentHit = filterSwitcher(recent, q);
        function merge(hits) {
          return hits.map(function (hit) {
            var row = hit.row;
            return { id: row.id, title: row.title, workspace: row.workspace, status: row.status, draft: row.draft, current: row.current, positions: hit.positions, wsPositions: hit.wsPositions };
          });
        }
        return { query: q, pinned: merge(pinnedHit), running: merge(runningHit), opened: merge(openHit), recent: merge(recentHit), total: pinnedHit.length + runningHit.length + openHit.length + recentHit.length };
      }
      disposers.push(ctx.sessions.list.subscribe(sync));
      disposers.push(ctx.uiSession.sessionStatus.subscribe(sync));
      disposers.push(ctx.workspaces.list.subscribe(sync));
      var api = {
        words: words,
        status: status,
        activePending: activePending,
        snapshot: function () { return { enabled: state.enabled, ids: state.ids.slice(), rows: rows(), active: lastMain, draftId: draftId, notice: notice, storage: serial(state) }; },
        subscribe: function (fn) { observers.add(fn); return function () { observers.delete(fn); }; },
        open: open,
        close: close,
        focusAttention: focusAttention,
        markAllRead: markAllRead,
        newSession: newSession,
        switchBy: switchBy,
        jumpTo: jumpTo,
        switcherRows: switcherRows,
        reorder: reorder,
        setEnabled: function (value) { state.enabled = !!value; persist(); emit(); },
        dismiss: function () { notice = ''; emit(); },
        sync: sync,
        flush: flush,
        mergeStorage: mergeStorage,
        // ---------- 工作区标签 / 筛选 ----------
        workspaceMeta: function () { return cloneWorkspaceMeta(wsMeta); },
        workspaceStorage: function () { return workspaceSerial(); },
        tagList: function () { return workspaceTagList(wsMeta); },
        workspaceTags: function (workspaceId) { return workspaceTagsOf(wsMeta, workspaceId); },
        filter: function () { return normalizeWorkspaceFilter(wsFilter); },
        filterActive: function () { return workspaceFilterActive(wsFilter); },
        filteredWorkspaces: function () {
          var snap = ctx.workspaces.list.getSnapshot();
          return filterWorkspaces(wsMeta, snap.items || [], list, workspaceStatus, wsFilter);
        },
        setFilter: function (patch) {
          patch = patch || {};
          var next = normalizeWorkspaceFilter({
            q: patch.q !== undefined ? patch.q : wsFilter.q,
            tagIds: patch.tagIds !== undefined ? patch.tagIds : wsFilter.tagIds,
            unread: patch.unread !== undefined ? patch.unread : wsFilter.unread,
            running: patch.running !== undefined ? patch.running : wsFilter.running,
            untagged: patch.untagged !== undefined ? patch.untagged : wsFilter.untagged
          });
          if (JSON.stringify(next) === JSON.stringify(wsFilter)) return false;
          wsFilter = next;
          emit();
          return true;
        },
        toggleFilterTag: function (tagId) {
          if (!validId(tagId)) return false;
          var ids = wsFilter.tagIds.slice(), at = ids.indexOf(tagId);
          if (at >= 0) ids.splice(at, 1);
          else ids.push(tagId);
          return api.setFilter({ tagIds: ids });
        },
        clearFilter: function () { return api.setFilter({ q: '', tagIds: [], unread: false, running: false, untagged: false }); },
        setWorkspaceTags: function (workspaceId, tagIds) {
          var next = withWorkspaceTags(wsMeta, workspaceId, tagIds, Date.now());
          if (next === wsMeta) return false;
          wsMeta = next;
          persist(); emit();
          return true;
        },
        toggleWorkspaceTag: function (workspaceId, tagId) {
          if (!validId(workspaceId) || !validId(tagId) || !wsMeta.tags[tagId]) return false;
          var ids = (wsMeta.assignment[workspaceId] || []).slice(), at = ids.indexOf(tagId);
          if (at >= 0) ids.splice(at, 1);
          else if (ids.length >= WS_TAG_LIMIT) return false;
          else ids.push(tagId);
          return api.setWorkspaceTags(workspaceId, ids);
        },
        createTag: function (name, color) {
          var result = withNewWorkspaceTag(wsMeta, name, color, Date.now());
          if (result.error) return result;
          wsMeta = result.meta;
          persist(); emit();
          return result;
        },
        renameTag: function (tagId, name) {
          var result = renameWorkspaceTag(wsMeta, tagId, name, Date.now());
          if (result.error) return result;
          wsMeta = result.meta;
          persist(); emit();
          return result;
        },
        setTagColor: function (tagId, color) {
          var result = setWorkspaceTagColor(wsMeta, tagId, color, Date.now());
          if (result.error) return result;
          wsMeta = result.meta;
          persist(); emit();
          return result;
        },
        deleteTag: function (tagId) {
          var next = deleteWorkspaceTag(wsMeta, tagId, Date.now());
          if (next === wsMeta) return false;
          wsMeta = next;
          if (wsFilter.tagIds.indexOf(tagId) >= 0) {
            wsFilter = normalizeWorkspaceFilter({ q: wsFilter.q, tagIds: wsFilter.tagIds.filter(function (id) { return id !== tagId; }), unread: wsFilter.unread, running: wsFilter.running, untagged: wsFilter.untagged });
          }
          persist(); emit();
          return true;
        },
        tagUsage: function (tagId) { return tagUsageCount(wsMeta, tagId); },
        mergeWorkspaceStorage: mergeWorkspaceStorage,
        dispose: function () { if (!alive) return; alive = false; flush(); disposers.forEach(function (fn) { try { fn(); } catch (_) {} }); disposers = []; observers.clear(); }
      };
      sync();
      return api;
    }

    function install(ctx) {
      var alive = true, observer, resizeObserver, timer = null, host, center, mainBody, style, ctrl;
      var strip, listEl, addButton, readAllButton, cells = new Map(), lastSignature = '', lastRevealed = null, revealedFor = null, revealSeq = 0, revealPending = false;
      var switcherEl = null, switcherPanel = null, switcherInput = null, switcherBody = null, switcherCountEl = null;
      var switcherFocusBefore = null, switcherTimer = null, switcherOpen = false, switcherRows = [], switcherIndex = -1, lastSwitcherSignature = '';
      var composerSeat = null, composerScroll = null, composerFieldEl = null, composerTop = 0;
      var composerScrollH = 0, composerClientH = 0, composerRaf = 0, composerShowTimer = null, composerBound = false;
      var drag = null, dragLastX = 0, dragRaf = 0, suppressClickUntil = 0;
      var wakeButtonEl = null;
      // 工作区标签 / 筛选 / 快速查看 / 编辑器
      var wsBar = null, wsPillsEl = null, wsAllBtn = null, wsCountEl = null, wsFilterBtn = null, wsBatchBtn = null;
      var wsPillButtons = new Map();
      var wsPanel = null, wsPanelInput = null, wsPanelTagsEl = null, wsPanelCountEl = null, wsPanelToggles = {}, wsPanelOpen = false;
      var wsPanelTagButtons = new Map(), wsPanelBound = false, wsPanelTagLabel = null, wsPanelOnlyLabel = null, wsPanelClearBtn = null, wsPanelDoneBtn = null, wsPanelBatchBtn = null;
      var wsPanelViewLabel = null, wsPanelViewEl = null, wsPanelViewWorkspace = null, wsPanelViewTag = null, wsPanelViewHint = null;
      // 按标签查看：启用状态 + 折叠表、组头缓存、是否已重排、拖拽暂停
      var wsTagView = null, wsTagViewHeads = new Map(), wsTagViewApplied = false, wsTagViewDragging = false, wsTagDragBound = new WeakSet();
      var wsCard = null, wsCardRow = null, wsCardWorkspace = null, wsCardOpenTimer = null, wsCardHideTimer = null;
      var wsScrollBound = new WeakSet(), wsHoverBound = new WeakSet(), wsActionsBound = new WeakSet();
      var wsEditorLayer = null, wsEditorPanel = null, wsEditorWorkspace = null, wsEditorPrevFocus = null, wsEditorColor = 'blue', wsEditorError = '';
      var wsEditorList = null, wsEditorInput = null, wsEditorErrorEl = null, wsEditorHintEl = null, wsEditorTitleEl = null, wsEditorSubEl = null;
      var wsEditorColorTrigger = null, wsEditorColorPanel = null, wsEditorNativeColor = null, wsEditorHex = null;
      var wsEditorColorTitleEl = null, wsEditorPresetsEl = null, wsEditorConfirmEl = null, wsEditorRenameInput = null;
      var wsEditorColorTarget = null, wsEditorPendingDelete = null, wsEditorRenaming = null, wsEditorRenameValue = '';
      var wsMenuIconReady = false, wsOrganizerReason = 'init', wsLastFilterKey = 'init', wsLastPanelClick = null;
      var READMODE_KEY = 'dsh-quick-action.readmode', SESSION_TOKEN_KEY = 'dsh-quick-action.session-token', HIDEHEADER_KEY = 'dsh-quick-action.hideheader',
        CRASH_KEY = 'dsh-quick-action.crash-streak';
      var sessionToken = 'qa-' + Date.now() + '-' + Math.random().toString(36).slice(2, 8);
      // 阅读收起**默认开启**：只有用户显式存成 'off' 才关闭。
      // 崩溃保护只压制「本次运行」，绝不把持久开关改写成 off；而且只有连续两次未正常退出才压制，
      // 正常退出或偶发一次异常都不会让默认变成关闭。
      var crashSuppressed = false;
      function readModeEnabled() {
        var stored; try { stored = localStorage.getItem(READMODE_KEY); } catch (_) { return false; }
        return readModeFrom(stored, crashSuppressed);
      }
      function setReadMode(value) { try { localStorage.setItem(READMODE_KEY, value ? 'on' : 'off'); } catch (_) {} }
      try {
        var token = localStorage.getItem(SESSION_TOKEN_KEY);
        var cs = crashState(token, localStorage.getItem(CRASH_KEY), tokenAge(token));
        crashSuppressed = cs.suppress;
        localStorage.setItem(CRASH_KEY, String(cs.streak));
        localStorage.setItem(SESSION_TOKEN_KEY, sessionToken);
      } catch (_) {}
      function markCleanExit() {
        try {
          if (localStorage.getItem(SESSION_TOKEN_KEY) === sessionToken) localStorage.removeItem(SESSION_TOKEN_KEY);
          localStorage.setItem(CRASH_KEY, '0');
        } catch (_) {}
      }
      var local; try { local = window.localStorage; } catch (_) { local = null; }
      function lang() { return String(document.documentElement.lang || navigator.language || 'en').indexOf('zh') === 0 ? 'zh' : 'en'; }
      function attr(el, key, value) { value = String(value); if (el.getAttribute(key) !== value) el.setAttribute(key, value); }
      function setText(el, value) { value = String(value); if (el.textContent !== value) el.textContent = value; }
      function paintTag(el, color) {
        if (!el) return;
        var value = wsColor(color);
        if (isHexColor(value)) {
          el.removeAttribute('data-color');
          el.style.setProperty('--qa-ws-tag', value);
        } else {
          el.style.removeProperty('--qa-ws-tag');
          el.setAttribute('data-color', value);
        }
      }
      function closeIcon() { return '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3.2 3.2l5.6 5.6M8.8 3.2L3.2 8.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>'; }
      function plusIcon() { return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 3v10M3 8h10" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'; }
      function readAllIcon() { return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M1.8 8.4l2.5 2.5 5.2-5.7M7.1 10.9l.7.7 6.4-7" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>'; }
      function unmark() {
        if (center) center.removeAttribute('data-qa-column');
        if (mainBody) mainBody.removeAttribute('data-qa-main');
        center = null; mainBody = null;
        var marked = document.querySelector('[data-qa-page]');
        if (marked) {
          marked.removeAttribute('data-qa-page');
          marked.removeAttribute('data-qa-hero');
          var header = marked.querySelector('header[data-qa-header-surface]');
          if (header) header.removeAttribute('data-qa-header-surface');
        }
      }

      // ================= 工作区标签 / 筛选 / 快速查看 =================
      function wsWords() { return ctrl ? ctrl.words() : WORDS.zh; }
      function wsIcon(name) {
        if (name === 'filter') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.2 3.2h11.6L9.4 8.5v4.1l-2.8 1.3V8.5L2.2 3.2Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
        if (name === 'expand') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 6.1 8 10.1l4-4M4 2.7 8 6.7l4-4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        if (name === 'collapse') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M4 9.9 8 5.9l4 4M4 13.3l4-4 4 4" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        if (name === 'tag') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M2.4 2.4h5.1l6.1 6.1-5.1 5.1-6.1-6.1V2.4Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/><circle cx="5.3" cy="5.3" r="1" fill="currentColor"/></svg>';
        if (name === 'chevronDown') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="m4 6 4 4 4-4" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        if (name === 'close') return '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M3.2 3.2l5.6 5.6M8.8 3.2L3.2 8.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round"/></svg>';
        if (name === 'check') return '<svg viewBox="0 0 12 12" fill="none" aria-hidden="true"><path d="M2.4 6.3 4.8 8.7 9.8 3.5" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        if (name === 'edit') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M10.8 2.8l2.4 2.4M3 11.4V13h1.6l8.6-8.6-2.4-2.4L3 11.4Z" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
        if (name === 'trash') return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M3.2 4.4h9.6M6.2 4.4V2.8h3.6v1.6M4.4 4.4l.6 8.8h6l.6-8.8M6.8 7v3.8M9.2 7v3.8" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
        return '';
      }
      function workspaceSeat() { return document.querySelector('[data-slot="sidebar.workspaces"]'); }
      // 侧栏「工作区」标题行：宿主 header 不建立 stacking context，插件两个
      // 绝对定位按钮的 z-index:2/3 会落到根 stacking context。commander 的
      // 任务详情把 z-index:40/41 收在 .dshc-board{isolation:isolate} 里，
      // 于是这两个按钮会浮在遮罩和详情卡之上。给 header 也加 isolation，把
      // 层级收进侧栏局部；宿主下拉/portal 浮层（z-index 1100+）仍在它之上。
      function scopeWsHeaderStacking(header) {
        if (!header) return;
        if (getComputedStyle(header).position === 'static') header.style.position = 'relative';
        if (header.style.isolation !== 'isolate') header.style.isolation = 'isolate';
      }
      function workspaceItem(id) {
        var items = ctx.workspaces.list.getSnapshot().items || [];
        for (var i = 0; i < items.length; i++) if (items[i] && items[i].workspaceId === id) return items[i];
        return null;
      }
      function workspaceTitleOf(id) {
        var item = workspaceItem(id);
        return item ? (item.title || basename(item.path) || id) : id;
      }
      function wsSectionRow(section) {
        if (!section) return null;
        if (section.getAttribute && section.getAttribute('data-row-key') && section.getAttribute('data-row-key').indexOf('workspace:') === 0) return section;
        if (typeof section.querySelector !== 'function') return null;
        var row = section.querySelector('[data-row-key^="workspace:"]');
        if (!row) return null;
        var owner = row.parentElement && row.parentElement.closest ? row.parentElement.closest('[class*="groupSection"]') : null;
        if (owner && owner !== section) return null;
        return row;
      }
      function workspaceKeyOf(row) {
        var key = row && row.getAttribute ? row.getAttribute('data-row-key') : '';
        return key && key.indexOf('workspace:') === 0 ? key.slice(10) : '';
      }
      // v1 只在「按工作区」模式启用：单列表没有工作区行；工作区树有嵌套 groupSection，
      // 父组隐藏会连带子组，必须先禁用而不是装作筛选生效。搜索接管列表时也暂时收起。
      // 注意：不要用「DOM 组数 < workspaces.items 数」判断视图——宿主可能暂时少渲染
      // 某些工作区，v0.5.10 因此把整个工具条误杀了。
      function workspaceOrganizerContext() {
        var seat = workspaceSeat();
        var header = seat && (seat.querySelector('[class*="sectionHeader"]') || seat.querySelector('[data-sidebar-workspace-header]'));
        var listArea = seat && (seat.querySelector('[data-sidebar-list-area]') || seat);
        var tree = listArea && (listArea.querySelector('[role="tree"]') || listArea);
        var search = seat && seat.querySelector('input[type="text"]');
        var rowsAll = tree ? tree.querySelectorAll('[data-row-key^="workspace:"]') : [];
        var sections = [];
        for (var i = 0; i < rowsAll.length; i++) {
          var row = rowsAll[i];
          var sec = row.closest ? row.closest('[class*="groupSection"]') : null;
          if (!sec) sec = row;
          if (sec && sections.indexOf(sec) < 0) sections.push(sec);
        }
        var nested = false;
        for (var j = 0; j < sections.length; j++) {
          var parent = sections[j].parentElement;
          if (parent && parent.closest && parent.closest('[class*="groupSection"]')) nested = true;
          if (sections[j].querySelector && sections[j].querySelector('[class*="groupSection"]')) nested = true;
        }
        var support = workspaceOrganizerSupport({
          hasSeat: !!seat,
          hasHeader: !!header,
          hasListArea: !!listArea,
          hasTree: !!tree,
          workspaceRows: !!rowsAll.length,
          nestedSections: nested,
          searchActive: !!(search && String(search.value || '').trim())
        });
        wsOrganizerReason = support.ok ? 'workspace' : support.reason;
        if (!support.ok) return null;
        var rows = [];
        for (var k = 0; k < sections.length; k++) {
          var sectionRow = wsSectionRow(sections[k]);
          if (sectionRow) rows.push(sectionRow);
        }
        if (!rows.length) { wsOrganizerReason = 'no-workspace-rows'; return null; }
        return { seat: seat, header: header, listArea: listArea, tree: tree, sections: sections, rows: rows, treeMode: nested };
      }
      function setWsHidden(el, hide) {
        if (!el) return;
        if (hide) {
          if (!el.hasAttribute('data-qa-ws-hidden')) {
            el.setAttribute('data-qa-ws-hidden', '');
            el.hidden = true;
          }
        } else if (el.hasAttribute('data-qa-ws-hidden')) {
          el.removeAttribute('data-qa-ws-hidden');
          el.hidden = false;
        }
      }
      function captureWsScroll(info) {
        var snaps = [], seen = [];
        function add(el) {
          if (!el || !el.isConnected || seen.indexOf(el) >= 0) return;
          seen.push(el);
          snaps.push({ el: el, top: el.scrollTop, left: el.scrollLeft });
        }
        add(info.listArea);
        var parent = info.listArea && info.listArea.parentElement;
        while (parent && parent !== document.body && parent !== document.documentElement) {
          var style = window.getComputedStyle(parent);
          if (style.overflowY === 'auto' || style.overflowY === 'scroll' || style.overflowX === 'auto' || style.overflowX === 'scroll') add(parent);
          parent = parent.parentElement;
        }
        if (wsPillsEl) snaps.push({ el: wsPillsEl, top: 0, left: wsPillsEl.scrollLeft });
        return snaps;
      }
      function restoreWsScroll(snaps) {
        (snaps || []).forEach(function (snap) {
          if (!snap.el || !snap.el.isConnected) return;
          var top = clampScroll(snap.top, snap.el.scrollHeight - snap.el.clientHeight);
          var left = clampScroll(snap.left, snap.el.scrollWidth - snap.el.clientWidth);
          if (snap.el.scrollTop !== top) snap.el.scrollTop = top;
          if (snap.el.scrollLeft !== left) snap.el.scrollLeft = left;
        });
      }
      // 批量开合只作用于当前筛选结果中的工作区；树视图里祖先节点可见但不匹配时
      // 不能被批量操作，否则会把整条祖先链一起开合。
      function wsBatchRows(info) {
        var result = ctrl.filteredWorkspaces(), candidates = [];
        (info.rows || []).forEach(function (row) {
          if (!row || !row.isConnected) return;
          if (row.closest('[data-qa-ws-hidden]')) return;
          // 标签视图里折叠的组不参与批量开合，避免“看不到的行被改了”。
          if (row.closest('[data-qa-tv-hidden]')) return;
          candidates.push(row);
        });
        var selected = workspaceBatchSelection(candidates.map(function (row) { return workspaceKeyOf(row); }), result);
        var wanted = {};
        selected.forEach(function (key) { wanted[key] = true; });
        return candidates.filter(function (row) { return !!wanted[workspaceKeyOf(row)]; });
      }
      function wsBatchMode(info) {
        return batchExpansion(wsBatchRows(info).map(function (row) { return { expanded: row.getAttribute('aria-expanded') === 'true' }; }));
      }
      function wsRunBatch() {
        var info = workspaceOrganizerContext();
        if (!info) return;
        var rows = wsBatchRows(info), mode = batchExpansion(rows.map(function (row) { return { expanded: row.getAttribute('aria-expanded') === 'true' }; }));
        if (!mode) return;
        rows.forEach(function (row) {
          var expanded = row.getAttribute('aria-expanded') === 'true';
          if ((mode === 'expand') !== expanded) {
            try { row.click(); } catch (_) {}
          }
        });
        schedule();
      }
      function buildWsBar() {
        wsBar = document.createElement('div');
        wsBar.className = 'qa-ws-bar';
        wsBar.setAttribute('data-qa-ws-bar', '');
        wsBar.hidden = true;
        wsPillsEl = document.createElement('div');
        wsPillsEl.className = 'qa-ws-pills';
        wsPillsEl.setAttribute('role', 'toolbar');
        wsAllBtn = document.createElement('button');
        wsAllBtn.type = 'button';
        wsAllBtn.className = 'qa-ws-pill qa-ws-all';
        wsAllBtn.setAttribute('data-qa-ws-action', 'all');
        wsPillsEl.append(wsAllBtn);
        var tools = document.createElement('div');
        tools.className = 'qa-ws-tools';
        wsCountEl = document.createElement('span');
        wsCountEl.className = 'qa-ws-count';
        wsFilterBtn = document.createElement('button');
        wsFilterBtn.type = 'button';
        wsFilterBtn.className = 'qa-ws-tool';
        wsFilterBtn.setAttribute('data-qa-ws-action', 'filter');
        wsFilterBtn.setAttribute('aria-haspopup', 'dialog');
        wsFilterBtn.innerHTML = wsIcon('filter') + '<i class="qa-ws-tool-dot" aria-hidden="true"></i>';
        wsBatchBtn = document.createElement('button');
        wsBatchBtn.type = 'button';
        wsBatchBtn.className = 'qa-ws-tool';
        wsBatchBtn.setAttribute('data-qa-ws-action', 'batch');
        wsBatchBtn.innerHTML = wsIcon('expand');
        tools.append(wsCountEl, wsFilterBtn, wsBatchBtn);
        wsBar.append(wsPillsEl, tools);
        wsBar.addEventListener('pointerdown', function (event) { event.stopPropagation(); }, true);
        wsBar.addEventListener('mousedown', function (event) { event.preventDefault(); event.stopPropagation(); }, true);
        wsBar.addEventListener('click', function (event) {
          var target = event.target && event.target.closest ? event.target.closest('[data-qa-ws-tag],[data-qa-ws-action]') : null;
          if (!target) return;
          event.preventDefault();
          event.stopPropagation();
          if (event.detail > 0 && target.blur) { try { target.blur(); } catch (_) {} }
          var tagId = target.getAttribute('data-qa-ws-tag');
          if (tagId) { ctrl.toggleFilterTag(tagId); schedule(); return; }
          var action = target.getAttribute('data-qa-ws-action');
          if (action === 'all') { ctrl.clearFilter(); schedule(); return; }
          if (action === 'filter') { toggleWsPanel(); return; }
          if (action === 'batch') { wsRunBatch(); }
        });
      }
      function wsPillButton(tag) {
        var btn = wsPillButtons.get(tag.id);
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'qa-ws-pill';
          btn.setAttribute('data-qa-ws-tag', tag.id);
          var dot = document.createElement('i');
          dot.className = 'qa-ws-dot';
          dot.setAttribute('aria-hidden', 'true');
          var name = document.createElement('span');
          btn.append(dot, name);
          wsPillButtons.set(tag.id, btn);
        }
        paintTag(btn, tag.color);
        var label = btn.lastElementChild;
        if (label) setText(label, tag.name);
        if (btn.title !== tag.name) btn.title = tag.name;
        return btn;
      }
      function renderWsBar(info) {
        if (!wsBar || !ctrl) return;
        var barScroll = wsPillsEl.scrollLeft;
        var w = wsWords(), filter = ctrl.filter(), result = ctrl.filteredWorkspaces(), active = ctrl.filterActive();
        attr(wsPillsEl, 'aria-label', w.wsTags);
        setText(wsAllBtn, w.wsAll);
        var allTitle = active ? w.wsClear : w.wsAll;
        if (wsAllBtn.title !== allTitle) wsAllBtn.title = allTitle;
        attr(wsAllBtn, 'data-active', !active);
        attr(wsAllBtn, 'aria-pressed', active ? 'false' : 'true');
        var tags = ctrl.tagList(), top = tags.slice(0, 4), ids = top.map(function (tag) { return tag.id; });
        filter.tagIds.forEach(function (id) { if (ids.indexOf(id) < 0) { for (var i = 0; i < tags.length; i++) if (tags[i].id === id) { ids.push(id); break; } } });
        if (wsPillsEl.firstElementChild !== wsAllBtn) wsPillsEl.insertBefore(wsAllBtn, wsPillsEl.firstChild);
        wsPillButtons.forEach(function (btn, id) { if (ids.indexOf(id) < 0) { btn.remove(); wsPillButtons.delete(id); } });
        var prev = wsAllBtn;
        ids.forEach(function (id) {
          var tag = null;
          for (var i = 0; i < tags.length; i++) if (tags[i].id === id) { tag = tags[i]; break; }
          if (!tag) return;
          var btn = wsPillButton(tag);
          var on = filter.tagIds.indexOf(id) >= 0;
          attr(btn, 'data-active', on);
          attr(btn, 'aria-pressed', on ? 'true' : 'false');
          if (btn.previousElementSibling !== prev) wsPillsEl.insertBefore(btn, prev.nextSibling);
          prev = btn;
        });
        var n = active ? result.ids.length : result.total;
        setText(wsCountEl, String(n) + ' / ' + String(result.total));
        var countTitle = w.wsCount.replace('{n}', String(n)).replace('{total}', String(result.total));
        if (wsCountEl.title !== countTitle) wsCountEl.title = countTitle;
        attr(wsFilterBtn, 'data-active', active);
        attr(wsFilterBtn, 'aria-expanded', wsPanelOpen ? 'true' : 'false');
        attr(wsFilterBtn, 'aria-label', w.wsFilter);
        if (wsFilterBtn.title !== w.wsFilter) wsFilterBtn.title = w.wsFilter;
        var mode = wsBatchMode(info), batchLabel = mode === 'collapse' ? w.wsCollapseAll : w.wsExpandAll;
        if (wsBatchBtn.disabled !== !mode) wsBatchBtn.disabled = !mode;
        attr(wsBatchBtn, 'data-mode', mode || '');
        var iconName = mode === 'collapse' ? 'collapse' : 'expand';
        if (wsBatchBtn.getAttribute('data-icon') !== iconName) {
          wsBatchBtn.setAttribute('data-icon', iconName);
          wsBatchBtn.innerHTML = wsIcon(iconName);
        }
        var batchTitle = batchLabel + '（' + w.wsBatchHint + '）';
        attr(wsBatchBtn, 'aria-label', batchTitle);
        if (wsBatchBtn.title !== batchTitle) wsBatchBtn.title = batchTitle;
        if (wsPillsEl.scrollLeft !== barScroll) wsPillsEl.scrollLeft = barScroll;
      }
      // 侧栏头部几何：搜索展开时宿主把搜索框撑满整个 header（label / headerActions
      // 收起）。插件注入的漏斗与铃铛必须跟着进入搜索框尾部，否则会停在旧坐标上
      // 压住输入文字（v0.6.4 之前的实机问题）。
      function workspaceHeader() {
        var seat = workspaceSeat();
        if (!seat) return null;
        return seat.querySelector('[class*="sectionHeader"]') || seat.querySelector('[data-sidebar-workspace-header]');
      }
      function headerContext() {
        var seat = workspaceSeat(), header = workspaceHeader();
        return {
          seat: seat,
          header: header,
          actions: header ? header.querySelector('[class*="headerActions"]') : null,
          search: header ? header.querySelector('[class*="searchSlot"]') : null,
          wide: header ? header.querySelector('[class*="sectionLabel"]') : null
        };
      }
      function searchExpandedIn(header, search) {
        if (!header) return false;
        if (header.querySelector('[class*="searchExpanded"]')) return true;
        return !!(search && String(search.className || '').indexOf('searchSlotExpanded') >= 0);
      }
      function searchPill(header, search) {
        if (!search) return null;
        var pill = search.firstElementChild;
        if (pill && pill.querySelector && pill.querySelector('input')) return pill;
        return null;
      }
      function placeHeaderButton(btn, left, top) {
        if (!btn) return;
        var nextLeft = Math.max(2, Math.round(left)) + 'px';
        var nextTop = Math.round(top) + 'px';
        if (btn.style.left !== nextLeft) btn.style.left = nextLeft;
        if (btn.style.top !== nextTop) btn.style.top = nextTop;
        if (btn.style.right) btn.style.right = '';
      }
      // 搜索收起有 180ms 宽度过渡；这期间先让按钮留在搜索框里被裁掉，
      // 等过渡结束再按收起后的 searchSlot 重新定位，避免又落回错误坐标。
      var headerReturnTimer = null;
      function scheduleHeaderReturn() {
        if (headerReturnTimer !== null) return;
        headerReturnTimer = setTimeout(function () {
          headerReturnTimer = null;
          layoutHeaderActions(true);
          if (wsPanelOpen) positionWsPanel();
        }, 230);
      }
      function layoutHeaderActions(force) {
        var ctx = headerContext();
        var header = ctx.header, search = ctx.search;
        if (!header || !search) return;
        var btns = [];
        if (wsFilterBtn) btns.push(wsFilterBtn);
        if (attentionBtn) btns.push(attentionBtn);
        if (!btns.length) return;
        var expanded = searchExpandedIn(header, search);
        var pill = searchPill(header, search);
        var inPill = false;
        btns.forEach(function (btn) { if (pill && btn.parentElement === pill) inPill = true; });
        if (expanded) {
          if (headerReturnTimer !== null) { clearTimeout(headerReturnTimer); headerReturnTimer = null; }
          if (!pill) return;
          btns.forEach(function (btn) {
            if (!btn.classList.contains('qa-in-search')) btn.classList.add('qa-in-search');
            if (btn.style.left) btn.style.left = '';
            if (btn.style.top) btn.style.top = '';
            if (btn.style.right) btn.style.right = '';
          });
          var clear = pill.querySelector('[class*="clearButton"]');
          var before = clear && clear.parentElement === pill ? clear : null;
          var orderOk = btns.every(function (btn) { return btn.parentElement === pill; });
          if (orderOk && wsFilterBtn && attentionBtn) orderOk = wsFilterBtn.nextElementSibling === attentionBtn;
          if (orderOk) {
            var last = attentionBtn || wsFilterBtn;
            if (last) orderOk = last.nextElementSibling === before;
          }
          if (!orderOk) {
            if (wsFilterBtn) pill.insertBefore(wsFilterBtn, before);
            if (attentionBtn) pill.insertBefore(attentionBtn, before);
          }
          return;
        }
        // 过渡中：先留在搜索框内，等宽度收完再回去；计时器到点后强制搬回。
        if (inPill && !force) { scheduleHeaderReturn(); return; }
        var hr = header.getBoundingClientRect();
        var sr = search.getBoundingClientRect();
        btns.forEach(function (btn) {
          if (btn.classList.contains('qa-in-search')) btn.classList.remove('qa-in-search');
          if (btn.parentElement !== header) header.appendChild(btn);
        });
        if (hr.width > 0 && sr.width > 0) {
          var top = Math.round((hr.height - 28) / 2);
          if (wsFilterBtn) placeHeaderButton(wsFilterBtn, sr.left - hr.left - 60, top);
          if (attentionBtn) placeHeaderButton(attentionBtn, sr.left - hr.left - 32, top);
        } else {
          if (wsFilterBtn) { wsFilterBtn.style.left = ''; wsFilterBtn.style.right = '100px'; wsFilterBtn.style.top = '4px'; }
          if (attentionBtn) { attentionBtn.style.left = ''; attentionBtn.style.right = '68px'; attentionBtn.style.top = '4px'; }
        }
      }
      function ensureWsHeaderFilter(info) {
        var header = info.header;
        var actions = header.querySelector('[class*="headerActions"]');
        if (!actions) {
          if (wsFilterBtn) { wsFilterBtn.remove(); wsFilterBtn = null; }
          closeWsPanel(false);
          return;
        }
        if (wsFilterBtn && !wsFilterBtn.isConnected) wsFilterBtn = null;
        if (!wsFilterBtn) {
          wsFilterBtn = document.createElement('button');
          wsFilterBtn.type = 'button';
          wsFilterBtn.className = 'qa-ws-head-filter';
          wsFilterBtn.setAttribute('data-qa-ws-action', 'filter');
          wsFilterBtn.setAttribute('data-qa-ws-filter-entry', '');
          wsFilterBtn.setAttribute('aria-haspopup', 'dialog');
          wsFilterBtn.innerHTML = wsIcon('filter') + '<i class="qa-ws-tool-dot" aria-hidden="true"></i>';
          wsFilterBtn.addEventListener('pointerdown', function (event) { event.stopPropagation(); }, true);
          wsFilterBtn.addEventListener('mousedown', function (event) { event.preventDefault(); event.stopPropagation(); }, true);
          wsFilterBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            if (event.detail > 0 && wsFilterBtn) { try { wsFilterBtn.blur(); } catch (_) {} }
            toggleWsPanel();
          });
        }
        var sample = actions.querySelector('button');
        if (sample && sample.className) {
          var hostClass = sample.className;
          if (wsFilterBtn.className.indexOf(hostClass) < 0) {
            var inSearch = wsFilterBtn.classList.contains('qa-in-search') ? ' qa-in-search' : '';
            wsFilterBtn.className = hostClass + ' qa-ws-head-filter' + inSearch;
          }
        }
        scopeWsHeaderStacking(header);
      }
      function renderWsHeader() {
        if (!wsFilterBtn || !ctrl) return;
        var w = wsWords(), active = ctrl.filterActive(), result = ctrl.filteredWorkspaces();
        attr(wsFilterBtn, 'data-active', active);
        attr(wsFilterBtn, 'aria-expanded', wsPanelOpen ? 'true' : 'false');
        var label = w.wsFilter + ' · ' + w.wsTagAnyShort + (active ? ' · ' + result.ids.length + ' / ' + result.total : '');
        attr(wsFilterBtn, 'aria-label', label);
        if (wsFilterBtn.title !== label) wsFilterBtn.title = label;
      }
      function applyWsFiltering(info) {
        var result = ctrl.filteredWorkspaces(), set = {};
        result.ids.forEach(function (id) { set[id] = true; });
        var filterKey = JSON.stringify(ctrl.filter());
        var changed = filterKey !== wsLastFilterKey;
        wsLastFilterKey = filterKey;
        var scrollSnaps = changed ? captureWsScroll(info) : null;
        var hiddenEls = info.listArea.querySelectorAll('[data-qa-ws-hidden]');
        for (var i = 0; i < hiddenEls.length; i++) setWsHidden(hiddenEls[i], false);
        if (result.active) {
          var nodes = [];
          info.sections.forEach(function (sec) {
            var row = wsSectionRow(sec);
            if (!row) return;
            var id = workspaceKeyOf(row);
            if (!id) return;
            var parentSec = sec.parentElement && sec.parentElement.closest ? sec.parentElement.closest('[class*="groupSection"]') : null;
            var parentRow = parentSec ? wsSectionRow(parentSec) : null;
            var parentId = parentRow ? workspaceKeyOf(parentRow) : null;
            nodes.push({ id: id, parentId: parentId, match: id === 'ungrouped' ? result.ungrouped : !!set[id] });
          });
          var visibility = workspaceFilterVisibility(nodes);
          info.sections.forEach(function (sec) {
            var row = wsSectionRow(sec);
            if (!row) return;
            var state = visibility[workspaceKeyOf(row)];
            if (!state || !state.visible) { setWsHidden(sec, true); return; }
            setWsHidden(sec, false);
            setWsHidden(row, false);
            // 父节点因匹配后代而可见时只作为路径：隐藏它自己的会话行和溢出按钮。
            var ownRows = sec.querySelectorAll('[data-row-key^="session:"],[data-row-key^="overflow:"]');
            for (var c = 0; c < ownRows.length; c++) {
              var child = ownRows[c];
              var owner = child.parentElement && child.parentElement.closest ? child.parentElement.closest('[class*="groupSection"]') : null;
              if (owner && owner !== sec) continue;
              setWsHidden(child, !state.own);
            }
          });
        }
        if (scrollSnaps) {
          restoreWsScroll(scrollSnaps);
          var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
          raf(function () { restoreWsScroll(scrollSnaps); });
        }
      }
      function removeWsHolder(row) {
        if (!row || !row.children) return;
        for (var i = row.children.length - 1; i >= 0; i--) {
          var child = row.children[i];
          if (child.classList && child.classList.contains('qa-ws-tags')) child.remove();
        }
      }
      function wsHolder(row) {
        for (var i = 0; i < row.children.length; i++) {
          var child = row.children[i];
          if (child.classList && child.classList.contains('qa-ws-tags')) return child;
        }
        return null;
      }
      function bindWsRowHover(row) {
        var rowActions = row.querySelector('[class*="rowActions"]');
        if (rowActions && !wsActionsBound.has(rowActions)) {
          wsActionsBound.add(rowActions);
          rowActions.addEventListener('mouseenter', hideWsCard);
          rowActions.addEventListener('pointerdown', hideWsCard);
        }
        if (wsHoverBound.has(row)) return;
        wsHoverBound.add(row);
        row.addEventListener('contextmenu', hideWsCard);
        row.addEventListener('mouseenter', function () {
          if (wsEditorWorkspace || wsPanelOpen) return;
          if (wsCardOpenTimer !== null) { clearTimeout(wsCardOpenTimer); wsCardOpenTimer = null; }
          if (wsCardHideTimer !== null) { clearTimeout(wsCardHideTimer); wsCardHideTimer = null; }
          if (wsCardRow && wsCardRow !== row) hideWsCard();
          wsCardOpenTimer = setTimeout(function () {
            wsCardOpenTimer = null;
            if (!row.isConnected || !ctrl || !row.matches(':hover')) return;
            var info = workspaceOrganizerContext();
            if (!info || info.rows.indexOf(row) < 0) return;
            showWsCard(row, workspaceKeyOf(row));
          }, 260);
        });
        row.addEventListener('mouseleave', function () {
          if (wsCardOpenTimer !== null) { clearTimeout(wsCardOpenTimer); wsCardOpenTimer = null; }
          if (wsCardRow === row) scheduleWsCardHide();
        });
      }
      function decorateWsRows(info) {
        var tagView = tagViewActive(info);
        (info.rows || []).forEach(function (row) {
          if (!row) return;
          var key = workspaceKeyOf(row);
          if (!key || key === 'ungrouped') { removeWsHolder(row); return; }
          var tags = ctrl.workspaceTags(key);
          if (!tags.length) { removeWsHolder(row); bindWsRowHover(row); return; }
          // 按标签查看：主标签已由组头给出，单标签行不再挂 chip；多标签只留 +N。
          if (tagView && tags.length < 2) { removeWsHolder(row); bindWsRowHover(row); return; }
          var holder = wsHolder(row), sig = (tagView ? 'tv|' : '|') + tags.map(function (tag) { return tag.id + ':' + tag.name + ':' + tag.color; }).join('|');
          if (!holder) {
            holder = document.createElement('span');
            holder.className = 'qa-ws-tags';
            holder.setAttribute('data-qa-ws-tags', key);
            holder.addEventListener('click', function (event) {
              var chip = event.target && event.target.closest ? event.target.closest('[data-qa-ws-tag]') : null;
              if (!chip) return;
              event.preventDefault();
              event.stopPropagation();
              var id = chip.getAttribute('data-qa-ws-tag');
              if (id) { hideWsCard(); ctrl.toggleFilterTag(id); schedule(); }
            });
            holder.addEventListener('pointerdown', function (event) { event.stopPropagation(); });
            row.append(holder);
          }
          holder.setAttribute('data-qa-ws-tags', key);
          if (holder.getAttribute('data-qa-sig') !== sig) {
            holder.setAttribute('data-qa-sig', sig);
            holder.textContent = '';
            if (!tagView) {
              var chip = document.createElement('button');
              chip.type = 'button';
              chip.className = 'qa-ws-tag';
              chip.tabIndex = -1;
              chip.setAttribute('data-qa-ws-tag', tags[0].id);
              paintTag(chip, tags[0].color);
              chip.textContent = tags[0].name;
              chip.title = tags[0].name;
              chip.setAttribute('aria-label', tags[0].name);
              holder.append(chip);
            }
            if (tagView || tags.length > 1) {
              var more = document.createElement('button');
              more.type = 'button';
              more.className = 'qa-ws-tag-more';
              more.tabIndex = -1;
              more.setAttribute('data-qa-ws-more', key);
              more.textContent = '+' + String(tags.length - 1);
              more.title = tags.map(function (tag) { return tag.name; }).join(' · ');
              more.setAttribute('aria-label', more.title);
              more.addEventListener('click', function (event) {
                event.preventDefault();
                event.stopPropagation();
                var dynamicKey = workspaceKeyOf(row);
                if (dynamicKey) openTagEditor(dynamicKey);
              });
              holder.append(more);
            }
          }
          // 保证 Holder 始终是行的最后一个子元素（排在「⋯ / +」之后，固定最右）。
          placeWsTagHolder(row, holder);
          if (holder.hidden) holder.hidden = false;
          bindWsRowHover(row);
        });
      }
      function clearWsRows() {
        var seat = workspaceSeat();
        if (!seat) return;
        var holders = seat.querySelectorAll('.qa-ws-tags');
        for (var i = 0; i < holders.length; i++) holders[i].remove();
        var sections = seat.querySelectorAll('[data-qa-ws-hidden]');
        for (var j = 0; j < sections.length; j++) {
          sections[j].removeAttribute('data-qa-ws-hidden');
          sections[j].hidden = false;
        }
      }
      // ---------- 按标签查看（路线 A）：复用原生行，只重排 groupSection + 插组头 ----------
      function ensureTagViewState() {
        if (wsTagView) return wsTagView;
        var raw = null;
        try { raw = local ? JSON.parse(local.getItem(TAGVIEW_KEY) || 'null') : null; } catch (_) { raw = null; }
        wsTagView = normalizeTagViewState(raw, ctrl ? ctrl.tagList().map(function (tag) { return tag.id; }) : []);
        return wsTagView;
      }
      function saveTagViewState() {
        if (!wsTagView) return;
        wsTagView = normalizeTagViewState(wsTagView, ctrl ? ctrl.tagList().map(function (tag) { return tag.id; }) : []);
        try { if (local) local.setItem(TAGVIEW_KEY, JSON.stringify(wsTagView)); } catch (_) {}
      }
      // 只在「按工作区」模式、且所有 section 都是 [role=tree] 的直接子节点时生效。
      // 工作区树（嵌套 groupSection）与单列表/搜索一律暂停，只保留开关状态。
      function tagViewSupported(info) {
        if (!info || info.treeMode || !info.tree || !info.sections || !info.sections.length) return false;
        for (var i = 0; i < info.sections.length; i++) {
          if (info.sections[i].parentElement !== info.tree) return false;
        }
        return true;
      }
      function tagViewActive(info) {
        return !!(wsTagView && wsTagView.enabled && tagViewSupported(info));
      }
      function tagViewSessionUnread(workspaceId) {
        var item = workspaceItem(workspaceId);
        if (!item) return false;
        var ids = item.sessionIds || [];
        for (var i = 0; i < ids.length; i++) {
          var st = ctrl.status(ids[i]);
          if (st === 'unread' || st === 'approval' || st === 'answer' || st === 'plan') return true;
        }
        return false;
      }
      // 组内顺序始终跟宿主 items 顺序（拖拽/React 重排后都是权威顺序），
      // 不取当前 DOM 顺序——视图开启时 DOM 已经被我们按标签重排过。
      function tagViewEntries(info) {
        var snap = ctx.workspaces.list.getSnapshot() || {};
        var hostIndex = {};
        (snap.items || []).forEach(function (item, index) {
          if (item && item.workspaceId) hostIndex[item.workspaceId] = index;
        });
        var entries = [];
        (info.sections || []).forEach(function (sec, index) {
          var row = wsSectionRow(sec), key = row ? workspaceKeyOf(row) : '';
          var tags = key && key !== 'ungrouped' ? ctrl.workspaceTags(key) : [];
          var rank = typeof hostIndex[key] === 'number' ? hostIndex[key] : 1e9 + index;
          if (key === 'ungrouped') rank = 1e9 + 1e6;
          entries.push({
            key: key || ('section:' + index),
            section: sec,
            rank: rank,
            tagIds: tags.map(function (tag) { return tag.id; }),
            visible: !sec.hidden && !sec.hasAttribute('data-qa-ws-hidden'),
            unread: key && key !== 'ungrouped' ? tagViewSessionUnread(key) : false
          });
        });
        entries.sort(function (a, b) { return a.rank - b.rank; });
        return entries;
      }
      function ensureTagViewHead(group) {
        var item = wsTagViewHeads.get(group.id);
        if (item) return item;
        var el = document.createElement('button');
        el.type = 'button';
        el.className = 'qa-tv-head';
        el.setAttribute('data-qa-tv-group', group.id);
        el.innerHTML = '<span class="qa-tv-caret" aria-hidden="true">' + wsIcon('chevronDown') + '</span>' +
          '<span class="qa-ws-tag qa-tv-tag"></span>' +
          '<span class="qa-tv-meta"><i class="qa-tv-unread" aria-hidden="true"></i><span class="qa-tv-count"></span></span>';
        var meta = el.children[2];
        item = {
          el: el,
          tag: el.children[1],
          unread: meta.children[0],
          count: meta.children[1],
          groupId: group.id
        };
        el.addEventListener('click', function (event) {
          event.preventDefault();
          event.stopPropagation();
          if (event.detail > 0) { try { el.blur(); } catch (_) {} }
          if (!wsTagView) return;
          wsTagView = {
            version: 1,
            enabled: wsTagView.enabled,
            collapsed: toggleTagViewCollapse(wsTagView.collapsed, item.groupId)
          };
          saveTagViewState();
          if (wsPanelOpen) renderWsPanel();
          schedule();
        });
        wsTagViewHeads.set(group.id, item);
        return item;
      }
      function renderTagViewHead(item, group, words) {
        var collapsed = !!(wsTagView && wsTagView.collapsed && wsTagView.collapsed[group.id]);
        var filterActive = ctrl.filterActive();
        var label = group.untagged ? words.wsUntagged : group.name;
        var count = filterActive ? group.visible + '/' + group.total : String(group.total);
        setText(item.tag, label);
        setText(item.count, count);
        attr(item.el, 'aria-expanded', collapsed ? 'false' : 'true');
        attr(item.el, 'data-qa-tv-untagged', group.untagged ? 'true' : 'false');
        attr(item.el, 'data-qa-tv-count', String(group.total));
        item.el.hidden = filterActive && group.visible === 0;
        var aria = words.wsTagViewGroupAria.replace('{name}', label).replace('{n}', String(group.total));
        attr(item.el, 'aria-label', aria);
        if (item.el.title !== aria) item.el.title = aria;
        // 组头标签名用行尾 chip 同款（.qa-ws-tag）：圆角/内边距/字号/边框/语义色完全复用。
        if (group.untagged) {
          item.tag.removeAttribute('data-color');
          item.tag.style.removeProperty('--qa-ws-tag');
          attr(item.tag, 'data-untagged', 'true');
        } else {
          item.tag.removeAttribute('data-untagged');
          paintTag(item.tag, group.color);
        }
        item.unread.hidden = group.unread <= 0;
        if (group.unread > 0) {
          var unread = words.wsTagViewUnread.replace('{n}', String(group.unread));
          if (item.unread.title !== unread) item.unread.title = unread;
          aria += '；' + unread;
          attr(item.el, 'aria-label', aria);
        }
        return collapsed;
      }
      // 目标顺序 = 组头 + 组内 section；只比较我们自己插入的节点，宿主/React 的其它子节点不参与。
      function tagViewOrderMatches(tree, desired) {
        var actual = [];
        for (var child = tree.firstElementChild; child; child = child.nextElementSibling) {
          if (desired.indexOf(child) >= 0) actual.push(child);
        }
        if (actual.length !== desired.length) return false;
        for (var i = 0; i < desired.length; i++) if (actual[i] !== desired[i]) return false;
        return true;
      }
      function applyTagView(info) {
        ensureTagViewState();
        if (!tagViewActive(info)) {
          if (wsTagViewApplied) clearTagView(info);
          return;
        }
        if (wsTagViewDragging) return;
        var words = wsWords();
        var entries = tagViewEntries(info);
        var groups = planTagView(ctrl.tagList(), entries);
        var desired = [];
        // 先清掉旧折叠标记；组头/计数/可见性每次刷新都重算（session 状态变化也会走这里）。
        info.sections.forEach(function (sec) { sec.removeAttribute('data-qa-tv-hidden'); });
        groups.forEach(function (group) {
          var head = ensureTagViewHead(group);
          var collapsed = renderTagViewHead(head, group, words);
          desired.push(head.el);
          group.entries.forEach(function (entry) {
            if (!entry.section) return;
            if (collapsed) entry.section.setAttribute('data-qa-tv-hidden', '');
            desired.push(entry.section);
          });
        });
        // 已删除标签的组头清理
        var keep = {};
        groups.forEach(function (group) { keep[group.id] = true; });
        wsTagViewHeads.forEach(function (head, id) {
          if (keep[id]) return;
          head.el.remove();
          wsTagViewHeads.delete(id);
        });
        if (!tagViewOrderMatches(info.tree, desired)) {
          desired.forEach(function (el) { info.tree.appendChild(el); });
        }
        wsTagViewApplied = true;
      }
      // 关闭视图时回到宿主顺序：以 ctx.workspaces.list.items 的顺序为准（拖拽后仍是当前顺序），
      // 不在 items 里的 section 保持相对顺序，「未分组」置底。
      function restoreTagViewOrder(info) {
        if (!info || info.treeMode || !info.tree) return;
        var snap = ctx.workspaces.list.getSnapshot() || {};
        var hostKeys = (snap.items || []).map(function (item) { return item && item.workspaceId; });
        var byKey = {}, sections = info.sections || [];
        sections.forEach(function (sec) {
          var key = workspaceKeyOf(wsSectionRow(sec));
          if (key && !byKey[key]) byKey[key] = sec;
        });
        var keys = tagViewRestoreOrder(Object.keys(byKey), hostKeys);
        var seq = [], placed = {};
        keys.forEach(function (key) {
          if (!byKey[key] || placed[key]) return;
          placed[key] = true;
          seq.push(byKey[key]);
        });
        sections.forEach(function (sec) { if (seq.indexOf(sec) < 0) seq.push(sec); });
        seq.forEach(function (sec) { if (sec.parentElement === info.tree) info.tree.appendChild(sec); });
      }
      function clearTagView(info) {
        wsTagViewHeads.forEach(function (item) { if (item && item.el) item.el.remove(); });
        wsTagViewHeads.clear();
        var seat = workspaceSeat();
        if (seat) {
          var marked = seat.querySelectorAll('[data-qa-tv-hidden]');
          for (var i = 0; i < marked.length; i++) marked[i].removeAttribute('data-qa-tv-hidden');
        }
        if (wsTagViewApplied && info && !info.treeMode) {
          try { restoreTagViewOrder(info); } catch (_) {}
        }
        wsTagViewApplied = false;
      }
      function setTagViewEnabled(on) {
        ensureTagViewState();
        if (on) {
          var info = workspaceOrganizerContext();
          if (!tagViewSupported(info)) return false;
        }
        wsTagView = normalizeTagViewState({
          version: 1,
          enabled: !!on,
          collapsed: (wsTagView && wsTagView.collapsed) || {}
        }, ctrl ? ctrl.tagList().map(function (tag) { return tag.id; }) : []);
        saveTagViewState();
        if (wsPanelOpen) renderWsPanel();
        schedule();
        return true;
      }
      function onTagViewDragEnd() {
        if (!wsTagViewDragging) return;
        wsTagViewDragging = false;
        schedule();
      }
      function hideWorkspaceOrganizer(keepHeader) {
        // 仍在普通工作区列表里（例如插件被关掉）时尽量把顺序恢复；搜索/树模式没有可恢复的 info。
        var info = workspaceOrganizerContext();
        if (wsBar) { wsBar.remove(); wsBar = null; }
        if (!keepHeader && wsFilterBtn) { wsFilterBtn.remove(); wsFilterBtn = null; }
        clearTagView(info || null);
        if (!keepHeader) closeWsPanel(false);
        hideWsCard();
        clearWsRows();
      }
      function refreshWorkspaceOrganizer() {
        if (!ctrl) return;
        if (!ctrl.snapshot().enabled) { hideWorkspaceOrganizer(); return; }
        var info = workspaceOrganizerContext();
        if (!info) {
          // 搜索接管列表时 organizer 关闭，但漏斗不能跟着消失：它仍是同一个筛选
          // 入口，必须保持可见、可开面板，并与头部其它状态共享（v0.6.5）。
          var keep = wsOrganizerReason === 'search-active' ? headerContext() : null;
          var keepHeader = !!(keep && keep.header && keep.actions);
          hideWorkspaceOrganizer(keepHeader);
          if (keepHeader) {
            ensureWsHeaderFilter({ header: keep.header });
            renderWsHeader();
            if (wsPanelOpen) { renderWsPanel(); positionWsPanel(); }
          }
          return;
        }
        var staleBar = info.seat.querySelector('.qa-ws-bar');
        if (staleBar) staleBar.remove();
        ensureWsHeaderFilter(info);
        if (info.listArea && !wsScrollBound.has(info.listArea)) {
          wsScrollBound.add(info.listArea);
          info.listArea.addEventListener('scroll', function () { hideWsCard(); }, { passive: true });
        }
        // 原生拖拽期间暂停重排，否则落点会按“组内顺序”算错；松手/放下后恢复。
        if (info.tree && !wsTagDragBound.has(info.tree)) {
          wsTagDragBound.add(info.tree);
          info.tree.addEventListener('dragstart', function () { wsTagViewDragging = true; }, true);
        }
        applyWsFiltering(info);
        decorateWsRows(info);
        applyTagView(info);
        renderWsHeader();
        if (wsPanelOpen) { renderWsPanel(); positionWsPanel(); }
        if (wsCardRow && (!wsCardRow.isConnected || wsCardRow.closest('[data-qa-ws-hidden]'))) hideWsCard();
        else if (wsCardRow) positionWsCard();
      }
      // ---------- 筛选面板 ----------
      function wsPanelTagButton(tag) {
        var btn = wsPanelTagButtons.get(tag.id);
        if (!btn) {
          btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'qa-ws-panel-tag';
          btn.setAttribute('data-qa-ws-panel-tag', tag.id);
          var dot = document.createElement('i');
          dot.className = 'qa-ws-dot';
          dot.setAttribute('aria-hidden', 'true');
          var name = document.createElement('span');
          btn.append(dot, name);
          wsPanelTagButtons.set(tag.id, btn);
        }
        paintTag(btn, tag.color);
        var label = btn.lastElementChild;
        if (label) setText(label, tag.name);
        attr(btn, 'aria-label', tag.name);
        if (btn.title !== tag.name) btn.title = tag.name;
        return btn;
      }
      function handlePanelTagToggle(tagId, source, event) {
        if (!ctrl || !tagId) return;
        var before = ctrl.filter().tagIds.slice();
        var changed = ctrl.toggleFilterTag(tagId);
        var after = ctrl.filter().tagIds.slice();
        wsLastPanelClick = {
          at: Date.now(), tagId: tagId, source: source, changed: !!changed,
          before: before, after: after,
          target: event && event.target && event.target.className ? event.target.className : (event && event.target ? event.target.tagName : ''),
          panelOpen: wsPanelOpen, panelConnected: !!wsPanel && wsPanel.isConnected
        };
        try { console.debug('[dsh-quick-action] workspace filter tag click', wsLastPanelClick); } catch (_) {}
        renderWsPanel();
        schedule();
      }
      // 面板标签用 document 捕获的 pointerdown 处理：即使 click 被宿主/重排吞掉，
      // pointerdown 也会先到达这里；keyboard/辅助技术用 detail===0 的 click 兜底。
      function onPanelPointer(event) {
        if (!wsPanelOpen || !wsPanel) return;
        var target = event.target;
        if (wsPanel.contains(target)) {
          var tag = target && target.closest ? target.closest('[data-qa-ws-panel-tag]') : null;
          if (tag) {
            event.preventDefault();
            event.stopPropagation();
            handlePanelTagToggle(tag.getAttribute('data-qa-ws-panel-tag'), 'pointerdown', event);
          }
          return;
        }
        if (wsFilterBtn && wsFilterBtn.contains(target)) return;
        closeWsPanel(false);
      }
      function onPanelKeyboardClick(event) {
        if (!wsPanelOpen || !wsPanel || event.detail !== 0) return;
        var target = event.target && event.target.closest ? event.target.closest('[data-qa-ws-panel-tag]') : null;
        if (!target || !wsPanel.contains(target)) return;
        event.preventDefault();
        event.stopPropagation();
        handlePanelTagToggle(target.getAttribute('data-qa-ws-panel-tag'), 'click', event);
      }
      function buildWsPanel() {
        wsPanel = document.createElement('div');
        wsPanel.className = 'qa-ws-panel';
        wsPanel.setAttribute('data-qa-ws-panel', '');
        wsPanel.setAttribute('role', 'dialog');
        wsPanel.setAttribute('aria-modal', 'false');
        wsPanel.hidden = true;
        wsPanelInput = document.createElement('input');
        wsPanelInput.type = 'search';
        wsPanelInput.className = 'qa-ws-panel-search';
        wsPanelInput.addEventListener('input', function () {
          if (!ctrl) return;
          ctrl.setFilter({ q: wsPanelInput.value });
          schedule();
        });
        // 视图切换放在筛选面板里（用户指定）：按工作区 / 按标签查看。
        var viewSection = document.createElement('div');
        viewSection.className = 'qa-ws-panel-section';
        wsPanelViewLabel = document.createElement('span');
        wsPanelViewLabel.className = 'qa-ws-panel-label';
        wsPanelViewEl = document.createElement('div');
        wsPanelViewEl.className = 'qa-ws-panel-view';
        wsPanelViewEl.setAttribute('role', 'group');
        wsPanelViewWorkspace = document.createElement('button');
        wsPanelViewWorkspace.type = 'button';
        wsPanelViewWorkspace.className = 'qa-ws-view-btn';
        wsPanelViewWorkspace.setAttribute('data-qa-ws-view', 'workspace');
        wsPanelViewTag = document.createElement('button');
        wsPanelViewTag.type = 'button';
        wsPanelViewTag.className = 'qa-ws-view-btn';
        wsPanelViewTag.setAttribute('data-qa-ws-view', 'tag');
        wsPanelViewEl.append(wsPanelViewWorkspace, wsPanelViewTag);
        wsPanelViewHint = document.createElement('span');
        wsPanelViewHint.className = 'qa-ws-panel-hint';
        wsPanelViewHint.hidden = true;
        viewSection.append(wsPanelViewLabel, wsPanelViewEl, wsPanelViewHint);
        var tagSection = document.createElement('div');
        tagSection.className = 'qa-ws-panel-section';
        wsPanelTagLabel = document.createElement('span');
        wsPanelTagLabel.className = 'qa-ws-panel-label';
        wsPanelTagsEl = document.createElement('div');
        wsPanelTagsEl.className = 'qa-ws-panel-tags';
        tagSection.append(wsPanelTagLabel, wsPanelTagsEl);
        var onlySection = document.createElement('div');
        onlySection.className = 'qa-ws-panel-section';
        wsPanelOnlyLabel = document.createElement('span');
        wsPanelOnlyLabel.className = 'qa-ws-panel-label';
        var toggles = document.createElement('div');
        toggles.className = 'qa-ws-panel-toggles';
        [['unread', 'wsHasUnread'], ['running', 'wsRunning'], ['untagged', 'wsUntagged']].forEach(function (pair) {
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'qa-ws-toggle';
          btn.setAttribute('data-qa-ws-toggle', pair[0]);
          wsPanelToggles[pair[0]] = btn;
          toggles.append(btn);
        });
        onlySection.append(wsPanelOnlyLabel, toggles);
        var foot = document.createElement('div');
        foot.className = 'qa-ws-panel-foot';
        wsPanelCountEl = document.createElement('span');
        wsPanelCountEl.className = 'qa-ws-panel-count';
        wsPanelBatchBtn = document.createElement('button');
        wsPanelBatchBtn.type = 'button';
        wsPanelBatchBtn.className = 'qa-ws-panel-btn qa-ws-panel-batch';
        wsPanelBatchBtn.setAttribute('data-qa-ws-panel-action', 'batch');
        wsPanelClearBtn = document.createElement('button');
        wsPanelClearBtn.type = 'button';
        wsPanelClearBtn.className = 'qa-ws-panel-btn';
        wsPanelClearBtn.setAttribute('data-qa-ws-panel-action', 'clear');
        wsPanelDoneBtn = document.createElement('button');
        wsPanelDoneBtn.type = 'button';
        wsPanelDoneBtn.className = 'qa-ws-panel-btn';
        wsPanelDoneBtn.setAttribute('data-qa-ws-panel-action', 'done');
        wsPanelDoneBtn.setAttribute('data-primary', 'true');
        foot.append(wsPanelCountEl, wsPanelBatchBtn, wsPanelClearBtn, wsPanelDoneBtn);
        wsPanel.append(wsPanelInput, viewSection, tagSection, onlySection, foot);
        wsPanel.addEventListener('click', function (event) {
          var target = event.target && event.target.closest ? event.target.closest('[data-qa-ws-panel-tag],[data-qa-ws-toggle],[data-qa-ws-panel-action],[data-qa-ws-view]') : null;
          if (!target) return;
          event.preventDefault();
          event.stopPropagation();
          var view = target.getAttribute('data-qa-ws-view');
          if (view) { setTagViewEnabled(view === 'tag'); return; }
          var action = target.getAttribute('data-qa-ws-panel-action');
          if (action === 'batch') { wsRunBatch(); renderWsPanel(); schedule(); return; }
          if (action === 'clear') { ctrl.clearFilter(); renderWsPanel(); schedule(); return; }
          if (action === 'done') { closeWsPanel(true); return; }
          var toggle = target.getAttribute('data-qa-ws-toggle');
          if (toggle) { var patch = {}; patch[toggle] = !ctrl.filter()[toggle]; ctrl.setFilter(patch); renderWsPanel(); schedule(); }
        });
        // 面板挂在 body 上，而宿主的「搜索外点击收起」监听在 document：面板内
        // 的任何点击（包括搜索框、空白、滚动条）都属于搜索态交互，不能让它把
        // 搜索条意外收掉。控制项的处理在上面的监听里，这里只负责截断冒泡。
        wsPanel.addEventListener('click', function (event) { event.stopPropagation(); });
        wsPanel.addEventListener('keydown', function (event) {
          if (event.key !== 'Escape') return;
          event.preventDefault();
          event.stopPropagation();
          closeWsPanel(true);
        });
        document.body.append(wsPanel);
        wsPanelBound = true;
        document.addEventListener('pointerdown', onPanelPointer, true);
        document.addEventListener('click', onPanelKeyboardClick, true);
      }
      function positionWsPanel() {
        if (!wsPanel || !wsFilterBtn || wsPanel.hidden) return;
        var rect = wsFilterBtn.getBoundingClientRect();
        var width = wsPanel.offsetWidth || 308, height = wsPanel.offsetHeight || 300;
        var left = Math.max(8, Math.min(rect.left, window.innerWidth - width - 8));
        var top = rect.bottom + 6;
        if (top + height > window.innerHeight - 8) top = Math.max(8, rect.top - height - 6);
        wsPanel.style.left = Math.round(left) + 'px';
        wsPanel.style.top = Math.round(top) + 'px';
      }
      function renderWsPanel() {
        if (!wsPanel || !ctrl) return;
        var w = wsWords(), filter = ctrl.filter(), result = ctrl.filteredWorkspaces();
        wsPanel.setAttribute('aria-label', w.wsFilter);
        wsPanelInput.placeholder = w.wsSearch;
        attr(wsPanelInput, 'aria-label', w.wsSearch);
        if (document.activeElement !== wsPanelInput && wsPanelInput.value !== filter.q) wsPanelInput.value = filter.q;
        // 视图切换：按标签查看只在「按工作区」下可用；树视图里按钮禁用并说明会自动恢复。
        var viewInfo = workspaceOrganizerContext();
        var viewSupported = tagViewSupported(viewInfo);
        var viewActive = !!(wsTagView && wsTagView.enabled && viewSupported);
        setText(wsPanelViewLabel, w.wsView);
        setText(wsPanelViewWorkspace, w.wsViewGrouped);
        setText(wsPanelViewTag, w.wsViewTags);
        attr(wsPanelViewEl, 'aria-label', w.wsView);
        attr(wsPanelViewWorkspace, 'data-active', viewActive ? 'false' : 'true');
        attr(wsPanelViewWorkspace, 'aria-pressed', viewActive ? 'false' : 'true');
        attr(wsPanelViewTag, 'data-active', viewActive ? 'true' : 'false');
        attr(wsPanelViewTag, 'aria-pressed', viewActive ? 'true' : 'false');
        if (wsPanelViewTag.disabled !== !viewSupported) wsPanelViewTag.disabled = !viewSupported;
        if (wsPanelViewHint) {
          var viewHint = viewSupported ? '' : (wsOrganizerReason === 'search-active' ? w.wsSearchHint : w.wsViewTreeHint);
          setText(wsPanelViewHint, viewHint);
          wsPanelViewHint.hidden = !viewHint;
        }
        setText(wsPanelTagLabel, w.wsTagsAny);
        setText(wsPanelOnlyLabel, w.wsOnly);
        var tags = ctrl.tagList(), prev = null;
        wsPanelTagButtons.forEach(function (btn, id) {
          var found = false;
          for (var i = 0; i < tags.length; i++) if (tags[i].id === id) { found = true; break; }
          if (!found) { btn.remove(); wsPanelTagButtons.delete(id); }
        });
        tags.forEach(function (tag) {
          var btn = wsPanelTagButton(tag);
          var on = filter.tagIds.indexOf(tag.id) >= 0;
          attr(btn, 'data-active', on);
          attr(btn, 'aria-pressed', on ? 'true' : 'false');
          if (btn.parentElement !== wsPanelTagsEl || btn.previousElementSibling !== prev) {
            wsPanelTagsEl.insertBefore(btn, prev ? prev.nextSibling : wsPanelTagsEl.firstChild);
          }
          prev = btn;
        });
        [['unread', w.wsHasUnread], ['running', w.wsRunning], ['untagged', w.wsUntagged]].forEach(function (pair) {
          var btn = wsPanelToggles[pair[0]];
          if (!btn) return;
          setText(btn, pair[1]);
          var on = !!filter[pair[0]];
          attr(btn, 'data-active', on);
          attr(btn, 'aria-pressed', on ? 'true' : 'false');
        });
        setText(wsPanelCountEl, w.wsCount.replace('{n}', String(result.active ? result.ids.length : result.total)).replace('{total}', String(result.total)));
        setText(wsPanelClearBtn, w.wsClear);
        setText(wsPanelDoneBtn, w.wsDone);
        if (wsPanelBatchBtn) {
          var batchInfo = viewInfo;
          var batchMode = batchInfo ? wsBatchMode(batchInfo) : null;
          setText(wsPanelBatchBtn, batchMode === 'collapse' ? w.wsCollapseAll : w.wsExpandAll);
          if (wsPanelBatchBtn.disabled !== !batchMode) wsPanelBatchBtn.disabled = !batchMode;
          var batchHint = (batchMode === 'collapse' ? w.wsCollapseAll : w.wsExpandAll) + '（' + w.wsBatchHint + '）';
          attr(wsPanelBatchBtn, 'aria-label', batchHint);
          if (wsPanelBatchBtn.title !== batchHint) wsPanelBatchBtn.title = batchHint;
        }
        var shouldDisable = !ctrl.filterActive();
        if (wsPanelClearBtn.disabled !== shouldDisable) wsPanelClearBtn.disabled = shouldDisable;
        if (wsPanelDoneBtn.disabled) wsPanelDoneBtn.disabled = false;
      }
      function openWsPanel() {
        if (!wsFilterBtn) return;
        if (!wsPanel) buildWsPanel();
        hideWsCard();
        wsPanelOpen = true;
        if (wsPanel.hidden) wsPanel.hidden = false;
        renderWsPanel();
        positionWsPanel();
        attr(wsFilterBtn, 'aria-expanded', 'true');
        try { wsPanelInput.focus({ preventScroll: true }); } catch (_) { try { wsPanelInput.focus(); } catch (__) {} }
      }
      function closeWsPanel(restoreFocus) {
        if (!wsPanelOpen && (!wsPanel || wsPanel.hidden)) return;
        wsPanelOpen = false;
        if (!restoreFocus && wsPanel && wsPanel.contains(document.activeElement)) { try { document.activeElement.blur(); } catch (_) {} }
        if (wsPanel) wsPanel.hidden = true;
        if (wsFilterBtn) attr(wsFilterBtn, 'aria-expanded', 'false');
        if (restoreFocus && wsFilterBtn) { try { wsFilterBtn.focus({ preventScroll: true }); } catch (_) { try { wsFilterBtn.focus(); } catch (__) {} } }
      }
      function toggleWsPanel() { if (wsPanelOpen) closeWsPanel(true); else openWsPanel(); }
      // ---------- 悬停快速查看 ----------
      function recentWsSessions(workspaceId) {
        var item = workspaceItem(workspaceId), list = ctx.sessions.list.getSnapshot();
        var archived = (ctx.workspaces.list.getSnapshot().archivedSessionIds || []);
        var rows = [];
        ((item && item.sessionIds) || []).forEach(function (id) {
          var row = list.byId[id];
          if (!row || row.blank || row.origin === 'subagent' || archived.indexOf(id) >= 0) return;
          rows.push({ id: id, title: row.title || wsWords().unnamed, updatedAt: row.updatedAt || 0, status: ctrl.status(id) });
        });
        rows.sort(function (a, b) { return (b.updatedAt || 0) - (a.updatedAt || 0); });
        return rows.slice(0, 3);
      }
      function ensureWsCard() {
        if (wsCard) return;
        wsCard = document.createElement('div');
        wsCard.className = 'qa-ws-card';
        wsCard.setAttribute('role', 'dialog');
        wsCard.hidden = true;
        wsCard.addEventListener('mouseenter', function () {
          if (wsCardHideTimer !== null) { clearTimeout(wsCardHideTimer); wsCardHideTimer = null; }
        });
        wsCard.addEventListener('mouseleave', function () { scheduleWsCardHide(); });
        wsCard.addEventListener('click', function (event) {
          var target = event.target && event.target.closest ? event.target.closest('[data-qa-card-tag],[data-qa-card-session],[data-qa-card-action],[data-qa-card-path]') : null;
          if (!target) return;
          event.preventDefault();
          event.stopPropagation();
          var tagId = target.getAttribute('data-qa-card-tag');
          if (tagId) { ctrl.toggleFilterTag(tagId); hideWsCard(); schedule(); return; }
          var sessionId = target.getAttribute('data-qa-card-session');
          if (sessionId) { ctrl.open(sessionId); hideWsCard(); schedule(); return; }
          var path = target.getAttribute('data-qa-card-path');
          if (path) {
            try { if (navigator.clipboard && navigator.clipboard.writeText) { var copied = navigator.clipboard.writeText(path); if (copied && copied.catch) copied.catch(function () {}); } } catch (_) {}
            target.title = wsWords().wsCopied;
            return;
          }
          var action = target.getAttribute('data-qa-card-action');
          if (action === 'toggle') {
            var row = wsCardRow;
            hideWsCard();
            if (row) { try { row.click(); } catch (_) {} schedule(); }
            return;
          }
          if (action === 'new') {
            var wsId = wsCardWorkspace;
            hideWsCard();
            if (wsId) { try { ctx.uiWorkspace.startSession(wsId); } catch (_) {} schedule(); }
            return;
          }
          if (action === 'edit') {
            var editId = wsCardWorkspace;
            hideWsCard();
            if (editId) openTagEditor(editId);
          }
        });
        document.body.append(wsCard);
      }
      function positionWsCard() {
        if (!wsCard || !wsCardRow || wsCard.hidden) return;
        var rect = wsCardRow.getBoundingClientRect();
        var width = wsCard.offsetWidth || 286, height = wsCard.offsetHeight || 220;
        var left = rect.right + 8;
        if (left + width > window.innerWidth - 8) left = Math.max(8, rect.left - width - 8);
        var top = Math.min(Math.max(8, rect.top - 4), Math.max(8, window.innerHeight - height - 8));
        wsCard.style.left = Math.round(left) + 'px';
        wsCard.style.top = Math.round(top) + 'px';
      }
      function hideWsCard() {
        if (wsCardOpenTimer !== null) { clearTimeout(wsCardOpenTimer); wsCardOpenTimer = null; }
        if (wsCardHideTimer !== null) { clearTimeout(wsCardHideTimer); wsCardHideTimer = null; }
        if (!wsCard) { wsCardRow = null; wsCardWorkspace = null; return; }
        if (!wsCard.hidden) wsCard.hidden = true;
        wsCardRow = null;
        wsCardWorkspace = null;
      }
      function scheduleWsCardHide() {
        if (wsCardHideTimer !== null) clearTimeout(wsCardHideTimer);
        wsCardHideTimer = setTimeout(function () { wsCardHideTimer = null; hideWsCard(); }, 130);
      }
      function showWsCard(row, workspaceId) {
        var item = workspaceItem(workspaceId);
        if (!item || !ctrl) return;
        ensureWsCard();
        var w = wsWords(), tags = ctrl.workspaceTags(workspaceId), sessions = recentWsSessions(workspaceId);
        wsCardRow = row;
        wsCardWorkspace = workspaceId;
        wsCard.textContent = '';
        wsCard.setAttribute('aria-label', workspaceTitleOf(workspaceId));
        var title = document.createElement('span');
        title.className = 'qa-ws-card-title';
        title.textContent = workspaceTitleOf(workspaceId);
        var path = document.createElement('button');
        path.type = 'button';
        path.className = 'qa-ws-card-path';
        path.setAttribute('data-qa-card-path', item.path || '');
        path.textContent = item.path || '';
        path.title = w.wsCopyPath;
        wsCard.append(title, path);
        var tagBox = document.createElement('div');
        tagBox.className = 'qa-ws-card-tags';
        if (tags.length) {
          tags.forEach(function (tag) {
            var chip = document.createElement('button');
            chip.type = 'button';
            chip.className = 'qa-ws-tag';
            paintTag(chip, tag.color);
            chip.setAttribute('data-qa-card-tag', tag.id);
            chip.textContent = tag.name;
            chip.title = tag.name;
            tagBox.append(chip);
          });
        } else {
          var empty = document.createElement('span');
          empty.className = 'qa-ws-card-empty';
          empty.textContent = w.wsNoTags;
          tagBox.append(empty);
        }
        var meta = document.createElement('div');
        meta.className = 'qa-ws-card-meta';
        meta.textContent = w.wsSessions.replace('{n}', String((item.sessionIds || []).length));
        wsCard.append(tagBox, meta);
        var sessionBox = document.createElement('div');
        sessionBox.className = 'qa-ws-card-sessions';
        if (sessions.length) {
          sessions.forEach(function (session) {
            var btn = document.createElement('button');
            btn.type = 'button';
            btn.className = 'qa-ws-card-session';
            btn.setAttribute('data-qa-card-session', session.id);
            btn.setAttribute('data-state', session.status);
            var dot = document.createElement('i');
            dot.className = 'qa-ws-card-session-dot';
            dot.setAttribute('aria-hidden', 'true');
            var name = document.createElement('span');
            name.className = 'qa-ws-card-session-name';
            name.textContent = session.title;
            btn.append(dot, name);
            btn.title = session.title;
            sessionBox.append(btn);
          });
        } else {
          var none = document.createElement('span');
          none.className = 'qa-ws-card-empty';
          none.textContent = w.wsNoSessions;
          sessionBox.append(none);
        }
        var actions = document.createElement('div');
        actions.className = 'qa-ws-card-actions';
        var expanded = row.getAttribute('aria-expanded') === 'true';
        var toggle = document.createElement('button');
        toggle.type = 'button';
        toggle.className = 'qa-ws-card-btn';
        toggle.setAttribute('data-qa-card-action', 'toggle');
        toggle.textContent = expanded ? w.wsCollapse : w.wsExpand;
        var create = document.createElement('button');
        create.type = 'button';
        create.className = 'qa-ws-card-btn';
        create.setAttribute('data-qa-card-action', 'new');
        create.textContent = w.wsNewSession;
        var edit = document.createElement('button');
        edit.type = 'button';
        edit.className = 'qa-ws-card-btn';
        edit.setAttribute('data-qa-card-action', 'edit');
        edit.textContent = w.wsEditTags;
        actions.append(toggle, create, edit);
        wsCard.append(sessionBox, actions);
        wsCard.hidden = false;
        positionWsCard();
      }
      // ---------- 标签编辑（原生「⋯」菜单 → 编辑标签） ----------
      function buildWsEditor() {
        if (wsEditorLayer) return;
        wsEditorLayer = document.createElement('div');
        wsEditorLayer.className = 'qa-tag-editor-layer';
        wsEditorLayer.hidden = true;
        wsEditorPanel = document.createElement('div');
        wsEditorPanel.className = 'qa-tag-editor';
        wsEditorPanel.setAttribute('role', 'dialog');
        wsEditorPanel.setAttribute('aria-modal', 'true');
        var head = document.createElement('div');
        head.className = 'qa-tag-editor-head';
        var heading = document.createElement('div');
        heading.className = 'qa-tag-editor-heading';
        wsEditorTitleEl = document.createElement('span');
        wsEditorTitleEl.className = 'qa-tag-editor-title';
        wsEditorSubEl = document.createElement('span');
        wsEditorSubEl.className = 'qa-tag-editor-sub';
        heading.append(wsEditorTitleEl, wsEditorSubEl);
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'qa-tag-editor-close';
        close.setAttribute('data-qa-editor-action', 'close');
        close.innerHTML = wsIcon('close');
        head.append(heading, close);
        wsEditorList = document.createElement('div');
        wsEditorList.className = 'qa-tag-editor-list';
        wsEditorConfirmEl = document.createElement('div');
        wsEditorConfirmEl.className = 'qa-tag-confirm';
        wsEditorConfirmEl.hidden = true;
        wsEditorHintEl = document.createElement('div');
        wsEditorHintEl.className = 'qa-tag-editor-hint';
        wsEditorColorPanel = document.createElement('div');
        wsEditorColorPanel.className = 'qa-tag-color-panel';
        wsEditorColorPanel.hidden = true;
        wsEditorColorTitleEl = document.createElement('span');
        wsEditorColorTitleEl.className = 'qa-tag-color-panel-title';
        wsEditorPresetsEl = document.createElement('div');
        wsEditorPresetsEl.className = 'qa-tag-presets';
        WS_COLORS.forEach(function (color) {
          var preset = document.createElement('button');
          preset.type = 'button';
          preset.className = 'qa-tag-swatch';
          preset.setAttribute('data-qa-editor-preset', color);
          paintTag(preset, color);
          preset.setAttribute('data-active', color === wsEditorColor ? 'true' : 'false');
          preset.setAttribute('aria-label', color);
          preset.title = color;
          wsEditorPresetsEl.append(preset);
        });
        var custom = document.createElement('div');
        custom.className = 'qa-tag-custom';
        wsEditorNativeColor = document.createElement('input');
        wsEditorNativeColor.type = 'color';
        wsEditorNativeColor.className = 'qa-tag-native-color';
        wsEditorNativeColor.setAttribute('data-qa-editor-native', '');
        wsEditorHex = document.createElement('input');
        wsEditorHex.type = 'text';
        wsEditorHex.className = 'qa-tag-hex';
        wsEditorHex.setAttribute('data-qa-editor-hex', '');
        wsEditorHex.maxLength = 7;
        var applyHex = document.createElement('button');
        applyHex.type = 'button';
        applyHex.className = 'qa-tag-color-apply';
        applyHex.setAttribute('data-qa-editor-action', 'apply-hex');
        var closeColor = document.createElement('button');
        closeColor.type = 'button';
        closeColor.className = 'qa-tag-color-cancel';
        closeColor.setAttribute('data-qa-editor-action', 'close-color');
        custom.append(wsEditorNativeColor, wsEditorHex, applyHex, closeColor);
        wsEditorColorPanel.append(wsEditorColorTitleEl, wsEditorPresetsEl, custom);
        var form = document.createElement('form');
        form.className = 'qa-tag-form';
        wsEditorInput = document.createElement('input');
        wsEditorInput.type = 'text';
        wsEditorInput.className = 'qa-tag-input';
        wsEditorInput.maxLength = WS_TAG_NAME_MAX + 8;
        wsEditorColorTrigger = document.createElement('button');
        wsEditorColorTrigger.type = 'button';
        wsEditorColorTrigger.className = 'qa-tag-color-trigger';
        wsEditorColorTrigger.setAttribute('data-qa-editor-action', 'new-color');
        var triggerDot = document.createElement('i');
        triggerDot.className = 'qa-tag-dot';
        triggerDot.setAttribute('aria-hidden', 'true');
        var triggerLabel = document.createElement('span');
        wsEditorColorTrigger.append(triggerDot, triggerLabel);
        var add = document.createElement('button');
        add.type = 'submit';
        add.className = 'qa-tag-add';
        add.setAttribute('data-qa-editor-action', 'add');
        form.append(wsEditorInput, wsEditorColorTrigger, add);
        wsEditorErrorEl = document.createElement('div');
        wsEditorErrorEl.className = 'qa-tag-error';
        wsEditorErrorEl.setAttribute('role', 'alert');
        var foot = document.createElement('div');
        foot.className = 'qa-tag-editor-foot';
        var done = document.createElement('button');
        done.type = 'button';
        done.className = 'qa-tag-done';
        done.setAttribute('data-qa-editor-action', 'done');
        foot.append(done);
        wsEditorPanel.append(head, wsEditorList, wsEditorConfirmEl, wsEditorHintEl, wsEditorColorPanel, form, wsEditorErrorEl, foot);
        wsEditorLayer.append(wsEditorPanel);
        document.body.append(wsEditorLayer);
        wsEditorLayer.addEventListener('click', function (event) {
          if (event.target === wsEditorLayer) closeTagEditor();
        });
        wsEditorPanel.addEventListener('click', function (event) {
          var target = event.target && event.target.closest ? event.target.closest('[data-qa-tag-option],[data-qa-tag-color],[data-qa-tag-rename],[data-qa-tag-delete],[data-qa-tag-rename-save],[data-qa-tag-rename-cancel],[data-qa-editor-preset],[data-qa-editor-action]') : null;
          if (!target) return;
          var action = target.getAttribute('data-qa-editor-action');
          if (action === 'close' || action === 'done') { event.preventDefault(); closeTagEditor(); return; }
          if (action === 'cancel-delete') { event.preventDefault(); wsEditorPendingDelete = null; renderTagEditor(); return; }
          if (action === 'confirm-delete') { event.preventDefault(); confirmTagDelete(); return; }
          if (action === 'close-color') { event.preventDefault(); wsEditorColorTarget = null; renderTagEditor(); return; }
          if (action === 'apply-hex') { event.preventDefault(); applyEditorHex(); return; }
          if (action === 'new-color') { event.preventDefault(); wsEditorColorTarget = 'new'; wsEditorError = ''; renderTagEditor(); return; }
          var preset = target.getAttribute('data-qa-editor-preset');
          if (preset) { event.preventDefault(); applyEditorColor(preset); return; }
          var colorId = target.getAttribute('data-qa-tag-color');
          if (colorId) { event.preventDefault(); wsEditorRenaming = null; wsEditorColorTarget = colorId; wsEditorError = ''; renderTagEditor(); return; }
          var renameId = target.getAttribute('data-qa-tag-rename');
          if (renameId) { event.preventDefault(); startTagRename(renameId); return; }
          var deleteId = target.getAttribute('data-qa-tag-delete');
          if (deleteId) { event.preventDefault(); wsEditorRenaming = null; wsEditorPendingDelete = deleteId; wsEditorColorTarget = null; renderTagEditor(); return; }
          var saveId = target.getAttribute('data-qa-tag-rename-save');
          if (saveId) { event.preventDefault(); saveTagRename(saveId); return; }
          var cancelId = target.getAttribute('data-qa-tag-rename-cancel');
          if (cancelId) { event.preventDefault(); wsEditorRenaming = null; wsEditorRenameValue = ''; renderTagEditor(); return; }
          var tagId = target.getAttribute('data-qa-tag-option');
          if (!tagId || target.disabled) return;
          event.preventDefault();
          if (!ctrl || !wsEditorWorkspace) return;
          var ok = ctrl.toggleWorkspaceTag(wsEditorWorkspace, tagId);
          if (!ok) wsEditorError = wsWords().wsTagLimitReached;
          else wsEditorError = '';
          renderTagEditor(tagId);
        });
        form.addEventListener('submit', function (event) {
          event.preventDefault();
          if (!ctrl || !wsEditorWorkspace) return;
          var name = wsEditorInput.value;
          var result = ctrl.createTag(name, wsEditorColor);
          if (result.error) { wsEditorError = wsWords().wsTagInvalid; renderTagEditor(); focusTagInput(); return; }
          var assigned = ctrl.workspaceTags(wsEditorWorkspace).map(function (tag) { return tag.id; });
          if (assigned.indexOf(result.id) < 0) {
            if (assigned.length >= WS_TAG_LIMIT) wsEditorError = wsWords().wsTagLimitReached;
            else if (!ctrl.toggleWorkspaceTag(wsEditorWorkspace, result.id)) wsEditorError = wsWords().wsTagLimitReached;
          }
          if (result.created) wsEditorError = '';
          else if (!wsEditorError) wsEditorError = wsWords().wsTagDuplicate;
          wsEditorInput.value = '';
          wsEditorColor = 'blue';
          renderTagEditor();
          focusTagInput();
        });
        wsEditorNativeColor.addEventListener('change', function () { applyEditorColor(wsEditorNativeColor.value); });
        wsEditorHex.addEventListener('keydown', function (event) {
          if (event.key !== 'Enter') return;
          event.preventDefault();
          applyEditorHex();
        });
        wsEditorPanel.addEventListener('keydown', function (event) {
          if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeTagEditor(); return; }
          if (event.key !== 'Tab') return;
          var focusable = wsEditorPanel.querySelectorAll('button:not([disabled]), input:not([disabled])');
          if (!focusable.length) return;
          var first = focusable[0], last = focusable[focusable.length - 1];
          if (event.shiftKey && document.activeElement === first) { event.preventDefault(); try { last.focus(); } catch (_) {} }
          else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); try { first.focus(); } catch (_) {} }
        });
      }
      function focusTagInput() { if (wsEditorInput) { try { wsEditorInput.focus({ preventScroll: true }); } catch (_) { try { wsEditorInput.focus(); } catch (__) {} } } }
      function editorTagName(tagId) {
        var tags = ctrl ? ctrl.tagList() : [];
        for (var i = 0; i < tags.length; i++) if (tags[i].id === tagId) return tags[i].name;
        return '';
      }
      function applyEditorColor(color) {
        if (!ctrl || !wsEditorColorTarget) return;
        var next = normalizeColorInput(color);
        if (!next) { wsEditorError = wsWords().wsTagColorInvalid; renderTagEditor(); return; }
        if (wsEditorColorTarget === 'new') {
          wsEditorColor = next;
          wsEditorColorTarget = null;
          wsEditorError = '';
          renderTagEditor();
          return;
        }
        var result = ctrl.setTagColor(wsEditorColorTarget, next);
        if (result.error) wsEditorError = result.error === 'color' ? wsWords().wsTagColorInvalid : wsWords().wsTagInvalid;
        else { wsEditorColorTarget = null; wsEditorError = ''; }
        renderTagEditor();
      }
      function applyEditorHex() {
        if (!wsEditorHex) return;
        var next = normalizeColorInput(wsEditorHex.value);
        if (!next) { wsEditorError = wsWords().wsTagColorInvalid; renderTagEditor(); return; }
        applyEditorColor(next);
      }
      function startTagRename(tagId) {
        wsEditorRenaming = tagId;
        wsEditorRenameValue = editorTagName(tagId);
        wsEditorPendingDelete = null;
        wsEditorColorTarget = null;
        wsEditorError = '';
        renderTagEditor();
      }
      function saveTagRename(tagId) {
        if (!ctrl || !wsEditorRenameInput) return;
        var result = ctrl.renameTag(tagId, wsEditorRenameInput.value);
        if (result.error) {
          wsEditorError = result.error === 'duplicate' ? wsWords().wsTagDuplicate : wsWords().wsTagInvalid;
          renderTagEditor(tagId);
          return;
        }
        wsEditorRenaming = null;
        wsEditorRenameValue = '';
        wsEditorError = '';
        renderTagEditor(tagId);
      }
      function confirmTagDelete() {
        if (!ctrl || !wsEditorPendingDelete) return;
        var tagId = wsEditorPendingDelete;
        var ok = ctrl.deleteTag(tagId);
        wsEditorPendingDelete = null;
        wsEditorRenaming = null;
        if (!ok) wsEditorError = wsWords().wsTagInvalid;
        else wsEditorError = '';
        renderTagEditor(tagId);
      }
      function renderTagEditor(focusTag) {
        if (!wsEditorLayer || !wsEditorWorkspace || !ctrl) return;
        var w = wsWords(), item = workspaceItem(wsEditorWorkspace);
        setText(wsEditorTitleEl, w.wsEditTags);
        setText(wsEditorSubEl, workspaceTitleOf(wsEditorWorkspace) + (item && item.path ? ' · ' + item.path : ''));
        wsEditorInput.placeholder = w.wsAddTag;
        attr(wsEditorInput, 'aria-label', w.wsAddTag);
        wsEditorList.textContent = '';
        var assigned = ctrl.workspaceTags(wsEditorWorkspace).map(function (tag) { return tag.id; });
        var limitReached = assigned.length >= WS_TAG_LIMIT;
        var tags = ctrl.tagList();
        wsEditorRenameInput = null;
        tags.forEach(function (tag) {
          if (wsEditorRenaming === tag.id) {
            var editRow = document.createElement('div');
            editRow.className = 'qa-tag-row qa-tag-row-editing';
            var editColor = document.createElement('button');
            editColor.type = 'button';
            editColor.className = 'qa-tag-colorbtn';
            editColor.setAttribute('data-qa-tag-color', tag.id);
            var editDot = document.createElement('i');
            editDot.className = 'qa-tag-dot';
            editDot.setAttribute('aria-hidden', 'true');
            editColor.append(editDot);
            paintTag(editColor, tag.color);
            editColor.title = w.wsTagColor;
            editColor.setAttribute('aria-label', w.wsTagColor);
            var renameInput = document.createElement('input');
            renameInput.type = 'text';
            renameInput.className = 'qa-tag-rename-input';
            renameInput.value = wsEditorRenameValue || tag.name;
            renameInput.maxLength = WS_TAG_NAME_MAX + 8;
            renameInput.setAttribute('aria-label', w.wsTagRenamePlaceholder);
            renameInput.addEventListener('input', function () { wsEditorRenameValue = renameInput.value; });
            renameInput.addEventListener('keydown', function (event) {
              if (event.key === 'Enter') { event.preventDefault(); saveTagRename(tag.id); }
              else if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); wsEditorRenaming = null; renderTagEditor(); }
            });
            var save = document.createElement('button');
            save.type = 'button';
            save.className = 'qa-tag-action qa-tag-action-text';
            save.setAttribute('data-qa-tag-rename-save', tag.id);
            save.textContent = w.wsTagRenameSave;
            var cancel = document.createElement('button');
            cancel.type = 'button';
            cancel.className = 'qa-tag-action qa-tag-action-text';
            cancel.setAttribute('data-qa-tag-rename-cancel', tag.id);
            cancel.textContent = w.wsTagRenameCancel;
            editRow.append(editColor, renameInput, save, cancel);
            wsEditorList.append(editRow);
            wsEditorRenameInput = renameInput;
            return;
          }
          var row = document.createElement('div');
          row.className = 'qa-tag-row';
          var colorBtn = document.createElement('button');
          colorBtn.type = 'button';
          colorBtn.className = 'qa-tag-colorbtn';
          colorBtn.setAttribute('data-qa-tag-color', tag.id);
          colorBtn.title = w.wsTagColor;
          colorBtn.setAttribute('aria-label', w.wsTagColorFor.replace('{name}', tag.name));
          var dot = document.createElement('i');
          dot.className = 'qa-tag-dot';
          dot.setAttribute('aria-hidden', 'true');
          colorBtn.append(dot);
          paintTag(colorBtn, tag.color);
          var btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'qa-tag-option';
          btn.setAttribute('data-qa-tag-option', tag.id);
          paintTag(btn, tag.color);
          btn.setAttribute('aria-pressed', assigned.indexOf(tag.id) >= 0 ? 'true' : 'false');
          attr(btn, 'data-active', assigned.indexOf(tag.id) >= 0);
          if (assigned.indexOf(tag.id) < 0 && limitReached) btn.disabled = true;
          var name = document.createElement('span');
          name.className = 'qa-tag-option-name';
          name.textContent = tag.name;
          var check = document.createElement('span');
          check.className = 'qa-tag-check';
          check.innerHTML = wsIcon('check');
          btn.append(name, check);
          btn.title = assigned.indexOf(tag.id) >= 0 ? tag.name + ' · ' + w.wsTagLimit : tag.name;
          var usage = document.createElement('span');
          usage.className = 'qa-tag-usage';
          usage.textContent = w.wsTagUsage.replace('{n}', String(ctrl.tagUsage(tag.id)));
          var rename = document.createElement('button');
          rename.type = 'button';
          rename.className = 'qa-tag-action';
          rename.setAttribute('data-qa-tag-rename', tag.id);
          rename.innerHTML = wsIcon('edit');
          rename.title = w.wsTagRename;
          rename.setAttribute('aria-label', w.wsTagRename + ': ' + tag.name);
          var remove = document.createElement('button');
          remove.type = 'button';
          remove.className = 'qa-tag-action qa-tag-action-danger';
          remove.setAttribute('data-qa-tag-delete', tag.id);
          remove.innerHTML = wsIcon('trash');
          remove.title = w.wsTagDelete;
          remove.setAttribute('aria-label', w.wsTagDelete + ': ' + tag.name);
          row.append(colorBtn, btn, usage, rename, remove);
          wsEditorList.append(row);
        });
        if (!tags.length) {
          var none = document.createElement('div');
          none.className = 'qa-ws-card-empty';
          none.textContent = w.wsNoTags;
          wsEditorList.append(none);
        }
        wsEditorConfirmEl.textContent = '';
        var pendingTag = editorTagName(wsEditorPendingDelete);
        if (wsEditorPendingDelete && pendingTag) {
          var confirmText = document.createElement('span');
          confirmText.className = 'qa-tag-confirm-text';
          confirmText.textContent = w.wsTagDeleteConfirm.replace('{name}', pendingTag).replace('{n}', String(ctrl.tagUsage(wsEditorPendingDelete)));
          var confirmDelete = document.createElement('button');
          confirmDelete.type = 'button';
          confirmDelete.className = 'qa-tag-confirm-delete';
          confirmDelete.setAttribute('data-qa-editor-action', 'confirm-delete');
          confirmDelete.textContent = w.wsTagDelete;
          var confirmCancel = document.createElement('button');
          confirmCancel.type = 'button';
          confirmCancel.className = 'qa-tag-confirm-cancel';
          confirmCancel.setAttribute('data-qa-editor-action', 'cancel-delete');
          confirmCancel.textContent = w.wsTagRenameCancel;
          wsEditorConfirmEl.append(confirmText, confirmCancel, confirmDelete);
          wsEditorConfirmEl.hidden = false;
        } else {
          wsEditorPendingDelete = null;
          wsEditorConfirmEl.hidden = true;
        }
        setText(wsEditorHintEl, w.wsTagLimit + (limitReached ? ' · ' + w.wsTagLimitReached : '') + ' · ' + assigned.length + '/' + WS_TAG_LIMIT);
        setText(wsEditorErrorEl, wsEditorError);
        var done = wsEditorPanel.querySelector('[data-qa-editor-action=done]');
        if (done) setText(done, w.wsDone);
        var add = wsEditorPanel.querySelector('[data-qa-editor-action=add]');
        if (add) setText(add, w.wsAddTag);
        var close = wsEditorPanel.querySelector('[data-qa-editor-action=close]');
        if (close) { close.setAttribute('aria-label', w.wsClose); close.title = w.wsClose; }
        var colorLabel = wsEditorColorTrigger && wsEditorColorTrigger.lastElementChild;
        if (colorLabel) setText(colorLabel, w.wsTagColor);
        paintTag(wsEditorColorTrigger, wsEditorColor);
        var colorTarget = wsEditorColorTarget;
        if (colorTarget && colorTarget !== 'new' && !editorTagName(colorTarget)) { wsEditorColorTarget = null; colorTarget = null; }
        if (colorTarget) {
          var colorName = colorTarget === 'new' ? w.wsTagNewColor : w.wsTagColorFor.replace('{name}', editorTagName(colorTarget));
          setText(wsEditorColorTitleEl, colorName);
          var tagsNow = ctrl.tagList(), currentColor = wsEditorColor;
          if (colorTarget !== 'new') {
            for (var ci = 0; ci < tagsNow.length; ci++) if (tagsNow[ci].id === colorTarget) { currentColor = tagsNow[ci].color; break; }
          }
          var presets = wsEditorPresetsEl.querySelectorAll('[data-qa-editor-preset]');
          for (var pi = 0; pi < presets.length; pi++) {
            attr(presets[pi], 'data-active', presets[pi].getAttribute('data-qa-editor-preset') === currentColor ? 'true' : 'false');
          }
          if (wsEditorNativeColor.value !== colorPickerHex(currentColor)) wsEditorNativeColor.value = colorPickerHex(currentColor);
          if (document.activeElement !== wsEditorHex) wsEditorHex.value = isHexColor(currentColor) ? currentColor : '';
          wsEditorHex.placeholder = w.wsTagHex;
          var applyHex = wsEditorPanel.querySelector('[data-qa-editor-action=apply-hex]');
          if (applyHex) setText(applyHex, w.wsDone);
          var cancelColor = wsEditorPanel.querySelector('[data-qa-editor-action=close-color]');
          if (cancelColor) setText(cancelColor, w.wsTagRenameCancel);
          wsEditorColorPanel.hidden = false;
        } else {
          wsEditorColorPanel.hidden = true;
        }
        if (focusTag) {
          var next = null;
          for (var i = 0; i < wsEditorList.children.length; i++) {
            if (wsEditorList.children[i].getAttribute && wsEditorList.children[i].getAttribute('data-qa-tag-option') === focusTag) { next = wsEditorList.children[i]; break; }
          }
          if (next) { try { next.focus({ preventScroll: true }); } catch (_) { try { next.focus(); } catch (__) {} } }
        }
        if (wsEditorRenaming && wsEditorRenameInput) {
          try { wsEditorRenameInput.focus({ preventScroll: true }); } catch (_) { try { wsEditorRenameInput.focus(); } catch (__) {} }
          try { wsEditorRenameInput.select(); } catch (_) {}
        }
      }
      function openTagEditor(workspaceId, displayTitle) {
        if (!alive || !ctrl || !validId(workspaceId)) return false;
        var item = workspaceItem(workspaceId);
        if (!item) return false;
        buildWsEditor();
        closeWsPanel(false);
        hideWsCard();
        wsEditorWorkspace = workspaceId;
        wsEditorError = '';
        wsEditorColor = 'blue';
        wsEditorColorTarget = null;
        wsEditorPendingDelete = null;
        wsEditorRenaming = null;
        wsEditorRenameValue = '';
        wsEditorPrevFocus = document.activeElement;
        if (wsEditorInput) wsEditorInput.value = '';
        renderTagEditor();
        wsEditorLayer.hidden = false;
        try { document.documentElement.setAttribute('data-qa-tag-editor', ''); } catch (_) {}
        var selected = wsEditorList.querySelector('[data-qa-tag-option][data-active=true]');
        var focusTarget = selected || wsEditorPanel.querySelector('[data-qa-editor-action=close]');
        if (focusTarget) { try { focusTarget.focus({ preventScroll: true }); } catch (_) { try { focusTarget.focus(); } catch (__) {} } }
        return true;
      }
      function closeTagEditor() {
        if (!wsEditorLayer || wsEditorLayer.hidden) return;
        wsEditorLayer.hidden = true;
        try { document.documentElement.removeAttribute('data-qa-tag-editor'); } catch (_) {}
        wsEditorWorkspace = null;
        wsEditorError = '';
        wsEditorColorTarget = null;
        wsEditorPendingDelete = null;
        wsEditorRenaming = null;
        wsEditorRenameValue = '';
        try { if (ctrl) ctrl.flush(); } catch (_) {}
        var previous = wsEditorPrevFocus;
        wsEditorPrevFocus = null;
        if (previous && previous.isConnected && typeof previous.focus === 'function') {
          try { previous.focus({ preventScroll: true }); } catch (_) { try { previous.focus(); } catch (__) {} }
        }
      }
      // 原生工作区行「⋯」菜单由 ui-workspace 用 ctx.contextMenus 渲染；
      // order 200 是「在 Finder 中显示」，300 是「删除工作区」，250 落在两者之间。
      function WorkspaceTagMenuIcon() {
        return React.createElement('svg', { viewBox: '0 0 16 16', width: '16', height: '16', fill: 'none', 'aria-hidden': 'true' },
          React.createElement('path', { d: 'M2.4 2.4h5.1l6.1 6.1-5.1 5.1-6.1-6.1V2.4Z', stroke: 'currentColor', strokeWidth: '1.2', strokeLinejoin: 'round' }),
          React.createElement('circle', { cx: '5.3', cy: '5.3', r: '1', fill: 'currentColor' }));
      }
      function registerWorkspaceTagMenu() {
        try {
          ctx.slots.inject('contextMenu.icon', function* () {
            yield ctx.slots.register({ name: 'contextMenu.icon', key: 'quick-action.workspace-tags' }, WorkspaceTagMenuIcon);
          });
          wsMenuIconReady = true;
        } catch (_) { wsMenuIconReady = false; }
        try {
          ctx.inject(['contextMenus'], function (scope) {
            try {
              var menus = scope.contextMenus;
              if (!menus || typeof menus.register !== 'function') return;
              var off = menus.register({
                id: 'quick-action.workspace-tags',
                target: 'workspace',
                order: 250,
                resolve: function (target) {
                  if (!ctrl || !ctrl.snapshot().enabled || !target || !validId(target.workspaceId)) return [];
                  if (!workspaceItem(target.workspaceId)) return [];
                  var w = ctrl.words();
                  var action = {
                    id: 'edit-tags',
                    label: w.wsEditTags,
                    run: function () { var workspaceId = target.workspaceId; setTimeout(function () { openTagEditor(workspaceId); }, 90); }
                  };
                  if (wsMenuIconReady) action.icon = { key: 'quick-action.workspace-tags' };
                  return [action];
                }
              });
              if (typeof off === 'function') {
                ctx.effect(function () { return off; }, 'dsh-quick-action: workspace tag menu');
              }
            } catch (err) { try { console.warn('[dsh-quick-action] workspace menu unavailable', err); } catch (_) {} }
          });
        } catch (err) {
          try { console.warn('[dsh-quick-action] workspace menu unavailable', err); } catch (_) {}
        }
      }
      function chrome() {
        host = document.createElement('div');
        host.className = 'qa-host';
        host.setAttribute('data-dsh-quick-action', '');
        strip = document.createElement('div');
        strip.className = 'qa-strip';
        listEl = document.createElement('div');
        listEl.className = 'qa-list';
        listEl.setAttribute('role', 'tablist');
        addButton = document.createElement('button');
        addButton.type = 'button';
        addButton.className = 'qa-add';
        addButton.innerHTML = plusIcon();
        addButton.setAttribute('data-qa-action', 'add');
        readAllButton = document.createElement('button');
        readAllButton.type = 'button';
        readAllButton.className = 'qa-readall';
        readAllButton.innerHTML = readAllIcon();
        readAllButton.setAttribute('data-qa-action', 'read-all');
        var spacer = document.createElement('div');
        spacer.className = 'qa-spacer';
        var fadeLeft = document.createElement('div');
        fadeLeft.className = 'qa-fade qa-fade-left';
        fadeLeft.setAttribute('aria-hidden', 'true');
        var fadeRight = document.createElement('div');
        fadeRight.className = 'qa-fade qa-fade-right';
        fadeRight.setAttribute('aria-hidden', 'true');
        strip.append(listEl, spacer, addButton, readAllButton, fadeLeft, fadeRight);
        host.append(strip);
        host.addEventListener('click', onClick);
        host.addEventListener('keydown', onKeydown);
        listEl.addEventListener('pointerdown', onPointerDown);
        listEl.addEventListener('scroll', updateOverflowHint, { passive: true });
        // 宽度变化后重新把活动标签滚进视野（0.5.7 曾把这里改成无参调用，导致签名不匹配、resize 后不再跟随）。
        if (typeof ResizeObserver !== 'undefined') { resizeObserver = new ResizeObserver(function () { revealedFor = null; schedule(); }); resizeObserver.observe(listEl); }
      }
      function updateOverflowHint() {
        if (!strip || !listEl) return;
        var overflow = listEl.scrollWidth - listEl.clientWidth;
        var showLeft = overflow > 1 && listEl.scrollLeft > 1;
        var showRight = overflow > 1 && listEl.scrollLeft + listEl.clientWidth < listEl.scrollWidth - 2;
        var value = showLeft && showRight ? 'both' : showLeft ? 'left' : showRight ? 'right' : '';
        if (strip.getAttribute('data-more') !== value) {
          if (value) strip.setAttribute('data-more', value);
          else strip.removeAttribute('data-more');
        }
      }
      function frame() { return requestAnimationFrame ? requestAnimationFrame : function (fn) { return setTimeout(fn, 16); }; }
      function schedule() { if (!alive || timer !== null) return; timer = setTimeout(function () { timer = null; refresh(); }, 16); }
      function refresh() {
        if (!alive) return;
        if (timer !== null) { clearTimeout(timer); timer = null; }
        mount(); ensureAttentionButton(); ensureAwakeButton(); applyHeaderVisibility(); bindComposer(); measureComposer(); render();
        try { refreshWorkspaceOrganizer(); } catch (err) { try { console.warn('[dsh-quick-action] workspace organizer failed', err); } catch (_) {} }
        try { layoutHeaderActions(); } catch (err) { try { console.warn('[dsh-quick-action] header action layout failed', err); } catch (_) {} }
        if (wsPanelOpen) positionWsPanel();
        if (switcherOpen && switcherBody && switcherInput) renderSwitcher(switcherInput.value);
      }
      // 标签条属于会话页：全局面板没有会话页，标签条跟着会话页一起消失。
      function conversationPage() {
        var main = document.querySelector('#root [data-slot="main"]');
        if (!main || globalPanelOpen()) return null;
        var chat = main.querySelector('[data-conversation-region="chat"]');
        var page = chat && typeof chat.closest === 'function' ? chat.closest('[data-phase]') : null;
        return page && main.contains(page) ? page : null;
      }
      // 标签条固定在会话页最顶部、标题行之上；活动标签与页头共享 --qa-surface，视觉上连成一体。
      function markPage(page) {
        if (!page.hasAttribute('data-qa-page')) page.setAttribute('data-qa-page', '');
        if (page.getAttribute('data-phase') === 'active') page.removeAttribute('data-qa-hero');
        else page.setAttribute('data-qa-hero', '');
        var header = page.querySelector('header[data-window-drag]');
        if (header) header.setAttribute('data-qa-header-surface', '');
      }
      function placeHost(page) {
        if (page.firstElementChild !== host) page.insertBefore(host, page.firstElementChild);
        markPage(page);
      }
      function mount() {
        var slot = document.querySelector('#root [data-slot="main"]');
        if (!slot || !slot.parentElement) { if (host) host.hidden = true; return; }
        var column = slot.parentElement;
        while (column.hasAttribute('data-slot') && column.parentElement) column = column.parentElement;
        if (!host) chrome();
        if (!ctrl.snapshot().enabled) {
          host.hidden = true;
          unmark();
          return;
        }
        if (center !== column) { unmark(); center = column; }
        center.setAttribute('data-qa-column', '');
        var next = slot.firstElementChild;
        while (next && window.getComputedStyle(next).display === 'contents') next = next.firstElementChild;
        if (mainBody !== next) { if (mainBody) mainBody.removeAttribute('data-qa-main'); mainBody = next; }
        if (mainBody) mainBody.setAttribute('data-qa-main', '');
        var page = conversationPage();
        if (!page) { host.hidden = true; return; }
        placeHost(page);
        host.hidden = false;
      }
      function cell(row) {
        var el = document.createElement('div');
        el.className = 'qa-tab';
        el.setAttribute('data-tab', row.id);
        el.setAttribute('data-active', 'false');
        var main = document.createElement('button');
        main.type = 'button';
        main.className = 'qa-tab-main';
        main.setAttribute('role', 'tab');
        main.setAttribute('data-qa-action', 'open');
        var text = document.createElement('span');
        text.className = 'qa-text';
        var ws = document.createElement('span');
        ws.className = 'qa-ws';
        var t = document.createElement('span');
        t.className = 'qa-title';
        text.append(ws, t);
        main.append(text);
        var unreadDot = document.createElement('i');
        unreadDot.className = 'qa-unread-dot';
        unreadDot.setAttribute('aria-hidden', 'true');
        var close = document.createElement('button');
        close.type = 'button';
        close.className = 'qa-close';
        close.setAttribute('data-qa-action', 'close');
        close.innerHTML = closeIcon();
        var tailLeft = document.createElement('span');
        tailLeft.className = 'qa-tail qa-tail-left';
        tailLeft.setAttribute('aria-hidden', 'true');
        tailLeft.innerHTML = '<svg viewBox="0 0 16 16"><path class="qa-tail-fill" d="M16 0A16 16 0 0 1 0 16L16 16Z"/><path class="qa-tail-line" d="M16 0A16 16 0 0 1 0 16"/></svg>';
        var tailRight = document.createElement('span');
        tailRight.className = 'qa-tail qa-tail-right';
        tailRight.setAttribute('aria-hidden', 'true');
        tailRight.innerHTML = '<svg viewBox="0 0 16 16"><path class="qa-tail-fill" d="M0 0A16 16 0 0 0 16 16L0 16Z"/><path class="qa-tail-line" d="M0 0A16 16 0 0 0 16 16"/></svg>';
        el.append(main, unreadDot, close, tailLeft, tailRight);
        return { el: el, main: main, ws: ws, title: t, close: close };
      }
      function render() {
        // 渲染后同步右侧渐隐提示
        if (!host) return;
        var snap = ctrl.snapshot(), w = ctrl.words();
        var rows = snap.rows.map(function (row) {
          return { id: row.id, draft: row.draft, workspace: row.workspace, title: row.title, status: row.status, unread: row.status === 'unread' };
        });
        var globalView = globalPanelOpen();
        var active = stripActive(snap.active, globalView);
        var signature = JSON.stringify([snap.enabled, active, globalView, snap.notice, lang(), rows.map(function (r) { return [r.id, r.workspace, r.title, r.status]; })]);
        if (signature !== lastSignature) {
          lastSignature = signature;
          attr(host, 'aria-label', w.tabs);
          attr(listEl, 'aria-label', w.tabs);
          listEl.title = hintText(w);
          var keep = {};
          rows.forEach(function (r) { keep[r.id] = true; });
          cells.forEach(function (entry, id) {
            if (!keep[id]) { entry.el.remove(); cells.delete(id); }
          });
          var cursor = listEl.firstChild;
          rows.forEach(function (row) {
            var entry = cells.get(row.id);
            if (!entry) { entry = cell(row); cells.set(row.id, entry); }
            var isActive = row.id === active;
            attr(entry.el, 'data-active', isActive);
            attr(entry.el, 'data-id', row.id);
            entry.main.setAttribute('aria-selected', isActive ? 'true' : 'false');
            var stateWord = w[row.status] || row.status;
            var label = (row.workspace ? row.workspace + ' · ' : '') + row.title + ' — ' + stateWord;
            entry.main.setAttribute('aria-label', label);
            entry.main.title = label;
            if (entry.ws.textContent !== row.workspace) entry.ws.textContent = row.workspace;
            var hasWs = !!row.workspace;
            if (entry.ws.style.display !== (hasWs ? '' : 'none')) entry.ws.style.display = hasWs ? '' : 'none';
            if (entry.title.textContent !== row.title) entry.title.textContent = row.title;
            attr(entry.el, 'data-unread', row.unread);
            attr(entry.el, 'data-draft', row.draft);
            attr(entry.el, 'data-pending', row.status === 'answer' || row.status === 'approval' || row.status === 'plan');
            attr(entry.el, 'data-state', row.status);
            var stateColor = row.status === 'running' ? 'var(--qa-run)' : row.status === 'loading' ? 'var(--qa-ter)' : row.status === 'unread' ? 'var(--qa-done)' : row.status === 'answer' ? 'var(--qa-warn)' : row.status === 'approval' ? 'color-mix(in srgb,var(--qa-err) 45%,var(--qa-warn))' : row.status === 'plan' ? 'var(--qa-plan)' : 'transparent';
            entry.el.style.setProperty('--qa-state', stateColor);
            attr(entry.close, 'aria-label', w.close + ': ' + row.title);
            entry.close.title = w.close;
            if (entry.el !== cursor) listEl.insertBefore(entry.el, cursor);
            cursor = entry.el.nextSibling;
          });
          addButton.setAttribute('aria-label', w.add);
          addButton.title = w.add;
          var unreadCount = rows.filter(function (r) { return r.status === 'unread'; }).length;
          readAllButton.disabled = unreadCount === 0;
          readAllButton.setAttribute('aria-label', w.markRead);
          readAllButton.title = w.markRead + (unreadCount ? ' (' + unreadCount + ')' : '');

        }
        if (snap.active !== lastRevealed) { lastRevealed = snap.active; revealedFor = null; revealSeq += 1; revealPending = false; showComposer(); }
        // 重启/首次挂载时标签条往往还没布局完，scrollIntoView 会落空；这里持续重试到真正滚过去为止。
        if (lastRevealed !== null && revealedFor !== lastRevealed && !revealPending) { revealPending = true; revealSeq += 1; revealActive(0, revealSeq); }
        if (pendingCardPresent()) showComposer();
        updateOverflowHint();
      }
      // ---------- 会话快速切换器（⌘J） ----------
      function switcherWords() { return ctrl ? ctrl.words() : WORDS.en; }
      function switcherFmt(template, n) { return String(template || '').replace('{n}', String(n)); }
      function switcherSearchIcon() { return '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><circle cx="7" cy="7" r="4.6" stroke="currentColor" stroke-width="1.4"/><path d="M10.4 10.4L14 14" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/></svg>'; }
      function switcherEmptyIcon() { return '<svg viewBox="0 0 24 24" fill="none" aria-hidden="true"><circle cx="10.5" cy="10.5" r="6.5" stroke="currentColor" stroke-width="1.5"/><path d="M15.5 15.5L21 21" stroke="currentColor" stroke-width="1.5" stroke-linecap="round"/></svg>'; }
      function ensureSwitcher() {
        if (switcherEl) return;
        var w = switcherWords();
        switcherEl = document.createElement('div');
        switcherEl.className = 'qa-switcher';
        switcherEl.setAttribute('data-dsh-quick-action', 'switcher');
        switcherEl.setAttribute('data-open', 'false');
        switcherEl.hidden = true;
        var scrim = document.createElement('div');
        scrim.className = 'qa-switcher-scrim';
        scrim.setAttribute('aria-hidden', 'true');
        switcherPanel = document.createElement('div');
        switcherPanel.className = 'qa-switcher-panel';
        switcherPanel.setAttribute('role', 'dialog');
        switcherPanel.setAttribute('aria-modal', 'true');
        // 让宿主快捷键服务把切换器识别为 quick-action 自己的模态：openSwitcher 允许
        // 在其中派发（同一个开关键可关闭），其它命令由下方的 resolve 统一放行。
        switcherPanel.setAttribute('data-shortcut-modal', 'quick-action-switcher');
        switcherPanel.setAttribute('aria-label', w.switcherTitle);
        var search = document.createElement('div');
        search.className = 'qa-switcher-search';
        var icon = document.createElement('span');
        icon.innerHTML = switcherSearchIcon();
        icon.setAttribute('aria-hidden', 'true');
        switcherInput = document.createElement('input');
        switcherInput.className = 'qa-switcher-input';
        switcherInput.type = 'text';
        switcherInput.placeholder = w.switcherPlaceholder;
        switcherInput.setAttribute('role', 'combobox');
        switcherInput.setAttribute('aria-autocomplete', 'list');
        switcherInput.setAttribute('aria-expanded', 'true');
        switcherInput.setAttribute('aria-controls', 'qa-switcher-list');
        switcherInput.setAttribute('autocomplete', 'off');
        switcherInput.setAttribute('spellcheck', 'false');
        var kbd = document.createElement('kbd');
        kbd.className = 'qa-switcher-kbd';
        kbd.textContent = 'esc';
        search.append(icon, switcherInput, kbd);
        switcherBody = document.createElement('div');
        switcherBody.className = 'qa-switcher-body';
        switcherBody.id = 'qa-switcher-list';
        switcherBody.setAttribute('role', 'listbox');
        var foot = document.createElement('div');
        foot.className = 'qa-switcher-foot';
        var hint = document.createElement('span');
        hint.textContent = w.switcherHint;
        var spacer = document.createElement('span');
        spacer.className = 'qa-switcher-spacer';
        switcherCountEl = document.createElement('span');
        switcherCountEl.className = 'qa-switcher-total';
        foot.append(hint, spacer, switcherCountEl);
        switcherPanel.append(search, switcherBody, foot);
        switcherEl.append(scrim, switcherPanel);
        document.body.append(switcherEl);
        switcherEl.addEventListener('click', onSwitcherClick);
        switcherInput.addEventListener('input', onSwitcherInput);
        switcherInput.addEventListener('keydown', onSwitcherKey);
      }
      function appendSwitcherGroup(label, rows, prefix) {
        if (!rows || !rows.length) return;
        switcherBody.appendChild(buildSwitcherGroup(document, label, rows, prefix, switcherWords().switcherCurrent));
      }
      function switcherSignature(data) {
        function pack(rows) {
          return rows.map(function (r) { return [r.id, r.title, r.workspace, r.status, r.current ? 1 : 0]; });
        }
        return JSON.stringify([data.query, pack(data.pinned), pack(data.running), pack(data.opened), pack(data.recent)]);
      }
      function renderSwitcher(query, scrollSelected) {
        if (!switcherEl || !switcherBody || !ctrl) return;
        var w = switcherWords();
        var data = ctrl.switcherRows(query);
        var signature = switcherSignature(data);
        switcherRows = data.pinned.concat(data.running, data.opened, data.recent);
        if (!switcherRows.length) switcherIndex = -1;
        else if (switcherIndex < 0) switcherIndex = 0;
        else if (switcherIndex >= switcherRows.length) switcherIndex = switcherRows.length - 1;
        // refresh（会话状态/列表变化）会频繁触发；数据没变时不要重建列表，否则用户滚动位置会被重置。
        if (signature === lastSwitcherSignature && switcherBody.childElementCount > 0) {
          if (switcherCountEl) switcherCountEl.textContent = switcherFmt(data.query ? w.switcherResults : w.switcherTotal, data.total);
          applySwitcherSelection(!!scrollSelected);
          return;
        }
        var previousScroll = switcherBody.scrollTop;
        lastSwitcherSignature = signature;
        switcherBody.textContent = '';
        if (!switcherRows.length) {
          var empty = document.createElement('div');
          empty.className = 'qa-switcher-empty';
          var icon = document.createElement('span');
          icon.innerHTML = switcherEmptyIcon();
          icon.setAttribute('aria-hidden', 'true');
          var title = document.createElement('div');
          title.className = 'qa-switcher-empty-title';
          title.textContent = w.switcherEmpty;
          var hint = document.createElement('div');
          hint.className = 'qa-switcher-empty-hint';
          hint.textContent = w.switcherEmptyHint;
          empty.append(icon, title, hint);
          switcherBody.appendChild(empty);
        } else {
          appendSwitcherGroup(w.switcherPinned, data.pinned, 'pinned');
          appendSwitcherGroup(w.switcherRunning, data.running, 'running');
          appendSwitcherGroup(w.switcherOpened, data.opened, 'open');
          appendSwitcherGroup(w.switcherRecent, data.recent, 'recent');
        }
        if (previousScroll > 0) switcherBody.scrollTop = previousScroll;
        if (switcherCountEl) switcherCountEl.textContent = switcherFmt(data.query ? w.switcherResults : w.switcherTotal, data.total);
        applySwitcherSelection(!!scrollSelected);
      }
      function applySwitcherSelection(scroll) {
        if (!switcherBody) return;
        var nodes = switcherBody.querySelectorAll('.qa-switcher-row');
        for (var i = 0; i < nodes.length; i++) {
          var selected = i === switcherIndex;
          nodes[i].setAttribute('data-selected', selected ? 'true' : 'false');
          nodes[i].setAttribute('aria-selected', selected ? 'true' : 'false');
        }
        var current = nodes[switcherIndex];
        if (switcherInput) {
          if (current) switcherInput.setAttribute('aria-activedescendant', current.id);
          else switcherInput.removeAttribute('aria-activedescendant');
        }
        if (scroll && current && switcherBody.scrollHeight > switcherBody.clientHeight) {
          var top = current.offsetTop, bottom = top + current.offsetHeight;
          if (top < switcherBody.scrollTop) switcherBody.scrollTop = Math.max(0, top - 4);
          else if (bottom > switcherBody.scrollTop + switcherBody.clientHeight) switcherBody.scrollTop = bottom - switcherBody.clientHeight + 4;
        }
      }
      function moveSwitcher(delta) {
        if (!switcherRows.length) return;
        switcherIndex = (switcherIndex + delta + switcherRows.length) % switcherRows.length;
        applySwitcherSelection(true);
      }
      function activateSwitcher(id) {
        var target = id || (switcherRows[switcherIndex] && switcherRows[switcherIndex].id);
        if (!target) return;
        closeSwitcher(false);
        try { ctrl.open(target); } catch (_) {}
        refresh();
      }
      function openSwitcher() {
        if (!ctrl) return;
        ensureSwitcher();
        if (switcherOpen) { closeSwitcher(true); return; }
        if (switcherTimer) { clearTimeout(switcherTimer); switcherTimer = null; }
        switcherFocusBefore = document.activeElement;
        switcherOpen = true;
        switcherIndex = 0;
        // 宿主快捷键服务缓存 [role=dialog][aria-modal=true] 列表，且不观察 hidden 属性；
        // 开关 aria-modal 让它能感知切换器打开/关闭，否则关闭后仍被当成模态而挡掉全部快捷键。
        if (switcherPanel) switcherPanel.setAttribute('aria-modal', 'true');
        switcherEl.hidden = false;
        switcherEl.removeAttribute('data-closing');
        switcherEl.setAttribute('data-open', 'false');
        try { document.documentElement.setAttribute('data-qa-switcher', ''); } catch (_) {}
        switcherInput.value = '';
        lastSwitcherSignature = '';
        switcherBody.scrollTop = 0;
        renderSwitcher('');
        var raf = window.requestAnimationFrame || function (fn) { return setTimeout(fn, 16); };
        raf(function () {
          if (!switcherOpen || !switcherEl) return;
          switcherEl.setAttribute('data-open', 'true');
          try { switcherInput.focus(); switcherInput.select(); } catch (_) {}
        });
      }
      function closeSwitcher(restoreFocus) {
        if (!switcherOpen || !switcherEl) return;
        switcherOpen = false;
        switcherEl.setAttribute('data-open', 'false');
        switcherEl.setAttribute('data-closing', 'true');
        if (switcherTimer) clearTimeout(switcherTimer);
        switcherTimer = setTimeout(function () {
          switcherTimer = null;
          if (!switcherEl) return;
          if (switcherPanel) switcherPanel.setAttribute('aria-modal', 'false');
          switcherEl.hidden = true;
          switcherEl.removeAttribute('data-closing');
          try { document.documentElement.removeAttribute('data-qa-switcher'); } catch (_) {}
          if (restoreFocus && switcherFocusBefore && switcherFocusBefore.isConnected && typeof switcherFocusBefore.focus === 'function') {
            try { switcherFocusBefore.focus(); } catch (_) {}
          }
          switcherFocusBefore = null;
        }, 150);
      }
      function toggleSwitcher() {
        if (switcherOpen) closeSwitcher(true);
        else openSwitcher();
      }
      function onSwitcherClick(event) {
        var target = event.target;
        if (!target) return;
        var row = target.closest ? target.closest('.qa-switcher-row') : null;
        if (row) { event.preventDefault(); activateSwitcher(row.getAttribute('data-id')); return; }
        if (target.closest && target.closest('.qa-switcher-kbd')) { event.preventDefault(); closeSwitcher(true); return; }
        if (target === switcherEl || (target.classList && target.classList.contains('qa-switcher-scrim'))) closeSwitcher(true);
      }
      function onSwitcherInput() { if (switcherOpen) renderSwitcher(switcherInput.value, true); }
      function onSwitcherKey(event) {
        if (event.isComposing || event.keyCode === 229) return;
        if (event.key === 'ArrowDown') { event.preventDefault(); event.stopPropagation(); moveSwitcher(1); return; }
        if (event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); moveSwitcher(-1); return; }
        if (event.key === 'Enter') { event.preventDefault(); event.stopPropagation(); activateSwitcher(); return; }
        if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); closeSwitcher(true); return; }
        if (event.key === 'Tab') { event.preventDefault(); event.stopPropagation(); }
      }
      // 把当前活动标签滚进视野：刚挂载时 host 可能隐藏或宽度为 0，逐帧重试（带序号防止旧任务反复跑）。
      // 直接量 chip 与 .qa-list 的位置再改 scrollLeft，比 scrollIntoView 更可控（不会被页面其它滚动容器影响）。
      function revealActive(attempt, seq) {
        if (seq !== revealSeq) return;
        if (!host || host.hidden || lastRevealed === null) { revealPending = false; return; }
        var el = null;
        try { el = listEl ? listEl.querySelector('.qa-tab[data-active=true]') : null; } catch (_) {}
        if (!el) { var entry = cells.get(lastRevealed); el = entry && entry.el; }
        var ready = !!(el && el.isConnected && listEl && listEl.clientWidth > 0);
        if (ready) {
          var delta = scrollAdjust(el.getBoundingClientRect(), listEl.getBoundingClientRect(), 8);
          if (delta) listEl.scrollLeft += delta;
          revealedFor = lastRevealed;
          revealPending = false;
          return;
        }
        if (attempt >= 20) { revealPending = false; return; }
        var next = typeof requestAnimationFrame === 'function' ? requestAnimationFrame : function (fn) { return setTimeout(fn, 16); };
        next(function () { revealActive(attempt + 1, seq); });
      }
      // 审批 / 回答 / 计划待审卡片在 seat 内部，永不隐藏（并主动还原已隐藏的输入框）。
      function pendingCardPresent() {
        if (hasPendingCard(composerSeat)) return true;
        try { return !!(ctrl && typeof ctrl.activePending === 'function' && ctrl.activePending()); } catch (_) { return false; }
      }
      // 侧栏打开的全局视图/配置在主面板上带 [data-global-panel]；conversation 面板没有该属性。
      function globalPanelOpen() {
        var slot = document.querySelector('#root [data-slot="main"]');
        if (!slot) return false;
        var panel = typeof slot.closest === 'function' ? slot.closest('[data-global-panel]') : null;
        return !!panel;
      }
      // 焦点/最近一次点击是否在「会话区」：主面板内的 conversation 或标签条；
      // 左侧栏、右侧栏、全局视图/配置、模态框都不算（⌘W 之类只在会话区生效）。
      function regionIsSession(node) {
        if (!node || !node.closest) return sessionFocus;
        if (node === document.body || node === document.documentElement) return sessionFocus;
        var inModal = !!node.closest('[role="dialog"],[aria-modal="true"],dialog[open]');
        var inHost = !!(host && host.contains(node));
        var main = null;
        try { main = document.querySelector('#root [data-slot="main"]'); } catch (_) {}
        return sessionRegionFor({
          modal: inModal,
          host: inHost,
          hasMain: !!main,
          inMain: !!(main && main.contains(node)),
          globalPanel: main ? globalPanelOpen() : false
        });
      }
      function sessionNow(target) {
        if (target && target.closest) return regionIsSession(target);
        return sessionFocus;
      }
      function trackSessionFocus(event) { sessionFocus = regionIsSession(event.target); }
      function headerHidden() { try { return localStorage.getItem(HIDEHEADER_KEY) === '1'; } catch (_) { return false; } }
      function conversationHeader() {
        var main = document.querySelector('#root [data-slot="main"]');
        if (!main) return null;
        var chat = main.querySelector('[data-conversation-region="chat"]');
        var header = conversationHeaderFor(chat);
        return header && main.contains(header) ? header : null;
      }
      function applyHeaderVisibility() {
        var header = conversationHeader();
        if (!header) return;
        if (headerHidden()) header.setAttribute('data-qa-header-hidden', '');
        else header.removeAttribute('data-qa-header-hidden');
      }
      function syncHeaderFlag() {
        var hidden = headerHidden();
        try {
          if (hidden) document.documentElement.setAttribute('data-qa-hide-header', '');
          else document.documentElement.removeAttribute('data-qa-hide-header');
        } catch (_) {}
        applyHeaderVisibility();
      }
      var headerAnimSeq = 0, headerAnimTimer = null;
      function clearHeaderInline(header) {
        if (!header || !header.style) return;
        ['height', 'minHeight', 'paddingTop', 'paddingBottom', 'borderBottomWidth', 'overflow', 'opacity', 'transition', 'boxSizing'].forEach(function (key) {
          header.style[key] = '';
        });
      }
      function setHeaderInstant(hidden) {
        var header = conversationHeader();
        try {
          if (hidden) document.documentElement.setAttribute('data-qa-hide-header', '');
          else document.documentElement.removeAttribute('data-qa-hide-header');
        } catch (_) {}
        if (header) {
          if (hidden) header.setAttribute('data-qa-header-hidden', '');
          else header.removeAttribute('data-qa-header-hidden');
          clearHeaderInline(header);
        }
      }
      // 展开/收起：先无过渡设定起始态并强制 reflow，再加过渡，避免从 display:none 恢复时数值跳变
      function toggleHeader() {
        var next = !headerHidden();
        try { localStorage.setItem(HIDEHEADER_KEY, next ? '1' : '0'); } catch (_) {}
        var header = conversationHeader();
        if (!header) { setHeaderInstant(next); return; }
        var seq = ++headerAnimSeq;
        if (headerAnimTimer !== null) { clearTimeout(headerAnimTimer); headerAnimTimer = null; }
        try { document.documentElement.removeAttribute('data-qa-hide-header'); } catch (_) {}
        header.removeAttribute('data-qa-header-hidden');
        clearHeaderInline(header);
        var style = getComputedStyle(header);
        var full = header.offsetHeight || header.scrollHeight;
        var padTop = style.paddingTop, padBottom = style.paddingBottom, borderBottom = style.borderBottomWidth;
        var easing = 'height .24s cubic-bezier(.2,.8,.2,1), padding-top .24s cubic-bezier(.2,.8,.2,1), padding-bottom .24s cubic-bezier(.2,.8,.2,1), border-bottom-width .24s ease, opacity .2s ease-out';
        header.style.boxSizing = 'border-box';
        header.style.overflow = 'hidden';
        header.style.minHeight = '0px';
        header.style.transition = 'none';
        if (next) {
          header.style.height = full + 'px';
          header.style.paddingTop = padTop;
          header.style.paddingBottom = padBottom;
          header.style.borderBottomWidth = borderBottom;
          header.style.opacity = '1';
        } else {
          header.style.height = '0px';
          header.style.paddingTop = '0px';
          header.style.paddingBottom = '0px';
          header.style.borderBottomWidth = '0px';
          header.style.opacity = '0';
        }
        void header.offsetHeight; // 强制 reflow，让起始态生效
        header.style.transition = easing;
        requestAnimationFrame(function () {
          if (seq !== headerAnimSeq) return;
          if (next) {
            header.style.height = '0px';
            header.style.paddingTop = '0px';
            header.style.paddingBottom = '0px';
            header.style.borderBottomWidth = '0px';
            header.style.opacity = '0';
          } else {
            header.style.height = full + 'px';
            header.style.paddingTop = padTop;
            header.style.paddingBottom = padBottom;
            header.style.borderBottomWidth = borderBottom;
            header.style.opacity = '1';
          }
        });
        headerAnimTimer = setTimeout(function () {
          headerAnimTimer = null;
          if (seq !== headerAnimSeq) return;
          if (next) setHeaderInstant(true);
          else clearHeaderInline(header);
        }, 280);
      }
      // 保持唤醒：Screen Wake Lock（不写系统配置；DSH 关闭/窗口隐藏自动释放）
      var wake = { on: false, wanted: false, sentinel: null, subs: new Set(), error: '' };
      function wakeSupported() { try { return !!(navigator.wakeLock && typeof navigator.wakeLock.request === 'function'); } catch (_) { return false; } }
      function wakeNotify() {
        wake.subs.forEach(function (fn) { try { fn(); } catch (_) {} });
        if (wakeButtonEl) {
          var label = wakeLabel();
          attr(wakeButtonEl, 'data-on', String(wake.on));
          attr(wakeButtonEl, 'data-unsupported', String(!wakeSupported()));
          attr(wakeButtonEl, 'aria-pressed', String(wake.on));
          attr(wakeButtonEl, 'aria-label', label);
          if (wakeButtonEl.title !== label) wakeButtonEl.title = label;
        }
      }
      function wakeRelease() {
        var sentinel = wake.sentinel;
        wake.sentinel = null;
        wake.on = false;
        if (sentinel) { try { sentinel.release(); } catch (_) {} }
        wakeNotify();
      }
      function wakeEnable() {
        if (!wakeSupported()) { wake.error = 'unsupported'; wake.wanted = false; wakeNotify(); return false; }
        wake.wanted = true;
        try {
          navigator.wakeLock.request('screen').then(function (sentinel) {
            if (!wake.wanted) { try { sentinel.release(); } catch (_) {} return; }
            wake.sentinel = sentinel;
            wake.on = true;
            wake.error = '';
            try {
              sentinel.addEventListener('release', function () {
                if (wake.sentinel === sentinel) { wake.sentinel = null; wake.on = false; wakeNotify(); }
              });
            } catch (_) {}
            wakeNotify();
          }, function (err) { wake.on = false; wake.sentinel = null; wake.error = String((err && err.message) || err); wakeNotify(); });
        } catch (err) { wake.error = String(err); wake.on = false; wake.wanted = false; wakeNotify(); return false; }
        return true;
      }
      function wakeDisable() { wake.wanted = false; wakeRelease(); }
      function wakeToggle() {
        if (wake.on || wake.wanted) wakeDisable();
        else if (!wakeEnable()) return false;
        return true;
      }
      function wakeLabel() {
        var w = ctrl ? ctrl.words() : WORDS.zh;
        if (!wakeSupported()) return w.awakeUnsupported;
        return (wake.on || wake.wanted) ? w.awakeOn : w.awakeOff;
      }
      // 左下角「工作区」标题行右侧的注意力入口：数量 = 需要处理（审批/回答/评审/未读）的会话数
      var attentionBtn = null;
      function attentionSummary() {
        var out = { approval: 0, answer: 0, plan: 0, unread: 0, total: 0 };
        if (!ctrl) return out;
        var list = ctx.sessions.list.getSnapshot();
        var archivedIds = ctx.workspaces.list.getSnapshot().archivedSessionIds || [];
        var byId = list.byId || {};
        Object.keys(byId).forEach(function (id) {
          var row = byId[id];
          if (!row || row.blank || row.origin === 'subagent' || archivedIds.indexOf(id) >= 0) return;
          var st = ctrl.status(id);
          var key = st === 'approval' ? 'approval' : st === 'plan' ? 'plan' : st === 'answer' ? 'answer' : st === 'unread' ? 'unread' : null;
          if (key) { out[key] += 1; out.total += 1; }
        });
        return out;
      }
      function ensureAttentionButton() {
        var ctx = headerContext();
        var header = ctx.header, actions = ctx.actions, wide = ctx.wide;
        var summary = attentionSummary();
        if (!header || !actions || !wide) {
          if (attentionBtn) { attentionBtn.remove(); attentionBtn = null; }
          return;
        }
        if (!attentionBtn) {
          attentionBtn = document.createElement('button');
          attentionBtn.type = 'button';
          var sample = actions.querySelector('button');
          attentionBtn.className = (sample && sample.className ? sample.className + ' ' : '') + 'qa-attn';
          attentionBtn.innerHTML = '<svg viewBox="0 0 16 16" fill="none" aria-hidden="true"><path d="M8 2.1a3.5 3.5 0 0 0-3.5 3.5c0 3-1 3.7-1.7 4.3h10.4c-.7-.6-1.7-1.3-1.7-4.3A3.5 3.5 0 0 0 8 2.1Z" stroke="currentColor" stroke-width="1.3" stroke-linejoin="round"/><path d="M6.6 12.3a1.6 1.6 0 0 0 2.8 0" stroke="currentColor" stroke-width="1.3" stroke-linecap="round"/></svg><i class="qa-attn-dot" aria-hidden="true"></i>';
          attentionBtn.addEventListener('click', function (event) {
            event.preventDefault();
            event.stopPropagation();
            if (event.detail > 0) { try { attentionBtn.blur(); } catch (_) {} }
            if (ctrl) { ctrl.focusAttention(); schedule(); }
          });
        }
        // header 图标可能比我们晚挂载：每次 refresh 都尝试对齐宿主的 iconButton class
        var sampleBtn = actions.querySelector('button');
        if (sampleBtn && sampleBtn.className) {
          var hostClass = sampleBtn.className;
          if (attentionBtn.className.indexOf(hostClass) < 0) {
            var inSearch = attentionBtn.classList.contains('qa-in-search') ? ' qa-in-search' : '';
            attentionBtn.className = hostClass + ' qa-attn' + inSearch;
          }
        }
        scopeWsHeaderStacking(header);
        var dot = attentionBtn.querySelector('.qa-attn-dot');
        if (dot) dot.style.display = summary.total > 0 ? '' : 'none';
        var parts = [];
        if (summary.approval) parts.push('审批 ' + summary.approval);
        if (summary.answer) parts.push('回答 ' + summary.answer);
        if (summary.plan) parts.push('评审 ' + summary.plan);
        if (summary.unread) parts.push('未读 ' + summary.unread);
        var label = summary.total > 0 ? summary.total + ' 个会话需要处理（' + parts.join(' · ') + '）' : '没有需要处理的会话';
        if (attentionBtn.title !== label) { attentionBtn.title = label; attentionBtn.setAttribute('aria-label', label); }
      }
      // 跟在侧栏底部「头像/设置」那颗按钮后面（与 dsh-mobile-plugin 同一套做法）；
      // 侧栏收窄到放不下时退回 footer.action 那一行。
      function ensureAwakeButton() {
        var outlet = document.querySelector('[data-slot="settings.launcher"]');
        var row = outlet && outlet.parentElement;
        var inSeat = !!(outlet && outlet.closest && outlet.closest('[data-slot="sidebar.settings"]'));
        if (!wakeButtonEl) {
          wakeButtonEl = document.createElement('button');
          wakeButtonEl.type = 'button';
          wakeButtonEl.className = 'qa-awake';
          wakeButtonEl.innerHTML = '<span>' + AWAKE_ICON + '</span>';
          wakeButtonEl.addEventListener('click', function (event) { event.preventDefault(); event.stopPropagation(); wakeToggle(); });
        }
        var target = row;
        if (!row || row.clientWidth < 120 || !inSeat) {
          var actionAnchor = document.querySelector('[data-slot="sidebar.footer.action"]');
          target = actionAnchor && actionAnchor.parentElement;
        }
        if (!target) return;
        if (wakeButtonEl.parentElement !== target) {
          if (row === target && outlet) target.insertBefore(wakeButtonEl, outlet.nextSibling);
          else target.append(wakeButtonEl);
        }
        var label = wakeLabel();
        attr(wakeButtonEl, 'data-on', String(wake.on));
        attr(wakeButtonEl, 'data-unsupported', String(!wakeSupported()));
        attr(wakeButtonEl, 'aria-pressed', String(wake.on));
        attr(wakeButtonEl, 'aria-label', label);
        wakeButtonEl.title = label;
      }
      function onVisibilityWake() {
        if (document.visibilityState === 'visible' && wake.wanted && !wake.on) wakeEnable();
      }
      function composerIsEmpty() {
        if (!composerFieldEl) return true;
        if (composerFieldEl.isContentEditable) return !String(composerFieldEl.textContent || '').replace(/[\u200b\u00a0\s]/g, '');
        return !String(composerFieldEl.value || '').trim();
      }
      function composerHidden(value) {
        if (!composerSeat) return;
        var current = composerSeat.getAttribute('data-qa-composer') === 'hidden';
        if (current === value) return;
        if (value) composerSeat.setAttribute('data-qa-composer', 'hidden');
        else composerSeat.removeAttribute('data-qa-composer');
      }
      function showComposer() {
        if (composerShowTimer !== null) { clearTimeout(composerShowTimer); composerShowTimer = null; }
        composerHidden(false);
      }
      function measureComposer() {
        if (!composerScroll) return;
        composerScrollH = composerScroll.scrollHeight;
        composerClientH = composerScroll.clientHeight;
        composerTop = composerScroll.scrollTop;
      }
      function scheduleComposerCheck() {
        if (composerRaf) return;
        composerRaf = requestAnimationFrame(function () { composerRaf = 0; checkComposerScroll(); });
      }
      function checkComposerScroll() {
        if (!composerScroll || !composerSeat) return;
        if (pendingCardPresent()) { composerTop = composerScroll.scrollTop; showComposer(); return; }
        var top = composerScroll.scrollTop;
        var distance = composerScrollH - top - composerClientH;
        var scrollingUp = top < composerTop - 2;
        composerTop = top;
        if (distance < 56) {
          if (composerShowTimer === null && composerSeat.getAttribute('data-qa-composer') === 'hidden') {
            composerShowTimer = setTimeout(function () {
              composerShowTimer = null;
              var settle = composerScrollH - composerScroll.scrollTop - composerClientH;
              if (settle < 72) composerHidden(false);
            }, 120);
          }
          return;
        }
        if (composerShowTimer !== null) { clearTimeout(composerShowTimer); composerShowTimer = null; }
        if (scrollingUp && readModeEnabled() && distance > 88 && composerIsEmpty() && !composerSeat.contains(document.activeElement) && !pendingCardPresent()) composerHidden(true);
      }
      function bindComposer() {
        var seat = document.querySelector('#root [data-composer-seat]');
        if (!seat) { composerSeat = null; composerScroll = null; composerBound = false; composerFieldEl = null; return; }
        if (seat === composerSeat && composerBound) return;
        if (composerScroll) composerScroll.removeEventListener('scroll', scheduleComposerCheck);
        if (composerShowTimer !== null) { clearTimeout(composerShowTimer); composerShowTimer = null; }
        if (composerRaf) { cancelAnimationFrame(composerRaf); composerRaf = 0; }
        window.removeEventListener('beforeunload', markCleanExit);
        window.removeEventListener('pagehide', markCleanExit);
        composerSeat = seat;
        composerFieldEl = seat.querySelector('textarea, [contenteditable="true"], [role="textbox"]');
        composerScroll = seat.closest('[data-conversation-scroll]');
        if (composerScroll) {
          composerScroll.addEventListener('scroll', scheduleComposerCheck, { passive: true });
          measureComposer();
        }
        seat.addEventListener('focusin', showComposer);
        seat.addEventListener('pointerdown', showComposer);
        seat.addEventListener('input', showComposer);
        composerBound = true;
        composerHidden(false);
      }
      function toggleReadMode() {
        var next = !readModeEnabled();
        crashSuppressed = false; // 用户手动操作即视为本次允许，覆盖崩溃压制
        setReadMode(next);
        if (!next) composerHidden(false);
      }
      // dsh-remote 的 IDE / 会话模式切换按钮由它自己渲染，这里只点它的稳定 DOM 标记：
      // 开着 IDE 时点「返回普通模式」，否则点会话头部的「IDE 模式」；没有按钮就什么都不做。
      function toggleRemoteIde() {
        var button = ideToggleTarget(document);
        if (!button) return false;
        button.click();
        return true;
      }
      function composerTarget() {
        var root = document.querySelector('#root') || document;
        var seat = root.querySelector('[data-composer-seat]');
        var region = root.querySelector('[data-conversation-region="composer"]');
        var scope = seat || region || root;
        return scope.querySelector('textarea, [contenteditable="true"], [role="textbox"], input[type="text"]');
      }
      function focusComposer() {
        showComposer();
        var el = composerTarget();
        if (!el) return false;
        try { el.focus({ preventScroll: false }); } catch (_) { try { el.focus(); } catch (__) { return false; } }
        try {
          if (el.isContentEditable) {
            var selection = window.getSelection();
            var range = document.createRange();
            range.selectNodeContents(el);
            range.collapse(false);
            selection.removeAllRanges();
            selection.addRange(range);
          } else if (typeof el.setSelectionRange === 'function' && typeof el.value === 'string') {
            el.setSelectionRange(el.value.length, el.value.length);
          }
        } catch (_) {}
        return true;
      }
      function tabUnder(target) {
        if (!target || !target.closest) return null;
        if (target.closest('.qa-close')) return null;
        var el = target.closest('.qa-tab');
        if (!el || el.parentElement !== listEl) return null;
        if (el.getAttribute('data-draft') === 'true') return null;
        return el;
      }
      function listTabs() {
        var out = [];
        for (var i = 0; i < listEl.children.length; i++) {
          var n = listEl.children[i];
          if (n.classList && n.classList.contains('qa-tab')) out.push(n);
        }
        return out;
      }
      function measureDragTabs() {
        var rect = listEl.getBoundingClientRect(), scroll = listEl.scrollLeft;
        return listTabs().map(function (el) {
          var r = el.getBoundingClientRect();
          var left = r.left - rect.left + scroll;
          return {
            el: el,
            id: el.getAttribute('data-id'),
            draft: el.getAttribute('data-draft') === 'true',
            width: r.width,
            center: left + r.width / 2
          };
        });
      }
      function clearDragVisual() {
        if (drag && drag.el) drag.el.removeAttribute('data-dragging');
        if (listEl) listEl.removeAttribute('data-qa-dragging');
        if (listEl) listTabs().forEach(function (el) { el.style.transform = ''; });
        if (dragRaf) { cancelAnimationFrame(dragRaf); dragRaf = 0; }
      }
      // 关键：拖动中不改 DOM 顺序，只做 transform —— 被拖的跟着指针走，其它 chip 平滑让位。
      function updateDragLayout(clientX) {
        if (!drag || !drag.active || !listEl) return;
        drag.pointerX = clientX;
        var rect = listEl.getBoundingClientRect(), scroll = listEl.scrollLeft;
        var pointer = clientX - rect.left + scroll;
        var reals = drag.tabs.filter(function (t) { return !t.draft; });
        var draggedIdx = -1, i;
        for (i = 0; i < reals.length; i++) if (reals[i].el === drag.el) { draggedIdx = i; break; }
        if (draggedIdx < 0) return;
        var others = reals.filter(function (t) { return t.el !== drag.el; });
        var target = 0;
        for (i = 0; i < others.length; i++) if (pointer > others[i].center) target++;
        var shift = drag.draggedWidth + 6;
        for (i = 0; i < others.length; i++) {
          var original = reals.indexOf(others[i]);
          var total = (i >= target ? shift : 0) - (original > draggedIdx ? shift : 0);
          others[i].el.style.transform = total ? 'translateX(' + total + 'px)' : '';
        }
        var draft = null;
        for (i = 0; i < drag.tabs.length; i++) if (drag.tabs[i].draft) { draft = drag.tabs[i]; break; }
        if (draft) draft.el.style.transform = target >= others.length ? 'translateX(' + shift + 'px)' : '';
        var dx = clientX - drag.x0 + (scroll - drag.startScroll);
        drag.el.style.transform = 'translateX(' + dx + 'px)';
        drag.target = target;
      }
      function dragAutoScroll() {
        dragRaf = 0;
        if (!drag || !drag.active || !listEl) return;
        var rect = listEl.getBoundingClientRect();
        var step = drag.pointerX < rect.left + 44 ? -14 : drag.pointerX > rect.right - 44 ? 14 : 0;
        if (step) {
          listEl.scrollLeft += step;
          updateDragLayout(drag.pointerX);
        }
        dragRaf = requestAnimationFrame(dragAutoScroll);
      }
      function beginDrag(event) {
        drag.active = true;
        drag.startScroll = listEl.scrollLeft;
        drag.tabs = measureDragTabs();
        var self = null;
        for (var i = 0; i < drag.tabs.length; i++) if (drag.tabs[i].el === drag.el) self = drag.tabs[i];
        drag.draggedWidth = self ? self.width : 0;
        drag.target = 0;
        attr(drag.el, 'data-dragging', 'true');
        attr(listEl, 'data-qa-dragging', 'true');
        drag.el.style.transition = 'none';
        try { drag.el.setPointerCapture(drag.pointerId); } catch (_) {}
        updateDragLayout(event.clientX);
        if (!dragRaf) dragRaf = requestAnimationFrame(dragAutoScroll);
      }
      function onPointerDown(event) {
        if (event.button !== 0) return;
        if (event.pointerType && event.pointerType !== 'mouse') return;
        var el = tabUnder(event.target);
        if (!el) return;
        drag = { el: el, x0: event.clientX, y0: event.clientY, active: false, cancelled: false, pointerId: event.pointerId, pointerX: event.clientX, tabIndex: -1 };
      }
      function onPointerMove(event) {
        if (!drag || event.pointerId !== drag.pointerId) return;
        var dx = event.clientX - drag.x0, dy = event.clientY - drag.y0;
        if (!drag.active) {
          if (Math.abs(dy) > 10) { drag = null; return; }
          if (Math.abs(dx) < 6) return;
          beginDrag(event);
          if (event.cancelable) event.preventDefault();
          return;
        }
        if (event.cancelable) event.preventDefault();
        updateDragLayout(event.clientX);
      }
      function computeDragOrder() {
        if (!drag || !drag.active) return null;
        var reals = drag.tabs.filter(function (t) { return !t.draft; });
        var dragged = null, others = [];
        for (var i = 0; i < reals.length; i++) { if (reals[i].el === drag.el) dragged = reals[i]; else others.push(reals[i]); }
        if (!dragged) return null;
        var order = [], target = drag.target;
        for (var j = 0; j < others.length; j++) { if (j === target) order.push(dragged.id); order.push(others[j].id); }
        if (target >= others.length) order.push(dragged.id);
        return order;
      }
      function endDrag(event) {
        if (!drag) return;
        if (event && event.pointerId !== undefined && event.pointerId !== drag.pointerId) return;
        var active = drag.active, cancelled = drag.cancelled, el = drag.el, pointerId = drag.pointerId;
        var order = cancelled ? null : computeDragOrder();
        try { if (el.hasPointerCapture && el.hasPointerCapture(pointerId)) el.releasePointerCapture(pointerId); } catch (_) {}
        listTabs().forEach(function (node) { node.style.transition = 'none'; });
        clearDragVisual();
        drag = null;
        if (!active) return;
        suppressClickUntil = Date.now() + 350;
        if (order) { if (ctrl.reorder(order)) refresh(); }
        requestAnimationFrame(function () { listTabs().forEach(function (node) { node.style.transition = ''; }); });
        if (cancelled) lastSignature = '';
      }
      function onDragKey(event) {
        if (!drag || !drag.active || event.key !== 'Escape') return;
        drag.cancelled = true;
        event.preventDefault();
        event.stopPropagation();
        endDrag();
      }
      function onClick(event) {
        if (Date.now() < suppressClickUntil) { event.preventDefault(); event.stopPropagation(); return; }
        var target = event.target && event.target.closest ? event.target.closest('[data-qa-action]') : null;
        if (!target) return;
        var action = target.getAttribute('data-qa-action');
        var tabEl = target.closest('[data-tab]');
        var id = tabEl ? tabEl.getAttribute('data-tab') : null;
        if (action === 'open' && id) ctrl.open(id);
        else if (action === 'close' && id) { event.stopPropagation(); ctrl.close(id); }
        else if (action === 'add') ctrl.newSession();
        else if (action === 'read-all') ctrl.markAllRead();
        else return;
        refresh();
      }
      function onKeydown(event) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
        var key = event.key;
        var inStrip = host && host.contains(event.target);
        if (inStrip && (key === 'ArrowLeft' || key === 'ArrowRight') && !event.altKey && !event.metaKey && !event.ctrlKey) {
          event.preventDefault();
          event.stopPropagation();
          ctrl.switchBy(key === 'ArrowRight' ? 1 : -1);
          refresh();
        }
      }
      function catalogRow(id) {
        try {
          var svc = (shortcutScope && shortcutScope.shortcuts) || ctx.shortcuts;
          var snap = svc && svc.catalog ? svc.catalog.getSnapshot() : null;
          if (Array.isArray(snap)) {
            for (var i = 0; i < snap.length; i++) if (snap[i] && snap[i].id === id) return snap[i];
          }
        } catch (_) {}
        return null;
      }
      var permissionRemote = null, permissionCatalog = null, permissionCatalogRequest = null;
      var permissionBusy = false, permissionLastAt = 0;
      function permissionSession() {
        var snap = ctrl && typeof ctrl.snapshot === 'function' ? ctrl.snapshot() : null;
        var id = snap && snap.active;
        if (!id) return null;
        try {
          var binding = ctx.sessions && typeof ctx.sessions.binding === 'function' ? ctx.sessions.binding(id) : null;
          return binding && binding.session ? binding.session : null;
        } catch (_) { return null; }
      }
      function permissionCurrent(session) {
        try {
          var face = session && session.projections && typeof session.projections.faceOf === 'function'
            ? session.projections.faceOf('permissions') : null;
          var value = face && typeof face.getSnapshot === 'function' ? face.getSnapshot() : null;
          return value && typeof value.currentValue === 'string' ? value.currentValue : null;
        } catch (_) { return null; }
      }
      function permissionValuesFromHost() {
        if (permissionCatalog) return Promise.resolve(permissionPresetValues(permissionCatalog));
        if (!permissionRemote) return Promise.resolve([]);
        if (!permissionCatalogRequest) {
          try {
            permissionCatalogRequest = Promise.resolve(permissionRemote.remote.permissionPresets.catalog())
              .then(function (result) {
                if (result && result.ok && result.value) {
                  permissionCatalog = result.value;
                  return permissionPresetValues(result.value);
                }
                return [];
              })
              .catch(function () { return []; })
              .then(function (values) {
                permissionCatalogRequest = null;
                return values;
              });
          } catch (_) {
            permissionCatalogRequest = null;
            return Promise.resolve([]);
          }
        }
        return permissionCatalogRequest;
      }
      // 循环切换：目录读不到时退回宿主默认的三档；读取/提交期间忽略连按，避免一次按键切多档。
      function cyclePermission() {
        var now = Date.now();
        if (permissionBusy || now - permissionLastAt < 320) return false;
        var session = permissionSession();
        if (!session) return false;
        var current = permissionCurrent(session);
        permissionBusy = true;
        permissionLastAt = now;
        var safety = setTimeout(function () { permissionBusy = false; }, 5000);
        function finish() { clearTimeout(safety); permissionBusy = false; }
        function run(values) {
          var list = values && values.length ? values : FALLBACK_PERMISSION_PRESETS;
          var next = nextPermissionPreset(list, current);
          if (!next || next === current) { finish(); return; }
          try {
            Promise.resolve(session.command('/permission ' + next)).then(function (result) {
              if (!result || result.ok !== true || !result.value || result.value.matched !== true) {
                try { console.warn('[dsh-quick-action] permission switch failed', result); } catch (_) {}
              }
            }).catch(function (error) {
              try { console.warn('[dsh-quick-action] permission switch failed', error); } catch (_) {}
            }).then(finish, finish);
          } catch (_) {
            finish();
          }
        }
        permissionValuesFromHost().then(run, function () { run([]); });
        return true;
      }
      function fallbackBinding(slot) {
        var id = shortcutIds[slot];
        var row = id ? catalogRow(id) : null;
        if (slot === 'permission') return permissionBindingFor(row, LOCAL_PERMISSION_BINDING);
        return fallbackBindingFor(row, shortcutDeclared[slot]);
      }
      // tooltip 里的快捷键一律从「当前配置」生成：改键后立即跟着变，未绑定就不显示。
      function hintText(w) {
        var mac = isMacPlatform(), parts = [];
        var switcherKey = keyLabel(fallbackBinding('switcher'), mac);
        if (switcherKey) parts.push(switcherKey + ' ' + w.hintSwitcher);
        var prev = keyLabel(fallbackBinding('prevSession'), mac);
        var next = keyLabel(fallbackBinding('nextSession'), mac);
        var pair = [prev, next].filter(Boolean);
        if (pair.length) parts.push(pair.join(' / ') + ' ' + w.hintSwitch);
        var first = fallbackBinding('tab1'), last = fallbackBinding('tab9');
        var firstKey = keyLabel(first, mac), lastKey = keyLabel(last, mac);
        var sameMods = first && last && String((first.modifiers || []).slice().sort()) === String((last.modifiers || []).slice().sort());
        if (firstKey && lastKey && sameMods && first.code === 'Digit1' && last.code === 'Digit9') {
          var prefix = firstKey.slice(0, firstKey.length - 1);
          parts.push((mac ? prefix + '1–' + prefix + '9' : prefix + '1–9') + ' ' + w.hintTabs);
        } else if (firstKey || lastKey) {
          parts.push([firstKey, lastKey].filter(Boolean).join(' / ') + ' ' + w.hintTabs);
        }
        var focus = keyLabel(fallbackBinding('focus'), mac);
        if (focus) parts.push(focus + ' ' + w.hintFocus);
        var attention = keyLabel(fallbackBinding('next'), mac);
        if (attention) parts.push(attention + ' ' + w.hintNext);
        var permissionKey = keyLabel(fallbackBinding('permission'), mac);
        if (permissionKey) parts.push(permissionKey + ' ' + w.hintPermission);
        var close = keyLabel(fallbackBinding('close'), mac);
        if (close) parts.push(close + ' ' + w.hintClose);
        var headerKey = keyLabel(fallbackBinding('header'), mac);
        if (headerKey) parts.push(headerKey + ' ' + w.hintHeader);
        var awakeKey = keyLabel(fallbackBinding('awake'), mac);
        if (awakeKey) parts.push(awakeKey + ' ' + w.hintAwake);
        var ideKey = keyLabel(fallbackBinding('ide'), mac);
        if (ideKey) parts.push(ideKey + ' ' + w.hintIde);
        return parts.join('；');
      }
      function refreshHint() {
        if (!listEl || !ctrl) return;
        var text = hintText(ctrl.words());
        if (listEl.title !== text) listEl.title = text;
      }
      function fallbackSlots() {
        var list = ['switcher', 'permission', 'next', 'focus', 'close', 'readMode', 'prevSession', 'nextSession', 'header', 'ide', 'awake'], i;
        for (i = 1; i <= 9; i++) list.push('tab' + i);
        return list;
      }
      function runSlot(slot) {
        if (slot === 'switcher') { toggleSwitcher(); return true; }
        if (switcherOpen) return false;
        var scoped = slot === 'next' || slot === 'close' || slot === 'prevSession' || slot === 'nextSession' || slot === 'permission' || slot.indexOf('tab') === 0;
        if (scoped && !sessionFocus) return false;
        if (slot === 'permission') return cyclePermission();
        if (slot === 'next') { ctrl.focusAttention(); refresh(); return true; }
        if (slot === 'focus') {
          var target = composerTarget();
          if (target && (target === document.activeElement || target.contains(document.activeElement))) return false;
          return focusComposer();
        }
        if (slot === 'close') {
          var active = ctrl.snapshot().active;
          if (!active) return false;
          ctrl.close(active);
          refresh();
          return true;
        }
        if (slot === 'readMode') { toggleReadMode(); return true; }
        if (slot === 'header') { toggleHeader(); return true; }
        if (slot === 'ide') { return toggleRemoteIde(); }
        if (slot === 'awake') { return wakeToggle(); }
        if (slot === 'prevSession') { ctrl.switchBy(-1); refresh(); return true; }
        if (slot === 'nextSession') { ctrl.switchBy(1); refresh(); return true; }
        if (slot.indexOf('tab') === 0) {
          var n = Number(slot.slice(3));
          if (!(n >= 1 && n <= 9)) return false;
          if (!ctrl.jumpTo(n)) return false;
          refresh();
          return true;
        }
        return false;
      }
      // 唯一的键盘入口：按「宿主当前生效绑定」匹配按键（配置改了兜底就跟着改，旧键自动失效）。
      function globalKeydown(event) {
        if (event.defaultPrevented || event.isComposing || event.keyCode === 229) return;
        var mac = isMacPlatform(), slots = fallbackSlots(), i;
        // 切换器是临时模态：只响应 Esc 与同一个开关快捷键，避免面板里误触会话命令。
        if (switcherOpen) {
          if (event.key === 'Escape') { event.preventDefault(); closeSwitcher(true); return; }
          var openBinding = fallbackBinding('switcher');
          if (openBinding && bindingMatches(event, openBinding, mac)) { event.preventDefault(); toggleSwitcher(); }
          return;
        }
        // 任何可见的模态（宿主 / 别的插件 / 本包标签编辑器、终端、展开卡片）都挡住全部
        // quick-action 全局快捷键（⌘I/⌘J/⌘⇧H/⌘⇧B/⌘M/⌘⇧K 等），让模态自己处理键盘。
        if (hasForeignDialog()) return;
        for (i = 0; i < slots.length; i++) {
          var binding = fallbackBinding(slots[i]);
          if (!binding || !bindingMatches(event, binding, mac)) continue;
          // 按住 Shift+Tab 不连续切权限档位，避免长按从只读直接跳到完全权限。
          if (slots[i] === 'permission' && event.repeat) { event.preventDefault(); return; }
          if (runSlot(slots[i])) event.preventDefault();
          return;
        }
      }
      style = document.createElement('style');
      style.setAttribute('data-plugin', 'dsh-quick-action');
      style.setAttribute('data-plugin-css', 'dsh-quick-action/style');
      style.textContent = CSS;
      document.head.append(style);
      ctrl = createController(ctx, { storage: local, lang: lang, changed: schedule });
      ensureTagViewState();
      registerWorkspaceTagMenu();
      setHeaderInstant(headerHidden());
      document.addEventListener('visibilitychange', onVisibilityWake);
      window.addEventListener('resize', schedule);
      window.addEventListener('pagehide', wakeDisable);
      document.addEventListener('dragend', onTagViewDragEnd, true);
      document.addEventListener('drop', onTagViewDragEnd, true);
      window.addEventListener('pointerdown', trackSessionFocus, true);
      window.addEventListener('focusin', trackSessionFocus, true);
      window.addEventListener('keydown', globalKeydown, false);
      window.addEventListener('pointermove', onPointerMove, true);
      window.addEventListener('pointerup', endDrag, true);
      window.addEventListener('pointercancel', endDrag, true);
      window.addEventListener('keydown', onDragKey, true);
      window.addEventListener('blur', endDrag);
      window.addEventListener('beforeunload', markCleanExit);
      window.addEventListener('pagehide', markCleanExit);
      // 另一个窗口/页面实例改写了标签存储：合并进来，避免旧快照把已关闭的标签写回来。
      function onStorage(event) {
        if (!event || !ctrl) return;
        if (event.key === KEY) { try { ctrl.mergeStorage(event.newValue); } catch (_) {} return; }
        if (event.key === WS_KEY) { try { ctrl.mergeWorkspaceStorage(event.newValue); } catch (_) {} }
      }
      // 退出前把 60ms 防抖里的最后一次关闭落盘（不销毁 controller，兼容 bfcache 恢复）。
      function flushState() {
        try { if (ctrl && typeof ctrl.flush === 'function') ctrl.flush(); } catch (_) {}
      }
      window.addEventListener('storage', onStorage);
      window.addEventListener('beforeunload', flushState);
      window.addEventListener('pagehide', flushState);
      // shell 子功能的卡片/终端输出会持续变更 DOM；这些变更与标签条无关，忽略掉，
      // 避免命令输出期间每 60ms 触发一次 refresh()。
      function isShellUiMutation(node) {
        var el = node && node.nodeType === 3 ? node.parentElement : node;
        return !!(el && typeof el.closest === 'function' && el.closest('[data-shell-cmd-terminal], [data-shell-cmd-expand], .dsc-card, .dsc-user-card'));
      }
      observer = new MutationObserver(function (records) {
        var external = records.some(function (r) {
          if (host && (r.target === host || host.contains(r.target))) return false;
          if (isShellUiMutation(r.target)) return false;
          return true;
        });
        if (!external) return;
        if (!host || !host.isConnected || !mainBody || !mainBody.isConnected) { try { mount(); } catch (_) {} }
        try { applyHeaderVisibility(); } catch (_) {}
        schedule();
      });
      observer.observe(document.body, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'aria-hidden', 'data-global-panel', 'aria-expanded'] });
      function dispose() {
        if (!alive) return;
        alive = false;
        if (timer !== null) clearTimeout(timer);
        if (headerReturnTimer !== null) { clearTimeout(headerReturnTimer); headerReturnTimer = null; }
        if (headerAnimTimer !== null) { clearTimeout(headerAnimTimer); headerAnimTimer = null; }
        try { document.removeEventListener('visibilitychange', onVisibilityWake); } catch (_) {}
        try { document.removeEventListener('dragend', onTagViewDragEnd, true); } catch (_) {}
        try { document.removeEventListener('drop', onTagViewDragEnd, true); } catch (_) {}
        try { window.removeEventListener('storage', onStorage); } catch (_) {}
        try { window.removeEventListener('beforeunload', flushState); } catch (_) {}
        try { window.removeEventListener('pagehide', flushState); } catch (_) {}
        try { window.removeEventListener('pagehide', wakeDisable); } catch (_) {}
        try { window.removeEventListener('resize', schedule); } catch (_) {}
        wake.wanted = false; wakeRelease();
        if (wakeButtonEl) { wakeButtonEl.remove(); wakeButtonEl = null; }
        if (attentionBtn) { attentionBtn.remove(); attentionBtn = null; }
        if (observer) observer.disconnect();
        if (resizeObserver) resizeObserver.disconnect();
        window.removeEventListener('pointerdown', trackSessionFocus, true);
        window.removeEventListener('focusin', trackSessionFocus, true);
        window.removeEventListener('keydown', globalKeydown, false);
        window.removeEventListener('pointermove', onPointerMove, true);
        window.removeEventListener('pointerup', endDrag, true);
        window.removeEventListener('pointercancel', endDrag, true);
        window.removeEventListener('keydown', onDragKey, true);
        window.removeEventListener('blur', endDrag);
        clearDragVisual();
        drag = null;
        if (host) { host.removeEventListener('click', onClick); host.removeEventListener('keydown', onKeydown); host.remove(); }
        if (switcherEl) { switcherEl.remove(); switcherEl = null; }
        switcherPanel = null; switcherInput = null; switcherBody = null; switcherCountEl = null;
        if (switcherTimer !== null) { clearTimeout(switcherTimer); switcherTimer = null; }
        switcherOpen = false;
        try { document.documentElement.removeAttribute('data-qa-switcher'); } catch (_) {}
        if (wsCardOpenTimer !== null) { clearTimeout(wsCardOpenTimer); wsCardOpenTimer = null; }
        if (wsCardHideTimer !== null) { clearTimeout(wsCardHideTimer); wsCardHideTimer = null; }
        try { clearTagView(workspaceOrganizerContext()); } catch (_) {}
        try { clearWsRows(); } catch (_) {}
        if (wsPanelBound) { try { document.removeEventListener('pointerdown', onPanelPointer, true); } catch (_) {} try { document.removeEventListener('click', onPanelKeyboardClick, true); } catch (_) {} wsPanelBound = false; }
        if (wsBar) { wsBar.remove(); wsBar = null; }
        if (wsFilterBtn) { wsFilterBtn.remove(); wsFilterBtn = null; }
        if (wsPanel) { wsPanel.remove(); wsPanel = null; }
        if (wsCard) { wsCard.remove(); wsCard = null; }
        if (wsEditorLayer) { wsEditorLayer.remove(); wsEditorLayer = null; }
        wsPillButtons.clear();
        wsPanelTagButtons.clear();
        try { document.documentElement.removeAttribute('data-qa-tag-editor'); } catch (_) {}
        if (style) style.remove();
        permissionRemote = null; permissionCatalog = null; permissionCatalogRequest = null;
        if (ctrl) ctrl.dispose();
        cells.clear();
        unmark();
        if (window[GLOBAL]) delete window[GLOBAL];
      }
      // 把切换器 / 待处理 / IDE / ⌘W 注册进宿主快捷键表（可改键、可查冲突、出现在设置里）。
      // 注册失败时保留 window keydown 作为回退；注册成功后宿主会在 Electron 层拦截并派发，DOM 不会重复触发。
      var shortcutState = { switcher: 'pending', permission: 'pending', next: 'pending', close: 'pending', focus: 'pending', prevSession: 'pending', nextSession: 'pending', readMode: 'pending', header: 'pending', ide: 'pending', awake: 'pending' };
      var shortcutIds = {}, shortcutDeclared = {}, shortcutScope = null, sessionFocus = true;
      for (var tabSlot = 1; tabSlot <= 9; tabSlot++) shortcutState['tab' + tabSlot] = 'pending';
      // 权限目录可选注入：宿主没装权限预设插件时退回默认三档，不影响其它功能。
      try {
        ctx.inject(['remote.permissionPresets'], function (scope) {
          permissionRemote = scope;
          try {
            var offCatalog = scope.remote.$on('permission-presets/catalog-changed', function () { permissionCatalog = null; });
            ctx.effect(function () { return offCatalog; }, 'dsh-quick-action: permission catalog invalidation');
          } catch (_) {}
        });
      } catch (_) {}
      try {
        ctx.inject(['shortcuts'], function (scope) {
          shortcutScope = scope;
          function register(command, slot) {
            shortcutIds[slot] = command.id;
            var declared = command.defaults || (command.code === null ? {} : {
              'desktop:macos': { code: command.code, modifiers: ['primary'] },
              'web:macos': { code: command.code, modifiers: ['primary', 'alt'] }
            });
            shortcutDeclared[slot] = isMacPlatform() ? (declared['desktop:macos'] || declared['web:macos']) : null;
            var baseResolve = command.resolve || function (context) {
              return { status: 'handled', run: function () { command.run(context); } };
            };
            function bind(defaults) {
              return scope.shortcuts.register({
                id: command.id,
                label: function () { return command.label; },
                aliases: command.aliases,
                defaults: defaults,
                regions: command.regions || ['page', 'editable'],
                // 只在 quick-action 自己的切换器模态内放行；其余模态由 resolve 的
                // hasForeignDialog() 与宿主自己的 modal 机制挡住。
                modals: ['quick-action-switcher'],
                resolve: function (context) {
                  // 切换器是临时模态：除了开关自己，其它命令都不执行。
                  if (switcherOpen) {
                    if (command.id !== 'quick-action.openSwitcher') return { status: 'pass' };
                  } else if (hasForeignDialog()) {
                    // 宿主经 IPC / 快捷键桥派发的命令也走这里；模态打开时统一放行。
                    return { status: 'pass' };
                  }
                  return baseResolve(context);
                }
              });
            }
            try {
              var dispose = bind(declared);
              ctx.effect(function () { return dispose; }, 'dsh-quick-action: shortcut ' + command.id);
              shortcutState[slot] = 'ok';
            } catch (err) {
              var message = String((err && err.message) || err);
              // 默认键被占用时退化成「暂无快捷键」再注册：命令仍出现在设置里，用户可自行绑定。
              if (/conflict/i.test(message)) {
                try {
                  var unbound = bind({});
                  ctx.effect(function () { return unbound; }, 'dsh-quick-action: shortcut ' + command.id);
                  shortcutDeclared[slot] = null;
                  shortcutState[slot] = 'ok-unbound';
                  return;
                } catch (err2) {
                  message = String((err2 && err2.message) || err2);
                }
              }
              shortcutState[slot] = 'error: ' + message.slice(0, 120);
            }
          }
          register({
            id: 'quick-action.openSwitcher',
            label: '打开对话列表',
            aliases: ['open session switcher', 'search sessions'],
            defaults: {
              'desktop:macos': { code: 'KeyJ', modifiers: ['primary'] },
              'web:macos': { code: 'KeyJ', modifiers: ['primary', 'alt'] }
            },
            run: function () { toggleSwitcher(); }
          }, 'switcher');
          register({
            id: 'quick-action.nextAttention',
            label: '跳到需要处理的会话',
            aliases: ['next attention', 'needs you'],
            defaults: {
              'desktop:macos': { code: 'KeyJ', modifiers: ['primary', 'shift'] },
              'web:macos': { code: 'KeyJ', modifiers: ['primary', 'alt', 'shift'] }
            },
            run: function (context) {
              if (!sessionNow(context && context.target)) return;
              ctrl.focusAttention();
              refresh();
            }
          }, 'next');
          // 权限模式的默认键刻意不写进宿主默认值：桌面端原生键盘桥会抢在 DOM 前拦截，
          // 从而吃掉斜杠菜单/模型选择器里的 Shift+Tab。插件用自己的 keydown 兜底，
          // 设置里仍可给它绑定别的键；绑定后以宿主的绑定为准。
          register({
            id: 'quick-action.cyclePermission',
            label: '切换权限模式（默认 ⇧Tab）',
            aliases: ['cycle permission mode', 'switch permission mode'],
            defaults: {},
            run: function (context) {
              if (!sessionNow(context && context.target)) return;
              cyclePermission();
            }
          }, 'permission');
          register({
            id: 'quick-action.closeTab',
            label: '关闭当前会话标签',
            aliases: ['close session tab'],
            code: null,
            run: function (context) {
              if (!sessionNow(context && context.target)) return;
              var current = ctrl.snapshot().active;
              if (!current) return;
              ctrl.close(current);
              refresh();
            }
          }, 'close');
          register({
            id: 'quick-action.focusComposer',
            label: '聚焦对话输入框',
            aliases: ['focus composer', 'focus input'],
            code: 'KeyI',
            resolve: function () {
              var target = composerTarget();
              if (target && (target === document.activeElement || target.contains(document.activeElement))) return { status: 'pass' };
              return { status: 'handled', run: function () { focusComposer(); } };
            }
          }, 'focus');
          register({
            id: 'quick-action.toggleReadMode',
            label: '切换阅读收起（输入框淡出）',
            aliases: ['toggle read mode', 'hide composer'],
            defaults: {
              'desktop:macos': { code: 'KeyH', modifiers: ['primary', 'shift'] },
              'web:macos': { code: 'KeyH', modifiers: ['primary', 'alt', 'shift'] }
            },
            run: function () { toggleReadMode(); }
          }, 'readMode');
          register({
            id: 'quick-action.prevSession',
            label: '上一个会话标签',
            aliases: ['previous session', 'prev tab'],
            defaults: {
              'desktop:macos': { code: 'BracketLeft', modifiers: ['primary', 'shift'] },
              'web:macos': { code: 'BracketLeft', modifiers: ['primary', 'alt', 'shift'] }
            },
            run: function (context) {
              if (!sessionNow(context && context.target)) return;
              ctrl.switchBy(-1);
              refresh();
            }
          }, 'prevSession');
          register({
            id: 'quick-action.nextSession',
            label: '下一个会话标签',
            aliases: ['next session', 'next tab'],
            defaults: {
              'desktop:macos': { code: 'BracketRight', modifiers: ['primary', 'shift'] },
              'web:macos': { code: 'BracketRight', modifiers: ['primary', 'alt', 'shift'] }
            },
            run: function (context) {
              if (!sessionNow(context && context.target)) return;
              ctrl.switchBy(1);
              refresh();
            }
          }, 'nextSession');
          // ⌘1–⌘9：跳到从左到右第 N 个会话标签（Web 端默认 ⌥⌘1..9，避免和浏览器切标签冲突）。
          for (var tabIndex = 1; tabIndex <= 9; tabIndex++) {
            (function (n) {
              register({
                id: 'quick-action.tab' + n,
                label: '切换到第 ' + n + ' 个会话标签',
                aliases: ['session ' + n, 'tab ' + n],
                defaults: {
                  'desktop:macos': { code: 'Digit' + n, modifiers: ['primary'] },
                  'web:macos': { code: 'Digit' + n, modifiers: ['primary', 'alt'] }
                },
                run: function (context) {
                  if (!sessionNow(context && context.target)) return;
                  ctrl.jumpTo(n);
                  refresh();
                }
              }, 'tab' + n);
            })(tabIndex);
          }
          if (scope.shortcuts.catalog && typeof scope.shortcuts.catalog.subscribe === 'function') {
            ctx.effect(function () { return scope.shortcuts.catalog.subscribe(refreshHint); }, 'dsh-quick-action: hint follows bindings');
          }
          register({
            id: 'quick-action.keepAwake',
            label: '保持唤醒（阻止锁屏/休眠）',
            aliases: ['keep awake', 'wake lock', 'prevent sleep'],
            defaults: {
              'desktop:macos': { code: 'KeyK', modifiers: ['primary', 'shift'] },
              'web:macos': { code: 'KeyK', modifiers: ['primary', 'alt', 'shift'] }
            },
            run: function () { wakeToggle(); }
          }, 'awake');
          register({
            id: 'quick-action.toggleHeader',
            label: '隐藏/显示会话头部',
            aliases: ['hide header', 'toggle conversation header'],
            defaults: {
              'desktop:macos': { code: 'KeyB', modifiers: ['primary', 'shift'] },
              'web:macos': { code: 'KeyB', modifiers: ['primary', 'alt', 'shift'] }
            },
            run: function () { toggleHeader(); }
          }, 'header');
          // 桌面端宿主会在 before-input-event 里对已注册命令 preventDefault 并派发 IPC，
          // 能压住 macOS 菜单的 ⌘M（最小化）；Web 浏览器抢不到 ⌘M，默认退到 ⌥⌘M。
          register({
            id: 'quick-action.toggleIde',
            label: '切换 IDE 模式（dsh-remote）',
            aliases: ['toggle ide', 'ide mode', 'remote ide'],
            defaults: {
              'desktop:macos': { code: 'KeyM', modifiers: ['primary'] },
              'web:macos': { code: 'KeyM', modifiers: ['primary', 'alt'] }
            },
            // 不按会话区门控：IDE 模式下焦点常在左侧文件树/右侧编辑器，它们不在会话区。
            // 允许终端里触发：宿主默认只给 page/editable，终端里会被吞掉。
            regions: ['page', 'editable', 'terminal'],
            run: function () { toggleRemoteIde(); }
          }, 'ide');
          if (window[GLOBAL]) window[GLOBAL].shortcuts = shortcutState;

        });
      } catch (_) {}
      window[GLOBAL] = {
        dispose: dispose,
        snapshot: function () { return ctrl ? ctrl.snapshot() : null; },
        openTagEditor: openTagEditor,
        workspaceOrganizer: function () {
          if (!ctrl) return null;
          var info = workspaceOrganizerContext();
          return {
            meta: ctrl.workspaceMeta(), filter: ctrl.filter(), result: ctrl.filteredWorkspaces(),
            visible: !!info && !!wsFilterBtn && wsFilterBtn.isConnected,
            reason: wsOrganizerReason,
            mode: info && info.treeMode ? 'workspace-tree' : 'workspace',
            lastPanelClick: wsLastPanelClick,
            batch: info ? wsBatchMode(info) : null,
            editor: wsEditorWorkspace,
            tagView: {
              enabled: !!(wsTagView && wsTagView.enabled),
              supported: tagViewSupported(info),
              applied: wsTagViewApplied,
              collapsed: (wsTagView && wsTagView.collapsed) || {},
              groups: info && tagViewSupported(info) ? planTagView(ctrl.tagList(), tagViewEntries(info)).map(function (group) {
                return { id: group.id, name: group.untagged ? wsWords().wsUntagged : group.name, total: group.total, visible: group.visible };
              }) : []
            }
          };
        },
        setTagView: function (on) { return setTagViewEnabled(!!on); },
        wake: function () { return { on: wake.on, wanted: wake.wanted, supported: wakeSupported(), error: wake.error }; },
        cyclePermission: cyclePermission,
        permission: function () {
          var session = permissionSession();
          return { current: permissionCurrent(session), catalog: permissionCatalog, busy: permissionBusy };
        }
      };
      window[GLOBAL].shortcuts = shortcutState;
      refresh();
      return dispose;
    }

    function apply(ctx, config) {
      if (window[GLOBAL]) return;
      try {
        ctx.effect(function () { return install(ctx); }, 'dsh-quick-action: session tab strip');
      } catch (error) {
        if (window[GLOBAL] && window[GLOBAL].dispose) window[GLOBAL].dispose();
        if (ctx.logger && ctx.logger.warn) ctx.logger.warn('dsh-quick-action could not attach; native UI remains available: ' + String(error));
      }
      try {
        shellFeature.apply(ctx, config);
      } catch (error) {
        if (ctx.logger && ctx.logger.warn) ctx.logger.warn('dsh-quick-action shell sub-feature could not attach: ' + String(error));
      }
    }

    // DSH 0.3.0 moved the status table to its own Cordis service
    // (`uiSession.sessionStatus`). Cordis rejects the property read unless it
    // is listed in inject, and the plugin then reloads with that service.
    return {
      apply: apply,
      inject: ['slots', 'sessions', 'uiWorkspace', 'uiSession', 'uiSession.sessionStatus', 'workspaces', 'locale'],
      createController: createController,
      hasForeignDialog: hasForeignDialog,
      conversationHeaderFor: conversationHeaderFor,
      shellFeature: shellFeature,
      hasPendingCard: hasPendingCard,
      readModeFrom: readModeFrom,
      stripActive: stripActive,
      scrollAdjust: scrollAdjust,
      crashState: crashState,
      tokenAge: tokenAge,
      keyLabel: keyLabel,
      fuzzyMatch: fuzzyMatch,
      filterSwitcher: filterSwitcher,
      buildSwitcherGroup: buildSwitcherGroup,
      nextPermissionPreset: nextPermissionPreset,
      permissionPresetValues: permissionPresetValues,
      permissionBindingFor: permissionBindingFor,
      fallbackBindingFor: fallbackBindingFor,
      bindingMatches: bindingMatches,
      sessionRegionFor: sessionRegionFor,
      ideToggleTarget: ideToggleTarget,
      pendingCardSelector: PENDING_CARD_SELECTOR,
      parse: parse,
      mergeStates: mergeStates,
      serialize: serial,
      parseWorkspaceMeta: parseWorkspaceMeta,
      defaultWorkspaceMeta: defaultWorkspaceMeta,
      mergeWorkspaceMeta: mergeWorkspaceMeta,
      pruneWorkspaceMeta: pruneWorkspaceMeta,
      filterWorkspaces: filterWorkspaces,
      workspaceOrganizerSupport: workspaceOrganizerSupport,
      workspaceFilterVisibility: workspaceFilterVisibility,
      placeWsTagHolder: placeWsTagHolder,
      workspaceBatchSelection: workspaceBatchSelection,
      normalizeTagViewState: normalizeTagViewState,
      toggleTagViewCollapse: toggleTagViewCollapse,
      planTagView: planTagView,
      tagViewRestoreOrder: tagViewRestoreOrder,
      tagViewUntagged: TAGVIEW_UNTAGGED,
      tagViewStorageKey: TAGVIEW_KEY,
      clampScroll: clampScroll,
      normalizeWorkspaceFilter: normalizeWorkspaceFilter,
      workspaceFilterActive: workspaceFilterActive,
      workspaceTagsOf: workspaceTagsOf,
      workspaceTagList: workspaceTagList,
      withWorkspaceTags: withWorkspaceTags,
      withNewWorkspaceTag: withNewWorkspaceTag,
      renameWorkspaceTag: renameWorkspaceTag,
      setWorkspaceTagColor: setWorkspaceTagColor,
      deleteWorkspaceTag: deleteWorkspaceTag,
      tagUsageCount: tagUsageCount,
      isHexColor: isHexColor,
      normalizeColorInput: normalizeColorInput,
      batchExpansion: batchExpansion,
      workspaceTagLimit: WS_TAG_LIMIT,
      workspaceTagColors: WS_COLORS.slice(),
      workspaceStorageKey: WS_KEY,
      statusPriority: ['approval', 'plan', 'answer', 'running', 'unread', 'loading', 'idle'],
      CSS: CSS,
      WORDS: WORDS,
      storageKey: KEY
    };
  }
});
