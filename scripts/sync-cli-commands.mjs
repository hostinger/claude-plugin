#!/usr/bin/env node
// Regenerates hooks/read-only-commands.json from an api-cli release's
// manifest.json: every GET command except those whose output is a secret or a
// sign-in link, or that write a local file.
//
//   node scripts/sync-cli-commands.mjs v9.8.1      # a release tag
//   node scripts/sync-cli-commands.mjs ./manifest.json --tag v9.8.1

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";

const EXCLUDED = new Set([
  "ai-router api-keys reveal", // prints an API key
  "gpu instances credentials", // prints instance passwords
  "wordpress installations jwt-token", // prints a WordPress sign-in token
  "domains portfolio authorization-code", // the EPP code that transfers a domain away
  "hosting databases phpmyadmin-link", // a signed-in phpMyAdmin link
  "hosting git list-website-repositories", // holds the auto-deploy webhook URLs
  "horizons websites download", // writes a local file
]);

const outFile = path.join(import.meta.dirname, "..", "hooks", "read-only-commands.json");

async function loadManifest(source) {
  if (existsSync(source)) return JSON.parse(readFileSync(source, "utf8"));
  if (!/^v\d+\.\d+\.\d+$/.test(source)) throw new Error(`Not a release tag or a file: ${source}`);
  const url = `https://raw.githubusercontent.com/hostinger/api-cli/${source}/manifest.json`;
  const response = await fetch(url);
  if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
  return response.json();
}

const [source, flag, tagArg] = process.argv.slice(2);
if (!source) {
  console.error("Usage: node scripts/sync-cli-commands.mjs <api-cli tag | manifest.json> [--tag <tag>]");
  process.exit(1);
}
const tag = flag === "--tag" ? tagArg : source;

const manifest = await loadManifest(source);
const entries = Object.values(manifest);
const all = entries.map((e) => e.command);
if (entries.length === 0 || all.some((c) => typeof c !== "string" || !c.startsWith("hostinger "))) {
  throw new Error("Unexpected manifest format");
}
const strip = (c) => c.slice("hostinger ".length);

const commands = [];
for (const { command, method } of entries) {
  if (method !== "GET") continue;
  const name = strip(command);
  if (EXCLUDED.has(name)) continue;
  // The hook matches a command path as a prefix, so a read that is also the
  // group of another command would let that command through.
  if (all.some((other) => other.startsWith(`${command} `))) {
    console.warn(`Skipped ${name}: other commands live under it`);
    continue;
  }
  commands.push(name);
}
commands.sort();

const missing = [...EXCLUDED].filter((name) => !all.includes(`hostinger ${name}`));
if (missing.length > 0) console.warn(`Excluded commands no longer in the manifest: ${missing.join(", ")}`);

writeFileSync(outFile, `${JSON.stringify({ apiCli: tag, commands }, null, 2)}\n`);
console.log(`Wrote ${commands.length} read-only commands from api-cli ${tag}`);
