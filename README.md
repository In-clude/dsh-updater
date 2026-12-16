<div align="center">
  <img src="./plugin/icon.svg" width="56" height="56" alt="dsh-updater 图标" />
  <h1>dsh-updater</h1>
  <p><b>更省心的 DeepSeek Harness 更新方式——版本预览、更新前备份、兼容性校验与一键回滚，DSH 插件 / 脚本 / Skill 三种入口，Windows 与 Linux 行为一致</b></p>

  <p>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm version" src="https://img.shields.io/npm/v/dsh-update-plugin" /></a>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-update-plugin" /></a>
    <a href="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml/badge.svg" /></a>
    <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  </p>

  <p>
    🌏 <a href="./README.md"><b>中文</b></a> · <a href="./README.en.md">English</a>
  </p>

  <p>
    <a href="#前置条件">前置条件</a> ·
    <a href="#dsh-插件推荐">DSH 插件</a> ·
    <a href="#dsh-skill可选">DSH Skill</a> ·
    <a href="#脚本用法">脚本用法</a> ·
    <a href="#更新顺序与保护机制">保护机制</a> ·
    <a href="#备份与回滚">备份与回滚</a> ·
    <a href="#常见问题">常见问题</a> ·
    <a href="#更新日志">更新日志</a>
  </p>
</div>

自动更新 **DeepSeek Harness（dsh 本体）** 和 **各 profile 的插件**，带版本预览、更新前备份、
兼容性保护和一键回滚。跨平台，同一套功能三种入口：

- **DSH 插件**（推荐）：装进 DSH 后，输入框里 `/update` 即可检查与升级，升级完自动重启
- **Windows**：PowerShell（`Update-Dsh.ps1` + 双击用 `.cmd` 包装）
- **Linux**：原生 bash（`update-dsh.sh` + `check-updates.sh`），**不需要安装 PowerShell**

---

## 前置条件

以下要求对**插件 / skill / 脚本**三种入口都适用：

- dsh 是 **npm 全局安装** 的（`npm i -g @deepseek-ai/dsh`，可用 `dsh --version` 验证）
- 有 `pnpm`（dsh 的插件管理依赖它；`pnpm --version`）
- npm registry 可访问（国内可配置 `registry.npmmirror.com` 等镜像）

Windows 额外要求：PowerShell 7（`pwsh`）或 Windows PowerShell 5.1。

插件与 skill 入口额外要求：dsh 以 profile 方式运行（Web / 桌面版默认即是），且为 Windows（计划任务）。

Linux 额外要求：

- `bash` ≥ 4.4（主流发行版默认满足）
- `node`（dsh 自身依赖；脚本用 node 解析 JSON，不额外依赖 `jq`）
- `dsh` / `npm` / `pnpm` 在 `PATH` 里
- `git` 可选：`github:` 依赖的远端检查与 `link:` 依赖的 `git pull` 需要

## 文件

| 文件 | 平台 | 用途 |
|---|---|---|
| `Update-Dsh.ps1` | Windows | 主脚本（PowerShell 7 / Windows PowerShell 5.1） |
| `check-updates.cmd` | Windows | 双击预览：只显示有哪些新版本，**不改任何东西** |
| `update-dsh.cmd` | Windows | 双击更新：交互确认后实际执行 |
| `update-dsh.sh` | Linux | 主脚本（bash ≥ 4.4） |
| `check-updates.sh` | Linux | 只预览：等价于 `update-dsh.sh --dry-run` |
| `skills/upgrade-dsh/` | Windows | 可选的 DSH skill：由 agent 编排「预览 → 退出 DSH 后自动升级 → 重启验证」 |
| `plugin/` | Windows | DSH 插件：在 DSH 内用 `/update` 检查与升级（定时检查、退出后计划任务托管、自动重启）。目录自带引擎副本 `plugin/scripts/Update-Dsh.ps1` |
| `dsh-update-plugin`（npm） | Windows | `plugin/` 的 npm 发布形态，装进 profile 即可用，包内自带更新引擎副本 |

## DSH 插件（推荐）

`plugin/` 是一个 [DSH](https://github.com/deepseek-ai/deepseek-harness) 插件（bundle），已发布到 npm
（包名 **`dsh-update-plugin`**）。装进 profile 后，输入框里 `/update` 就能检查并升级——**不用开终端，也不用 agent**。

### 安装

**方式 A：从 npm 安装（推荐，不用克隆仓库）**

```powershell
dsh plugin --profile web add dsh-update-plugin
```

- 换 profile 就把 `--profile web` 改成目标 profile。
- 锁定版本：`dsh plugin --profile web add dsh-update-plugin@0.1.1`。
- 升级插件本身：重跑 `dsh plugin --profile web add dsh-update-plugin@latest`（`/update apply` 更新插件时也会顺带更新它）。
- 卸载：`dsh plugin --profile web remove dsh-update-plugin`。

插件目录自带更新引擎副本（`plugin/scripts/Update-Dsh.ps1`），两条安装路径都不需要另外去找引擎：
npm 安装不需要本仓库，从本仓库安装也不依赖仓库根的那份。
国内镜像（npmmirror）已同步；发布始终走 `registry.npmjs.org`。

**方式 B：从本仓库安装（改插件代码时用）**

1. 打开 DSH → 侧栏 **Plugins** → **Add plugin**
2. 选择本仓库的 `plugin/` 目录
3. 装好后在输入框输入 `/update` 验证

这种方式插件以 `link:` 装进 profile，仓库里改了代码后重新加载插件即可生效。
插件目录是自包含的：引擎副本在 `plugin/scripts/Update-Dsh.ps1`，`/update apply` 用它而不是仓库根那份。
所以改了仓库根的 `Update-Dsh.ps1` 后，要先同步副本再验证：

```powershell
npm --prefix plugin run sync-engine    # 根引擎 -> plugin/scripts/
npm --prefix plugin run check-engine   # 只比对，不一致时退出码 1
```

### 命令

| 命令 | 说明 |
|---|---|
| `/update` | 检查本体与当前 profile 插件的新版本（结果缓存 10 分钟） |
| `/update --refresh` | 强制重新检查 |
| `/update status` | 检查结果 + 上次升级的状态/备份/日志 |
| `/update apply` | 完整预览 → 排后台 worker → 倒计时退出 DSH → 升级 → 自动重启 |
| `/update apply --no-quit` | 只排队：不自动退出、也不自动重启 DSH，由你自己关闭和重开 |
| `/update rollback [备份ID]` | 回滚插件（默认最近一次备份，不降级本体） |

### 配置

**0.1.4 起**插件自带配置页：打开 **Plugins → 已安装 → `dsh-update-plugin`** 的组合包页面就能看到表单
（在描述与插件行之间，不用点进「DSH 更新检查」行）。保存写入**当前 profile** 的 `cordis.patch.yml`；
这些字段都是 `volatile`，保存后立即生效，不用重启 DSH（定时检查会按新间隔重排）。

| 字段 | 默认 | 说明 |
|---|---|---|
| `autoCheck` / `intervalHours` | 开 / 6 小时 | 启动后 20 秒首检，之后按间隔检查 |
| `scope` / `profiles` | `All` / 空 | 升级范围；空表示由引擎自动发现 profile |
| `autoQuit` / `quitDelaySeconds` | 开 / 5 秒 | apply 后是否自动退出 DSH、退出前倒计时 |
| `autoRelaunch` / `relaunchArgs` | 开 / 空 | 升级后是否重启 DSH，以及附加参数 |
| `updaterRoot` | 空 | 引擎目录；空表示用插件自带的 `scripts/Update-Dsh.ps1` |
| `waitTimeoutMinutes` | 120 | 等 DSH 退出的上限 |
| `keepBackups` | 5 | 成功后保留的备份目录数 |

配置页是插件的浏览器半侧，只在 Web profile 里出现；TUI/headless 没有页面，改下面的 profile patch。
如果装的是 0.1.3 及更早版本，升级插件（`dsh plugin --profile web add dsh-update-plugin@latest`）
并重启 DSH 后才会出现这个页面。

也可以绕过表单，直接给当前 profile 的 `cordis.patch.yml`（如 `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml`）
加一条同 `id` 的覆盖行。patch 的 `config` 是**整块替换**，没写到的字段回落到 Config 默认值：

```yaml
- id: dsh-updater
  name: dsh-update-plugin
  config:
    intervalHours: 12
    autoQuit: false
```

不要改 `node_modules/dsh-update-plugin/cordis.patch.yml`——那是插件包内的默认值，升级时会被覆盖。

### 工作方式

升级的执行部分必须跑在 DSH 进程之外：DSH 在 Windows 上用 kill-on-close 的 Job Object 管理子进程，
普通后台进程会随 DSH 退出被杀掉。所以插件注册一个**计划任务**来托管 worker：

```
/update apply → 完整预览 → 写 job.json → 计划任务启动 worker → 倒计时退出 DSH
worker → 等 dsh 进程消失 → 运行 Update-Dsh.ps1 -Scope All -Yes → 重启 dsh → 写状态 → 注销任务
```

日志与状态都在 `$DSH_HOME\.dsh-update-backups\logs\`（`auto-update-<时间戳>.log`、
`auto-update-latest.json`）；备份仍由 `Update-Dsh.ps1` 负责，位置与命令行用法一致。

### 限制

- **仅 Windows**（依赖计划任务）；Linux 请用 `update-dsh.sh`。
- 升级时 DSH 会退出并自动重启，当前会话中断一次——这是替换运行中文件的物理前提；`/update apply --no-quit` 可关掉这两步自动化，改由你自己关闭和重开。
- 升级引擎用插件自带的 `scripts/Update-Dsh.ps1`；副本缺失时才回退到插件上一级的 `Update-Dsh.ps1`，也可以用配置项 `updaterRoot` 显式指向别的引擎目录。

## DSH skill（可选）

仓库附带一个 [DSH](https://github.com/deepseek-ai/deepseek-harness) skill（`skills/upgrade-dsh/`），
让 agent 直接完成整条升级链路：预览可用版本 → 在用户完全退出 DSH 后通过 Windows 计划任务自动升级 → 重启后验证。

1. 把 skill 复制到 DSH 的全局 skills 目录（Windows 默认 `%USERPROFILE%\.dsh\skills\upgrade-dsh`）：

   ```powershell
   $dest = Join-Path $env:USERPROFILE '.dsh\skills\upgrade-dsh'
   New-Item -ItemType Directory -Force $dest | Out-Null
   Copy-Item .\skills\upgrade-dsh\* $dest -Recurse -Force
   ```

2. 在 DSH 里说「升级 dsh」或调用 `/upgrade-dsh`。skill 会先跑 `-DryRun` 预览，再注册计划任务
   `DSH-AutoUpdate-<时间戳>`：等所有 dsh 进程退出后自动执行 `Update-Dsh.ps1 -Scope All -Yes`，
   并把日志与状态写到 `$DSH_HOME\.dsh-update-backups\logs\`；重启 DSH 后可用
   `scripts\Get-DshUpdateStatus.ps1` 验证结果。

skill 按 `-UpdaterRoot` → 环境变量 `DSH_UPDATER_HOME` → 仓库内相对位置 → 默认路径的顺序定位
`Update-Dsh.ps1`。仓库不在默认路径时，复制 skill 后设置一次环境变量即可：

```powershell
setx DSH_UPDATER_HOME "D:\tools\dsh-updater"
```

> skill 的“退出后自动升级”依赖 Windows 任务计划程序，只支持 Windows；Linux 请直接用 `update-dsh.sh`。

## 脚本用法

这一节讲命令行脚本（`Update-Dsh.ps1` / `update-dsh.sh` 与两个双击入口）的用法；在 DSH 里用 `/update` 的插件用法见上面的[「DSH 插件」](#dsh-插件推荐)一节。

### Windows

#### 1. 先预览

双击 `check-updates.cmd`（或 `pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun`）。它会列出：

```
== 更新计划
   dsh 本体：0.2.0-rc.2 -> 0.2.1-rc.2
   web / example-plugin-a：1.2.3 -> 1.4.0
   web / example-plugin-b：0.5.0 -> 0.6.1
   web / my-local-plugin：本地 link 包（link:../my-local-plugin），跳过
```

#### 2. 退出 DSH，再实际更新

**更新本体必须完全退出 DSH**（含所有 `dsh` node 进程）：npm 要替换运行中进程占用的文件。
插件更新也会让运行中的会话重载模块，所以一并退出最稳妥。

双击 `update-dsh.cmd`，确认计划后回车即可。

#### 3. 重启 DSH

插件与本体变更在下次启动时完全生效。

### Linux

```bash
# 首次：git clone 克隆下来的 .sh 可能没有执行权限，按需加一次
chmod +x update-dsh.sh check-updates.sh

# 1. 先预览（不修改任何文件）
./check-updates.sh

# 2. 完全退出 DSH，再实际更新（交互确认）
./update-dsh.sh

# 或者不交互（定时任务/无人值守）
./update-dsh.sh --yes

# 3. 重启 DSH 使变更生效
```

没有执行权限时也可以直接 `bash update-dsh.sh` 运行。脚本在 Linux 上会：

- 通过 `ps` 识别正在运行的 dsh（匹配 `@deepseek-ai/dsh/lib/bin.js`，以及 npm 全局 bin
  软链形式 `node /usr/local/bin/dsh`），并阻止更新本体；容器里没有 `ps` 时退化扫描 `/proc`；
- 把 `$DSH_HOME` 默认为 `~/.dsh`（与 dsh 自身一致；支持 `~`、相对路径，可用环境变量覆盖）；
- 用 `node` 解析 `package.json`、`pnpm outdated --format json` 和备份清单，不依赖 `jq`；
- `check-updates.sh` 只做预览，收到 `--rollback` 参数会直接拒绝，避免误改。

## 更新顺序与保护机制

1. **先更新本体**：`npm install -g @deepseek-ai/dsh@latest`，并把 npm 的 `latest` 换成实际命令。
2. **再更新插件**：对每个 profile 执行 `dsh plugin --profile <名字> update --latest <待更新包>`。
   - 由 dsh 插件管理器在安装前后做 peer 版本兼容性校验：**不兼容的新版本会被自动回滚**，
     不会把 profile 留在“装上了但启动被拒”的状态。
   - 若更新后仍有插件与本体不兼容，脚本会打印 dsh 给出的 `allow-version` 命令。
3. **校验**：`dsh --profile <名字> --dump-config`，确认 profile 还能正常组合。
4. **汇总**：成功/失败逐项列出，并给出日志与回滚命令。

`--within-ranges`（Windows：`-WithinRanges`）时不加 `--latest`，只在 `package.json` 声明的
semver 范围内取最高版本（注意：`^0.26.0` 这类 0.x 范围不会升到 0.27/0.28，此时默认策略才能升上去）。

**非注册表依赖**（`link:` / `file:` / `workspace:` / `github:` / `git+` / 压缩包 URL）不参与
`pnpm update`，会在计划里单独列出并注明类型：

- `github:` 依赖会检查远端默认分支，若固定的 commit 已落后，打印升级命令：
  `dsh plugin --profile <名字> add github:<owner>/<repo>`（dsh 会先做插件兼容性校验）；
- `link:` 目录默认只提示，加 `--update-linked`（Windows：`-UpdateLinked`）才会执行
  `git pull --ff-only`。

## 参数

### Windows（PowerShell）

| 参数 | 说明 |
|---|---|
| `-Scope All\|Core\|Plugins` | 更新范围，默认 `All`（本体+插件） |
| `-Profile web,headless` | 指定 profile；默认自动发现 `$DSH_HOME\profiles` 下所有含 `package.json` 的 profile |
| `-WithinRanges` | 只在声明范围内更新（默认跨范围升到 latest） |
| `-DryRun` | 只预览，不修改 |
| `-Yes` | 不交互确认（定时任务用） |
| `-Force` | 检测到 DSH 正在运行也继续（不推荐，本体更新通常仍会失败） |
| `-SkipIfRunning` | 检测到 DSH 在运行时安静跳过并返回 0（定时任务用） |
| `-UpdateLinked` | 对 `link:` 的本地插件目录执行 `git pull --ff-only`（默认跳过；其它非注册表依赖不受影响） |
| `-NoBackup` | 跳过更新前备份（不推荐，等于放弃 `-Rollback`） |
| `-Rollback` | 回滚模式；`-RollbackId 20261023-213045` 可指定某次备份，默认最近一次 |

### Linux（bash）

| 选项 | 说明 |
|---|---|
| `--scope all\|core\|plugins` | 更新范围，默认 `all`（本体+插件） |
| `--profile <名字>[,<名字>]` | 指定 profile，可重复或逗号分隔；默认自动发现 `$DSH_HOME/profiles` 下所有含 `package.json` 的 profile |
| `--within-ranges` | 只在声明范围内更新（默认跨范围升到 latest） |
| `--dry-run` / `-n` | 只预览，不修改 |
| `--yes` / `-y` | 不交互确认（定时任务用） |
| `--force` | 检测到 DSH 正在运行也继续（不推荐，本体更新通常仍会失败） |
| `--skip-if-running` | 检测到 DSH 在运行时安静跳过并返回 0（定时任务用） |
| `--update-linked` | 对 `link:` 的本地插件目录执行 `git pull --ff-only`（默认跳过） |
| `--no-backup` | 跳过更新前备份（不推荐，等于放弃 `--rollback`） |
| `--rollback` | 回滚模式，默认最近一次备份 |
| `--rollback-id <时间戳>` | 配合 `--rollback` 指定备份目录名，如 `20261023-213045` |
| `-h, --help` | 显示帮助 |
| `-V, --version` | 显示版本号 |

两个平台的参数一一对应；Linux 版用 GNU 风格长选项，不再使用 PowerShell 的 `-Name` 形式。

示例：

```powershell
# Windows：只更新 web 的插件，不更新本体、不交互
pwsh -NoProfile -File .\Update-Dsh.ps1 -Scope Plugins -Profile web -Yes

# Windows：预览，并检查本地 link: 插件会怎么处理
pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun -UpdateLinked

# Windows：回滚到最近一次更新前
pwsh -NoProfile -File .\Update-Dsh.ps1 -Rollback
```

```bash
# Linux：只更新 web 的插件，不更新本体、不交互
./update-dsh.sh --scope plugins --profile web --yes

# Linux：预览，并检查本地 link: 插件会怎么处理
./update-dsh.sh --dry-run --update-linked

# Linux：回滚到最近一次更新前
./update-dsh.sh --rollback
```

## 备份与回滚

更新前把每个 profile 的 `package.json`、`pnpm-lock.yaml`、`pnpm-workspace.yaml`、
`cordis.patch.yml`、`compatibility.json`（存在才备份）复制到：

```
$DSH_HOME/.dsh-update-backups/<时间戳>/     # Windows 路径为 $DSH_HOME\.dsh-update-backups\
    manifest.json          # 时间、更新前后的 dsh 版本、被备份的 profile 与文件、逐项结果
    update.log             # 本次运行的完整输出
    web/...
```

回滚会恢复这些文件并执行 `pnpm install --frozen-lockfile`，把插件依赖装回更新前的版本。
两个平台的备份目录与 `manifest.json` 格式相同，可以互相识别（Windows 备份也能在 Linux 上
`--rollback`，反之亦然；Linux 版读清单时会自动兼容 Windows PowerShell 5.1 写出的 BOM/CRLF）。

想先看回滚会做什么，可加 `--dry-run`：`./update-dsh.sh --rollback --dry-run` 只列出备份与
将恢复的文件，不修改任何内容（`check-updates.sh` 不接受回滚参数）。

> 回滚只恢复**插件**，不降级 dsh 本体。要降级本体：
> `npm install -g @deepseek-ai/dsh@<manifest.json 里的 dshBefore>`

回滚命令：

```powershell
pwsh -NoProfile -File .\Update-Dsh.ps1 -Rollback
```

```bash
./update-dsh.sh --rollback
```

## 常见问题

**提示“检测到 DSH 正在运行”**
先完全退出 DSH 再跑。只想插件更新：`-Scope Plugins` / `--scope plugins`（会再确认一次）；
定时任务：`-SkipIfRunning` / `--skip-if-running`。

**npm 报 EBUSY / EPERM（Windows）**
仍有进程占用 DSH 安装目录（DSH 窗口、后台 job、终端里的子进程）。结束相关 `node` 进程后重跑。
脚本会打印恢复旧版本的命令。

**npm 报 EACCES / EPERM（Linux）**
全局安装目录不可写。三种做法：用 nvm/volta 等用户级 Node；或把 npm 全局目录改到用户空间
（`npm config set prefix "$HOME/.npm-global"`，再把 `$HOME/.npm-global/bin` 加入 `PATH`）；
或临时 `sudo` 重跑（不建议，root 权限会带进全局 `node_modules`）。脚本检测到这类错误时会打印提示。

**Linux 下 cron/systemd 里跑没反应**
没有终端时脚本默认中止交互确认。定时任务请加 `--yes --skip-if-running`，并确保 cron 的
`PATH` 里能找到 `node`/`dsh`/`npm`/`pnpm`（nvm 安装的 Node 需要显式 source 或在 crontab 里补
`PATH`）。

**提示 `Permission denied` 或 `bash: ./update-dsh.sh: 权限不够`**
`chmod +x update-dsh.sh check-updates.sh`，或直接用 `bash update-dsh.sh`。

**提示找不到 node（Linux）**
Linux 版用 node 解析 JSON（不依赖 jq）。把 node 加入 `PATH`，或从 nvm 环境里运行脚本。

**插件更新失败并提示 incompatible / 已回滚**
说明该插件的最新版还没适配当前 dsh 本体：先更新本体（脚本默认顺序已经如此）；若本体已最新，
就等插件发布兼容版本。也可按脚本打印的
`dsh plugin --profile web allow-version <包@版本> --dsh-version <版本> --accept-risk` 显式授权，
但插件与本体不匹配有崩溃或数据丢失风险。

**pnpm 提示 Ignored build scripts / approve-builds**
pnpm 11 默认拦截依赖的构建脚本。把提示里的包名加到 profile 的 `pnpm-workspace.yaml`
`allowBuilds`（值为 `true`）后重跑。

**Windows 提示“未进行数字签名，无法运行此脚本”**
从网络下载或复制来的文件带 `Zone.Identifier`（Internet 标记），而系统执行策略通常是
`RemoteSigned`，于是拒绝加载未签名的 `.ps1`。三种解决：

1. 双击 `update-dsh.cmd` / `check-updates.cmd` —— 它们内部用 `-ExecutionPolicy Bypass`
   运行，并在启动前自动对本目录执行 `Unblock-File`，不受影响（推荐）；
2. 手动解除锁定：`Get-ChildItem . -Recurse | Unblock-File`；
3. 临时运行：`pwsh -NoProfile -ExecutionPolicy Bypass -File .\Update-Dsh.ps1`。

用 `git clone` 代替下载 ZIP 可以从源头避免这个问题。

**非注册表依赖（`link:` / `github:` / `file:` 等）没被更新**
npm/pnpm 只更新 registry 版本范围，这些依赖需要单独处理：`link:` 目录用 `-UpdateLinked` /
`--update-linked` 执行 `git pull --ff-only`（有本地改动或分叉时安全失败）；`github:` 固定 commit
落后时，按计划里打印的 `dsh plugin --profile <名字> add github:<owner>/<repo>` 升级（会解除
commit 固定、跟随默认分支，dsh 会先做插件兼容性校验）；`file:` / `git+` / 压缩包 URL 只列出，不改动。

**手动放进 `node_modules`、不在 `package.json` 里的目录会怎样**
它不是 `package.json` 里声明的依赖，也不受 pnpm 管理，脚本不会删除或更新它。

**回滚后 pnpm 说 “Already up to date”，版本没退回去**
pnpm 会按 lockfile 的 mtime 做快速判断；脚本恢复备份后已主动刷新时间戳。手动恢复时若遇到，
`pnpm install --frozen-lockfile --force` 或先 `touch`（更新修改时间）一下恢复的文件。

## 定时任务（可选）

只自动更新插件（DSH 在运行时跳过；本体更新仍建议手动，因为必须退出 DSH）：

Windows：

```
schtasks /Create /TN "DSH-Update-Plugins" /SC DAILY /ST 12:00 ^
  /TR "pwsh -NoProfile -ExecutionPolicy Bypass -File \"C:\tools\dsh-updater\Update-Dsh.ps1\" -Scope Plugins -Yes -SkipIfRunning"
```

删除：`schtasks /Delete /TN "DSH-Update-Plugins" /F`。

Linux（crontab，每天 12:00）：

```cron
0 12 * * * cd /opt/dsh-updater && ./update-dsh.sh --scope plugins --yes --skip-if-running >> /var/log/dsh-updater.log 2>&1
```

注意：自动更新插件后需要重启 DSH 才完全生效。

## 已知限制

- 只适用于 **npm 全局安装** 的 dsh；桌面版或其它安装方式不适用。
- 不降级本体、不切换发布通道（latest 由 npm registry 的 `dist-tags.latest` 决定）。
- 不改动 profile 的 `dsh.profile.bundles` 选择，只更新依赖版本。
- 兼容性保护来自 dsh 插件管理器；跨大版本的运行时行为变化仍需更新后人工确认。
- Linux 版需要 bash ≥ 4.4 与 node；不能用 `dash` 等其它 shell 直接执行。
- Linux 版按 Linux 语义实现（`ps`、路径、权限提示）；macOS 未专门适配。
- 插件版（`plugin/`）仅支持 Windows，且升级时 DSH 会退出并自动重启一次。
- 插件配置页是浏览器半侧、只在 Web profile 出现；TUI/headless 改 profile 的 `cordis.patch.yml`。

## 测试环境

- Windows 11 + PowerShell 7.6 / Windows PowerShell 5.1
- Windows 11 + PowerShell 7.7.0（插件实测）：dsh `0.2.2-rc.5`，完成一次真实 `/update apply`
  （某个插件从 0.15.2 升到 0.15.3，exit 0，备份、自动重启与任务自注销均正常）；worker
  的成功/失败/超时分支、计划任务托管、子进程编码处理均单独验证过
- Linux bash 版实机验证：Kali Linux 6.19（bash 5.3、node 24、pnpm 12、dsh `0.2.1-rc.5`
  npm 全局安装）——真实 `dsh --version`、`npm view`、`pnpm outdated --format json`、
  `ps` 进程识别（npm 软链形式 `node .../dsh`）与无 `ps` 时的 `/proc` 回退、
  `check-updates.sh` 执行位与预览、空 DSH_HOME、真实插件升级计划均通过。
- 另在 bash 5.2（Git Bash/MSYS2）上用伪 `DSH_HOME` + 伪 `dsh/pnpm/npm/git/ps` 跑完整
  端到端用例：实际更新、备份与 `manifest.json`、`--rollback`、插件不兼容自动回滚分支、
  `--skip-if-running`/`--force`、`--dry-run` 回滚预览、BOM/CRLF 的 Windows 备份清单回滚、
  含空格路径、DSH_HOME 为空白/含 `~`、非法 profile 名、参数错误处理。
- dsh `0.2.0-rc.2` ~ `0.2.1-rc.5`（npm 全局安装）+ pnpm 11/12
- 已验证：正常升级、插件不兼容被 dsh 自动回滚、备份与回滚、`--dump-config` 校验、
  非注册表依赖分类与 GitHub 依赖远端检查、包装脚本自动 `Unblock-File`
- dsh `0.2.0-rc.2` ~ `0.2.1-rc.5`（npm 全局安装）+ pnpm 11
- 已验证：正常升级、插件不兼容被 dsh 自动回滚、备份与回滚、`--dump-config` 校验、
  非注册表依赖分类与 GitHub 依赖远端检查、包装脚本自动 `Unblock-File`

## 更新日志

- **插件 0.1.6**：新增英文插件 README（`plugin/README.en.md`），发布说明改为走 GitHub Actions 的
  staged 发布。
- **1.2.2**：仅文档与发布链路——新增英文 README（`README.en.md`、`plugin/README.en.md`），发版改为
  `npm stage publish` + 维护者 2FA 批准；引擎行为无变化，版本号跟随发版。
- **仓库自动化**：新增 GitHub Actions——`ci.yml` 在 push/PR 上跑 typecheck、配置表单契约测试、引擎副本
  校验、JS 语法，以及 bash / PowerShell 语法与编码检查；`release.yml` 在发布 Release 时把 `plugin/` 当前
  版本 `npm stage publish` 到 npm，由维护者用 2FA 批准。新增英文 README（`README.en.md`）。
- **插件 0.1.5**：worker 在回滚任务里的状态与日志改为写「回滚完成 / 回滚失败 / 正在执行回滚」，
  不再统一写「升级」，`/update status` 与 `auto-update-latest.json` 里能区分这次是升级还是回滚。
- **1.2.1**：`Update-Dsh.ps1 -Rollback` / `update-dsh.sh --rollback` 的启动横幅把模式行显示为
  「回滚」（预览时「预览回滚（不做修改）」），不再显示「实际更新」；与插件 0.1.5 同批修正文案。
- **插件 0.1.4**：新增插件页配置表单（浏览器半侧 `plugin/client.js`，注册到 `plugins.bundle.config`）——
  打开 Plugins 里 `dsh-update-plugin` 的组合包页面即可改定时检查、升级范围、退出/重启与执行细节，
  保存写入当前 profile 的 `cordis.patch.yml` 并即时生效；表单底部可恢复默认值。字段清单与
  `index.js` 的 `Config` 由 `npm run test:client` 做离线一致性校验。插件元信息改为如实描述「检查 + 升级」。
- **插件 0.1.3（未单独发布）**：引擎副本 `plugin/scripts/Update-Dsh.ps1` 改为提交进仓库，插件目录自包含——
  方式 B 从本仓库安装、把 `plugin/` 单独拷走都不再依赖仓库根的 `Update-Dsh.ps1`。新增
  `npm run sync-engine`（同步副本）与 `npm run check-engine`（只比对，漂移时退出码 1）；
  `prepack` 仍在发布时重新复制，保证 tarball 与仓库根一致。
- **插件 0.1.2**：`plugin/` 接入 `tsc` 类型校验（JSDoc + `checkJs`，`npm --prefix plugin run typecheck`），
  共享类型集中在 `plugin/types.js`。同时修掉类型校验查出的配置 schema 崩溃——`scope` 原本用的是
  schemastery 里不存在的 `z.enum`，能加载到 schema 库时会报 `z.enum is not a function`；改用 `z.union`。
- **插件 0.1.1**：`/update apply --no-quit` 现在既不自动退出、也不自动重启 dsh——worker 升级完
  只写状态与日志，由你自己打开 dsh（之前仍会按 `autoRelaunch` 自动重启）。同时发布到 npm，
  包名 `dsh-update-plugin`，`prepack` 会把 `Update-Dsh.ps1` 复制进包内 `scripts/`。
- **插件 0.1.0**：新增 DSH 插件 `plugin/`，在 DSH 内用 `/update` 检查与升级——定时检查与缓存、
  `/update apply` 在退出 DSH 后由计划任务托管升级并自动重启、`/update status` 查看结果、
  `/update rollback` 回滚插件。
- **1.2.0**：新增 Linux 原生 bash 版 `update-dsh.sh` / `check-updates.sh`（功能与 Windows
  版对齐，参数为 GNU 风格长选项）；Windows 版逻辑不变，仅版本号对齐。
- **1.1.0**：非注册表依赖（`link:`/`file:`/`workspace:`/`github:`/`git+`/URL）分类标注；
  `github:` 依赖检查远端默认分支并在落后时打印升级命令；包装脚本启动时自动 `Unblock-File`，
  解决下载文件被执行策略拦截的问题（.cmd 保持纯 ASCII）。
- **1.0.0**：首次发布。本体+插件更新、兼容性回滚、备份、`-Rollback`、定时任务参数。

## 发布与 CI（维护者）

仓库带两个 GitHub Actions 工作流：

| 工作流 | 触发 | 做什么 |
|---|---|---|
| `.github/workflows/ci.yml` | push 到 `main`、PR | 插件的 `typecheck` / 配置表单契约测试 / 引擎副本一致性 / JS 语法；Ubuntu 上检查 bash 语法；Windows 上检查 PowerShell 5.1 与 7 语法、`Update-Dsh.ps1` 的 UTF-8 BOM、`.cmd` 纯 ASCII |
| `.github/workflows/release.yml` | 发布 GitHub Release（或在 Actions 里手动 Run workflow） | 把 `plugin/package.json` 的当前版本 `npm stage publish` 到 npm，等维护者用 2FA 批准 |

### 一次性配置（npm Trusted Publisher）

发布走 OIDC trusted publishing，不需要 `NPM_TOKEN`。给 npm 包加一条 GitHub Actions 信任关系：

```bash
npm trust github dsh-update-plugin --file release.yml --repo In-clude/dsh-updater --allow-stage-publish --registry=https://registry.npmjs.org/
```

或在 npmjs.com → `dsh-update-plugin` → Settings → Trusted publishing 里填：组织/用户 `In-clude`、仓库
`dsh-updater`、Workflow filename `release.yml`、Environment 留空，Allowed actions 只勾 `npm stage publish`。

> 默认 registry 是 npmmirror 等镜像时，`npm trust` 与 `npm stage approve/reject/list` 必须显式加
> `--registry=https://registry.npmjs.org/`：镜像没有这些接口，会报 `E404 ... /-/package/.../trust not found`。
> 本仓库的发布始终走 npmjs.org（`publishConfig.registry` 已固定）。

- 需要 npm ≥ 11.15（`npm i -g npm@^11.15.0`）且账号已开启 2FA。
- 新建的信任配置要在 2 天内完成第一次发布，否则会过期。配置完先在 Actions 里手动跑一次
  **Release to npm (staged)**（当前版本已发布的话先升一个版本）并批准。
- 建议把包的 Publishing access 设为「Require two-factor authentication and disallow tokens」。

### 发版

1. 改 `plugin/package.json` 的 `version`（只有插件有变更时才需要）。
2. 打 tag、推 tag、创建 GitHub Release。tag 沿用引擎版本（`v1.2.x`），插件版本独立。
3. Actions 自动 `npm stage publish`，在运行摘要里给出 Stage ID；该版本已发布时会跳过（不会报错）。
4. 在 npm 网站的 **Staged Packages** 页面，或本地执行
   `npm stage approve <stage-id> --registry=https://registry.npmjs.org/` 并输入 2FA，
   版本才真正公开；`npm stage reject <stage-id> --registry=https://registry.npmjs.org/` 可丢弃。

同一版本重复 stage 会失败（staged 版本也占用版本号）；先在 Staged Packages 里批准或拒绝，再重跑。

## 许可

[MIT](LICENSE)
