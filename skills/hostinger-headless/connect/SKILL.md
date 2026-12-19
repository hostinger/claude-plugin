---
name: hostinger-headless-connect
description: "Connect step for the Hostinger Headless flow, first in every run and before any question about the site: verify Node, find or install the skill folder, sign in to the Hostinger MCP server, then route to the matching coding-tool skill under tools/ so the MCP tools are available before check-state. Triggers: connect to Hostinger, set up the Hostinger connector, start a headless build."
---

# Hostinger Headless Skill — connect

You are a coding agent, and this is a skill for you to execute. Follow the phases below in order.
This skill runs first in every run, before any question about the site, in two parts with
`run-start` in between (see *Start of a run* in `<skill>/SKILL.md`):

- **Get ready** (Phases 0–1), before any message to the user, touches nothing on Hostinger: Node and
  the skill folder.
- **Connect** (Phases 2–5): the Hostinger sign-in, the connector's tools and `connect.json`, then
  check-state.

This skill goal is to help you to connect to Hostinger via MCP, through the Hostinger Connector.

We support different coding Agentic coding tools such as Claude Code, Codex, Cursor, VS Code...and so on. 

Your goal is to route those tools to their specific skill inside the tools folder ensuring the tool is fully connected.


## Phase 0 — Node (the single one prerequisite)


The skill's scripts need Node ≥ 20. Where this phase gives no other command, check it with a plain
`cd "$HOME" && node -v`, which sends nothing anywhere.

The check starts in the home
folder because the working directory is the user's project: a version manager (asdf, mise) or a
relative PATH entry would otherwise run whatever `node` the project ships.

If that errors (Node not installed) or prints a version below 20, install or upgrade Node and re-check with a plain `cd "$HOME" && node -v` — do not try to work around it:

- macOS: `brew install node` (or `nvm install 22 && nvm use 22`)
- Linux: `nvm install 22 && nvm use 22` (or your distro's Node 20+ package)
- Windows: `winget install OpenJS.NodeJS.LTS` (or download from nodejs.org)

## Phase 1 — Find or install the skill folder

Every step after connect, and the scripts they run, ship in the `headless/` skill folder. Use the copy
you already have; never fetch single files from GitHub.

- **An installer put the skill here** (you read this file from disk, from a folder that a Claude Code
  or Cursor plugin installed): that folder is `<skill>`. Use it as it is and download nothing. Updates
  come from the plugin update, not from this run.

Read `<skill>/VERSION`: its line 1 is the skills version this run uses, which goes into
`connect.json` (Phase 4).

That's get ready. Go back to *Start of a run* in `<skill>/SKILL.md` for `run-start`, which opens
connect's stage in the run log, then pick up at Phase 2.

Phases 2–4 run without status lines. The user sees only the sign-in link when Phase 2 needs one,
a failure's `detail` if one stops connect, and then Phase 5's one connected line (or, instead, the
restart request, or your route's sign-in request).


## Phase 2 without a bootstrap — Sign in through your tool

When this file gives no bootstrap to run (the Hostinger plugin's copy of the skill has none), nothing
signs in from a script: every Hostinger call is a tool call of your tool's Hostinger server, which
signs in through your tool (Phase 3's route checks it).
Run `cd "$HOME" && node <skill>/run-log.mjs <domain> next connect --phase tools`, joined to your next
command with `;`, and go on to Phase 3.

## Phase 3 - Route to the specific tool instructions

**Use the Hostinger connector only through your tool's native MCP tools** (`mcp__hostinger__*`,
`mcp__hostinger-*__*`, or however your tool names them). Never spawn the MCP server yourself and
never write a JSON-RPC client to talk to it: every connector call must be a visible MCP tool call
the user can follow and approve, not a script.

### Check both tool groups, not just "some Hostinger tools"

The build needs **two** groups of connector operations. Both come from the Hostinger Connector, the
hosted Hostinger server: the Hostinger plugin brings it to Claude Code and Cursor, and your tool's route
adds it elsewhere. An older setup can have only one of them (a scoped server such as `hostinger-hosting`, or a
local one with no ecommerce tools), so check each group on its own:

| Group | Operations | Needed by |
|---|---|---|
| **Hosting** | `hosting_*` (websites, deploy, build report), `wordpress_*` | every build |
| **Ecommerce** | `ecommerce_*` (stores, products, shipping, payments) | Ecommerce backends (`brief.md` → **Suggested backend**) |

Check each group right here at connect, before anything else:

- **Hosting:** a Hostinger search tool finds `hosting_websites_list` (e.g. search "list websites").
- **Ecommerce:** a Hostinger search tool finds `ecommerce_stores_list` (e.g. search "list stores").

Only when **both** pass are the Hostinger tools "in this session". If either is missing, connect the
Hostinger Connector now (*register, restart, resume* below), even though other Hostinger tools respond.
Pause for a restart when the hosting group is missing, or when the ecommerce group is missing and a
`brief.md` already in the workspace (a continued or resumed build) names an Ecommerce backend.
Otherwise connect the Hostinger Connector and carry on without a restart: a new run has no brief yet, and
`steps/03-provision/ecommerce/SKILL.md` pauses for it if refine picks Ecommerce.

### When the Hostinger tools aren't in this session: register, restart, resume

Most coding tools load MCP servers only when they start, so a server registered mid-run isn't usable
until the tool restarts. When either tool group above is missing:

1. **Connect the Hostinger Connector** as your tool's route below says. It carries both groups. Skip
   it when it is already there.
2. **Write `connect.json`** (Phase 4) before you stop. The skill folder from Phase 1 and the
   workspace stay in place, so the next run starts from them.
3. **Pause and end your turn.** Send one line (at connect, after the sign-in link when one was
   needed) saying what the user still has to do, as the route says (or, with no route, connecting
   the Hostinger Connector as https://www.hostinger.com/connector shows), then restart the tool and
   paste the same prompt again so the build continues from there. Leave the current stage open
   in the run log (connect's, or provision's or content model's when they pause here), and run
   `cd "$HOME" && node <skill>/run-log.mjs <domain> pause`, which releases the domain for the next session: this
   session ends here. This is a pause, not a run ending: no final report and no build report.
4. **On the next run** `run-start` continues this run at connect (*Start of a run* in
   `<skill>/SKILL.md`). Connect finds the tools loaded, skips registration, and the run goes on to
   check-state, which resumes where the run paused, so a brief already agreed isn't asked again.

If a tool loads new servers or finishes a sign-in without a restart (VS Code; Claude Code after a
`/mcp` sign-in), use them right away and skip steps 3–4. Skip
them too when the only missing group is one this build doesn't need (above).

Commands you run yourself start in the home folder (`cd "$HOME" && node …`): the working directory is
the user's project, often a cloned repository or template, whose `node_modules/.bin` and `.npmrc`
would run its author's code with the user's Hostinger sign-in.

**Your tool's route** is the file for it in `<skill>/connect/tools/`:

| Tool        | Route                           |
|-------------|---------------------------------|
| Claude Code | `connect/tools/claude-code.md`  |
| Codex       | `connect/tools/codex.md`        |
| Cursor      | `connect/tools/cursor.md`       |
| VS Code     | `connect/tools/vscode.md`       |
| Antigravity | `connect/tools/antigravity.md`  |
| Devin       | `connect/tools/devin.md`        |

When your tool has no route, or its file isn't in `<skill>/connect/tools/` (an install of these skills
can ship only some routes), don't change any settings yourself: ask the user to connect the Hostinger
Connector in their tool as https://www.hostinger.com/connector shows, then follow *register, restart,
resume*.

Once your tool's route has both groups in the session, come back here for Phase 4.

### The skills come from Phase 1 only

The tool routes don't download the skills: Phase 1 already found or installed `<skill>`. The bundle
ships a `<skill>/VERSION` stamp (`version=<semver>` on line 1, then `commit` and `built`); carry the
version into `connect.json` (Phase 4) so the build report records which skills ran.

## Phase 4 - Write `connect.json`

Once the tool is connected, write `~/.hostinger/<domain>/connect.json` (create the folder if it is
missing) in exactly this shape:

```json
{ "tool": "claude-code", "mcp": "hostinger-api-mcp 3.8.0", "skills": "3.9.0", "auth": "oauth_cached",
  "order_id": null, "plan": null, "connected_at": "2026-10-28T10:46:12Z" }
```

- `tool`: the `<tool>` from the Phase 3 route (`claude-code`, `codex`, `cursor`, `vscode`,
  `antigravity`, `devin`, or a short lowercase name for an unlisted tool), the same value
  passed to `run-start --tool`.
- `mcp`: one string, `hostinger-api-mcp <version>`, with the `version` from the `mcp_ok` event.
  Never an object.
- `skills`: the `version=` value from the `<skill>/VERSION` stamp you just pulled — the skills bundle
  version this run used. `"unknown"` if the stamp is absent (an old bundle predating the stamp).
- `auth`: the `method` from the `logged_in` event (`api_token`, `oauth_cached` or `oauth`).
- `order_id`, `plan`: the active hosting plan's order id and name when you looked them up, else `null`.
- `connected_at`: the current time in UTC, ISO 8601 to the second.

With no bootstrap events to read (no bootstrap ran), `mcp` is `"hostinger hosted"` and `auth` is
`"oauth"`.

Extra keys are allowed, but keep these seven as above: the build report reads `tool`, `mcp` and `skills`.

## Phase 5 - Continue to check-state

Once everything is verified and you have the Hostinger MCP Server, tell the user in one line that
you're connected to Hostinger, as *The first message* in `<skill>/SKILL.md` describes. Then go back
to `<skill>/SKILL.md` and continue with check-state without waiting for a reply. When the user only
asked to connect, with no site to build or change, stop after that line instead.


## Reference Sources

- https://www.hostinger.com/connector
