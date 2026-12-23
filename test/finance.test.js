import { test } from "node:test";
import assert from "node:assert/strict";
import { review, sample, csv, drafting, recovery } from "../src/finance.js";
test("invoice and bridge agree in cents", () => {
  const r = review(sample());
  assert.deepEqual(
    [r.total, r.supported, r.gap, r.over, r.hold],
    [130000, 118000, 12000, 30000, true],
  );
  assert.deepEqual(r.steps, [100000, 10000, 10000, -2000, 12000]);
  assert.deepEqual(
    r.issues.map((x) => x.gap),
    [7000, 5000],
  );
  assert.equal(csv(r).trim().split("\r\n").length, 3);
  assert.match(csv(r), /"L2".*"70.00"/);
  assert.match(csv(r), /"L3".*"50.00"/);
});
test("corrected invoice routes to review", () => {
  const r = review(sample("corrected"));
  assert.deepEqual([r.hold, r.gap, r.over, r.total], [false, 0, 18000, 118000]);
  assert.throws(() => drafting(r, "supplier"));
});
for (const [key, reason] of [
  ["rates", /R1/],
  ["duplicate", /duplicate line ID L2/],
  ["mismatch", /1,300.01/],
]) {
  test(key, () => assert.throws(() => review(sample(key)), reason));
}
for (const [key, mutate] of Object.entries({
  currency: (x) => (x.usage.currency = "EUR"),
  units: (x) => x.usage.input++,
  rate: (x) => (x.rates.input = null),
  credit: (x) => (x.credit.amount = 2000),
  missing: (x) => x.invoice.lines.pop(),
  repeated: (x) => x.invoice.lines.push({ ...x.invoice.lines[3], id: "L5" }),
}))
  test("reject " + key, () => {
    const d = sample();
    mutate(d);
    assert.throws(() => review(d));
  });
test("offsetting gaps keep invoice on hold", () => {
  const x = sample();
  x.invoice.lines[0].price = 152;
  x.invoice.total = 118000;
  const r = review(x);
  assert.equal(r.gap, 0);
  assert.equal(r.hold, true);
});
test("prompt omits metadata and source text", () => {
  const x = sample();
  x.invoice.lines[2].memo = "PRIVATE";
  const r = review(x);
  for (const mode of ["supplier", "operations"]) {
    const { prompt } = drafting(r, mode);
    assert.doesNotMatch(prompt, /PRIVATE|Example AI|INV-11|2026-11/);
    assert.match(prompt, /\$120/);
  }
});
test("credit recovery depends on connection", () => {
  assert.equal(recovery("account_no_credit", "openrouter"), "openrouter");
  assert.equal(recovery("account_no_credit", undefined), "wallet");
  assert.equal(recovery("provider_down", "openrouter"), "retry");
});
import { draftChecks } from "../src/finance.js";
test("flag currency scaling, disputed total and missing dollars", () => {
  const r = review(sample());
  for (const t of [
    "$70 million, $50, $120.",
    "$300 disputed; $120 open.",
    "$50 and $70 only.",
    "USD 70000000, $70, $50, $120",
  ])
    assert.ok(draftChecks(t, r, "supplier").length > 0);
});
test("the local templates pass for each supported scenario", () => {
  for (const k of ["original", "corrected", "director", "ceiling"]) {
    const r = review(sample(k));
    for (const mode of r.hold ? ["supplier", "operations"] : ["operations"])
      assert.deepEqual(draftChecks(drafting(r, mode).template, r, mode), []);
  }
});
