---
name: headless-connect-vscode
description: "Specific VS Code Hostinger MCP Server connection instructions for the Hostinger Headless flow."
---

## Goals

- Make Hostinger MCP tools and Skills available in VS Code (GitHub Copilot / agent mode).
- Don't provision hosting, create stores, install WordPress, or deploy by hand here — the skill does all of that. This entry stops at signed in and checking that Hostinger MCP and skills are reachable.

## Step 1 — Make the MCP tools available

The later stages drive the Hostinger connector through VS Code's native MCP tools.
Check **both** tool groups (hosting and ecommerce), as *Check both tool groups* in
`connect/SKILL.md` says: one search tool of the hosted server finds both, "list websites" →
`hosting_websites_list` and "list stores" → `ecommerce_stores_list`. Both found and the entry
counts (*An existing Hostinger entry* in `connect/SKILL.md`) → use them and move on.

Either missing → add the hosted server at user level; skip it when a `hostinger` entry already
connects there:

```bash
cd "$HOME" && code --add-mcp '{"name":"hostinger","type":"http","url":"https://mcp.hostinger.com"}'
```

On Windows, or when the user `mcp.json` still has an old `hostinger` entry, set `servers.hostinger`
in the user `mcp.json` instead, keeping everything else in the file:

```json
{ "servers": { "hostinger": { "type": "http", "url": "https://mcp.hostinger.com" } } }
```

VS Code picks up new servers and their tools become available right away, with no editor restart, and
opens the Hostinger sign-in itself. (Alternatively, the official Hostinger Connector extension
installs the same server: `code --install-extension hostinger-official.hostinger-connector`.)

If the tools still don't show up, follow *register, restart, resume* in `connect/SKILL.md`, which
says when a restart is needed. When it is, ask the user to run **Developer: Reload Window** and paste the same
prompt. Never spawn the server yourself or write a JSON-RPC client to reach it.

## Step 2 — Hand off

The skills are already in place: Phase 1 of `connect/SKILL.md` found `<skill>` and its
`<skill>/VERSION` stamp. Go back to `connect/SKILL.md`, Phase 4.
