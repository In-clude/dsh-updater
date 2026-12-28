<div align="center">
  <img src="https://raw.githubusercontent.com/In-clude/dsh-updater/main/plugin/icon.svg" width="64" height="64" alt="dsh-update-plugin 图标" />
  <h1>dsh-update-plugin</h1>
  <p><b>在 DeepSeek Harness 里用 <code>/update</code> 检查、升级并回滚 dsh——不用开终端，也不用找命令</b></p>

  <p>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm version" src="https://img.shields.io/npm/v/dsh-update-plugin" /></a>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-update-plugin" /></a>
    <a href="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml/badge.svg" /></a>
    <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  </p>

  <p>🌏 <b>简体中文</b> · <a href="https://github.com/In-clude/dsh-updater/blob/main/plugin/README.en.md">English</a></p>
</div>

`dsh-update-plugin` 是 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness)（`dsh`）的插件（bundle）：把 dsh 本体与 profile 插件的**检查更新、备份、升级、兼容性校验与回滚**搬进 DSH 输入框。适用于 **npm 全局安装的 dsh（Windows）**。

## 功能

- **检查更新**：`/update` 对比 dsh 本体与当前 profile 插件的可用新版本（结果缓存 10 分钟）；`/update --refresh` 强制重新检查。
- **一键升级**：`/update apply` 先跑完整预览，再交给后台 worker，倒计时退出 DSH、升级并自动重启；`--no-quit` 只排队，不自动退出也不自动重启。
- **备份与保护**：升级前由引擎备份，并做兼容性校验，插件不兼容时自动回滚；`/update rollback` 回滚插件，`/update status` 查看结果、备份目录与日志路径。
- **本体更新提醒**：后台检查发现 dsh 本体有更新时，已打开的 DSH Web 页面右上角显示浮层卡片；可「稍后」24 小时，或经二次确认后「升级本体…」（0.1.8+，配置项 `notifyCoreUpdate` 可关）。
- **配置页**：**Plugins → 已安装 → `dsh-update-plugin`** 的组合包页面自带配置表单，保存即时生效（0.1.4+）。

## 环境要求

- **DSH**：npm 全局安装的 `@deepseek-ai/dsh`（`npm i -g @deepseek-ai/dsh`，`dsh --version` 验证）。插件 `engines.dsh` 要求 `^0.4.0-rc.1`；仍在 DSH 0.3 请先升级 DSH，或继续使用插件 0.1.8。dsh 需以 profile 方式运行（Web / 桌面版默认即是）。
- **平台**：**仅 Windows**——升级依赖 Windows 计划任务；Linux 请用仓库里的 `update-dsh.sh`。
- **PowerShell**：PowerShell 7（`pwsh`）或 Windows PowerShell 5.1。
- **pnpm**：DSH 的插件管理依赖它。
- **网络**：能访问 npm registry（国内可配置镜像）。

## 安装

从 npm 安装（包内自带更新引擎副本，不需要克隆仓库）：

```powershell
dsh plugin --profile web add dsh-update-plugin
```

- 换 profile 就改 `--profile web`。
- 锁定版本：`dsh plugin --profile web add dsh-update-plugin@<version>`（例如 `@0.1.10`）。
- 升级插件本身：重跑 `dsh plugin --profile web add dsh-update-plugin@latest`（`/update apply` 更新插件时也会顺带更新它）。
- 卸载：`dsh plugin --profile web remove dsh-update-plugin`。

装好后在 DSH 输入框里输入 `/update` 验证。

## 使用

安装完成后，在 DSH 的输入框里输入 `/update` 并发送，就能看到 dsh 本体与各 profile 插件是否有新版本，以及上次升级的结果、备份目录和日志位置（见下图）。确认有更新后输入 `/update apply`，默认会自动退出 DSH、在后台完成升级并重启。

> **用法注意（新会话）**：在**全新会话的第一句**就发 `/update` 时，命令会正常执行，但结果卡片不显示。
> 这是 DSH 客户端（0.2.2 及更早）把“只有命令节点、没有普通消息”的会话判成空白态导致的，
> 与本插件无关（讨论 #6286 / #10266 / #4066）。**先随便发一句普通消息，再执行 `/update`** 就能看到输出。
> `/update apply` 不受影响：排队、退出、重启照常进行，只是确认文字不可见。

<p align="center">
  <img src="https://raw.githubusercontent.com/In-clude/dsh-updater/main/assets/plugin-usage.png" alt="在 DSH 输入框输入 /update 后显示的更新检查结果" />
</p>

**0.1.8 起**，后台检查发现 dsh 本体有更新时，已打开的 DSH 页面右上角会显示浮层卡片（当前版本 → 最新版本）：可「稍后」24 小时内不再提醒，也可在二次确认后「升级本体…」——只升级 dsh 本体，仍走现有的完整预览、计划任务 worker 与退出/重启流程。浮层只在 Web 页面打开时可见；可在插件配置页关闭 `notifyCoreUpdate`。

### 命令

| 命令 | 说明 |
|---|---|
| `/update` | 检查 dsh 本体与当前 profile 插件的新版本（结果缓存 10 分钟） |
| `/update --refresh` | 强制重新检查 |
| `/update status` | 检查结果 + 上次升级的状态/备份/日志 |
| `/update apply` | 完整预览 → 排后台 worker → 倒计时退出 DSH → 升级 → 自动重启 |
| `/update apply --no-quit` | 只排队：不自动退出、也不自动重启 DSH，由你自己关闭和重开 |
| `/update rollback [备份ID]` | 回滚插件（默认最近一次备份，不降级本体） |

## 配置

**0.1.4 起**插件自带配置页：打开 **Plugins → 已安装 → `dsh-update-plugin`** 的组合包页面就能看到表单（在描述与插件行之间，不用点进「DSH 更新检查」行）。保存写入**当前 profile** 的 `cordis.patch.yml`；这些字段都是 `volatile`，保存后立即生效，不用重启 DSH（定时检查会按新间隔重排）。

| 字段 | 默认 | 说明 |
|---|---|---|
| `autoCheck` / `intervalHours` | 开 / 6 小时 | 启动后 20 秒首检，之后按间隔检查（1–168 小时） |
| `notifyCoreUpdate` | 开 | 发现 dsh 本体新版本时在 DSH Web 页面显示浮层；仅页面打开时可见 |
| `scope` / `profiles` | `All` / 空 | 升级范围（`All` / `Core` / `Plugins`）；`profiles` 为空表示由引擎自动发现 profile |
| `autoQuit` / `quitDelaySeconds` | 开 / 5 秒 | `/update apply` 后是否自动退出 DSH、退出前倒计时（0–60 秒） |
| `autoRelaunch` / `relaunchArgs` | 开 / 空 | 升级后是否重启 DSH，以及附加到重启命令的参数 |
| `updaterRoot` | 空 | 引擎目录；空表示用插件自带的 `scripts/Update-Dsh.ps1` |
| `waitTimeoutMinutes` | 120 | 等 DSH 退出的上限（5–720 分钟） |
| `keepBackups` | 5 | 成功后保留的备份目录数（1–30） |

配置页是插件的浏览器半侧，只在 Web profile 里出现；TUI/headless 没有页面，直接改 profile patch。也可以绕过表单，直接给当前 profile 的 `cordis.patch.yml`（如 `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml`）加一条同 `id` 的覆盖行。patch 的 `config` 是**整块替换**，没写到的字段回落到 `Config` 默认值：

```yaml
- id: dsh-updater
  name: dsh-update-plugin
  config:
    intervalHours: 12
    autoQuit: false
```

不要改 `node_modules/dsh-update-plugin/cordis.patch.yml`——那是插件包内的默认值，升级时会被覆盖。

## 工作方式与保护机制

升级的执行部分必须跑在 DSH 进程之外：DSH 在 Windows 上用 kill-on-close 的 Job Object 管理子进程，普通后台进程会随 DSH 退出被杀掉。所以插件注册一个**计划任务**来托管 worker：

```
/update apply → 完整预览 → 写 job.json → 计划任务启动 worker → 倒计时退出 DSH
worker → 等 dsh 进程消失 → 运行 scripts/Update-Dsh.ps1 -Scope All -Yes → 重启 dsh → 写状态 → 注销任务
```

- 升级前由引擎备份，并对插件的 peer 兼容性做校验；不兼容时自动回滚。
- 成功后只保留最近 N 个备份（`keepBackups`，默认 5）。
- 日志与状态都在 `$DSH_HOME\.dsh-update-backups\logs\`（`auto-update-<时间戳>.log`、`auto-update-latest.json`）；备份位于 `$DSH_HOME\.dsh-update-backups\<时间戳>\`，含 `manifest.json`。

## 限制

- **仅 Windows**：依赖计划任务；Linux 请用仓库里的 `update-dsh.sh`。
- **升级时必须退出 DSH**：DSH 锁着自己的安装目录，替换文件只能在所有 DSH 进程退出后进行；升级后会重启，当前会话中断一次。`/update apply --no-quit` 只排队，不自动退出也不自动重启。
- **兼容性判断以完整预览为准**：轻量检查只回答「有没有新版本」；某个新版本是否可用，以完整预览和引擎的兼容性校验为准。
- **配置页与更新浮层只在 Web 端出现**：TUI/headless 请直接改 profile patch；浮层仅在页面打开时可见，不发系统通知或提示音，关掉 `notifyCoreUpdate` 不影响定时检查和 `/update`。
- **引擎随插件分发**：`/update apply` 用插件自带的 `scripts/Update-Dsh.ps1`；需要更换引擎时用配置项 `updaterRoot` 指向别的目录。

## 相关文档

- [插件详细说明（DETAIL.md）](https://github.com/In-clude/dsh-updater/blob/main/plugin/docs/DETAIL.md)
- [仓库 README：脚本用法、常见问题与更新日志](https://github.com/In-clude/dsh-updater#readme)
- [English README](https://github.com/In-clude/dsh-updater/blob/main/plugin/README.en.md)
- [问题反馈](https://github.com/In-clude/dsh-updater/issues)

## 开发与发布

从仓库安装时，用 dsh 的插件管理（Plugins 页或 `plugin_manager` 的 `install_bundle`）指向本目录即可；目录自带引擎副本 `scripts/Update-Dsh.ps1`，装完不需要再指向仓库根。修改仓库根的 `Update-Dsh.ps1` 之后要先同步副本：

```powershell
npm --prefix plugin run sync-engine    # 仓库根引擎 -> plugin/scripts/
npm --prefix plugin run check-engine   # 只比对；不一致时退出码 1（提交前跑）
```

在 `plugin/` 下运行类型校验与离线测试（首次先 `npm install`）：

```powershell
npm run typecheck
npm run test:client
npm run test:host
npm run test:notice
```

改动 `index.js` / `worker.js` 后需要重新加载插件（停用再启用）；改动 `client.js` 后需要重新安装插件、重启 DSH 并刷新页面。发布由 GitHub Actions 走 `npm stage publish`，再由维护者用 2FA 批准；完整约定见 [AGENTS.md](https://github.com/In-clude/dsh-updater/blob/main/AGENTS.md)。

## 许可

[MIT](https://github.com/In-clude/dsh-updater/blob/main/LICENSE)
