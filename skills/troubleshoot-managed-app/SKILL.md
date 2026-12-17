---
name: troubleshoot-managed-app
description: "Diagnose and fix an app on a Hostinger Managed Apps server (OpenClaw, Hermes Agent, n8n, Paperclip or another catalog app) that is down, not answering, erroring or out of date. Reads the server state, actions, metrics, the app's own gateway status, containers, logs and settings with secrets masked through the Hostinger MCP, names the cause with evidence, and applies the smallest fix once the user agrees: gateway restart, app restart, .env fix, app update, hard restart, then a restore. Triggers: my OpenClaw bot isn't answering, Hermes stopped replying, gateway offline, my Telegram bot is silent, n8n is down, my managed app shows an error, app container keeps restarting, update OpenClaw, my AI agent server is slow, out of memory or disk on my managed app. Don't use for: a KVM VPS, including apps run there with Docker Manager (use troubleshoot-vps), web hosting sites (use troubleshoot-website), or first-time app setup (use set-up-managed-app)."
---

# Troubleshoot a Managed App

One Managed Apps server and one symptom in; a named cause, the evidence for it, and a fix out. Stay read-only until the cause is stated and the user agrees to the fix. Installing or switching an app is `set-up-managed-app`; firewall, SSH keys and snapshots are `secure-managed-app`.

## Calling the operations

- Read the `inputSchema` that `search` returns before the first call of each operation. The Managed Apps operations are experimental and may change: if a name below is rejected as unknown, `search` for what the step does (e.g. "managed apps application logs").
- Run each operation with the execute tool `search` names: restores, deploys, recreates, restarts and deletes are `execute-destructive`; run-action, save-settings and update are `execute-write`.
- Batch reads with `multi-execute-read`; values pass between steps as `$steps.<i>.<path>`. A batch stops at its first failure. `managed-apps_applications_run-action` runs through `execute-write` even for actions that only read, such as `gateway.status`, so it cannot join a read batch; status and `settings.get` actions change nothing.
- `Too Many Attempts` is the API rate limit: wait about a minute, then retry that call once, and send no other calls meanwhile. HTTP 500 is usually temporary: retry a read once later. Never resend a change that failed with 500 straight away: it may have gone through, so check `managed-apps_actions_list` first and tell the user what you found.
- One change at a time per server. Most changes return an action: poll `managed-apps_actions_get` with `actionId` set to its `id`, waiting longer between checks (a restart takes about 3 minutes, an update or deploy up to 6; keep polling for 10 before calling it stuck), until `state` is `success` or `error` (`created`, `pending`, `delayed`, `started` are still running). Do not send a change while `managed-apps_virtual-machines_get` shows `action_lock` other than `unlocked`. An action that ends in `error` did not finish its change: read the logs and tell the user what failed before sending anything else.
- Secrets: `managed-apps_applications_settings` returns `.env` values whose key contains TOKEN, KEY, SECRET or PASSWORD as `__REDACTED__`. Never print a key the user gives you; show it masked, as `sk-…a1b2`.
- Confirm with the user before each of these, naming the server and what happens: `managed-apps_applications_restart` and `managed-apps_applications_update` (app down for a moment; update pulls new images), `managed-apps_applications_save-settings` (recreates every container), `owner.reset` on n8n (redeploys the app with a new owner sign-in), `managed-apps_virtual-machines_restart-without-shutdown` (hard restart: unsaved work in the app is lost), `managed-apps_snapshots_restore-virtual-machine` and `managed-apps_backups_restore-virtual-machine` (every change since then is lost; a backup restore also deletes the snapshot), and `managed-apps_virtual-machines_power-on`. A request to fix the app is not consent to any of them.

## 1. Find the server and its app

`managed-apps_virtual-machines_list`, skipping servers in `destroyed`; keep `id`, `hostname`, `state`, `action_lock`, `ip_addresses`, the primary `domains[].fqdn` and `applications[]` (`project_name`, `state`, `application.name`, and `application.version`, the latest version the catalog offers).

- The server is not in the list but `vps_virtual-machines_list` has it (for example OpenClaw or n8n run with Docker Manager on a KVM VPS): hand over to `troubleshoot-vps`.
- In neither list: the user has no Managed Apps server. Buying a plan is done in hPanel; come back once it is bought.

Then `managed-apps_actions_list`: a recent `error`, or a restore, recreate or move the user did not mention, is often the whole story.

| `state` | Meaning | Next |
| --- | --- | --- |
| `running` | the server is up | step 2 |
| `stopped` | the server is off | `managed-apps_virtual-machines_power-on` once the user agrees; its apps start with it |
| `suspended` | plan expired or suspended | renew or check the email in hPanel; nothing the API can do |
| `initial` | bought, waiting for setup | `set-up-managed-app` |
| `error` | the last operation failed | read `managed-apps_actions_list`; a restore (step 5) or Hostinger support |
| any other, with `action_lock` not `unlocked` | an action is running | wait and poll `managed-apps_actions_list` |

No app in `applications`: nothing to troubleshoot; `set-up-managed-app` installs one.

## 2. Ask the app first

`managed-apps_applications_run-action` with `virtualMachineId`, `projectName` (the app's `project_name`) and `applicationAction: "gateway.status"` (every OpenClaw, Hermes, n8n and Paperclip app has it). `online` means the app itself is up; `offline` means the server or the app is not running. `version` and `imageVersion` are what runs; older than `application.version` means an update is available.

Then one read batch:

- `managed-apps_applications_containers`: every service with `state` and `health`; `is_main` marks the one that decides whether the app is ready. A main service `restarting`, `exited` or `unhealthy` is the problem; a side service such as `redis` restarting can be too.
- `managed-apps_applications_logs`: the last 300 lines per container, oldest first. Read the main service's tail for the error.
- `managed-apps_applications_settings`: the compose file and `.env`. Show the user the `.env` keys with secrets masked; check that the AI key they use is present: `KEY=__REDACTED__` means a value is set, `KEY=` means it is empty. Also check that the compose file has not been edited into a broken state.
- `managed-apps_virtual-machines_metrics` with `period: "daily"` (or `weekly` for a slow decline). The daily series has 144 points: read only the `*_max` values and the last point, never print the series. `cpu_usage_max` (percent; a non-null `cpu_limit` means the CPU is capped), `memory_used_max` against `memory_total` and `disk_used_max` against the server's `disk_bytes` (bytes).

For a messaging bot that is up but silent, also run `channels.telegram.status` (or `channels.whatsapp.status` on OpenClaw): `configured`, `running` and `connected` say whether the channel itself is the problem. Fixing a channel is `set-up-managed-app` step 6.

## 3. Name the cause

| Evidence | Cause | Fix to propose |
| --- | --- | --- |
| `gateway.status` `offline`, app `state: stopped` | the app was stopped | `managed-apps_applications_start` |
| OpenClaw `offline` or stuck, containers `running` | the gateway hung | `gateway.restart` through run-action |
| main container `restarting` or `unhealthy`, log shows a crash | the app crashes | `managed-apps_applications_restart`; if the log names config, fix `.env` (step 4) |
| log says invalid or missing API key, `401` from the AI provider, out of credits | AI key wrong, missing or empty balance | a new key: `set-up-managed-app` step 5; or top up with the provider, Hostinger AI credits in hPanel |
| user wants the latest version, or the log names a fixed bug | outdated images | `managed-apps_applications_update` |
| `memory_used_max` near `memory_total`, `Killed` or `out of memory` in logs | out of memory | `managed-apps_applications_restart` now; a bigger plan in hPanel for good |
| `disk_used_max` near `disk_bytes`, `no space left on device` | disk full | clean up over SSH (`docker system df`, `docker image prune`) with the user, or a bigger plan in hPanel |
| containers fine, `gateway.status` `online`, the web address fails (`302` or `401` is the sign-in, not a failure) | firewall or domain | `managed-apps_firewalls_list`: an enabled firewall without HTTP and HTTPS rules blocks the web address; `secure-managed-app` |
| everything up, the bot silent | channel not connected or not paired | `set-up-managed-app` step 6 |
| n8n sign-in lost | owner forgot the login | `owner.reset` through run-action with `params.email` and `params.password` (the new sign-in; the app is redeployed) |

## 4. Fix, smallest first

1. `gateway.restart` (OpenClaw), or `managed-apps_applications_start` for a stopped app.
2. `managed-apps_applications_restart`. It keeps the containers, so it does not apply `.env` changes.
3. Fix `.env` or the compose file with `managed-apps_applications_save-settings`, as `set-up-managed-app` step 5 describes: whole files, every `__REDACTED__` line exactly as read. All containers are recreated; on `error` the files are saved but the deploy failed, so read the logs.
4. `managed-apps_applications_update`: pulls the latest images and recreates the containers; settings stay, and services pinned to a tag keep it.
5. `managed-apps_virtual-machines_restart-without-shutdown`: a hard restart of the whole server; unsaved work in the app is lost.
6. Restore, last resort (step 5).

## 5. Restore

- `managed-apps_snapshots_virtual-machine`: the single snapshot, kept one day (404 means none). `managed-apps_snapshots_restore-virtual-machine` brings the disk back to it; the snapshot stays.
- `managed-apps_backups_list-virtual-machine`, in its own call: only `completed` backups can be restored. When `search` finds no backup operation (an older Hostinger MCP), the user checks and restores backups in hPanel. `managed-apps_backups_restore-virtual-machine` with its `id` brings the disk back to that day and deletes the snapshot.

Name the date and everything that will be lost after it, and wait for the user's "yes".

## Apply the fix

State the cause, the evidence and the single change proposed, and make it only after the user agrees. Poll its action, then show the symptom is gone: `gateway.status` `online`, main container `running` and healthy, and the app's web address answering (`curl -sS -o /dev/null -w "%{http_code}\n" https://FQDN/`; `200`, or `302` or `401` from the app's sign-in, counts).

## Not available through the API

- Stopping the server (only a hard restart exists), creating a backup on demand, the browser terminal — hPanel.
- A bigger plan, AI credits, renewing a suspended plan — hPanel.
- Commands inside the server — SSH as `root` to an IP from `ip_addresses`, with a key added through `secure-managed-app`.
