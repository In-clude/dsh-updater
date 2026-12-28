// 本体更新提醒的宿主侧测试：不启动 webServer、不跑升级引擎。
// 用 fake 路由注册验证授权/方法/版本校验，以及提醒判定使用的当前版本是实时读取的。
import assert from 'node:assert/strict'
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Readable } from 'node:stream'

import { coreUpdateNotice } from '../checker.js'

const home = mkdtempSync(join(tmpdir(), 'dsh-updater-notice-'))
process.env.DSH_HOME = home

const owner = { principal: { kind: 'owner' } }
const guest = { principal: { kind: 'guest' } }

function makeRequest({ method = 'GET', headers = {}, body } = {}) {
  if (body === undefined) return { method, headers }
  const req = Readable.from([Buffer.from(typeof body === 'string' ? body : JSON.stringify(body))])
  req.method = method
  req.headers = headers
  return req
}

async function invoke(route, options = {}) {
  const req = makeRequest(options)
  const res = {
    statusCode: 200,
    headers: {},
    body: '',
    setHeader(name, value) { this.headers[String(name).toLowerCase()] = String(value) },
    end(text = '') { this.body = String(text) },
  }
  await route.handler(req, res, options.peer === undefined ? owner : options.peer)
  let json
  try { json = JSON.parse(res.body) } catch {}
  return { status: res.statusCode, headers: res.headers, json, text: res.body }
}

try {
  // ---- 纯判定 ---------------------------------------------------------------
  const okState = { core: { current: '0.3.0-rc.5', latest: '0.3.0-rc.6' } }
  assert.equal(coreUpdateNotice(undefined, '0.3.0-rc.5'), undefined)
  assert.equal(coreUpdateNotice({ ...okState, error: 'registry 不可达' }, '0.3.0-rc.5'), undefined)
  assert.equal(coreUpdateNotice(okState, undefined), undefined)
  assert.equal(coreUpdateNotice({ core: { latest: '0.3.0-rc.5' } }, '0.3.0-rc.5'), undefined)
  assert.equal(coreUpdateNotice({ core: { latest: '' } }, '0.3.0-rc.5'), undefined)
  assert.deepEqual(coreUpdateNotice(okState, '0.3.0-rc.5'), { current: '0.3.0-rc.5', latest: '0.3.0-rc.6' })
  // 检查文件里的 core.current 已过时，仍以传入的实时安装版本为准。
  assert.equal(coreUpdateNotice(okState, '0.3.0-rc.6'), undefined)

  // ---- fake profile / 检查状态 / webServer 路由 ------------------------------
  const profileDir = join(home, 'profiles', 'web')
  const pluginDir = join(profileDir, 'node_modules', 'dsh-update-plugin')
  const anchor = join(home, 'dsh', 'package.json')
  const backupRoot = join(home, '.dsh-update-backups')
  mkdirSync(pluginDir, { recursive: true })
  mkdirSync(join(home, 'dsh'), { recursive: true })
  mkdirSync(backupRoot, { recursive: true })
  writeFileSync(join(profileDir, 'package.json'), JSON.stringify({ dependencies: { 'dsh-update-plugin': '^0.1.8' } }))
  writeFileSync(join(pluginDir, 'package.json'), JSON.stringify({ name: 'dsh-update-plugin', version: '0.1.8' }))
  writeFileSync(anchor, JSON.stringify({ version: '0.3.0-rc.5' }))
  writeFileSync(join(backupRoot, 'latest-check.json'), JSON.stringify({
    schemaVersion: 1,
    checkedAt: new Date().toISOString(),
    core: { current: '0.3.0-rc.5', latest: '0.3.0-rc.6' },
    profiles: { web: [] },
    updateAvailable: true,
    error: null,
  }))

  const routes = []
  const config = { notifyCoreUpdate: true }
  const ctx = {
    get(name) {
      if (name === 'profileContext') return { name: 'web', dir: profileDir, installAnchor: anchor }
      return undefined
    },
    interval() {},
    timeout() {},
    on() {},
    inject(deps, callback) {
      assert.deepEqual(deps, ['webServer'])
      callback({
        webServer: {
          register(route) {
            routes.push(route)
            return () => {}
          },
        },
        effect(callback) {
          const dispose = callback()
          assert.equal(typeof dispose, 'function')
        },
      })
    },
  }

  const { apply, inject } = await import('../index.js')
  assert.deepEqual(inject, ['std:timer'], 'DSH 0.4 起 timer 服务键是 std:timer')
  apply(ctx, config)
  assert.equal(routes.length, 2, '应注册通知与核心升级两个路由')
  const noticeRoute = routes.find(route => route.path === '/dsh-updater/notice')
  const upgradeRoute = routes.find(route => route.path === '/dsh-updater/core-upgrade')
  assert.ok(noticeRoute && upgradeRoute)
  assert.equal(noticeRoute.kind, 'exact')
  assert.equal(noticeRoute.auth, 'required')
  assert.equal(upgradeRoute.auth, 'required')
  assert.equal(typeof noticeRoute.handler, 'function')
  assert.equal(typeof upgradeRoute.handler, 'function')

  // GET /notice：owner 读到实时安装版本 vs 最近检查 latest。
  const notice = await invoke(noticeRoute)
  assert.equal(notice.status, 200)
  assert.equal(notice.headers['cache-control'], 'no-store')
  assert.equal(notice.json.enabled, true)
  assert.equal(notice.json.status, 'ok')
  assert.equal(notice.json.available, true)
  assert.equal(notice.json.current, '0.3.0-rc.5')
  assert.equal(notice.json.latest, '0.3.0-rc.6')

  // 非 owner 不能读到提醒；非 GET 被拒绝。
  assert.equal((await invoke(noticeRoute, { peer: guest })).status, 403)
  assert.equal((await invoke(noticeRoute, { method: 'POST' })).status, 405)

  // 配置关闭只影响提醒，不改检查状态。
  config.notifyCoreUpdate = false
  const disabled = await invoke(noticeRoute)
  assert.equal(disabled.status, 200)
  assert.equal(disabled.json.enabled, false)
  assert.equal(disabled.json.available, false)
  config.notifyCoreUpdate = true

  // 升级后当前安装版本已是 latest：旧检查文件的 current 过期也不会误报。
  writeFileSync(anchor, JSON.stringify({ version: '0.3.0-rc.6' }))
  const afterUpgrade = await invoke(noticeRoute)
  assert.equal(afterUpgrade.status, 200)
  assert.equal(afterUpgrade.json.available, false, JSON.stringify(afterUpgrade.json))
  writeFileSync(anchor, JSON.stringify({ version: '0.3.0-rc.5' }))

  // POST /core-upgrade 的无副作用拒绝分支。
  const jsonHeaders = {
    'content-type': 'application/json; charset=utf-8',
    origin: 'http://127.0.0.1:3080',
    host: '127.0.0.1:3080',
  }
  const post = (overrides = {}) => invoke(upgradeRoute, {
    method: 'POST',
    headers: jsonHeaders,
    body: { expectedLatest: '0.3.0-rc.6' },
    ...overrides,
  })
  assert.equal((await post({ peer: guest })).status, 403)
  assert.equal((await invoke(upgradeRoute)).status, 405)
  assert.equal((await post({ headers: { ...jsonHeaders, 'content-type': 'text/plain' } })).status, 415)
  assert.equal((await post({ headers: { ...jsonHeaders, origin: 'http://evil.invalid' } })).status, 403)
  assert.equal((await post({ body: '{bad' })).status, 400)
  assert.equal((await post({ body: {} })).status, 400)
  const stale = await post({ body: { expectedLatest: '0.3.0-rc.4' } })
  assert.equal(stale.status, 409)
  assert.equal(stale.json.code, 'dsh-updater/version-changed')

  // 以上拒绝都没有触发升级：还没生成 job / 升级状态文件。
  const { readdirSync } = await import('node:fs')
  const logDir = join(backupRoot, 'logs')
  const leftovers = (() => { try { return readdirSync(logDir) } catch { return [] } })()
  assert.deepEqual(leftovers, [], `拒绝分支不应写升级文件：${leftovers.join(', ')}`)

  console.log('PASS host notice: 判定、owner 路由、配置关闭、升级后旧缓存、升级请求拒绝分支')
} finally {
  rmSync(home, { recursive: true, force: true })
}
