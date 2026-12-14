import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { describe, it } from "node:test";

import { isReadOnly, loadReadCommands, parse } from "../hooks/approve-cli-reads.mjs";

const root = path.join(import.meta.dirname, "..");
const reads = loadReadCommands();

function allowed(command) {
  return isReadOnly(command, reads);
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
    "printf 'checking\\n'; hostinger version",
    "hostinger hosting websites list | tail -n 5 | wc -l",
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

  it("a non-string command", () => assert.equal(isReadOnly(undefined, reads), false));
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

describe("the hook process", () => {
  const { hooks } = JSON.parse(readFileSync(path.join(root, "hooks", "hooks.json"), "utf8"));
  const shellCommand = hooks.PreToolUse[0].hooks[0].command;

  function runHook(input, env = process.env) {
    return execFileSync("/bin/sh", ["-c", shellCommand], {
      input: typeof input === "string" ? input : JSON.stringify(input),
      env: { ...env, CLAUDE_PLUGIN_ROOT: root },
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

  it("exits 0 without Node.js on the PATH", () => {
    assert.equal(runHook({ tool_name: "Bash", tool_input: { command: "hostinger version" } }, { PATH: "/nonexistent" }), "");
  });
});
