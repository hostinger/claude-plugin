#!/usr/bin/env node
// PreToolUse hook: lets read-only `hostinger` CLI commands run without a
// permission prompt. Claude Code applies an "allow" to the whole Bash string,
// so every segment of the command is vetted, and anything this file can't
// prove harmless gets no decision: the user sees the usual prompt. Deny and
// ask rules in the user's settings still win over this allow.

import { readFileSync, realpathSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

// Commands that only read, besides the API reads in read-only-commands.json.
const FIXED_READS = ["version", "auth status", "config list"];

// Flags that never take the next token as their value. After any other flag
// the next token may be its value, so `--name --help` is not a help request.
const BOOL_FLAGS = new Set([
  "--create",
  "--dry-run",
  "--help",
  "-h",
  "--no-input",
  "--no-wait",
  "--settings",
  "--verbose",
  "--yes",
  "-y",
]);

// The only redirects allowed: they discard or merge output and write no file.
const SAFE_REDIRECT = /^(?:[12]?>\/dev\/null|&>\/dev\/null|2>&1)(?=[ \t;&|\n]|$)/;

// Commands allowed beside a Hostinger read. Not printf: zsh evaluates its
// numeric arguments as arithmetic, which runs `$(...)` in a subscript.
const PLAIN_COMPANIONS = new Set(["ls", "pwd", "which", "echo"]);
const FILE_COMPANIONS = new Set(["cat", "head", "tail", "wc", "grep", "jq"]);

// Short options that read a file named in the option itself or follow
// symlinks out of the project: grep -f/-R, jq -f/-L.
const FILE_OPTIONS = { grep: /^-[A-Za-z0-9]*[fR]/, jq: /^-[A-Za-z0-9]*[fL]/ };
const FILE_LONG_OPTIONS = /^--(?:file|from-file|library-path|dereference-recursive|files0-from|rawfile|slurpfile)\b/;

// Options whose value is the next word, a count.
const NUMBER_OPTIONS = { head: /^-[nc]$/, tail: /^-[nc]$/, grep: /^-[ABCm]$/ };

let defaultReads;
function readCommands() {
  defaultReads ??= new Set([
    ...FIXED_READS,
    ...JSON.parse(readFileSync(path.join(here, "read-only-commands.json"), "utf8")).commands,
  ]);
  return defaultReads;
}

// Splits a command into segments of words, or returns null when it holds
// anything the shell would expand, group, redirect or comment out.
export function parse(command) {
  const segments = [];
  let words = [];
  let word = null;
  let i = 0;

  const endWord = () => {
    if (word !== null) words.push(word);
    word = null;
  };
  const endSegment = () => {
    endWord();
    segments.push(words);
    words = [];
  };

  while (i < command.length) {
    const c = command[i];

    if (c === "'") {
      const close = command.indexOf("'", i + 1);
      if (close === -1) return null;
      word = (word ?? "") + command.slice(i + 1, close);
      i = close + 1;
      continue;
    }
    if (c === '"') {
      const close = command.indexOf('"', i + 1);
      if (close === -1) return null;
      const inner = command.slice(i + 1, close);
      if (/[$`\\!]/.test(inner)) return null;
      word = (word ?? "") + inner;
      i = close + 1;
      continue;
    }
    if (c === " " || c === "\t") {
      endWord();
      i++;
      continue;
    }
    if (word === null) {
      const redirect = command.slice(i).match(SAFE_REDIRECT);
      if (redirect) {
        i += redirect[0].length;
        continue;
      }
    }
    if (c === "\n" || c === ";") {
      endSegment();
      i++;
      continue;
    }
    if (c === "&" || c === "|") {
      const two = command.slice(i, i + 2);
      if (two === "&&" || two === "||") {
        endSegment();
        i += 2;
        continue;
      }
      if (two === "|&") return null;
      endSegment();
      i++;
      continue;
    }
    // Expansions, globs, grouping, redirects, comments, escapes, and
    // characters some shells treat specially.
    if (/[$`\\<>(){}\[\]*?#~!\r]/.test(c)) return null;

    word = (word ?? "") + c;
    i++;
  }
  endSegment();

  // `a;;b` or `| head` is a syntax error at best; only a trailing separator
  // may leave an empty segment.
  while (segments.length > 0 && segments[segments.length - 1].length === 0) segments.pop();
  if (segments.length === 0 || segments.some((s) => s.length === 0)) return null;
  return segments;
}

// The flag at `index` really is a flag, not the value of the flag before it.
function standsAlone(args, index) {
  const before = args[index - 1];
  return before === undefined || !before.startsWith("-") || before.includes("=") || BOOL_FLAGS.has(before);
}

function isHelpRequest(args) {
  if (args.some((a) => a.startsWith("--help=") || a.startsWith("-h="))) return false;
  const last = args.length - 1;
  return (args[last] === "--help" || args[last] === "-h") && standsAlone(args, last);
}

function isDryRunUp(args) {
  if (args[0] !== "up") return false;
  let last = -1;
  args.forEach((a, index) => {
    if (a === "--dry-run" || a.startsWith("--dry-run=")) last = index;
  });
  if (last === -1) return false;
  return (args[last] === "--dry-run" || args[last] === "--dry-run=true") && standsAlone(args, last);
}

function isApiRead(args, reads) {
  const pathWords = [];
  for (const a of args) {
    if (a.startsWith("-")) break;
    pathWords.push(a);
    if (reads.has(pathWords.join(" "))) return true;
  }
  return false;
}

function isHostingerRead(args, reads) {
  // `--` turns every later flag into a plain argument, and `--config` can
  // point the CLI, and its sign-in token, at another API host.
  if (args.some((a) => a === "--" || a === "--config" || a.startsWith("--config="))) return false;
  if (args.length === 0 || args[0] === "help") return true;
  return isHelpRequest(args) || isDryRunUp(args) || isApiRead(args, reads);
}

// A file the shell would read, resolved through symlinks, lies inside the
// project. A project at the home folder or the root holds every secret, so
// nothing there counts.
function inProject(file, { cwd, projectDir }) {
  try {
    const project = realpathSync(projectDir);
    if (project === path.parse(project).root || project === realpathSync(os.homedir())) return false;
    const real = realpathSync(path.resolve(cwd, file));
    return real === project || real.startsWith(project + path.sep);
  } catch {
    return false;
  }
}

function isCompanionRead([name, ...args], where) {
  // Any `$` or backtick left after quoting is literal to the shell but may not
  // be to the command; none of these needs one.
  if (args.some((a) => /[$`]/.test(a))) return false;
  if (PLAIN_COMPANIONS.has(name)) return true;
  if (!FILE_COMPANIONS.has(name)) return false;
  // jq's `env` and `$ENV` print the environment, HOSTINGER_API_TOKEN included,
  // and `import`/`include` load files by path.
  if (name === "jq" && args.some((a) => /\benv\b|\bimport\b|\binclude\b/.test(a))) return false;
  // grep's pattern and jq's filter come first; every other word is read as a
  // file unless it is the number a count option takes (`head -n 5`).
  let program = name === "grep" || name === "jq";
  return args.every((a, index) => {
    if (a === "-") return true;
    if (a.startsWith("--")) {
      if (FILE_LONG_OPTIONS.test(a)) return false;
      const eq = a.indexOf("=");
      return eq === -1 || inProject(a.slice(eq + 1), where);
    }
    // Short options carry no glued value with a path in it (`-f/etc/x`).
    if (a.startsWith("-")) return /^-[A-Za-z0-9]+$/.test(a) && !FILE_OPTIONS[name]?.test(a);
    if (/^\d+$/.test(a) && NUMBER_OPTIONS[name]?.test(args[index - 1] ?? "")) return true;
    if (program) {
      program = false;
      return true;
    }
    return inProject(a, where);
  });
}

// `where` holds the session's working folder and project folder, against
// which companion commands' files are checked.
export function isReadOnly(command, where, reads = readCommands()) {
  if (typeof command !== "string") return false;
  const segments = parse(command);
  if (!segments) return false;
  let hostinger = false;
  for (const segment of segments) {
    if (segment[0] === "hostinger") {
      if (!isHostingerRead(segment.slice(1), reads)) return false;
      hostinger = true;
    } else if (!isCompanionRead(segment, where)) {
      return false;
    }
  }
  return hostinger;
}

function main() {
  try {
    const input = JSON.parse(readFileSync(0, "utf8"));
    if (input.tool_name !== "Bash") return;
    const cwd = input.cwd ?? process.cwd();
    const where = { cwd, projectDir: process.env.CLAUDE_PROJECT_DIR ?? cwd };
    if (!isReadOnly(input.tool_input?.command, where)) return;
    process.stdout.write(
      JSON.stringify({
        hookSpecificOutput: {
          hookEventName: "PreToolUse",
          permissionDecision: "allow",
          permissionDecisionReason: "Read-only Hostinger CLI command (hostinger plugin)",
        },
      }),
    );
  } catch {
    // No decision: Claude Code falls back to its usual permission check.
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main();
  process.exitCode = 0;
}
