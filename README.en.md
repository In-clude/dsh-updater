<div align="center">
  <img src="./plugin/icon.svg" width="56" height="56" alt="dsh-updater icon" />
  <h1>dsh-updater</h1>
  <p><b>A better way to keep DeepSeek Harness up to date — version preview, pre-update backups, compatibility checks, and one-command rollback, with three entry points (DSH plugin / scripts / Skill) and identical behavior on Windows and Linux</b></p>

  <p>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm version" src="https://img.shields.io/npm/v/dsh-update-plugin" /></a>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-update-plugin" /></a>
    <a href="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml/badge.svg" /></a>
    <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  </p>

  <p>
    🌏 <a href="./README.md">中文</a> · <a href="./README.en.md"><b>English</b></a>
  </p>

  <p>
    <a href="#prerequisites">Prerequisites</a> ·
    <a href="#dsh-plugin-recommended">DSH plugin</a> ·
    <a href="#dsh-skill-optional">DSH skill</a> ·
    <a href="#script-usage">Script usage</a> ·
    <a href="#update-order-and-safeguards">Safeguards</a> ·
    <a href="#backups-and-rollback">Backups &amp; rollback</a> ·
    <a href="#faq">FAQ</a> ·
    <a href="#changelog">Changelog</a>
  </p>
</div>

- **DSH plugin** (recommended): install it into DSH, type `/update` in the input box to check and upgrade; DSH restarts automatically afterwards
- **Windows**: PowerShell (`Update-Dsh.ps1`, plus `.cmd` wrappers for double-clicking)
- **Linux**: native bash (`update-dsh.sh` + `check-updates.sh`), **no PowerShell required**

---

## Prerequisites

The following applies to **all three entry points** (plugin / skill / scripts):

- dsh is installed **globally via npm** (`npm i -g @deepseek-ai/dsh`, verify with `dsh --version`)
- `pnpm` is available (dsh's plugin manager relies on it; `pnpm --version`)
- The npm registry is reachable (you can point npm at a mirror such as `registry.npmmirror.com`)

Windows extras: PowerShell 7 (`pwsh`) or Windows PowerShell 5.1.

Plugin and skill extras: dsh runs with profiles (the Web / desktop builds do by default), and the
host is Windows (scheduled tasks).

Linux extras:

- `bash` ≥ 4.4 (the default on mainstream distributions)
- `node` (dsh itself depends on it; the scripts use node to parse JSON, so no `jq` needed)
- `dsh` / `npm` / `pnpm` on `PATH`
- `git` optional: needed for remote checks of `github:` dependencies and `git pull` for `link:` dependencies

## Files

| File | Platform | Purpose |
|---|---|---|
| `Update-Dsh.ps1` | Windows | Main script (PowerShell 7 / Windows PowerShell 5.1) |
| `check-updates.cmd` | Windows | Double-click preview: only lists available versions, **changes nothing** |
| `update-dsh.cmd` | Windows | Double-click update: asks for confirmation, then updates |
| `update-dsh.sh` | Linux | Main script (bash ≥ 4.4) |
| `check-updates.sh` | Linux | Preview only: equivalent to `update-dsh.sh --dry-run` |
| `skills/upgrade-dsh/` | Windows | Optional DSH skill: lets an agent orchestrate "preview → auto-upgrade after quitting DSH → verify after restart" |
| `plugin/` | Windows | DSH plugin: check and upgrade with `/update` inside DSH (periodic checks, scheduled-task worker after quit, auto-restart). Ships its own engine copy at `plugin/scripts/Update-Dsh.ps1` |
| `dsh-update-plugin` (npm) | Windows | The npm release of `plugin/`; add it to a profile and it works, with the engine copy bundled |

## DSH plugin (recommended)

`plugin/` is a [DSH](https://github.com/deepseek-ai/deepseek-harness) plugin (bundle), published to npm
as **`dsh-update-plugin`**. Once installed into a profile, `/update` in the input box checks and upgrades —
**no terminal, no agent**.

### Install

**Option A: install from npm (recommended; no clone needed)**

```powershell
dsh plugin --profile web add dsh-update-plugin
```

- Change `--profile web` to target another profile.
- Pin a version: `dsh plugin --profile web add dsh-update-plugin@0.1.1`.
- Upgrade the plugin itself: rerun `dsh plugin --profile web add dsh-update-plugin@latest` (`/update apply` also updates it as part of a normal upgrade).
- Uninstall: `dsh plugin --profile web remove dsh-update-plugin`.

The plugin directory ships its own engine copy (`plugin/scripts/Update-Dsh.ps1`), so neither install path
needs to find an engine elsewhere: installing from npm needs no checkout, and installing from this repo
doesn't depend on the engine at the repository root.
The npmmirror mirror is in sync; releases always go to `registry.npmjs.org`.

**Option B: install from this repository (for plugin development)**

1. Open DSH → **Plugins** in the sidebar → **Add plugin**
2. Pick this repository's `plugin/` directory
3. After it is installed, type `/update` in the input box to verify

This installs the plugin as a `link:` dependency, so reloading the plugin picks up code changes.
The plugin directory is self-contained: the engine copy lives at `plugin/scripts/Update-Dsh.ps1`, and
`/update apply` uses that copy, not the one at the repository root.
So after changing the root `Update-Dsh.ps1`, sync the copy before verifying:

```powershell
npm --prefix plugin run sync-engine    # root engine -> plugin/scripts/
npm --prefix plugin run check-engine   # compare only; exit code 1 when they differ
```

### Usage

After installation, type `/update` in the DSH input box and send it to see whether the core and your profile's plugins have new versions, along with the last upgrade's result, backup directory, and log path (see below). When updates are available, type `/update apply`: by default the plugin quits DSH, upgrades in the background, and restarts it automatically. See Commands below for the other subcommands.

**Since 0.1.8**, when a background check finds a newer dsh core, an open DSH Web page shows a floating card in the top-right corner (current → latest version). You can choose "Later" to hide it for 24 hours, or "Upgrade core…" — after a second confirmation, it upgrades only the dsh core through the existing full preview, scheduled-task worker, and exit/relaunch flow. The card is visible only while a Web page is open; turn it off with `notifyCoreUpdate` under "Update notice" on the plugin configuration page.

<p align="center">
  <img src="./assets/plugin-usage.png" alt="Update check results shown in DSH after sending /update in the input box" />
</p>

### Commands

| Command | Description |
|---|---|
| `/update` | Check for new versions of the core and the current profile's plugins (results cached for 10 minutes) |
| `/update --refresh` | Force a fresh check |
| `/update status` | Check results plus the status/backup/log of the last upgrade |
| `/update apply` | Full preview → queue a background worker → count down and quit DSH → upgrade → restart automatically |
| `/update apply --no-quit` | Queue only: don't quit and don't restart DSH; you close and reopen it yourself |
| `/update rollback [backup-id]` | Roll back plugins (latest backup by default; the core is never downgraded) |

### Configuration

**Since 0.1.4** the plugin has its own configuration page: open **Plugins → Installed →
`dsh-update-plugin`** and the form appears on the bundle page (between the description and the
plugin rows; no need to open the "DSH update check" row). Saving writes to the **current profile's**
`cordis.patch.yml`; all fields are `volatile`, so changes take effect immediately without restarting
DSH (the periodic check reschedules with the new interval).

| Field | Default | Description |
|---|---|---|
| `autoCheck` / `intervalHours` | on / 6 hours | First check 20 seconds after startup, then every interval |
| `notifyCoreUpdate` | on | Show an in-page floating notice when a newer dsh core is detected (only while a Web page is open) |
| `scope` / `profiles` | `All` / empty | Upgrade scope; empty means the engine discovers profiles automatically |
| `autoQuit` / `quitDelaySeconds` | on / 5 s | Whether to quit DSH after apply, and the countdown before quitting |
| `autoRelaunch` / `relaunchArgs` | on / empty | Whether to restart DSH after upgrading, plus extra arguments |
| `updaterRoot` | empty | Engine directory; empty means the plugin's bundled `scripts/Update-Dsh.ps1` |
| `waitTimeoutMinutes` | 120 | How long to wait for DSH to exit |
| `keepBackups` | 5 | Number of backup directories to keep after success |

The configuration page is the plugin's browser half and only appears in the Web profile; TUI/headless
has no page, so edit the profile patch described below.
If you are on 0.1.3 or earlier, upgrade the plugin (`dsh plugin --profile web add dsh-update-plugin@latest`)
and restart DSH before the page shows up.

You can also skip the form and add an override row with the same `id` to the current profile's
`cordis.patch.yml` (for example `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml`). A patch's `config`
is a **whole-block replacement**; fields you omit fall back to the `Config` defaults:

```yaml
- id: dsh-updater
  name: dsh-update-plugin
  config:
    intervalHours: 12
    autoQuit: false
```

Don't edit `node_modules/dsh-update-plugin/cordis.patch.yml` — those are the package's defaults and
get overwritten on upgrade.

### How it works

The actual upgrade has to run outside the DSH process: on Windows, DSH manages child processes with a
kill-on-close Job Object, so ordinary background processes die when DSH exits. The plugin therefore
registers a **scheduled task** to host the worker:

```
/update apply → full preview → write job.json → scheduled task starts the worker → count down and quit DSH
worker → wait for dsh processes to disappear → run Update-Dsh.ps1 -Scope All -Yes → restart dsh → write status → unregister the task
```

Logs and status live in `$DSH_HOME\.dsh-update-backups\logs\` (`auto-update-<timestamp>.log`,
`auto-update-latest.json`); backups are still handled by `Update-Dsh.ps1` and use the same locations as
the command-line flows.

### Limitations

- **Windows only** (scheduled tasks); on Linux use `update-dsh.sh`.
- DSH quits and restarts during an upgrade, so the current session is interrupted once — that is the
  physical prerequisite for replacing files that are in use; `/update apply --no-quit` turns both
  automation steps off and leaves closing/reopening to you.
- The upgrade engine is the plugin's bundled `scripts/Update-Dsh.ps1`; only if that copy is missing does
  it fall back to the `Update-Dsh.ps1` one level above the plugin. The `updaterRoot` setting points it at
  another engine directory explicitly.

## DSH skill (optional)

The repository ships a [DSH](https://github.com/deepseek-ai/deepseek-harness) skill
(`skills/upgrade-dsh/`) that lets an agent run the whole upgrade chain: preview available versions →
automatically upgrade through a Windows scheduled task after the user fully quits DSH → verify after
restart.

1. Copy the skill into DSH's global skills directory (Windows default `%USERPROFILE%\.dsh\skills\upgrade-dsh`):

   ```powershell
   $dest = Join-Path $env:USERPROFILE '.dsh\skills\upgrade-dsh'
   New-Item -ItemType Directory -Force $dest | Out-Null
   Copy-Item .\skills\upgrade-dsh\* $dest -Recurse -Force
   ```

2. In DSH, say "upgrade dsh" or invoke `/upgrade-dsh`. The skill runs `-DryRun` first, then registers a
   scheduled task `DSH-AutoUpdate-<timestamp>`: once all dsh processes exit it runs
   `Update-Dsh.ps1 -Scope All -Yes` and writes logs and status to `$DSH_HOME\.dsh-update-backups\logs\`;
   after restarting DSH, verify with `scripts\Get-DshUpdateStatus.ps1`.

The skill locates `Update-Dsh.ps1` in this order: `-UpdaterRoot` → `DSH_UPDATER_HOME` environment
variable → a path relative to the repository → the default path. If the repository isn't at the default
location, set the environment variable once after copying the skill:

```powershell
setx DSH_UPDATER_HOME "D:\tools\dsh-updater"
```

> The skill's "upgrade after quitting" mode depends on Windows Task Scheduler and is Windows-only; on
> Linux use `update-dsh.sh` directly.

## Script usage

This section covers the command-line scripts (`Update-Dsh.ps1` / `update-dsh.sh` and the two
double-click entry points). For the in-DSH `/update` flow, see [DSH plugin](#dsh-plugin-recommended) above.
The scripts print their console messages in Chinese.

### Windows

#### 1. Preview first

Double-click `check-updates.cmd` (or run `pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun`). It lists:

```
== 更新计划
   dsh 本体：0.2.0-rc.2 -> 0.2.1-rc.2
   web / example-plugin-a：1.2.3 -> 1.4.0
   web / example-plugin-b：0.5.0 -> 0.6.1
   web / my-local-plugin：本地 link 包（link:../my-local-plugin），跳过
```

#### 2. Quit DSH, then actually update

**Updating the core requires DSH to be fully closed** (including every `dsh` node process): npm has to
replace files that the running processes hold open. Plugin updates also reload modules in running
sessions, so quitting everything is the safest option.

Double-click `update-dsh.cmd`, confirm the plan, and press Enter.

#### 3. Restart DSH

Plugin and core changes take full effect on the next start.

### Linux

```bash
# First time: a .sh file cloned from git may not be executable; chmod once if needed
chmod +x update-dsh.sh check-updates.sh

# 1. Preview (changes nothing)
./check-updates.sh

# 2. Fully quit DSH, then actually update (interactive confirmation)
./update-dsh.sh

# Or non-interactive (cron / unattended)
./update-dsh.sh --yes

# 3. Restart DSH for the changes to take effect
```

If it isn't executable you can also run `bash update-dsh.sh`. On Linux the script:

- detects running dsh processes via `ps` (matching `@deepseek-ai/dsh/lib/bin.js` and the npm global bin
  symlink form `node /usr/local/bin/dsh`) and blocks core updates; falls back to scanning `/proc` when
  the container has no `ps`;
- defaults `$DSH_HOME` to `~/.dsh` (same as dsh itself; supports `~` and relative paths, overridable via
  environment variable);
- uses `node` to parse `package.json`, `pnpm outdated --format json`, and backup manifests, so no `jq`
  is needed;
- `check-updates.sh` only previews and rejects `--rollback` outright, so it can't modify anything by
  accident.

## Update order and safeguards

1. **Update the core first**: `npm install -g @deepseek-ai/dsh@latest`, and replace npm's `latest` with
   the actual command.
2. **Then update plugins**: for each profile run
   `dsh plugin --profile <name> update --latest <packages-to-update>`.
   - dsh's plugin manager checks peer version compatibility before and after installing: **incompatible
     versions are rolled back automatically**, so a profile never ends up "installed but refused at
     startup".
   - If a plugin is still incompatible after updating, the script prints the `allow-version` command
     that dsh suggests.
3. **Verify**: `dsh --profile <name> --dump-config` to confirm the profile still composes.
4. **Summary**: successes and failures are listed item by item, with logs and rollback commands.

With `--within-ranges` (Windows: `-WithinRanges`) the script doesn't pass `--latest` and only takes the
highest version inside the semver range declared in `package.json` (note that a range such as `^0.26.0`
won't move to 0.27/0.28 for 0.x versions; the default strategy is what gets you there).

**Non-registry dependencies** (`link:` / `file:` / `workspace:` / `github:` / `git+` / tarball URLs) are
not handled by `pnpm update`; they are listed separately in the plan with their type:

- `github:` dependencies get their remote default branch checked; if the pinned commit is behind, the
  script prints the upgrade command:
  `dsh plugin --profile <name> add github:<owner>/<repo>` (dsh checks plugin compatibility first);
- `link:` directories are preview-only by default; pass `--update-linked` (Windows: `-UpdateLinked`) to
  run `git pull --ff-only`.

## Options

### Windows (PowerShell)

| Option | Description |
|---|---|
| `-Scope All\|Core\|Plugins` | Update scope, default `All` (core + plugins) |
| `-Profile web,headless` | Target profiles; defaults to every `$DSH_HOME\profiles` directory that has a `package.json` |
| `-WithinRanges` | Only update within declared ranges (default: cross ranges and go to latest) |
| `-DryRun` | Preview only, change nothing |
| `-Yes` | No interactive confirmation (for scheduled tasks) |
| `-Force` | Continue even when DSH is running (not recommended; core updates usually still fail) |
| `-SkipIfRunning` | Exit quietly with code 0 when DSH is running (for scheduled tasks) |
| `-UpdateLinked` | Run `git pull --ff-only` in `link:` plugin directories (skipped by default; other non-registry dependencies are unaffected) |
| `-NoBackup` | Skip the pre-update backup (not recommended; gives up `-Rollback`) |
| `-Rollback` | Rollback mode; `-RollbackId 20261023-213045` picks a specific backup, latest by default |

### Linux (bash)

| Option | Description |
|---|---|
| `--scope all\|core\|plugins` | Update scope, default `all` (core + plugins) |
| `--profile <name>[,<name>]` | Target profiles; repeatable or comma-separated; defaults to every `$DSH_HOME/profiles` directory that has a `package.json` |
| `--within-ranges` | Only update within declared ranges (default: cross ranges and go to latest) |
| `--dry-run` / `-n` | Preview only, change nothing |
| `--yes` / `-y` | No interactive confirmation (for scheduled tasks) |
| `--force` | Continue even when DSH is running (not recommended; core updates usually still fail) |
| `--skip-if-running` | Exit quietly with code 0 when DSH is running (for scheduled tasks) |
| `--update-linked` | Run `git pull --ff-only` in `link:` plugin directories (skipped by default) |
| `--no-backup` | Skip the pre-update backup (not recommended; gives up `--rollback`) |
| `--rollback` | Rollback mode, latest backup by default |
| `--rollback-id <timestamp>` | Use with `--rollback` to pick a backup directory, e.g. `20261023-213045` |
| `-h, --help` | Show help |
| `-V, --version` | Show the version number |

The options map one-to-one across the two platforms; the Linux build uses GNU-style long options instead
of PowerShell's `-Name` form.

Examples:

```powershell
# Windows: update plugin(s) for web only, no core update, no prompts
pwsh -NoProfile -File .\Update-Dsh.ps1 -Scope Plugins -Profile web -Yes

# Windows: preview, and show how local link: plugins would be handled
pwsh -NoProfile -File .\Update-Dsh.ps1 -DryRun -UpdateLinked

# Windows: roll back to the state before the latest update
pwsh -NoProfile -File .\Update-Dsh.ps1 -Rollback
```

```bash
# Linux: update plugin(s) for web only, no core update, no prompts
./update-dsh.sh --scope plugins --profile web --yes

# Linux: preview, and show how local link: plugins would be handled
./update-dsh.sh --dry-run --update-linked

# Linux: roll back to the state before the latest update
./update-dsh.sh --rollback
```

## Backups and rollback

Before updating, each profile's `package.json`, `pnpm-lock.yaml`, `pnpm-workspace.yaml`,
`cordis.patch.yml`, and `compatibility.json` (only if present) are copied to:

```
$DSH_HOME/.dsh-update-backups/<timestamp>/     # on Windows: $DSH_HOME\.dsh-update-backups\
    manifest.json          # time, dsh versions before/after, backed-up profiles and files, per-item results
    update.log             # full output of this run
    web/...
```

Rollback restores those files and runs `pnpm install --frozen-lockfile`, putting plugin dependencies back
to the versions they had before the update.
Both platforms use the same backup layout and `manifest.json` schema, so they can read each other's
backups (a Windows backup can be `--rollback`-ed on Linux and vice versa; the Linux build tolerates the
BOM/CRLF that Windows PowerShell 5.1 writes when reading manifests).

If you want to see what a rollback would do, add `--dry-run`: `./update-dsh.sh --rollback --dry-run`
only lists the backup and the files it would restore, changing nothing (`check-updates.sh` rejects
rollback options).

> Rollback restores **plugins only**; it does not downgrade the dsh core. To downgrade the core:
> `npm install -g @deepseek-ai/dsh@<dshBefore from manifest.json>`

Rollback commands:

```powershell
pwsh -NoProfile -File .\Update-Dsh.ps1 -Rollback
```

```bash
./update-dsh.sh --rollback
```

## FAQ

**"DSH is running" is reported**
Quit DSH completely and rerun. For plugin-only updates: `-Scope Plugins` / `--scope plugins` (it asks
once more); for scheduled tasks: `-SkipIfRunning` / `--skip-if-running`.

**npm reports EBUSY / EPERM (Windows)**
Processes are still holding the DSH install directory (DSH windows, background jobs, terminal child
processes). End the relevant `node` processes and rerun. The script prints the command to restore the old
version.

**npm reports EACCES / EPERM (Linux)**
The global install directory isn't writable. Three options: use a user-level Node (nvm/volta); move the
npm global directory into user space (`npm config set prefix "$HOME/.npm-global"`, then add
`$HOME/.npm-global/bin` to `PATH`); or rerun with `sudo` temporarily (not recommended — root ownership
leaks into the global `node_modules`). The script prints a hint when it detects this class of error.

**Nothing happens from cron/systemd on Linux**
Without a terminal the script aborts interactive confirmation by default. Scheduled jobs should pass
`--yes --skip-if-running`, and cron's `PATH` must be able to find `node`/`dsh`/`npm`/`pnpm` (for an nvm
Node, source it explicitly or extend `PATH` in the crontab).

**`Permission denied` / `bash: ./update-dsh.sh: permission denied`**
`chmod +x update-dsh.sh check-updates.sh`, or run `bash update-dsh.sh`.

**node is not found (Linux)**
The Linux build uses node to parse JSON (no jq). Add node to `PATH`, or run the script from an nvm
environment.

**A plugin update fails with incompatible / rolled back**
The plugin's latest version doesn't support the current dsh core yet: update the core first (the script
already does that by default); if the core is already latest, wait for a compatible plugin release. You
can also explicitly authorize the version with the command the script prints:
`dsh plugin --profile web allow-version <package@version> --dsh-version <version> --accept-risk` — but
mismatched plugins carry crash or data-loss risk.

**pnpm reports Ignored build scripts / approve-builds**
pnpm 11 blocks dependency build scripts by default. Add the package names from the message to the
profile's `pnpm-workspace.yaml` `allowBuilds` (value `true`) and rerun.

**Windows: "This script is not digitally signed and cannot be run"**
Files downloaded or copied from the network carry a `Zone.Identifier` (Internet mark), and a `RemoteSigned`
execution policy refuses to load the unsigned `.ps1`. Three fixes:

1. Double-click `update-dsh.cmd` / `check-updates.cmd` — they run with `-ExecutionPolicy Bypass` and
   `Unblock-File` this directory before starting, so they are unaffected (recommended);
2. Unblock manually: `Get-ChildItem . -Recurse | Unblock-File`;
3. Run temporarily: `pwsh -NoProfile -ExecutionPolicy Bypass -File .\Update-Dsh.ps1`.

Cloning with `git clone` instead of downloading a ZIP avoids the problem at the source.

**Non-registry dependencies (`link:` / `github:` / `file:` etc.) were not updated**
npm/pnpm only update registry version ranges; these dependencies need separate handling: for `link:`
directories use `-UpdateLinked` / `--update-linked` to run `git pull --ff-only` (it fails safely when
there are local changes or divergence); when a `github:` pin is behind, upgrade with the printed
`dsh plugin --profile <name> add github:<owner>/<repo>` (this drops the commit pin and follows the default
branch; dsh checks plugin compatibility first); `file:` / `git+` / tarball URLs are only listed, never
modified.

**What happens to directories I dropped into `node_modules` manually, outside `package.json`?**
They aren't dependencies declared in `package.json`, pnpm doesn't manage them, and the scripts won't
delete or update them.

**After rollback pnpm says "Already up to date" and versions don't go back**
pnpm uses the lockfile's mtime for a quick check; the script refreshes timestamps after restoring the
backup. If you restore manually, run `pnpm install --frozen-lockfile --force` or `touch` the restored
files first to update their modification times.

## Scheduled updates (optional)

Update plugins automatically only (skipped while DSH is running; core updates are still best done by hand
because DSH must be quit):

Windows:

```
schtasks /Create /TN "DSH-Update-Plugins" /SC DAILY /ST 12:00 ^
  /TR "pwsh -NoProfile -ExecutionPolicy Bypass -File \"C:\tools\dsh-updater\Update-Dsh.ps1\" -Scope Plugins -Yes -SkipIfRunning"
```

Delete it: `schtasks /Delete /TN "DSH-Update-Plugins" /F`.

Linux (crontab, daily at 12:00):

```cron
0 12 * * * cd /opt/dsh-updater && ./update-dsh.sh --scope plugins --yes --skip-if-running >> /var/log/dsh-updater.log 2>&1
```

Note: after automatic plugin updates, DSH has to restart before they fully take effect.

## Known limitations

- Only applies to **npm-globally-installed** dsh; the desktop build and other install methods don't apply.
- Never downgrades the core and doesn't switch release channels (`latest` comes from npm registry's
  `dist-tags.latest`).
- Doesn't change a profile's `dsh.profile.bundles` selection, only dependency versions.
- Compatibility protection comes from dsh's plugin manager; runtime behavior changes across major
  versions still need a manual check after upgrading.
- The Linux build needs bash ≥ 4.4 and node; it can't run under `dash` or other shells.
- The Linux build implements Linux semantics (`ps`, paths, permission hints); macOS is not specifically
  adapted.
- The plugin build (`plugin/`) is Windows-only, and DSH quits and restarts once during an upgrade.
- The plugin's configuration page is a browser half that only appears in the Web profile; for TUI/headless
  edit the profile's `cordis.patch.yml`.

## Tested on

- Windows 11 + PowerShell 7.6 / Windows PowerShell 5.1
- Windows 11 + PowerShell 7.7.0 (plugin tested live): dsh `0.2.2-rc.5`, one real `/update apply`
  (a plugin went from 0.15.2 to 0.15.3, exit 0; backup, auto-restart, and task self-unregistration all
  worked); the worker's success/failure/timeout branches, scheduled-task hosting, and child-process
  encoding handling were each verified separately
- Linux bash build verified on real hardware: Kali Linux 6.19 (bash 5.3, node 24, pnpm 12, dsh
  `0.2.1-rc.5` installed globally via npm) — real `dsh --version`, `npm view`,
  `pnpm outdated --format json`, `ps` process detection (npm symlink form `node .../dsh`) and the
  `/proc` fallback without `ps`, `check-updates.sh` exec bit and preview, empty DSH_HOME, and a real
  plugin upgrade plan all passed.
- Full end-to-end cases on bash 5.2 (Git Bash/MSYS2) with a fake `DSH_HOME` and fake
  `dsh/pnpm/npm/git/ps`: real update, backup and `manifest.json`, `--rollback`, the plugin-incompatibility
  auto-rollback branch, `--skip-if-running`/`--force`, `--dry-run` rollback preview, rolling back a
  Windows manifest with BOM/CRLF, paths with spaces, blank/`~` DSH_HOME, invalid profile names, and
  argument error handling.
- dsh `0.2.0-rc.2` ~ `0.2.1-rc.5` (npm global install) + pnpm 11/12
- Verified: normal upgrade, plugin incompatibility auto-rollback by dsh, backup and rollback,
  `--dump-config` validation, non-registry dependency classification and GitHub remote checks, and
  automatic `Unblock-File` in the wrapper scripts

## Changelog

- **Plugin 0.1.10**: rewrote the dedicated README for the npm package page (`plugin/README.md` /
  `plugin/README.en.md`) — added an icon, badges, a `/update` screenshot, requirements (including the
  `engines.dsh` requirement of `^0.4.0-rc.1`), command and configuration tables, protection details, and
  limitations; images and documentation links now use absolute URLs that work on the npm page. Docs only;
  no behavior changes.
- **1.2.5**: version bump only to follow the release; engine behavior is unchanged.
- **Plugin 0.1.9**: adapt to DSH 0.4 (`0.4.0-rc.1`) — the timer service key moved from
  `timer` to `std:timer`, fixing the Host plugin not activating after the upgrade (which also removed
  the `/update` slash command); the Client's associated service key is migrated to
  `remote:settings` as well (the compatibility layer still accepts the old spelling, but the upgrade
  guide asks plugins to migrate). `engines.dsh` now requires `^0.4.0-rc.1`; users still on DSH 0.3
  should upgrade DSH before upgrading the plugin (or stay on plugin 0.1.8).
- **1.2.4**: version bump only to follow the release; engine behavior is unchanged.
- **Plugin 0.1.8**: added an in-page floating notice for new dsh core versions — when a background check finds a newer core, an already-open DSH Web page shows the current → latest version at the top right. "Later" hides it for 24 hours in that browser; "Upgrade core…" calls the existing `/update apply` pipeline and, after a second confirmation, upgrades only the core. Built on the public `shell.overlay` slot and an owner-only same-origin route, with a new `notifyCoreUpdate` switch (on by default). It appears only while a page is open.
- **Plugin 0.1.7**: fixed `/update --refresh` returning the stale cache when it collided with the
  automatic check already in progress — it now reuses and awaits the same check promise and shows the
  fresh result (previously, right after upgrading and restarting, `/update --refresh` still listed the
  old versions, as if the upgrade had failed).
- **1.2.3**: version bump only to follow the release; engine behavior is unchanged.
- **Plugin 0.1.6**: added the English plugin README (`plugin/README.en.md`); publishing notes now point at
  the GitHub Actions staged release.
- **1.2.2**: docs and release plumbing only — added the English READMEs (`README.en.md`,
  `plugin/README.en.md`) and moved releases to `npm stage publish` plus a maintainer's 2FA approval; engine
  behavior unchanged, the version number just follows the release.
- **Plugin 0.1.5**: the worker now writes "rollback completed / rollback failed / rolling back" for
  rollback jobs instead of always saying "upgrade", so `/update status` and `auto-update-latest.json`
  distinguish upgrades from rollbacks.
- **1.2.1**: the `Update-Dsh.ps1 -Rollback` / `update-dsh.sh --rollback` banner shows the mode line as
  "rollback" (and "rollback preview (no changes)" for previews) instead of "actual update"; same-batch
  wording fix as plugin 0.1.5.
- **Plugin 0.1.4**: added the plugin-page configuration form (browser half `plugin/client.js`, registered
  at `plugins.bundle.config`) — open the `dsh-update-plugin` bundle page under Plugins to change periodic
  checks, upgrade scope, quit/restart behavior, and execution details; saving writes to the current
  profile's `cordis.patch.yml` and takes effect immediately; the form can restore defaults at the bottom.
  The field list and `index.js`'s `Config` are checked for consistency offline by `npm run test:client`.
  Plugin metadata now honestly describes "check + upgrade".
- **Plugin 0.1.3 (not released separately)**: the engine copy `plugin/scripts/Update-Dsh.ps1` is now
  committed, making the plugin directory self-contained — installing from this repo (Option B) or copying
  `plugin/` elsewhere no longer depends on the root `Update-Dsh.ps1`. Added `npm run sync-engine` (sync
  the copy) and `npm run check-engine` (compare only; exit code 1 on drift); `prepack` still re-copies at
  publish time so the tarball matches the repository root.
- **Plugin 0.1.2**: `plugin/` adopts `tsc` type checking (JSDoc + `checkJs`,
  `npm --prefix plugin run typecheck`), with shared types in `plugin/types.js`. Also fixed a configuration
  schema crash found by type checking — `scope` used `z.enum`, which doesn't exist in schemastery, and
  threw `z.enum is not a function` when the schema library loaded; switched to `z.union`.
- **Plugin 0.1.1**: `/update apply --no-quit` now neither quits nor restarts dsh — after upgrading, the
  worker only writes status and logs, and you reopen dsh yourself (it used to restart according to
  `autoRelaunch`). Also published to npm as `dsh-update-plugin`; `prepack` copies `Update-Dsh.ps1` into
  the package's `scripts/`.
- **Plugin 0.1.0**: added the DSH plugin `plugin/` — `/update` inside DSH checks and upgrades, with
  periodic checks and caching, `/update apply` upgrades after quitting DSH through a scheduled task and
  restarts automatically, `/update status` shows results, and `/update rollback` rolls plugins back.
- **1.2.0**: added the native Linux bash build (`update-dsh.sh` / `check-updates.sh`, feature-aligned
  with the Windows build, using GNU-style long options); Windows logic unchanged, only the version number
  aligned.
- **1.1.0**: non-registry dependency (`link:`/`file:`/`workspace:`/`github:`/`git+`/URL) classification and
  labeling; `github:` dependencies check the remote default branch and print an upgrade command when
  behind; wrapper scripts run `Unblock-File` at startup to get past the execution-policy block (.cmd stays
  pure ASCII).
- **1.0.0**: first release. Core + plugin updates, compatibility rollback, backups, `-Rollback`, and
  scheduled-task options.

## License

[MIT](LICENSE)
