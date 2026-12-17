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
// The plugin uses only its hosted MCP server, so headless ships without the local server's launcher.
const LOCAL_SERVER_FILES = new Set(["connect/launch.mjs", "connect/launch.sh", "connect/bootstrap.mjs", "hostinger-mcp.mjs"]);

function shipsFile(skill, relative) {
  const parts = relative.split(path.sep);
  if (parts[0] === "entry") return false;
  if (skill === "hostinger-headless" && LOCAL_SERVER_FILES.has(parts.join("/"))) return false;
  if (skill === "hostinger-headless" && parts[0] === "connect" && parts[1] === "tools" && parts.length === 3) {
    return KEPT_TOOL_ROUTES.has(parts[2]);
  }
  return true;
}

// Anthropic's directory refuses skills that add a server, fetch code, change other plugins or send
// usage pings. Text between omit-in-plugin markers is for the web flow only.
const FORBIDDEN = [
  [/mcp add|--add-mcp|mcpServers|mcp_servers|custom connector|Add Your Own|remote (\(HTTP\) )?MCP server/i, "tells the user to add an MCP server"],
  [/\b(npx|npm (pack|install|i|exec|view))\b.*@hostinger\/mcp|['"]@hostinger\/mcp/, "fetches or runs @hostinger/mcp"],
  [/\bclaude (plugin (enable|disable|install|uninstall)|mcp remove)\b/, "changes the user's plugins or MCP servers"],
  [/headless\.skill\.use/, "sends a usage ping", ".md"],
];
const WEB_ONLY = /^[ \t]*<!-- omit-in-plugin -->\n[\s\S]*?^[ \t]*<!-- \/omit-in-plugin -->\n?/gm;

function prepareForPlugin() {
  for (const entry of readdirSync(outDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const file = path.join(entry.parentPath, entry.name);
    let text = readFileSync(file, "utf8");
    if (file.endsWith(".md")) writeFileSync(file, (text = text.replace(WEB_ONLY, "")));
    for (const [pattern, what, ext = ""] of FORBIDDEN) {
      const line = file.endsWith(ext) && text.split("\n").find((candidate) => pattern.test(candidate));
      if (line) throw new Error(`${path.relative(outDir, file)} ${what}: ${line.trim()}`);
    }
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
  prepareForPlugin();

  console.log(`Synced ${names.length} skills from ${label}: ${names.join(", ")}`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
