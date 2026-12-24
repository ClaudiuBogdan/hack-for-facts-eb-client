// Build-time only. Rebuild the parliamentary columns and check their published
// citations. The law, earlier forecast, consolidated report and editorial labels
// retain their separate, reviewed sources. A new edition needs a new review.
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, writeFileSync } from "node:fs";

const [input, output, ...extra] = process.argv.slice(2);
if (!input || extra.length)
  throw Error(
    "Usage: node scripts/generate-budget-proposal.mjs comparison.json [new-budget.json]",
  );
const json = new URL(
  "../src/features/national-budget/proposal/api/budget.json",
  import.meta.url,
);
const original = readFileSync(json, "utf8");
const budget = JSON.parse(original);
const data = JSON.parse(readFileSync(input, "utf8"));
assert.equal(data.format, "ro-bs-comparison-v1");
assert.equal(data.cells.length, 1046);
// The pinned export includes both credit types, printed blanks and the full
// December 21 grid. Reject stale, reordered or partially replaced evidence.
assert.equal(
  createHash("sha256").update(JSON.stringify(data)).digest("hex"),
  "9305396e3821e08df3b1f4ad9e1ecc030934716d71906bc2103ca17c049fc04d",
);
assert.equal(budget.release, "ro-bs-2027-asumare-20261223-r1");
assert.equal(budget.stage, "RESPONSIBILITY_PROPOSAL");
const state = budget.stateBudget;
const rows = new Map();
for (const cell of data.cells) {
  if (cell.credit !== "CB") continue;
  const proposed =
    cell.releaseId === budget.release && cell.measure === "PROPOSAL";
  const preliminary =
    cell.releaseId === "ro-bs-2027-filed-20261221-r1" &&
    cell.measure === "PRELIMINARY";
  if (!proposed && !preliminary) continue;
  const key = [cell.authority, cell.chapter, cell.year].join("/");
  assert(!rows.has(key), key);
  rows.set(key, cell);
}
function rebuild(authority, chapter, amounts, source) {
  const name = authority + "/" + chapter;
  const previous = rows.get(name + "/2026");
  const current = rows.get(name + "/2027");
  assert(previous, name);
  amounts.prelim26 = previous.amountLei;
  rows.delete(name + "/2026");
  if (!current) {
    assert(["13/61", "65/56"].includes(name), name);
    assert.equal(source, null);
    amounts.draft27 = null;
    return;
  }
  assert.equal(source.url, current.url + "#page=" + current.page, name);
  assert.equal(source.page, current.page, name);
  if (name !== "/") assert.equal(source.row, current.row, name);
  amounts.draft27 = current.amountLei;
  rows.delete(name + "/2027");
}
rebuild("", "", state.expenditureRon, state.sources[0]);
for (const item of state.authorities)
  rebuild(item.code, "", item.valuesRon, item.filed2027);
for (const item of state.functions)
  rebuild("", item.code, item.valuesRon, item.filed2027);
for (const item of state.crosswalk)
  rebuild(item.authority, item.function, item.valuesRon, item.filed2027);
assert.equal(rows.size, 0, "unused observations");
const result = JSON.stringify(budget, null, 2) + "\n";
if (result !== original)
  throw Error(
    "The reconstructed values differ from the approved client. Review before publishing.",
  );
if (output) writeFileSync(output, result, { flag: "wx" });
console.log(
  "Verified 208 proposed amounts, 210 preliminary cells and two absent rows.",
);
