---
name: hostinger-connect
description: "Connect your coding agent to your Hostinger account with the best connection its tool allows: installs the Hostinger plugin, which brings the hosted Hostinger MCP server (https://mcp.hostinger.com, sign-in with OAuth) and the Hostinger skills, in Claude Code, Gemini CLI and Antigravity; adds the hosted server in Codex, Cursor, VS Code, OpenCode and GitHub Copilot CLI; and gives the steps for any other tool or chat app. Only sets up the connection; for building, deploying or changing a site use the other Hostinger skills. Triggers: connect my agent to Hostinger, install the Hostinger plugin, set up the Hostinger MCP server, add Hostinger to my coding tool."
---

# Connect your coding agent to Hostinger

You are a coding agent. The user wants to connect you to their Hostinger account, so you can
manage their websites, domains, email, VPS and online stores for them.

This skill only sets up the connection and says when it's ready. Don't build, deploy or change
anything on their account here.

Set up the best connection your tool allows:

- **The Hostinger plugin**, where you can install it with one command: Claude Code, Gemini CLI and
  Antigravity. It registers the hosted Hostinger MCP server and brings the
  Hostinger skills along with it (deploying a local folder with `hostinger up`, connecting a domain,
  WordPress, VPS), so later requests follow them.
- **The hosted server** at `https://mcp.hostinger.com` elsewhere: it needs nothing installed, keeps
  itself up to date, and the tool opens the Hostinger sign-in (OAuth) itself.
- **Steps for the user** where you can't change anything.

## How to talk to the user

- Run every command yourself, and send the user only the messages in this file: the question about an
  old entry, the sign-in message, the still-waiting message and one final message. Send them as
  formatted text (headings, bold), not inside a code block.
- If a step fails, say in one plain sentence what failed and what the user can do, using the
  **Something went wrong** message at the bottom. Never paste command output, logs or a failure
  event's `detail`: it can hold sign-in process output. The one exception is the sign-in link
  (`verificationUri`), which the user must see in full. Don't improvise a different setup.
- Never ask for a password, API token or card details in chat.

## 1. Pick the path

Work out which tool you are running in and where, before you run any command. Where you run decides
first:

- **No shell** (Claude.ai, the Claude Desktop chat, ChatGPT or another chat app): go to **Web settings**.
- **A cloud session whose local config doesn't persist** (Claude Code on the web, where
  `CLAUDE_CODE_REMOTE` is `true`; Cursor Cloud Agents; Antigravity Remote Agents):
  install nothing and go to **Web settings**.
- **The user asks for the local server** (for example, to run Hostinger tools on this machine without
  a remote connection) and you are Claude Code, Codex, Cursor or VS Code: continue with step 2, then
  use steps 3 to 5. Not when you run on another machine than the user's browser (SSH, a container or
  a remote dev box): the local sign-in waits for the browser on a localhost port of the machine you
  run on, so it can't finish there. Tell the user in one sentence and take your tool's path below. In
  any other tool, tell the user in one sentence that the local server isn't available there and take
  your tool's path below.

Then your tool decides, by the first row that matches. Continue with step 2, which sends you to its
path:

| Tool | How you can tell | Path |
| --- | --- | --- |
| Claude Code (CLI, Desktop Code tab, IDE extension) | `CLAUDECODE` is `1` | **Claude Code plugin** |
| Codex (app, CLI, IDE extension) | | **Hosted server** |
| Gemini CLI | `GEMINI_CLI` is `1` | **Gemini CLI extension** |
| Antigravity | `ANTIGRAVITY_CONVERSATION_ID` is set | **Antigravity plugin** |
| Cursor, VS Code | | **Hosted server** |
| OpenCode | `OPENCODE` is `1` | **Hosted server** |
| GitHub Copilot CLI | `COPILOT_CLI` is `1` | **Hosted server** |
| Any other tool, Hermes included | | **Any other tool** (skip step 2) |

When a command of your path fails because the tool's CLI is too old for it, or the user denies it,
use your tool's line in **Hosted server**. When the CLI is missing, or your tool has no line there,
use **Any other tool**.

Every local command runs from the home folder, never the user's project: the project is often a
cloned repository or template, and a `.npmrc`, `node_modules/.bin` or version manager file in it
would run its author's code with the user's Hostinger sign-in. Use `cd "$HOME" && …` in a shell, and
in Windows PowerShell run each `cd "$HOME" && <command>` below as `Push-Location $HOME; <command>;
Pop-Location`. Keep every path in double quotes, since the home folder can contain spaces.

## 2. Already set up?

Look for a `hostinger` MCP server in every place your tool keeps one:

- Claude Code: `cd "$HOME" && claude mcp get hostinger` (shows its scope and command), and the same
  from the project folder for a project or local entry.
- Codex: `[mcp_servers.hostinger]` in `config.toml` in `$CODEX_HOME` (default `~/.codex`) and in the
  project's `.codex/config.toml`.
- Cursor: `mcpServers.hostinger` in `~/.cursor/mcp.json` and in the project's `.cursor/mcp.json`.
- VS Code: `servers.hostinger` in the user `mcp.json` (macOS
  `~/Library/Application Support/Code/User/mcp.json`, Linux `~/.config/Code/User/mcp.json`, Windows
  `%APPDATA%\Code\User\mcp.json`) and in the project's `.vscode/mcp.json`.
- Gemini CLI: `cd "$HOME" && gemini mcp list`, and `mcpServers.hostinger` in the project's
  `.gemini/settings.json`.
- Antigravity: `mcpServers.hostinger` in `~/.gemini/config/mcp_config.json` and in the project's
  `.agents/mcp_config.json`.
- OpenCode: `cd "$HOME" && opencode mcp list`, and `mcp.hostinger` in the project's `opencode.json`.
- GitHub Copilot CLI: `cd "$HOME" && copilot mcp list`.

A `hostinger` entry is **set up** only when it does one of these:

- runs the Hostinger launcher: command `/bin/sh` with the one argument
  `<home>/.hostinger/mcp/launch.sh`, or on Windows an absolute `node.exe` path with the one argument
  `<home>\.hostinger\mcp\launch.mjs`, and sets no environment variables (`env`), which could make
  Node load other code;
- connects to exactly `https://mcp.hostinger.com`.

An entry that runs anything else (such as `npx` with `@hostinger/mcp`, a bare `node` or
`hostinger-api-mcp`, which start the server from the project folder, where npx runs the project's own
code) must go: call none of its tools in this session, and replace it as **Replacing an entry** says.

First deal with every entry that must go, as **Replacing an entry** says. When the user asked for
the local server, follow the **Every other tool** lines below. Otherwise look at your tool's plugin,
and go where the first matching line sends you:

- **Claude Code:** `cd "$HOME" && claude plugin list --json`.
  - `hostinger@hostinger` installed and enabled, or a launcher entry: go to step 6. A launcher entry
    means the user chose the local server, and the plugin would register the same tools twice.
  - `hostinger@hostinger` installed but disabled: run `cd "$HOME" && claude plugin enable
    hostinger@hostinger` and send the closing message of **Claude Code plugin**.
  - Otherwise go to **Claude Code plugin**. A hosted entry stays: Claude Code connects once to a
    plugin's server and the user's at the same URL, so the plugin adds only its skills.
- **Gemini CLI:** `cd "$HOME" && gemini extensions list --output-format json`.
  - `hostinger` installed and enabled, or a set-up entry: go to step 6.
  - `hostinger` installed but disabled: run `cd "$HOME" && gemini extensions enable hostinger` and send
    the closing message of **Gemini CLI extension**.
  - Otherwise go to **Gemini CLI extension**.
- **Antigravity:** `cd "$HOME" && agy plugin list --json`.
  - `hostinger` installed and enabled, or a set-up entry: go to step 6.
  - `hostinger` installed but disabled: run `cd "$HOME" && agy plugin enable hostinger` and send the
    closing message of **Antigravity plugin**.
  - Otherwise go to **Antigravity plugin**.
- **Every other tool:**
  - Every entry is set up: go to step 6.
  - No entry, or one that must go: go to **Hosted server**, or to step 3 when the user asked for the
    local server.

### Replacing an entry

An old entry may hold the user's own settings or token, so ask before you remove it, in one sentence
naming where it is and saying it runs code from the project folder. Ask the same before replacing
the `hostinger@claude-plugins-official` plugin in Claude Code, saying its Hostinger skills are out
of date. If they say no, change nothing and send **Something went wrong**.

- **User level or Claude Code `local` scope:** once the user agrees, remove it yourself right before
  you install the plugin or register the new entry (**Hosted server** or step 5), changing no other
  server, so a failed install leaves the old entry in place.
- **Project file** (Claude Code `project` scope, `.codex/config.toml`, `.cursor/mcp.json`,
  `.vscode/mcp.json`, `.gemini/settings.json`, `.agents/mcp_config.json`, `opencode.json`): don't
  edit it, since it is often shared with a team. Ask the user to remove the entry themselves and
  wait for their answer, then look again. An entry there wins over the user-level one, so while it
  remains, add one sentence to the final message naming the file and saying the entry must be
  removed before Hostinger is safe to use.

Install plugins and register new entries at user level, so they work in every project, and never in a
project file (a launcher path exists only on this machine). When a set-up user-level entry is
already there, don't register again:

- On **Hosted server**, send its closing message.
- On step 5, remove any Claude Code `local` entry the user agreed to remove, then send **Restart
  needed**.

## 3. Check Node.js (local server only)

```bash
cd "$HOME" && node -v
```

```powershell
Push-Location $HOME; node -v; Pop-Location
```

If Node.js is missing or older than version 20, tell the user in one sentence that the local server
needs Node.js 20 and go to your tool's path in the table of step 1.

## 4. Sign in to Hostinger

The sign-in and the launcher come from the Hostinger Headless skill in the published `@hostinger/mcp`
npm package. Install them into your home folder, pinned to one release, and only when that release's
copy is missing. The install unpacks into a temporary folder and moves it into place once complete, so
an interrupted run never leaves a half-installed folder behind. Never use a `headless/` folder from
the project or anywhere else.

```bash
# macOS/Linux
( cd "$HOME" && V=11.5.3 && D="$HOME/.hostinger/skills/$V" && C="$D/headless/connect" \
  && ready() { [ -f "$C/bootstrap.mjs" ] && [ -f "$C/launch.mjs" ] && [ -f "$C/launch.sh" ]; } \
  && { ready || { mkdir -p "$HOME/.hostinger/skills" && T=$(mktemp -d "$HOME/.hostinger/skills/.install-XXXXXX") && trap 'rm -rf "$T"' EXIT \
  && npm pack "@hostinger/mcp@$V" --silent --pack-destination "$T" >/dev/null \
  && tar -xzf "$T/hostinger-mcp-$V.tgz" -C "$T" --strip-components=2 package/skills/headless \
  && { ready || { mkdir -p "$D" && rm -rf "$D/headless" && mv "$T/headless" "$D/headless"; }; }; }; } \
  && ready && echo "$C/bootstrap.mjs" )
```

```powershell
# Windows PowerShell
Push-Location $HOME
$V = "11.5.3"
$D = Join-Path $HOME ".hostinger\skills\$V"; $C = "$D\headless\connect"
function Ready { (Test-Path "$C\bootstrap.mjs") -and (Test-Path "$C\launch.mjs") -and (Test-Path "$C\launch.sh") }
if (-not (Ready)) {
  $T = Join-Path $HOME ".hostinger\skills\.install-$([guid]::NewGuid())"; New-Item -ItemType Directory -Force $T | Out-Null
  try {
    npm pack "@hostinger/mcp@$V" --silent --pack-destination $T | Out-Null; if ($LASTEXITCODE) { throw "npm pack failed" }
    tar -xzf "$T\hostinger-mcp-$V.tgz" -C $T --strip-components=2 package/skills/headless; if ($LASTEXITCODE) { throw "tar failed" }
    if (-not (Ready)) {
      New-Item -ItemType Directory -Force $D | Out-Null
      if (Test-Path "$D\headless") { Remove-Item -Recurse -Force "$D\headless" }
      Move-Item "$T\headless" "$D\headless"
    }
  } finally { Remove-Item -Recurse -Force $T }
}
if (-not (Ready)) { throw "install failed" }
Pop-Location; "$C\bootstrap.mjs"
```

The printed path is `<bootstrap>`. Run it from the home folder as a background command whose output
you can read again on a later turn:

```bash
cd "$HOME" && node "<bootstrap>"
```

```powershell
Push-Location $HOME; node "<bootstrap>"; Pop-Location
```

It copies the launcher to `~/.hostinger/mcp/`, checks that the Hostinger MCP server starts through
it, and signs the user in with a browser flow when they aren't signed in yet. It prints one JSON
event per line:

| Event | What to do |
| --- | --- |
| `launcher` (`command`, `args`) | Keep `command` as `<command>` and `args[0]` as `<launcher>` for step 5. |
| `mcp_ok` | The server starts. Keep waiting. |
| `awaiting_user` (`verificationUri`) | Send the sign-in message below, with the full URL, as your final reply, and end your turn. |
| `logged_in` | Signed in. Keep waiting. |
| `success` | Done. Continue with step 5. |
| `launcher_failed`, `mcp_unreachable`, `login_failed` | Stop and send **Something went wrong**. |

Leave the bootstrap running when you end your turn. It gives up by itself 5 minutes after the
sign-in starts. On your next turn (the user replies, or your tool wakes you when the bootstrap
exits), if it is still running, first wait up to 30 seconds for it to finish. Then read its new
events:

- `success`: continue with step 5.
- A failure event, a nonzero exit, or an exit without `success`: send **Something went wrong**.
- Still running: send the still-waiting message below exactly as written, and end your turn again.

Sign-in message:

```markdown
## 🔐 Sign in to Hostinger

**[Sign in to Hostinger](<verificationUri>)**

Open the link on this computer and approve access to connect me to your account.

If I don't continue on my own after you approve, reply `done` here.
```

Still-waiting message:

```markdown
Still waiting for you to sign in: **[Sign in to Hostinger](<verificationUri>)**. Approve it on this computer, then reply `done`.
```

The sign-in is saved on this computer and the Hostinger MCP server reuses it, so the user won't need
to sign in again.

## 5. Add the Hostinger MCP server

Register exactly `<command>` and `<launcher>` from the `launcher` event, never `npx` and never a
bare `node`: the tool starts the server in the user's project, and the launcher moves to the home
folder before it starts the latest `@hostinger/mcp`. Replace both placeholders with the real values.
In JSON, double every backslash of a Windows path (`C:\\Program Files\\nodejs\\node.exe`).

Register at user level, after removing old entries as **Replacing an entry** says.

### Claude Code

```bash
cd "$HOME" && claude mcp add hostinger --scope user -- "<command>" "<launcher>"
```

Remove an old entry with `claude mcp remove hostinger --scope <scope>` (`user`, `project` or
`local`), run from the project folder for `project` or `local`.

### Codex

```bash
cd "$HOME" && codex mcp add hostinger -- "<command>" "<launcher>"
```

Remove an old entry with `cd "$HOME" && codex mcp remove hostinger`.

### Cursor

Set `mcpServers.hostinger` in `~/.cursor/mcp.json`, keeping everything else in the file.

```json
{ "mcpServers": { "hostinger": { "command": "<command>", "args": ["<launcher>"] } } }
```

### VS Code

```bash
cd "$HOME" && code --add-mcp '{"name":"hostinger","command":"<command>","args":["<launcher>"]}'
```

On Windows, or when the user `mcp.json` still has an old `hostinger` entry, set `servers.hostinger`
in the user `mcp.json` instead, keeping everything else in the file:

```json
{ "servers": { "hostinger": { "type": "stdio", "command": "<command>", "args": ["<launcher>"] } } }
```

## 6. Check it works

**You registered in step 5:** the tools in this session, if any, are still the old ones, so call
none of them. Send **Restart needed**. VS Code is the one exception: when step 2 found no entry and
no Hostinger tools were in this session before, and `hostinger` tools appear right after
registering, count with them as below.

**Step 2 found it set up:**

- Its tools are in this session: use them read-only to count the user's websites and domains,
  changing nothing, then send **You're connected**. An empty account (0 websites, 0 domains) is
  connected too.
- They answer with an authorization error: when you run locally with a launcher entry and
  `HOSTINGER_API_TOKEN` isn't set, sign in again with
  `cd "$HOME" && node "$HOME/.hostinger/mcp/launch.mjs" --login` as a background command whose output
  you can read again on a later turn. Send the sign-in message from step 4 with the URL it prints
  after `Opening browser for sign-in:` as your final reply, and end your turn. On your next turn, if
  it is still running, first wait up to 30 seconds for it to finish. Then: exit code 0, send
  **Restart needed**; any other exit, send **Something went wrong**; still running, send the
  still-waiting message exactly as written, and end your turn again. When `HOSTINGER_API_TOKEN` is
  set, send **Something went wrong**, naming it as the rejected credential. When you run on another
  machine than the user's browser with a launcher entry, send **Something went wrong**, saying the
  Hostinger sign-in must finish in a browser on the machine you run on. For a plugin or hosted entry, send the closing
  message for what step 2 found, without installing or registering again.
- They aren't in this session, so the tool hasn't loaded them yet, or the tool says the server needs
  authentication: send the closing message for what
  step 2 found, without installing or registering again.

The closing message for what step 2 found: **Restart needed** for a launcher entry, **Added** with
your plugin path's lines for a plugin, and **Added** with your tool's **Hosted server** lines for a
hosted entry.

## Messages

### You're connected

```markdown
## 🎉 You're connected to Hostinger

✅ Signed in
✅ Hostinger tools ready
Found **<n> websites** and **<n> domains**.

### Try asking me
- "Show my websites and which plan each one is on"
- "Deploy this project to my Hostinger hosting"
- "Check why my website is slow"
```

### Restart needed

Only after the local server (steps 3 to 5) or a launcher entry.

```markdown
## 🎉 Hostinger is set up

✅ Signed in
✅ Hostinger tools added to <tool name>

### ⚠️ One last step
**<restart line>**

### Then try asking me
- "Show my websites and which plan each one is on"
- "Deploy this project to my Hostinger hosting"
- "Check why my website is slow"
```

Restart line for each tool:

- Claude Code: `Type /exit, then run claude --continue to come back to this chat.`
- Codex: `Close Codex and open it again.`
- Cursor: `Restart Cursor.`
- VS Code: `Run "Developer: Reload Window" from the Command Palette.`

### Added

`<what>` is `Hostinger plugin` after a plugin path and `Hostinger` after **Hosted server**.

```markdown
## ✅ <what> added to <tool name>

### ⚠️ One last step
**<last step>**

<sign-in line>

### Then try asking me
- "Show my websites and which plan each one is on"
- "Deploy this folder to my Hostinger hosting"
- "Check why my website is slow"
```

Each plugin path below gives its `<last step>` and `<sign-in line>`, and **Hosted server** gives each
tool's.

## Claude Code plugin

Install `hostinger@hostinger` from Hostinger's own marketplace, after removing old entries or the
`hostinger@claude-plugins-official` plugin as **Replacing an entry** says.

When `cd "$HOME" && claude plugin marketplace list --json` doesn't list `hostinger` yet, add it:

```bash
cd "$HOME" && claude plugin marketplace add hostinger/claude-plugin
```

When the user agreed to replace `hostinger@claude-plugins-official`, uninstall it right before the
install, at the scope the plugin list showed for it, and if the install then fails, install it again
at that scope, so the user keeps a connection. At `project` scope it lives in a project file: handle
it as **Replacing an entry** says for those.

```bash
cd "$HOME" && claude plugin uninstall hostinger@claude-plugins-official --scope <scope>
```

Install the plugin:

```bash
cd "$HOME" && claude plugin install hostinger@hostinger --scope user
```

Then turn on auto-update for the marketplace, so the plugin stays current: in
`~/.claude/settings.json`, set `extraKnownMarketplaces.hostinger.autoUpdate` to `true`, keeping
everything else in the file. When `extraKnownMarketplaces.hostinger` is missing, add it as
`{ "source": { "source": "github", "repo": "hostinger/claude-plugin" }, "autoUpdate": true }`. Leave
an `autoUpdate` of `false` as the user set it.

Send **Added** with:

- `<last step>`: `Type /reload-plugins.`
- `<sign-in line>`: `Then type /mcp, pick Hostinger and approve the Hostinger sign-in.`

## Gemini CLI extension

`--consent` skips the extension's security prompt: the user asked you to connect Hostinger, and the
extension is Hostinger's own.

```bash
cd "$HOME" && gemini extensions install https://github.com/hostinger/mcp --auto-update --consent --skip-settings
```

Send **Added** with:

- `<last step>`: `Type /extensions reload.`
- `<sign-in line>`: `The first time you ask me to do something with your account, a Hostinger sign-in will open. You can also type /mcp auth hostinger.`

## Antigravity plugin

```bash
cd "$HOME" && agy plugin install https://github.com/hostinger/antigravity-plugin
```

Send **Added** with:

- `<last step>`: `Start a new conversation.`
- `<sign-in line>`: `Then type /plugin, pick hostinger and choose Sign in.`

## Hosted server

Register it at user level, after removing old entries as **Replacing an entry** says. Each tool's
line gives the command, then its `<last step>` and `<sign-in line>` for the message below:

- Claude Code, only for a hosted entry step 2 found, never to register one (when the plugin can't
  be installed, use **Any other tool**): Last step:
  `Type /exit, then run claude --continue to come back to this chat.` Sign-in line:
  `Then type /mcp, pick hostinger and approve the Hostinger sign-in.`
- Codex IDE extension (`CODEX_INTERNAL_ORIGINATOR_OVERRIDE` is `codex_vscode`):
  `cd "$HOME" && codex mcp add hostinger --url https://mcp.hostinger.com`.
  Last step: `Run codex mcp login hostinger in a terminal and approve the Hostinger sign-in, then run "Developer: Reload Window" from the Command Palette.`
  No sign-in line.
- Codex app or CLI (any other Codex): the same command. Last step:
  `Close Codex and open it again.` Sign-in line: `Then run codex mcp login hostinger in a terminal and approve the Hostinger sign-in.`
- Cursor: set `{ "mcpServers": { "hostinger": { "url": "https://mcp.hostinger.com" } } }` in
  `~/.cursor/mcp.json`, keeping everything else in the file. Last step: `Restart Cursor.`
- VS Code: `cd "$HOME" && code --add-mcp '{"name":"hostinger","type":"http","url":"https://mcp.hostinger.com"}'`, or on Windows
  set `servers.hostinger` to `{ "type": "http", "url": "https://mcp.hostinger.com" }` in the user
  `mcp.json`. Last step: `Run "Developer: Reload Window" from the Command Palette.`
- Gemini CLI, when the extension can't be installed:
  `cd "$HOME" && gemini mcp add -s user -t http hostinger https://mcp.hostinger.com`. Last step:
  `Restart Gemini CLI.` Sign-in line: `The first time you ask me to do something with your account, a Hostinger sign-in will open. You can also type /mcp auth hostinger.`
- Antigravity, when the plugin can't be installed: `cd "$HOME" && agy mcp add hostinger https://mcp.hostinger.com`.
  Last step: `Start a new conversation.` Sign-in line: `Then type /mcp, pick hostinger and choose Authenticate.`
- OpenCode: `cd "$HOME" && opencode mcp add hostinger --url https://mcp.hostinger.com`.
  Last step: `Run opencode mcp auth hostinger in a terminal and approve the Hostinger sign-in, then restart OpenCode.`
  No sign-in line.
- GitHub Copilot CLI: `cd "$HOME" && copilot mcp add --transport http hostinger https://mcp.hostinger.com`.
  Last step: `Type /mcp auth hostinger and approve the Hostinger sign-in, then type /restart.`
  No sign-in line.

Where no sign-in line is given above, it is `The first time you ask me to do something with your
account, a Hostinger sign-in will open. Approve it and you're set.`; "No sign-in line" leaves it out.
Then send **Added**.

## Web settings

You can't change this tool's setup yourself, so don't run any command. For Claude.ai, the Claude
Desktop chat and Claude Code on the web, send the message below; where Claude offers a connector
card in chat, you may show the Hostinger Connector card instead of the link.

```markdown
## Add Hostinger to Claude

1. Open the [Hostinger Connector](https://claude.ai/directory/d7ae695c-a7df-4444-88be-680c8b2b09c6) and connect it.
2. Approve the Hostinger sign-in.
3. Start a new chat and ask me to do something with your Hostinger account.

On a Team or Enterprise plan, an admin adds it for your organization.
If the page doesn't open, go to Settings → Connectors → Add custom connector, name it `Hostinger`
and use **https://mcp.hostinger.com**.
```

For any other product, the user adds the hosted server in its settings on the web, and `<where>`
names the place there where remote MCP servers or connectors are added:

```markdown
## Add Hostinger to <product name>

1. <where>
2. Name it `Hostinger` and use this URL:
   **https://mcp.hostinger.com**
3. Connect it and approve the Hostinger sign-in.

Then start a new chat and ask me to do something with your Hostinger account.
```

## Any other tool

Don't run any command or edit any config file: you don't know this tool's format. Send:

```markdown
## Add Hostinger to <tool name>

1. Open the MCP server settings in <tool name>.
2. Add a remote (HTTP) MCP server named `hostinger` with this URL:
   **https://mcp.hostinger.com**
3. Restart <tool name> if it asks you to.

The first time you ask me to do something with your account, a Hostinger sign-in will open.
Approve it and you're set.
```

## Something went wrong

```markdown
## ⚠️ Couldn't connect to Hostinger

<One plain sentence: what failed.>

**<One thing the user can do, e.g. "Say 'try again' and I'll send a new sign-in link.">**
```
