// BotArena bidding strategy — short note
// ---------------------------------------
// Capacity is the scarce asset: 24 units against 30 orders, so a unit
// spent early cannot be spent on a richer order later. For each moment
// I price that scarcity first. The shadow price of one capacity unit
// rises as the units left shrink against the orders still to come, and
// an order only earns a bid when its headroom per unit (ceiling minus
// the 3-per-unit cost, divided by size) clears that shadow price.
// Cheap orders are passed on purpose: winning them fills the truck
// with low-margin freight while the opponent is welcome to burn its
// own capacity on them, which leaves the expensive tail of the duel
// to whoever still has room.
// When I do bid, the margin per unit is the shadow price plus a base
// markup plus most of the headroom, growing a little with order size
// because a big order locks up more of the truck at once. Seat 1 wins
// equal bids, so from seat 1 I can keep one extra point. Every bid is
// clamped into the valid window (above 3*size, at most the ceiling)
// and orders that cannot be served (size above capacity left, or a
// ceiling at or below cost) are passed. No randomness, no clock: the
// same moment always gets the same answer.

import {
  readdirSync,
  readFileSync,
  writeFileSync,
  mkdirSync,
  chmodSync,
} from "node:fs";
import { join } from "node:path";

// Parameters tuned by locked-judge hill-climbing against a zoo of
// twelve opponent styles (aggressive cost-plus-one, ceiling, midpoint,
// fixed-seed random, big-orders-only, three fixed margins,
// capacity-aware, two scarcity bidders and a patient value bidder),
// 4,800 seat-swapped duels per evaluation, fresh-seed validated.
const L0 = 0.8587; // shadow price floor per capacity unit
const L1 = 3.9752; // shadow price slope as capacity gets scarce
const K = 2.4244; // capacity units per remaining order at no scarcity
const M0 = 1.1945; // base markup per unit
const ALPHA = 0.8; // share of headroom per unit kept in the margin
const PASS_K = 0.9795; // pass when headroom/unit < PASS_K * shadow price
const SEAT1_BONUS = 1; // seat 1 wins ties, keep one point
const SIZE_STEP = 0.3; // extra margin per unit for each size above 1

function decide(
  order: number,
  size: number,
  ceiling: number,
  capacity: number,
  seat: number,
): string {
  const cost = 3 * size;
  if (size > capacity || ceiling <= cost) return "pass";
  const headroomPerUnit = (ceiling - cost) / size;
  const ordersLeft = 31 - order;
  let scarcity = 1 - capacity / (ordersLeft * K);
  if (scarcity < 0) scarcity = 0;
  if (scarcity > 1) scarcity = 1;
  const shadow = L0 + L1 * scarcity;
  if (headroomPerUnit < shadow * PASS_K) return "pass";
  const marginPerUnit =
    shadow + M0 + ALPHA * headroomPerUnit + SIZE_STEP * (size - 1);
  let bid = Math.floor(cost + size * marginPerUnit);
  if (seat === 1) bid += SEAT1_BONUS;
  if (bid <= cost) bid = cost + 1;
  if (bid > ceiling) bid = ceiling;
  return String(bid);
}

function solve(text: string): string {
  // Normalise line endings and stray whitespace before parsing, so a
  // CR or a trailing space can never shift a field into its neighbour.
  const lines = text
    .replace(/\r\n?/g, "\n")
    .split("\n")
    .map((line) => line.trim())
    .filter((line, index) => index === 0 || line.length > 0);
  const n = parseInt(lines[0], 10);
  if (!Number.isInteger(n) || n < 0) return "";
  const answers: string[] = [];
  for (let i = 0; i < n; i++) {
    const fields = (lines[i + 1] || "").split(/\s+/).map(Number);
    const [order, size, ceiling, capacity, seat] = fields;
    const wellFormed =
      fields.length === 5 && fields.every((v) => Number.isInteger(v));
    // A malformed moment still owes the checker one line; pass is the
    // only answer that can never be an invalid bid.
    answers.push(
      wellFormed ? decide(order, size, ceiling, capacity, seat) : "pass",
    );
  }
  return answers.join("\n") + "\n";
}

function main(): void {
  // Grader layout: one input file in /input, answer in /output with
  // the same id. Local fallbacks keep the program runnable by hand.
  let inputPath = "";
  let outputPath = "";
  try {
    const files = readdirSync("/input").filter((f) => f.endsWith(".in"));
    if (files.length > 0) {
      inputPath = join("/input", files[0]);
      outputPath = join("/output", files[0].replace(/\.in$/, ".out"));
    }
  } catch {
    // /input does not exist outside the grader; fall through.
  }
  if (!inputPath) {
    inputPath = process.env.ENTRY_IN || "input.txt";
    const outDir =
      process.env.MAKEFUN_OUTPUT_DIR || process.env.ENTRY_OUT || ".";
    try {
      mkdirSync(outDir, { recursive: true });
    } catch {
      // Directory may already exist or be read-only locally.
    }
    outputPath = join(outDir, "entry.txt");
  }
  const text = readFileSync(inputPath, "utf8");
  const answer = solve(text);
  writeFileSync(outputPath, answer, "utf8");
  try {
    chmodSync(outputPath, 0o644);
  } catch {
    // Permissions are already usable on most filesystems.
  }
  // Read the answer back and compare bytes: a short or torn write is
  // rewritten once instead of being handed to the checker as-is.
  if (readFileSync(outputPath, "utf8") !== answer) {
    writeFileSync(outputPath, answer, "utf8");
  }
}

main();
