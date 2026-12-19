import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertCircle,
  ArrowRight,
  ChartColumn,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  FileDown,
  Filter,
  ScanSearch,
  Search,
  Settings2,
  Table2,
  LoaderCircle,
  X,
  ClipboardCheck,
} from "lucide-react";
import { request, saveAs } from "./client";
import { when, kind } from "./display";
import { dataset, profile, inspectRows, asCsv } from "./quality.js";

const number = (n) =>
  n.toLocaleString(undefined, { maximumSignificantDigits: 6 });
const PAGE_SIZE = 12;
function Distribution({ field, result, label }) {
  const [picked, pick] = useState(null);
  const bins = useMemo(() => {
    if (!field.count) return [];
    const width = field.max - field.min;
    const n = width === 0 ? 1 : Math.min(20, field.count);
    const bins = Array.from({ length: n }, (_, i) => ({
      from: field.min + (i * width) / n,
      to: field.min + ((i + 1) * width) / n,
      good: 0,
      bad: 0,
    }));
    field.values.forEach((v, i) => {
      if (v === null) return;
      const index =
        width === 0
          ? 0
          : Math.min(n - 1, Math.floor(((v - field.min) / width) * n));
      bins[index][
        result.all[i].reasons.length && !result.all[i].approved ? "bad" : "good"
      ]++;
    });
    return bins;
  }, [field, result]);
  const peak = Math.max(1, ...bins.map((b) => b.good + b.bad));
  const selected = bins[picked];
  return (
    <div className="distribution">
      <div className="row spread wrap">
        <h3>
          <ChartColumn />
          {label} distribution
        </h3>
        <div className="legend row">
          <span>Accepted</span>
          <span>Review</span>
        </div>
      </div>
      {field.count ? (
        <>
          <p className="tiny" aria-live="polite">
            {selected
              ? number(selected.from) +
                " to " +
                number(selected.to) +
                " · " +
                selected.good +
                " accepted · " +
                selected.bad +
                " for review"
              : field.count +
                " numeric values · Select a bar to see its counts"}
          </p>
          <div className="bins">
            {bins.map((bin, i) => (
              <button
                aria-label={
                  number(bin.from) +
                  " to " +
                  number(bin.to) +
                  ", " +
                  (bin.good + bin.bad) +
                  " records"
                }
                key={i}
                aria-pressed={picked === i}
                onClick={() => pick(picked === i ? null : i)}
              >
                {bin.good + bin.bad > 0 && <b>{bin.good + bin.bad}</b>}
                <i style={{ height: (bin.bad / peak) * 78 + "%" }} />
                <i style={{ height: (bin.good / peak) * 78 + "%" }} />
              </button>
            ))}
          </div>
          <div className="row spread tiny">
            <span>{number(field.min)}</span>
            <span>{number(field.max)}</span>
          </div>
        </>
      ) : (
        <p className="note">
          Choose a column containing numbers to see the distribution.
        </p>
      )}
    </div>
  );
}

function RecordDialog({ record, header, close, decide }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      onClose={close}
      aria-label="Record details"
      className="record-dialog"
    >
      <div className="row spread">
        <h2>
          <ClipboardCheck />
          Record {record.index + 1}
        </h2>
        <button aria-label="Close record" onClick={close}>
          <X />
        </button>
      </div>
      {record.reasons.length > 0 ? (
        <p>{record.reasons.join(" · ")}</p>
      ) : (
        <p>All active checks passed.</p>
      )}
      <dl>
        {header.map((label, i) => (
          <div key={i}>
            <dt>{label}</dt>
            <dd>{record.row[i] || <em>Missing</em>}</dd>
          </div>
        ))}
      </dl>
      {record.reasons.length > 0 && (
        <>
          <small>
            Accepting a record includes it unchanged in the accepted CSV. The
            report keeps the original flags. Decisions reset when you change
            rules, switch files or leave this page.
          </small>
          <button
            className="primary"
            onClick={() => {
              decide(record.index);
              close();
            }}
          >
            {record.approved ? "Undo approval" : "Accept this record"}
          </button>
        </>
      )}
    </dialog>
  );
}

function ReviewTable({ data, result, decide }) {
  const [record, show] = useState(null);
  const [filter, setFilter] = useState("all"),
    [query, setQuery] = useState(""),
    [page, goto] = useState(0);
  const term = query.toLowerCase().trim();
  const rows = useMemo(
    () =>
      term
        ? result[filter].filter(
            (e) =>
              e.row.some((v) => v.toLowerCase().includes(term)) ||
              e.reasons.join(" ").toLowerCase().includes(term),
          )
        : result[filter],
    [term, result, filter],
  );
  const pages = Math.ceil(rows.length / PAGE_SIZE);
  const active = Math.max(0, Math.min(page, pages - 1));
  return (
    <article className="card review">
      <div className="row spread wrap section-heading">
        <h2>
          <Table2 />
          Record explorer
        </h2>
        <div className="row wrap">
          <label className="row search">
            <Search />
            <input
              type="search"
              aria-label="Search records"
              placeholder="Search records"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                goto(0);
              }}
            />
          </label>
          <div className="toggle">
            {[
              ["all", "All rows"],
              ["passed", "Accepted"],
              ["flagged", "Review"],
            ].map(([key, label]) => (
              <button
                key={key}
                aria-pressed={filter === key}
                onClick={() => {
                  setFilter(key);
                  goto(0);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="table-scroll" tabIndex={0}>
        <table aria-label="Quality results">
          <thead>
            <tr>
              <th>Row</th>
              <th>Check result</th>
              {data.header.map((name) => (
                <th key={name}>{name}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows
              .slice(active * PAGE_SIZE, (active + 1) * PAGE_SIZE)
              .map(({ index, row, reasons, approved }) => (
                <tr
                  key={index}
                  className={reasons.length && !approved ? "flagged" : ""}
                >
                  <td>{index + 1}</td>
                  <td>
                    <button
                      className="inspect-record"
                      aria-label={"Inspect record " + (index + 1)}
                      onClick={() => show(index)}
                    >
                      {reasons.length && !approved ? (
                        <span className="why">
                          <AlertCircle />
                          {reasons.join(" · ")}
                        </span>
                      ) : (
                        <span className="passed">
                          <CheckCircle2 />
                          {approved ? "Approved" : "Accepted"}
                        </span>
                      )}
                      <ChevronRight />
                    </button>
                  </td>
                  {row.map((value, i) => (
                    <td key={i}>{value || <em>Missing</em>}</td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {!rows.length && <p className="no-jobs">No records match this view.</p>}
      {record !== null && (
        <RecordDialog
          record={result.all[record]}
          header={data.header}
          decide={decide}
          close={() => show(null)}
        />
      )}
      <div className="row spread pagination">
        <span className="tiny">{rows.length.toLocaleString()} records</span>
        <div className="row">
          <button
            className="quiet"
            aria-label="Previous page"
            disabled={!active}
            onClick={() => goto(active - 1)}
          >
            <ChevronLeft />
          </button>
          <span>
            {active + 1} / {pages || 1}
          </span>
          <button
            className="quiet"
            aria-label="Next page"
            disabled={active + 1 >= pages}
            onClick={() => goto(active + 1)}
          >
            <ChevronRight />
          </button>
        </div>
      </div>
    </article>
  );
}

function Audit({ data, job }) {
  const [approvals, setApprovals] = useState(() => new Set());
  function decide(index) {
    const next = new Set(approvals);
    if (next.has(index)) next.delete(index);
    else next.add(index);
    setApprovals(next);
  }
  const [column, setColumn] = useState(data.defaultIndex);
  const [required, setRequired] = useState(true),
    [unusual, setUnusual] = useState(true);
  const [min, setMin] = useState(""),
    [max, setMax] = useState("");
  const field = useMemo(() => profile(data, column), [data, column]);
  const invalid =
    (min !== "" && !Number.isFinite(+min)) ||
    (max !== "" && !Number.isFinite(+max)) ||
    (min !== "" && max !== "" && +min > +max);
  const result = useMemo(
    () =>
      inspectRows(
        data,
        field,
        {
          column,
          required,
          unusual,
          min: invalid ? "" : min,
          max: invalid ? "" : max,
        },
        approvals,
      ),
    [data, field, column, required, unusual, min, max, invalid, approvals],
  );
  const count = data.rows.length,
    percent = count
      ? Math.round((result.passed.length * 1000) / count) / 10
      : 0;
  const label = data.header[column];
  const base = job.name.replace(/\.csv$/i, "");
  function exportIssues() {
    const details = {
      source: job.name,
      jobId: job.id,
      records: count,
      accepted: result.passed.length,
      flagged: result.flagged.length,
      rules: {
        required,
        column: label,
        min: min === "" ? null : Number(min),
        max: max === "" ? null : Number(max),
        outlierFences: unusual ? field.range : null,
      },
      columns: data.header,
      approved: approvals.size,
      issues: result.all
        .filter((r) => r.reasons.length)
        .map(({ index, row, reasons, approved }) => ({
          record: index + 1,
          reasons,
          approved,
          values: row,
        })),
    };
    saveAs(
      base + "-review.json",
      new Blob([JSON.stringify(details, null, 2)], {
        type: "application/json",
      }),
    );
  }
  return (
    <>
      <div className="quality-grid">
        <article
          className="card rules"
          onChangeCapture={() => {
            if (approvals.size) setApprovals(new Set());
          }}
        >
          <h2>
            <Settings2 />
            Validation rules
          </h2>
          <label>
            Analysis column
            <select
              value={column}
              onChange={(e) => {
                setColumn(+e.target.value);
                setMin("");
                setMax("");
              }}
            >
              {data.header.map((name, i) => (
                <option key={i} value={i}>
                  {name}
                </option>
              ))}
            </select>
          </label>
          <label className="check">
            Require all fields
            <input
              type="checkbox"
              checked={required}
              onChange={(e) => setRequired(e.target.checked)}
            />
          </label>
          <label className="check">
            Flag statistical outliers
            <input
              type="checkbox"
              checked={unusual}
              onChange={(e) => setUnusual(e.target.checked)}
              disabled={!field.range}
            />
          </label>
          <p className="tiny">
            {field.range
              ? unusual
                ? "Outside " +
                  number(field.range[0]) +
                  " to " +
                  number(field.range[1]) +
                  " · 1.5 × IQR"
                : "Outlier check off"
              : "Needs at least four numeric values."}
          </p>
          <div className="row range">
            <label>
              Minimum
              <input
                type="number"
                step="any"
                placeholder="No limit"
                value={min}
                onChange={(e) => setMin(e.target.value)}
              />
            </label>
            <label>
              Maximum
              <input
                type="number"
                step="any"
                placeholder="No limit"
                value={max}
                onChange={(e) => setMax(e.target.value)}
              />
            </label>
          </div>
          {invalid ? (
            <p role="alert" className="tiny failed">
              Limits are inactive. Enter a valid range to export.
            </p>
          ) : (
            <p className="tiny">
              Setting a limit requires a number in this column.
            </p>
          )}
        </article>
        <article className="card quality-summary">
          <div className="quality-totals">
            <div
              className="quality-ring"
              style={{ "--portion": percent + "%" }}
            >
              <b>{count ? percent + "%" : "—"}</b>
            </div>
            <div>
              <strong>{count.toLocaleString()}</strong>
              <span>Rows checked</span>
            </div>
            <div>
              <strong>{result.passed.length.toLocaleString()}</strong>
              <span>Accepted</span>
            </div>
            <div>
              <strong>{result.flagged.length.toLocaleString()}</strong>
              <span>For review</span>
            </div>
          </div>
          <Distribution
            key={column}
            field={field}
            result={result}
            label={label}
          />
        </article>
      </div>
      <div className="row spread wrap quality-actions">
        <p className="tiny">
          {approvals.size
            ? "Manual approvals · " +
              approvals.size +
              " · Export before leaving or changing rules."
            : "Select a check result to inspect a record. Exports use all rows."}
        </p>
        <div className="row wrap">
          <button className="border" disabled={invalid} onClick={exportIssues}>
            <FileDown />
            Review report
          </button>
          <button
            className="primary"
            disabled={invalid || !result.passed.length}
            onClick={() =>
              saveAs(
                base + "-accepted.csv",
                new Blob([asCsv(data.header, result.passed)], {
                  type: "text/csv;charset=utf-8",
                }),
              )
            }
          >
            <Download />
            Accepted CSV
          </button>
        </div>
      </div>
      <ReviewTable data={data} result={result} decide={decide} />
      <details>
        <summary>How these checks work</summary>
        <p>
          The browser reads the full processed CSV. Row 1 is the first record
          below the header. Required fields apply across all columns. Numeric
          limits are inclusive. The outlier check uses linearly interpolated
          quartiles and flags values more than 1.5 interquartile ranges beyond
          either quartile. It ignores nonnumeric cells. A flagged row may be
          valid, so check the review report before discarding it.
        </p>
      </details>
    </>
  );
}

function LoadAudit({ job }) {
  const [data, setData] = useState(null),
    [error, setError] = useState(""),
    [version, retry] = useState(0);
  useEffect(() => {
    let ignore = false;
    setError("");
    request("/jobs/" + job.id + "/file")
      .then((blob) => blob.text())
      .then((text) => {
        if (!ignore) setData(dataset(text));
      })
      .catch((e) => {
        if (!ignore) setError(e.message);
      });
    return () => {
      ignore = true;
    };
  }, [job.id, version]);
  if (error)
    return (
      <div className="problem row spread" role="alert">
        {error}
        <button className="link" onClick={() => retry(version + 1)}>
          Retry
        </button>
      </div>
    );
  if (!data)
    return (
      <p role="status" className="row">
        <LoaderCircle className="spin" />
        Reading the processed CSV…
      </p>
    );
  return <Audit data={data} job={job} />;
}

export function Quality({
  jobs,
  target,
  select,
  demo,
  disabled,
  status,
  refresh,
}) {
  const targetJob = jobs.find((j) => j.id === target);
  if (targetJob && targetJob.state !== "complete") {
    const failed = targetJob.state === "failed";
    return (
      <article className="card getting-started">
        {failed ? <AlertCircle /> : <LoaderCircle className="spin" />}
        <h2>
          {failed
            ? "File could not be processed"
            : "Processing " + targetJob.name}
        </h2>
        <p role="status">
          {targetJob.error ||
            status ||
            "Quality checks will start when the cleaned CSV is ready."}
        </p>
        <button
          className="border"
          disabled={disabled}
          onClick={failed ? () => select(null) : refresh}
        >
          {failed ? "Back to data quality" : "Check status"}
        </button>
      </article>
    );
  }
  const choices = jobs.filter(
    (j) => j.state === "complete" && kind(j.name) === "csv",
  );
  const job = choices.find((j) => j.id === target) || choices[0];
  return (
    <>
      <div className="row spread wrap quality-picker">
        {job ? (
          <label className="row">
            <Filter />
            Source
            <select
              aria-label="Source CSV"
              value={job.id}
              onChange={(e) => select(e.target.value)}
            >
              {choices.map((j) => (
                <option key={j.id} value={j.id}>
                  {j.name} · {when(j.created)}
                </option>
              ))}
            </select>
          </label>
        ) : (
          <p>No processed CSV selected.</p>
        )}
        <button disabled={disabled} className="outline" onClick={demo}>
          Run orders example <ArrowRight />
        </button>
      </div>
      {job ? (
        <LoadAudit key={job.id} job={job} />
      ) : (
        <article className="card getting-started">
          <ScanSearch />
          <h2>Which records need review?</h2>
          <p>
            Process a CSV in the workspace or try the orders example. Check for
            missing data, set limits and export the records that pass.
          </p>
        </article>
      )}
    </>
  );
}
