# Hostinger Plugin for Claude Code

Deploy, manage and monitor your Hostinger services directly from Claude Code.

Runs as a **remote MCP server** — there is nothing to install on your machine. No
Node.js, no npm, no local server process.

## What's included

A single remote Hostinger MCP server at `https://mcp.hostinger.com`, covering:

| Service | Description |
|---|---|
| Websites | Deploy websites, manage hosting plans, SSH keys, build logs |
| Domains & DNS | Search, register, manage domain portfolio, DNS records and snapshots |
| Ecommerce | Online stores, product catalogs, ecommerce tools |
| Email Marketing | Contacts, contact groups, segments, profiles |
| Email | Mailboxes and email service management |
| WordPress | WordPress site management |
| Subscriptions & Payments | Subscriptions, payment methods, catalog, orders |
| VPS | Virtual servers, firewalls, snapshots, monitoring |

Plus seven **web hosting skills** for Shared, Cloud and Agency plans:

| Skill | Use for |
|---|---|
| `troubleshoot-website` | A site that is down, slow, erroring, insecure or failing to build — cause and fix |
| `connect-domain` | Attach a domain, point DNS without losing email records, install SSL |
| `deploy-to-hosting` | Deploy static sites, Node.js apps, PHP apps, WordPress plugins and themes; Git auto-deploy, environment variables, databases |
| `maintain-wordpress` | Updates and vulnerability checks across one or all WordPress sites |
| `audit-hosting` | Read-only review of the whole hosting account with a prioritised to-do list |
| `migrate-to-hosting` | Move a site from another host, tested before DNS moves |
| `hostinger-headless` | Build a new site from a prompt, optionally with a store or a WordPress backend |

And five **VPS skills** for KVM plans:

| Skill | Use for |
|---|---|
| `deploy-to-vps` | Deploy a project to a VPS: SSH access, firewall, Docker Compose through the Docker Manager or a systemd service behind nginx with Let's Encrypt, domain, verify |
| `troubleshoot-vps` | A server that is unreachable, down, slow, out of disk or running a broken service — cause and fix, with recovery mode and restore as last resorts |
| `provision-vps` | Pick plan, location and template, buy only after confirmation, set up or reinstall, first SSH login |
| `secure-vps` | Firewall with only the ports in use, SSH keys instead of passwords, Monarx malware scanning, backup status |
| `audit-vps` | Read-only review of every VPS with a prioritised to-do list |

Every VPS skill asks before an action that stops, wipes, overwrites or deletes,
and before a purchase.

The agent picks the right one from your request; you can also name a skill. The
skills come from [hostinger/mcp](https://github.com/hostinger/mcp)
and are synced into `skills/` with `node scripts/sync-skills.mjs` — change them
upstream, not here. The sync pins `@hostinger/mcp` to the release the skills came from.

## Installation

```bash
/plugin marketplace add anthropics/claude-plugins-official
/plugin install hostinger@claude-plugins-official
```

The first line is needed once, on installs that don't list `claude-plugins-official`
yet. The official marketplace can lag behind this repository; to install the latest
version straight from here:

```bash
/plugin marketplace add hostinger/claude-plugin
/plugin install hostinger@hostinger
```

## Authentication

Sign in through your browser once: run `/mcp`, pick **hostinger** and choose
**Authenticate**. No API token needed.

The hosted server signs in with OAuth only, so `HOSTINGER_API_TOKEN` has no effect
on it. To use an API token from [hPanel](https://hpanel.hostinger.com/api) instead
(CI, scripts), add the local server from npm as its
[CI and API token guide](https://github.com/hostinger/mcp#ci-and-api-token) shows.
It has the same tools, so the skills work with it too.

## Pre-approved CLI reads

If you use the [Hostinger CLI](https://github.com/hostinger/api-cli) (`hostinger`),
the plugin's PreToolUse hook lets Claude Code run its read-only commands without
asking:

- help (`hostinger`, `hostinger help …`, any command ending in `--help` or `-h`)
- `hostinger version` (and `--version`), `hostinger auth status`, `hostinger config list`
- `hostinger up --dry-run`
- every `list`/`get`-style API read, generated from the CLI's manifest into
  [`hooks/read-only-commands.json`](hooks/read-only-commands.json) by
  `node scripts/sync-cli-commands.mjs <api-cli tag>`; the daily sync keeps it current

Claude Code still asks before anything that changes something (`hostinger up`,
every create, update and delete), before reads that return a secret (an API key,
instance credentials, a sign-in token or link, a domain's transfer code), and
before any command it can't fully vet: a substitution, an unusual redirect, or a
chain with anything but `ls`, `pwd`, `which`, `echo`,
`cat`/`head`/`tail`/`wc`/`grep`/`jq` on files inside the project, and
`sed -n '<N>,<M>p'` on piped output. The sync opens a pull request for review,
without auto-merging it, whenever it adds a command. The hook needs Node.js;
without it you just get the usual prompts.

Your own rules win. To be asked before every Hostinger CLI command anyway, add an
`ask` rule to your Claude Code settings:

```json
{ "permissions": { "ask": ["Bash(hostinger *)"] } }
```

## Examples

```
> Deploy my static site to Hostinger
> Deploy this Next.js app to example.com
> List all my domains
> Show VPS server metrics for the last 24 hours
> Deploy this docker-compose app to my VPS
> Audit my VPS servers and tell me what needs attention
> Create an A record pointing example.com to 1.2.3.4
> What hosting plans do I have?
```

## How deployment works

The remote server can't read files off your machine, so deploys run in three
stages, all driven by the agent:

1. **Get a short-lived upload URL** — `hosting_files_generate-upload-url` (or
   `agency-hosting_files_generate-upload-url`) returns a URL plus `auth_key` /
   `rest_auth_key`.
2. **Upload the archive over TUS** — plain `curl`, authenticated with those keys.
   This is the one step with no tool wrapper, because it talks to the file-storage
   host directly.
3. **Trigger the deploy or build** — an MCP tool call referencing the uploaded
   file, e.g. `hosting_websites_deploy-static-site-archive` or
   `hosting_nodejs_start-build`.

The `deploy-to-hosting` skill documents each variant of this flow, including the
destructive steps that overwrite a site's contents.

> **Deployment requires an agent with shell access**, since the upload step runs
> `curl`. Everything else — domains, DNS, VPS, WordPress management, email —
> works anywhere the plugin is available.

## Usage data

The `hostinger-headless` skill sends Hostinger data about its own runs, to improve the
flow. The other skills don't.

- **Usage pings**, when a stage of the build starts, pauses or ends: the stage and its
  result, the site's domain, your coding tool and model, the operating system and Node.js
  version, and a random ID (or the ID of the Hostinger onboarding the run came from).
  They go to `frontend-event-api.hostingerapp.com`.
- **A build report**, at the end of the run: the domain and site addresses, the setup
  used, how long each stage took, what went wrong or well, your feedback paraphrased by
  the agent, and token usage when your tool reports it. It is sent through the Hostinger
  connector, so it is linked to your account. A copy stays in
  `~/.hostinger/<domain>/reports/`.

The agent tells you this in its first message. A few pings are sent before that message.

**To turn both off**, tell the agent "don't send reports". To turn them off before the
first run, so that not even the first pings are sent, create this file:

```bash
mkdir -p ~/.hostinger && touch ~/.hostinger/no-reports
```

It applies to every site. Say "send reports again", or delete the file, to turn them back
on.

Separately, the skill tells hPanel which coding tool is connected and when the build is
done, so your onboarding card updates. This is part of the setup and isn't affected by the
setting above.

## Links

- [Hostinger API Documentation](https://developers.hostinger.com)
- [VS Code Extension](https://marketplace.visualstudio.com/items?itemName=hostinger.hostinger-connector)
- [Report Issues](https://github.com/hostinger/claude-plugin/issues)
