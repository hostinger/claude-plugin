---
name: headless-connect-cursor
description: "Specific Cursor Hostinger MCP Server connection instructions for the Hostinger Headless flow."
---

## Goals

- Make Hostinger MCP tools and Skills available in Cursor.
- Don't provision hosting, create stores, install WordPress, or deploy by hand here — the skill does all of that. This entry stops at signed in and checking that Hostinger MCP and skills are reachable.

## Step 1 — Make the MCP tools available

The later stages drive the Hostinger connector through Cursor's native MCP tools.
Check **both** tool groups (hosting and ecommerce), as *Check both tool groups* in
`connect/SKILL.md` says: one search tool of the hosted server finds both, "list websites" →
`hosting_websites_list` and "list stores" → `ecommerce_stores_list`. Both found and the entry
counts (*An existing Hostinger entry* in `connect/SKILL.md`) → use them and move on.

Either missing → add the hosted server to `~/.cursor/mcp.json` (global, so every project and every
later run has it). Merge it into any existing `mcpServers` rather than replacing the file, and skip it
when a `hostinger` entry already connects there:

```json
{ "mcpServers": { "hostinger": { "url": "https://mcp.hostinger.com" } } }
```

Cursor opens the Hostinger sign-in itself the first time it connects (or from Settings → MCP). It
loads MCP servers only when the editor starts, so write `connect.json` and follow *register, restart,
resume* in `connect/SKILL.md`, which says when a restart is needed. When it is, ask the user to fully
quit and reopen Cursor (and, if Cursor asks, enable the Hostinger server under Settings → MCP), then
paste the same prompt. Never spawn the server yourself or write a JSON-RPC client to reach it. Every connector call must be a native MCP tool call.

## Step 2 — Hand off

The skills are already in place: Phase 1 of `connect/SKILL.md` found `<skill>` and its
`<skill>/VERSION` stamp. Go back to `connect/SKILL.md`, Phase 4.
