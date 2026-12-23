// Monetary values are integer USD cents. One usage unit is a million tokens.
const meta = {
  period: "2026-11",
  supplier: "Example AI",
  currency: "USD",
  model: "M1",
};
const record = (id, fields) => ({ ...meta, id, ...fields });
export const scenarios = {
  original: "Original invoice",
  corrected: "Corrected invoice",
  director: "Higher usage",
  ceiling: "Above limit",
  rates: "Missing rate card",
  duplicate: "Duplicate line",
  mismatch: "Header mismatch",
};
export function sample(scenario = "original") {
  const invoice = record("INV-11", {
    total: 130000,
    lines: [
      { id: "L1", kind: "input", qty: 250, price: 200 },
      { id: "L2", kind: "output", qty: 70, price: 1100 },
      { id: "L3", kind: "fee", qty: 1, price: 5000 },
      { id: "L4", kind: "credit", qty: 1, price: -2000 },
    ],
  });
  const data = {
    invoice,
    budget: record("B1", { input: 200, output: 60 }),
    usage: record("U1", { input: 250, output: 70 }),
    rates: record("R1", { input: 200, output: 1000 }),
    credit: record("C1", { invoiceId: invoice.id, amount: -2000 }),
  };
  if (["corrected", "director", "ceiling"].includes(scenario)) {
    invoice.lines[1].price = 1000;
    invoice.lines.splice(2, 1);
    const output =
      scenario === "director" ? 130 : scenario === "ceiling" ? 210 : 70;
    data.usage.output = output;
    invoice.lines[1].qty = output;
    invoice.total = 48000 + 1000 * output;
  }
  if (scenario === "rates") delete data.rates;
  if (scenario === "duplicate") invoice.lines.push({ ...invoice.lines[1] });
  if (scenario === "mismatch") invoice.total++;
  return data;
}
export const usd = (cents) =>
  (cents < 0 ? "−" : "") +
  "$" +
  (Math.abs(cents) / 100).toLocaleString("en-US", {
    minimumFractionDigits: cents % 100 ? 2 : 0,
  });
export const change = (x) => (x > 0 ? "+" : "") + usd(x);
const check = (ok, msg) => {
  if (!ok) throw Error(msg);
};
const valid = (x) => Number.isSafeInteger(x) && x >= 0;
const sum = (xs) => xs.reduce((a, b) => a + b, 0);
export function review(data) {
  const { budget, invoice, usage, rates, credit } = data;
  for (const [key, id] of Object.entries({
    invoice: "INV-11",
    rates: "R1",
    budget: "B1",
    usage: "U1",
    credit: "C1",
  })) {
    const rec = data[key];
    check(
      rec?.id === id,
      "Missing or incorrect " + key + " record (" + id + ").",
    );
    for (const field of Object.keys(meta))
      check(
        rec[field] === meta[field],
        id + " has an inconsistent " + field + ".",
      );
  }
  check(
    credit.invoiceId === invoice.id &&
      valid(-credit.amount) &&
      credit.amount < 0,
    "C1 must be a credit for INV-11.",
  );
  const kinds = ["input", "output"];
  for (const kind of kinds) {
    check(
      valid(rates[kind]) && rates[kind] > 0,
      "R1 needs a valid " + kind + " rate.",
    );
    check(
      valid(usage[kind]) && valid(budget[kind]),
      "Check " + kind + " quantities in U1 and B1.",
    );
  }
  check(
    Array.isArray(invoice.lines) && valid(invoice.total),
    "Invalid INV-11 header or lines.",
  );
  const ids = new Set(),
    seen = new Set();
  const lines = invoice.lines.map(({ id, kind, qty, price }) => {
    check(
      /^L[1-9][0-9]*$/.test(id) && !ids.has(id),
      "Missing or duplicate line ID " + id + " on INV-11.",
    );
    ids.add(id);
    check(
      [...kinds, "credit", "fee"].includes(kind) && !seen.has(kind),
      "Invalid or repeated " + kind + " line at " + id + ".",
    );
    seen.add(kind);
    check(
      valid(qty) &&
        valid(kind === "credit" ? -price : price) &&
        Number.isSafeInteger(qty * price),
      id + " has invalid units or price.",
    );
    const billed = qty * price;
    let supported, ref, note, title, ask;
    if (kinds.includes(kind)) {
      check(qty === usage[kind], id + " quantity disagrees with U1.");
      supported = usage[kind] * rates[kind];
      title = (kind === "input" ? "Input" : "Output") + " tokens";
      ref = "U1 / R1";
      note =
        qty +
        "M tokens × " +
        usd(rates[kind]) +
        " per million under R1. Billed at " +
        usd(price) +
        " per million.";
      ask = "Request the rate amendment or a corrected invoice.";
    } else if (kind === "credit") {
      check(
        qty === 1 && price === credit.amount,
        "Credit on " + id + " differs from C1.",
      );
      supported = credit.amount;
      ref = "C1";
      title = "Service credit";
      note = "Credit note C1 applies " + usd(supported) + " once to INV-11.";
    } else {
      check(qty === 1 && price > 0, id + " requires a single positive fee.");
      supported = 0;
      ref = "Fee schedule missing";
      title = "Platform fee";
      note =
        "No fee schedule is on file. Zero support means the fee is unverified.";
      ask = "Request the fee schedule or a corrected invoice.";
    }
    return {
      id,
      kind,
      title,
      billed,
      supported,
      gap: billed - supported,
      ref,
      note,
      ask,
      qty,
      price,
      rate: rates[kind],
    };
  });
  for (const kind of [...kinds, "credit"])
    check(seen.has(kind), "Missing " + kind + " line on INV-11.");
  const total = sum(lines.map((x) => x.billed));
  check(
    total === invoice.total,
    "INV-11 header is " +
      usd(invoice.total) +
      " but the lines total " +
      usd(total) +
      ".",
  );
  const supported = sum(lines.map((x) => x.supported));
  const base = sum(kinds.map((k) => budget[k] * rates[k]));
  const volumes = kinds.map((k) => (usage[k] - budget[k]) * rates[k]);
  const issues = lines.filter((x) => x.gap !== 0);
  const gap = sum(issues.map((x) => x.gap));
  const steps = [base, ...volumes, credit.amount, gap];
  check(
    [...steps, total, supported].every(Number.isSafeInteger) &&
      base > 0 &&
      sum(steps) === total &&
      total === supported + gap,
    "Reconciliation failed. Check B1 and INV-11.",
  );
  return {
    lines,
    issues,
    total,
    base,
    supported,
    gap,
    steps,
    over: total - base,
    hold: issues.length > 0,
  };
}
export function csv(r) {
  const rows = [
    [
      "Invoice",
      "Line",
      "Item",
      "Evidence",
      "Billed USD",
      "Supported USD",
      "Difference USD",
      "Status",
      "Owner",
      "Request",
    ],
  ];
  for (const l of r.issues)
    rows.push([
      "INV-11",
      l.id,
      l.title,
      l.ref,
      ...[l.billed, l.supported, l.gap].map((v) => (v / 100).toFixed(2)),
      "Open",
      "Procurement",
      l.ask,
    ]);
  return (
    rows
      .map((row) =>
        row.map((v) => '"' + v.replaceAll('"', '""') + '"').join(","),
      )
      .join("\r\n") + "\r\n"
  );
}
export const instructions =
  "Write only the requested draft in plain English, under 90 words. Use only the figures supplied. Do not assume fault, approve spending or promise payment.";
export function drafting(r, mode) {
  const open = r.issues
    .map((l) =>
      l.kind === "fee"
        ? l.id +
          " includes a " +
          usd(l.billed) +
          " platform fee without a supporting schedule."
        : l.id +
          " shows " +
          usd(l.billed) +
          " billed for " +
          l.kind +
          " tokens against " +
          usd(l.supported) +
          " supported by the agreed rate, a " +
          usd(l.gap) +
          " difference.",
    )
    .join(" ");
  if (mode === "supplier") {
    check(r.hold, "No supplier query is needed.");
    return {
      prompt:
        "Write two short sentences to the supplier, with no greeting, subject or signature. Include both discrepancies and the total under review. " +
        open +
        " Ask for a rate amendment and fee schedule for the " +
        usd(r.gap) +
        " in open items or a corrected invoice.",
      template:
        "Hello,\n\nCould you help us verify two charges? " +
        open +
        " The total under review is " +
        usd(r.gap) +
        ". Please send the rate amendment and fee schedule, or issue a corrected invoice if needed.\n\nThank you.",
    };
  }
  const facts =
    "The invoice is " +
    usd(r.total) +
    " against a " +
    usd(r.base) +
    " budget. Higher input usage adds " +
    usd(r.steps[1]) +
    ", higher output usage adds " +
    usd(r.steps[2]) +
    ", and a " +
    usd(-r.steps[3]) +
    " credit reduces the total. " +
    (r.hold
      ? usd(r.gap) + " still needs evidence. " + open
      : "All charges have supporting evidence. This summary makes no approval decision.");
  return {
    prompt:
      "Explain the difference between usage growth and unsupported charges in a concise operations update. Include all dollar amounts, starting with the " +
      usd(r.over) +
      " budget overrun. " +
      facts,
    template: "The budget variance is " + usd(r.over) + ". " + facts,
  };
}
export const recovery = (code, account) =>
  code !== "account_no_credit"
    ? "retry"
    : account === "openrouter"
      ? "openrouter"
      : account
        ? "plan"
        : "wallet";

// Dollar consistency checks supplement, but cannot replace, reading a draft.
export function draftChecks(text, r, mode) {
  const { prompt } = drafting(r, mode);
  const values = (s) =>
    [...s.matchAll(/(?:\$|\bUSD\s*)\s*(\d[\d,]*(?:\.\d+)?)/gi)].map((m) =>
      Math.round(Number(m[1].replaceAll(",", "")) * 100),
    );
  const allowed = values(prompt),
    actual = values(text);
  const required =
    mode === "supplier"
      ? [...r.issues.map((l) => l.gap), r.gap]
      : [r.over, ...(r.hold ? [r.gap] : [])];
  const missing = required.filter((n) => !actual.includes(n));
  const extra = [...new Set(actual.filter((n) => !allowed.includes(n)))];
  const warnings = [];
  if (
    /(?:\$|\bUSD\s*)\s*\d[\d,.]*\s*(?:[kmb]|thousand|million|billion)\b/i.test(
      text,
    )
  )
    warnings.push("Check the units. The invoice uses whole dollars.");
  if (extra.length)
    warnings.push(
      "Amount outside the preview: " + extra.map(usd).join(", ") + ".",
    );
  if (missing.length)
    warnings.push(
      "Include " + missing.map(usd).join(", ") + " with dollar signs.",
    );
  if (
    [
      ...text.matchAll(
        /(?:\$|\bUSD\s*)[\d,.]+\s+(?:is\s+)?(?:disputed|unsupported|unverified|in dispute)/gi,
      ),
    ].some((m) => values(m[0])[0] === r.over && r.over !== r.gap)
  )
    warnings.push(
      "The budget variance is different from the amount under review.",
    );
  return warnings;
}
