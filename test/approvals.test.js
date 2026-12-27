import { test } from "node:test";
import assert from "node:assert/strict";
import {
  caseState,
  record,
  route,
  ttl,
  reasons,
  trailCSV,
} from "../src/approvals.js";
const now = 1700000000000;
const act = (
  log,
  key,
  actor,
  action,
  reason = "",
  time = now,
  expectedTicket = caseState(log, key).ticket,
) => record(log, { key, actor, action, reason, expectedTicket }, time);
const submit = (key = "corrected") => act([], key, "maker", "submit");
test("cent-accurate limits including both ceilings", () => {
  for (const [amount, who] of [
    [150000, "controller"],
    [150001, "director"],
    [250000, "director"],
    [250001, null],
    [0, null],
    [-1, null],
    [1.5, null],
    [NaN, null],
    [Infinity, null],
  ])
    assert.equal(route(amount), who);
});
for (const key of ["original", "rates", "duplicate", "mismatch", "ceiling"])
  test("SDK denies " + key, async () => {
    const log = await submit(key);
    assert.equal(log[0].verdict, "deny");
    assert.equal(log[0].ticket, null);
    assert.equal(log[0].outcome, "Blocked");
  });
test("ticket, separation of duties and duplicate protection", async () => {
  const key = "corrected";
  let log = await submit();
  assert.equal(log[0].verdict, "cosign");
  assert.equal(log[0].total, 118000);
  assert.equal(log[0].checker, "controller");
  for (const [actor, action, why] of [
    ["maker", "submit"],
    ["maker", "approve", reasons[0]],
    ["director", "approve", reasons[0]],
    ["controller", "approve"],
    ["controller", "withdraw"],
    ["controller", "return"],
  ]) {
    log = await act(log, key, actor, action, why);
    assert.equal(log.at(-1).outcome, "Blocked");
    assert.equal(caseState(log, key).status, "Pending");
  }
  log = await act(log, key, "controller", "approve", reasons[0]);
  assert.equal(log.at(-1).verdict, "ask");
  assert.equal(log.at(-1).outcome, "Approved");
  log = await act(log, key, "controller", "approve", reasons[0]);
  assert.equal(log.at(-1).outcome, "Blocked");
  assert.equal(caseState(log, key).status, "Approved");
  assert.equal(caseState(log, "director").status, "Ready");
});
test("only director can approve the higher usage case", async () => {
  const log = await submit("director");
  assert.equal(log[0].total, 178000);
  assert.equal(log[0].checker, "director");
  assert.equal(
    (await act(log, "director", "controller", "approve", reasons[0])).at(-1)
      .outcome,
    "Blocked",
  );
  assert.equal(
    (await act(log, "director", "director", "approve", reasons[0])).at(-1)
      .outcome,
    "Approved",
  );
});
test("return, resubmit, reject stale approval and withdraw", async () => {
  let log = await submit();
  log = await act(log, "corrected", "controller", "return", reasons[1]);
  assert.equal(log.at(-1).outcome, "Returned");
  log = await act(log, "corrected", "maker", "submit");
  assert.notEqual(log.at(-1).ticket, log[0].ticket);
  log = await act(
    log,
    "corrected",
    "controller",
    "approve",
    reasons[0],
    now,
    log[0].ticket,
  );
  assert.equal(log.at(-1).outcome, "Blocked");
  log = await act(log, "corrected", "maker", "withdraw");
  assert.equal(log.at(-1).outcome, "Withdrawn");
  const output = trailCSV(log);
  assert.equal(output.trim().split("\r\n").length, 6);
  assert.ok(
    output.includes("1180.00") &&
      output.includes(reasons[1]) &&
      output.includes("Withdrawn"),
  );
});
test("expired approval is declined even before the timer fires", async () => {
  let log = await submit();
  log = await act(
    log,
    "corrected",
    "controller",
    "approve",
    reasons[0],
    now + ttl,
  );
  assert.equal(log.at(-1).outcome, "Blocked");
  log = await act(log, "corrected", "system", "expire", "", now + ttl);
  assert.equal(log.at(-1).outcome, "Expired");
});

test("a changed amount cannot reuse a pending approval", async () => {
  const log = await submit();
  const changed = [{ ...log[0], total: log[0].total + 1 }];
  const result = await act(changed, "corrected", "controller", "approve", reasons[0]);
  assert.equal(result.at(-1).outcome, "Blocked");
});
