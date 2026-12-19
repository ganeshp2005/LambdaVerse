import { useState, useRef } from "react";
import {
  ArrowRight,
  Check,
  Download,
  FileText,
  FlaskConical,
  Play,
  Printer,
  RefreshCw,
  RotateCcw,
  SkipForward,
  X,
} from "lucide-react";
import { api } from "../services/api";
import {
  scenarios,
  prepareLab,
  newExperiment,
  runExperiment,
  repairExperiment,
  evidence,
  csv,
} from "../services/experiment";
import { Icon } from "../illustrations/Cloud";
import ExperimentReport from "../components/ExperimentReport";
import "../styles/lab.css";

const initial = { scenario: "mixed", retries: 2, dedup: true };
const phases = {
  baseline: "Baseline",
  policy: "Your policy",
  repairs: "After repair",
};
const states = {
  success: "Processed",
  failed: "Failed",
  skipped: "Repeat skipped",
  recovered: "Recovered",
  running: "Processing",
  waiting: "Retry pending",
};
const storageKey = "LambdaVerse.Experiment.v1";
const wait = (ms) => new Promise((done) => setTimeout(done, ms));

function loadReport() {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey));
    if (saved?.complete && scenarios[saved.settings.scenario]) {
      evidence(saved);
      return saved;
    }
  } catch {
    /* Ignore incompatible or unavailable session data. */
  }
  return null;
}

function download(report, format) {
  const json = format === "json";
  const url = URL.createObjectURL(
    new Blob([json ? JSON.stringify(evidence(report), null, 2) : csv(report)], {
      type: json ? "application/json" : "text/csv",
    }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = "LambdaVerse-" + report.id.slice(0, 8) + "." + format;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function Pipeline({ running }) {
  return (
    <div
      className={"lab-flow" + (running ? " active" : "")}
      aria-label="Experiment stages"
    >
      <div>
        <Icon id="s3" size={68} />
        File events
      </div>
      <span />
      <div>
        <Icon id="lambda" size={68} />
        Lambda
      </div>
      <span />
      <div>
        <Icon id="logs" size={68} />
        Results
      </div>
    </div>
  );
}

function Outcome({ item }) {
  if (!item) return <span className="lab-pending">—</span>;
  const Mark =
    {
      failed: X,
      skipped: SkipForward,
      recovered: RotateCcw,
      running: RefreshCw,
      waiting: RefreshCw,
    }[item.state] || Check;
  return (
    <span className={"lab-state " + item.state}>
      <Mark size={15} />
      {states[item.state]}
    </span>
  );
}

function EventTable({ report, inspect, busy }) {
  const [expanded, setExpanded] = useState(0);
  return (
    <div className="lab-events">
      <div className="lab-columns lab-titles">
        <span>Delivery</span>
        <span>Baseline</span>
        <span>Your policy</span>
        <span />
      </div>
      {report.events.map((event, i) => {
        const before = report.baseline[i],
          after = report.policy[i];
        const repairs = report.repairs.filter((r) => r.number === event.number);
        const open = expanded === event.number;
        return (
          <div className="lab-delivery" key={event.number}>
            <button
              className="lab-columns"
              disabled={!before}
              aria-expanded={open}
              onClick={() => setExpanded(open ? 0 : event.number)}
            >
              <span>
                <b>
                  {event.number}. {event.file}
                </b>
                <em>
                  {event.duplicate
                    ? "Repeated ID"
                    : event.fault === "none"
                      ? "Valid file"
                      : event.fault + " fault"}
                </em>
              </span>
              <Outcome item={before} />
              <Outcome item={after} />
              <span>{open ? "−" : "+"}</span>
            </button>
            {open && (
              <div className="lab-trace">
                {[
                  [before, "baseline"],
                  [after, "policy"],
                  ...repairs.map((r) => [r, "repairs"]),
                ].map(
                  ([item, phase], j) =>
                    item && (
                      <div key={j}>
                        <b>{phases[phase]}</b>
                        {item.state === "skipped" && (
                          <p>
                            This event ID already succeeded, so the client
                            skipped another invocation.
                          </p>
                        )}
                        {item.attempts.map((run, k) => (
                          <div key={run.id} className="lab-attempt">
                            <div>
                              <p>
                                Attempt {k + 1} ·{" "}
                                {run.delay > 0 &&
                                  "Wait " + run.delay + " ms · "}
                                {run.duration} ms ·{" "}
                                {run.ok ? "Success" : "Failed"}
                              </p>
                              <p>
                                {run.injected
                                  ? "Manual fault injection omitted the file size."
                                  : run.ok
                                    ? "Processed " +
                                      run.output.bytes +
                                      " bytes via S3."
                                    : "The function returned an error."}
                              </p>
                              <code>{run.id}</code>
                            </div>
                            <button
                              className="secondary"
                              disabled={busy}
                              onClick={() => inspect(run)}
                            >
                              Trace event <ArrowRight />
                            </button>
                          </div>
                        ))}
                      </div>
                    ),
                )}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function Findings({ report, busy, repair, monitor }) {
  const {
    total,
    summary: { baseline, policy, afterRepair },
    unresolved,
  } = evidence(report);
  const extra = policy.unique - baseline.unique;
  const avoided = baseline.duplicates - policy.duplicates;
  return (
    <div className="lab-findings">
      <div className="lab-conclusion">
        <div>
          <h3>
            {policy.unique} of {total} unique files processed
          </h3>
          <p>
            {extra > 0
              ? "Retries recovered " +
                extra +
                " more " +
                (extra === 1 ? "file." : "files.")
              : "Both policies processed the same number of unique files."}{" "}
            {avoided > 0 &&
              "Duplicate detection prevented " +
                avoided +
                " repeat " +
                (avoided === 1 ? "execution." : "executions.")}
          </p>
        </div>
        <button className="secondary" disabled={busy} onClick={monitor}>
          View monitoring <ArrowRight />
        </button>
      </div>
      <div className="lab-bars">
        {[
          ["Baseline", baseline],
          ["Your policy", policy],
        ].map(([label, stats]) => (
          <div className="lab-bar" key={label}>
            <span>{label}</span>
            <div>
              <div style={{ width: (stats.unique / total) * 100 + "%" }} />
            </div>
            <b>
              {stats.unique}/{total}
            </b>
          </div>
        ))}
      </div>
      <table>
        <thead>
          <tr>
            <th>Measured outcome</th>
            <th>Baseline</th>
            <th>Your policy</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Total invocations", "calls"],
            ["Failed attempts", "errors"],
            ["Retry attempts", "retries"],
            ["Duplicate outputs", "duplicates"],
            ["P95 handler time (ms)", "p95"],
          ].map(([label, key]) => (
            <tr key={key}>
              <td>{label}</td>
              <td>{baseline[key] ?? "—"}</td>
              <td>{policy[key] ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="lab-note">
        P95 is the nearest-rank 95th percentile of local Python execution times.
        It excludes network and retry delays.
      </p>
      {(unresolved.length > 0 || report.repairs.length > 0) && (
        <div className={"lab-repair" + (unresolved.length ? "" : " done")}>
          <div>
            <b>
              {unresolved.length
                ? "Dead-letter queue · " + unresolved.join(", ")
                : "Queue cleared · " +
                  afterRepair.unique +
                  " of " +
                  total +
                  " files processed"}
            </b>
            <p>
              {unresolved.length
                ? "These files ran out of attempts. Supply the missing size by resending the original samples."
                : "The repaired files succeeded. The comparison above preserves the original results."}
            </p>
          </div>
          {!!unresolved.length && (
            <button className="secondary" onClick={repair} disabled={busy}>
              <RefreshCw />
              Repair and retry
            </button>
          )}
        </div>
      )}
      <div className="lab-download actions">
        <button
          className="primary"
          disabled={busy}
          onClick={() => window.print()}
        >
          <Printer />
          Print / Save PDF
        </button>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => download(report, "csv")}
        >
          <Download />
          CSV
        </button>
        <button
          className="secondary"
          disabled={busy}
          onClick={() => download(report, "json")}
        >
          <FileText />
          JSON
        </button>
        <a className="secondary" href="#lab">
          Change settings
        </a>
      </div>
    </div>
  );
}

export default function ReliabilityLab({
  connected,
  busy,
  run,
  refresh,
  inspect,
}) {
  const [report, setReport] = useState(loadReport);
  const results = useRef(null);
  const [settings, setSettings] = useState(report?.settings || initial);
  const [status, setStatus] = useState("");
  const [failure, setFailure] = useState("");
  const [progress, setProgress] = useState(null);
  const [running, setRunning] = useState(false);
  const sample = report || newPreview(settings);
  const dirty =
    report && JSON.stringify(report.settings) !== JSON.stringify(settings);
  function update(data, phase, item) {
    setProgress({ phase, number: item.number });
    setStatus(
      phases[phase] +
        " · " +
        item.file +
        " · " +
        (item.state === "waiting"
          ? "Retry in " + item.delay + " ms"
          : states[item.state]),
    );
    setReport(structuredClone(data));
  }
  function execute(repair = false) {
    run(async () => {
      setRunning(true);
      setFailure("");
      setStatus("Preparing the local Python function…");
      try {
        const worker = await prepareLab(api);
        await refresh(worker);
        const data = repair ? structuredClone(report) : newExperiment(settings);
        if (repair) await repairExperiment(data, api, update);
        else await runExperiment(data, api, update, wait);
        setReport(structuredClone(data));
        setStatus(repair ? "Repair finished" : "Experiment complete");
        if (!repair)
          requestAnimationFrame(() => {
            results.current?.scrollIntoView({
              block: "start",
              behavior: "instant",
            });
            results.current?.focus({ preventScroll: true });
          });
        try {
          sessionStorage.setItem(storageKey, JSON.stringify(data));
        } catch {
          setFailure(
            "Run complete. Download the results before reloading this tab.",
          );
        }
      } catch (error) {
        setFailure(error.message);
        setStatus("Experiment interrupted");
        await refresh();
      } finally {
        setRunning(false);
        setProgress(null);
      }
    }, "lab");
  }
  return (
    <div id="lab">
      <div className="wrap">
        <div className="lab-heading">
          <div>
            <small>
              <FlaskConical size={18} /> Guided experiment
            </small>
            <h2>Reliability lab</h2>
          </div>
          <p>
            What happens when a file arrives twice or a function fails? Run the
            same six deliveries twice and compare the outcomes.
          </p>
        </div>
        <div className="lab-shell">
          <fieldset className="lab-settings" disabled={busy}>
            <h3>Test conditions</h3>
            <label>
              Traffic scenario
              <select
                value={settings.scenario}
                onChange={(e) =>
                  setSettings({ ...settings, scenario: e.target.value })
                }
              >
                {Object.entries(scenarios).map(([key, scenario]) => (
                  <option key={key} value={key}>
                    {scenario.title}
                  </option>
                ))}
              </select>
            </label>
            <p>{scenarios[settings.scenario].description}</p>
            <label>
              Retry limit{" "}
              <strong className="float-right">{settings.retries}</strong>
              <input
                type="range"
                min="0"
                max="3"
                value={settings.retries}
                onChange={(e) =>
                  setSettings({ ...settings, retries: Number(e.target.value) })
                }
              />
            </label>
            <label className="lab-toggle">
              <input
                type="checkbox"
                checked={settings.dedup}
                onChange={(e) =>
                  setSettings({ ...settings, dedup: e.target.checked })
                }
              />
              Skip duplicate events
            </label>
            <button
              className="primary"
              disabled={!connected}
              onClick={() => execute()}
            >
              <Play />
              {running ? "Running…" : "Run experiment"}
            </button>
            <p className="lab-note">
              {dirty
                ? "Settings changed. Run again to update the results."
                : "No input required. Uses one local demo function. No AWS charges."}
            </p>
          </fieldset>
          <div className="lab-stage">
            <div className="lab-title">
              <h3>Delivery trace</h3>
              <span>Local demo</span>
            </div>
            <Pipeline running={running} />
            <div className="lab-status" role="status">
              {status ||
                (report
                  ? "Previous experiment"
                  : "Ready · Select Run experiment to begin")}
            </div>
            {failure && <p className="lab-failure">{failure}</p>}
            {progress && (
              <progress
                aria-label="Deliveries"
                value={
                  (progress.phase === "baseline" ? 0 : 6) + progress.number
                }
                max="12"
              />
            )}
            {!report ? (
              <div className="lab-preview">
                {sample.events.map((event) => (
                  <div key={event.number}>
                    <FileText size={22} />
                    {event.key}.txt
                  </div>
                ))}
              </div>
            ) : (
              <p className="lab-run">
                {scenarios[report.settings.scenario].title} · Retry limit{" "}
                {report.settings.retries} · Duplicate detection{" "}
                {report.settings.dedup ? "on" : "off"} ·{" "}
                {new Date(report.started).toLocaleString()}
              </p>
            )}
            <p className="lab-note">
              The baseline processes every delivery once. Your policy retries
              failures with increasing delays and can skip IDs that already
              succeeded.
            </p>
            {report && (
              <p className="lab-note">
                Select a delivery to inspect attempts. Faults use manual
                notifications with missing file sizes. Valid files use the demo
                upload endpoint.
              </p>
            )}
          </div>
          {report && (
            <div
              className="lab-results"
              ref={results}
              tabIndex={-1}
              aria-label="Experiment results"
            >
              <div>
                <h3>Event history</h3>
                <EventTable
                  key={report.id}
                  report={report}
                  inspect={(row) => inspect(report.worker, row)}
                  busy={busy}
                />
              </div>
              {report.complete && (
                <Findings
                  report={report}
                  busy={busy}
                  repair={() => execute(true)}
                  monitor={() => inspect(report.worker)}
                />
              )}
            </div>
          )}
        </div>
      </div>
      {report?.complete && <ExperimentReport report={report} />}
    </div>
  );
}

function newPreview(settings) {
  return {
    events: scenarios[settings.scenario].deliveries.map((key, number) => ({
      key,
      number,
    })),
  };
}
