# dsh-update-plugin

**English** | [简体中文](README.md)

A DSH plugin (bundle) that checks for and performs dsh updates. The npm package is published as
`dsh-update-plugin`.

- `/update` checks for new versions of the core and the current profile's plugins; `/update apply` quits
  dsh, lets a scheduled task run the upgrade, and restarts automatically (`--no-quit` only queues the job:
  it neither quits nor restarts).
- When a background check finds a newer dsh core, an open DSH Web page shows a floating card in the top
  right: "Later" hides it for 24 hours, and "Upgrade core…" — after a second confirmation — upgrades only
  the core through the existing `/update apply` preview, worker, and exit/relaunch pipeline. Switch it off
  with `notifyCoreUpdate`; it is visible only while a Web page is open.
- The plugin page (**Plugins → Installed → dsh-update-plugin**, the bundle page) has a configuration form
  for periodic checks, upgrade scope, quit/restart behavior, and execution details; saving takes effect
  immediately.
- The upgrade engine is `scripts/Update-Dsh.ps1` (bundled with the plugin and committed; it is the same
  file as the repository root's `Update-Dsh.ps1`), and it owns backups, compatibility checks, and rollback.
  After changing the engine, run `npm run sync-engine` to sync the copy and `npm run check-engine` to verify
  the two copies match.
- Details are in [docs/DETAIL.md](docs/DETAIL.md).

> **Usage note (new sessions)**: if the **very first message of a brand-new session** is `/update`, the
> command runs normally but its result card isn't shown. This is a DSH client issue (0.2.2 and earlier) that
> treats a session containing only command nodes and no ordinary messages as empty; it's unrelated to this
> plugin (discussions #6286 / #10266 / #4066). **Send one ordinary message first, then run `/update`** and
> the output appears. `/update apply` is unaffected: queueing, quitting, and restarting all work; only the
> confirmation text is invisible.

## Install

Install from npm (the package bundles the update engine, so no checkout is needed):

```powershell
dsh plugin --profile web add dsh-update-plugin
```

Change `--profile` for another profile; pin a version with `dsh-update-plugin@0.1.1`; uninstall with
`dsh plugin --profile web remove dsh-update-plugin`. After installing, type `/update` in the input box to
verify (**in a new session, send a message first** — see the usage note above).

## Modules

| File | Runs in | Responsibility |
|---|---|---|
| `index.js` | dsh process | Commands, periodic checks, update-notice state/upgrade routes, queueing the worker, requesting quit |
| `client.js` | Browser (Web profile) | Configuration form on the bundle page (reads/writes the `dsh-updater` entry through `ctx.remote.settings`) and the `shell.overlay` core-update notice |
| `checker.js` | Both | Version reading, registry queries, status file |
| `worker.js` | Scheduled task (out of process) | Waits for dsh to exit, runs the engine, restarts dsh |
| `scheduler.js` | dsh process | schtasks register/start/delete |
| `output.js` | Both | Child-process output decoding (PowerShell emits GBK on Windows) |
| `types.js` | Not loaded | Shared JSDoc types: job description, upgrade status, check result |
| `test/client.test.mjs` | Offline test | Slot contract for the config form, field/render/conversion assertions (no browser or React packages needed) |
| `test/check-race.test.mjs` | Offline test | While a background check is running, `/update --refresh` reuses the same promise and returns the fresh result |
| `test/notice.test.mjs` | Offline test | Core-update decision, owner-only routes, rejected upgrade requests, and no false notice from stale state after upgrading |

`client.js` is a prebuilt client bundle served directly by the host (`window.__ModuleLoader__` lazy
factory) and has no build step. Its field list and value ranges must be kept in sync with `Config` in
`index.js` by hand; `npm run test:client` verifies the two agree.

## Development

```powershell
# Dependencies (typescript + @types/node; once)
npm install

# Type check: JSDoc + checkJs, reports errors only, emits nothing
npm run typecheck

# Offline tests for the config form: slot contract, fields vs Config, rendering, save/validation conversion
npm run test:client

# Host-side check concurrency regression: --refresh waits for the running check and gets its result
npm run test:host

# Host-side update notice tests: owner routes, version decision, and no-side-effect rejections
npm run test:notice

# Syntax check
node --check index.js; node --check checker.js; node --check worker.js; node --check scheduler.js; node --check client.js

# Run one check without the dsh runtime
node --input-type=module -e "import('./checker.js').then(async m => console.log(JSON.stringify(await m.runCheck({ profileContext: { name: 'web', dir: '<profile dir>', installAnchor: '<dsh>/package.json' } }), null, 2)))"

# Run the worker alone (needs a job.json; point dshHome at a temp directory so it doesn't write real state)
node worker.js --job <job.json>
```

Install from this repository: use dsh's plugin manager (the Plugins page or `plugin_manager`'s
`install_bundle`) pointed at this directory. The plugin directory is self-contained, so after installing
there's no need to point it at the repository root.

Publishing to npm is handled by GitHub Actions (see
[Publishing and CI in AGENTS.md](https://github.com/In-clude/dsh-updater/blob/main/AGENTS.md#发布与-ci维护者)): publishing a GitHub Release runs
`npm stage publish` automatically and a maintainer then approves it with 2FA. Locally, only check the
package contents:

```powershell
npm pack --dry-run
```

`scripts/Update-Dsh.ps1` is the engine copy committed to the repository. After changing the repository
root's `Update-Dsh.ps1`:

```powershell
npm run sync-engine    # copy the root engine into scripts/
npm run check-engine   # compare only; exit code 1 when they differ (run before committing)
```

`prepack` also re-copies once at publish time, so the engine in the tarball matches the repository root.

Changes to `index.js` / `worker.js` require reloading the plugin (disable, then enable) to take effect;
changes to `client.js` require reinstalling the plugin, restarting DSH, and refreshing the page so the
browser gets the new module generation. When installed from the repository directory (`link:`), bump the
version and rerun `dsh plugin --profile web add <this-repo>/plugin`, then restart with the new generation.
