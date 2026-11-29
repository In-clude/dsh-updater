# dsh-update-plugin

DSH 插件（bundle）：检查并执行 dsh 更新。发布到 npm 的包名是 `dsh-update-plugin`。

- `/update` 检查本体与 profile 插件的可用新版本；`/update apply` 退出 dsh 后由计划任务托管升级并自动重启（`--no-quit` 只排队，不自动退出、也不自动重启）。
- 升级引擎在 `scripts/Update-Dsh.ps1`（插件目录自带，已提交；与仓库根的 `Update-Dsh.ps1` 是同一份），备份 / 兼容性校验 / 回滚都由它负责。改引擎后跑 `npm run sync-engine` 同步副本，`npm run check-engine` 校验两份一致。
- 详细说明见 [docs/DETAIL.md](docs/DETAIL.md)。

> **用法注意（新会话）**：在**全新会话的第一句**就发 `/update` 时，命令会正常执行，但结果卡片不显示。
> 这是 DSH 客户端（0.2.2 及更早）把"只有命令节点、没有普通消息"的会话判成空白态导致的，
> 与本插件无关（讨论 #6286 / #10266 / #4066）。**先随便发一句普通消息，再执行 `/update`** 就能看到输出。
> `/update apply` 不受影响：排队、退出、重启照常进行，只是确认文字不可见。

## 安装

从 npm 安装（包内自带更新引擎副本，不需要本仓库）：

```powershell
dsh plugin --profile web add dsh-update-plugin
```

换 profile 改 `--profile`；锁版本用 `dsh-update-plugin@0.1.1`；卸载用
`dsh plugin --profile web remove dsh-update-plugin`。装好后在输入框输入 `/update` 验证（**在新会话里请先发一句话**，见上面的用法注意）。

## 模块

| 文件 | 运行位置 | 职责 |
|---|---|---|
| `index.js` | dsh 进程内 | 命令、定时检查、排 worker、请求退出 |
| `checker.js` | 两边 | 版本读取、registry 查询、状态文件 |
| `worker.js` | 计划任务（进程外） | 等 dsh 退出、跑引擎、重启 dsh |
| `scheduler.js` | dsh 进程内 | schtasks 注册/启动/删除 |
| `output.js` | 两边 | 子进程输出解码（Windows 下 PowerShell 按 GBK 输出） |
| `types.js` | 不加载 | 共享 JSDoc 类型：job 描述、升级状态、检查结果 |

## 开发

```powershell
# 依赖（typescript + @types/node；只需一次）
npm install

# 类型校验：JSDoc + checkJs，只报错、不产出文件
npm run typecheck

# 语法检查
node --check index.js; node --check checker.js; node --check worker.js; node --check scheduler.js

# 单独跑一次检查（不依赖 dsh 运行时）
node --input-type=module -e "import('./checker.js').then(async m => console.log(JSON.stringify(await m.runCheck({ profileContext: { name: 'web', dir: '<profile 目录>', installAnchor: '<dsh>/package.json' } }), null, 2)))"

# 单独跑 worker（需要一份 job.json；建议把 dshHome 指到临时目录，避免写入真实状态）
node worker.js --job <job.json>
```

从本仓库安装：用 dsh 的插件管理（Plugins 页或 `plugin_manager` 的 `install_bundle`）指向本目录。
插件目录自包含引擎副本，装完不需要再指向仓库根。

发布到 npm：

```powershell
cd plugin
npm publish --registry=https://registry.npmjs.org
```

`scripts/Update-Dsh.ps1` 是提交进仓库的引擎副本。改了仓库根的 `Update-Dsh.ps1` 之后：

```powershell
npm run sync-engine    # 把仓库根引擎复制进 scripts/
npm run check-engine   # 只比对；不一致时退出码 1（提交前跑）
```

`prepack` 在发布时也会重跑一次复制，保证 tarball 里的引擎与仓库根一致。

改动 `index.js` / `worker.js` 后需要重新加载插件（停用再启用）才能生效。
