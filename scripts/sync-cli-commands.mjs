#!/usr/bin/env node
// Regenerates hooks/read-only-commands.json from an api-cli release's
// manifest.json: every GET command except those whose output is a secret or a
// sign-in link, or that write a local file.
//
//   node scripts/sync-cli-commands.mjs v9.8.1
//   node scripts/sync-cli-commands.mjs ./manifest.json --tag v9.8.1
//
// Prints the commands it added, one per line, to the file named by
// $ADDED_FILE when that is set, so the sync PR can list them for review.

import { existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";

const EXCLUDED = new Set([
  "ai-router api-keys reveal", // prints an API key
  "domains portfolio authorization-code", // the EPP code that transfers a domain away
  "gpu instances credentials", // prints instance passwords
  "hosting databases phpmyadmin-link", // a signed-in phpMyAdmin link
  "hosting git list-website-repositories", // holds the auto-deploy webhook URLs
  "horizons websites download", // writes a local file
  "wordpress installations jwt-token", // prints a WordPress sign-in token
]);

// A new GET whose name hints at a secret stays out until someone adds it here
// or to EXCLUDED by hand.
const SUSPICIOUS = /reveal|credential|secret|password|token|key|auth|link|download|login|session|export/;
const REVIEWED = new Set([
  "ai-router api-keys list", // keys come back masked
  "ai-router usage api-key", // usage counts
  "hosting git ssh-public-key", // a public key
  "mail api-tokens list", // token names, not values
  "ecommerce stores quick-link-social-profiles", // public profile links
  "managed-apps ssh-keys list-on-virtual-machine", // public keys
  "vps public-keys list", // public keys
  "vps ssh-keys list-virtual-machine", // public keys
]);

const TAG = /^v\d+\.\d+\.\d+$/;
const outFile = path.join(import.meta.dirname, "..", "hooks", "read-only-commands.json");

// Picks the read-only commands out of a manifest's entries. The hook matches
// a command path as a prefix of the typed command, so it relies on every
// listed command being a leaf: a GET with other commands under it is skipped.
export function selectReadCommands(entries) {
  const all = entries.map((e) => e.command);
  if (entries.length === 0 || all.some((c) => typeof c !== "string" || !c.startsWith("hostinger "))) {
    throw new Error("Unexpected manifest format");
  }
  const commands = [];
  const skipped = [];
  for (const { command, method } of entries) {
    if (method !== "GET") continue;
    const name = command.slice("hostinger ".length);
    if (EXCLUDED.has(name)) continue;
    if (all.some((other) => other.startsWith(`${command} `))) {
      skipped.push(`${name}: other commands live under it`);
    } else if (SUSPICIOUS.test(name) && !REVIEWED.has(name)) {
      skipped.push(`${name}: its name hints at a secret; add it to REVIEWED or EXCLUDED`);
    } else {
      commands.push(name);
    }
  }
  commands.sort();
  const missingExcluded = [...EXCLUDED].filter((name) => !all.includes(`hostinger ${name}`));
  return { commands, skipped, missingExcluded };
}

async function loadManifest(source) {
  if (existsSync(source)) return JSON.parse(readFileSync(source, "utf8"));
  if (!TAG.test(source)) throw new Error(`Not a release tag or a file: ${source}`);
  const url = `https://raw.githubusercontent.com/hostinger/api-cli/${source}/manifest.json`;
  for (let attempt = 1; ; attempt++) {
    try {
      const response = await fetch(url, { signal: AbortSignal.timeout(30_000) });
      if (!response.ok) throw new Error(`${url}: HTTP ${response.status}`);
      return await response.json();
    } catch (error) {
      if (attempt === 3) throw error;
      await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
    }
  }
}

async function main() {
  const { positionals, values } = parseArgs({ allowPositionals: true, options: { tag: { type: "string" } } });
  const [source] = positionals;
  const tag = values.tag ?? source;
  if (!source || !TAG.test(tag ?? "")) {
    throw new Error("Usage: node scripts/sync-cli-commands.mjs <api-cli tag> | <manifest.json> --tag <tag>");
  }

  const { commands, skipped, missingExcluded } = selectReadCommands(Object.values(await loadManifest(source)));
  for (const line of skipped) console.warn(`Skipped ${line}`);
  if (missingExcluded.length > 0) console.warn(`Excluded commands no longer in the manifest: ${missingExcluded.join(", ")}`);

  const before = existsSync(outFile) ? JSON.parse(readFileSync(outFile, "utf8")).commands : [];
  const added = commands.filter((c) => !before.includes(c));
  // The file names the release its list last changed in, so a release that
  // changes no command leaves it alone and bumps nothing.
  if (added.length > 0 || before.length !== commands.length) {
    writeFileSync(outFile, `${JSON.stringify({ apiCli: tag, commands }, null, 2)}\n`);
  }
  if (process.env.ADDED_FILE) writeFileSync(process.env.ADDED_FILE, added.map((c) => `hostinger ${c}\n`).join(""));
  console.log(`api-cli ${tag}: ${commands.length} read-only commands, ${added.length} new`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
