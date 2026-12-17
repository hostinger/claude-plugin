---
name: headless-connect-codex
description: "Specific Codex Hostinger MCP Server connection instructions for the Hostinger Headless flow."
---

## Goals

- Make Hostinger MCP tools and Skills available in Codex.
- Don't provision hosting, create stores, install WordPress, or deploy by hand here — the skill does all of that. This entry stops at signed in and checking that Hostinger MCP and skills are reachable.

## Step 1 — Make the MCP tools available

The later stages drive the Hostinger connector through Codex's native MCP tools.
Check **both** tool groups (hosting and ecommerce), as *Check both tool groups* in
`connect/SKILL.md` says: one search tool of the hosted server finds both, "list websites" →
`hosting_websites_list` and "list stores" → `ecommerce_stores_list`. Both found and the entry
counts (*An existing Hostinger entry* in `connect/SKILL.md`) → use them and move on.

Either missing → add the hosted server; skip it when a `hostinger` entry already connects there:

```bash
cd "$HOME" && codex mcp add hostinger --url https://mcp.hostinger.com
```

or add it to `~/.codex/config.toml`:

```toml
[mcp_servers.hostinger]
url = "https://mcp.hostinger.com"
```

Then the user signs in once: `codex mcp login hostinger` in a terminal opens the Hostinger sign-in.
Codex loads MCP servers only when it starts, so follow *register, restart, resume* in
`connect/SKILL.md`, which says when a restart is needed. When it is, ask the user to run
`codex mcp login hostinger`, restart Codex and paste the same prompt. Never spawn the server yourself or write a JSON-RPC client to reach it.

## Step 2 — Hand off

The skills are already in place: Phase 1 of `connect/SKILL.md` found `<skill>` and its
`<skill>/VERSION` stamp. Go back to `connect/SKILL.md`, Phase 4.
