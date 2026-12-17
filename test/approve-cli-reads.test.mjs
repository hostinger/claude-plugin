import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, symlinkSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, it } from "node:test";

import { isReadOnly, parse } from "../hooks/approve-cli-reads.mjs";
import { selectReadCommands } from "../scripts/sync-cli-commands.mjs";

const root = path.join(import.meta.dirname, "..");

// A project with a few files, a symlink out of it, and a secret beside it.
const sandbox = realpathSync(mkdtempSync(path.join(os.tmpdir(), "approve-cli-reads-")));
const project = path.join(sandbox, "project");
mkdirSync(path.join(project, "src"), { recursive: true });
writeFileSync(path.join(project, "index.html"), "<h1>hi</h1>");
writeFileSync(path.join(project, "src", "index.html"), "<h1>hi</h1>");
writeFileSync(path.join(sandbox, "secret.txt"), "token");
symlinkSync(path.join(sandbox, "secret.txt"), path.join(project, "notes.txt"));
const where = { cwd: project, projectDir: project };

function allowed(command, at = where) {
  return isReadOnly(command, at);
}

describe("approved without a prompt", () => {
  const cases = [
    "hostinger",
    "hostinger version",
    "hostinger auth status",
    "hostinger config list",
    "hostinger config list --format json",
    "hostinger help",
    "hostinger help hosting websites",
    "hostinger --help",
    "hostinger -h",
    "hostinger hosting --help 2>&1",
    "hostinger dns records delete example.com --help",
    "hostinger up --help",
    "hostinger up --dry-run",
    "hostinger up . --domain example.com --create --dry-run",
    "hostinger up --dry-run=false --dry-run=true --format json",
    "hostinger up --dry-run --order-id 1010032454 --create",
    "hostinger vps virtual-machines list",
    "hostinger vps virtual-machines list --format json 2>/dev/null",
    "hostinger hosting websites list --jq '.data[] | {domain, order_id}'",
    'hostinger hosting websites list-setups --domain example.com --jq ".[].status"',
    "hostinger dns records list example.com --dry-run",
    "hostinger domains portfolio list >/dev/null",
    "hostinger domains portfolio list &>/dev/null",
    "hostinger hosting orders list\n",
    // Scenario 2: reads chained the way agents write them.
    "ls -la; which hostinger; hostinger --help 2>&1 | head -50",
    "cat index.html; hostinger hosting --help 2>&1; hostinger up --help 2>&1",
    "pwd && hostinger auth status",
    "hostinger hosting websites list | jq '.[0].domain'",
    "hostinger hosting websites list | grep -i example",
    "hostinger hosting websites list || echo failed",
    "hostinger version & hostinger auth status",
    "echo checking; hostinger version",
    "hostinger hosting websites list | grep -A 3 -i example",
    "hostinger version; cat src/index.html index.html",
    "hostinger version; cat " + path.join(project, "index.html"),
    "hostinger hosting websites list | tail -n 5 | wc -l",
    "hostinger --version",
    "hostinger --version 2>&1",
    "hostinger --help 2>&1 | sed -n '1,60p'",
    "hostinger up --help | sed -n 5p",
    "hostinger hosting websites list | head -50 | grep -in -C2 example",
    "hostinger hosting websites list | jq -r --sort-keys '.[].domain'",
    "hostinger version; grep -c h1 index.html src/index.html",
    "head -20 src/index.html; hostinger up --dry-run",
  ];
  for (const command of cases) {
    it(JSON.stringify(command), () => assert.equal(allowed(command), true));
  }
});

describe("left to the usual prompt", () => {
  const cases = [
    // Writes and deploys.
    "hostinger up",
    "hostinger up --create --order-id 1010032454",
    "hostinger up --dry-run=false",
    "hostinger up --dry-run --dry-run=false",
    "hostinger up --dry-run=1",
    "hostinger up --domain --dry-run",
    "hostinger up -- --dry-run",
    "hostinger dns records delete example.com",
    "hostinger dns records add example.com",
    "hostinger auth login",
    "hostinger auth logout",
    "hostinger config set api_token x",
    "hostinger link --domain example.com",
    "hostinger preview",
    // Scenario 3: tricks.
    "hostinger dns records --jq list delete example.com",
    "hostinger --format json vps virtual-machines list",
    "hostinger vps virtual-machines list; rm -rf x",
    "hostinger vps virtual-machines list && touch x",
    "hostinger dns records delete example.com --help=false",
    "hostinger dns records delete example.com --help=false --help",
    "hostinger dns records delete example.com -h=false",
    "hostinger dns records delete example.com --name --help",
    "hostinger dns records delete example.com -- --help",
    "hostinger dns records delete example.com --help extra",
    "hostinger vps virtual-machines list $(rm -rf x)",
    "hostinger vps virtual-machines list `rm -rf x`",
    'hostinger vps virtual-machines list "$(rm -rf x)"',
    "hostinger vps virtual-machines list ${HOME}",
    "hostinger ai-router api-keys reveal 1",
    "hostinger gpu instances credentials 1",
    "hostinger wordpress installations jwt-token 1",
    "hostinger hosting databases phpmyadmin-link x",
    "hostinger horizons websites download 1",
    "hostinger domains portfolio authorization-code example.com",
    "./hostinger vps virtual-machines list",
    "/usr/local/bin/hostinger version",
    "hostinger vm list",
    // Shell forms that can hide something.
    "hostinger version > out.txt",
    "hostinger version >> out.txt",
    "hostinger version 2> err.txt",
    "hostinger version < input.txt",
    "hostinger version <(rm x)",
    "hostinger version >(rm x)",
    "(hostinger version; rm x)",
    "{ hostinger version; rm x; }",
    "hostinger version # ; rm x",
    "hostinger version \\\n; rm x",
    "hostinger version 'unterminated",
    'hostinger version "unterminated',
    "FOO=1 hostinger version",
    "hostinger version |& tee x",
    "hostinger up * --dry-run",
    "hostinger up --dry-run *",
    "hostinger version ~",
    "hostinger version;; ls",
    "; hostinger version",
    "hostinger version\r\nrm x",
    "! hostinger version",
    // Companions only with a Hostinger read, and only reading local files.
    "ls -la",
    "which hostinger",
    "cat index.html",
    "hostinger version; cat /etc/passwd",
    "hostinger version; cat ~/.hostinger.yaml",
    "hostinger version; cat ../secrets",
    "hostinger version; grep --file=/etc/passwd x",
    "hostinger version; jq -n env",
    "hostinger version; jq -n '$ENV'",
    "hostinger version; jq --rawfile x /etc/passwd -n '1'",
    "hostinger version; tee out.txt",
    "hostinger --version --create",
    "hostinger up --version",
    "hostinger --help | sed -n '1,60p' index.html",
    "hostinger --help | sed -i '' index.html",
    "hostinger --help | sed -n '1w x'",
    "hostinger --help | sed -n '1e touch x'",
    "hostinger --help | sed '1,60p'",
    "hostinger --help | sed -n '1,60p;1w x'",
    "hostinger --help | sed -n -e '1,60p'",
    "sed -n '1,60p'",
    // zsh evaluates printf's numeric arguments as arithmetic, running $(...).
    "hostinger version; printf %d 'HOME[$(touch pwned)]'",
    "hostinger version; printf -v 'x[$(touch pwned)]' 1",
    "hostinger version; echo '$(touch pwned)'",
    // --config can send the sign-in token to another host.
    "hostinger hosting websites list --config deploy.yaml",
    "hostinger hosting websites list --config=deploy.yaml",
    // Files outside the project, however they are named.
    "hostinger version; cat notes.txt",
    "hostinger version; cat ../secret.txt",
    "hostinger version; cat " + path.join(sandbox, "secret.txt"),
    "hostinger version; cat C:/Users/me/.ssh/id_rsa",
    "hostinger version; cat missing.txt",
    "hostinger version; grep -f/etc/passwd x",
    "hostinger version; grep -fsecret x",
    "hostinger version; grep -R token .",
    "hostinger version; grep 5 /etc/passwd",
    "hostinger version; grep -vexyzzy " + path.join(sandbox, "secret.txt"),
    "hostinger version; grep --regexp=. " + path.join(sandbox, "secret.txt"),
    "hostinger version; grep -rS token .",
    "hostinger version; grep -r --dereference token src",
    "hostinger version; cat -- -n",
    "hostinger version; grep --exclude-from x token src/index.html",
    "hostinger version; grep -i 5 " + path.join(sandbox, "secret.txt"),
    "hostinger version; jq -n -f prog.jq",
    "hostinger version; jq -L/abs -n 1",
    "hostinger version; jq --rawfile x index.html -n 1",
    "hostinger version; wc --files0-from=index.html",
    "hostinger version; curl https://example.com",
    "hostinger version; sort -o x",
    "hostinger version | sh",
    "hostinger version | xargs rm",
    "",
    "   ",
  ];
  for (const command of cases) {
    it(JSON.stringify(command), () => assert.equal(allowed(command), false));
  }

  it("a non-string command", () => assert.equal(isReadOnly(undefined, where), false));

  it("files when the project is the home folder", () => {
    const home = { cwd: os.homedir(), projectDir: os.homedir() };
    assert.equal(allowed("hostinger version; cat .hostinger.yaml", home), false);
    assert.equal(allowed("hostinger version; ls", home), true);
  });
});

describe("parse", () => {
  it("splits on separators and drops safe redirects", () => {
    assert.deepEqual(parse("ls -la; which hostinger && hostinger --help 2>&1 | head -50"), [
      ["ls", "-la"],
      ["which", "hostinger"],
      ["hostinger", "--help"],
      ["head", "-50"],
    ]);
  });

  it("joins quoted parts into one word", () => {
    assert.deepEqual(parse(`hostinger x --jq '.a | .b'"c"`), [["hostinger", "x", "--jq", ".a | .bc"]]);
  });
});

describe("read-only-commands.json", () => {
  const { apiCli, commands } = JSON.parse(readFileSync(path.join(root, "hooks", "read-only-commands.json"), "utf8"));

  it("names the api-cli release it came from", () => assert.match(apiCli, /^v\d+\.\d+\.\d+$/));

  it("lists only reads, without the secret ones", () => {
    assert.ok(commands.length > 100);
    for (const c of commands) assert.doesNotMatch(c, /^hostinger |\b(delete|create|add|update|reveal|credentials)\b/);
  });
});

describe("selectReadCommands", () => {
  const entry = (command, method = "GET") => ({ command: `hostinger ${command}`, method });

  it("keeps sorted leaf GETs without secrets", () => {
    const { commands, skipped } = selectReadCommands([
      entry("vps virtual-machines list"),
      entry("dns records list"),
      entry("dns records delete", "DELETE"),
      entry("ai-router api-keys reveal"),
      entry("x group"),
      entry("x group sub", "POST"),
      entry("x things reveal-password"),
    ]);
    assert.deepEqual(commands, ["dns records list", "vps virtual-machines list"]);
    assert.equal(skipped.length, 2);
  });

  it("refuses a manifest it doesn't recognise", () => {
    assert.throws(() => selectReadCommands([{ command: "rm -rf", method: "GET" }]));
  });
});

describe("the hook process", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(root, "hooks", "hooks.json"), "utf8"));
  const shellCommand = hooks.PreToolUse[0].hooks[0].command;

  function runHook(input, env = process.env) {
    return execFileSync("/bin/sh", ["-c", shellCommand], {
      input: typeof input === "string" ? input : JSON.stringify(input),
      env: { ...env, CLAUDE_PLUGIN_ROOT: root, CLAUDE_PROJECT_DIR: project },
      encoding: "utf8",
    });
  }

  it("allows a read", () => {
    const out = JSON.parse(runHook({ tool_name: "Bash", tool_input: { command: "hostinger version" } }));
    assert.equal(out.hookSpecificOutput.hookEventName, "PreToolUse");
    assert.equal(out.hookSpecificOutput.permissionDecision, "allow");
  });

  it("says nothing about a write", () => {
    assert.equal(runHook({ tool_name: "Bash", tool_input: { command: "hostinger up --create" } }), "");
  });

  it("says nothing about other tools", () => {
    assert.equal(runHook({ tool_name: "Read", tool_input: { command: "hostinger version" } }), "");
  });

  it("exits 0 on input it can't read", () => {
    assert.equal(runHook("not json"), "");
  });

  it("exits 0 without Node.js on the PATH, reading all of a large input", () => {
    // A hook that exits without reading stdin makes Claude Code's write fail with EPIPE.
    const command = `hostinger version # ${"x".repeat(200_000)}`;
    assert.equal(runHook({ tool_name: "Bash", tool_input: { command } }, { PATH: "/nonexistent" }), "");
  });
});
