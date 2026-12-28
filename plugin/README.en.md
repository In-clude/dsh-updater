<div align="center">
  <img src="https://raw.githubusercontent.com/In-clude/dsh-updater/main/plugin/icon.svg" width="64" height="64" alt="dsh-update-plugin icon" />
  <h1>dsh-update-plugin</h1>
  <p><b>Check, upgrade, and roll back dsh from DeepSeek Harness with <code>/update</code> — no terminal, no commands to look up</b></p>

  <p>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm version" src="https://img.shields.io/npm/v/dsh-update-plugin" /></a>
    <a href="https://www.npmjs.com/package/dsh-update-plugin"><img alt="npm downloads" src="https://img.shields.io/npm/dm/dsh-update-plugin" /></a>
    <a href="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml"><img alt="CI" src="https://github.com/In-clude/dsh-updater/actions/workflows/ci.yml/badge.svg" /></a>
    <a href="https://opensource.org/licenses/MIT"><img alt="License: MIT" src="https://img.shields.io/badge/License-MIT-yellow.svg" /></a>
  </p>

  <p>🌏 <b>English</b> · <a href="https://github.com/In-clude/dsh-updater/blob/main/plugin/README.md">简体中文</a></p>
</div>

`dsh-update-plugin` is a [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) (`dsh`) plugin (bundle) that brings **update checks, backups, upgrades, compatibility checks, and rollback** for the dsh core and profile plugins into the DSH input box. It is for **npm-globally-installed dsh on Windows**.

## Features

- **Update checks**: `/update` compares the dsh core and the current profile's plugins against available new versions (results cached for 10 minutes); `/update --refresh` forces a fresh check.
- **Guided upgrade**: `/update apply` runs the full preview, hands off to a background worker, counts down and quits DSH, upgrades, and restarts automatically; `--no-quit` only queues the job and neither quits nor restarts.
- **Backups and protection**: the engine backs up before upgrading, verifies plugin peer compatibility, and rolls back automatically when a plugin is incompatible; `/update rollback` rolls plugins back, while `/update status` shows the result, backup directory, and log path.
- **Core update notice**: when a background check finds a newer dsh core, an open DSH Web page shows a floating card in the top-right corner; choose "Later" (hide for 24 hours) or confirm "Upgrade core…" (0.1.8+; turn it off with `notifyCoreUpdate`).
- **Configuration page**: the bundle page under **Plugins → Installed → `dsh-update-plugin`** has a configuration form whose changes take effect immediately (0.1.4+).

## Requirements

- **DSH**: an npm-global install of `@deepseek-ai/dsh` (`npm i -g @deepseek-ai/dsh`, verify with `dsh --version`). The plugin's `engines.dsh` requires `^0.4.0-rc.1`; on DSH 0.3, upgrade DSH first or stay on plugin 0.1.8. DSH must run with a profile (the Web and desktop builds do by default).
- **Platform**: **Windows only** — upgrades rely on Windows Task Scheduler; on Linux use `update-dsh.sh` from the repository.
- **PowerShell**: PowerShell 7 (`pwsh`) or Windows PowerShell 5.1.
- **pnpm**: required by DSH's plugin management.
- **Network**: access to the npm registry (a mirror is fine).

## Install

Install from npm (the package bundles the update engine, so no checkout is needed):

```powershell
dsh plugin --profile web add dsh-update-plugin
```

- Target another profile by changing `--profile web`.
- Pin a version: `dsh plugin --profile web add dsh-update-plugin@<version>` (for example `@0.1.10`).
- Upgrade the plugin itself: rerun `dsh plugin --profile web add dsh-update-plugin@latest` (`/update apply` also updates the plugin as part of a normal upgrade).
- Uninstall: `dsh plugin --profile web remove dsh-update-plugin`.

The update engine ships as `scripts/Update-Dsh.ps1` inside the package. After installing, type `/update` in the DSH input box to verify.

## Usage

After installation, type `/update` in the DSH input box and send it to see whether the core and your profile's plugins have new versions, along with the last upgrade's result, backup directory, and log path (see below). When updates are available, type `/update apply`: by default the plugin quits DSH, upgrades in the background, and restarts it automatically.

> **Usage note (new sessions)**: if the **very first message of a brand-new session** is `/update`, the command runs normally but its result card isn't shown. This is a DSH client issue (0.2.2 and earlier) that treats a session containing only command nodes and no ordinary messages as empty; it's unrelated to this plugin (discussions #6286 / #10266 / #4066). **Send one ordinary message first, then run `/update`** and the output appears. `/update apply` is unaffected: queueing, quitting, and restarting all work; only the confirmation text is invisible.

<p align="center">
  <img src="https://raw.githubusercontent.com/In-clude/dsh-updater/main/assets/plugin-usage.png" alt="Update check results shown in DSH after sending /update in the input box" />
</p>

**Since 0.1.8**, when a background check finds a newer dsh core, an open DSH Web page shows a floating card in the top-right corner (current → latest version). You can choose "Later" to hide it for 24 hours, or "Upgrade core…" — after a second confirmation, it upgrades only the dsh core through the existing full preview, scheduled-task worker, and exit/relaunch flow. The card is visible only while a Web page is open; turn it off with `notifyCoreUpdate` on the plugin configuration page.

### Commands

| Command | Description |
|---|---|
| `/update` | Check for new versions of the dsh core and the current profile's plugins (results cached for 10 minutes) |
| `/update --refresh` | Force a fresh check |
| `/update status` | Check results plus the status, backup, and log of the last upgrade |
| `/update apply` | Full preview → queue a background worker → count down and quit DSH → upgrade → restart automatically |
| `/update apply --no-quit` | Queue only: don't quit and don't restart DSH; you close and reopen it yourself |
| `/update rollback [backup-id]` | Roll back plugins (latest backup by default; the core is never downgraded) |

## Configuration

**Since 0.1.4** the plugin has its own configuration page: open **Plugins → Installed → `dsh-update-plugin`** and the form appears on the bundle page (between the description and the plugin rows; no need to open the "DSH update check" row). Saving writes to the **current profile's** `cordis.patch.yml`; all fields are `volatile`, so changes take effect immediately without restarting DSH (the periodic check reschedules with the new interval).

| Field | Default | Description |
|---|---|---|
| `autoCheck` / `intervalHours` | on / 6 hours | First check 20 seconds after startup, then every interval (1–168 hours) |
| `notifyCoreUpdate` | on | Show an in-page floating notice when a newer dsh core is detected (only while a Web page is open) |
| `scope` / `profiles` | `All` / empty | Upgrade scope (`All` / `Core` / `Plugins`); empty `profiles` means the engine discovers profiles automatically |
| `autoQuit` / `quitDelaySeconds` | on / 5 s | Whether to quit DSH after `/update apply`, and the countdown before quitting (0–60 s) |
| `autoRelaunch` / `relaunchArgs` | on / empty | Whether to restart DSH after upgrading, plus extra arguments for the restart command |
| `updaterRoot` | empty | Engine directory; empty means the plugin's bundled `scripts/Update-Dsh.ps1` |
| `waitTimeoutMinutes` | 120 | How long to wait for DSH to exit (5–720 minutes) |
| `keepBackups` | 5 | Number of backup directories to keep after success (1–30) |

The configuration page is the plugin's browser half and only appears in the Web profile; TUI/headless has no page, so edit the profile patch directly. You can also skip the form and add an override row with the same `id` to the current profile's `cordis.patch.yml` (for example `%USERPROFILE%\.dsh\profiles\web\cordis.patch.yml`). A patch's `config` is a **whole-block replacement**; fields you omit fall back to the `Config` defaults:

```yaml
- id: dsh-updater
  name: dsh-update-plugin
  config:
    intervalHours: 12
    autoQuit: false
```

Don't edit `node_modules/dsh-update-plugin/cordis.patch.yml` — those are the package's defaults and get overwritten on upgrade.

## How it works and how it protects you

The actual upgrade has to run outside the DSH process: on Windows, DSH manages child processes with a kill-on-close Job Object, so ordinary background processes die when DSH exits. The plugin therefore registers a **scheduled task** to host the worker:

```
/update apply → full preview → write job.json → scheduled task starts the worker → count down and quit DSH
worker → wait for dsh processes to disappear → run scripts/Update-Dsh.ps1 -Scope All -Yes → restart dsh → write status → unregister the task
```

- The engine backs up before upgrading and checks plugin peer compatibility; an incompatible plugin is rolled back automatically.
- After success only the most recent N backups are kept (`keepBackups`, default 5).
- Logs and status live in `$DSH_HOME\.dsh-update-backups\logs\` (`auto-update-<timestamp>.log`, `auto-update-latest.json`); backups live in `$DSH_HOME\.dsh-update-backups\<timestamp>\` with a `manifest.json`.

## Limitations

- **Windows only**: this relies on Task Scheduler; on Linux use `update-dsh.sh` from the repository.
- **DSH must quit during an upgrade**: DSH locks its own installation directory, so files can only be replaced after every DSH process has exited; DSH restarts afterwards and the current session is interrupted once. `/update apply --no-quit` only queues the job and neither quits nor restarts DSH.
- **Compatibility is decided by the full preview**: the lightweight check only answers "is there a new version"; whether a version is usable is decided by the full preview and the engine's compatibility checks.
- **The configuration page and update notice are Web-only**: for TUI/headless, edit the profile patch; the notice is visible only while a Web page is open and sends no system notification or sound. Turning `notifyCoreUpdate` off does not affect periodic checks or `/update`.
- **The engine ships with the plugin**: `/update apply` uses the bundled `scripts/Update-Dsh.ps1`; set `updaterRoot` to point at a different engine directory when needed.

## Documentation

- [Detailed plugin documentation (DETAIL.md)](https://github.com/In-clude/dsh-updater/blob/main/plugin/docs/DETAIL.md)
- [Repository README: script usage, FAQ, and changelog](https://github.com/In-clude/dsh-updater#readme)
- [简体中文](https://github.com/In-clude/dsh-updater/blob/main/plugin/README.md)
- [Issues](https://github.com/In-clude/dsh-updater/issues)

## Development and publishing

To install from the repository, point dsh's plugin manager (the Plugins page or `plugin_manager`'s `install_bundle`) at this directory; it is self-contained thanks to the engine copy at `scripts/Update-Dsh.ps1`, so there's no need to point it at the repository root. After changing the repository root's `Update-Dsh.ps1`, sync the copy first:

```powershell
npm --prefix plugin run sync-engine    # repository root engine -> plugin/scripts/
npm --prefix plugin run check-engine   # compare only; exit code 1 when they differ (run before committing)
```

Run type checking and the offline tests in `plugin/` (run `npm install` once first):

```powershell
npm run typecheck
npm run test:client
npm run test:host
npm run test:notice
```

Changes to `index.js` / `worker.js` require reloading the plugin (disable, then enable); changes to `client.js` require reinstalling the plugin, restarting DSH, and refreshing the page. Publishing is handled by GitHub Actions with `npm stage publish` and a maintainer's 2FA approval; see [AGENTS.md](https://github.com/In-clude/dsh-updater/blob/main/AGENTS.md) for the full conventions.

## License

[MIT](https://github.com/In-clude/dsh-updater/blob/main/LICENSE)
