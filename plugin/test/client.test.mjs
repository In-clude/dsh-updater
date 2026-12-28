// 浏览器半侧（配置表单）的离线契约测试：不需要浏览器、不需要 react 包。
// 加载 client.js，用最小的 createElement/useState/useEffect + 渲染器代替 React，
// 断言 slot 注册（组合包页面的 plugins.bundle.config）、settings 远端读写、字段清单与
// index.js 的 Config 对齐、渲染状态、保存/恢复默认值/重试/校验换算。
// 运行：npm run test:client（在 plugin/ 下）。
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const here = join(dirname(fileURLToPath(import.meta.url)), '..')

// ---- 迷你 React ------------------------------------------------------------
function createMiniReact() {
  const h = (type, props, ...children) => ({
    type,
    props: { ...(props ?? {}), children: children.length <= 1 ? children[0] : children },
  })
  let root = null
  let hooks = []
  let cursor = 0
  let resolved = []
  let pending = []
  const cleanups = new Map()

  const sameDeps = (left, right) => {
    if (!left || !right || left.length !== right.length) return false
    return left.every((item, index) => item === right[index])
  }

  function useState(initial) {
    const index = cursor++
    const slot = hooks[index]
    if (!slot || slot.type !== 'state') hooks[index] = { type: 'state', value: typeof initial === 'function' ? initial() : initial }
    const set = (next) => {
      const current = hooks[index]
      current.value = typeof next === 'function' ? next(current.value) : next
      rerender()
      flush()
    }
    return [hooks[index].value, set]
  }

  function useEffect(fn, deps) {
    const index = cursor++
    const slot = hooks[index]
    const changed = !slot || slot.type !== 'effect' || !sameDeps(slot.deps, deps)
    if (!changed) return
    hooks[index] = { type: 'effect', deps: deps ? deps.slice() : null }
    pending.push({ index, fn })
  }

  function resolve(node, out) {
    if (node === null || node === undefined || typeof node === 'boolean') return out
    if (Array.isArray(node)) {
      for (const item of node) resolve(item, out)
      return out
    }
    if (typeof node === 'string' || typeof node === 'number') {
      out.push(String(node))
      return out
    }
    if (typeof node.type === 'function') {
      resolve(node.type(node.props), out)
      return out
    }
    const children = resolve(node.props.children, [])
    out.push({ tag: node.type, props: node.props, children })
    return out
  }

  function rerender() {
    cursor = 0
    pending = []
    resolved = resolve(root, [])
  }

  function flush() {
    while (pending.length > 0) {
      const batch = pending
      pending = []
      for (const effect of batch) {
        const previous = cleanups.get(effect.index)
        if (typeof previous === 'function') previous()
        const cleanup = effect.fn()
        if (typeof cleanup === 'function') cleanups.set(effect.index, cleanup)
        else cleanups.delete(effect.index)
      }
    }
  }

  function mount(element) {
    root = element
    hooks = []
    cleanups.clear()
    rerender()
    flush()
  }

  const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
  function serialize(node) {
    if (typeof node === 'string') return escapeText(node)
    const attrs = Object.entries(node.props)
      .filter(([name, value]) => name !== 'children' && name !== 'key' && typeof value !== 'function' && value !== undefined && value !== null && value !== false)
      .map(([name, value]) => ` ${name === 'className' ? 'class' : name}="${String(value).replace(/"/g, '&quot;')}"`)
      .join('')
    return `<${node.tag}${attrs}>${node.children.map(serialize).join('')}</${node.tag}>`
  }

  function findAll(predicate) {
    const found = []
    const visit = (node) => {
      if (typeof node === 'string') return
      if (predicate(node)) found.push(node)
      for (const child of node.children) visit(child)
    }
    for (const node of resolved) visit(node)
    return found
  }

  return {
    react: { createElement: h, useState, useEffect },
    mount,
    html: () => resolved.map(serialize).join(''),
    findAll,
  }
}

const pages = createMiniReact()

// ---- 浏览器环境桩 ----------------------------------------------------------
const registered = []
const headChildren = []
globalThis.window = { __ModuleLoader__: { load: (spec) => { registered.push(spec) } } }
globalThis.document = {
  head: { appendChild: (node) => { headChildren.push(node) } },
  getElementById: () => null,
  createElement: () => ({ id: '', dataset: {}, textContent: '', remove() {} }),
}

await import('../client.js')

const failures = []
function check(name, condition, detail) {
  if (!condition) failures.push(`${name}${detail === undefined ? '' : `：${detail}`}`)
}
const tick = () => new Promise((resolve) => setImmediate(resolve))
const settle = async () => { for (let index = 0; index < 6; index += 1) await tick() }

// ---- 插件 / 宿主桩 ---------------------------------------------------------
check('注册一个 factory', registered.length === 1, String(registered.length))
const spec = registered[0]
check('factory id = 包名', spec.id === 'dsh-update-plugin', spec.id)

const plugin = spec.factory((id) => {
  if (id === 'react') return pages.react
  throw new Error(`unexpected require: ${id}`)
})
check('客户端插件导出 apply', typeof plugin.apply === 'function')
check('客户端插件 inject slots', Array.isArray(plugin.inject) && plugin.inject.includes('slots'))
check('客户端插件 inject remote', Array.isArray(plugin.inject) && plugin.inject.includes('remote') && plugin.inject.includes('remote:settings'), JSON.stringify(plugin.inject))

const pkg = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8'))

const VALUES = {
  autoCheck: true,
  intervalHours: 6,
  notifyCoreUpdate: true,
  scope: 'All',
  profiles: [],
  autoQuit: true,
  quitDelaySeconds: 5,
  autoRelaunch: true,
  relaunchArgs: [],
  updaterRoot: '',
  waitTimeoutMinutes: 120,
  keepBackups: 5,
}

/** settings 远端桩：方法回 RemoteResult 信封（`{ok,value}` / `{ok:false,error}`）。 */
function makeRemote(options = {}) {
  const state = {
    describes: 0,
    mutates: [],
    listeners: new Set(),
    described: options.described ?? { writable: true, namespaces: [{ ns: 'dsh-updater', value: VALUES, revision: 3 }] },
    describeError: options.describeError ?? null,
    mutateView: options.mutateView ?? (() => ({ ns: 'dsh-updater', value: VALUES, revision: 4, user: { intervalHours: 12 } })),
    mutateError: options.mutateError ?? null,
  }
  const settings = {
    describe: async () => {
      state.describes += 1
      if (state.describeError) return { ok: false, error: { code: 'gateway/forbidden', message: state.describeError.message } }
      return { ok: true, value: state.described }
    },
    mutate: async (ns, ops, revision) => {
      state.mutates.push({ ns, ops, revision })
      if (state.mutateError) return { ok: false, error: { code: 'settings/conflict', message: state.mutateError.message } }
      return { ok: true, value: state.mutateView(ops) }
    },
  }
  const remote = {
    settings,
    $on: (event, listener) => {
      state.listeners.add(listener)
      return () => { state.listeners.delete(listener) }
    },
  }
  return { remote, state }
}

function applyWith(remoteService) {
  const effects = []
  const slots = []
  const injectedNames = []
  const ctx = {
    remote: remoteService,
    get: (name) => {
      if (name === 'remote') return remoteService
      if (name === 'remote.settings' || name === 'remote:settings') return remoteService?.settings
      return undefined
    },
    inject: () => {},
    effect: (fn) => { effects.push(fn()) },
    slots: {
      inject: (name, register) => { injectedNames.push(name); register() },
      register: (options, component) => { slots.push({ options, component }); return () => {} },
    },
  }
  plugin.apply(ctx)
  return { effects, slots, injectedNames }
}

const main = makeRemote()
const applied = applyWith(main.remote)
check('配置页 slot 仍注入在 plugins.bundle.config', applied.injectedNames.includes('plugins.bundle.config'), JSON.stringify(applied.injectedNames))
check('更新提醒 slot 注入在 shell.overlay', applied.injectedNames.includes('shell.overlay'), JSON.stringify(applied.injectedNames))
check('注册配置页和浮层两个 slot', applied.slots.length === 2, String(applied.slots.length))
const slot = applied.slots.find((item) => item.options.name === 'plugins.bundle.config')
const noticeSlot = applied.slots.find((item) => item.options.name === 'shell.overlay')
check('配置页 slot 存在', slot !== undefined)
check('浮层 slot id 独立', noticeSlot?.options.id === 'dsh-updater.core-notice', JSON.stringify(noticeSlot?.options))
check('slot name 正确', slot.options.name === 'plugins.bundle.config', slot.options.name)
check('slot key = 组合包名', slot.options.key === pkg.name, `${slot.options.key} vs ${pkg.name}`)
check('package.json 声明 dsh.client.platform=web', pkg.dsh?.client?.platform === 'web', JSON.stringify(pkg.dsh))
check('package.json 导出 ./client', pkg.exports?.['./client'] === './client.js', JSON.stringify(pkg.exports))
check('注入了样式表', headChildren.length === 1, String(headChildren.length))
check('样式表 id 正确', headChildren[0]?.id === 'dsh-update-plugin-config-style', headChildren[0]?.id)
check('样式表含表单类名', String(headChildren[0]?.textContent).includes('.dsh-upd__input'))
check('样式表清理函数存在', applied.effects.length === 1 && typeof applied.effects[0] === 'function')

// ---- 渲染 / 远端读写 / 交互 ------------------------------------------------
function mountPage(options = {}) {
  const remote = options.remote ?? makeRemote()
  const ctx = applyWith(remote.remote)
  const component = ctx.slots[0].component
  pages.mount(pages.react.createElement(component, { view: 'page' }))
  return { remote, ctx, component }
}
const buttons = () => pages.findAll((node) => node.tag === 'button')
const buttonByText = (text) => buttons().find((node) => node.children.join('').includes(text))
const inputById = (id) => pages.findAll((node) => node.tag === 'input' && node.props.id === id)[0]
const selectById = (id) => pages.findAll((node) => node.tag === 'select' && node.props.id === id)[0]

const page = mountPage()
await settle()
let html = pages.html()
check('加载后 describe 一次', page.remote.state.describes === 1, String(page.remote.state.describes))
for (const text of ['定时检查', '自动检查新版本', '检查间隔', '升级范围', '退出与重启', '执行细节', '保留备份数', '保存', '放弃修改', '恢复默认值', 'cordis.patch.yml']) {
  check(`就绪态渲染「${text}」`, html.includes(text), text)
}
check('就绪态不出现未保存提示', !html.includes('有未保存的修改'))
check('无 user 层时恢复默认值禁用', buttonByText('恢复默认值')?.props.disabled === true)
check('未改动时保存禁用', buttonByText('保存')?.props.disabled === true)
check('数字输入带范围与步长', (() => {
  const input = inputById('dsh-upd-intervalHours')
  return input?.props.type === 'number' && input.props.min === 1 && input.props.max === 168 && input.props.step === 1 && input.props.value === '6'
})())
check('select 含枚举选项', (() => {
  const select = selectById('dsh-upd-scope')
  return select?.children.map((option) => option.children.join('')).join('|') === '全部（本体 + 插件）|仅本体|仅插件'
})())

// 编辑数字 → 保存
inputById('dsh-upd-intervalHours').props.onChange({ target: { value: '12' } })
html = pages.html()
check('编辑后出现未保存提示', html.includes('有未保存的修改'))
check('编辑后保存可用', buttonByText('保存')?.props.disabled === false)
page.remote.state.mutateView = () => ({ ns: 'dsh-updater', value: { ...VALUES, intervalHours: 12 }, user: { intervalHours: 12 }, revision: 4 })
buttonByText('保存').props.onClick()
await settle()
const saved = page.remote.state.mutates.at(-1)
check('保存把改动交给远端 mutate', JSON.stringify(saved?.ops) === JSON.stringify([{ op: 'set', path: ['intervalHours'], value: 12 }]), JSON.stringify(saved))
check('保存带 namespace = 行 id', saved?.ns === 'dsh-updater', String(saved?.ns))
check('保存带当前 revision', saved?.revision === 3, String(saved?.revision))
check('保存后显示已保存', pages.html().includes('已保存，立即生效'))
check('保存后回填新值', inputById('dsh-upd-intervalHours')?.props.value === '12', JSON.stringify(inputById('dsh-upd-intervalHours')?.props))
check('保存后不再 dirty', buttonByText('保存')?.props.disabled === true)

// 远端拒绝保存
{
  const rejected = mountPage()
  await settle()
  rejected.remote.state.mutateError = new Error('宿主拒绝')
  inputById('dsh-upd-intervalHours').props.onChange({ target: { value: '12' } })
  buttonByText('保存').props.onClick()
  await settle()
  check('远端拒绝时显示错误', pages.html().includes('保存失败') && pages.html().includes('宿主拒绝'), pages.html().slice(-200))
}

// 非法数字 → 本地拒绝
{
  const bad = mountPage()
  await settle()
  inputById('dsh-upd-intervalHours').props.onChange({ target: { value: '999' } })
  check('超范围输入标红', inputById('dsh-upd-intervalHours')?.props['aria-invalid'] === 'true')
  buttonByText('保存').props.onClick()
  await settle()
  check('非法输入不调用远端', bad.remote.state.mutates.length === 0, String(bad.remote.state.mutates.length))
  check('非法输入给出提示', pages.html().includes('请先修正'), pages.html().slice(-200))
}

// 恢复默认值
{
  const reset = mountPage({ remote: makeRemote({ described: { writable: true, namespaces: [{ ns: 'dsh-updater', value: { ...VALUES, intervalHours: 12 }, revision: 3, user: { intervalHours: 12 } }] } }) })
  await settle()
  check('有 user 层时恢复默认值可用', buttonByText('恢复默认值')?.props.disabled === false)
  buttonByText('恢复默认值').props.onClick()
  await settle()
  check('恢复默认值提交 unset', JSON.stringify(reset.remote.state.mutates.at(-1)?.ops) === JSON.stringify([{ op: 'unset', path: ['intervalHours'] }]), JSON.stringify(reset.remote.state.mutates.at(-1)))
  check('恢复后提示已恢复', pages.html().includes('已恢复默认值'))
}

// 放弃修改
{
  const discard = mountPage()
  await settle()
  selectById('dsh-upd-autoCheck').props.onChange({ target: { value: 'false' } })
  check('放弃前 dirty', pages.html().includes('有未保存的修改'))
  buttonByText('放弃修改').props.onClick()
  check('放弃后不 dirty', !pages.html().includes('有未保存的修改'))
}

// 只读 / namespace 缺失 / 读取失败重试
{
  const readOnly = mountPage({ remote: makeRemote({ described: { writable: false, namespaces: [{ ns: 'dsh-updater', value: VALUES, revision: 3 }] } }) })
  await settle()
  check('只读态提示', pages.html().includes('不接受写入'))
  check('只读态禁用输入', pages.findAll((node) => node.tag === 'input')[0]?.props.disabled === true)
  check('只读态禁用保存', buttonByText('保存')?.props.disabled === true)
}
{
  const missing = mountPage({ remote: makeRemote({ described: { writable: true, namespaces: [] } }) })
  await settle()
  check('条目缺失时提示不可用', pages.html().includes('settings 里没有 dsh-updater 这条目'), pages.html())
}
{
  const flaky = mountPage({ remote: makeRemote({ describeError: new Error('权限不足') }) })
  await settle()
  check('读取失败显示错误与重试', pages.html().includes('读取配置失败') && pages.html().includes('权限不足') && buttonByText('重试') !== undefined, pages.html())
  flaky.remote.state.describeError = null
  buttonByText('重试').props.onClick()
  await settle()
  check('重试后读到配置', flaky.remote.state.describes === 2 && pages.html().includes('定时检查'), String(flaky.remote.state.describes))
}
{
  // 没有 remote 服务：重新 apply 一个不给 remote 的宿主上下文
  const plainSlots = []
  plugin.apply({
    get: () => undefined,
    inject: () => {},
    effect: () => {},
    slots: {
      inject: (name, register) => { register() },
      register: (options, component) => { plainSlots.push({ options, component }); return () => {} },
    },
  })
  pages.mount(pages.react.createElement(plainSlots[0].component, { view: 'page' }))
  await settle()
  check('没有远服务时提示不可用', pages.html().includes('读不到 settings 远端服务'), pages.html())
}

// 远端推送变更 → 自动重读
{
  const live = mountPage()
  await settle()
  const listener = [...live.remote.state.listeners][0]
  check('订阅了 settings/document-updated', typeof listener === 'function', String(live.remote.state.listeners.size))
  listener('dsh-updater', 5)
  await settle()
  check('本命名空间变更触发重读', live.remote.state.describes === 2, String(live.remote.state.describes))
  listener('other-namespace', 6)
  await settle()
  check('其他命名空间变更不重读', live.remote.state.describes === 2, String(live.remote.state.describes))
}

// summary 视图
const summary = slot.component({ view: 'summary' })
check('summary 返回一句话', typeof summary === 'string' && summary.includes('保存后立即生效'), String(summary))

// ---- 表单换算 -------------------------------------------------------------
const {
  buildOps, resetOps, displayValue, stateFromDescribe, stateFromView, FIELDS, GROUPS,
  initialNoticeView, nextNoticeView, readNoticeSnooze, writeNoticeSnooze,
} = plugin.helpers

check('浮层 slot 使用 UpdateNotice 组件', noticeSlot?.component === plugin.helpers.UpdateNotice)

const clean = buildOps(null, VALUES)
check('未改动的表单没有操作', clean.ops.length === 0 && clean.invalid.length === 0, JSON.stringify(clean))
check('数字改动生成 set', JSON.stringify(buildOps({ intervalHours: '12' }, VALUES).ops) === JSON.stringify([{ op: 'set', path: ['intervalHours'], value: 12 }]))
check('布尔改动生成 set false', JSON.stringify(buildOps({ autoCheck: 'false' }, VALUES).ops) === JSON.stringify([{ op: 'set', path: ['autoCheck'], value: false }]))
check('枚举改动生成 set', JSON.stringify(buildOps({ scope: 'Plugins' }, VALUES).ops) === JSON.stringify([{ op: 'set', path: ['scope'], value: 'Plugins' }]))
check('非法枚举进入 invalid', buildOps({ scope: 'Bogus' }, VALUES).invalid.length === 1)
check('profile 列表按逗号拆分', JSON.stringify(buildOps({ profiles: 'web, desktop' }, VALUES).ops) === JSON.stringify([{ op: 'set', path: ['profiles'], value: ['web', 'desktop'] }]))
check('重启参数按空格拆分', JSON.stringify(buildOps({ relaunchArgs: '--port 3080' }, VALUES).ops) === JSON.stringify([{ op: 'set', path: ['relaunchArgs'], value: ['--port', '3080'] }]))
check('文本字段生成 set', JSON.stringify(buildOps({ updaterRoot: 'D:\\tools\\dsh-updater' }, VALUES).ops) === JSON.stringify([{ op: 'set', path: ['updaterRoot'], value: 'D:\\tools\\dsh-updater' }]))
check('超范围数字进入 invalid', buildOps({ intervalHours: '999' }, VALUES).invalid[0]?.key === 'intervalHours')
check('非数字进入 invalid', buildOps({ intervalHours: 'abc' }, VALUES).invalid.length === 1)
check('低于下限进入 invalid', buildOps({ quitDelaySeconds: '-1' }, VALUES).invalid.length === 1)
check('数组回显用逗号', displayValue(FIELDS.profiles, ['web', 'desktop']) === 'web, desktop')
check('参数回显用空格', displayValue(FIELDS.relaunchArgs, ['--port', '3080']) === '--port 3080')
check('恢复默认只覆盖 Config 字段', JSON.stringify(resetOps({ intervalHours: 12, autoQuit: false, unknownKey: 1 })) === JSON.stringify([
  { op: 'unset', path: ['intervalHours'] },
  { op: 'unset', path: ['autoQuit'] },
]))
check('无 user 层时无 unset', resetOps(undefined).length === 0)

const described = stateFromDescribe({ writable: true, namespaces: [{ ns: 'dsh-updater', value: VALUES, revision: 7, user: { autoCheck: false } }] })
check('describe → ready 状态', described.status === 'ready' && described.revision === 7 && described.user?.autoCheck === false, JSON.stringify(described))
check('describe 缺条目 → unavailable', stateFromDescribe({ writable: true, namespaces: [] }).status === 'unavailable')
const refreshed = stateFromView({ ns: 'dsh-updater', value: { ...VALUES, intervalHours: 12 }, revision: 8 }, described)
check('mutate 视图 → 新值并保留写权限', refreshed.status === 'ready' && refreshed.revision === 8 && refreshed.value.intervalHours === 12 && refreshed.writable === true, JSON.stringify(refreshed))

// ---- 本体更新浮层：状态合并与「稍后」 -----------------------------------
{
  const empty = initialNoticeView()
  check('通知初始无数据', empty.data === null && empty.confirming === false && empty.busy === false && empty.result === null && empty.hidden === null)

  const okPayload = {
    schemaVersion: 1, enabled: true, status: 'ok', available: true,
    current: '0.3.0-rc.5', latest: '0.3.0-rc.6', checkedAt: '2026-12-27T00:00:00.000Z',
  }
  const shown = nextNoticeView(empty, okPayload)
  check('可用更新进入浮层', shown.data?.current === '0.3.0-rc.5' && shown.data?.latest === '0.3.0-rc.6', JSON.stringify(shown))
  check('提醒指纹由当前与最新版本组成', shown.data?.fingerprint === '0.3.0-rc.5→0.3.0-rc.6', shown.data?.fingerprint)

  const confirming = { ...shown, confirming: true, result: { ok: false, text: '上次失败' } }
  const same = nextNoticeView(confirming, okPayload)
  check('同版本轮询保留确认态/结果', same.confirming === true && same.result?.text === '上次失败', JSON.stringify(same))
  const newer = nextNoticeView(confirming, { ...okPayload, latest: '0.3.0-rc.7' })
  check('新版本重置确认态和结果', newer.confirming === false && newer.result === null && newer.data?.latest === '0.3.0-rc.7', JSON.stringify(newer))
  check('新版本重置本页隐藏标记', nextNoticeView({ ...newer, hidden: 'old' }, { ...okPayload, latest: '0.3.0-rc.8' }).hidden === null)
  check('不可用时收起浮层', nextNoticeView(newer, { ...okPayload, latest: '0.3.0-rc.7', available: false }).data === null)
  check('配置关闭时收起浮层', nextNoticeView(newer, { ...okPayload, enabled: false }).data === null)
  const failed = nextNoticeView(newer, { ...okPayload, status: 'failed', available: false })
  check('检查失败时保留已显示浮层', failed.data?.latest === '0.3.0-rc.7', JSON.stringify(failed))
  check('畸形负载不改变浮层', nextNoticeView(newer, null).data?.latest === '0.3.0-rc.7')
}
{
  const memory = new Map()
  const storage = {
    getItem: (key) => (memory.has(key) ? memory.get(key) : null),
    setItem: (key, value) => { memory.set(key, String(value)) },
  }
  const now = 1_000_000
  check('未写入时未静默', readNoticeSnooze(storage, 'a→b', now) === false)
  writeNoticeSnooze(storage, 'a→b', now)
  check('写入后同版本 24 小时内静默', readNoticeSnooze(storage, 'a→b', now + 1) === true)
  check('静默过期后恢复提醒', readNoticeSnooze(storage, 'a→b', now + 24 * 3600_000) === false)
  check('新版本不受旧静默影响', readNoticeSnooze(storage, 'a→c', now + 1) === false)
  check('坏 JSON 不会导致异常', readNoticeSnooze({ getItem: () => '{bad' }, 'a→b', now) === false)
  check('storage.setItem 抛错时静默吞掉', (() => {
    try { writeNoticeSnooze({ setItem: () => { throw new Error('quota') } }, 'a→b', now); return true } catch { return false }
  })())
}

// ---- 字段清单与 index.js 的 Config 对齐 -----------------------------------
const indexSource = readFileSync(join(here, 'index.js'), 'utf8')
const configBlock = indexSource.slice(indexSource.indexOf('export const Config'), indexSource.indexOf('  : undefined'))
const schemaKeys = [...configBlock.matchAll(/^\s+(\w+): z\./gm)].map((match) => match[1])
const clientKeys = Object.keys(FIELDS)
check('字段与 Config schema 一致', JSON.stringify(schemaKeys.slice().sort()) === JSON.stringify(clientKeys.slice().sort()), `schema=${schemaKeys.join(',')} client=${clientKeys.join(',')}`)
check('字段分组覆盖全部字段', JSON.stringify(GROUPS.flatMap((group) => group.fields).sort()) === JSON.stringify(clientKeys.slice().sort()))

// ---- 结果 -----------------------------------------------------------------
if (failures.length > 0) {
  console.log(`FAIL ${failures.length}`)
  for (const failure of failures) console.log(`- ${failure}`)
  process.exitCode = 1
} else {
  console.log(`PASS factory/slot/remote-form/render/interaction/helpers（${clientKeys.length} 个字段）`)
}
