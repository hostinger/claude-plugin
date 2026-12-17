---
name: set-up-managed-app
description: "Set up an app on a Hostinger Managed Apps server: OpenClaw, Hermes Agent, n8n, Paperclip or another catalog app. Picks the app from the catalog, asks for the AI provider key the app takes (the Hostinger AI key, OpenAI, Anthropic, Gemini or xAI) or the ChatGPT sign-in, deploys it with its .env, polls until it is running, connects Telegram or WhatsApp and hands over the app's web address and login. Also changes the AI key or switches the server to another app. Triggers: set up OpenClaw, install Hermes on my server, deploy n8n on my managed apps plan, my server says waiting for setup, connect my AI agent to Telegram, pair WhatsApp with OpenClaw, change the AI model or API key of my bot, use my ChatGPT account with OpenClaw, switch my server to another app. Don't use for: a KVM VPS (use provision-vps or deploy-to-vps), web hosting, an app that was working and broke (use troubleshoot-managed-app), or buying a plan."
---

# Set up a Managed App

From "I want an AI agent on Telegram" to a running catalog app the user can sign in to. An app that worked and broke is `troubleshoot-managed-app`; firewall, SSH keys and snapshots are `secure-managed-app`.

## Calling the operations

- Read the `inputSchema` that `search` returns before the first call of each operation. The Managed Apps operations are experimental and may change: if a name below is rejected as unknown, `search` for what the step does (e.g. "managed apps catalog").
- Run each operation with the execute tool `search` names: `managed-apps_applications_deploy`, recreates and deletes are `execute-destructive`; run-action, setup and save-settings are `execute-write`.
- Batch reads with `multi-execute-read`; values pass between steps as `$steps.<i>.<path>`. A batch stops at its first failure. `managed-apps_applications_run-action` runs through `execute-write` even for actions that only read, such as `gateway.status`, so it cannot join a read batch.
- `Too Many Attempts` is the API rate limit: wait about a minute, then retry that call once, and send no other calls meanwhile. HTTP 500 is usually temporary: retry a read once later. Never resend a setup, deploy or recreate that failed with 500: it may have gone through, so check `managed-apps_actions_list` first and tell the user what you found.
- One change at a time per server. Setup, deploy, recreate and save-settings return an action: poll `managed-apps_actions_get` with `actionId` set to its `id`, waiting longer between checks (a deploy takes about 4–6 minutes; keep polling for 10 before calling it stuck), until `state` is `success` or `error` (`created`, `pending`, `delayed`, `started` are still running). After setup or recreate the app deploy runs as a second action, listed in `managed-apps_actions_list`; poll that one too. An action that ends in `error` did not finish: read `managed-apps_applications_logs` and tell the user what failed.
- Secrets: never print an API key, bot token or password the user gives you, and never repeat it back; show it masked, as `sk-…a1b2`. `managed-apps_applications_settings` returns secret `.env` values as `__REDACTED__`; setup, a deploy on a new install and recreate refuse a redacted value, so never copy one into them.
- Confirm with the user before each of these, naming the server and what happens: `managed-apps_virtual-machines_recreate-with-application` (wipes every file, the app's data and the snapshot; cannot be undone), `managed-apps_virtual-machines_recreate-in-another-data-center` (erases the disk: app data, SSH keys, root password and snapshot; the IP addresses change; old backups can no longer be restored; once every 30 days), `managed-apps_applications_save-settings` and `managed-apps_applications_deploy` on an installed app (recreate the containers), and `channels.<channel>.disconnect` (the bot stops answering there).

## 1. Find the server

`managed-apps_virtual-machines_list`, skipping servers in `destroyed`; keep `id`, `hostname`, `state`, `data_center`, the primary `domains[].fqdn` and `applications[]`.

- Not in the list but in `vps_virtual-machines_list`: it is a KVM VPS; `deploy-to-vps` runs apps there with Docker Manager.
- In neither list: the user needs a Managed Apps plan, bought in hPanel. Come back to step 1 once it is bought.

| Server | Path |
| --- | --- |
| `state: initial` | step 4a, setup |
| `running`, no app | step 4b, deploy |
| `running`, another app | step 4c, recreate |
| `running`, the app the user wants | changing the AI key: step 5; a channel: step 6 |
| anything else | `troubleshoot-managed-app` |

## 2. Choose the app

`managed-apps_catalog_list` (the same list for every server) for `id`, `name`, `family` and `is_recommended`. Several apps can share a family, such as Hermes Agent (microVM) and Hermes WebUI; offer the `is_recommended` one unless the user names another. Then `managed-apps_catalog_get` with the `id`: `variables`, `channels` (`telegram` or `whatsapp`, with `access`: `pairing_code`, `user_id_allowlist` or `qr_code`), `login_username` and `kb_url`.

## 3. Build the .env

From the `variables` of `managed-apps_catalog_get`:

- **AI model.** Offer every variable with `role: ai_provider_key`, by its `label`: today the Hostinger AI key (`AI_ROUTER_API_KEY`, paid with Hostinger AI credits, bought in hPanel), OpenAI, Anthropic, Gemini and xAI. Ask which one and for its key; one is enough. OpenClaw and Hermes also accept the user's ChatGPT subscription instead of a key: when no `ai_provider_key` variable is `is_required: true`, deploy without one and sign in at step 5.
- **Login secret.** The variable with `role: login_secret` signs the user in to the app. Its `default` is generated for this server; send it in the `.env` and hand it over once at the end.
- **Required inputs.** Ask for every other variable with `is_required: true` and `is_input_visible: true`. For n8n that is the owner's email and password (`N8N_INSTANCE_OWNER_EMAIL`, `N8N_INSTANCE_OWNER_PASSWORD`; the password is kept only as a hash).
- **Leave the rest out.** Settings the catalog generates, such as the time zone and internal secrets, are filled in.

One `KEY=value` per line, at most 8192 characters.

## 4. Deploy

**a. Server in `initial`.** `managed-apps_data-centers_list`; pick the one closest to the user's audience and say which (moving later wipes the server and changes its IP addresses). `managed-apps_virtual-machines_setup` with `data_center_id`, `catalog_application_id` and `environment`. Without `catalog_application_id` the server comes up as Debian 13 with Docker and no app, for the user's own compose project over SSH; `environment` is refused then.

**b. Running, no app.** `managed-apps_applications_deploy` with `catalogApplicationId` and `environment`.

**c. Running another app.** `managed-apps_virtual-machines_recreate-with-application` with `catalog_application_id` and `environment`. Tell the user first: every file, the current app and its data, and the snapshot are deleted and cannot be restored; IP addresses and the domain stay. A snapshot does not help, since the recreate deletes it: anything worth keeping must be copied off over SSH first. Send it only after their "yes".

Then poll the actions until the app deploy reaches `success`, and check:

1. `managed-apps_applications_list`: the `project_name`, `state: running`.
2. `managed-apps_applications_containers`: the `is_main` service `running` and, where it has a health check, `healthy`.
3. `managed-apps_applications_logs`: no errors in the main service's tail, such as a rejected AI key.
4. `managed-apps_applications_run-action` with `gateway.status`: `online` with a `version`. Right after a deploy it can take a minute; retry a few times before treating `offline` as a failure.

## 5. Change the AI model or key

- **New key or provider on an installed app.** `managed-apps_applications_settings`, change or add only the provider line, and send the whole `.env` back with `managed-apps_applications_save-settings`, every `__REDACTED__` line exactly as read (a key left out is removed). Leave `content` out. A plain app restart does not apply `.env` changes; save-settings recreates the containers, which does.
- **ChatGPT sign-in** (OpenClaw and Hermes). `models.auth.openai.start` through run-action; give the user the sign-in link or code it returns and wait while they finish it in their browser. Poll `models.auth.openai.status` until it reports signed in. `models.auth.openai.cancel` stops a pending sign-in, `models.auth.openai.logout` removes it.

## 6. Connect a messaging channel

Channels are set through run-action, not through `.env`. Start with `channels.<channel>.settings.get` (`{}` when not set up; the bot token comes back redacted). Send `channels.<channel>.settings.update` with only the fields you change, named as `settings.get` returns them; never send a redacted token back. When `settings.get` is `{}` the field names are unknown (`search` does not document them): the user makes the first connection, bot token and Hermes user-ID allowlist, on the app's page in hPanel. After that the API handles `status`, `settings.get`, pairing list and approve, and disconnect.

- **Telegram token.** The user creates a bot with @BotFather; its token goes in `settings.update` when the fields are known, else in hPanel. Never echo it. `channels.telegram.status` should then show `configured`, `running` and `connected` with the `botUsername`.
- **OpenClaw Telegram (`pairing_code`).** The user messages the bot and receives a code. `channels.telegram.pairing.list` shows pending `requests`; `channels.telegram.pairing.approve` with `params.code` lets that user in. Approve only a code the user confirms is theirs.
- **Hermes Telegram (`user_id_allowlist`).** Only listed Telegram user IDs may talk to the bot. The user gets their numeric ID from a bot such as @userinfobot; add it in `settings.update`, or in hPanel as above.
- **OpenClaw WhatsApp (`qr_code`).** `channels.whatsapp.pairing.start` returns the pairing QR. If it comes as a link or as text the user can open and scan with WhatsApp → Linked devices, show it; otherwise send them to the app's page in hPanel to scan it. Poll `channels.whatsapp.pairing.poll` until it reports connected; `channels.whatsapp.pairing.cancel` stops it. Then `channels.whatsapp.status`.

## 7. Hand over

The app's address `https://FQDN/` (primary `domains[].fqdn`; a fresh domain can stay `pending` for a few minutes), the username (`login_username`, if any) and the login secret once, the AI provider (key masked), the connected channel and how to reach the bot, and `kb_url`. Next steps: `secure-managed-app` for a firewall, SSH key and snapshot.

## Not available through the API

- Buying or upgrading a Managed Apps plan, buying Hostinger AI credits — hPanel.
- Downloading the app's data — copy it off over SSH.

Moving to another data center is `managed-apps_virtual-machines_recreate-in-another-data-center`, only on the user's explicit request and after the confirmation above, with the server `running`: a stopped or unresponsive server loses its app instead of getting it redeployed.
