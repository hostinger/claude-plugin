#!/usr/bin/env node

import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import process from "node:process";

const source = process.argv[2] ?? "latest";
const outDir = path.join(import.meta.dirname, "..", "skills");
const work = mkdtempSync(path.join(tmpdir(), "hostinger-skills-"));

function resolveSkillsRoot() {
  if (existsSync(source) && statSync(source).isDirectory()) {
    const root = path.resolve(source);
    return { root, label: root };
  }

  const spec = `@hostinger/mcp@${source}`;
  const packed = execFileSync("npm", ["pack", spec, "--silent", "--pack-destination", work], {
    encoding: "utf8",
  })
    .trim()
    .split("\n")
    .pop();
  execFileSync("tar", ["xzf", path.join(work, packed), "-C", work]);

  const pkgRoot = path.join(work, "package");
  const { version } = JSON.parse(readFileSync(path.join(pkgRoot, "package.json"), "utf8"));
  return { root: path.join(pkgRoot, "skills"), label: `@hostinger/mcp@${version}` };
}

function skillName(skillFile) {
  const text = readFileSync(skillFile, "utf8").replace(/\r\n/g, "\n");
  const end = text.indexOf("\n---\n", 4);
  const frontmatter = text.startsWith("---\n") && end !== -1 ? text.slice(4, end) : "";
  const match = frontmatter.match(/^name:\s*["']?([a-z0-9]+(?:-[a-z0-9]+)*)["']?\s*$/m);
  if (!match) {
    throw new Error(`No valid name in the frontmatter of ${skillFile}`);
  }
  return match[1];
}

const LEFT_OUT_SKILLS = new Set(["hostinger-connect"]);
const KEPT_TOOL_ROUTES = new Set(["claude-code.md"]);

function shipsFile(skill, relative) {
  const parts = relative.split(path.sep);
  if (parts[0] === "entry") return false;
  if (skill === "hostinger-headless" && parts[0] === "connect" && parts[1] === "tools" && parts.length === 3) {
    return KEPT_TOOL_ROUTES.has(parts[2]);
  }
  return true;
}

const SERVER_SETUP = /mcp add|--add-mcp|mcpServers|mcp_servers|custom connector|Add Your Own|remote (\(HTTP\) )?MCP server/i;

function assertNoServerSetup() {
  for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const line = readFileSync(file, "utf8").split("\n").find((text) => SERVER_SETUP.test(text));
    if (line) {
      throw new Error(`${path.relative(outDir, file)} tells the user to add an MCP server: ${line.trim()}`);
    }
  }
}

function syncedVersion(root) {
  const stamp = path.join(root, "headless", "VERSION");
  const match = readFileSync(stamp, "utf8").match(/^version=(\d+\.\d+\.\d+)$/m);
  if (!match) {
    throw new Error(`No release version in ${stamp}`);
  }
  return match[1];
}

// Anthropic's plugin directory rejects skills that run whatever release is newest, so the plugin's
// copy names the exact release it was synced from. Upstream keeps following the latest one.
function pinServerPackage(version) {
  const pins = [
    ["@hostinger/mcp@latest", `@hostinger/mcp@${version}`],
    ["$(npm view @hostinger/mcp version)", version],
    ['$V = npm view @hostinger/mcp version; if ($LASTEXITCODE) { throw "npm view failed" }', `$V = "${version}"`],
    ["npm install -g @hostinger/mcp", `npm install -g @hostinger/mcp@${version}`],
  ];
  const missing = new Set(pins.map(([floating]) => floating));

  for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    const original = readFileSync(file, "utf8");
    let text = original;
    for (const [floating, pinned] of pins) {
      if (!text.includes(floating)) continue;
      text = text.replaceAll(floating, () => pinned);
      missing.delete(floating);
    }
    if (/@hostinger\/mcp@[a-z]|npm view @hostinger\/mcp|\b(install|add)\b[^\n`]*@hostinger\/mcp(?!@)/.test(text)) {
      throw new Error(`${path.relative(outDir, file)} still resolves @hostinger/mcp at run time`);
    }
    if (text !== original) writeFileSync(file, text);
  }

  if (missing.size > 0) {
    throw new Error(`Nothing to pin for: ${[...missing].join(" | ")}`);
  }
}

try {
  const { root, label } = resolveSkillsRoot();
  const folders = readdirSync(root)
    .filter((folder) => existsSync(path.join(root, folder, "SKILL.md")))
    .sort();
  if (folders.length === 0) {
    throw new Error(`No skills found in ${root}`);
  }

  rmSync(outDir, { recursive: true, force: true });

  const names = [];
  for (const folder of folders) {
    const from = path.join(root, folder);
    const name = skillName(path.join(from, "SKILL.md"));
    if (LEFT_OUT_SKILLS.has(name)) continue;
    cpSync(from, path.join(outDir, name), {
      recursive: true,
      filter: (src) => shipsFile(name, path.relative(from, src)),
    });
    names.push(name);
  }
  pinServerPackage(syncedVersion(root));
  assertNoServerSetup();

  console.log(`Synced ${names.length} skills from ${label}: ${names.join(", ")}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
