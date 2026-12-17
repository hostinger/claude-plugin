---
name: headless-connect-antigravity
description: "Specific Antigravity Hostinger MCP Server connection instructions for the Hostinger Headless flow."
---

## Goals

- Make Hostinger MCP tools and Skills available in Google Antigravity.
- Don't provision hosting, create stores, install WordPress, or deploy by hand here — the skill does all of that. This entry stops at signed in and checking that Hostinger MCP and skills are reachable.

## Step 1 — Make the MCP tools available

The later stages drive the Hostinger connector through Antigravity's native MCP tools.
Check **both** tool groups (hosting and ecommerce), as *Check both tool groups* in
`connect/SKILL.md` says: one search tool of the hosted server finds both, "list websites" →
`hosting_websites_list` and "list stores" → `ecommerce_stores_list`. Both found and the entry
counts (*An existing Hostinger entry* in `connect/SKILL.md`) → use them and move on.

Either missing → install the Hostinger plugin, which brings the hosted server; skip it when it is
already there (`cd "$HOME" && agy plugin list --json`):

```bash
cd "$HOME" && agy plugin install https://github.com/hostinger/antigravity-plugin
```

When the plugin can't be installed, add the hosted server instead:
`cd "$HOME" && agy mcp add hostinger https://mcp.hostinger.com`. The sign-in opens from `/mcp`: pick
hostinger and choose Authenticate.

Antigravity loads MCP servers only when a conversation starts, so follow *register, restart, resume*
in `connect/SKILL.md`, which says when a restart is needed. When it is, ask the user to start a new
conversation and paste the same prompt. Never spawn the server yourself or write a JSON-RPC client to reach it.

## Step 2 — Hand off

The skills are already in place: Phase 1 of `connect/SKILL.md` found `<skill>` and its
`<skill>/VERSION` stamp. Go back to `connect/SKILL.md`, Phase 4.
