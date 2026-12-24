#!/usr/bin/env node

// Opens, updates or closes one `listing-drift` issue in this repo, depending on
// whether the plugin's entry in Anthropic's official Claude Code marketplace
// lags behind main. "Lags" means the oldest commit on main that the listed
// commit doesn't contain is older than LIMIT_DAYS. A listing that can't be read
// opens the issue too, so a format change upstream never passes silently.
//
// Env:
//   GITHUB_TOKEN / GH_TOKEN  token with issues: write on this repo
//   GITHUB_REPOSITORY        owner/repo (default hostinger/claude-plugin)
//   DRY_RUN=1                print the action and issue body, write nothing
//   LISTED_REF_OVERRIDE      treat this commit as the listed one (skips the listing read)
//   LISTING_URL              marketplace.json to read instead of Anthropic's

import process from "node:process";

const REPO = process.env.GITHUB_REPOSITORY || "hostinger/claude-plugin";
const TOKEN = process.env.GITHUB_TOKEN || process.env.GH_TOKEN || "";
const DRY_RUN = process.env.DRY_RUN === "1";
const LISTED_REF_OVERRIDE = process.env.LISTED_REF_OVERRIDE || "";

const PLUGIN = "hostinger";
const LIMIT_DAYS = 7;
// Arnas Donauskas relays listing requests to Anthropic support; Hostinger has no
// direct Anthropic partner contact.
const ASSIGNEE = "ArnasDon";
const ASSIGNEE_NAME = "Arnas Donauskas";
const LABEL = "listing-drift";
const MARKETPLACE_REPO = "anthropics/claude-plugins-official";
const LISTING_URL =
  process.env.LISTING_URL ||
  `https://raw.githubusercontent.com/${MARKETPLACE_REPO}/main/.claude-plugin/marketplace.json`;
const BUMP_BRANCH = `bump/${PLUGIN}`;
const DAY_MS = 24 * 60 * 60 * 1000;

class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function http(url, init = {}) {
  const res = await fetch(url, { ...init, signal: AbortSignal.timeout(30_000) });
  if (!res.ok) {
    throw new ApiError(`${init.method || "GET"} ${url} returned HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`, res.status);
  }
  return res;
}

async function gh(path, { method = "GET", body } = {}) {
  const headers = {
    Accept: "application/vnd.github+json",
    "X-GitHub-Api-Version": "2022-11-28",
    "User-Agent": "listing-drift",
  };
  if (TOKEN) headers.Authorization = `Bearer ${TOKEN}`;
  if (body) headers["Content-Type"] = "application/json";
  const res = await http(`https://api.github.com${path}`, { method, headers, body: body && JSON.stringify(body) });
  return res.status === 204 ? null : res.json();
}

async function version(ref) {
  const file = await gh(`/repos/${REPO}/contents/.claude-plugin/plugin.json?ref=${ref}`);
  return JSON.parse(Buffer.from(file.content, "base64").toString("utf8")).version;
}

const short = (sha) => sha.slice(0, 7);
const days = (ms) => Math.floor(ms / DAY_MS);
const commitLink = (sha) => `[\`${short(sha)}\`](https://github.com/${REPO}/commit/${sha})`;

async function readListedSha() {
  if (LISTED_REF_OVERRIDE) return LISTED_REF_OVERRIDE;
  const res = await http(LISTING_URL, { headers: { "User-Agent": "listing-drift" } });
  let marketplace;
  try {
    marketplace = await res.json();
  } catch {
    throw new Error(`${LISTING_URL} is not JSON`);
  }
  const entry = marketplace?.plugins?.find?.((p) => p.name === PLUGIN);
  if (!entry) throw new Error(`no \`${PLUGIN}\` entry in ${LISTING_URL}`);
  const sha = entry.source?.sha;
  if (!/^[0-9a-f]{40}$/.test(sha ?? "")) {
    throw new Error(`the \`${PLUGIN}\` entry in ${LISTING_URL} has no commit sha (source: ${JSON.stringify(entry.source)})`);
  }
  return sha;
}

// Anthropic's nightly bump workflow opens one PR per stale entry from this branch
// and skips the entry while that PR is open.
async function readBumpPr() {
  const [pr] = await gh(`/repos/${MARKETPLACE_REPO}/pulls?head=anthropics:${BUMP_BRANCH}&state=open`);
  if (!pr) return null;
  // Read the PR's own check rollup: the bump workflow dispatches the required
  // checks per branch, and runs on the commit that aren't attached to the PR
  // (as on #6480) don't count towards merging.
  const [owner, name] = MARKETPLACE_REPO.split("/");
  const { data, errors } = await gh("/graphql", {
    method: "POST",
    body: {
      query: `query($owner:String!,$name:String!,$number:Int!){repository(owner:$owner,name:$name){pullRequest(number:$number){commits(last:1){nodes{commit{statusCheckRollup{state}}}}}}}`,
      variables: { owner, name, number: pr.number },
    },
  });
  if (errors) throw new Error(`GraphQL: ${JSON.stringify(errors)}`);
  const rollup = data.repository.pullRequest.commits.nodes[0]?.commit.statusCheckRollup;
  return {
    number: pr.number,
    ageDays: days(Date.now() - Date.parse(pr.created_at)),
    checks: rollup?.state ?? null,
  };
}

async function readState() {
  let listedSha;
  try {
    listedSha = await readListedSha();
  } catch (err) {
    return { unreadable: `Couldn't read the listing: ${err.message}` };
  }

  let compare;
  try {
    compare = await gh(`/repos/${REPO}/compare/${listedSha}...main`);
  } catch (err) {
    if (err.status === 404) {
      return { unreadable: `The listing points at commit \`${listedSha}\`, which isn't in ${REPO}.` };
    }
    throw err;
  }

  // Version and bump-PR details only enrich the issue: a failure to read them
  // is printed in it rather than stopping the run.
  const orReason = (p) => p.catch((err) => ({ error: err.message }));
  const [listedVersion, mainVersion, bumpPr] = await Promise.all([
    orReason(version(listedSha)),
    orReason(version("main")),
    orReason(readBumpPr()),
  ]);
  // Compare lists commits oldest first.
  const oldest = compare.commits[0];
  const oldestAgeMs = oldest ? Date.now() - Date.parse(oldest.commit.committer.date) : 0;
  // A listed commit that main doesn't contain (diverged or behind) dates the lag
  // from the merge base, so it alarms on its own.
  const offMain = compare.behind_by > 0;
  return {
    listedSha,
    listedVersion,
    mainVersion,
    aheadBy: compare.ahead_by,
    offMain,
    oldest,
    // One decimal, so a change just past the limit doesn't read "7 days old (limit: 7)".
    oldestAgeDays: (oldestAgeMs / DAY_MS).toFixed(1),
    bumpPr,
    lagging: offMain || oldestAgeMs > LIMIT_DAYS * DAY_MS,
  };
}

const showVersion = (v) => (typeof v === "string" ? `v${v}` : `version unknown: ${v.error}`);

function runLink() {
  const { GITHUB_SERVER_URL, GITHUB_RUN_ID } = process.env;
  return GITHUB_RUN_ID ? ` ([run](${GITHUB_SERVER_URL}/${REPO}/actions/runs/${GITHUB_RUN_ID}))` : "";
}

const FOOTER = `\n\n---\nOpened by the weekly \`listing-drift\` workflow, which updates this issue on each run and closes it once the listing is back within ${LIMIT_DAYS} days of main. Checked ${new Date().toISOString().slice(0, 10)}${runLink()}.`;

function unreadableIssue(state) {
  return {
    title: "Claude Code marketplace listing can't be read",
    body: `${state.unreadable}

The check reads \`source.sha\` of the \`${PLUGIN}\` entry in [${MARKETPLACE_REPO}](https://github.com/${MARKETPLACE_REPO}/blob/main/.claude-plugin/marketplace.json). If Anthropic moved third-party plugins out of that file (for example to claude.ai/directory/manage), point \`scripts/check-listing-drift.mjs\` at the new source.${FOOTER}`,
  };
}

function bumpPrAdvice(pr) {
  if (!pr) {
    return {
      line: `No bump PR is open from \`${BUMP_BRANCH}\`. Anthropic's nightly bump workflow should open one within a day.`,
      ask: `bump the \`${PLUGIN}\` entry`,
    };
  }
  if (pr.error) {
    return { line: `Couldn't read the bump PR: ${pr.error}`, ask: `bump the \`${PLUGIN}\` entry` };
  }
  const ref = `${MARKETPLACE_REPO}#${pr.number}`;
  const open = `Bump PR ${ref} has been open ${pr.ageDays} days`;
  const stuck = "The bump workflow proposes no newer commit while it's open.";
  if (!pr.checks) {
    return {
      line: `${open} with **no status checks attached**, so it can't merge. ${stuck}`,
      ask: `dispatch the checks on ${ref} and merge it, or close it so the bot opens a fresh one`,
    };
  }
  if (pr.checks === "SUCCESS") {
    return { line: `${open} with passing checks, waiting on Anthropic to merge it.`, ask: `merge ${ref}` };
  }
  return {
    line: `${open} with checks ${pr.checks.toLowerCase()}. ${stuck}`,
    ask: `fix or close ${ref} so the bot opens a fresh one`,
  };
}

function laggingIssue(s) {
  const { line, ask } = bumpPrAdvice(s.bumpPr);
  const gap = s.offMain
    ? `That commit **isn't on \`main\`**, so the listing doesn't install anything we shipped from there.`
    : `The oldest change not listed is ${commitLink(s.oldest.sha)} "${s.oldest.commit.message.split("\n")[0]}", ${s.oldestAgeDays} days old (limit: ${LIMIT_DAYS}).`;
  return {
    title: "Claude Code marketplace listing lags behind main",
    body: `The official Claude Code marketplace installs ${commitLink(s.listedSha)} (${showVersion(s.listedVersion)}). \`main\` is at ${showVersion(s.mainVersion)}, ${s.aheadBy} commits ahead. ${gap}

${line}

**What to do:** ${ASSIGNEE_NAME} asks Anthropic support to ${ask}. Users who need the latest version meanwhile can install from this repo: \`/plugin marketplace add ${REPO}\`.${FOOTER}`,
  };
}

async function assignable(login) {
  try {
    await gh(`/repos/${REPO}/assignees/${login}`);
    return true;
  } catch (err) {
    console.log(`::warning::Can't assign ${login}: ${err.message}`);
    return false;
  }
}

async function openIssue() {
  const issues = await gh(`/repos/${REPO}/issues?labels=${LABEL}&state=open&per_page=10`);
  return issues.find((i) => !i.pull_request) ?? null;
}

// Created explicitly so the label gets a colour and description that say what it's for.
async function ensureLabel() {
  try {
    await gh(`/repos/${REPO}/labels/${LABEL}`);
  } catch (err) {
    if (err.status !== 404) throw err;
    await gh(`/repos/${REPO}/labels`, {
      method: "POST",
      body: { name: LABEL, color: "d93f0b", description: "A marketplace listing lags behind main" },
    });
  }
}

async function main() {
  const state = await readState();
  const existing = await openIssue();
  const alarm = state.unreadable ? unreadableIssue(state) : state.lagging ? laggingIssue(state) : null;

  if (!state.unreadable) {
    console.log(
      `Listed ${short(state.listedSha)} (${showVersion(state.listedVersion)}), main ${showVersion(state.mainVersion)} and ${state.aheadBy} commits ahead${state.offMain ? ", not on main" : ""}, oldest ${state.oldestAgeDays} days (limit ${LIMIT_DAYS}).`,
    );
  }

  let action;
  if (alarm) action = existing ? `update #${existing.number}` : "open";
  else action = existing ? `close #${existing.number}` : "none";
  console.log(`Action: ${action}${DRY_RUN ? " (dry run)" : ""}`);
  if (alarm) console.log(`\n# ${alarm.title}\n\n${alarm.body}`);
  // An unassignable login (left the org, lost access) opens the issue unassigned
  // rather than failing the run: the alarm matters more than who it lands on.
  const assignees = alarm && !existing && (await assignable(ASSIGNEE)) ? [ASSIGNEE] : [];
  if (alarm && !existing) console.log(`Assignee: ${assignees[0] ?? `none (${ASSIGNEE} can't be assigned)`}`);
  if (DRY_RUN || action === "none") return;

  if (alarm && existing) {
    await gh(`/repos/${REPO}/issues/${existing.number}`, { method: "PATCH", body: alarm });
  } else if (alarm) {
    await ensureLabel();
    const issue = await gh(`/repos/${REPO}/issues`, {
      method: "POST",
      body: { ...alarm, labels: [LABEL], assignees },
    });
    console.log(`Opened ${issue.html_url}`);
  } else {
    await gh(`/repos/${REPO}/issues/${existing.number}/comments`, {
      method: "POST",
      body: {
        body: `The marketplace listing is back within ${LIMIT_DAYS} days of main: it installs ${commitLink(state.listedSha)} (${showVersion(state.listedVersion)}). Closing.${runLink()}`,
      },
    });
    await gh(`/repos/${REPO}/issues/${existing.number}`, { method: "PATCH", body: { state: "closed", state_reason: "completed" } });
  }
  if (alarm) console.log(`::warning::${alarm.title}`);
}

await main();
