import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'

globalThis.window = {
  __ModuleLoader__: {
    load(def) { globalThis.__def = def },
  },
}
await import('../lib/client.js')
const def = globalThis.__def
const clientSource = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const mod = def.factory(() => ({
  createElement: () => null,
  useState: () => [0, () => {}],
  useEffect: () => {},
}))

function makeCtx(state = {}) {
  const list = state.list || { ids: [], byId: {}, phase: 'ready' }
  const status = state.status || new Map()
  const workspaces = state.workspaces || { items: [], archivedSessionIds: [], pinnedSessionIds: [] }
  const opened = []
  const ctx = {
    sessions: { list: { getSnapshot: () => list, subscribe: () => () => {} } },
    uiSession: { sessionStatus: { getSnapshot: () => status, subscribe: () => () => {} } },
    workspaces: { list: { getSnapshot: () => workspaces, subscribe: () => () => {} } },
    uiWorkspace: {
      openSession: (id) => {
        opened.push(id)
        Object.keys(list.byId).forEach((key) => { list.byId[key].retainedBy = {} })
        if (list.byId[id]) list.byId[id].retainedBy = { mainView: 1 }
      },
      startSession: () => { opened.push('__new__') },
    },
  }
  return { ctx, opened, list, status, workspaces }
}

const storage = {
  values: {},
  get value() { return this.values['dsh-quick-action.tabs.v1'] ?? null },
  set value(v) { this.values = { 'dsh-quick-action.tabs.v1': v } },
  getItem(k) { return this.values[k] ?? null },
  setItem(k, v) { this.values[k] = v },
}

// 1. parse / serialize round trip
const parsed = mod.parse(JSON.stringify({ version: 1, enabled: false, ids: ['a', 'a', 'b'], active: 'b' }))
assert.deepEqual(parsed.ids, ['a', 'b'])
assert.equal(parsed.enabled, false)
assert.equal(parsed.active, 'b')
assert.deepEqual(mod.parse(JSON.stringify({ version: 1, enabled: true, ids: [], active: null, read: ['x', 'x'] })).read, ['x'], 'read 状态去重持久化')
assert.equal(mod.parse('broken').ids.length, 0)

// 2. status mapping: pending kinds win, then running, then unread
function statusFor(kind) {
  const status = new Map([['s1', { pendingInteraction: { kind } }], ['s2', { running: true }], ['s3', { completionUnread: true }], ['s4', {}]])
  const { ctx } = makeCtx({
    list: { phase: 'ready', ids: ['s1', 's2', 's3', 's4'], byId: { s1: { sessionId: 's1' }, s2: { sessionId: 's2' }, s3: { sessionId: 's3' }, s4: { sessionId: 's4' } } },
    status,
  })
  const ctrl = mod.createController(ctx, { storage })
  return {
    approval: ctrl.status('s1'),
    running: ctrl.status('s2'),
    unread: ctrl.status('s3'),
    idle: ctrl.status('s4'),
    missing: ctrl.status('nope'),
  }
}
assert.equal(statusFor('approval').approval, 'approval')
assert.equal(statusFor('question').approval, 'answer')
assert.equal(statusFor('plan-review').approval, 'plan')
const st = statusFor('approval')
assert.equal(st.running, 'running')
assert.equal(st.unread, 'unread')
assert.equal(st.idle, 'idle')
assert.equal(st.missing, 'loading')

// 2b. markAllRead: 只把完成未读的标签变成本地已读；审批/回答/运行中不受影响
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['u', 'p', 'r'], active: 'u', read: [] })
  const list = { phase: 'ready', ids: ['u', 'p', 'r'], byId: { u: { sessionId: 'u', title: 'U' }, p: { sessionId: 'p', title: 'P' }, r: { sessionId: 'r', title: 'R' } } }
  const status = new Map([
    ['u', { completionUnread: true }],
    ['p', { completionUnread: true, pendingInteraction: { kind: 'question' } }],
    ['r', { running: true }],
  ])
  const { ctx } = makeCtx({ list, status })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'en' })
  assert.equal(ctrl.status('u'), 'unread')
  assert.equal(ctrl.status('p'), 'answer')
  assert.equal(ctrl.status('r'), 'running')
  assert.equal(ctrl.markAllRead(), 1, '只标记 1 个完成未读')
  assert.equal(ctrl.status('u'), 'idle', '完成未读变成本地已读')
  assert.equal(ctrl.status('p'), 'answer', '待回答不受影响')
  assert.equal(ctrl.status('r'), 'running', '运行中不受影响')
  assert.deepEqual(mod.parse(ctrl.snapshot().storage).read, ['u'])
  status.set('u', { running: true })
  ctrl.sync()
  status.set('u', { completionUnread: true })
  ctrl.sync()
  assert.equal(ctrl.status('u'), 'unread', '新一轮完成未读会重新出现')
}

console.log('mark read tests: ok')

// 3. blank main session is a shadow tab, never persisted; promotion keeps the same id
{
  const blankRow = { sessionId: 'b1', blank: true, cwd: '/tmp/ws/dsh-quick-action', retainedBy: { mainView: 1 } }
  const list = { phase: 'ready', ids: ['b1'], byId: { b1: blankRow } }
  const workspaces = { items: [{ workspaceId: 'w1', path: '/tmp/ws/dsh-quick-action', title: 'dsh-quick-action', sessionIds: ['b1'] }], archivedSessionIds: [] }
  const { ctx } = makeCtx({ list, workspaces })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'zh' })
  let snap = ctrl.snapshot()
  assert.equal(snap.rows.length, 1, 'blank session still renders one tab')
  assert.equal(snap.rows[0].draft, true)
  assert.equal(snap.rows[0].title, '新会话')
  assert.equal(snap.rows[0].workspace, 'dsh-quick-action')
  assert.equal(snap.ids.length, 0, 'blank id is not persisted')

  // engaged: same id, blank false
  blankRow.blank = false
  blankRow.title = '实现会话标签'
  ctrl.sync()
  snap = ctrl.snapshot()
  assert.equal(snap.rows.length, 1)
  assert.equal(snap.rows[0].draft, false)
  assert.equal(snap.rows[0].title, '实现会话标签')
  assert.deepEqual(snap.ids, ['b1'])
  assert.equal(snap.draftId, null)
}

// 4. stale blank ids in storage are healed on ready
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['old-blank', 'real'], active: 'real' })
  const rows = {
    'old-blank': { sessionId: 'old-blank', blank: true, cwd: '/tmp/x' },
    real: { sessionId: 'real', title: '真会话', cwd: '/tmp/x', retainedBy: { mainView: 1 } },
  }
  const { ctx } = makeCtx({ list: { phase: 'ready', ids: Object.keys(rows), byId: rows }, workspaces: { items: [], archivedSessionIds: [] } })
  const ctrl = mod.createController(ctx, { storage })
  const snap = ctrl.snapshot()
  assert.deepEqual(snap.ids, ['real'])
}

// 5. switch wraps around in render order and ignores single-tab strips
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b', 'c'], active: 'a' })
  const rows = {
    a: { sessionId: 'a', title: 'A', retainedBy: { mainView: 1 } },
    b: { sessionId: 'b', title: 'B' },
    c: { sessionId: 'c', title: 'C' },
  }
  const { ctx, opened } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b', 'c'], byId: rows } })
  const ctrl = mod.createController(ctx, { storage })
  ctrl.switchBy(1)
  ctrl.sync()
  assert.deepEqual(opened, ['b'])
  ctrl.switchBy(-1)
  ctrl.sync()
  assert.deepEqual(opened, ['b', 'a'])
  ctrl.switchBy(-1)
  ctrl.sync()
  assert.deepEqual(opened, ['b', 'a', 'c'])
}

// 6. closing the active tab navigates to a neighbour; closing the last tab starts a draft
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b'], active: 'a' })
  const rows = {
    a: { sessionId: 'a', title: 'A', retainedBy: { mainView: 1 } },
    b: { sessionId: 'b', title: 'B' },
  }
  const { ctx, opened } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b'], byId: rows } })
  const ctrl = mod.createController(ctx, { storage })
  ctrl.close('a')
  assert.deepEqual(opened, ['b'], 'close active -> open neighbour')
  assert.deepEqual(ctrl.snapshot().ids, ['b'])
}

console.log('controller tests: ok')

// 7. Cmd+J cycles attention sessions by urgency: approval > plan > answer > unread
{
  storage.value = null
  const rows = {
    a: { sessionId: 'a', title: 'A' },
    b: { sessionId: 'b', title: 'B' },
    c: { sessionId: 'c', title: 'C' },
    d: { sessionId: 'd', title: 'D', retainedBy: { mainView: 1 } },
  }
  const status = new Map([
    ['a', { pendingInteraction: { kind: 'approval' } }],
    ['b', { completionUnread: true }],
    ['c', { pendingInteraction: { kind: 'question' } }],
  ])
  const { ctx, opened } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b', 'c', 'd'], byId: rows }, status })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'en' })
  ctrl.focusAttention()
  ctrl.focusAttention()
  ctrl.focusAttention()
  ctrl.focusAttention()
  assert.deepEqual(opened.slice(0, 4), ['a', 'c', 'b', 'a'], 'approval -> answer -> unread -> wrap')
}

// 8. no attention sessions: no navigation, notice shown
{
  storage.value = null
  const rows = { a: { sessionId: 'a', title: 'A', retainedBy: { mainView: 1 } } }
  const { ctx, opened } = makeCtx({ list: { phase: 'ready', ids: ['a'], byId: rows } })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'en' })
  assert.equal(ctrl.focusAttention(), false)
  assert.deepEqual(opened, [])
  assert.equal(ctrl.snapshot().notice, 'Nothing needs you right now')
}

console.log('attention tests: ok')

// 9. activePending: 仅当当前会话在等用户处理（审批/回答/计划）时为 true（输入框淡出的守卫）
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b'], active: 'a' })
  const rows = {
    a: { sessionId: 'a', title: 'A', retainedBy: { mainView: 1 } },
    b: { sessionId: 'b', title: 'B' },
  }
  const status = new Map([['a', { pendingInteraction: { kind: 'question' } }], ['b', { running: true }]])
  const { ctx } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b'], byId: rows }, status })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'en' })
  assert.equal(ctrl.activePending(), true, 'active session waiting for answer must block composer hide')
  status.delete('a')
  assert.equal(ctrl.activePending(), false, 'running/reading session does not block hide')
}

console.log('activePending tests: ok')

// 10. hasPendingCard: 识别宿主注入到 composer seat 里的审批/回答/计划待审卡片
{
  const fakeSeat = (attrs) => ({
    querySelector: (sel) => (attrs.some((a) => sel.includes('[' + a + ']')) ? { attr: attrs[0] } : null),
  })
  assert.equal(mod.hasPendingCard(fakeSeat(['data-approval-key'])), true)
  assert.equal(mod.hasPendingCard(fakeSeat(['data-question-key'])), true)
  assert.equal(mod.hasPendingCard(fakeSeat(['data-plan-review-key'])), true)
  assert.equal(mod.hasPendingCard(fakeSeat([])), false)
  assert.equal(mod.hasPendingCard(null), false)
  assert.equal(mod.hasPendingCard({}), false, '没有 querySelector 的节点不能抛错')
  assert.match(mod.pendingCardSelector, /data-approval-key/)
}

console.log('pending card tests: ok')

// 11. readModeFrom: 阅读收起默认开启，只有显式 'off' 才关闭；崩溃保护只压制当次运行
{
  assert.equal(mod.readModeFrom(null, false), true, '未存过 → 默认开启')
  assert.equal(mod.readModeFrom(undefined, false), true)
  assert.equal(mod.readModeFrom('on', false), true)
  assert.equal(mod.readModeFrom('off', false), false, '用户显式关闭才关闭')
  assert.equal(mod.readModeFrom('on', true), false, '崩溃后本次压制')
  assert.equal(mod.readModeFrom('off', true), false, '显式关闭 + 压制仍关闭')
}

console.log('read mode default tests: ok')

// 12. crashState: 只有「短命会话」（<2 分钟）连续两次才压制；长会话/正常退出清零
{
  assert.deepEqual(mod.crashState('token', null, 5000), { streak: 1, suppress: false }, '一次 5 秒退出不压制')
  assert.deepEqual(mod.crashState('token', '1', 5000), { streak: 2, suppress: true }, '连续两次短命 → 压制本次')
  assert.deepEqual(mod.crashState('token', '19', 3 * 3600 * 1000), { streak: 0, suppress: false }, '上次跑了 3 小时（token 残留）→ 视为正常，清零')
  assert.deepEqual(mod.crashState(null, '19', -1), { streak: 0, suppress: false }, '没有 token（正常退出）→ 清零')
  assert.deepEqual(mod.crashState('token', '1', -1), { streak: 0, suppress: false }, 'token 无法解析时间 → 按正常处理')
}

// 12b. tokenAge: 从 qa-<毫秒>-<随机> 解析上次启动时间
{
  assert.equal(mod.tokenAge('qa-1000-abc', 3000), 2000)
  const tokenNow = Date.now()
  assert.equal(mod.tokenAge('qa-1000-abc', tokenNow), tokenNow - 1000)
  assert.equal(mod.tokenAge('bogus', 3000), -1)
  assert.equal(mod.tokenAge(null, 3000), -1)
}

console.log('crash state tests: ok')

// 13. stripActive: 主面板在全局视图/配置时，没有「当前会话」，标签不选中
{
  assert.equal(mod.stripActive('s1', false), 's1', '会话视图下正常高亮当前会话')
  assert.equal(mod.stripActive('s1', true), null, '全局视图/配置下不高亮任何 chip')
  assert.equal(mod.stripActive(null, true), null)
}

console.log('strip active tests: ok')

// 14. reorder: 拖动排序写回 state.ids 并持久化；非法/未变化输入被拒绝
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b', 'c'], active: 'b' })
  const rows = {
    a: { sessionId: 'a', title: 'A', retainedBy: { mainView: 1 } },
    b: { sessionId: 'b', title: 'B' },
    c: { sessionId: 'c', title: 'C' },
  }
  const { ctx } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b', 'c'], byId: rows } })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'en' })
  assert.equal(ctrl.reorder(['c', 'a', 'b']), true, '合法重排返回 true')
  assert.deepEqual(ctrl.snapshot().ids, ['c', 'a', 'b'])
  assert.equal(ctrl.snapshot().active, 'a', '重排不改当前会话')
  assert.equal(ctrl.reorder(['c', 'a', 'b']), false, '顺序未变化返回 false')
  assert.equal(ctrl.reorder(['c', 'a']), false, '缺项拒绝')
  assert.equal(ctrl.reorder(['c', 'a', 'a']), false, '重复项拒绝')
  assert.equal(ctrl.reorder(['c', 'a', 'zzz']), false, '未知 id 拒绝')
  assert.deepEqual(ctrl.snapshot().ids, ['c', 'a', 'b'], '被拒绝的输入不改状态')
}

console.log('reorder tests: ok')

// 15. jumpTo: ⌘1–⌘9 按标签从左到右跳转（1 起算，越界/非整数返回 false）
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b', 'c'], active: 'a' })
  const rows = {
    a: { sessionId: 'a', title: 'A', retainedBy: { mainView: 1 } },
    b: { sessionId: 'b', title: 'B' },
    c: { sessionId: 'c', title: 'C' },
  }
  const { ctx, opened } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b', 'c'], byId: rows } })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'en' })
  assert.equal(ctrl.jumpTo(2), true)
  assert.deepEqual(opened, ['b'], '第 2 个标签打开 b')
  assert.equal(ctrl.jumpTo(9), false, '越界返回 false')
  assert.equal(ctrl.jumpTo(0), false, '0 无效')
  assert.equal(ctrl.jumpTo(1.5), false, '非整数无效')
  assert.deepEqual(opened, ['b'], '无效调用不导航')
  ctrl.reorder(['c', 'a', 'b'])
  opened.length = 0
  assert.equal(ctrl.jumpTo(1), true)
  assert.deepEqual(opened, ['c'], '重排后 ⌘1 跟随新顺序')
}

console.log('jumpTo tests: ok')

// 16. 兜底按键跟随宿主配置（catalog 优先；没有该命令才退回声明默认键）
{
  const row = (binding) => ({ id: 'x', binding })
  assert.deepEqual(mod.fallbackBindingFor(row({ code: 'KeyG', modifiers: ['primary', 'shift'] }), { code: 'KeyJ' }), { code: 'KeyG', modifiers: ['primary', 'shift'] }, '宿主改键后兜底用新键，不用旧键')
  assert.equal(mod.fallbackBindingFor(row(null), { code: 'KeyJ' }), null, '用户解绑 → 无兜底键（旧键失效）')
  assert.deepEqual(mod.fallbackBindingFor(null, { code: 'KeyJ', modifiers: ['primary'] }), { code: 'KeyJ', modifiers: ['primary'] }, '命令未注册时才用声明默认键')
  assert.equal(mod.fallbackBindingFor(null, null), null)
}

// 17. bindingMatches: 按 code + 精确修饰键匹配，mac 的 primary=meta、其它平台=ctrl
{
  const ev = (code, mods) => ({
    code,
    shiftKey: mods.indexOf('shift') >= 0,
    altKey: mods.indexOf('alt') >= 0,
    metaKey: mods.indexOf('meta') >= 0,
    ctrlKey: mods.indexOf('ctrl') >= 0,
  })
  const target = { code: 'KeyG', modifiers: ['primary', 'shift'] }
  assert.equal(mod.bindingMatches(ev('KeyG', ['meta', 'shift']), target, true), true, '⌘⇧G 命中')
  assert.equal(mod.bindingMatches(ev('KeyJ', ['meta']), target, true), false, '旧键 ⌘J 不再命中')
  assert.equal(mod.bindingMatches(ev('KeyG', ['meta']), target, true), false, '缺 shift 不命中')
  assert.equal(mod.bindingMatches(ev('KeyJ', ['ctrl']), { code: 'KeyJ', modifiers: ['primary'] }, false), true, '非 mac primary=ctrl')
  assert.equal(mod.bindingMatches(ev('KeyJ', ['meta']), { code: 'KeyJ', modifiers: ['primary'] }, false), false, '非 mac meta 不当作 primary')
  assert.equal(mod.bindingMatches(ev('Digit4', ['meta']), { code: 'Digit4', modifiers: ['primary'] }, true), true, '⌘4 命中')
}

console.log('fallback binding tests: ok')

// 18. sessionRegionFor: 只有主面板会话区（或标签条）允许 session 级快捷键
{
  assert.equal(mod.sessionRegionFor({}), true, '没有主面板 → 不限制')
  assert.equal(mod.sessionRegionFor({ hasMain: true, inMain: true, globalPanel: false }), true, '主面板 conversation → 生效')
  assert.equal(mod.sessionRegionFor({ hasMain: true, inMain: true, globalPanel: true }), false, '全局视图/配置不算会话区')
  assert.equal(mod.sessionRegionFor({ hasMain: true, inMain: false }), false, '左侧栏/右侧栏不算会话区')
  assert.equal(mod.sessionRegionFor({ hasMain: true, inMain: false, host: true }), true, '标签条本身算会话区')
  assert.equal(mod.sessionRegionFor({ modal: true, hasMain: true, inMain: true }), false, '模态框内不算')
  assert.equal(mod.sessionRegionFor({ modal: true, host: true }), false, '模态框优先级最高')
}

console.log('session region tests: ok')

// 19. keyLabel: tooltip 里的键名由 binding 生成（不再写死键名）
{
  assert.equal(mod.keyLabel({ code: 'KeyG', modifiers: ['primary', 'shift'] }, true), '⌘⇧G', 'mac primary+shift')
  assert.equal(mod.keyLabel({ code: 'KeyG', modifiers: ['primary', 'shift'] }, false), 'Ctrl+Shift+G', '非 mac')
  assert.equal(mod.keyLabel({ code: 'KeyJ', modifiers: ['primary'] }, true), '⌘J')
  assert.equal(mod.keyLabel({ code: 'Digit5', modifiers: ['primary', 'alt'] }, true), '⌘⌥5')
  assert.equal(mod.keyLabel({ code: 'BracketLeft', modifiers: ['primary', 'shift'] }, true), '⌘⇧[', '括号显示为符号')
  assert.equal(mod.keyLabel({ code: 'BracketRight', modifiers: ['primary', 'shift'] }, true), '⌘⇧]')
  assert.equal(mod.keyLabel(null, true), null, '无绑定返回 null（提示里不显示）')
}

console.log('key label tests: ok')

// 20. fuzzyMatch: 标题子串优先；不连续时退回字符子序列；返回高亮区间
{
  const hit = mod.fuzzyMatch('复刻 dsh 会话标签插件', '标签')
  assert.deepEqual(hit.positions, [9, 10], '连续子串返回命中位置')
  assert.ok(hit.score > 900, '子串得分高于子序列')
  const seq = mod.fuzzyMatch('复刻 dsh 会话标签插件', '复插')
  assert.deepEqual(seq.positions, [0, 11], '不连续时按字符子序列命中')
  assert.ok(seq.score < hit.score, '子序列得分更低')
  assert.equal(mod.fuzzyMatch('会话标签', 'zzz'), null, '完全不匹配返回 null')
  assert.deepEqual(mod.fuzzyMatch('abc', '  ').positions, [], '空查询不过滤')
  assert.deepEqual(mod.fuzzyMatch('ABC', 'bc').positions, [1, 2], '大小写不敏感')
  assert.deepEqual(mod.filterSwitcher([{ title: '会话标签' }, { title: '其他' }], '标签').map((x) => x.row.title), ['会话标签'])
  const wsHit = mod.filterSwitcher([{ title: '会话 A', workspace: 'htdot-project' }, { title: '会话 B', workspace: 'other' }], 'htdot')
  assert.equal(wsHit.length, 1, '工作区名也参与匹配')
  assert.deepEqual(wsHit[0].positions, [], '仅工作区命中时标题没有高亮')
  assert.deepEqual(wsHit[0].wsPositions, [0, 1, 2, 3, 4], '返回工作区高亮位置')
  const bothHit = mod.filterSwitcher([{ title: 'htdot 标题', workspace: 'htdot-project' }], 'htdot')[0]
  assert.deepEqual(bothHit.positions, [0, 1, 2, 3, 4], '标题命中高亮标题')
  assert.deepEqual(bothHit.wsPositions, [0, 1, 2, 3, 4], '工作区同时命中时也高亮')
}

console.log('fuzzy match tests: ok')

// 21. switcherRows: 已打开按标签顺序；最近按 updatedAt 倒序；排除 blank/subagent/归档/重复
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b'], active: 'a' })
  const rows = {
    a: { sessionId: 'a', title: '会话标签插件', cwd: '/tmp/htdot-project', retainedBy: { mainView: 1 }, updatedAt: 50 },
    b: { sessionId: 'b', title: '工具图标', cwd: '/tmp/open-design', updatedAt: 60 },
    c: { sessionId: 'c', title: '最近标签', cwd: '/tmp/htdot-project', updatedAt: 300 },
    d: { sessionId: 'd', title: '旧会话', cwd: '/tmp/other', updatedAt: 100 },
    e: { sessionId: 'e', title: '空标签', blank: true, updatedAt: 999 },
    f: { sessionId: 'f', title: '子智能体', origin: 'subagent', updatedAt: 999 },
    g: { sessionId: 'g', title: '归档会话', updatedAt: 999 },
  }
  const { ctx } = makeCtx({
    list: { phase: 'ready', ids: Object.keys(rows), byId: rows },
    status: new Map([['a', { running: true }], ['b', { pendingInteraction: { kind: 'approval' } }], ['c', { completionUnread: true }]]),
    workspaces: { items: [
      { workspaceId: 'w1', path: '/tmp/htdot-project', title: 'htdot-project', sessionIds: ['a', 'c'] },
      { workspaceId: 'w2', path: '/tmp/open-design', title: 'open-design', sessionIds: ['b'] },
      { workspaceId: 'w3', path: '/tmp/other', title: 'other', sessionIds: ['d'] },
    ], archivedSessionIds: ['g'] },
  })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'zh' })
  const all = ctrl.switcherRows('')
  assert.deepEqual(all.running.map((r) => r.id), ['b', 'a', 'c'], '运行中组：审批 > 执行中 > 未读')
  assert.deepEqual(all.opened.map((r) => r.id), [], '运行中的会话从已打开组去重')
  assert.equal(all.running.find((r) => r.id === 'a').current, true, '当前会话标记')
  assert.deepEqual(all.recent.map((r) => r.id), ['d'], '运行中的未读会话也被移出最近使用')
  assert.equal(all.total, 4)
  assert.ok(!all.recent.some((r) => ['e', 'f', 'g'].includes(r.id)), 'blank/subagent/归档不进最近使用')

  const byTitle = ctrl.switcherRows('标签')
  assert.deepEqual(byTitle.running.map((r) => r.id), ['a', 'c'], '运行中组也参与标题过滤（含未读）')
  assert.deepEqual(byTitle.opened.map((r) => r.id), [], '已打开组已去重')
  assert.deepEqual(byTitle.recent.map((r) => r.id), [])
  assert.deepEqual(byTitle.running[0].positions, [2, 3], '返回标题高亮位置')
  assert.equal(byTitle.total, 2)

  const byWorkspace = ctrl.switcherRows('htdot')
  assert.deepEqual(byWorkspace.running.map((r) => r.id), ['a', 'c'], '工作区命中也进入运行中结果（含未读）')
  assert.deepEqual(byWorkspace.recent.map((r) => r.id), [])
  assert.deepEqual(byWorkspace.running[0].positions, [], '仅工作区命中时标题不高亮')
  assert.deepEqual(byWorkspace.running[0].wsPositions, [0, 1, 2, 3, 4], '工作区名返回高亮位置')
  assert.equal(byWorkspace.total, 2)

  const byOpenWorkspace = ctrl.switcherRows('open')
  assert.deepEqual(byOpenWorkspace.running.map((r) => r.id), ['b'], '工作区 open-design 命中运行中组')
  assert.equal(byOpenWorkspace.total, 1)

  const none = ctrl.switcherRows('不存在的标题')
  assert.equal(none.total, 0, '无匹配返回空结果')
}

console.log('switcher rows tests: ok')

// 21b. 置顶会话：读取 DSH 原生 pinnedSessionIds，整组排最前、按宿主置顶顺序稳定排列，
// 并从运行中/已打开/最近使用里去重；blank/子智能体/归档不进入置顶组。
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b', 'd'], active: 'b' })
  const rows = {
    a: { sessionId: 'a', title: '运行中的会话', cwd: '/tmp/one', updatedAt: 500 },
    b: { sessionId: 'b', title: '置顶旧会话', cwd: '/tmp/two', retainedBy: { mainView: 1 }, updatedAt: 100 },
    c: { sessionId: 'c', title: '置顶新会话', cwd: '/tmp/two', updatedAt: 900 },
    d: { sessionId: 'd', title: '已打开空闲', cwd: '/tmp/one', retainedBy: { mainView: 1 }, updatedAt: 200 },
    e: { sessionId: 'e', title: '置顶空草稿', blank: true, updatedAt: 999 },
    f: { sessionId: 'f', title: '置顶子智能体', origin: 'subagent', updatedAt: 999 },
    g: { sessionId: 'g', title: '置顶归档', updatedAt: 999 },
    h: { sessionId: 'h', title: '最近使用', cwd: '/tmp/three', updatedAt: 400 },
  }
  const workspaces = {
    items: [
      { workspaceId: 'w1', path: '/tmp/one', title: 'one', sessionIds: ['a', 'd'] },
      { workspaceId: 'w2', path: '/tmp/two', title: 'two', sessionIds: ['b', 'c'] },
      { workspaceId: 'w3', path: '/tmp/three', title: 'three', sessionIds: ['h'] },
    ],
    archivedSessionIds: ['g'],
    pinnedSessionIds: ['c', 'b', 'e', 'f', 'g', 'b'],
  }
  const { ctx } = makeCtx({
    list: { phase: 'ready', ids: Object.keys(rows), byId: rows },
    status: new Map([['a', { running: true }], ['c', { completionUnread: true }]]),
    workspaces,
  })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'zh' })
  const all = ctrl.switcherRows('')
  assert.deepEqual(all.pinned.map((r) => r.id), ['c', 'b'], '置顶组按宿主 pinnedSessionIds 顺序；去重并排除 blank/子智能体/归档')
  assert.deepEqual(all.running.map((r) => r.id), ['a'], '置顶会话不再重复出现在运行中组')
  assert.deepEqual(all.opened.map((r) => r.id), ['d'], '置顶会话不再重复出现在已打开组')
  assert.deepEqual(all.recent.map((r) => r.id), ['h'], '置顶会话不再重复出现在最近使用组')
  assert.equal(all.total, 5, '置顶组计入总数')
  assert.equal(all.pinned.find((r) => r.id === 'b').current, true, '置顶行也保留当前会话标记')
  assert.equal(all.pinned.find((r) => r.id === 'c').status, 'unread', '置顶行保留实时状态')

  const pinnedHit = ctrl.switcherRows('置顶')
  assert.deepEqual(pinnedHit.pinned.map((r) => r.id), ['c', 'b'], '搜索时置顶组仍排最前')
  assert.deepEqual(pinnedHit.pinned[0].positions, [0, 1], '置顶行同样返回标题高亮位置')
  assert.equal(pinnedHit.total, 2, '搜索只统计置顶组结果')

  // 置顶状态变化后，下一次读取（refresh/render 会调用）立即反映，无需重启。
  workspaces.pinnedSessionIds = []
  ctrl.sync()
  const afterUnpin = ctrl.switcherRows('')
  assert.deepEqual(afterUnpin.pinned, [], '取消置顶后置顶组清空')
  assert.deepEqual(afterUnpin.running.map((r) => r.id), ['a', 'c'], '取消置顶的未读会话回到运行中组')
  assert.deepEqual(afterUnpin.opened.map((r) => r.id), ['b', 'd'], '取消置顶的标签会话回到已打开组')

  workspaces.pinnedSessionIds = ['b', 'c']
  ctrl.sync()
  assert.deepEqual(ctrl.switcherRows('').pinned.map((r) => r.id), ['b', 'c'], '重新置顶后按新的宿主顺序排最前')
}

console.log('pinned switcher tests: ok')

// 21c. 切换器样式契约：置顶行复用普通行的状态点/标题/右侧元信息，图钉只加在标题之后；
// 分组标题只有名称+数量，置顶组不额外加图标或行样式。
{
  function fakeDoc() {
    function el(tag) {
      return {
        tagName: tag, className: '', id: '', title: '', innerHTML: '', textContent: '', attrs: {}, children: [],
        append() { for (let i = 0; i < arguments.length; i += 1) this.children.push(arguments[i]) },
        appendChild(node) { this.children.push(node); return node },
        setAttribute(key, value) { this.attrs[key] = String(value) },
        getAttribute(key) { return this.attrs[key] },
      }
    }
    return {
      createElement: el,
      createTextNode: (text) => ({ nodeType: 3, textContent: String(text) }),
      createDocumentFragment: () => ({ nodeType: 11, children: [], appendChild(node) { this.children.push(node); return node } }),
    }
  }
  const doc = fakeDoc()
  const pinnedRows = [
    { id: 'p1', title: '第 21 任 · 2026-12-03 一个很长的标题用来验证省略号', workspace: 'dsh-quick-action', status: 'idle', current: false, positions: [], wsPositions: [] },
    { id: 'p2', title: '置顶运行中', workspace: 'other', status: 'running', current: true, positions: [], wsPositions: [] },
  ]
  const normalRows = [
    { id: 'n1', title: '普通运行中', workspace: 'other', status: 'running', current: true, positions: [], wsPositions: [] },
    { id: 'n2', title: '普通空闲', workspace: 'other', status: 'idle', current: false, positions: [], wsPositions: [] },
  ]
  const pinned = mod.buildSwitcherGroup(doc, '置顶会话', pinnedRows, 'pinned', '当前')
  const running = mod.buildSwitcherGroup(doc, '运行中', normalRows, 'running', '当前')
  const headParts = (group) => group.children[0].children.map((node) => node.className || node.tagName)
  assert.deepEqual(headParts(pinned), headParts(running), '置顶组标题与普通组标题结构一致')
  assert.deepEqual(headParts(pinned), ['b', 'qa-switcher-count'], '分组标题只有名称和计数')
  assert.ok(!pinned.children[0].children.some((node) => /qa-switcher-pin/.test(node.className)), '分组标题不再放图钉')

  const pinnedRow = pinned.children[1]
  const pinnedCurrentRow = pinned.children[2]
  const normalRow = running.children[1]
  assert.equal(pinnedRow.className, normalRow.className, '置顶行与普通行使用同一个行组件类')
  assert.equal(pinnedRow.children[0].className, 'qa-switcher-dot', '置顶行仍以状态点开头')
  assert.equal(normalRow.children[0].className, 'qa-switcher-dot', '普通行以状态点开头')
  assert.equal(pinnedRow.children[1].className, 'qa-switcher-name', '状态点之后是标题')
  assert.deepEqual(
    pinnedCurrentRow.children.map((node) => node.className),
    ['qa-switcher-dot', 'qa-switcher-name', 'qa-switcher-pin qa-switcher-row-pin', 'qa-switcher-badge', 'qa-switcher-ws'],
    '图钉位于标题与当前标记之间，右侧元信息顺序不变',
  )
  assert.deepEqual(
    normalRow.children.map((node) => node.className),
    ['qa-switcher-dot', 'qa-switcher-name', 'qa-switcher-badge', 'qa-switcher-ws'],
    '普通行不插入图钉',
  )
  assert.equal(pinnedRow.children[2].attrs['aria-label'], '置顶会话', '行内图钉有可访问名称')
  assert.equal(pinnedRow.attrs['data-pinned'], 'true', '置顶行保留 data-pinned 便于验证')
  assert.equal(normalRow.attrs['data-pinned'], undefined, '普通行没有 data-pinned')
  assert.equal(pinnedRow.attrs['data-state'], 'idle', '置顶行保留原始状态（空闲点由统一 CSS 隐藏）')
  assert.equal(normalRow.attrs['data-state'], 'running', '普通行保留原始状态')

  assert.match(mod.CSS, /\.qa-switcher-row\{[^}]*display:flex[^}]*min-height:44px[^}]*padding:0 10px/, '所有行共用同一行高/内边距')
  assert.match(mod.CSS, /\.qa-switcher-panel\{[^}]*max-width:100%/, '面板在窄宽度下仍收缩到可视宽度')
  assert.match(mod.CSS, /\.qa-switcher-name\{[^}]*flex:1 1 auto[^}]*min-width:0[^}]*overflow:hidden[^}]*text-overflow:ellipsis/, '长标题使用统一的省略号规则')
  assert.match(mod.CSS, /\.qa-switcher-pin\{display:inline-flex[^}]*flex:0 0 auto/, '图钉固定宽度，不挤压标题')
  assert.ok(!mod.CSS.includes('.qa-switcher-group-head .qa-switcher-pin'), '分组标题没有专属图钉样式')
  assert.ok(!mod.CSS.includes('.qa-switcher-row[data-pinned=true]'), '置顶行没有单独的缩进/行高覆盖')
}

console.log('switcher style tests: ok')

// 22. dsh-remote IDE 切换按钮选择：IDE 开启时优先点「返回普通模式」，否则点会话头部的切换按钮
{
  const exit = { click() {} }
  const toggle = { click() {} }
  assert.equal(mod.ideToggleTarget({ querySelector: (sel) => sel === '[data-rw-ide-exit]' ? exit : toggle }), exit, 'IDE 开启时点退出按钮')
  assert.equal(mod.ideToggleTarget({ querySelector: (sel) => sel === '[data-rw-ide-exit]' ? null : toggle }), toggle, 'IDE 关闭时点切换按钮')
  assert.equal(mod.ideToggleTarget({ querySelector: () => null }), null, '没有按钮时返回 null')
  assert.equal(mod.ideToggleTarget(null), null, '没有 root 时返回 null')
}
console.log('ide toggle target tests: ok')

// 23. 权限模式循环：目录顺序、未知当前值回落到第一档、auto/custom 不参与
{
  const presets = ['read-only', 'workspace-write', 'danger-full-access']
  assert.equal(mod.nextPermissionPreset(presets, 'read-only'), 'workspace-write', '只读 -> 工作区')
  assert.equal(mod.nextPermissionPreset(presets, 'workspace-write'), 'danger-full-access', '工作区 -> 完全权限')
  assert.equal(mod.nextPermissionPreset(presets, 'danger-full-access'), 'read-only', '完全权限 -> 只读（循环）')
  assert.equal(mod.nextPermissionPreset(presets, 'custom'), 'read-only', 'custom 从第一档重新开始')
  assert.equal(mod.nextPermissionPreset(presets, null), 'read-only', '没有当前值时切到第一档')
  assert.equal(mod.nextPermissionPreset([], 'read-only'), null, '空目录不切换')
  assert.equal(mod.nextPermissionPreset(['auto', 'custom', 'read-only', 'read-only'], null), 'read-only', '过滤 auto/custom 并去重')

  const catalog = { options: [
    { value: 'read-only' }, { value: 'workspace-write' }, { value: 'auto' }, { value: 'danger-full-access' },
  ] }
  assert.deepEqual(mod.permissionPresetValues(catalog), ['read-only', 'workspace-write', 'danger-full-access'], '目录值过滤 auto')

  const local = { code: 'Tab', modifiers: ['shift'] }
  assert.equal(mod.permissionBindingFor(null, local), local, '目录不可用时使用插件默认 ⇧Tab')
  assert.equal(mod.permissionBindingFor({ binding: null, modified: false }, local), local, '用户未改键时使用插件默认 ⇧Tab')
  assert.equal(mod.permissionBindingFor({ binding: null, modified: true }, local), null, '用户显式解绑后不再用默认键')
  const assigned = { code: 'KeyP', modifiers: ['primary'] }
  assert.equal(mod.permissionBindingFor({ binding: assigned, modified: true }, local), assigned, '用户改键后以宿主绑定为准')
  assert.equal(mod.bindingMatches({ code: 'Tab', shiftKey: true, altKey: false, metaKey: false, ctrlKey: false }, local, true), true, '⇧Tab 命中')
  assert.equal(mod.bindingMatches({ code: 'Tab', shiftKey: false, altKey: false, metaKey: false, ctrlKey: false }, local, true), false, '单按 Tab 不命中')
}
console.log('permission cycle tests: ok')

// 24. 关闭墓碑与跨实例合并：旧快照不能复活已关闭标签
{
  const legacy = mod.parse(JSON.stringify({ version: 1, ids: ['a', 'b'], active: 'a', read: ['b'] }))
  assert.deepEqual(legacy.ids, ['a', 'b'], '旧格式（无 at/closed）仍可读')
  assert.deepEqual(legacy.at, {})
  assert.deepEqual(legacy.closed, {})

  const closed = mod.parse(JSON.stringify({ version: 1, ids: ['a', 'b'], closed: { b: 100 } }))
  assert.deepEqual(closed.ids, ['a'], '有墓碑的 id 读取时剔除')

  // stale 是关闭发生前的快照：b 的加入时间 2 < 关闭时间 3，不能复活
  const stale = mod.parse(JSON.stringify({ version: 1, ids: ['a', 'b'], at: { a: 1, b: 2 } }))
  const afterClose = mod.parse(JSON.stringify({ version: 1, ids: ['a'], at: { a: 1 }, closed: { b: 3 } }))
  assert.deepEqual(mod.mergeStates(stale, afterClose).ids, ['a'])
  assert.deepEqual(mod.mergeStates(afterClose, stale).ids, ['a'], '合并顺序无关')

  // 用户重新打开：加入时间 4 > 关闭时间 3，恢复
  const reopened = mod.parse(JSON.stringify({ version: 1, ids: ['a', 'b'], at: { a: 1, b: 4 }, closed: {} }))
  assert.deepEqual(mod.mergeStates(afterClose, reopened).ids, ['a', 'b'])

  // 两个实例各开一个标签：并集；read 也合并
  const left = mod.parse(JSON.stringify({ version: 1, ids: ['x'], at: { x: 5 }, read: ['r1'] }))
  const right = mod.parse(JSON.stringify({ version: 1, ids: ['y'], at: { y: 6 }, read: ['r2'] }))
  assert.deepEqual(mod.mergeStates(left, right).ids, ['x', 'y'])
  assert.deepEqual(mod.mergeStates(left, right).read, ['r1', 'r2'])

  // 墓碑比加入时间更旧时，id 应保留
  const recovered = mod.parse(JSON.stringify({ version: 1, ids: ['z'], at: { z: 10 }, closed: { z: 9 } }))
  assert.deepEqual(recovered.ids, ['z'])
}
console.log('storage merge tests: ok')

// 25. close 立即落盘 + 墓碑；旧实例保存/收到 storage 事件都不会写回已关闭标签
{
  const raw = JSON.stringify({ version: 1, enabled: true, ids: ['s1', 's2'], active: 's1', read: [] })
  storage.value = raw
  const list = { phase: 'ready', ids: ['s1', 's2'], byId: { s1: { sessionId: 's1' }, s2: { sessionId: 's2' } } }
  const a = mod.createController(makeCtx({ list }).ctx, { storage })
  const b = mod.createController(makeCtx({ list }).ctx, { storage })
  assert.equal(a.close('s2'), true)
  const afterClose = JSON.parse(storage.value)
  assert.deepEqual(afterClose.ids, ['s1'], 'close 立即落盘（不等 60ms 防抖）')
  assert.ok(afterClose.closed.s2 > 0, 'close 写入关闭墓碑')
  assert.deepEqual(a.snapshot().ids, ['s1'])

  b.flush()
  assert.deepEqual(JSON.parse(storage.value).ids, ['s1'], '旧实例保存时会合并墓碑，不写回已关闭标签')
  assert.deepEqual(b.snapshot().ids, ['s1'], '合并结果同步到旧实例内存')

  const c = mod.createController(makeCtx({ list }).ctx, { storage })
  assert.deepEqual(c.snapshot().ids, ['s1'], '重启后加载也不会恢复已关闭标签')
  assert.ok(JSON.parse(storage.getItem('dsh-quick-action.closed.v1')).s2 > 0, '关闭墓碑另存独立键')
  storage.setItem('dsh-quick-action.tabs.v1', JSON.stringify({ version: 1, ids: ['s1', 's2'], active: 's1' }))
  c.mergeStorage(storage.getItem('dsh-quick-action.tabs.v1'))
  assert.deepEqual(c.snapshot().ids, ['s1'], '老版本整表写回触发的 storage 事件也不会复活')
  // 老版本只会覆盖主键、不会碰独立墓碑键：即使重启前主键被写回旧表，也能拦住
  storage.setItem('dsh-quick-action.tabs.v1', JSON.stringify({ version: 1, ids: ['s1', 's2'], active: 's1' }))
  const d = mod.createController(makeCtx({ list }).ctx, { storage })
  assert.deepEqual(d.snapshot().ids, ['s1'], '主键被旧版本覆盖后，独立墓碑键仍能拦住已关闭标签')

  assert.equal(a.open('s2'), true)
  a.flush()
  const reopened = JSON.parse(storage.value)
  assert.ok(reopened.ids.includes('s2'), '用户重新打开后可以恢复标签')
  assert.ok(!reopened.closed.s2 || reopened.closed.s2 < reopened.at.s2, '重新打开的时间严格晚于墓碑')
}
console.log('close persistence tests: ok')

// 26. 归档/离场标签被 ready 快照剔除时同样写墓碑，防止旧快照带回
{
  storage.value = JSON.stringify({ version: 1, ids: ['live', 'gone'], active: 'live' })
  const list = { phase: 'ready', ids: ['live'], byId: { live: { sessionId: 'live' } } }
  const workspaces = { items: [], archivedSessionIds: ['gone'] }
  const ctrl = mod.createController(makeCtx({ list, workspaces }).ctx, { storage })
  ctrl.flush()
  const saved = JSON.parse(storage.value)
  assert.deepEqual(saved.ids, ['live'])
  assert.ok(saved.closed.gone > 0, '被剔除的归档 id 写入墓碑')
}
console.log('archive tombstone tests: ok')

// 27. 活动标签滚动增量：左右越界/已可见/留边距
{
  const box = { left: 100, right: 400 }
  assert.equal(mod.scrollAdjust({ left: 50, right: 150 }, box, 0), -50, '左侧越界向左滚')
  assert.equal(mod.scrollAdjust({ left: 350, right: 450 }, box, 0), 50, '右侧越界向右滚')
  assert.equal(mod.scrollAdjust({ left: 200, right: 300 }, box, 0), 0, '已可见不滚')
  assert.equal(mod.scrollAdjust({ left: 104, right: 200 }, box, 8), -4, '保留 8px 边距')
  assert.equal(mod.scrollAdjust(null, box, 8), 0, '缺少 rect 时不动')
}
console.log('reveal scroll tests: ok')

// 28. 工作区标签：存储解析、默认标签、坏数据自愈、3 个上限
{
  const WS = mod.workspaceStorageKey
  assert.equal(mod.workspaceTagLimit, 3)
  assert.deepEqual(mod.workspaceTagColors, ['blue', 'violet', 'green', 'amber', 'gray'])

  const seeded = mod.parseWorkspaceMeta(null, 'zh')
  assert.equal(seeded.version, 1)
  assert.deepEqual(seeded.tagOrder, ['client', 'plugin', 'research', 'lab', 'system'])
  assert.equal(seeded.tags.client.name, '客户')
  assert.equal(seeded.tags.client.color, 'blue')
  assert.deepEqual(seeded.assignment, {}, '首次运行不预分配标签')

  assert.deepEqual(mod.parseWorkspaceMeta('broken', 'en').tagOrder, ['client', 'plugin', 'research', 'lab', 'system'], '坏 JSON 重新播种')
  assert.equal(mod.parseWorkspaceMeta('broken', 'en').tags.client.name, 'Clients')

  const raw = JSON.stringify({
    version: 1,
    updatedAt: 1764820000000,
    tags: {
      client: { name: ' 客户 ', color: 'blue', at: 10 },
      plugin: { name: '插件', color: 'violet', at: 11 },
      research: { name: '研究', color: 'green', at: 12 },
      lab: { name: '实验', color: 'amber', at: 13 },
      system: { name: '系统', color: 'gray', at: 14 },
      bad: { name: '', color: 'pink', at: 15 },
    },
    tagOrder: ['plugin', 'client', 'unknown'],
    assignment: {
      w1: ['client', 'plugin', 'research', 'lab'],
      w2: ['missing', 'client'],
      '': ['client'],
    },
    assignAt: { w1: 100, w2: 200 },
  })
  const parsed = mod.parseWorkspaceMeta(raw, 'zh')
  assert.equal(parsed.tags.client.name, '客户', '标签名 trim')
  assert.equal(parsed.tags.bad, undefined, '空标签名丢弃')
  assert.deepEqual(parsed.tagOrder, ['plugin', 'client', 'research', 'lab', 'system'], '顺序并集 + 未知 id 丢弃')
  assert.deepEqual(parsed.assignment.w1, ['client', 'plugin', 'research'], '每工作区最多 3 个')
  assert.deepEqual(parsed.assignment.w2, ['client'], '未知标签 id 丢弃')
  assert.equal(parsed.assignment[''], undefined, '空 workspaceId 丢弃')
  assert.equal(parsed.assignAt.w1, 100)

  assert.deepEqual(mod.parseWorkspaceMeta(JSON.stringify({ version: 1, tags: {} }), 'zh').tags, {}, '显式空标签不重新播种')
  assert.equal(mod.parseWorkspaceMeta(JSON.stringify({ version: 1, tags: { t: { name: 'x'.repeat(25), color: 'blue' } } }), 'zh').tags.t, undefined, '超长标签名丢弃')
}
console.log('workspace meta parse tests: ok')

// 29. 工作区筛选：标签之间 OR、其它条件 AND、未标注兜底、搜索、未读/运行中
{
  const meta = mod.parseWorkspaceMeta(JSON.stringify({
    version: 1,
    tags: {
      client: { name: '客户', color: 'blue', at: 1 },
      plugin: { name: '插件', color: 'violet', at: 2 },
      research: { name: '研究', color: 'green', at: 3 },
    },
    tagOrder: ['client', 'plugin', 'research'],
    assignment: { w1: ['client', 'plugin'], w2: ['client'], w3: [] },
    assignAt: { w1: 10, w2: 11, w3: 12 },
  }), 'zh')
  const workspaces = [
    { workspaceId: 'w1', title: 'Alpha', path: '/x/alpha', sessionIds: ['s1', 's2'] },
    { workspaceId: 'w2', title: 'Beta', path: '/x/beta', sessionIds: ['s3'] },
    { workspaceId: 'w3', title: 'Gamma', path: '/x/gamma', sessionIds: ['s4'] },
  ]
  const sessions = { byId: {
    s1: { sessionId: 's1', title: 'build plugin' },
    s2: { sessionId: 's2', title: 'deploy' },
    s3: { sessionId: 's3', title: 'research notes' },
    s4: { sessionId: 's4', title: 'idle chat' },
    s9: { sessionId: 's9', title: 'stray unread' },
  } }
  const status = { s1: 'running', s2: 'unread', s3: 'idle', s4: 'unread', s9: 'unread' }
  const statusOf = (id) => status[id] || 'idle'

  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, {}).ids, ['w1', 'w2', 'w3'])
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['client'] }).ids, ['w1', 'w2'])
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['client', 'plugin'] }).ids, ['w1', 'w2'], '多标签 OR：任一命中')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['client', 'research'] }).ids, ['w1', 'w2'], 'OR 不受未命中标签影响')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['plugin'] }).ids, ['w1'], '单标签行为不变')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['client', 'plugin'], unread: true }).ids, ['w1'], '标签 OR 组与有未读之间仍是 AND')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { untagged: true }).ids, ['w3'], '未标注兜底')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { unread: true }).ids, ['w1', 'w3'])
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { running: true }).ids, ['w1'])
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { q: 'plugin' }).ids, ['w1'], '搜索会话标题')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { q: '/x/beta' }).ids, ['w2'], '搜索路径')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { q: '客户' }).ids, ['w1', 'w2'], '搜索标签名')
  assert.deepEqual(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { q: 'alpha', unread: true }).ids, ['w1'], '条件组合')
  assert.equal(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['client'] }).ungrouped, false, '标签筛选下不显示未分组')
  assert.equal(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { untagged: true }).ungrouped, true, '未标注桶包含未分组')
  const active = mod.filterWorkspaces(meta, workspaces, sessions, statusOf, { tagIds: ['client'] })
  assert.equal(active.active, true)
  assert.equal(active.total, 3)
  assert.equal(mod.filterWorkspaces(meta, workspaces, sessions, statusOf, {}).active, false)
  assert.deepEqual(mod.normalizeWorkspaceFilter({ q: '  ', tagIds: ['a', 'a', ''] }), { q: '', tagIds: ['a'], unread: false, running: false, untagged: false })
}
console.log('workspace filter tests: ok')

// 30. controller：三标签上限、筛选状态、已删除工作区清理、落盘
{
  const WS = mod.workspaceStorageKey
  storage.values = {
    'dsh-quick-action.tabs.v1': JSON.stringify({ version: 1, enabled: true, ids: [], active: null }),
    [WS]: JSON.stringify({
      version: 1,
      tags: {
        client: { name: '客户', color: 'blue', at: 1 },
        plugin: { name: '插件', color: 'violet', at: 2 },
        research: { name: '研究', color: 'green', at: 3 },
        lab: { name: '实验', color: 'amber', at: 4 },
      },
      tagOrder: ['client', 'plugin', 'research', 'lab'],
      assignment: { w1: [], w2: ['client'], gone: ['client'] },
      assignAt: { w1: 1, w2: 2, gone: 3 },
    }),
  }
  const list = { phase: 'ready', ids: [], byId: {} }
  const workspaces = {
    phase: 'ready',
    items: [
      { workspaceId: 'w1', title: 'One', path: '/x/one', sessionIds: ['s1'] },
      { workspaceId: 'w2', title: 'Two', path: '/x/two', sessionIds: ['s2'] },
    ],
    archivedSessionIds: [],
  }
  const status = new Map([['s1', { running: true }], ['s2', { completionUnread: true }]])
  const { ctx } = makeCtx({ list, workspaces, status })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'zh' })

  assert.equal(ctrl.setWorkspaceTags('w1', ['client', 'plugin', 'research', 'lab']), true)
  assert.deepEqual(ctrl.workspaceTags('w1').map((tag) => tag.id), ['client', 'plugin', 'research'], '每工作区最多 3 个')
  assert.equal(ctrl.toggleWorkspaceTag('w1', 'lab'), false, '已满 3 个时拒绝第 4 个')
  assert.equal(ctrl.toggleWorkspaceTag('w1', 'client'), true, '取消已选标签')
  assert.deepEqual(ctrl.workspaceTags('w1').map((tag) => tag.id), ['plugin', 'research'])
  assert.equal(ctrl.toggleWorkspaceTag('w1', 'plugin'), true)
  assert.deepEqual(ctrl.workspaceTags('w1').map((tag) => tag.id), ['research'])

  assert.equal(ctrl.setFilter({ tagIds: ['client'] }), true)
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w2'], 'AND 过滤在 controller 中同样生效')
  assert.equal(ctrl.setFilter({ q: 'two' }), true)
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w2'], '搜索与标签 AND 组合')
  assert.equal(ctrl.clearFilter(), true)
  assert.equal(ctrl.filterActive(), false)
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w1', 'w2'])

  // sync 在 workspaces ready 时剔除已删除工作区
  ctrl.sync()
  assert.equal(ctrl.workspaceMeta().assignment.gone, undefined, '已删除工作区的标签分配被清理')
  assert.deepEqual(ctrl.workspaceMeta().assignment.w2, ['client'], '其它工作区不受影响')
  ctrl.flush()
  const saved = JSON.parse(storage.getItem(WS))
  assert.equal(saved.assignment.gone, undefined, '清理结果落盘')
  assert.equal(saved.tags.client.name, '客户', '标签定义保留')

  const created = ctrl.createTag('新标签', 'amber')
  assert.equal(created.created, true)
  assert.equal(ctrl.tagList().some((tag) => tag.name === '新标签'), true)
  const duplicate = ctrl.createTag(' 新标签 ', 'blue')
  assert.equal(duplicate.created, false, '同名标签去重（trim 后比较）')
  assert.equal(duplicate.id, created.id)
}
console.log('workspace controller tests: ok')

// 31. 多窗口合并：分配按 assignAt LWW，标签并集
{
  const local = mod.parseWorkspaceMeta(JSON.stringify({
    version: 1,
    tags: { a: { name: 'A', color: 'blue', at: 1 } },
    tagOrder: ['a'],
    assignment: { w1: ['a'] },
    assignAt: { w1: 10 },
  }), 'zh')
  const remote = mod.parseWorkspaceMeta(JSON.stringify({
    version: 1,
    tags: { a: { name: 'A2', color: 'violet', at: 20 }, b: { name: 'B', color: 'green', at: 21 } },
    tagOrder: ['b', 'a'],
    assignment: { w1: ['b'], w2: ['b'] },
    assignAt: { w1: 30, w2: 31 },
  }), 'zh')
  const merged = mod.mergeWorkspaceMeta(local, remote)
  assert.equal(merged.tags.a.name, 'A2', '同一个标签按 at 后写优先')
  assert.equal(merged.tags.b.name, 'B')
  assert.deepEqual(merged.tagOrder, ['a', 'b'], '顺序并集')
  assert.deepEqual(merged.assignment.w1, ['b'], '分配按 assignAt LWW')
  assert.deepEqual(merged.assignment.w2, ['b'], '新增分配并集')
  assert.deepEqual(mod.mergeWorkspaceMeta(remote, local).assignment.w1, ['b'], '合并结果不因参数顺序而回退')

  const pruned = mod.pruneWorkspaceMeta(merged, ['w1'])
  assert.equal(pruned.changed, true)
  assert.deepEqual(pruned.meta.assignment, { w1: ['b'] })
  assert.ok(pruned.meta.removed.w2 > 0, '删除工作区写入墓碑')
  assert.equal(mod.mergeWorkspaceMeta(pruned.meta, remote).assignment.w2, undefined, '旧窗口的分配不会复活已删除工作区')
  assert.equal(mod.pruneWorkspaceMeta(merged, ['w1', 'w2']).changed, false)
}
console.log('workspace merge tests: ok')

// 32. 批量开合跟随筛选：只看筛选结果里的工作区；有收起就展开，全展开才收起
{
  const meta = mod.parseWorkspaceMeta(JSON.stringify({
    version: 1,
    tags: { a: { name: 'A', color: 'blue', at: 1 }, b: { name: 'B', color: 'green', at: 2 } },
    tagOrder: ['a', 'b'],
    assignment: { w1: ['a'], w2: ['a'], w3: ['b'] },
    assignAt: { w1: 1, w2: 2, w3: 3 },
  }), 'zh')
  const workspaces = [
    { workspaceId: 'w1', title: 'One', path: '/x/one', sessionIds: [] },
    { workspaceId: 'w2', title: 'Two', path: '/x/two', sessionIds: [] },
    { workspaceId: 'w3', title: 'Three', path: '/x/three', sessionIds: [] },
  ]
  const filtered = mod.filterWorkspaces(meta, workspaces, { byId: {} }, () => 'idle', { tagIds: ['a'] })
  assert.deepEqual(filtered.ids, ['w1', 'w2'], '筛选结果只含标签 a')
  const visibleRows = filtered.ids.map((id, index) => ({ id, expanded: index === 1 }))
  assert.equal(mod.batchExpansion(visibleRows), 'expand', '有收起的工作区 → 全部展开')
  assert.equal(mod.batchExpansion(visibleRows.map((row) => ({ ...row, expanded: true }))), 'collapse', '全展开 → 全部收起')
  assert.equal(mod.batchExpansion([]), null, '没有可见工作区时禁用')
  assert.equal(visibleRows.some((row) => row.id === 'w3'), false, '非筛选结果不会被批量操作')
}
console.log('workspace batch tests: ok')

// 33. 自定义颜色：hex 规范化/持久化、重命名、删除清理 assignment 与墓碑
{
  const meta = mod.parseWorkspaceMeta(JSON.stringify({
    version: 1,
    tags: {
      client: { name: '客户', color: '#FF8800', at: 1 },
      plugin: { name: '插件', color: '#abc', at: 2 },
      bad: { name: '坏色', color: 'not-a-color', at: 3 },
    },
    tagOrder: ['client', 'plugin', 'bad'],
    assignment: { w1: ['client', 'plugin'], w2: ['client'], w3: ['plugin'] },
    assignAt: { w1: 10, w2: 11, w3: 12 },
  }), 'zh')
  assert.equal(meta.tags.client.color, '#ff8800', 'hex 颜色小写持久化')
  assert.equal(meta.tags.plugin.color, '#aabbcc', '三位 hex 展开为六位')
  assert.equal(meta.tags.bad.color, 'gray', '非法颜色回退灰色')
  assert.equal(mod.normalizeColorInput('#ABC'), '#aabbcc')
  assert.equal(mod.normalizeColorInput('red'), '')
  assert.equal(mod.isHexColor('#123456'), true)
  assert.equal(mod.isHexColor('#12345'), false)

  const recolored = mod.setWorkspaceTagColor(meta, 'client', '#00AAFF', 100)
  assert.equal(recolored.error, undefined)
  assert.equal(recolored.meta.tags.client.color, '#00aaff')
  assert.equal(recolored.meta.assignment.w1[0], 'client', '改色不影响分配')
  assert.equal(mod.setWorkspaceTagColor(meta, 'client', 'nope', 101).error, 'color')
  assert.equal(mod.setWorkspaceTagColor(meta, 'missing', '#ffffff', 102).error, 'missing')

  const renamed = mod.renameWorkspaceTag(recolored.meta, 'client', '核心客户', 103)
  assert.equal(renamed.error, undefined)
  assert.equal(renamed.meta.tags.client.name, '核心客户')
  assert.deepEqual(renamed.meta.assignment.w1, ['client', 'plugin'])
  assert.equal(mod.renameWorkspaceTag(recolored.meta, 'client', '插件', 104).error, 'duplicate')
  assert.equal(mod.renameWorkspaceTag(recolored.meta, 'client', '', 105).error, 'invalid')
  assert.equal(mod.renameWorkspaceTag(recolored.meta, 'missing', 'X', 106).error, 'missing')

  const deleted = mod.deleteWorkspaceTag(recolored.meta, 'client', 200)
  assert.equal(deleted.tags.client, undefined, '删除标签定义')
  assert.deepEqual(deleted.tagOrder.indexOf('client'), -1, '删除标签顺序')
  assert.deepEqual(deleted.assignment.w1, ['plugin'], '从有该标签的工作区移除')
  assert.deepEqual(deleted.assignment.w2, [], '只剩该标签的工作区变为空分配')
  assert.ok(deleted.tagRemoved.client > 0, '写标签删除墓碑')
  assert.equal(mod.tagUsageCount(recolored.meta, 'client'), 2)

  // 旧窗口整表写回时，墓碑压过旧标签/旧分配，不会复活
  const remoteOld = mod.parseWorkspaceMeta(JSON.stringify({
    version: 1,
    tags: { client: { name: '客户', color: '#ff8800', at: 1 } },
    tagOrder: ['client'],
    assignment: { w1: ['client'], w2: ['client'] },
    assignAt: { w1: 10, w2: 11 },
  }), 'zh')
  const mergedBack = mod.mergeWorkspaceMeta(deleted, remoteOld)
  assert.equal(mergedBack.tags.client, undefined, '墓碑阻止旧窗口复活标签')
  assert.deepEqual(mergedBack.assignment.w1, ['plugin'], '旧分配里的 client 被墓碑清理，其它标签保留')
  assert.deepEqual(mergedBack.assignment.w2, [], '只剩被删标签的工作区保持空分配')

  const fresh = mod.parseWorkspaceMeta(JSON.stringify({ version: 1, tags: {}, tagOrder: [], assignment: {} }), 'zh')
  assert.deepEqual(fresh.tags, {}, '显式空标签仍不播种')
}
console.log('workspace tag management tests: ok')

// 34. controller：删除标签清理 assignment、清除筛选；自定义颜色通过 controller 持久化
{
  const WS = mod.workspaceStorageKey
  storage.values = {
    'dsh-quick-action.tabs.v1': JSON.stringify({ version: 1, enabled: true, ids: [], active: null }),
    [WS]: JSON.stringify({
      version: 1,
      tags: {
        client: { name: '客户', color: 'blue', at: 1 },
        plugin: { name: '插件', color: '#FF8800', at: 2 },
      },
      tagOrder: ['client', 'plugin'],
      assignment: { w1: ['client', 'plugin'], w2: ['client'] },
      assignAt: { w1: 10, w2: 11 },
    }),
  }
  const list = { phase: 'ready', ids: [], byId: {} }
  const workspaces = {
    phase: 'ready',
    items: [
      { workspaceId: 'w1', title: 'One', path: '/x/one', sessionIds: [] },
      { workspaceId: 'w2', title: 'Two', path: '/x/two', sessionIds: [] },
    ],
    archivedSessionIds: [],
  }
  const ctrl = mod.createController(makeCtx({ list, workspaces }).ctx, { storage, lang: () => 'zh' })
  assert.equal(ctrl.tagUsage('client'), 2)
  assert.equal(ctrl.filteredWorkspaces().ids.length, 2)
  assert.equal(ctrl.setFilter({ tagIds: ['client'] }), true)
  assert.equal(ctrl.deleteTag('client'), true)
  assert.deepEqual(ctrl.filter().tagIds, [], '删除当前筛选标签时同步清除筛选条件')
  assert.deepEqual(ctrl.workspaceTags('w1').map((tag) => tag.id), ['plugin'])
  assert.deepEqual(ctrl.workspaceTags('w2'), [])
  assert.equal(ctrl.workspaceTags('w1')[0].color, '#ff8800', '自定义颜色读回')
  assert.equal(ctrl.setTagColor('plugin', '#123ABC').error, undefined)
  assert.equal(ctrl.workspaceTags('w1')[0].color, '#123abc')
  assert.equal(ctrl.renameTag('plugin', '插件核心').error, undefined)
  assert.equal(ctrl.workspaceTags('w1')[0].name, '插件核心')
  ctrl.flush()
  const saved = JSON.parse(storage.getItem(WS))
  assert.equal(saved.tags.client, undefined, '删除标签已落盘')
  assert.deepEqual(saved.assignment.w1, ['plugin'])
  assert.equal(saved.tags.plugin.color, '#123abc', '自定义颜色已落盘')
  assert.equal(saved.tags.plugin.name, '插件核心', '重命名已落盘')
  assert.ok(saved.tagRemoved.client > 0, '删除墓碑已落盘')
}
console.log('workspace tag controller management tests: ok')

// 35. 筛选条视图支持：不能因宿主少渲染工作区而误杀；树/搜索/无行才禁用
{
  const ok = mod.workspaceOrganizerSupport({
    hasSeat: true, hasHeader: true, hasListArea: true, hasTree: true,
    workspaceRows: true, nestedSections: false, searchActive: false,
    itemsCount: 29, rowCount: 27,
  })
  assert.equal(ok.ok, true, '工作区行存在时启用，不再比较 items/row 数量')
  assert.equal(ok.reason, 'workspace')
  assert.equal(mod.workspaceOrganizerSupport({ hasSeat: false, hasHeader: true }).reason, 'missing-sidebar')
  assert.equal(mod.workspaceOrganizerSupport({ hasSeat: true, hasHeader: true, hasListArea: true, hasTree: true, workspaceRows: true, searchActive: true }).reason, 'search-active')
  const tree = mod.workspaceOrganizerSupport({ hasSeat: true, hasHeader: true, hasListArea: true, hasTree: true, workspaceRows: true, nestedSections: true })
  assert.equal(tree.ok, true, '工作区树也启用工具条')
  assert.equal(tree.reason, 'workspace')
  assert.equal(tree.mode, 'workspace-tree')
  assert.equal(mod.workspaceOrganizerSupport({ hasSeat: true, hasHeader: true, hasListArea: true, hasTree: true, workspaceRows: false }).reason, 'no-workspace-rows')
  assert.equal(mod.workspaceOrganizerSupport({ hasSeat: true, hasHeader: true, hasListArea: true, hasTree: false, workspaceRows: false }).reason, 'missing-tree')
}
console.log('workspace organizer support tests: ok')


// 36. 工作区树祖先感知过滤：父组无标签但有匹配子组时仍可见，父组自己的会话不展示
{
  const vis = mod.workspaceFilterVisibility([
    { id: 'parent', parentId: null, match: false },
    { id: 'child', parentId: 'parent', match: true },
    { id: 'grandchild', parentId: 'child', match: false },
    { id: 'other', parentId: null, match: false },
  ])
  assert.equal(vis.parent.visible, true, '父组因匹配子组保持可见')
  assert.equal(vis.parent.own, false, '父组自身不匹配，不展示自己的会话')
  assert.equal(vis.child.visible, true)
  assert.equal(vis.child.own, true, '匹配子组展示自己的会话')
  assert.equal(vis.grandchild.visible, false, '不匹配的孙组隐藏')
  assert.equal(vis.other.visible, false, '无关的根组隐藏')

  const matchedParent = mod.workspaceFilterVisibility([
    { id: 'p2', parentId: null, match: true },
    { id: 'c2', parentId: 'p2', match: false },
  ])
  assert.equal(matchedParent.p2.visible, true)
  assert.equal(matchedParent.p2.own, true)
  assert.equal(matchedParent.c2.visible, false, '父组匹配不强行保留不匹配的子组')
}
console.log('workspace tree filter tests: ok')

// 37. 筛选后滚动恢复：能保持原值，内容缩短时夹取到最大滚动位置
{
  assert.equal(mod.clampScroll(120, 100), 100)
  assert.equal(mod.clampScroll(-5, 100), 0)
  assert.equal(mod.clampScroll(50, 100), 50)
  assert.equal(mod.clampScroll(50, -10), 0)
  assert.equal(mod.clampScroll('x', 100), 0)
  assert.deepEqual(mod.workspaceBatchSelection(['parent', 'child', 'other'], { active: true, ids: ['child'], ungrouped: false }), ['child'], '树视图批量只选匹配行，不选可见的父路径')
  assert.deepEqual(mod.workspaceBatchSelection(['a', 'b'], { active: false, ids: [], ungrouped: true }), ['a', 'b'], '无筛选时批量覆盖全部可见行')
  assert.deepEqual(mod.workspaceBatchSelection(['ungrouped'], { active: true, ids: [], ungrouped: true }), ['ungrouped'])
}
console.log('workspace filter scroll tests: ok')


// 38. 标签筛选 toggle：单选开关、多选 OR 取消其中一个、行尾/面板共用
{
  const WS = mod.workspaceStorageKey
  storage.values = {
    'dsh-quick-action.tabs.v1': JSON.stringify({ version: 1, enabled: true, ids: [], active: null }),
    [WS]: JSON.stringify({
      version: 1,
      tags: {
        a: { name: 'A', color: 'blue', at: 1 },
        b: { name: 'B', color: 'green', at: 2 },
      },
      tagOrder: ['a', 'b'],
      assignment: { w1: ['a'], w2: ['a', 'b'], w3: [] },
      assignAt: { w1: 1, w2: 2, w3: 3 },
    }),
  }
  const list = { phase: 'ready', ids: [], byId: {} }
  const workspaces = {
    phase: 'ready',
    items: [
      { workspaceId: 'w1', title: 'One', path: '/x/one', sessionIds: [] },
      { workspaceId: 'w2', title: 'Two', path: '/x/two', sessionIds: [] },
      { workspaceId: 'w3', title: 'Three', path: '/x/three', sessionIds: [] },
    ],
    archivedSessionIds: [],
  }
  const ctrl = mod.createController(makeCtx({ list, workspaces }).ctx, { storage, lang: () => 'zh' })
  assert.equal(ctrl.toggleFilterTag('a'), true)
  assert.deepEqual(ctrl.filter().tagIds, ['a'])
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w1', 'w2'])
  assert.equal(ctrl.toggleFilterTag('a'), true, '再次点击同一个标签是取消')
  assert.deepEqual(ctrl.filter().tagIds, [])
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w1', 'w2', 'w3'])
  assert.equal(ctrl.toggleFilterTag('a'), true)
  assert.equal(ctrl.toggleFilterTag('b'), true)
  assert.deepEqual(ctrl.filter().tagIds, ['a', 'b'], '多选为 OR')
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w1', 'w2'], 'a + b 显示并集')
  assert.equal(ctrl.toggleFilterTag('a'), true)
  assert.deepEqual(ctrl.filter().tagIds, ['b'], '取消 OR 中的一个标签')
  assert.deepEqual(ctrl.filteredWorkspaces().ids, ['w2'], '取消 a 后只剩 b 的结果')
  assert.equal(ctrl.toggleFilterTag('b'), true)
  assert.equal(ctrl.filterActive(), false)
}
console.log('workspace tag toggle tests: ok')

// 39. 结构回归：独立工具条不再挂载；筛选入口在 header；面板批量/直接 toggle 存在
{
  assert.match(clientSource, /data-qa-ws-filter-entry/, 'header 筛选按钮标记存在')
  assert.match(clientSource, /ensureWsHeaderFilter\(info\)/, 'refresh 会挂 header 筛选按钮')
  assert.match(clientSource, /wsPanelBatchBtn/, '筛选面板保留批量按钮')
  assert.doesNotMatch(clientSource, /buildWsBar\(\);/, '不再创建独立工具条')
  assert.doesNotMatch(clientSource, /renderWsBar\(info\);/, '不再渲染独立工具条')
  assert.match(clientSource, /function onPanelPointer\(event\)/, '面板标签使用 document 捕获 pointerdown')
  assert.match(clientSource, /handlePanelTagToggle\(tag\.getAttribute\('data-qa-ws-panel-tag'\), 'pointerdown', event\)/, '面板 pointerdown 执行 toggle')
  assert.match(clientSource, /lastPanelClick: wsLastPanelClick/, '调试出口暴露 lastPanelClick')
  assert.match(clientSource, /ctrl\.toggleFilterTag\(id\);/, '行尾标签使用 toggle')
}
console.log('workspace organizer chrome tests: ok')

// 40. 行尾标签固定在操作按钮右侧：Holder 是行内最后一个子元素（DOM 顺序/位置断言）
{
  function fakeRow(children) {
    const row = {
      children: children.slice(),
      parentNode: null,
      append(child) {
        if (child.parentNode && child.parentNode !== row) {
          const old = child.parentNode.children
          const idx = old.indexOf(child)
          if (idx >= 0) old.splice(idx, 1)
        }
        const idx = row.children.indexOf(child)
        if (idx >= 0) row.children.splice(idx, 1)
        row.children.push(child)
        child.parentNode = row
      },
      get lastElementChild() { return row.children[row.children.length - 1] || null },
    }
    for (const child of children) child.parentNode = row
    return row
  }
  const text = { name: 'projectText' }
  const actions = { name: 'rowActions' }
  const holder = { name: 'qa-ws-tags' }
  const row = fakeRow([text, actions])
  mod.placeWsTagHolder(row, holder)
  assert.deepEqual(row.children.map((c) => c.name), ['projectText', 'rowActions', 'qa-ws-tags'], 'Holder 排在操作按钮之后')
  assert.equal(row.lastElementChild, holder, 'Holder 是行尾最后一个子元素')
  mod.placeWsTagHolder(row, holder)
  assert.deepEqual(row.children.map((c) => c.name), ['projectText', 'rowActions', 'qa-ws-tags'], '重复 refresh 不改变顺序/不重复插入')
  const holder2 = { name: 'qa-ws-tags' }
  const row2 = fakeRow([text, holder2, actions])
  mod.placeWsTagHolder(row2, holder2)
  assert.deepEqual(row2.children.map((c) => c.name), ['projectText', 'rowActions', 'qa-ws-tags'], '旧版插在操作区前的位置会迁到末尾')
  // 行尾容器固定槽位：操作区始终占位（默认不可见），悬停只切可见性。
  assert.match(clientSource, /\[class\*="projectRow"\]:has\(> \.qa-ws-tags\) > \[class\*="rowActions"\]/, '有标签的行操作区常驻占位')
  assert.match(clientSource, /visibility:hidden/, '未悬停时操作区隐藏但保留宽度')
  assert.match(clientSource, /:hover > \[class\*="rowActions"\]/, '悬停只切换操作区可见性')
  assert.doesNotMatch(clientSource, /row\.insertBefore\(holder, actions\)/, '不再把 Holder 插到操作按钮之前')
  assert.match(clientSource, /row\.append\(holder\)/, 'Holder 追加到行尾')
}
console.log('workspace tag holder placement tests: ok')

// 42. 按标签查看：计划、折叠、状态清理、恢复宿主顺序（路线 A 纯逻辑）
{
  const T = mod.tagViewUntagged
  assert.equal(T, '__untagged__')

  const groups = mod.planTagView(
    [
      { id: 'a', name: 'A', color: 'blue' },
      { id: 'b', name: 'B', color: 'green' },
      { id: 'empty', name: 'Empty', color: 'gray' },
    ],
    [
      { key: 'w1', tagIds: ['a'], visible: true, unread: false },
      { key: 'w2', tagIds: ['a', 'b'], visible: true, unread: false },
      { key: 'w3', tagIds: ['b'], visible: false, unread: true },
      { key: 'w4', tagIds: [], visible: true, unread: true },
      { key: 'w5', tagIds: ['unknown'], visible: true, unread: false },
      { key: 'w1', tagIds: ['a'], visible: true, unread: false },
    ],
  )
  assert.deepEqual(groups.map((g) => g.id), ['a', 'b', T], '按标签顺序；空标签组丢弃；未标注置底')
  assert.deepEqual(groups[0].entries.map((e) => e.key), ['w1', 'w2'], '多标签工作区只进第一个标签组')
  assert.deepEqual(groups[0].visible, 2)
  assert.equal(groups[0].unread, 0)
  assert.deepEqual(groups[1].entries.map((e) => e.key), ['w3'], '第二个标签组只放主标签是它的工作区')
  assert.equal(groups[1].visible, 0)
  assert.equal(groups[1].unread, 1, '未读点按工作区内待处理/未读计数')
  assert.deepEqual(groups[2].entries.map((e) => e.key), ['w4', 'w5'], '无标签与未知标签都归未标注')
  assert.equal(groups[2].untagged, true)
  assert.equal(groups[2].name, null)
  assert.equal(groups[2].visible, 2)
  assert.equal(groups[2].unread, 1)
  assert.equal(groups.filter((g) => g.id === 'empty').length, 0, '空标签组不渲染')

  // 同名标签 / 保留 id 的防护
  const guarded = mod.planTagView(
    [{ id: T, name: 'Evil', color: 'red' }, { id: 'a', name: 'A' }],
    [{ key: 'w1', tagIds: [T], visible: true }],
  )
  assert.deepEqual(guarded.map((g) => g.id), [T], '保留的未标注 id 不会被真实标签占用')

  // 折叠：不可变、可开可关
  const c0 = { a: true, [T]: true }
  const c1 = mod.toggleTagViewCollapse(c0, 'a')
  assert.deepEqual(c1, { [T]: true })
  assert.deepEqual(c0, { a: true, [T]: true }, '不修改原对象')
  const c2 = mod.toggleTagViewCollapse(c1, 'a')
  assert.deepEqual(c2, { a: true, [T]: true })
  assert.deepEqual(mod.toggleTagViewCollapse({}, T), { [T]: true })

  // 状态清理：标签列表已知时清理孤儿折叠；启动早期未知时保留
  const known = mod.normalizeTagViewState({ enabled: true, collapsed: { a: true, b: true, [T]: true, junk: true } }, ['a'])
  assert.deepEqual(known.collapsed, { a: true, [T]: true }, '已有标签列表时清理孤儿 key')
  assert.equal(known.enabled, true)
  assert.equal(known.version, 1)
  const early = mod.normalizeTagViewState({ enabled: true, collapsed: { b: true } }, [])
  assert.deepEqual(early.collapsed, { b: true }, '标签列表为空/未就绪时保留折叠')
  assert.deepEqual(mod.normalizeTagViewState(null, ['a']), { version: 1, enabled: false, collapsed: {} })
  assert.deepEqual(mod.normalizeTagViewState({ enabled: 'yes', collapsed: { a: 1, b: 0 } }, ['a']).collapsed, { a: true })

  // 关闭视图：按宿主 items 顺序恢复；未分组置底；宿主没有的 section 保持当前顺序
  assert.deepEqual(
    mod.tagViewRestoreOrder(['b', 'a', 'ungrouped', 'x'], ['a', 'b', 'c']),
    ['a', 'b', 'x', 'ungrouped'],
    '宿主顺序优先，c 不在 DOM 中跳过，x 追加，未分组最后',
  )
  assert.deepEqual(mod.tagViewRestoreOrder([], ['a']), [])
  assert.deepEqual(mod.tagViewRestoreOrder(['x', 'y'], []), ['x', 'y'])
  assert.deepEqual(mod.tagViewRestoreOrder(['ungrouped'], []), ['ungrouped'])
  assert.deepEqual(mod.tagViewRestoreOrder(['a', 'a', 'ungrouped'], ['a']), ['a', 'ungrouped'], '重复 key 去重')
}
console.log('tag view plan tests: ok')

// 43. 按标签查看：控制器里的主标签顺序与筛选联动（OR 标签 + AND 智能条件）
{
  const WS = mod.workspaceStorageKey
  storage.values = {
    'dsh-quick-action.tabs.v1': JSON.stringify({ version: 1, enabled: true, ids: [], active: null }),
    [WS]: JSON.stringify({
      version: 1,
      tags: {
        a: { name: 'A', color: 'blue', at: 1 },
        b: { name: 'B', color: 'green', at: 2 },
      },
      tagOrder: ['a', 'b'],
      assignment: { w1: ['a'], w2: ['a', 'b'], w3: ['b'], w4: [] },
      assignAt: { w1: 1, w2: 2, w3: 3, w4: 4 },
    }),
  }
  const list = {
    phase: 'ready',
    ids: ['s1', 's2'],
    byId: {
      s1: { sessionId: 's1', title: 'One' },
      s2: { sessionId: 's2', title: 'Two' },
    },
  }
  const workspaces = {
    phase: 'ready',
    items: [
      { workspaceId: 'w1', title: 'One', path: '/x/one', sessionIds: ['s1'] },
      { workspaceId: 'w2', title: 'Two', path: '/x/two', sessionIds: ['s2'] },
      { workspaceId: 'w3', title: 'Three', path: '/x/three', sessionIds: [] },
      { workspaceId: 'w4', title: 'Four', path: '/x/four', sessionIds: [] },
    ],
    archivedSessionIds: [],
  }
  const status = new Map([['s1', { completionUnread: true }], ['s2', { running: true }]])
  const ctrl = mod.createController(makeCtx({ list, workspaces, status }).ctx, { storage, lang: () => 'zh' })
  assert.deepEqual(ctrl.workspaceTags('w2').map((tag) => tag.id), ['a', 'b'], 'assignment 顺序 = 主标签顺序')
  const entries = workspaces.items.map((ws) => ({
    key: ws.workspaceId,
    tagIds: ctrl.workspaceTags(ws.workspaceId).map((tag) => tag.id),
    visible: !ctrl.filterActive() || ctrl.filteredWorkspaces().ids.indexOf(ws.workspaceId) >= 0,
    unread: ws.sessionIds.some((id) => ['unread', 'approval', 'answer', 'plan'].indexOf(ctrl.status(id)) >= 0),
  }))
  let plan = mod.planTagView(ctrl.tagList(), entries)
  assert.deepEqual(plan.map((g) => g.id).sort(), ['a', 'b', mod.tagViewUntagged].sort())
  assert.deepEqual(plan[0].entries.map((e) => e.key), ['w1', 'w2'], '按标签查看沿用主标签分组')
  assert.equal(plan[0].visible, 2)
  assert.equal(plan[0].unread, 1, 'w1 完成未读计入组头')
  assert.deepEqual(plan[1].entries.map((e) => e.key), ['w3'])
  assert.equal(plan[1].unread, 0)
  assert.deepEqual(plan[2].entries.map((e) => e.key), ['w4'])

  // 标签 OR：选中 a + b 时 w1/w2/w3 可见、w4 不可见；组头计数变 N/M
  assert.equal(ctrl.toggleFilterTag('a'), true)
  assert.equal(ctrl.toggleFilterTag('b'), true)
  const filtered = workspaces.items.map((ws) => ({
    key: ws.workspaceId,
    tagIds: ctrl.workspaceTags(ws.workspaceId).map((tag) => tag.id),
    visible: ctrl.filteredWorkspaces().ids.indexOf(ws.workspaceId) >= 0,
    unread: false,
  }))
  plan = mod.planTagView(ctrl.tagList(), filtered)
  assert.equal(plan[0].visible, 2)
  assert.equal(plan[0].total, 2)
  assert.equal(plan[1].visible, 1)
  assert.equal(plan[2].visible, 0, '未标注组在 OR 筛选下没有成员')

  // 智能筛选与标签 AND：只看运行中 + 标签 b。
  // w2 主标签 a、同时有 b，正在运行；w3 主标签 b 但无会话；w4 未标注不匹配。
  ctrl.clearFilter()
  ctrl.toggleFilterTag('b')
  ctrl.setFilter({ running: true })
  const filtered2 = workspaces.items.map((ws) => ({
    key: ws.workspaceId,
    tagIds: ctrl.workspaceTags(ws.workspaceId).map((tag) => tag.id),
    visible: ctrl.filteredWorkspaces().ids.indexOf(ws.workspaceId) >= 0,
    unread: false,
  }))
  plan = mod.planTagView(ctrl.tagList(), filtered2)
  assert.deepEqual(plan.map((g) => g.id), ['a', 'b', mod.tagViewUntagged], '组仍保留，靠 visible=0 隐藏组头')
  assert.equal(plan[0].visible, 1, 'a 组里 w2 可见')
  assert.equal(plan[0].total, 2, 'a 组总数仍是 2，计数显示 1/2')
  assert.equal(plan[1].visible, 0, 'b 组没有可见成员 → 组头隐藏')
  assert.equal(plan[2].visible, 0, '未标注组没有可见成员 → 组头隐藏')
}
console.log('tag view controller tests: ok')

// 44. 按标签查看：入口只在筛选面板、不在标题行；DOM 标记与清理路径存在
{
  assert.match(clientSource, /data-qa-ws-view/, '筛选面板有视图切换按钮')
  assert.match(clientSource, /setText\(wsPanelViewTag, w\.wsViewTags\)/, '面板显示「按标签查看」')
  assert.match(clientSource, /setTagViewEnabled\(view === 'tag'\)/, '点击切换视图')
  assert.match(clientSource, /function applyTagView\(info\)/, '刷新时应用标签视图')
  assert.match(clientSource, /applyTagView\(info\);/, 'refreshWorkspaceOrganizer 调用 applyTagView')
  assert.match(clientSource, /function clearTagView\(info\)/, '关闭/暂停时清理组头')
  assert.match(clientSource, /clearTagView\(info \|\| null\)/, '搜索/禁用时清理')
  assert.match(clientSource, /clearTagView\(workspaceOrganizerContext\(\)\)/, 'dispose 时清理并尽量恢复原顺序')
  assert.match(clientSource, /data-qa-tv-hidden/, '折叠用独立标记，避免覆盖筛选的 hidden')
  assert.match(clientSource, /\[data-qa-tv-hidden\]\{display:none!important\}/, '折叠标记有强制隐藏样式')
  assert.match(clientSource, /className = 'qa-tv-head'/, '组头 class')
  assert.match(clientSource, /className = 'qa-ws-view-btn'/, '面板视图按钮 class')
  assert.doesNotMatch(clientSource, /ensureTagViewButton|qa-tagview-btn/, '标题行不再有标签视图按钮')
  // 组头标签名复用行尾 chip：同一 .qa-ws-tag 类 + 胶囊标记，保留箭头/未读/计数
  assert.match(clientSource, /<span class="qa-ws-tag qa-tv-tag"><\/span>/, '组头标签名用 chip 结构')
  assert.match(clientSource, /setText\(item\.tag, label\)/, '组头 chip 文案')
  assert.match(clientSource, /paintTag\(item\.tag, group\.color\)/, '组头 chip 复用标签着色')
  assert.match(clientSource, /\.qa-tv-tag\{flex:0 1 auto;max-width:min\(70%,200px\);font-weight:400;cursor:inherit;pointer-events:none\}/, '组头 chip 同款外观 + 内容宽度 + 点击穿透给组头')
  assert.match(clientSource, /qa-tv-caret/, '组头保留折叠箭头')
  assert.match(clientSource, /qa-tv-meta/, '未读点与计数在右侧')
  assert.match(clientSource, /qa-tv-unread/, '组头保留未读点')
  assert.match(clientSource, /qa-tv-count/, '组头保留计数')
  assert.doesNotMatch(clientSource, /qa-tv-dot/, '不再用独立色点（颜色由 chip 表达）')
  const zh = mod.WORDS.zh
  const en = mod.WORDS.en
  assert.equal(zh.wsViewGrouped, '宿主默认', '中文视图名')
  assert.equal(en.wsViewGrouped, 'Host default', '英文视图名')
  assert.match(zh.wsViewTreeHint, /宿主默认/)
  assert.equal(typeof zh.wsViewTags, 'string')
  assert.equal(typeof en.wsViewTags, 'string')
  assert.match(zh.wsViewTreeHint, /工作区树/)
  assert.equal(mod.tagViewStorageKey, 'dsh-quick-action.tagview.v1')
}
console.log('tag view chrome tests: ok')

// 45. 外部（看板「打开会话」走宿主 uiWorkspace.openSession）打开已关闭标签的会话：
//     标签应恢复、选中目标、标题与会话一致；不能因为关闭墓碑/抑制标记而只切内容。
{
  storage.value = JSON.stringify({ version: 1, enabled: true, ids: ['a', 'b'], active: 'a' })
  const rows = {
    a: { sessionId: 'a', title: '源会话', displayTitle: '源会话', retainedBy: { mainView: 1 } },
    b: { sessionId: 'b', title: '目标任务', displayTitle: '目标任务' },
  }
  const { ctx, opened } = makeCtx({ list: { phase: 'ready', ids: ['a', 'b'], byId: rows } })
  const ctrl = mod.createController(ctx, { storage, lang: () => 'zh' })
  ctrl.sync()
  assert.equal(ctrl.snapshot().active, 'a')
  // 用户先关闭当前（源会话）标签：切到 b，并留下关闭抑制。
  ctrl.close('a')
  ctrl.sync()
  assert.deepEqual(ctrl.snapshot().ids, ['b'])
  assert.equal(ctrl.snapshot().active, 'b')
  // 外部从看板打开 a（同宿主 uiWorkspace.openSession 调用）。
  ctx.uiWorkspace.openSession('a')
  ctrl.sync()
  const snap = ctrl.snapshot()
  assert.deepEqual(opened, ['b', 'a'], '关闭后切到 b，外部打开 a')
  assert.deepEqual(snap.ids, ['b', 'a'], '被关闭标签的会话从外部打开后恢复为标签')
  assert.equal(snap.active, 'a', '顶部标签选中态跟随目标会话')
  const row = snap.rows.find(item => item.id === 'a')
  assert.equal(row && row.title, '源会话', '标签标题与目标会话标题一致')
  ctrl.flush()
  assert.equal(JSON.parse(storage.getItem('dsh-quick-action.tabs.v1')).active, 'a', '选中态落盘')
}
console.log('external open after close tests: ok')

// 46. DSH 0.3.0-rc.3 兼容：状态表拆成独立 Cordis 子服务，必须在客户端 inject 中声明
{
  assert.ok(Array.isArray(mod.inject), '导出 inject 数组')
  assert.ok(mod.inject.includes('uiSession'), '保留 uiSession 注入')
  assert.ok(mod.inject.includes('uiSession.sessionStatus'), 'DSH 0.3.0 起需注入 uiSession.sessionStatus')
  assert.match(clientSource, /inject:\s*\[[^\]]*'uiSession\.sessionStatus'/, '状态表子服务写入 inject 列表')
}
console.log('dsh 0.3.0 compatibility tests: ok')

// 47. 模态快捷键门控：hasForeignDialog 识别可见模态，忽略隐藏节点与自己的切换器；
//     window keydown 与宿主 command resolve 都必须调用它（模态下不抢快捷键）。
{
  function dialog(overrides = {}) {
    return {
      hidden: false,
      getAttribute: () => null,
      getClientRects: () => [{}],
      closest: () => null,
      ...overrides,
    }
  }
  const doc = (nodes) => ({ querySelectorAll: () => nodes })
  assert.equal(mod.hasForeignDialog(doc([])), false, '没有模态时不阻断')
  assert.equal(mod.hasForeignDialog(null), false, '没有 document 时不抛错')
  assert.equal(mod.hasForeignDialog(doc([dialog()])), true, '可见的 aria-modal 对话框算外来模态')
  assert.equal(mod.hasForeignDialog(doc([dialog({ hidden: true })])), false, 'hidden 节点不算')
  assert.equal(mod.hasForeignDialog(doc([dialog({ getClientRects: () => [] })])), false, '不可见节点（没有布局盒）不算')
  assert.equal(mod.hasForeignDialog(doc([dialog({ getAttribute: (k) => (k === 'aria-hidden' ? 'true' : null) })])), false, 'aria-hidden 节点不算')
  assert.equal(
    mod.hasForeignDialog(doc([dialog({ closest: (sel) => (sel.includes('switcher') ? {} : null) })])),
    false,
    'quick-action 自己的切换器由 switcherOpen 单独处理',
  )
  assert.equal(
    mod.hasForeignDialog(doc([dialog({ closest: (sel) => (sel.includes('[hidden]') ? {} : null) })])),
    false,
    '处在 hidden/aria-hidden 祖先内的模态不算',
  )
  assert.match(clientSource, /if \(hasForeignDialog\(\)\) return;/, 'globalKeydown 在筛选模态后必须检查 hasForeignDialog')
  assert.match(clientSource, /else if \(hasForeignDialog\(\)\)/, '宿主 command resolve 也必须挡模态下的快捷键')
  assert.match(clientSource, /function hasForeignDialog\(root\)/, '必须导出通用 hasForeignDialog')
  assert.match(clientSource, /hasForeignDialog: hasForeignDialog/, '测试/调试导出 hasForeignDialog')
  assert.ok(mod.inject.includes('locale'), '合并 shell client 后仍需注入 locale')
  assert.match(clientSource, /switcherPanel\.setAttribute\('aria-modal', 'true'\)/, '打开切换器时恢复 aria-modal 供宿主快捷键服务感知')
  assert.match(clientSource, /switcherPanel\.setAttribute\('aria-modal', 'false'\)/, '关闭切换器后撤销 aria-modal，避免宿主把我方隐藏面板当成模态')
  assert.match(clientSource, /parsed\.timedOut &&\s*!\/could not be sent to the model\//, '超时已发送 user 卡片时隐藏 commandview 的重复兜底卡片')
  assert.match(clientSource, /data-shortcut-modal', 'quick-action-switcher'/, '切换器标记为 quick-action 自己的宿主模态')
  assert.match(clientSource, /modals: \['quick-action-switcher'\]/, '快捷键只允许在自有切换器模态内派发')
  assert.match(clientSource, /isShellUiMutation/, 'MutationObserver 忽略 shell 终端/卡片输出')
  assert.match(clientSource, /\[data-shell-cmd-terminal\], \[data-shell-cmd-expand\], \.dsc-card, \.dsc-user-card/, '忽略的 shell UI 目标选择器')
}
console.log('foreign modal gate tests: ok')

// 48. 会话头部收起：DSH 0.3.0-rc.5 的 slot 锚点下仍能找到 header，隐藏规则不再依赖旧 :has 直系结构
{
  // 模拟 rc.5 的 DOM：header 在 conversation.header 锚点里，chat 在兄弟 conversation.content 锚点里。
  const header = { tag: 'header' }
  const page = { querySelector: (sel) => (sel === 'header[data-window-drag]' ? header : null) }
  const contentAnchor = { querySelector: () => null } // chat.parentElement；旧写法在这里找不到 header
  const chat = {
    parentElement: contentAnchor,
    closest: (sel) => (sel === '[data-phase]' ? page : null),
  }
  assert.equal(contentAnchor.querySelector('header[data-window-drag]'), null, '旧的 chat.parentElement 写法在锚点结构下拿到 null')
  assert.equal(mod.conversationHeaderFor(chat), header, '从 chat 最近的 [data-phase] 页面根找到 header（穿过 slot 锚点）')
  assert.equal(mod.conversationHeaderFor(null), null, '没有 chat 返回 null')
  assert.equal(mod.conversationHeaderFor({ closest: () => null }), null, '没有页面根返回 null')
  assert.equal(mod.conversationHeaderFor({ closest: () => ({ querySelector: () => null }) }), null, '页面根里没有 header 返回 null')

  // 隐藏规则以宿主稳定的 slot 锚点属性和插件标记的页面根为作用域做后代匹配，不再要求 header 是某 div 的直接子元素。
  assert.ok(mod.CSS.includes('html[data-qa-hide-header] [data-slot=main] [data-slot="conversation.header"] header[data-window-drag]'), 'html 级隐藏命中 conversation.header 锚点内的 header')
  assert.ok(mod.CSS.includes('html[data-qa-hide-header] [data-qa-page] header[data-window-drag]'), 'html 级隐藏也覆盖插件标了 data-qa-page 的页面根')
  assert.ok(!mod.CSS.includes('div:has(> header[data-window-drag])'), '不再依赖旧 div:has(> header) 直系结构')
  assert.doesNotMatch(clientSource, /chat && chat\.parentElement/, 'conversationHeader 不再用 chat.parentElement')
  assert.match(clientSource, /conversationHeaderFor: conversationHeaderFor/, '测试/调试导出 conversationHeaderFor')
  assert.match(clientSource, /chat\.closest\('\[data-phase\]'\)/, 'conversationHeaderFor 用 [data-phase] 定位页面根')
  assert.match(mod.CSS, /html\[data-qa-hide-header\] \[data-qa-page\]::after/, '隐藏态 36px 渐变遮罩仍在（只是不再盖住未收起的 header）')
  assert.match(mod.CSS, /header\[data-qa-header-hidden\]\{display:none!important\}/, '元素属性隐藏规则保留')
}
console.log('header collapse slot-anchor tests: ok')
