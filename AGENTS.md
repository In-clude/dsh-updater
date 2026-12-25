# AGENTS.md — dsh-updater 仓库约定

给在本仓库工作的 agent（以及人）的说明。一句话：**一套升级引擎，多个入口；Windows 与 Linux 必须行为对齐。**

## 这个仓库做什么

更新 **npm 全局安装**的 DeepSeek Harness（`@deepseek-ai/dsh`）本体与各 profile 的插件：预览可用版本 → 更新前备份 → 兼容性校验（不兼容自动回滚）→ 可回滚。

| 入口 | 位置 | 说明 |
|---|---|---|
| DSH 插件 | `plugin/` | 在 DSH 里 `/update` 检查与升级；升级由进程外 worker 执行，完成后自动重启 DSH |
| Windows 脚本 | `Update-Dsh.ps1` + `*.cmd` | PowerShell 7（兼容 5.1）；`.cmd` 是双击包装 |
| Linux 脚本 | `update-dsh.sh`、`check-updates.sh` | bash ≥ 4.4，不依赖 PowerShell |
| DSH skill | `skills/upgrade-dsh/` | 让 agent 编排「预览 → 退出 DSH 后自动升级 → 重启后验证」 |
| 设计稿 | `docs/`（被 `.gitignore` 忽略） | 本地笔记，**不要提交** |

## 目录职责

| 路径 | 职责 | 注意 |
|---|---|---|
| `Update-Dsh.ps1` | Windows 引擎：预览、备份、更新、校验、回滚 | 必须保持在**仓库根**；`plugin/scripts/` 下另有一份提交进仓库的副本 |
| `plugin/scripts/Update-Dsh.ps1` | 插件自带引擎副本（`/update apply` 用它） | 不要手改；改完根引擎跑 `npm --prefix plugin run sync-engine` |
| `update-dsh.sh` | Linux 引擎，功能与 Windows 对齐 | 参数是 GNU 长选项（`--scope` 对应 `-Scope`） |
| `check-updates.*` | 只读预览入口 | 必须拒绝回滚参数，避免误改 |
| `update-dsh.cmd`、`check-updates.cmd` | 双击包装 | **纯 ASCII**，启动前 `Unblock-File` |
| `plugin/index.js` | DSH 插件 Host 侧：命令、定时检查、排 worker | 运行在 dsh 进程内 |
| `plugin/worker.js` | 进程外 worker：等 dsh 退出 → 跑引擎 → 重启 | 由计划任务拉起 |
| `plugin/checker.js`、`scheduler.js`、`output.js` | 版本查询、schtasks 封装、子进程输出解码 | 可被两边复用 |
| `plugin/types.js`、`plugin/tsconfig.json` | 共享 JSDoc 类型（job / 状态 / 检查结果）与 `tsc` 校验配置 | `types.js` 只声明类型、运行时不被加载；改磁盘 JSON 字段时两边一起改 |
| `skills/upgrade-dsh/` | agent 编排用的 skill 与 PS 脚本 | 与 `plugin/` 有功能重叠，改动时注意两边一致性 |

## 硬性规则

1. **两套引擎功能对齐。** 改了 Windows 侧的行为，Linux 侧要同步（反之亦然）；备份目录结构与 `manifest.json` 字段必须一致——两边的备份可以互相 `--rollback`。
2. **版本号同步升级。** `Update-Dsh.ps1` 的 `$script:ScriptVersion` 与 `update-dsh.sh` 的 `SCRIPT_VERSION` 同时改；行为有变化就在 `README.md` 的「更新日志」补一条。插件自己的版本在 `plugin/package.json`，与引擎版本无关。
3. **文件编码不能随意变。**
   - `Update-Dsh.ps1`：**必须保留 UTF-8 BOM**。没有 BOM 时 Windows PowerShell 5.1 会按 ANSI 读，中文全变乱码。
   - `.cmd`：保持纯 ASCII（`chcp` 与代码页问题）。
   - `.sh`：保持 LF（`.gitattributes` 已固定 `*.sh text eol=lf`）。
4. **不写死本机路径。** 不提交 `D:\...`、用户名、机器名；用环境变量（`DSH_UPDATER_HOME`、`DSH_HOME`）或仓库相对位置。
5. **不提交运行产物。** `.dsh-update-backups/`、`*.log`、仓库根的 `docs/` 都在 `.gitignore` 里；不要用 `git add -f` 绕过。
6. **引擎副本保持一致。** `plugin/scripts/Update-Dsh.ps1` 是仓库根引擎的副本（已提交，插件目录自包含）。改根引擎后跑 `npm --prefix plugin run sync-engine`；提交前用 `npm --prefix plugin run check-engine` 确认一致（不一致退出码 1）。不要直接改副本，也不要用 `git add -f` 绕开。
7. **一次提交一件事。** 不夹带格式化、不顺手重构无关代码。

## 改动后的验证

```powershell
# PowerShell：语法 + BOM
$errors = $null
[void][System.Management.Automation.Language.Parser]::ParseFile("$PWD\Update-Dsh.ps1", [ref]$null, [ref]$errors)
if ($errors) { $errors | ForEach-Object Message }
'{0:X2} {1:X2} {2:X2}' -f [System.IO.File]::ReadAllBytes("$PWD\Update-Dsh.ps1")[0..2]   # 应为 EF BB BF；无 BOM 时以 3C 开头

# bash：语法（bash 可能不在 PATH，Git for Windows 下用绝对路径）
& 'C:\Program Files\Git\bin\bash.exe' -n update-dsh.sh

# 插件 JS：类型校验（JSDoc + checkJs；首次先 `cd plugin; npm install`）+ 语法
npm --prefix plugin run typecheck
node --check plugin/index.js; node --check plugin/worker.js
node --check plugin/checker.js; node --check plugin/scheduler.js
node --check plugin/client.js

# 配置表单的离线契约测试（slot key、字段与 Config 对齐、渲染、保存/校验换算）
npm --prefix plugin run test:client

# 宿主侧检查的并发回归（后台检查进行中时 /update --refresh 必须等到新结果）
npm --prefix plugin run test:host

# 插件自带引擎副本与仓库根是否一致（改过引擎后跑 sync-engine，提交前跑这个）
npm --prefix plugin run check-engine
```

- **预览是只读的**，可放心跑：`pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun -Yes` / `./update-dsh.sh --dry-run --yes`。
- **不要在 agent 会话里执行真实升级**：它会替换运行中的 dsh 文件、退出当前进程；真实闭环交给用户或在 DSH 之外执行。
- 改 `plugin/index.js` 后需要重载插件（Plugins 页停用→启用）；改 `plugin/worker.js` 不需要（每次 `/update apply` 都是新进程）。
- `plugin/client.js` 属于浏览器模块：改了要重新安装插件并重启 DSH、刷新页面，界面才会拿到新的一代。它是宿主直接提供的已构建 bundle（没有构建步骤），字段清单/范围必须和 `index.js` 的 `Config` 手工同步；`test:client` 会校验。

## 已知坑（踩过，别再踩）

| 现象 | 原因与做法 |
|---|---|
| 升级任务窗口 / 日志中文乱码 | PowerShell 7 写管道的编码随环境变：有控制台时 GBK，计划任务（无控制台）时 UTF-8。**不要猜**，统一用 `-Command` 先设 `[Console]::OutputEncoding = [Text.UTF8Encoding]::new($false)`，再按 UTF-8 解码（`plugin/output.js`） |
| 计划任务静默不执行 | 别写 `.cmd` 启动器——cmd.exe 按 GBK 读脚本，`C:\Users\中文\...` 的路径会坏。把命令行直接交给 `schtasks /TR`（UTF-16） |
| 后台进程随 dsh 退出消失 | dsh 在 Windows 用 kill-on-close 的 Job Object；升级执行必须由**计划任务**托管，`Start-Process`/`nohup`/`&` 都不可靠 |
| 更新本体报 EBUSY/EPERM | 仍有 dsh/node 占用安装目录；必须等所有 dsh 进程退出 |
| 插件更新后启动被拒 | 引擎会做 peer 兼容性校验并自动回滚；不要绕过，按日志里的 `allow-version` 说明处理（有崩溃风险） |
| 控制台窗口乱码 | 控制台只输出 ASCII 进度，中文只进日志文件 |

## 提交与发布

- 提交信息用中文，前缀与历史一致：`feat:` / `fix:` / `docs:` / `chore:`。
- 插件版本独立于引擎版本：只有插件有变更时才升 `plugin/package.json` 的 `version`；版本未变时发版
  workflow 会跳过发布，不会失败。
- 默认分支 `main`；远端 `origin` 走 SSH（若 git 报 host key 错误，用系统 OpenSSH：`$env:GIT_SSH_COMMAND = '"C:/Windows/System32/OpenSSH/ssh.exe"'`）。

### 发布与 CI（维护者）

仓库带两个 GitHub Actions 工作流：

| 工作流 | 触发 | 做什么 |
|---|---|---|
| `.github/workflows/ci.yml` | push 到 `main`、PR | 插件的 `typecheck` / 配置表单契约测试 / 宿主侧检查并发回归 / 引擎副本一致性 / JS 语法；Ubuntu 上检查 bash 语法；Windows 上检查 PowerShell 5.1 与 7 语法、`Update-Dsh.ps1` 的 UTF-8 BOM、`.cmd` 纯 ASCII |
| `.github/workflows/release.yml` | 发布 GitHub Release（或在 Actions 里手动 Run workflow） | 把 `plugin/package.json` 的当前版本 `npm stage publish` 到 npm，等维护者用 2FA 批准 |

#### 一次性配置（npm Trusted Publisher）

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

#### 发版

1. 改 `plugin/package.json` 的 `version`（只有插件有变更时才需要）。
2. 打 tag、推 tag、创建 GitHub Release：
   `git tag -a vX.Y.Z -m "..."` → `git push origin main vX.Y.Z` → `gh release create vX.Y.Z --title ... --notes-file ...`。
   tag 沿用引擎版本（`v1.2.x`），插件版本独立。
3. Actions 自动 `npm stage publish`（不要手动 `npm publish`），在运行摘要里给出 Stage ID；该版本已发布时会跳过（不会报错）。
4. 在 npm 网站的 **Staged Packages** 页面，或本地执行
   `npm stage approve <stage-id> --registry=https://registry.npmjs.org/` 并输入 2FA，
   版本才真正公开；`npm stage reject <stage-id> --registry=https://registry.npmjs.org/` 可丢弃。

同一版本重复 stage 会失败（staged 版本也占用版本号）；先在 Staged Packages 里批准或拒绝，再重跑。

## 常用命令

```powershell
# 只预览（不改任何东西）
pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun -Yes
pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun -Yes -Scope Plugins -Profile web

# 只更新插件（在 DSH 之外执行）
pwsh -NoProfile -File .\Update-Dsh.ps1 -Scope Plugins -Yes

# 回滚到最近一次备份（只回滚插件，不降级本体）
pwsh -NoProfile -File .\Update-Dsh.ps1 -Rollback

# 给 agent 用的「退出 DSH 后自动升级」
pwsh -NoProfile -File .\skills\upgrade-dsh\scripts\Invoke-DshAutoUpgrade.ps1 -Scope All
```

```bash
./check-updates.sh          # 只预览
./update-dsh.sh --yes       # 实际更新（先完全退出 DSH）
./update-dsh.sh --rollback  # 回滚
```
