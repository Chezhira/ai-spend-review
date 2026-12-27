// Demo-only approval routing. No network tool, payment tool or model can write decisions.
import {
  approvalPolicyOf,
  decideApproval,
  runConversation,
} from "@tensorpass/aiconnect";
import { scenarios, review, sample, usd } from "./finance.js";

export const people = {
  maker: { name: "Maya", role: "Preparer", limit: 0 },
  controller: { name: "Sam", role: "Controller", limit: 150000 },
  director: { name: "Alex", role: "Finance director", limit: 250000 },
};
export const reasons = [
  "Evidence verified",
  "Budget explanation needed",
  "Missing supporting documents",
  "Other discrepancy",
];
export const ttl = 30 * 60 * 1000;
const actions = {
  submit: "Submit",
  approve: "Approve",
  return: "Return",
  withdraw: "Withdraw",
  expire: "Expire",
};
const storeKey = "spendlens.audit.v2";
export function route(amount) {
  if (!Number.isSafeInteger(amount) || amount <= 0) return null;
  return (
    ["controller", "director"].find((key) => amount <= people[key].limit) ??
    null
  );
}
export function caseState(log, key) {
  const last = log.findLast((e) => e.key === key && e.outcome !== "Blocked");
  const snapshot = sample(key);
  let r;
  try {
    r = review(snapshot);
  } catch {
    return {
      status: "Invalid evidence",
      blocked: "Correct the evidence first.",
    };
  }
  const checker = route(r.total);
  const blocked = r.hold
    ? "Resolve each unsupported charge before submitting."
    : !checker
      ? "Above the $2,500 demo limit. Escalate outside this workflow."
      : "";
  return {
    r,
    checker,
    blocked:
      last?.outcome === "Pending" &&
      (last.total !== r.total || last.checker !== checker)
        ? "Amount or reviewer changed. Reconcile the ticket before continuing."
        : blocked,
    status: blocked ? "On hold" : (last?.outcome ?? "Ready"),
    ticket: last?.ticket,
    expiresAt: last?.expiresAt,
    maker: last?.maker,
  };
}
function reasonForBlock(state, actor, action, reason, now) {
  if (state.blocked) return state.blocked;
  if (state.status === "Approved") return "This invoice was already approved.";
  if (action === "submit") {
    if (actor !== "maker") return "Only the preparer can submit.";
    if (state.status === "Pending") return "A request is already pending.";
    return "";
  }
  if (state.status !== "Pending") return "No pending request.";
  if (action === "expire")
    return actor === "system" && now >= state.expiresAt
      ? ""
      : "This request is still active.";
  if (now >= state.expiresAt) return "Request expired. Submit a new review.";
  if (action === "withdraw")
    return actor === state.maker ? "" : "Only the preparer can withdraw.";
  if (actor === state.maker)
    return "The preparer cannot check their own request.";
  if (!people[actor] || people[actor].limit < state.r.total)
    return "The invoice exceeds this role’s limit.";
  if (actor !== state.checker) return "Only the assigned checker can decide.";
  if (action === "return" && !reasons.slice(1).includes(reason))
    return "Choose a reason for the return.";
  if (action === "approve" && reason !== reasons[0])
    return "Confirm that you checked the evidence.";
  return "";
}
// Supply the exact human-selected call to the SDK. The two-turn local session
// is deterministic and keeps the approval path independent of drafting.
async function gate(args, requestId, blocked) {
  const name = "review_invoice";
  const tool = {
    name,
    description: "Record a simulated invoice review, without releasing funds.",
    inputSchema: { type: "object" },
  };
  const call = { id: requestId, name, arguments: args };
  let ticket = null,
    ran = false,
    asked = false;
  const policy = approvalPolicyOf({
    mode: "ask",
    cosignTimeoutMs: ttl,
    rules: [
      { tool: name, when: () => Boolean(blocked), effect: "deny" },
      { tool: name, when: (a) => a.action === "submit", effect: "cosign" },
      { tool: name, effect: "ask" },
      { tool: "*", effect: "deny" },
    ],
    requestCosign: async () => ({
      id: requestId,
      approver: people[args.checker].name,
    }),
  });
  const { verdict } = decideApproval({
    call,
    tool,
    policy,
    approvedKinds: new Set(),
  });
  const session = {
    providerId: "spendlens-manual",
    model: "manual",
    chat: async ({ tools }) => ({
      message: tools?.length
        ? { role: "assistant", content: "", toolCalls: [call] }
        : { role: "assistant", content: "Review step finished." },
      model: "manual",
      finishReason: tools?.length ? "tool_calls" : "stop",
    }),
  };
  await runConversation({
    session,
    maxSteps: 2,
    messages: [{ role: "user", content: args.action }],
    tools: {
      listTools: async () => [tool],
      callTool: async () => {
        ran = true;
        return "Demo decision recorded.";
      },
    },
    approval: {
      policy,
      ask: async ({ call: current }) => {
        // The reviewer clicked a specific action, with this ticket and role displayed.
        if (
          current.id !== requestId ||
          current.arguments.action !== args.action ||
          blocked
        )
          return "decline";
        asked = true;
        return "approve";
      },
      onUpdate: (_, update) => {
        if (update.status === "cosigning") ticket = update.ticket;
      },
    },
  });
  if (blocked && verdict === "deny" && !ran && !ticket) return "deny";
  if (!blocked && verdict === "cosign" && ticket?.id === requestId && !ran)
    return "cosign";
  if (!blocked && verdict === "ask" && asked && ran) return "ask";
  throw Error(
    "AI Connect did not confirm the requested step. No decision was recorded.",
  );
}
export async function record(
  log,
  { key, actor, action, reason = "", expectedTicket },
  now = Date.now(),
) {
  if (
    !Object.hasOwn(scenarios, key) ||
    !Object.hasOwn(actions, action) ||
    !(
      Object.hasOwn(people, actor) ||
      (actor === "system" && action === "expire")
    )
  )
    throw Error("Unknown review action.");
  const state = caseState(log, key);
  const seq = log.length + 1;
  const id = "INV-11-" + String(seq).padStart(3, "0");
  const blocked =
    action !== "submit" && expectedTicket !== state.ticket
      ? "Request changed. Check the latest ticket."
      : reasonForBlock(state, actor, action, reason, now);
  const total = state.r?.total ?? null;
  const verdict = await gate(
    { action, actor, checker: state.checker, total, key },
    id,
    blocked,
  );
  const outcome = blocked
    ? "Blocked"
    : {
        submit: "Pending",
        approve: "Approved",
        return: "Returned",
        withdraw: "Withdrawn",
        expire: "Expired",
      }[action];
  const ticket = outcome === "Pending" ? id : (state.ticket ?? null);
  const note =
    blocked ||
    {
      submit: "Routed to " + (people[state.checker]?.role ?? "reviewer"),
      approve: reasons[0],
      return: reason,
      withdraw: "Withdrawn by preparer",
      expire: "30-minute review window ended",
    }[action];
  return [
    ...log,
    {
      seq,
      key,
      at: now,
      actor,
      action,
      verdict,
      outcome,
      note,
      ticket,
      total,
      maker: "maker",
      checker: state.checker ?? null,
      expiresAt: outcome === "Pending" ? now + ttl : (state.expiresAt ?? null),
    },
  ];
}
export function save(log) {
  try {
    sessionStorage.setItem(storeKey, JSON.stringify(log));
    return true;
  } catch {
    return false;
  }
}
export function load() {
  try {
    const data = JSON.parse(sessionStorage.getItem(storeKey) ?? "[]");
    if (
      Array.isArray(data) &&
      data.every(
        (e, i) =>
          e.seq === i + 1 &&
          Object.hasOwn(scenarios, e.key) &&
          Object.hasOwn(actions, e.action) &&
          Number.isFinite(e.at) &&
          typeof e.note === "string" &&
          typeof e.actor === "string" &&
          typeof e.outcome === "string" &&
          typeof e.verdict === "string" &&
          (e.ticket === null || typeof e.ticket === "string") &&
          (e.expiresAt === null || Number.isFinite(e.expiresAt)) &&
          (e.total === null || Number.isSafeInteger(e.total)),
      )
    )
      return data;
  } catch {}
  return [];
}
export function trailCSV(log) {
  const clean = (x) => {
    const value = String(x ?? "");
    return (
      '"' +
      (/^[\s]*[=+@-]/.test(value) ? "'" : "") +
      value.replaceAll('"', '""') +
      '"'
    );
  };
  const rows = log.map((e) => [
    e.seq,
    new Date(e.at).toISOString(),
    "INV-11",
    scenarios[e.key],
    e.ticket,
    e.total == null ? "" : (e.total / 100).toFixed(2),
    e.actor,
    people[e.actor]?.name ?? "System",
    e.action,
    e.verdict,
    e.outcome,
    e.note,
    e.checker,
    e.expiresAt ? new Date(e.expiresAt).toISOString() : "",
  ]);
  return (
    [
      [
        "Sequence",
        "UTC",
        "Invoice",
        "Sample",
        "Ticket",
        "Invoice USD",
        "Role",
        "Actor",
        "Action",
        "SDK verdict",
        "Outcome",
        "Reason",
        "Assigned checker",
        "Deadline UTC",
      ],
      ...rows,
    ]
      .map((row) => row.map(clean).join(","))
      .join("\r\n") + "\r\n"
  );
}
