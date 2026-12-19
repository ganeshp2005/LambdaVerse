import {
  ArrowUpRight,
  Boxes,
  ClipboardPaste,
  Database,
  FileCheck2,
  Files,
  ScanSearch,
  Timer,
} from "lucide-react";
import { metrics, size } from "./display";

function Trend({ values }) {
  if (values.length < 2) return null;
  const min = Math.min(...values, 0),
    max = Math.max(...values, 1);
  const points = values
    .map(
      (v, i) =>
        (i / (values.length - 1)) * 94 +
        "," +
        (31 - ((v - min) / (max - min)) * 27),
    )
    .join(" ");
  return (
    <svg aria-hidden="true" viewBox="0 0 95 35">
      <polygon
        points={"0,35 " + points + " 94,35"}
        fill="currentColor"
        opacity=".11"
      />
      <polyline
        points={points}
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function Overview({ jobs, navigate, paste, quality, disabled }) {
  const { completed, rate, bytes, p95 } = metrics(jobs);
  const recent = jobs.slice(0, 12).reverse();
  const counts = recent.map((j, i) => jobs.length - recent.length + i + 1);
  if (!jobs.length)
    return (
      <section aria-label="Quick actions" className="shortcuts">
        {[
          [
            Boxes,
            "Batch processing",
            "Queue up to 12 files",
            () => navigate("batch"),
          ],
          [
            ScanSearch,
            "Data quality",
            "Find missing values and outliers",
            quality,
          ],
          [
            ClipboardPaste,
            "Paste data",
            "Edit and run a file in the browser",
            paste,
          ],
        ].map(([Icon, title, label, action], i) => (
          <button
            key={title}
            disabled={disabled}
            onClick={action}
            className={"row card shortcut hue" + [0, 1, 2][i]}
          >
            <span>
              <Icon />
            </span>
            <div>
              <strong>{title}</strong>
              <small>{label}</small>
            </div>
            <ArrowUpRight />
          </button>
        ))}
      </section>
    );
  return (
    <section className="overview" aria-label="Saved job statistics">
      {[
        [Files, "Saved jobs", jobs.length, counts, "history"],
        [
          FileCheck2,
          "Success rate",
          rate,
          recent
            .filter((j) => j.state === "complete" || j.state === "failed")
            .map((j) => (j.state === "complete" ? 1 : 0)),
          "analytics",
        ],
        [
          Database,
          "Input volume",
          size(bytes),
          recent.map((j) => j.inputBytes),
          "analytics",
        ],
        [
          Timer,
          "P95 worker time",
          p95,
          completed
            .slice(0, 12)
            .map((j) => j.durationMs)
            .reverse(),
          "analytics",
        ],
      ].map(([Icon, label, value, series, destination], i) => (
        <button
          key={label}
          className={"card hue" + [0, 2, 1, 3][i]}
          onClick={() => navigate(destination)}
          title={label + " · Up to 12 recent jobs in the trend"}
        >
          <span className="row">
            <Icon />
            {label}
          </span>
          <div className="row spread">
            <strong>{value}</strong>
            <Trend values={series} />
          </div>
        </button>
      ))}
    </section>
  );
}

export function Recent({ jobs, open, busy }) {
  if (!jobs.length) return null;
  return (
    <div className="recent-runs">
      <span>Recent jobs</span>
      {jobs.slice(0, 3).map((job) => (
        <button
          key={job.id}
          title={job.name}
          disabled={busy}
          onClick={() => open(job.id)}
        >
          <i className={job.state} />
          <span>{job.name}</span>
          <ArrowUpRight />
        </button>
      ))}
    </div>
  );
}
