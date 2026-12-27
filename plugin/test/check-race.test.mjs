// 宿主侧检查状态的并发回归测试：启动后的自动检查还在进行时执行 `/update --refresh`，
// 必须等那次检查结束并拿到新结果，不能把内存里的旧缓存当成「强制刷新」的结果。
// 运行：npm run test:host（在 plugin/ 下）。
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'

const home = mkdtempSync(join(tmpdir(), 'dsh-updater-check-race-'))
process.env.DSH_HOME = home

let releaseFetch
const fetchGate = new Promise((resolve) => { releaseFetch = resolve })
let fetchStarted
const fetchStartedPromise = new Promise((resolve) => { fetchStarted = resolve })

try {
  const profileDir = join(home, 'profiles', 'web')
  const pluginDir = join(profileDir, 'node_modules', 'dsh-update-plugin')
  mkdirSync(pluginDir, { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({
    dependencies: { 'dsh-update-plugin': '^0.1.6' },
  }))
  writeFileSync(join(pluginDir, 'package.json'), JSON.stringify({
    name: 'dsh-update-plugin',
    version: '0.1.6',
  }))
  const anchor = join(home, 'dsh', 'package.json')
  mkdirSync(join(home, 'dsh'), { recursive: true })
  writeFileSync(anchor, JSON.stringify({ version: '0.3.0-rc.4' }))

  // 重启后的旧缓存：还写着升级前的 0.1.5，且仍在 10 分钟有效期内。
  const backupDir = join(home, '.dsh-update-backups')
  mkdirSync(backupDir, { recursive: true })
  writeFileSync(join(backupDir, 'latest-check.json'), JSON.stringify({
    schemaVersion: 1,
    checkedAt: new Date().toISOString(),
    core: { current: '0.3.0-rc.4', latest: '0.3.0-rc.4' },
    profiles: { web: [{ pkg: 'dsh-update-plugin', current: '0.1.5', latest: '0.1.6' }] },
    updateAvailable: true,
    error: null,
  }))

  globalThis.fetch = async (url) => {
    fetchStarted()
    await fetchGate
    const latest = String(url).includes('dsh-update-plugin') ? '0.1.6' : '0.3.0-rc.4'
    return { ok: true, json: async () => ({ 'dist-tags': { latest } }) }
  }

  let command
  const timeouts = []
  const ctx = {
    get(name) {
      if (name === 'commands') return { register(definition) { command = definition } }
      if (name === 'profileContext') return { name: 'web', dir: profileDir, installAnchor: anchor }
      return undefined
    },
    interval() {},
    timeout(fn, ms) { timeouts.push({ fn, ms }) },
    on() {},
    inject() {},
  }

  const { apply } = await import('../index.js')
  apply(ctx, {
    autoCheck: true,
    intervalHours: 6,
    notifyCoreUpdate: true,
    autoQuit: true,
    quitDelaySeconds: 5,
    scope: 'All',
    profiles: [],
    autoRelaunch: true,
    relaunchArgs: [],
    updaterRoot: '',
    waitTimeoutMinutes: 120,
    keepBackups: 5,
  })

  // 触发「启动 20 秒后的自动检查」，让它卡在 registry 请求上。
  const startup = timeouts.find(({ ms }) => ms === 20_000)?.fn
  assert.equal(typeof startup, 'function', '应注册启动后自动检查的定时器')
  startup()
  await Promise.race([
    fetchStartedPromise,
    new Promise((_, reject) => setTimeout(() => reject(new Error('检查未发起请求')), 10_000)),
  ])

  // 自动检查尚未完成时强制刷新。
  const pending = command.handler({ rawInput: '--refresh' })
  releaseFetch()
  const result = await pending

  assert.equal(result.kind, 'success', result.text)
  assert.match(result.text, /所有内容都已是最新（插件 1 个）/, result.text)
  assert.doesNotMatch(result.text, /0\.1\.5/, `强制刷新返回了旧缓存：\n${result.text}`)
  console.log('PASS host check race: --refresh 复用进行中的检查并返回新结果')
} finally {
  releaseFetch?.()
  rmSync(home, { recursive: true, force: true })
}
