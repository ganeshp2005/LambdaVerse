import { evidence, scenarios } from "../services/experiment";

const outcomes = {
  success: "Processed",
  failed: "Failed",
  recovered: "Recovered",
  skipped: "Skipped",
};

export default function ExperimentReport({ report }) {
  const {
    id,
    started,
    settings,
    summary,
    total,
    unresolved,
    events,
    baseline,
    policy,
    repairs,
  } = evidence(report);
  const delta = summary.policy.calls - summary.baseline.calls;
  const scenario = scenarios[settings.scenario];
  const repaired = summary.afterRepair.unique - summary.policy.unique;
  return (
    <article className="lab-print">
      <div className="report-brand">
        <b>λ &nbsp;LambdaVerse</b>
        <span>ENGINEERING REPORT &nbsp; / &nbsp; LOCAL DEMO</span>
      </div>
      <h1>Reliable event delivery</h1>
      <p>
        Does retrying failed events and filtering duplicate IDs improve file
        processing without excessive extra invocations?
      </p>
      <div className="report-metrics">
        {[
          ["Baseline", summary.baseline],
          ["Test policy", summary.policy],
          ...(repairs.length ? [["After repair", summary.afterRepair]] : []),
        ].map(([label, stats]) => (
          <div key={label}>
            <span>{label}</span>
            <strong>
              {stats.unique} / {total}
            </strong>
            unique files processed
          </div>
        ))}
      </div>
      <h2>01 &nbsp; Method</h2>
      <p>
        <b>{scenario.title}.</b> {scenario.description} Both runs used the same
        ordered batch. The baseline tried each delivery once. The test policy
        allowed {settings.retries}{" "}
        {settings.retries === 1 ? "retry" : "retries"} per delivery
        {settings.retries > 0
          ? " with delays starting at 250 ms and doubling on each retry"
          : ""}
        . Duplicate detection was {settings.dedup ? "on" : "off"}.
      </p>
      <p>
        The Python handler processed local S3 upload events. Faults were manual
        test events with missing file sizes. Temporary faults cleared on retry.
        Persistent faults required a corrected upload.
      </p>
      <h2>02 &nbsp; Delivery log</h2>
      <table>
        <thead>
          <tr>
            <th>File</th>
            <th>Condition</th>
            <th>Baseline</th>
            <th>Test policy</th>
            <th>Attempts¹</th>
            <th>Repair</th>
          </tr>
        </thead>
        <tbody>
          {events.map((event, i) => (
            <tr key={i}>
              <td>{event.file}</td>
              <td>
                {event.duplicate
                  ? "Repeat"
                  : event.fault === "none"
                    ? "Valid"
                    : event.fault === "persistent"
                      ? "Persistent"
                      : "Temporary"}
              </td>
              <td>{outcomes[baseline[i].state]}</td>
              <td>{outcomes[policy[i].state]}</td>
              <td>{policy[i].attempts.length}</td>
              <td>
                {outcomes[
                  repairs.filter((r) => r.number === event.number).at(-1)?.state
                ] || "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="report-note">
        ¹ Test policy only. Skipped duplicates never reached the handler. Repair
        requests are separate.
      </p>
      <h2>03 &nbsp; Results</h2>
      <table>
        <thead>
          <tr>
            <th>Run</th>
            <th>Invocations</th>
            <th>Failures</th>
            <th>Retries</th>
            <th>Duplicate outputs</th>
            <th>P95 (ms)</th>
          </tr>
        </thead>
        <tbody>
          {[
            ["Baseline", summary.baseline],
            ["Test policy", summary.policy],
          ].map(([label, r]) => (
            <tr key={label}>
              <td>{label}</td>
              <td>{r.calls}</td>
              <td>{r.errors}</td>
              <td>{r.retries}</td>
              <td>{r.duplicates}</td>
              <td>{r.p95}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="report-note">
        P95 uses the nearest rank across local handler attempts. Small batches
        make it sensitive to a single slow call. These times exclude retry
        delays and network travel.
      </p>
      <div className="report-outcome">
        <b>Conclusion</b>
        <p>
          The policy processed {summary.policy.unique} unique files versus{" "}
          {summary.baseline.unique} at baseline, with{" "}
          {delta === 0
            ? "the same number of invocations"
            : Math.abs(delta) +
              (delta > 0 ? " more" : " fewer") +
              " invocations"}
          .{" "}
          {repairs.length > 0 &&
            "Repair recovered " +
              repaired +
              " additional " +
              (repaired === 1 ? "file. " : "files. ")}
          {unresolved.length
            ? "Still unresolved · " + unresolved.join(", ")
            : "No unresolved files remained."}
        </p>
      </div>
      <footer>
        Run {id} &nbsp; · &nbsp; {new Date(started).toISOString()}
      </footer>
    </article>
  );
}
