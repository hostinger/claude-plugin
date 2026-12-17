---
name: headless-connect-claude-code
description: "Specific Claude Code Hostinger MCP Server connection instructions for the Hostinger Headless flow."
---

## Goals

- Your goal is to make Hostinger MCP tools and Skills available in Claude Code. 
- Don't provision hosting, create stores, install WordPress, or deploy by hand here — the skill does all of that. This entry stops at signed in and checking that Hostinger MCP and skills are available.


## Step 1 — Make the MCP tools available

Stages 2–10 drive the Hostinger connector through Claude Code's native MCP tools: the Hostinger
plugin's `mcp__plugin_hostinger_hostinger__*`, or `mcp__hostinger__*` for a hosted entry.
Check **both** tool groups (hosting and ecommerce), as *Check both tool groups* in
`connect/SKILL.md` says: one search tool of the hosted server finds both, "list websites" →
`hosting_websites_list` and "list stores" → `ecommerce_stores_list`. Both found and the entry
counts (*An existing Hostinger entry* in `connect/SKILL.md`) → use them and move on.

Either missing → install the Hostinger plugin at user scope (`cd "$HOME" && claude plugin list --json`
shows whether it is there; skip what is):

```bash
cd "$HOME" && claude plugin marketplace add hostinger/claude-plugin
cd "$HOME" && claude plugin install hostinger@hostinger --scope user
```

It brings the hosted server, which opens the Hostinger sign-in the first time a Hostinger tool runs
(or type `/mcp`, pick hostinger and approve it). Claude Code loads plugins only at startup, so follow
*register, restart, resume* in `connect/SKILL.md`, which says when a restart is needed. When it is,
ask the user to exit Claude Code, start it again in the same folder (`claude`, or `claude --continue`
to keep this conversation) and paste the same prompt. Never spawn the server yourself or write a JSON-RPC client to reach it.

## Step 2 — Hand off

The skills are already in place: Phase 1 of `connect/SKILL.md` found `<skill>` and its
`<skill>/VERSION` stamp. Go back to `connect/SKILL.md`, Phase 4.
