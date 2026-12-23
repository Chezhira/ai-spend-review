import React, { useState, useRef, useEffect } from "react";
import {
  ShieldCheck,
  History,
  Download,
  Check,
  ChevronDown,
  UserRound,
  FileCheck2,
  FileSearch,
  Clock3,
  ShieldAlert,
} from "lucide-react";
import {
  caseState,
  record,
  people,
  reasons,
  trailCSV,
  load,
  save,
} from "./approvals.js";
import { scenarios, usd } from "./finance.js";
import "./workflow.css";
const stamp = (t) =>
  new Date(t).toLocaleString("en-GB", {
    dateStyle: "medium",
    timeStyle: "medium",
  });
const label = (id) =>
  people[id] ? people[id].name + " · " + people[id].role : "System";
const tone = (s) =>
  ({
    Approved: "ready",
    Pending: "hold",
    Returned: "bad",
    Blocked: "bad",
    "On hold": "hold",
    Expired: "bad",
  })[s] || "idle";
function Badge({ s }) {
  return <span className={"status " + tone(s)}>{s}</span>;
}
function exportLog(log) {
  const link = document.createElement("a");
  link.href = URL.createObjectURL(
    new Blob([trailCSV(log)], { type: "text/csv;charset=utf-8" }),
  );
  link.download = "SpendLens-review-history.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 2000);
}
export function Tabs({ tab, setTab, count }) {
  return (
    <nav aria-label="Review sections" className="sections">
      {[
        ["review", "Reconciliation", FileSearch],
        ["approval", "Approvals", ShieldCheck],
        ["audit", "Audit trail", History],
      ].map(([id, title, Icon]) => (
        <button
          key={id}
          aria-current={tab === id ? "page" : undefined}
          onClick={() => setTab(id)}
        >
          <Icon size={17} />
          {title}
          {id === "audit" && count > 0 ? <small>{count}</small> : null}
        </button>
      ))}
    </nav>
  );
}
export function useLog() {
  const [log, update] = useState(load),
    [busy, setBusy] = useState(false),
    [warning, warn] = useState("");
  const lock = useRef(false);
  async function act(payload) {
    if (lock.current) return;
    lock.current = true;
    setBusy(true);
    try {
      const next = await record(log, payload);
      update(next);
      warn(
        save(next)
          ? ""
          : "Session storage unavailable. Export the audit trail before refreshing.",
      );
    } catch {
      warn("The review could not be recorded. Please retry.");
    } finally {
      setBusy(false);
      lock.current = false;
    }
  }
  useEffect(() => {
    if (busy || !log.length) return;
    const requests = Object.keys(scenarios)
      .map((key) => ({ key, ...caseState(log, key) }))
      .filter((r) => r.status === "Pending")
      .sort((a, b) => a.expiresAt - b.expiresAt);
    const next = requests[0];
    if (!next) return;
    const timer = setTimeout(
      () =>
        act({
          key: next.key,
          action: "expire",
          actor: "system",
          expectedTicket: next.ticket,
        }),
      Math.max(0, next.expiresAt - Date.now() + 15),
    );
    return () => clearTimeout(timer);
  }, [log, busy]);
  return { log, busy, warning, act };
}
export function Approval({ scenario, go, flow, setTab }) {
  const { log, act, busy } = flow;
  const [actor, setActor] = useState("maker"),
    [reason, setReason] = useState(reasons[1]),
    [checked, confirm] = useState(false);
  const state = caseState(log, scenario);
  const { r, checker, blocked, status, ticket, expiresAt } = state;
  const event = log.findLast((e) => e.key === scenario);
  const pending = status === "Pending",
    done = status === "Approved",
    maker = actor === "maker";
  const person = people[checker];
  const change = (id) => {
    setActor(id);
    confirm(false);
  };
  const decide = async (action, why) => {
    await act({
      key: scenario,
      actor,
      action,
      reason: why,
      expectedTicket: ticket,
    });
    confirm(false);
  };
  const next = blocked
    ? blocked
    : done
      ? "Demo review complete. No payment has been released."
      : pending
        ? "Waiting for " +
          label(checker) +
          ". The preparer cannot approve this request."
        : "Maya can submit this invoice for a separate check by " +
          person.name +
          ".";
  return (
    <div className="flow">
      <section className="surface step">
        <div className="between">
          <h2>
            <ShieldCheck size={20} />
            Invoice approval
          </h2>
          <Badge s={status} />
        </div>
        <div className="metrics">
          {[
            ["Invoice", usd(r.total)],
            ["Open items", usd(r.gap)],
            ["Assigned role", blocked ? "None" : person.role],
          ].map(([k, v]) => (
            <div key={k}>
              <small>{k}</small>
              <b>{v}</b>
            </div>
          ))}
        </div>
        <p>{next}</p>
        {blocked ? (
          <div className="commands">
            <button className="btn primary" onClick={() => go("corrected")}>
              Open corrected invoice
            </button>
            <button
              className="btn"
              disabled={busy}
              onClick={() => decide("submit")}
            >
              <ShieldAlert size={16} />
              Test blocked submission
            </button>
          </div>
        ) : (
          <>
            {ticket && (
              <div className="ticket">
                <Clock3 size={16} />
                {ticket}
                {pending ? " · Expires " + stamp(expiresAt) : ""}
              </div>
            )}
            {!done && (
              <>
                <div className="actor">
                  <label htmlFor="actor">Acting as</label>
                  <div className="selector">
                    <UserRound size={16} />
                    <select
                      disabled={busy}
                      id="actor"
                      value={actor}
                      onChange={(e) => change(e.target.value)}
                    >
                      {Object.keys(people).map((id) => (
                        <option key={id} value={id}>
                          {label(id)}
                        </option>
                      ))}
                    </select>
                    <ChevronDown size={16} />
                  </div>
                </div>
                {pending ? (
                  <>
                    {actor !== checker ? (
                      <div className="commands">
                        <button
                          className="btn primary"
                          onClick={() => change(checker)}
                        >
                          Switch to {person.name}
                        </button>
                        <button
                          className="btn"
                          disabled={busy}
                          onClick={() => decide("approve", reasons[0])}
                        >
                          {maker
                            ? "Test self-approval"
                            : "Test role restriction"}
                        </button>
                        {maker && (
                          <button
                            className="btn"
                            disabled={busy}
                            onClick={() => decide("withdraw")}
                          >
                            Withdraw
                          </button>
                        )}
                      </div>
                    ) : (
                      <>
                        <div className="checkline">
                          <input
                            id="verify"
                            type="checkbox"
                            checked={checked}
                            onChange={(e) => confirm(e.target.checked)}
                          />
                          <label htmlFor="verify">
                            I checked the supporting lines and the {usd(r.over)}{" "}
                            budget variance.
                          </label>
                        </div>
                        <div className="commands">
                          <button
                            className="btn primary"
                            disabled={!checked || busy}
                            onClick={() => decide("approve", reasons[0])}
                          >
                            <Check size={16} />
                            Approve {usd(r.total)}
                          </button>
                          <button
                            className="btn"
                            onClick={() => setTab("review")}
                          >
                            View evidence
                          </button>
                        </div>
                        <div className="returns">
                          <label htmlFor="reason">Return to preparer</label>
                          <div className="commands">
                            <div className="selector">
                              <select
                                value={reason}
                                id="reason"
                                onChange={(e) => setReason(e.target.value)}
                              >
                                {reasons.slice(1).map((t) => (
                                  <option key={t}>{t}</option>
                                ))}
                              </select>
                              <ChevronDown size={15} />
                            </div>
                            <button
                              disabled={busy}
                              className="btn"
                              onClick={() => decide("return", reason)}
                            >
                              Return invoice
                            </button>
                          </div>
                        </div>
                      </>
                    )}
                  </>
                ) : maker ? (
                  <button
                    className="btn primary"
                    disabled={busy}
                    onClick={() => decide("submit")}
                  >
                    Submit for review
                  </button>
                ) : (
                  <button className="btn" onClick={() => change("maker")}>
                    Switch to Maya
                  </button>
                )}
              </>
            )}
          </>
        )}
        {event && (
          <div
            role="status"
            className={
              "latest " + (event.outcome === "Blocked" ? "denied" : "")
            }
          >
            <b>{event.outcome}</b> · {event.note}{" "}
            <button onClick={() => setTab("audit")}>View audit trail</button>
          </div>
        )}
      </section>
      <aside className="surface policy">
        <h2>Demo authorisation limits</h2>
        <p>Full invoice value in USD</p>
        {Object.entries(people).map(([id, p]) => (
          <div
            key={id}
            className={
              "between rule " + (!blocked && id === checker ? "assigned" : "")
            }
          >
            <div>
              <b>{p.name}</b>
              <small>{p.role}</small>
            </div>
            <b>{p.limit ? "Up to " + usd(p.limit) : "Submit only"}</b>
          </div>
        ))}
        <p>
          Above $2,500, approval is blocked. Pending requests expire in 30
          minutes.
        </p>
        <p className="meta">
          TensorPass AI Connect applies the rules. Roles are simulated in this
          tab. Anyone can switch roles. No funds move.
        </p>
      </aside>
    </div>
  );
}
export function Audit({ log, setTab }) {
  return (
    <section className="surface history">
      <div className="between">
        <h2>
          <History size={20} />
          Audit trail
        </h2>
        <button
          disabled={!log.length}
          className="btn primary"
          onClick={() => exportLog(log)}
        >
          <Download size={16} />
          Export history
        </button>
      </div>
      <p>
        All sample invoices in this tab, newest first. Times appear in your
        local time zone. The CSV uses UTC.
      </p>
      {log.length ? (
        <ol>
          {log
            .slice()
            .reverse()
            .map((e) => (
              <li key={e.seq}>
                <div>
                  <b>
                    {scenarios[e.key]} · {usd(e.total)}
                  </b>
                  <small>
                    {stamp(e.at)} · Event {e.seq}
                  </small>
                  <small>{e.ticket || "No ticket"}</small>
                </div>
                <div>
                  <b>
                    {label(e.actor)} · {e.action}
                  </b>
                  <p>{e.note}</p>
                  <small>AI Connect · {e.verdict}</small>
                </div>
                <Badge s={e.outcome} />
              </li>
            ))}
        </ol>
      ) : (
        <div className="nothing">
          <FileCheck2 size={30} />
          <p>
            No decisions yet. Submit a corrected invoice or test a blocked
            request.
          </p>
          <button className="btn" onClick={() => setTab("approval")}>
            Open approvals
          </button>
        </div>
      )}
      <p className="meta">
        This local log can be edited or cleared in the browser. Export it before
        closing the tab.
      </p>
    </section>
  );
}
