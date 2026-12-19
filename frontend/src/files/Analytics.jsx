import { useState } from "react";
import {
  Files,
  Activity,
  Timer,
  Layers,
  ChartColumn,
  CheckCircle2,
  Table2,
  ArrowRight,
} from "lucide-react";
import { cloud } from "./client";
import { metrics, size, when, kind } from "./display";

function TimingChart({ jobs, open }) {
  const [metric, setMetric] = useState("worker");
  const all = metric === "total";
  const recent = jobs.slice(0, 12).reverse();
  const times = recent.map((j) =>
    all ? Math.max(0, j.finished - j.created) : j.durationMs,
  );
  const peak = Math.max(0.001, ...times);
  return (
    <article className="card timing">
      <div className="row spread wrap">
        <h2>
          <Activity />
          Processing time
        </h2>
        <div className="toggle">
          <button aria-pressed={!all} onClick={() => setMetric("worker")}>
            Worker
          </button>
          <button aria-pressed={all} onClick={() => setMetric("total")}>
            Total
          </button>
        </div>
      </div>
      {recent.length ? (
        <div className="plot">
          {recent.map((job, i) => (
            <button
              key={job.id}
              title={
                job.name + " · " + when(job.created) + " · " + times[i] + " ms"
              }
              onClick={() => open(job.id)}
              aria-label={"Open " + job.name + " · " + times[i] + " ms"}
            >
              <i style={{ height: (100 * times[i]) / peak + "%" }}>
                <b>{Number(times[i].toPrecision(3))}</b>
              </i>
              <span>{i + 1}</span>
            </button>
          ))}
        </div>
      ) : (
        <div className="no-jobs">
          Complete a job to see its processing time.
        </div>
      )}
      <p className="tiny">
        {all
          ? "From upload acceptance to completion"
          : "Time inside the worker"}{" "}
        in milliseconds. Select a bar to inspect one of the last 12 successful
        runs, oldest first.
      </p>
    </article>
  );
}

export default function Analytics({ jobs, open, start }) {
  const [format, setFormat] = useState("");
  const rows = jobs.filter((j) => !format || kind(j.name) === format);
  const { completed, pending, failed, rate, p95, bytes } = metrics(rows);
  const count = rows.length;
  const csv = completed.filter((j) => kind(j.name) === "csv");
  const stats = (list, key) => list.reduce((sum, j) => sum + j.stats[key], 0);
  return (
    <>
      <div className="row spread wrap top-actions">
        <div className="toggle">
          {["", "csv", "json", "txt"].map((s) => (
            <button
              key={s}
              aria-pressed={format === s}
              onClick={() => setFormat(s)}
            >
              {s.toUpperCase() || "All files"}
            </button>
          ))}
        </div>
        <span className="tiny">
          {cloud ? "Latest 25 jobs on AWS" : "All saved local jobs"} · {count}{" "}
          shown
        </span>
      </div>
      <div className="kpis">
        {[
          [Files, "Uploads", count],
          [Layers, "Input volume", size(bytes)],
          [CheckCircle2, "Success rate", rate],
          [Timer, "P95 worker time", p95],
        ].map(([Icon, title, value], i) => (
          <div key={title} className={"card metric hue" + i}>
            <Icon />
            <span>{title}</span>
            <strong>{value}</strong>
          </div>
        ))}
      </div>
      <div className="chart-grid">
        <TimingChart jobs={completed} open={open} />
        <article className="card balance">
          <h2>
            <ChartColumn />
            Job status
          </h2>
          <div
            className="donut"
            style={{
              background: count
                ? "conic-gradient(#0abb92 0 " +
                  (100 * completed.length) / count +
                  "%, #f46d64 0 " +
                  (100 * (count - pending)) / count +
                  "%, #ffb645 0)"
                : "#e9eff7",
            }}
          >
            <div>
              <strong>{count}</strong>Jobs
            </div>
          </div>
          {[
            [completed.length, "Completed"],
            [failed, "Failed"],
            [pending, "Pending"],
          ].map(([n, label]) => (
            <div className="key row" key={label}>
              <i />
              {label}
              <b>{n}</b>
            </div>
          ))}
        </article>
      </div>
      {!count && (
        <button className="link" onClick={start}>
          Go to the workspace to run a file
          <ArrowRight />
        </button>
      )}
      {csv.length > 0 && (
        <article className="card evaluation">
          <h2>
            <Table2 />
            CSV cleaning results
          </h2>
          <p className="tiny">
            Totals for successful runs, grouped by the duplicate removal
            setting.
          </p>
          <div className="table-scroll">
            <table>
              <thead>
                <tr>
                  {[
                    "Deduplication",
                    "Runs",
                    "Rows kept",
                    "Duplicates removed",
                    "Blank rows removed",
                    "Fields trimmed",
                  ].map((h) => (
                    <th key={h}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {[true, false].map((enabled) => {
                  const list = csv.filter((j) => j.deduplicate === enabled);
                  return (
                    <tr key={String(enabled)}>
                      <td>{enabled ? "On" : "Off"}</td>
                      <td>{list.length}</td>
                      {[
                        "Rows kept",
                        "Duplicates removed",
                        "Blank rows removed",
                        "Fields trimmed",
                      ].map((key) => (
                        <td key={key}>
                          {list.length ? stats(list, key) : "—"}
                        </td>
                      ))}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </article>
      )}
      <p className="tiny">
        Success rate uses completed and failed jobs. P95 is the 95th percentile
        of successful worker times. Deleting a job removes it from these
        figures.
      </p>
    </>
  );
}
