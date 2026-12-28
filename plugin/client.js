/**
 * dsh-update-plugin 的浏览器半侧：在「Plugins → 已安装 → dsh-update-plugin」的组合包
 * 页面里渲染配置表单（DSH 0.1.7+ 的 `plugins.bundle.config` slot）。
 *
 * 组合包页面不提供宿主 `form`（一个组合包可能有多行，没有单一表单），所以这里用
 * `ctx.remote.settings` 自己读改：`describe()` 取 `dsh-updater` 条目的值，保存走
 * （属性访问不变；`inject` 里的关联服务键名在 DSH 0.4 起用 `remote:settings`）
 * `mutate(ns, ops, revision)` → configEditor 写进当前 profile 的 `cordis.patch.yml`，
 * 再经 loader 的 volatile 提交即时生效。字段清单与取值范围要和 `index.js` 的
 * `Config` 保持一致（本文件是宿主直接提供的已构建客户端 bundle，没有构建步骤）。
 *
 * 宿主只读取返回值的 `inject` / `apply`；`helpers` 供离线测试断言表单换算。
 */

/** @typedef {'bool' | 'number' | 'select' | 'text' | 'list'} FieldKind */

/**
 * @typedef {object} Field
 * @property {string} key 配置字段名，与 index.js 的 Config 一致
 * @property {FieldKind} kind 控件类型
 * @property {string[]} [options] select 的可选值
 * @property {number} [min] number 下限
 * @property {number} [max] number 上限
 * @property {number} [step] number 步长
 * @property {RegExp} [separator] list 的分隔符
 * @property {string} [joinWith] list 回显时的连接符
 * @property {string} [unit] 单位文案的翻译 key
 * @property {string} [placeholder] 占位文案的翻译 key
 */

/** @typedef {'loading' | 'ready' | 'unavailable'} FormStatus */

/**
 * @typedef {object} FormSnapshot
 * @property {FormStatus} status
 * @property {Record<string, unknown>} [value] 宿主已接受、按 schema 解出的当前值
 * @property {unknown} [user] 用户层（只有显式改过的字段）
 * @property {number} [revision] 下一次写入要带的版本号
 * @property {boolean} [writable] 当前 profile 是否接受写入
 */

/**
 * @typedef {{ op: 'set', path: string[], value: unknown } | { op: 'unset', path: string[] }} SettingsOp
 */

/**
 * @typedef {object} SettingsNamespaceView
 * @property {string} ns
 * @property {Record<string, unknown>} [value]
 * @property {unknown} [user]
 * @property {number} [revision]
 */

/**
 * @typedef {object} SettingsDescribeValue
 * @property {boolean} [writable]
 * @property {SettingsNamespaceView[]} [namespaces]
 */

/**
 * 生成的 `remote.settings` 命名空间服务；方法返回 `RemoteResult` 信封。
 * @typedef {object} SettingsNamespaceService
 * @property {() => Promise<any>} describe
 * @property {(ns: string, ops: SettingsOp[], revision?: number) => Promise<any>} mutate
 */

/**
 * @typedef {object} ClientContext
 * @property {(name: string) => any} get
 * @property {(fn: () => (() => void) | void, label?: string) => void} effect
 * @property {(names: string[], fn: (scoped: any) => void) => void} inject
 * @property {{ inject(name: string, fn: () => (() => void) | void): void, register(options: Record<string, unknown>, component: (props: ConfigViewProps) => any): () => void }} slots
 */

/**
 * @typedef {object} ConfigViewProps
 * @property {'summary' | 'page'} view
 */

/** @type {{ load: (spec: { id: string, factory: (load: (id: string) => any) => any }) => void }} */
const moduleLoader = /** @type {any} */ (window).__ModuleLoader__

moduleLoader.load({
  id: 'dsh-update-plugin',
  /** @param {(id: string) => any} load */
  factory(load) {
    const React = load('react')
    const h = React.createElement

    /** 文案命名空间（与包名一致，避免和别的插件撞 key）。 */
    const NS = 'dsh-update-plugin'
    /** 样式表 id：重复加载时只注入一次。 */
    const STYLE_ID = 'dsh-update-plugin-config-style'
    /** 宿主只读的本体更新提醒接口。 */
    const NOTICE_URL = '/dsh-updater/notice'
    /** 卡片确认后的仅本体升级接口。 */
    const CORE_UPGRADE_URL = '/dsh-updater/core-upgrade'
    /** 页面轮询周期；宿主自己的检查周期是小时级。 */
    const NOTICE_POLL_MS = 30_000
    /** 「稍后」的静默时长。 */
    const NOTICE_SNOOZE_MS = 24 * 3600_000
    /** 静默状态只存在当前浏览器。 */
    const NOTICE_SNOOZE_KEY = 'dsh-updater.core-notice-snooze'

    /** @type {Record<string, string>} */
    const ZH = {
      summary: '定时检查、升级范围、退出与重启方式都可以在这里改，保存后立即生效。',
      'group.check': '定时检查',
      'group.notice': '更新提醒',
      'group.scope': '升级范围',
      'group.quit': '退出与重启',
      'group.details': '执行细节',
      'field.autoCheck': '自动检查新版本',
      'hint.autoCheck': '启动 20 秒后首检，之后按间隔检查；关掉后只能用 /update 手动检查。',
      'field.intervalHours': '检查间隔',
      'hint.intervalHours': '1–168 小时。',
      'field.notifyCoreUpdate': '有新版本时显示浮层提醒',
      'hint.notifyCoreUpdate': '发现 dsh 本体新版本时，在页面右上角显示浮层卡片；只在 DSH 页面打开时可见。',
      'field.scope': '升级范围',
      'hint.scope': '全部 = 本体 + profile 插件；仍以引擎的完整预览与兼容性校验为准。',
      'scope.All': '全部（本体 + 插件）',
      'scope.Core': '仅本体',
      'scope.Plugins': '仅插件',
      'field.profiles': '限定 profile',
      'hint.profiles': '逗号分隔（如 web, desktop）；留空表示由引擎自动发现所有 profile。',
      'placeholder.profiles': 'web, desktop',
      'field.autoQuit': 'apply 后自动退出 DSH',
      'hint.autoQuit': '关掉后 /update apply 只排队，由你自己退出 DSH。',
      'field.quitDelaySeconds': '退出倒计时',
      'hint.quitDelaySeconds': '0–60 秒，留出保存手头工作的时间。',
      'field.autoRelaunch': '升级后重启 DSH',
      'hint.autoRelaunch': '关掉后升级完成需要你手动打开 DSH。',
      'field.relaunchArgs': '重启参数',
      'hint.relaunchArgs': '空格分隔，追加到重启命令（如 --port 3080）；含空格的单个参数无法在这里填写。',
      'placeholder.relaunchArgs': '--port 3080',
      'field.updaterRoot': '引擎目录',
      'hint.updaterRoot': '留空使用插件自带的 scripts/Update-Dsh.ps1；填目录时用其中的 Update-Dsh.ps1。',
      'placeholder.updaterRoot': 'D:\\tools\\dsh-updater',
      'field.waitTimeoutMinutes': '等 DSH 退出上限',
      'hint.waitTimeoutMinutes': '5–720 分钟；超过就放弃执行并写失败状态。',
      'field.keepBackups': '保留备份数',
      'hint.keepBackups': '1–30；升级成功后只保留最近 N 个备份目录。',
      'unit.hours': '小时',
      'unit.seconds': '秒',
      'unit.minutes': '分钟',
      'unit.count': '个',
      'bool.on': '开',
      'bool.off': '关',
      save: '保存',
      saving: '保存中…',
      discard: '放弃修改',
      resetDefaults: '恢复默认值',
      saved: '已保存，立即生效。',
      resetDone: '已恢复默认值。',
      saveFailed: '宿主拒绝了这次修改（可能被更高层覆盖，或某个值没通过校验）。',
      saveError: '保存失败：{message}',
      unsaved: '有未保存的修改。',
      readOnly: '当前 profile 不接受写入，只能查看这些值。',
      loading: '正在读取配置…',
      unavailableService: '读不到 settings 远端服务（浏览器与 Host 的连接还没就绪，或此部署没有配置控制器）；可以直接编辑 profile 的 cordis.patch.yml。',
      unavailableNamespace: 'settings 里没有 dsh-updater 这条目（插件可能未激活）；可以直接编辑 profile 的 cordis.patch.yml。',
      describeFailed: '读取配置失败：{message}',
      retry: '重试',
      'invalid.number': '{field} 需要填数字。',
      'invalid.range': '{field} 必须在 {min}–{max} 之间。',
      'invalid.fields': '请先修正：{fields}。',
      note: '保存写入当前 profile 的 cordis.patch.yml；这些字段都是 volatile，保存后立即生效。',
      'notice.title': 'DSH 有新版本',
      'notice.body': '新版本 {latest} 可用（当前 {current}）。',
      'notice.checkedAt': '检查于 {time}',
      'notice.scopeNote': '只升级 dsh 本体；会先完整预览并校验兼容性。',
      'notice.later': '稍后',
      'notice.upgrade': '升级本体…',
      'notice.confirm': '将先完整预览并校验兼容性，然后仅升级 dsh 本体、退出并重启 DSH。未保存的内容会中断。',
      'notice.confirmUpgrade': '确认升级',
      'notice.cancel': '取消',
      'notice.busy': '正在预览升级计划…',
      'notice.close': '关闭',
      'notice.requestFailed': '升级请求失败：{message}',
      'notice.upgradeDone': '升级已排队，请按提示保存工作。',
      'notice.stale': '版本状态已变化，请等待下一次检查后再试。',
    }

    /** @type {Record<string, string>} */
    const EN = {
      summary: 'Change the check schedule, upgrade scope, and exit/relaunch behavior here; saved values apply immediately.',
      'group.check': 'Scheduled check',
      'group.notice': 'Update notice',
      'group.scope': 'Upgrade scope',
      'group.quit': 'Exit and relaunch',
      'group.details': 'Execution details',
      'field.autoCheck': 'Check for updates automatically',
      'hint.autoCheck': 'First check 20 seconds after start, then every interval; when off, run /update yourself.',
      'field.intervalHours': 'Check interval',
      'hint.intervalHours': '1–168 hours.',
      'field.notifyCoreUpdate': 'Show an in-page notice for new versions',
      'hint.notifyCoreUpdate': 'Show a floating card at the top right when a newer dsh core is detected; visible only while a DSH page is open.',
      'field.scope': 'Upgrade scope',
      'hint.scope': 'All = harness + profile plugins; the engine still decides with its full preview and compatibility check.',
      'scope.All': 'Everything (harness + plugins)',
      'scope.Core': 'Harness only',
      'scope.Plugins': 'Plugins only',
      'field.profiles': 'Limit to profiles',
      'hint.profiles': 'Comma separated (for example web, desktop); empty lets the engine discover every profile.',
      'placeholder.profiles': 'web, desktop',
      'field.autoQuit': 'Quit DSH after apply',
      'hint.autoQuit': 'When off, /update apply only queues the upgrade; you quit DSH yourself.',
      'field.quitDelaySeconds': 'Quit countdown',
      'hint.quitDelaySeconds': '0–60 seconds, leaving time to save your work.',
      'field.autoRelaunch': 'Relaunch DSH after upgrading',
      'hint.autoRelaunch': 'When off, start DSH yourself once the upgrade finishes.',
      'field.relaunchArgs': 'Relaunch arguments',
      'hint.relaunchArgs': 'Space separated and appended to the relaunch command (for example --port 3080); a single argument containing spaces cannot be entered here.',
      'placeholder.relaunchArgs': '--port 3080',
      'field.updaterRoot': 'Engine directory',
      'hint.updaterRoot': 'Empty uses the bundled scripts/Update-Dsh.ps1; a directory must contain Update-Dsh.ps1.',
      'placeholder.updaterRoot': 'D:\\tools\\dsh-updater',
      'field.waitTimeoutMinutes': 'Wait limit for DSH to exit',
      'hint.waitTimeoutMinutes': '5–720 minutes; after that the worker gives up and records a failure.',
      'field.keepBackups': 'Backups to keep',
      'hint.keepBackups': '1–30; after a successful upgrade only the newest N backup directories remain.',
      'unit.hours': 'hours',
      'unit.seconds': 'seconds',
      'unit.minutes': 'minutes',
      'unit.count': '',
      'bool.on': 'On',
      'bool.off': 'Off',
      save: 'Save',
      saving: 'Saving…',
      discard: 'Discard changes',
      resetDefaults: 'Reset to defaults',
      saved: 'Saved. The change applies immediately.',
      resetDone: 'Defaults restored.',
      saveFailed: 'The Host refused this change (a higher layer may override it, or a value failed validation).',
      saveError: 'Saving failed: {message}',
      unsaved: 'Unsaved changes.',
      readOnly: 'This profile does not accept writes; the values are read-only here.',
      loading: 'Reading configuration…',
      unavailableService: 'The settings Remote service is unreachable (the browser-to-Host connection is not ready, or this deployment has no configuration controller); edit the profile\'s cordis.patch.yml instead.',
      unavailableNamespace: 'The settings Remote has no dsh-updater entry (the plugin may be inactive); edit the profile\'s cordis.patch.yml instead.',
      describeFailed: 'Reading the configuration failed: {message}',
      retry: 'Retry',
      'invalid.number': '{field} must be a number.',
      'invalid.range': '{field} must be between {min} and {max}.',
      'invalid.fields': 'Fix these first: {fields}.',
      note: 'Saving writes the active profile\'s cordis.patch.yml; every field is volatile, so it applies immediately.',
      'notice.title': 'A new DSH version is available',
      'notice.body': 'Version {latest} is available (you have {current}).',
      'notice.checkedAt': 'Checked at {time}',
      'notice.scopeNote': 'Upgrades only the dsh core after a full preview and compatibility check.',
      'notice.later': 'Later',
      'notice.upgrade': 'Upgrade core…',
      'notice.confirm': 'DSH will first run the full preview and compatibility check, then upgrade only the dsh core, exit, and relaunch. Unsaved content will be interrupted.',
      'notice.confirmUpgrade': 'Confirm upgrade',
      'notice.cancel': 'Cancel',
      'notice.busy': 'Previewing the upgrade plan…',
      'notice.close': 'Close',
      'notice.requestFailed': 'Upgrade request failed: {message}',
      'notice.upgradeDone': 'The upgrade is queued. Save your work as prompted.',
      'notice.stale': 'The version state changed; wait for the next check and try again.',
    }

    /**
     * 字段定义：顺序、类型与范围镜像 index.js 的 Config schema。
     * @type {Record<string, Field>}
     */
    const FIELDS = {
      autoCheck: { key: 'autoCheck', kind: 'bool' },
      intervalHours: { key: 'intervalHours', kind: 'number', min: 1, max: 168, step: 1, unit: 'unit.hours' },
      notifyCoreUpdate: { key: 'notifyCoreUpdate', kind: 'bool' },
      scope: { key: 'scope', kind: 'select', options: ['All', 'Core', 'Plugins'] },
      profiles: { key: 'profiles', kind: 'list', separator: /[,\s]+/, joinWith: ', ', placeholder: 'placeholder.profiles' },
      autoQuit: { key: 'autoQuit', kind: 'bool' },
      quitDelaySeconds: { key: 'quitDelaySeconds', kind: 'number', min: 0, max: 60, step: 1, unit: 'unit.seconds' },
      autoRelaunch: { key: 'autoRelaunch', kind: 'bool' },
      relaunchArgs: { key: 'relaunchArgs', kind: 'list', separator: /\s+/, joinWith: ' ', placeholder: 'placeholder.relaunchArgs' },
      updaterRoot: { key: 'updaterRoot', kind: 'text', placeholder: 'placeholder.updaterRoot' },
      waitTimeoutMinutes: { key: 'waitTimeoutMinutes', kind: 'number', min: 5, max: 720, step: 5, unit: 'unit.minutes' },
      keepBackups: { key: 'keepBackups', kind: 'number', min: 1, max: 30, step: 1, unit: 'unit.count' },
    }

    /** @type {Field[]} */
    const FIELD_LIST = Object.values(FIELDS)

    /** @type {{ id: string, titleKey: string, fields: string[] }[]} */
    const GROUPS = [
      { id: 'check', titleKey: 'group.check', fields: ['autoCheck', 'intervalHours'] },
      { id: 'notice', titleKey: 'group.notice', fields: ['notifyCoreUpdate'] },
      { id: 'scope', titleKey: 'group.scope', fields: ['scope', 'profiles'] },
      { id: 'quit', titleKey: 'group.quit', fields: ['autoQuit', 'quitDelaySeconds', 'autoRelaunch', 'relaunchArgs'] },
      { id: 'details', titleKey: 'group.details', fields: ['updaterRoot', 'waitTimeoutMinutes', 'keepBackups'] },
    ]

    /**
     * @param {string} template
     * @param {Record<string, string | number>} [params]
     * @returns {string}
     */
    function formatText(template, params) {
      if (!params) return template
      return template.replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
    }

    /** @type {(key: string, params?: Record<string, string | number>) => string} */
    let translate = (key, params) => formatText(ZH[key] ?? key, params)

    /**
     * 接入 client locale；拿不到 locale 服务时用中文兜底。
     * @param {any} locale Client locale service
     */
    function installLocale(locale) {
      if (!locale || typeof locale.register !== 'function' || typeof locale.bind !== 'function') return
      locale.register(NS, 'zh', ZH)
      locale.register(NS, 'en', EN)
      translate = locale.bind(NS)
    }

    // ---------------------------------------------------------------- 纯函数（表单换算）

    /**
     * 把配置值渲染成输入框里的字符串 / 布尔。
     * @param {Field} field
     * @param {unknown} value
     * @returns {string | boolean}
     */
    function displayValue(field, value) {
      if (field.kind === 'bool') return value === true
      if (value === undefined || value === null) return ''
      if (field.kind === 'list') return Array.isArray(value) ? joinItems(field, value) : String(value)
      return String(value)
    }

    /**
     * @param {Field} field
     * @param {string | boolean} raw
     * @returns {{ value: unknown } | { error: 'number' | 'range' | 'select' }}
     */
    function validateField(field, raw) {
      switch (field.kind) {
        case 'bool':
          return { value: raw === true || raw === 'true' }
        case 'number': {
          if (raw === '' || raw === undefined || raw === null) return { error: 'number' }
          const value = Number(raw)
          if (!Number.isFinite(value)) return { error: 'number' }
          if (field.min !== undefined && value < field.min) return { error: 'range' }
          if (field.max !== undefined && value > field.max) return { error: 'range' }
          return { value }
        }
        case 'select':
          return Array.isArray(field.options) && field.options.includes(String(raw))
            ? { value: String(raw) }
            : { error: 'select' }
        case 'list':
          return { value: splitItems(field, raw) }
        default:
          return { value: String(raw ?? '') }
      }
    }

    /**
     * @param {Field} field
     * @param {string | boolean} raw
     * @returns {string[]}
     */
    function splitItems(field, raw) {
      const text = typeof raw === 'string' ? raw : String(raw ?? '')
      const separator = field.separator ?? /[,\s]+/
      return text.split(separator).map(item => item.trim()).filter(Boolean)
    }

    /**
     * @param {Field} field
     * @param {unknown[]} value
     * @returns {string}
     */
    function joinItems(field, value) {
      return value.map(item => String(item)).join(field.joinWith ?? ', ')
    }

    /**
     * @param {unknown} left
     * @param {unknown} right
     * @returns {boolean}
     */
    function sameValue(left, right) {
      return JSON.stringify(left ?? null) === JSON.stringify(right ?? null)
    }

    /**
     * 比较草稿与宿主值，生成 set 操作；非法字段单独返回。
     * @param {Record<string, string | boolean> | null} draft
     * @param {Record<string, unknown>} values
     * @returns {{ ops: SettingsOp[], invalid: Field[] }}
     */
    function buildOps(draft, values) {
      /** @type {SettingsOp[]} */
      const ops = []
      /** @type {Field[]} */
      const invalid = []
      for (const field of FIELD_LIST) {
        const edited = draft !== null && Object.prototype.hasOwnProperty.call(draft, field.key)
        const raw = edited ? draft[field.key] : displayValue(field, values[field.key])
        const result = validateField(field, raw)
        if (!('value' in result)) {
          invalid.push(field)
          continue
        }
        if (!sameValue(result.value, values[field.key])) {
          ops.push({ op: 'set', path: [field.key], value: result.value })
        }
      }
      return { ops, invalid }
    }

    /**
     * 用户层里出现过的字段生成 unset，交给宿主回落到组合层（即默认值）。
     * @param {unknown} user
     * @returns {SettingsOp[]}
     */
    function resetOps(user) {
      if (user === null || typeof user !== 'object') return []
      const row = /** @type {Record<string, unknown>} */ (user)
      return FIELD_LIST
        .filter(field => Object.prototype.hasOwnProperty.call(row, field.key))
        .map(field => /** @type {SettingsOp} */ ({ op: 'unset', path: [field.key] }))
    }

    // ---------------------------------------------------------------- 本体更新浮层

    /**
     * @typedef {object} NoticeData
     * @property {string} current
     * @property {string} latest
     * @property {string} [checkedAt]
     * @property {string} fingerprint
     */

    /**
     * @typedef {object} NoticeView
     * @property {NoticeData | null} data
     * @property {boolean} confirming
     * @property {boolean} busy
     * @property {{ ok: boolean, text: string } | null} result
     * @property {string | null} hidden
     * @property {number} rev
     */

    /** @returns {NoticeView} */
    function initialNoticeView() {
      return { data: null, confirming: false, busy: false, result: null, hidden: null, rev: 0 }
    }

    /** @param {string | undefined} iso */
    function formatNoticeTime(iso) {
      const date = new Date(iso ?? '')
      if (Number.isNaN(date.getTime())) return ''
      /** @param {number} value */
      const pad = value => String(value).padStart(2, '0')
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`
    }

    /** @returns {Storage | null} */
    function noticeStorage() {
      try {
        return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
      } catch {
        return null
      }
    }

    /**
     * @param {Storage | null} storage
     * @param {string} fingerprint
     * @param {number} [now]
     * @returns {boolean}
     */
    function readNoticeSnooze(storage, fingerprint, now = Date.now()) {
      if (!storage) return false
      try {
        const raw = storage.getItem(NOTICE_SNOOZE_KEY)
        if (!raw) return false
        const value = JSON.parse(raw)
        return value !== null && typeof value === 'object'
          && value.fingerprint === fingerprint
          && typeof value.until === 'number'
          && value.until > now
      } catch {
        return false
      }
    }

    /**
     * @param {Storage | null} storage
     * @param {string} fingerprint
     * @param {number} [now]
     */
    function writeNoticeSnooze(storage, fingerprint, now = Date.now()) {
      if (!storage) return
      try {
        storage.setItem(NOTICE_SNOOZE_KEY, JSON.stringify({ fingerprint, until: now + NOTICE_SNOOZE_MS }))
      } catch {
        // 私密模式等拿不到存储时退化为只在本次渲染里隐藏，不会影响宿主检查。
      }
    }

    /**
     * 合并一次宿主轮询结果：status!='ok' 或数据畸形时保持原视图；其它情况以本次为准。
     * @param {NoticeView} view
     * @param {unknown} payload
     * @returns {NoticeView}
     */
    function nextNoticeView(view, payload) {
      if (payload === null || typeof payload !== 'object') return view
      const value = /** @type {Record<string, unknown>} */ (payload)
      if (value.enabled === false) {
        return view.data === null && !view.confirming && !view.busy && view.result === null
          ? view
          : { ...view, data: null, confirming: false, busy: false, result: null, hidden: null }
      }
      if (value.status !== 'ok') return view
      const current = typeof value.current === 'string' ? value.current : ''
      const latest = typeof value.latest === 'string' ? value.latest : ''
      if (value.available !== true || current === '' || latest === '') {
        return view.data === null && !view.confirming && !view.busy && view.result === null
          ? view
          : { ...view, data: null, confirming: false, busy: false, result: null, hidden: null }
      }
      /** @type {NoticeData} */
      const data = {
        current,
        latest,
        ...(typeof value.checkedAt === 'string' ? { checkedAt: value.checkedAt } : {}),
        fingerprint: `${current}→${latest}`,
      }
      if (view.data?.fingerprint === data.fingerprint) return { ...view, data }
      return { data, confirming: false, busy: false, result: null, hidden: null, rev: view.rev }
    }

    /**
     * 页面右上角的持续浮层卡片：有新版本才返回内容，不自动消失、不抢焦点。
     * @returns {any}
     */
    function UpdateNotice() {
      const stateHook = React.useState(initialNoticeView())
      const view = stateHook[0]
      const setView = stateHook[1]

      React.useEffect(() => {
        if (typeof window === 'undefined' || typeof window.fetch !== 'function') return
        let alive = true
        /** @type {number | undefined} */
        let timer

        /** @param {unknown} payload */
        function receive(payload) {
          setView((/** @type {NoticeView} */ previous) => nextNoticeView(previous, payload))
        }

        async function poll() {
          try {
            const response = await window.fetch(NOTICE_URL, {
              credentials: 'same-origin',
              cache: 'no-store',
              headers: { accept: 'application/json' },
            })
            if (!response.ok) return
            const payload = await response.json()
            if (alive) receive(payload)
          } catch {
            // 网络/解析失败不催生额外提示；保留当前卡片，等下一次轮询。
          }
        }

        function onVisibility() {
          if (document.visibilityState === 'visible') void poll()
        }
        function onStorage(/** @type {StorageEvent} */ event) {
          if (event.key !== NOTICE_SNOOZE_KEY) return
          setView((/** @type {NoticeView} */ previous) => ({ ...previous, rev: previous.rev + 1 }))
        }

        void poll()
        timer = window.setInterval(() => { void poll() }, NOTICE_POLL_MS)
        if (typeof window.addEventListener === 'function') {
          window.addEventListener('focus', poll)
          window.addEventListener('storage', onStorage)
        }
        if (typeof document.addEventListener === 'function') {
          document.addEventListener('visibilitychange', onVisibility)
        }
        return () => {
          alive = false
          window.clearInterval(timer)
          if (typeof window.removeEventListener === 'function') {
            window.removeEventListener('focus', poll)
            window.removeEventListener('storage', onStorage)
          }
          if (typeof document.removeEventListener === 'function') {
            document.removeEventListener('visibilitychange', onVisibility)
          }
        }
      }, [])

      const data = view.data
      if (data === null) return null
      const storage = noticeStorage()
      if (view.hidden === data.fingerprint || readNoticeSnooze(storage, data.fingerprint, Date.now())) return null

      function later() {
        if (data === null) return
        writeNoticeSnooze(storage, data.fingerprint, Date.now())
        const persisted = readNoticeSnooze(storage, data.fingerprint, Date.now())
        setView((/** @type {NoticeView} */ previous) => ({
          ...previous,
          confirming: false,
          hidden: persisted ? null : data.fingerprint,
          rev: previous.rev + 1,
        }))
      }

      function startUpgrade() {
        setView((/** @type {NoticeView} */ previous) => ({ ...previous, confirming: true, result: null }))
      }

      function cancelUpgrade() {
        setView((/** @type {NoticeView} */ previous) => ({ ...previous, confirming: false }))
      }

      async function confirmUpgrade() {
        if (data === null || view.busy) return
        setView((/** @type {NoticeView} */ previous) => ({ ...previous, confirming: false, busy: true, result: null }))
        try {
          const response = await window.fetch(CORE_UPGRADE_URL, {
            method: 'POST',
            credentials: 'same-origin',
            headers: { 'content-type': 'application/json', accept: 'application/json' },
            body: JSON.stringify({ expectedLatest: data.latest }),
          })
          let payload = null
          try { payload = await response.json() } catch {}
          if (!response.ok) {
            const message = payload !== null && typeof payload === 'object' && typeof payload.message === 'string' && payload.message !== ''
              ? payload.message
              : response.status === 409
                ? translate('notice.stale')
                : `HTTP ${response.status}`
            setView((/** @type {NoticeView} */ previous) => ({
              ...previous, busy: false, result: { ok: false, text: translate('notice.requestFailed', { message }) },
            }))
            return
          }
          const text = payload !== null && typeof payload === 'object' && typeof payload.text === 'string' && payload.text !== ''
            ? payload.text
            : translate('notice.upgradeDone')
          const ok = !(payload !== null && typeof payload === 'object' && payload.kind === 'error')
          setView((/** @type {NoticeView} */ previous) => ({ ...previous, busy: false, result: { ok, text } }))
        } catch (/** @type {any} */ error) {
          setView((/** @type {NoticeView} */ previous) => ({
            ...previous,
            busy: false,
            result: { ok: false, text: translate('notice.requestFailed', { message: String(error?.message ?? error) }) },
          }))
        }
      }

      const when = formatNoticeTime(data.checkedAt)
      /** @type {any[]} */
      const content = [
        h('div', { className: 'dsh-upd-notice__content', key: 'content' },
          h('h2', { className: 'dsh-upd-notice__title' }, translate('notice.title')),
          h('p', { className: 'dsh-upd-notice__body' }, translate('notice.body', { current: data.current, latest: data.latest })),
          when ? h('p', { className: 'dsh-upd-notice__meta' }, translate('notice.checkedAt', { time: when })) : null),
      ]
      /** @type {any[]} */
      let actions = []
      if (view.busy) {
        content.push(h('p', { className: 'dsh-upd-notice__status', role: 'status', key: 'busy' }, translate('notice.busy')))
      } else if (view.result !== null) {
        content.push(h('p', {
          className: `dsh-upd-notice__result ${view.result.ok ? 'dsh-upd-notice__result--ok' : 'dsh-upd-notice__result--error'}`,
          role: 'status',
          key: 'result',
        }, view.result.text))
        actions = [h('button', { type: 'button', className: 'dsh-upd__btn', onClick: later, key: 'close' }, translate('notice.close'))]
      } else if (view.confirming) {
        content.push(h('p', { className: 'dsh-upd-notice__confirm', key: 'confirm' }, translate('notice.confirm')))
        actions = [
          h('button', { type: 'button', className: 'dsh-upd__btn', onClick: cancelUpgrade, key: 'cancel' }, translate('notice.cancel')),
          h('button', { type: 'button', className: 'dsh-upd__btn dsh-upd__btn--primary', onClick: confirmUpgrade, key: 'confirm' }, translate('notice.confirmUpgrade')),
        ]
      } else {
        content.push(h('p', { className: 'dsh-upd-notice__meta', key: 'scope' }, translate('notice.scopeNote')))
        actions = [
          h('button', { type: 'button', className: 'dsh-upd__btn', onClick: later, key: 'later' }, translate('notice.later')),
          h('button', { type: 'button', className: 'dsh-upd__btn dsh-upd__btn--primary', onClick: startUpgrade, key: 'upgrade' }, translate('notice.upgrade')),
        ]
      }
      if (actions.length > 0) content.push(h('div', { className: 'dsh-upd-notice__actions', key: 'actions' }, actions))
      return h('section', { className: 'dsh-upd-notice', 'aria-label': translate('notice.title') }, content)
    }

    // ---------------------------------------------------------------- 宿主 settings 访问

    /** 本插件在 profile 里的条目 id，同时是 settings 命名空间。 */
    const NAMESPACE = 'dsh-updater'
    /** 浏览器侧 Remote 根服务的 ctx 键（事件订阅在它上面）。 */
    const REMOTE_SERVICE = 'remote'
    /** settings 命名空间的远端服务键（DSH 0.4 起关联服务键用冒号），由 api-remotes 的 contribution 安装。 */
    const SETTINGS_SERVICE = 'remote:settings'
    /** @type {ClientContext | null} */
    let hostContext = null

    /**
     * @param {any} error
     * @returns {string}
     */
    function messageOf(error) {
      return String(error?.message ?? error)
    }

    /**
     * 取远端句柄：根服务管事件订阅，`remote.settings` 命名空间服务管读写。
     * @returns {{ remote: any, settings: any } | undefined}
     */
    function getRemoteHandles() {
      if (hostContext === null) return undefined
      let remote
      try { remote = /** @type {any} */ (hostContext).remote } catch {}
      if (!remote && typeof hostContext.get === 'function') {
        try { remote = hostContext.get(REMOTE_SERVICE) } catch {}
      }
      if (!remote) return undefined
      let settings
      try { settings = remote.settings } catch {}
      if (!settings && typeof hostContext.get === 'function') {
        try { settings = hostContext.get(SETTINGS_SERVICE) } catch {}
      }
      return { remote, settings }
    }

    /**
     * Remote 方法一律回 `{ ok, value } | { ok: false, error }` 信封；兼容直接回值的情况。
     * @param {any} result
     * @returns {{ ok: true, value: any } | { ok: false, message: string }}
     */
    function unwrapResult(result) {
      if (result !== null && typeof result === 'object' && 'ok' in result) {
        return result.ok === true
          ? { ok: true, value: result.value }
          : { ok: false, message: messageOf(result.error) }
      }
      return { ok: true, value: result }
    }

    /**
     * @param {SettingsDescribeValue} described
     * @returns {FormSnapshot}
     */
    function stateFromDescribe(described) {
      const namespaces = Array.isArray(described?.namespaces) ? described.namespaces : []
      const view = namespaces.find(item => item !== null && typeof item === 'object' && item.ns === NAMESPACE)
      if (!view) return { status: 'unavailable' }
      return {
        status: 'ready',
        value: view.value !== null && typeof view.value === 'object' ? view.value : {},
        user: view.user,
        revision: view.revision,
        writable: described?.writable === true,
      }
    }

    /**
     * @param {SettingsNamespaceView} view
     * @param {FormSnapshot} previous
     * @returns {FormSnapshot}
     */
    function stateFromView(view, previous) {
      return {
        status: 'ready',
        value: view?.value !== null && typeof view?.value === 'object' ? view.value : {},
        user: view?.user,
        revision: view?.revision,
        writable: previous?.writable === true,
      }
    }

    // ---------------------------------------------------------------- 组件

    /** @param {{ className?: string, role?: string, children?: any }} props */
    function notice(props) {
      return h('p', { className: `dsh-upd__notice ${props.className ?? ''}`.trim(), role: props.role ?? 'status' }, props.children)
    }

    /** @type {(props: ConfigViewProps) => any} */
    function BundleConfigView(props) {
      if (props.view === 'summary') return translate('summary')
      return h(RemoteConfigForm, null)
    }

    /**
     * 组合包页面不提供宿主表单，所以自己经远端 settings API 读改。
     * 值来自 `describe()` 里 `dsh-updater` 那条 namespace；保存走 `mutate`。
     */
    function RemoteConfigForm() {
      const [state, setState] = React.useState({ status: 'loading' })
      const [attempt, setAttempt] = React.useState(0)

      React.useEffect(() => {
        let alive = true
        const handles = getRemoteHandles()
        if (!handles || !handles.settings || typeof handles.settings.describe !== 'function') {
          setState({ status: 'no-service' })
          return
        }
        Promise.resolve(handles.settings.describe()).then((raw) => {
          if (!alive) return
          const result = unwrapResult(raw)
          if (!result.ok) {
            setState({ status: 'error', error: result.message })
            return
          }
          setState(stateFromDescribe(result.value))
        }, (/** @type {any} */ error) => {
          if (alive) setState({ status: 'error', error: messageOf(error) })
        })
        return () => { alive = false }
      }, [attempt])

      React.useEffect(() => {
        const handles = getRemoteHandles()
        if (!handles || !handles.remote || typeof handles.remote.$on !== 'function') return
        return handles.remote.$on('settings/document-updated', (/** @type {string} */ ns) => {
          if (ns === NAMESPACE) setAttempt((/** @type {number} */ value) => value + 1)
        })
      }, [])

      /** @type {(ops: SettingsOp[], revision?: number) => Promise<boolean>} */
      function mutate(ops, revision) {
        const handles = getRemoteHandles()
        if (!handles || !handles.settings || typeof handles.settings.mutate !== 'function') {
          return Promise.reject(new Error(translate('unavailableService')))
        }
        return Promise.resolve(handles.settings.mutate(NAMESPACE, ops, revision)).then((raw) => {
          const result = unwrapResult(raw)
          if (!result.ok) throw new Error(result.message)
          setState((/** @type {FormSnapshot} */ previous) => stateFromView(result.value, previous))
          return true
        })
      }

      if (state.status === 'loading') return notice({ children: translate('loading') })
      if (state.status === 'no-service') return notice({ children: translate('unavailableService') })
      if (state.status === 'unavailable') return notice({ children: translate('unavailableNamespace') })
      if (state.status === 'error') {
        return h('div', { className: 'dsh-upd__message' },
          notice({ className: 'dsh-upd__notice--error', children: translate('describeFailed', { message: String(state.error ?? '') }) }),
          h('button', { type: 'button', className: 'dsh-upd__btn', onClick: () => setAttempt((/** @type {number} */ value) => value + 1) }, translate('retry')))
      }
      return h(ConfigFormBody, { state, mutate })
    }

    /** @param {{ state: FormSnapshot, mutate: (ops: SettingsOp[], revision?: number) => Promise<boolean> }} props */
    function ConfigFormBody(props) {
      const state = props.state
      const mutate = props.mutate
      const values = state.value ?? {}
      const writable = state.writable === true

      /** @type {[Record<string, string | boolean> | null, (next: Record<string, string | boolean> | null) => void]} */
      const draftState = React.useState(null)
      const draft = draftState[0]
      const setDraft = draftState[1]
      const busyState = React.useState(false)
      const busy = busyState[0]
      const setBusy = busyState[1]
      /** @type {[{ ok: boolean, text: string } | null, (next: { ok: boolean, text: string } | null) => void]} */
      const resultState = React.useState(null)
      const result = resultState[0]
      const setResult = resultState[1]

      const current = buildOps(draft, values)
      const invalidKeys = current.invalid.map(field => field.key)
      const dirty = current.ops.length > 0 || current.invalid.length > 0
      const reset = resetOps(state.user)
      const disabled = busy || !writable

      /**
       * @param {Field} field
       * @param {string | boolean} raw
       */
      function edit(field, raw) {
        setDraft({ ...(draft ?? {}), [field.key]: raw })
        setResult(null)
      }

      /**
       * @param {SettingsOp[]} ops
       * @param {string} successText
       */
      function submit(ops, successText) {
        if (ops.length === 0) {
          setDraft(null)
          setResult(null)
          return
        }
        setBusy(true)
        setResult(null)
        Promise.resolve(mutate(ops, state.revision)).then((accepted) => {
          setBusy(false)
          if (accepted) {
            setDraft(null)
            setResult({ ok: true, text: successText })
          } else {
            setResult({ ok: false, text: translate('saveFailed') })
          }
        }, (error) => {
          setBusy(false)
          setResult({ ok: false, text: translate('saveError', { message: String(error?.message ?? error) }) })
        })
      }

      function save() {
        if (current.invalid.length > 0) {
          const names = current.invalid.map(field => translate(`field.${field.key}`)).join('、')
          setResult({ ok: false, text: translate('invalid.fields', { fields: names }) })
          return
        }
        submit(current.ops, translate('saved'))
      }

      /**
       * @param {Field} field
       * @returns {any}
       */
      function renderControl(field) {
        const id = `dsh-upd-${field.key}`
        const hintId = `${id}-hint`
        const raw = draft !== null && Object.prototype.hasOwnProperty.call(draft, field.key)
          ? draft[field.key]
          : displayValue(field, values[field.key])
        const classes = ['dsh-upd__input']
        if (invalidKeys.includes(field.key)) classes.push('dsh-upd__input--invalid')
        if (field.kind === 'bool' || field.kind === 'number') classes.push('dsh-upd__input--narrow')
        if (field.kind === 'select' || field.kind === 'bool') classes.push('dsh-upd__input--select')
        const className = classes.join(' ')
        const common = {
          id,
          className,
          disabled,
          'aria-describedby': hintId,
          'aria-invalid': invalidKeys.includes(field.key) ? 'true' : undefined,
        }

        if (field.kind === 'bool') {
          const value = raw === true || raw === 'true' ? 'true' : 'false'
          return h('select', { ...common, value, onChange: (/** @type {any} */ event) => edit(field, event.target.value === 'true') },
            h('option', { value: 'true' }, translate('bool.on')),
            h('option', { value: 'false' }, translate('bool.off')))
        }
        if (field.kind === 'select') {
          const value = String(raw ?? '')
          return h('select', { ...common, value, onChange: (/** @type {any} */ event) => edit(field, event.target.value) },
            (field.options ?? []).map(option => h('option', { key: option, value: option }, translate(`scope.${option}`))))
        }
        if (field.kind === 'number') {
          return h('div', { className: 'dsh-upd__row' },
            h('input', {
              ...common,
              type: 'number',
              inputMode: 'numeric',
              value: String(raw ?? ''),
              min: field.min,
              max: field.max,
              step: field.step,
              onChange: (/** @type {any} */ event) => edit(field, event.target.value),
            }),
            field.unit ? h('span', { className: 'dsh-upd__unit' }, translate(field.unit)) : null)
        }
        return h('input', {
          ...common,
          type: 'text',
          value: String(raw ?? ''),
          placeholder: field.placeholder ? translate(field.placeholder) : undefined,
          onChange: (/** @type {any} */ event) => edit(field, event.target.value),
        })
      }

      /**
       * @param {Field} field
       * @returns {any}
       */
      function renderField(field) {
        const hintId = `dsh-upd-${field.key}-hint`
        return h('div', { className: 'dsh-upd__field', key: field.key },
          h('label', { className: 'dsh-upd__label', htmlFor: `dsh-upd-${field.key}` }, translate(`field.${field.key}`)),
          renderControl(field),
          h('p', { className: 'dsh-upd__hint', id: hintId }, translate(`hint.${field.key}`)))
      }

      /** @type {string} */
      let statusText = ''
      if (busy) statusText = translate('saving')
      else if (result) statusText = result.text
      else if (!writable) statusText = translate('readOnly')
      else if (dirty) statusText = translate('unsaved')
      const statusClass = result === null
        ? 'dsh-upd__status'
        : `dsh-upd__status dsh-upd__status--${result.ok ? 'success' : 'error'}`

      return h('div', { className: 'dsh-upd' },
        !writable ? notice({ children: translate('readOnly') }) : null,
        GROUPS.map(group => h('section', { className: 'dsh-upd__group', key: group.id },
          h('h3', { className: 'dsh-upd__group-title' }, translate(group.titleKey)),
          group.fields.map(key => renderField(FIELDS[key])))),
        h('div', { className: 'dsh-upd__footer' },
          h('p', { className: statusClass, role: 'status' }, statusText),
          h('div', { className: 'dsh-upd__actions' },
            h('button', {
              type: 'button',
              className: 'dsh-upd__btn',
              disabled: disabled || reset.length === 0,
              onClick: () => submit(reset, translate('resetDone')),
            }, translate('resetDefaults')),
            h('button', {
              type: 'button',
              className: 'dsh-upd__btn',
              disabled: busy || draft === null,
              onClick: () => { setDraft(null); setResult(null) },
            }, translate('discard')),
            h('button', {
              type: 'button',
              className: 'dsh-upd__btn dsh-upd__btn--primary',
              disabled: disabled || !dirty,
              onClick: save,
            }, translate('save')))),
        h('p', { className: 'dsh-upd__note' }, translate('note')))
    }

    // ---------------------------------------------------------------- 样式

    const CSS = `
.dsh-upd{display:flex;flex-direction:column;gap:20px;color:var(--dsw-alias-label-primary)}
.dsh-upd__group{display:flex;flex-direction:column;gap:14px}
.dsh-upd__group-title{margin:0;font-size:12px;font-weight:600;line-height:1.5;letter-spacing:.02em;color:var(--dsw-alias-label-tertiary)}
.dsh-upd__field{display:flex;flex-direction:column;gap:5px}
.dsh-upd__label{font-size:13px;font-weight:500;line-height:1.5;color:var(--dsw-alias-label-primary)}
.dsh-upd__row{display:flex;align-items:center;gap:8px}
.dsh-upd__input{width:100%;box-sizing:border-box;padding:6px 10px;font:inherit;font-size:13px;line-height:20px;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-layer-3);border:1px solid var(--dsw-alias-border-l2);border-radius:8px}
.dsh-upd__input:focus{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px;border-color:var(--dsw-alias-brand-primary)}
.dsh-upd__input:disabled{opacity:.55;cursor:not-allowed}
.dsh-upd__input--select{cursor:pointer}
.dsh-upd__input--narrow{width:130px;flex:none}
.dsh-upd__input--invalid{border-color:var(--dsw-alias-label-error)}
.dsh-upd__unit{flex:none;font-size:12px;color:var(--dsw-alias-label-tertiary)}
.dsh-upd__hint{margin:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary)}
.dsh-upd__notice{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-tertiary)}
.dsh-upd__notice--error{color:var(--dsw-alias-label-error)}
.dsh-upd__message{display:flex;flex-direction:column;align-items:flex-start;gap:10px}
.dsh-upd__status{margin:0;min-width:0;font-size:12px;line-height:1.5;color:var(--dsw-alias-label-tertiary);overflow-wrap:anywhere}
.dsh-upd__status--error{color:var(--dsw-alias-label-error)}
.dsh-upd__status--success{color:var(--dsw-alias-state-success-primary)}
.dsh-upd__footer{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l2)}
.dsh-upd__actions{display:flex;flex:none;gap:8px}
.dsh-upd__btn{appearance:none;font:inherit;font-size:13px;font-weight:500;line-height:20px;padding:5px 14px;border:1px solid transparent;border-radius:8px;cursor:pointer;color:var(--dsw-alias-label-primary);background:var(--dsw-alias-bg-module-platform);transition:background .16s,opacity .16s}
.dsh-upd__btn:disabled{cursor:not-allowed;opacity:.5}
.dsh-upd__btn:focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:-2px}
.dsh-upd__btn--primary{background:var(--dsw-alias-brand-primary);color:var(--dsw-alias-bg-layer-1)}
.dsh-upd__btn--primary:disabled{background:var(--dsw-alias-bg-module-platform);color:var(--dsw-alias-label-tertiary)}
.dsh-upd__note{margin:0;font-size:12px;line-height:1.6;color:var(--dsw-alias-label-tertiary)}
.dsh-upd-notice{position:absolute;top:calc(var(--dsh-frame-chrome-top,0px) + 84px);right:16px;z-index:900;box-sizing:border-box;display:flex;flex-direction:column;gap:10px;width:min(340px,calc(100% - 32px));padding:16px;border-radius:var(--dsw-radius-lg);background:var(--dsw-alias-bg-layer-2);color:var(--dsw-alias-label-primary);box-shadow:var(--dsw-shadow-lv3);font-size:13px;line-height:20px}
.dsh-upd-notice__content{display:flex;flex-direction:column;gap:4px}
.dsh-upd-notice__title{margin:0;font-size:14px;font-weight:500;line-height:22px}
.dsh-upd-notice__body{margin:0;color:var(--dsw-alias-label-primary)}
.dsh-upd-notice__meta{margin:0;color:var(--dsw-alias-label-tertiary);font-size:12px;line-height:18px}
.dsh-upd-notice__confirm,.dsh-upd-notice__status{margin:0;color:var(--dsw-alias-label-secondary)}
.dsh-upd-notice__result{margin:0;max-height:160px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;color:var(--dsw-alias-label-secondary)}
.dsh-upd-notice__result--error{color:var(--dsw-alias-label-error)}
.dsh-upd-notice__actions{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:8px}
@media (max-width:480px){.dsh-upd-notice{left:12px;right:12px;width:auto}}
`

    /**
     * @param {ClientContext} ctx
     */
    function apply(ctx) {
      hostContext = ctx
      const locale = typeof ctx.get === 'function' ? ctx.get('locale') : undefined
      if (locale) installLocale(locale)
      else if (typeof ctx.inject === 'function') ctx.inject(['locale'], (scoped) => installLocale(scoped.locale))

      ctx.effect(() => {
        if (typeof document === 'undefined') return
        if (document.getElementById(STYLE_ID)) return
        const tag = document.createElement('style')
        tag.id = STYLE_ID
        tag.dataset.plugin = 'dsh-update-plugin'
        tag.textContent = CSS
        document.head.appendChild(tag)
        return () => { tag.remove() }
      }, 'dsh-updater: config stylesheet')

      ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register({
        name: 'plugins.bundle.config',
        key: 'dsh-update-plugin',
      }, BundleConfigView))

      ctx.slots.inject('shell.overlay', () => ctx.slots.register({
        name: 'shell.overlay',
        id: 'dsh-updater.core-notice',
        order: 10,
      }, UpdateNotice))
    }

    return {
      inject: ['slots', REMOTE_SERVICE, SETTINGS_SERVICE],
      apply,
      /** 离线测试用的纯函数；DSH 只读取 inject / apply。 */
      helpers: {
        buildOps, resetOps, validateField, displayValue, splitItems, joinItems, stateFromDescribe, stateFromView, FIELDS, GROUPS,
        initialNoticeView, nextNoticeView, readNoticeSnooze, writeNoticeSnooze, formatNoticeTime, UpdateNotice,
      },
    }
  },
})
