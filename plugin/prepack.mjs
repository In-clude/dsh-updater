/**
 * 让插件自带一份更新引擎 `scripts/Update-Dsh.ps1`（已提交，插件目录自包含）。
 *
 * 默认（npm 打包前自动执行）：把仓库根的 `Update-Dsh.ps1` 复制进包内 `scripts/`，
 * 保证发布出来的 tarball 与仓库根引擎一致。
 * `--check`：只比对、不写文件；不一致时退出码 1（提交前跑一次，防止两份副本漂移）。
 */
import { readFileSync, copyFileSync, existsSync, mkdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const checkOnly = process.argv.includes('--check')
const here = dirname(fileURLToPath(import.meta.url))
const source = process.env.DSH_UPDATER_ENGINE || join(here, '..', 'Update-Dsh.ps1')
const target = join(here, 'scripts', 'Update-Dsh.ps1')

if (!existsSync(source)) {
  process.stderr.write(`[prepack] 找不到更新引擎：${source}\n`)
  process.stderr.write('[prepack] 请在仓库的 plugin/ 目录执行，或用 DSH_UPDATER_ENGINE 指定 Update-Dsh.ps1。\n')
  process.exit(1)
}

if (checkOnly) {
  if (!existsSync(target)) {
    process.stderr.write(`[check-engine] 插件内缺少引擎副本：${target}\n`)
    process.stderr.write('[check-engine] 运行 npm run sync-engine 生成后提交。\n')
    process.exit(1)
  }
  if (!readFileSync(source).equals(readFileSync(target))) {
    process.stderr.write('[check-engine] 插件内的引擎副本与仓库根 Update-Dsh.ps1 不一致。\n')
    process.stderr.write('[check-engine] 运行 npm run sync-engine 同步后提交。\n')
    process.exit(1)
  }
  process.stdout.write('[check-engine] 插件内引擎副本与仓库根一致。\n')
  process.exit(0)
}

mkdirSync(dirname(target), { recursive: true })
copyFileSync(source, target)
process.stdout.write(`[prepack] 已复制更新引擎到 ${target}\n`)
