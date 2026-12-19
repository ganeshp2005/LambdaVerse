import { useState } from "react";
import { Columns2, CheckCircle2, FileInput } from "lucide-react";
import { kind, size } from "./display";

import { rowsOf } from "./quality.js";

// Annotate only when every input row can be reconciled with the server output.
function changes(rows, job) {
  if (job.truncated) return null;
  const output = rowsOf(job.after, false).map((row) => JSON.stringify(row));
  const kept = new Set();
  let cursor = 0;
  const marks = [];
  for (const row of rows) {
    const clean = row.map((field) => field.trim());
    const key = JSON.stringify(clean);
    if (!clean.some(Boolean)) marks.push("Removed");
    else if (job.deduplicate && kept.has(key)) marks.push("Duplicate");
    else {
      if (key !== output[cursor]) return null;
      if (cursor > 0) kept.add(key);
      marks.push(
        cursor === 0
          ? "Change"
          : key === JSON.stringify(row)
            ? "Kept"
            : "Trimmed",
      );
      cursor++;
    }
  }
  return cursor === output.length ? marks : null;
}

function Sheet({ text, original, job }) {
  const rows = rowsOf(text, original);
  const marks = original ? changes(rows, job) : null;
  const cols = rows.find((row) => row.some((v) => v.trim()))?.length || 1;
  const first = rows.findIndex((row) => row.some((v) => v.trim()));
  return (
    <div className="table-scroll" tabIndex={0}>
      <table aria-label={original ? "Original CSV" : "Processed CSV"}>
        <tbody>
          {rows.map((row, y) => {
            const Cell = y === first ? "th" : "td";
            return (
              <tr key={y} data-change={marks?.[y]}>
                <td className="index">{y + 1}</td>
                {row.some((v) => v.trim()) ? (
                  row.map((value, x) => <Cell key={x}>{value}</Cell>)
                ) : (
                  <td colSpan={cols}>
                    <em>Blank row</em>
                  </td>
                )}
                {marks && <Cell className="change">{marks[y]}</Cell>}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

export function Compare({ job }) {
  const [part, select] = useState("both");
  const isCsv = kind(job.name) === "csv";
  return (
    <>
      <div className="row spread wrap preview-title">
        <h4>File preview</h4>
        <div className="toggle">
          {Object.entries({
            both: "Compare",
            before: "Original",
            after: "Processed",
          }).map(([k, label]) => (
            <button key={k} aria-pressed={part === k} onClick={() => select(k)}>
              {k === "both" && <Columns2 />}
              {label}
            </button>
          ))}
        </div>
      </div>
      <div className={"previews " + part}>
        {(part === "both" ? ["before", "after"] : [part]).map((k) => (
          <div className={"preview " + k} key={k}>
            <div className="row spread">
              <b className="row">
                {k === "after" ? (
                  <>
                    <CheckCircle2 />
                    Processed
                  </>
                ) : (
                  <>
                    <FileInput />
                    Original
                  </>
                )}
              </b>
              <span>
                {size(k === "after" ? job.outputBytes : job.inputBytes)}
              </span>
            </div>
            {isCsv && part === "both" ? (
              <Sheet text={job[k]} original={k === "before"} job={job} />
            ) : (
              <pre aria-label="File preview" tabIndex={0}>
                {job[k]}
              </pre>
            )}
          </div>
        ))}
      </div>
      {job.truncated && (
        <p className="tiny">
          Previews are limited to 900 characters and may end mid-record.
          Download the file for the complete output.
        </p>
      )}
    </>
  );
}
