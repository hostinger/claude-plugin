---
name: secure-managed-app
description: "Secure a Hostinger Managed Apps server (OpenClaw, Hermes Agent, n8n, Paperclip or another catalog app) to a baseline: a firewall that keeps SSH and the app's web address open and closes the rest, SSH keys for root login, the root password on request, and a snapshot and backup check. Reads first, proposes each change with what it closes or removes, applies it only after the user agrees, and never locks the user out. Triggers: secure my OpenClaw server, set up a firewall on my managed app, close ports on my Hermes server, add my SSH key to my managed apps server, I can't SSH into my OpenClaw server, set the root password of my AI agent server, take a snapshot of my managed app, are backups on for my n8n server. Don't use for: a KVM VPS (use secure-vps), web hosting, or an app that is down (use troubleshoot-managed-app)."
---

# Secure a Managed App

Baseline hardening for one Managed Apps server. Read and report first; each change is proposed with what it closes or removes and made only after the user agrees. The rule that matters most: never lock the user, or the app's web address, out. A broken app is `troubleshoot-managed-app`; installing one is `set-up-managed-app`.

## Calling the operations

- Read the `inputSchema` that `search` returns before the first call of each operation. The Managed Apps operations are experimental and may change: if a name below is rejected as unknown, `search` for what the step does (e.g. "managed apps firewall rule").
- Run each operation with the execute tool `search` names: removals, deactivating the firewall and the root password are `execute-destructive`; create, add-rule, rule edits, activate, sync and snapshot take are `execute-write`.
- Batch reads with `multi-execute-read`; values pass between steps as `$steps.<i>.<path>`. A batch stops at its first failure.
- `Too Many Attempts` is the API rate limit: wait about a minute, then retry that call once, and send no other calls meanwhile. HTTP 500 is usually temporary: retry a read once later. Never resend a change that failed with 500 straight away: it may have gone through, so check the matching read or `managed-apps_actions_list` first and tell the user what you found.
- One change at a time per server. Activate, deactivate, remove, sync, snapshot and root password return an action: poll `managed-apps_actions_get` with `actionId` set to its `id`, waiting longer between checks, until `state` is `success` or `error` (`created`, `pending`, `delayed`, `started` are still running). Creating a firewall and adding, editing or removing a rule return the firewall; adding or removing SSH keys returns the key list. An action that ends in `error` did not finish: read the server again and tell the user what failed.
- Confirm with the user before each of these, listing exactly what changes: `managed-apps_firewalls_activate-on-virtual-machine` (drops every inbound connection no rule allows, the web address included), `managed-apps_firewalls_remove-rule` and `managed-apps_firewalls_edit-rule` (closes what the rule allowed once synced), `managed-apps_firewalls_deactivate-on-virtual-machine` and `managed-apps_firewalls_remove` (open every port), `managed-apps_ssh-keys_add-to-virtual-machine` (grants root access at once), `managed-apps_ssh-keys_remove-from-virtual-machine` (immediate; cannot be undone), `managed-apps_virtual-machines_set-root-password` and `managed-apps_snapshots_take-virtual-machine` (replaces the existing snapshot).

## 1. Find the server

`managed-apps_virtual-machines_list`, skipping servers in `destroyed`; keep `id`, `hostname`, `state` (must be `running`), `ip_addresses`, the primary `domains[].fqdn` and `applications[].project_name`.

- Not in the list but in `vps_virtual-machines_list`: it is a KVM VPS; use `secure-vps`.
- In neither list: no Managed Apps server on this account. Buying a plan is done in hPanel.

## 2. Read the current state (read-only)

One batch:

- `managed-apps_firewalls_list`: the firewall (one per server at most) with `is_enabled`, `is_synced` and its `rules` (`protocol`, `port`, `source`, `source_detail`). Empty, or `is_enabled: false`, means every port is open.
- `managed-apps_ssh-keys_list-on-virtual-machine`: the keys that can log in as `root`, keys added by hand on the server included.
- `managed-apps_applications_settings`: the compose file. Note every published port; the first one is served on public port 80, so the app's web address needs HTTP and HTTPS, not that port.
- `managed-apps_snapshots_virtual-machine`, last in the batch: a 404 means no snapshot, and the error stops the batch.

Then `managed-apps_backups_list-virtual-machine` in its own call: the newest `completed` backup and its date. When `search` finds no backup operation (an older Hostinger MCP), tell the user to check backups in hPanel and carry on.

From outside, with the IP written out (run the same against `192.0.2.1` first: any port that answers there is faked by the local network, so judge it with `curl`; on macOS add `-G 3`):

```bash
nc -zv -w 3 IP 22; nc -zv -w 3 IP 80; nc -zv -w 3 IP 443
curl -sS -o /dev/null -w "%{http_code}\n" https://FQDN/
```

Also check each other port the compose file publishes.

## 3. Report and propose

```
swift-maple-482913.hostingersite.com (203.0.113.10), Hermes Agent
- No firewall; 22, 80 and 443 answer, plus 3000 published by the compose file
- 1 SSH key on root (me@laptop)
- Snapshot: none. Last backup: 2026-12-13 (weekly)

Proposed:
1. Firewall "hermes-web": SSH 22, HTTP 80, HTTPS 443 from any; 3000 closes
2. Snapshot now as a checkpoint (kept one day)
```

Every port that answers from outside is either in the proposed rules or named as closing. Wait for the user to agree, item by item if they prefer.

## 4. Firewall

Only allow rules exist. While the firewall is enabled, inbound traffic no rule allows is dropped, both direct connections and the app's web address, so the web address needs HTTP and HTTPS rules.

1. No firewall: `managed-apps_firewalls_create` with a `name` (letters, digits, spaces and `_ . @ -`). It starts disabled and without rules.
2. `managed-apps_firewalls_add-rule` per port, SSH first: `protocol: "SSH"`, `"HTTP"` and `"HTTPS"` with `source: "any"`. Any other port only when the compose file publishes it and the user wants it reachable: `protocol: "TCP"` with its `port`. Use `source: "custom"` with `source_detail` (an IP or CIDR) for admin ports, and for SSH only when the user asks, after confirming their current public IP.
3. `managed-apps_firewalls_list` to check every agreed rule is there. Never activate a firewall without the SSH rule: one with no rules blocks everything.
4. After the user's "yes": `managed-apps_firewalls_activate-on-virtual-machine`, then poll its action.
5. `managed-apps_firewalls_list` again; if `is_synced` is `false`, `managed-apps_firewalls_sync` and poll. Later rule edits on an enabled firewall wait for a sync too.
6. Re-run the step 2 checks: 22 answers, the web address returns the app (`200`, or `302` or `401` from its sign-in), and only the agreed ports answer. If SSH or the web address fails, add the missing rule and sync, or `managed-apps_firewalls_deactivate-on-virtual-machine` while you sort it out.

## 5. SSH keys and the root password

1. No key yet: the user's public key, e.g. `~/.ssh/id_ed25519.pub`. Only `ssh-ed25519` and `ecdsa-sha2-nistp256/384/521` keys are accepted; RSA and DSA are refused. Without one, ask before creating it (`ssh-keygen -t ed25519 -f ~/.ssh/id_ed25519`). Never send a private key.
2. `managed-apps_ssh-keys_add-to-virtual-machine` with `keys: ["<contents of the .pub file>"]`, then prove it: `ssh -o BatchMode=yes -o StrictHostKeyChecking=accept-new root@IP true`.
3. Unknown keys in the list: name them and ask. Remove only what the user identifies, with `managed-apps_ssh-keys_remove-from-virtual-machine` and `keys: ["<key as listed>"]`. Never remove the key the user logs in with unless another key passed the `BatchMode=yes` test in this session, or the user just set a root password (item 4 below) and confirmed it works.
4. Root password only when the user asks: `managed-apps_virtual-machines_set-root-password`. 12–50 characters with an uppercase letter, a lowercase letter, a digit and one of `-().&@?'#;/,+` (no other symbols); passwords from known leaks are refused. Generate it, give it to the user once, and never store it.

## 6. Snapshot and backups

- `managed-apps_snapshots_take-virtual-machine` as a checkpoint once the hardening is verified. One snapshot per server, kept one day; a new one replaces the old one, so ask first.
- Backups are made by Hostinger; `managed-apps_backups_list-virtual-machine` shows them (or hPanel, when `search` has no backup operation), and a backup restore also deletes the snapshot. A restore is `troubleshoot-managed-app` step 5.

## Not available through the API

- Creating a backup on demand, changing the backup schedule, the browser terminal — hPanel.
- Account-level saved SSH keys — hPanel.
- Anything inside the server (sshd settings, ufw, fail2ban) — SSH as `root`.
