#!/usr/bin/env node
/*
 * Flagless traffic simulator (for demos only).
 *
 * Plays the part of the snippet for a number of fake visitors. For each one it:
 *   1. asks the backend what to show (POST /api/public/evaluate)
 *   2. records that they saw their version (POST /api/public/events, type "exposure")
 *   3. sometimes records that they reached the win (type "goal"), at a rate you choose
 *
 * These are the same public endpoints the real snippet calls, so the backend (and Flagsmith behind it)
 * handles simulated visitors exactly like real ones. The results are only as "real" as the win rates you
 * set below. Say "simulated visitors" on screen and in the voiceover whenever you show them.
 *
 * Needs Node 18 or newer. No packages to install.
 *
 * Example (Windows cmd, macOS, Linux):
 *   node scripts/simulate-traffic.mjs --site 3f9a1c2b7d --visitors 200 --rate-a 0.10 --rate-b 0.22
 */

import { randomBytes } from "node:crypto";

function parseArgs(argv) {
  const out = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (!a.startsWith("--")) continue;
    const key = a.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith("--")) out[key] = true;
    else {
      out[key] = next;
      i++;
    }
  }
  return out;
}

const args = parseArgs(process.argv.slice(2));

if (args.help || !args.site) {
  console.log(`
Flagless traffic simulator (demo use only)

Usage:
  node scripts/simulate-traffic.mjs --site <siteKey> [options]

Required:
  --site <siteKey>       The key in your install line:  data-site="THIS_PART"

Options:
  --visitors <n>         How many fake visitors (default 200)
  --rate-a <0..1>        Share of "original" visitors who reach the win (default 0.10)
  --rate-b <0..1>        Share of "new version" visitors who reach the win (default 0.22)
  --change <changeId>    Only count this test. Find the id in the change page address:
                         /sites/<siteId>/changes/<changeId>  (default: every running test on the site)
  --api <url>            Backend address (default http://localhost:4000)
  --mobile-share <0..1>  Share of visitors who look like phones (default 0.4)
  --delay <ms>           Pause between visitors (default 150). Keep it gentle on Flagsmith.
  --help                 Show this text
`);
  process.exit(args.help ? 0 : 1);
}

const API = String(args.api || "http://localhost:4000").replace(/\/$/, "");
const SITE = String(args.site);
const VISITORS = Math.max(1, parseInt(args.visitors || "200", 10));
const RATE_A = clamp01(parseFloat(args["rate-a"] ?? "0.10"));
const RATE_B = clamp01(parseFloat(args["rate-b"] ?? "0.22"));
const MOBILE_SHARE = clamp01(parseFloat(args["mobile-share"] ?? "0.4"));
const DELAY = Math.max(0, parseInt(args.delay ?? "150", 10));
const ONLY_CHANGE = args.change ? String(args.change) : null;

function clamp01(n) {
  return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : 0;
}
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// The snippet sends text/plain so browsers skip the CORS preflight; the backend accepts it.
async function post(path, body) {
  const res = await fetch(API + path, {
    method: "POST",
    headers: { "Content-Type": "text/plain" },
    body: JSON.stringify(body),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    /* not JSON */
  }
  if (!res.ok) {
    const msg =
      (data && data.error && data.error.message) ||
      text.slice(0, 200) ||
      res.statusText;
    throw new Error(`${path} failed (${res.status}): ${msg}`);
  }
  return data;
}

const stats = {
  visitors: 0,
  noTest: 0,
  exposures: { A: 0, B: 0 },
  newExposures: { A: 0, B: 0 },
  goals: { A: 0, B: 0 },
  newGoals: { A: 0, B: 0 },
};
let warnedEngine = false;

async function simulateVisitor(index) {
  const visitorId = "sim" + randomBytes(10).toString("hex"); // 23 characters, unique each run
  const traits = {
    device: Math.random() < MOBILE_SHARE ? "mobile" : "desktop",
    visitor: "new",
    language: "en",
    campaign: "",
  };

  const evaluated = await post("/api/public/evaluate", {
    site: SITE,
    visitorId,
    traits,
  });
  if (!warnedEngine && evaluated.engine === "flagsmith-error") {
    warnedEngine = true;
    console.warn(
      "\n! The backend could not reach Flagsmith, so nobody was assigned a version. Check the backend log.\n",
    );
  }

  const tests = (evaluated.instructions || []).filter(
    (i) => i.testing && (!ONLY_CHANGE || i.changeId === ONLY_CHANGE),
  );
  if (!tests.length) {
    stats.noTest++;
    return;
  }

  for (const ins of tests) {
    const v = ins.variant === "B" ? "B" : "A";
    const exposure = await post("/api/public/events", {
      site: SITE,
      changeId: ins.changeId,
      visitorId,
      variant: v,
      type: "exposure",
    });
    stats.exposures[v]++;
    if (exposure && exposure.recorded) stats.newExposures[v]++;

    const rate = v === "B" ? RATE_B : RATE_A;
    if (Math.random() < rate) {
      const goal = await post("/api/public/events", {
        site: SITE,
        changeId: ins.changeId,
        visitorId,
        variant: v,
        type: "goal",
      });
      stats.goals[v]++;
      if (goal && goal.recorded) stats.newGoals[v]++;
    }
  }
  stats.visitors++;
  if ((index + 1) % 10 === 0 || index + 1 === VISITORS) {
    process.stdout.write(`\r  ${index + 1} / ${VISITORS} visitors`);
  }
}

console.log(`\nSimulating ${VISITORS} visitors on site ${SITE}`);
console.log(`  Backend:   ${API}`);
console.log(
  `  Win rates: original ${(RATE_A * 100).toFixed(0)}%, new version ${(RATE_B * 100).toFixed(0)}%  (you chose these)`,
);
if (ONLY_CHANGE) console.log(`  Only test: ${ONLY_CHANGE}`);
console.log("");

try {
  for (let i = 0; i < VISITORS; i++) {
    await simulateVisitor(i);
    if (stats.noTest > 0 && stats.visitors === 0 && i >= 2) break; // nothing to simulate, stop early
    if (DELAY) await sleep(DELAY);
  }
} catch (err) {
  console.error(`\n\nStopped: ${err.message}`);
  process.exit(1);
}

console.log("\n");
if (stats.visitors === 0) {
  console.log(
    "No running test was found for those visitors, so nothing was recorded. Check that:",
  );
  console.log(
    '  - the site key is the one in your install line (data-site="...")',
  );
  console.log("  - the test is Live (not Paused or Finished)");
  console.log(
    "  - if you passed --change, it is the id from the change page address",
  );
  console.log(
    "  - the test is not limited to specific visitors that these fake visitors do not match",
  );
  process.exit(1);
}

const row = (label, v) =>
  `  ${label.padEnd(14)} saw: ${String(stats.newExposures[v]).padStart(4)}   reached the win: ${String(stats.newGoals[v]).padStart(4)}`;
console.log("Recorded this run:");
console.log(row("Original (A)", "A"));
console.log(row("New version (B)", "B"));
console.log("\nOpen the test in your dashboard to see the results.");
console.log(
  "Reminder: these are simulated visitors. Say so on screen and in the voiceover.\n",
);
