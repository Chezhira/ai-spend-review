import React, { useState, useEffect, useRef, Component } from "react";
import { createRoot } from "react-dom/client";
import { AiConnect } from "@tensorpass/aiconnect";
import {
  AiConnectProvider,
  ConnectButton,
  useAiChat,
  useAiConnect,
} from "@tensorpass/aiconnect-react";
import "@tensorpass/aiconnect-react/styles.css";
import {
  HelpCircle,
  Download,
  ChevronDown,
  ChevronRight,
  LogIn,
  LogOut,
  Layers,
  TicketPercent,
  FileCheck2,
  TriangleAlert,
  Database,
  Sparkles,
  X,
  Copy,
  Check,
  CircleCheck,
  FileText,
  CalendarDays,
  ReceiptText,
  PauseCircle,
  NotebookTabs,
  MessageSquareText,
  Info,
} from "lucide-react";
import {
  sample,
  review,
  scenarios,
  usd,
  change,
  csv,
  drafting,
  draftChecks,
  instructions,
  recovery,
} from "./finance.js";
import "./style.css";
import { Approval, Audit, Tabs, useLog } from "./Workflow.jsx";
import { caseState } from "./approvals.js";

const source = "https://github.com/Chezhira/ai-spend-review";
let client;
try {
  client = new AiConnect({
    siteKey: import.meta.env.VITE_TENSORPASS_SITE_KEY || undefined,
  });
} catch {}
const icons = {
  input: LogIn,
  output: LogOut,
  fee: Layers,
  credit: TicketPercent,
};
function exportCSV(result) {
  const url = URL.createObjectURL(
    new Blob([csv(result)], { type: "text/csv;charset=utf-8" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "INV-11-exceptions.csv";
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
function Bridge({ r }) {
  const labels = ["Budget", "Input", "Output", "Credit", "Open", "Invoice"];
  const colors = [
    "#204452",
    "#098579",
    "#098579",
    "#6481bf",
    "#dd8623",
    "#204452",
  ];
  const items = [...r.steps, r.total];
  const topScale = Math.max(140000, r.total + 12000);
  const y = (v) => 174 - (v / topScale) * 142;
  let level = 0;
  return (
    <div className="bridge">
      <div className="between">
        <h2>Budget to invoice</h2>
        <span className="meta">USD</span>
      </div>
      <svg
        viewBox="0 0 598 207"
        role="img"
        aria-label={items.map((v, i) => labels[i] + " " + usd(v)).join(", ")}
      >
        {(r.total > 200000 ? [0, 100000, 200000] : [0, 50000, 100000]).map(
          (v) => (
            <g key={v}>
              <line
                x1="49"
                x2="596"
                y1={y(v)}
                y2={y(v)}
                stroke="#dfe6e9"
                strokeDasharray={v ? "4 4" : ""}
              />
              <text x="40" y={y(v) + 4} textAnchor="end" className="axis">
                {v / 100}
              </text>
            </g>
          ),
        )}
        {items.map((v, i) => {
          const x = 61 + i * 92,
            from = i === 5 ? 0 : level,
            to = from + v;
          level = to;
          const top = y(Math.max(from, to)),
            height = Math.abs(y(from) - y(to));
          return (
            <g key={i}>
              {i < 5 && (
                <line
                  x1={x + 60}
                  x2={x + 92}
                  y1={y(to)}
                  y2={y(to)}
                  stroke="#91a6ae"
                  strokeDasharray="3 3"
                />
              )}
              <rect
                x={x}
                width="60"
                y={top}
                height={Math.max(2, height)}
                rx={height > 8 ? 4 : 1}
                fill={colors[i]}
              />
              <text
                x={x + 30}
                y={top - 9}
                textAnchor="middle"
                className={"value c" + i}
              >
                {(i === 0 || i === 5 ? usd : change)(v)}
              </text>
              <text x={x + 30} y="197" textAnchor="middle" className="label">
                {labels[i]}
              </text>
            </g>
          );
        })}
      </svg>
      <div className="legend">
        <span>Usage</span>
        <span>Credit</span>
        <span>Needs evidence</span>
      </div>
    </div>
  );
}
function Summary({ r }) {
  return (
    <section className="summary surface">
      <div className="figures">
        <div className="caption">Invoice total</div>
        <div className="amount">{usd(r.total)}</div>
        <div className="over">
          <b>+{Math.round((100 * r.over) / r.base)}%</b> {usd(r.over)} over
          budget
        </div>
        <div className="totals">
          {[
            ["Budget", r.base],
            ["Supported", r.supported],
            ["Needs evidence", r.gap],
          ].map(([t, v], i) => (
            <div className="between" key={t}>
              <span>{t}</span>
              <strong className={i === 2 && r.hold ? "amber" : ""}>
                {usd(v)}
              </strong>
            </div>
          ))}
        </div>
      </div>
      <Bridge r={r} />
    </section>
  );
}
function Lines({ r, selected, setSelected }) {
  const [filter, setFilter] = useState(false);
  const shown = filter ? r.issues : r.lines;
  return (
    <section className="surface lines">
      <div className="tablehead between">
        <h2>Invoice lines</h2>
        <div className="tabs">
          <button aria-pressed={!filter} onClick={() => setFilter(false)}>
            All ({r.lines.length})
          </button>
          <button aria-pressed={filter} onClick={() => setFilter(true)}>
            Exceptions ({r.issues.length})
          </button>
        </div>
      </div>
      <div className="grid columns">
        <span>Item</span>
        <span>Billed</span>
        <span>Supported</span>
        <span>Gap</span>
        <i />
      </div>
      {shown.map((l) => {
        const Icon = icons[l.kind],
          open = selected === l.id;
        return (
          <div className={"line " + (open ? "selected" : "")} key={l.id}>
            <button
              className="grid row"
              aria-expanded={open}
              onClick={() => setSelected(open ? null : l.id)}
            >
              <span className="item">
                <i className={"symbol " + l.kind}>
                  <Icon size={17} />
                </i>
                <span>
                  {l.title}
                  <small>
                    {l.id} ·{" "}
                    {l.rate
                      ? l.qty + "M tokens"
                      : l.kind === "fee"
                        ? "One-time fee"
                        : "Credit note"}
                  </small>
                </span>
              </span>
              <span>{usd(l.billed)}</span>
              <span>{usd(l.supported)}</span>
              <span className={l.gap ? "amber" : "muted"}>
                {l.gap ? change(l.gap) : "—"}
              </span>
              <ChevronRight size={15} />
            </button>
            {open && (
              <div className="detail">
                <b>{l.ref}</b>
                <p>{l.note}</p>
                {l.gap !== 0 ? (
                  <span>Procurement · {l.ask}</span>
                ) : (
                  <span>Matches supporting evidence.</span>
                )}
              </div>
            )}
          </div>
        );
      })}
      {!shown.length && (
        <p className="empty">No exceptions. All lines match.</p>
      )}
      <div className="grid total">
        <span>{filter ? "Open lines" : "Total"}</span>
        {["billed", "supported", "gap"].map((k) => (
          <span key={k}>{usd(shown.reduce((v, l) => v + l[k], 0))}</span>
        ))}
        <i />
      </div>
    </section>
  );
}
function Brief({ r, choose, draft, decision, openReview }) {
  return (
    <aside className="surface brief">
      <h2>
        <FileCheck2 size={21} /> Review brief
      </h2>
      {r.hold ? (
        <>
          <p>
            Keep the invoice on hold until Procurement verifies these two
            charges.
          </p>
          {r.issues.map((l) => (
            <button className="finding" key={l.id} onClick={() => choose(l.id)}>
              <span className="between">
                <b>{l.kind === "fee" ? "Unverified fee" : "Output rate gap"}</b>
                <strong>{usd(l.gap)}</strong>
              </span>
              <span>
                {l.kind === "fee"
                  ? "No fee schedule on file."
                  : "$11 billed vs $10 agreed per million."}
              </span>
            </button>
          ))}
        </>
      ) : (
        <>
          <p>
            All billed lines match the evidence.{" "}
            {decision.blocked || "Approval status: " + decision.status + "."}
          </p>
          <div className="finding">
            <b>Budget variance</b>
            <p>
              Usage added {usd(r.steps[1] + r.steps[2])}. The service credit
              reduced the increase to {usd(r.over)}.
            </p>
          </div>
        </>
      )}
      <div className="actions">
        {!r.hold && (
          <button className="btn primary" onClick={openReview}>
            <FileCheck2 size={16} />
            View approval
          </button>
        )}
        {r.hold && (
          <button className="btn primary" onClick={() => draft("supplier")}>
            <Sparkles size={17} />
            Draft supplier query
          </button>
        )}
        <button className="btn textbtn" onClick={() => draft("operations")}>
          <MessageSquareText size={16} />
          Draft operations update
        </button>
      </div>
    </aside>
  );
}
function Modal({ title, close, children }) {
  const panel = useRef(null);
  useEffect(() => {
    const prev = document.activeElement;
    panel.current.focus();
    function key(e) {
      if (e.key === "Escape" && panel.current?.contains(e.target)) close();
      if (e.key === "Tab" && panel.current?.contains(e.target)) {
        const els = panel.current.querySelectorAll(
          "button:not([disabled]),textarea,a[href]",
        );
        if (e.shiftKey && (e.target === els[0] || e.target === panel.current)) {
          e.preventDefault();
          els[els.length - 1]?.focus();
        } else if (!e.shiftKey && e.target === els[els.length - 1]) {
          e.preventDefault();
          els[0]?.focus();
        }
      }
    }
    document.addEventListener("keydown", key);
    return () => {
      document.removeEventListener("keydown", key);
      prev?.focus();
    };
  }, []);
  return (
    <div
      className="shade"
      onClick={(e) => {
        if (e.target === e.currentTarget) close();
      }}
    >
      <section
        role="dialog"
        aria-modal="true"
        tabIndex="-1"
        aria-label={title}
        ref={panel}
        className="modal"
      >
        <div className="between">
          <h2>{title}</h2>
          <button aria-label="Close" className="close" onClick={close}>
            <X size={20} />
          </button>
        </div>
        {children}
      </section>
    </div>
  );
}
function Editor({ value, label, clear, r, mode }) {
  const [text, setText] = useState(value),
    [copied, copy] = useState("");
  const warnings = draftChecks(text, r, mode);
  async function copyText() {
    try {
      await navigator.clipboard.writeText(text);
      copy("Copied");
    } catch {
      copy("Select and copy the draft manually.");
    }
  }
  return (
    <>
      <p>
        <b>{label}</b> · Check all figures before use. Edits stay here.
      </p>
      <textarea
        aria-label="Edit draft"
        value={text}
        rows="7"
        onChange={(e) => {
          setText(e.target.value);
          copy("");
        }}
      />
      {warnings.length > 0 && (
        <div className="draftWarning" role="alert">
          <strong>Check the draft before copying</strong>
          <div>{warnings.join(" ")}</div>
        </div>
      )}
      <div className="buttons">
        <button className="btn" onClick={clear}>
          Discard
        </button>
        <button
          className="btn primary"
          disabled={!text.trim() || warnings.length > 0}
          onClick={copyText}
        >
          {copied === "Copied" ? <Check size={17} /> : <Copy size={17} />}
          {copied === "Copied" ? "Copied" : "Copy draft"}
        </button>
      </div>
      {copied.length > 6 && <p>{copied}</p>}
    </>
  );
}
class Boundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <p>AI Connect is unavailable. Use the local template below.</p>
    ) : (
      this.props.children
    );
  }
}
function Generate({ prompt, onDraft }) {
  const { state, client } = useAiConnect();
  const chat = useAiChat({ system: instructions });
  const [asked, setAsked] = useState(false),
    [failed, fail] = useState(false);
  const turn = chat.turns.at(-1);
  useEffect(() => {
    if (
      asked &&
      !chat.busy &&
      !chat.error &&
      turn?.answer &&
      !turn.failed &&
      !turn.stopped
    ) {
      setAsked(false);
      onDraft(turn.answer);
      chat.reset();
    }
  }, [asked, chat.busy, chat.error, turn]);
  async function run() {
    chat.reset();
    fail(false);
    setAsked(true);
    try {
      await chat.send(prompt);
    } catch {
      setAsked(false);
      fail(true);
    }
  }
  const fix = recovery(chat.refusal, state.account);
  return (
    <div className="ai">
      <p className="meta">
        TensorPass AI Connect{" "}
        {chat.connected
          ? "· " + state.providerName
          : chat.answering
            ? "· Guest answer available"
            : "· Use your own AI account"}
      </p>
      {(failed || chat.error) && (
        <div role="alert">
          {chat.error || "The request failed. Your review is unchanged."}
          {fix === "openrouter" && (
            <p>
              <a
                target="_blank"
                rel="noreferrer"
                href="https://openrouter.ai/settings/credits"
              >
                Add credit on OpenRouter
              </a>
            </p>
          )}
          {fix === "wallet" && (
            <p>Check the account balance or switch providers in AI Wallet.</p>
          )}
        </div>
      )}
      <div className="buttons">
        {!chat.connected && <ConnectButton />}
        {chat.connected && !chat.busy && (
          <button
            className="btn"
            onClick={() =>
              state.account ? client.signOut() : client.disconnect()
            }
          >
            {state.account ? "Use another account" : "Disconnect"}
          </button>
        )}
        {chat.busy ? (
          <button
            className="btn"
            onClick={() => {
              chat.stop();
              setAsked(false);
              chat.reset();
            }}
          >
            Stop drafting
          </button>
        ) : (
          chat.answering && (
            <button className="btn primary" onClick={run}>
              <Sparkles size={16} />
              {failed || chat.error ? "Try again" : "Generate draft"}
            </button>
          )
        )}
      </div>
    </div>
  );
}
function Draft({ r, mode }) {
  const { prompt, template } = drafting(r, mode);
  const [draft, setDraft] = useState(null);
  return (
    <>
      <p className="reference">
        {usd(r.total)} billed · {usd(r.gap)} open · {usd(r.over)} over budget
      </p>
      {draft ? (
        <Editor {...draft} r={r} mode={mode} clear={() => setDraft(null)} />
      ) : (
        <>
          <h3>Request preview</h3>
          <div className="preview">
            <p>{instructions}</p>
            <p>{prompt}</p>
          </div>
          <p className="meta">
            Your AI provider receives this text and AI Connect’s safety
            instructions when you generate a draft. Account usage limits or
            charges may apply. Nothing is emailed.
          </p>
          {client ? (
            <Boundary>
              <AiConnectProvider client={client} locale="en">
                <Generate
                  prompt={prompt}
                  onDraft={(value) => setDraft({ value, label: "AI draft" })}
                />
              </AiConnectProvider>
            </Boundary>
          ) : (
            <p>AI Connect is unavailable in this browser.</p>
          )}
          <button
            className="btn local"
            onClick={() =>
              setDraft({
                value: template,
                label: "Local template · No AI used",
              })
            }
          >
            <FileText size={16} />
            Use local template without AI
          </button>
        </>
      )}
    </>
  );
}
function Guide() {
  return (
    <>
      <p>
        This demo uses a fictional November 2026 invoice in USD. Each usage unit
        represents one million tokens.
      </p>
      <h3>Check the $300 overrun</h3>
      <p>
        Budget B1 allows 200 input units at $2 and 60 output units at $10. Usage
        U1 shows 250 and 70 units. At rate card R1 prices that adds $200. Credit
        C1 offsets $20.
      </p>
      <h3>Inspect the two exceptions</h3>
      <p>
        Expand L2 and L3, export the CSV, or preview a draft. Calculations run
        locally. A draft can never change the payment hold.
      </p>
      <h3>Try another scenario</h3>
      <p>
        Choose Corrected invoice and open Approvals. Submit as Maya, then switch
        to Sam to check the evidence, approve or return. Try Higher usage to see
        director review, or Above limit to see an automatic block. The last
        three samples demonstrate invalid inputs.
      </p>
      <h3>Follow a decision</h3>
      <p>
        Use Audit trail to inspect the route, actor, time and outcome. These
        examples are independent. Roles and authorisation limits are
        illustrative. This browser session cannot authenticate separate people
        or store permanent records.
      </p>
      <a href={source} target="_blank" rel="noreferrer">
        Project source and tests
      </a>
    </>
  );
}
function App() {
  const [scenario, select] = useState("original"),
    [modal, show] = useState(null),
    [selected, pick] = useState(null);
  const [tab, setTab] = useState("review");
  const flow = useLog();
  const decision = caseState(flow.log, scenario);
  const status = decision.status === "Ready" ? "For review" : decision.status;
  function go(key) {
    select(key);
    pick(null);
  }
  let r, error;
  try {
    r = review(sample(scenario));
  } catch (e) {
    error = e.message;
  }
  function focusLine(id) {
    pick(id);
    requestAnimationFrame(() =>
      document
        .querySelector(".selected")
        ?.scrollIntoView({ block: "nearest", behavior: "smooth" }),
    );
  }
  return (
    <>
      <header>
        <div className="wrap between">
          <div className="brand">
            <img alt="" src="./mark.svg" />
            SpendLens
          </div>
          <div className="tools">
            <span>
              <Database size={15} />
              Sample data
            </span>
            <button onClick={() => show("help")}>
              <HelpCircle size={17} />
              How it works
            </button>
          </div>
        </div>
      </header>
      <main className="wrap">
        <div className="title between">
          <div>
            <div className="heading">
              <h1>AI spend review</h1>
              <span
                className={
                  "status " +
                  (!r || status === "Returned"
                    ? "bad"
                    : decision.blocked || status === "Pending"
                      ? "hold"
                      : "ready")
                }
              >
                {!r ? (
                  <TriangleAlert />
                ) : decision.blocked || status === "Pending" ? (
                  <PauseCircle />
                ) : (
                  <CircleCheck />
                )}
                {!r ? "Blocked" : status}
              </span>
            </div>
            <div className="subtitle">
              <ReceiptText size={16} />
              INV-11
              <i />
              <CalendarDays size={15} />
              November 2026
              <i />
              USD
            </div>
          </div>
          <div className="controls">
            <label className="selector">
              <NotebookTabs size={16} />
              <select
                aria-label="Invoice scenario"
                value={scenario}
                onChange={(e) => {
                  select(e.target.value);
                  pick(null);
                }}
              >
                {Object.entries(scenarios).map(([v, t]) => (
                  <option key={v} value={v}>
                    {t}
                  </option>
                ))}
              </select>
              <ChevronDown size={16} />
            </label>
            <button
              className="btn primary"
              disabled={!r?.hold}
              title={r?.hold ? "Export open items" : "No open items to export"}
              onClick={() => exportCSV(r)}
            >
              <Download size={16} />
              Export CSV
            </button>
          </div>
        </div>
        <Tabs tab={tab} setTab={setTab} count={flow.log.length} />
        {flow.warning && <p role="alert">{flow.warning}</p>}
        {tab === "audit" ? (
          <Audit log={flow.log} setTab={setTab} />
        ) : error ? (
          <section className="surface block" role="alert">
            <TriangleAlert size={32} />
            <h2>Review blocked</h2>
            <p>{error}</p>
            <p>
              Correct the source evidence before calculating, drafting or
              exporting.
            </p>
            <button className="btn" onClick={() => select("original")}>
              Restore original invoice
            </button>
          </section>
        ) : tab === "approval" ? (
          <Approval
            key={scenario}
            scenario={scenario}
            go={go}
            flow={flow}
            setTab={setTab}
          />
        ) : (
          <>
            <Summary r={r} />
            <div className="lower" key={scenario}>
              <Lines r={r} selected={selected} setSelected={pick} />
              <Brief
                r={r}
                choose={focusLine}
                draft={show}
                decision={decision}
                openReview={() => setTab("approval")}
              />
            </div>
          </>
        )}
        <footer className="between">
          <span>
            <Info size={15} />
            Synthetic data only. No payments or emails are sent.
          </span>
          <a href={source}>GitHub source</a>
        </footer>
      </main>
      {modal && (
        <Modal
          close={() => show(null)}
          title={
            modal === "help"
              ? "How it works"
              : modal === "supplier"
                ? "Draft supplier query"
                : "Draft operations update"
          }
        >
          {modal === "help" ? <Guide /> : <Draft mode={modal} r={r} />}
        </Modal>
      )}
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
