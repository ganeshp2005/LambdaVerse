import { useState, useEffect } from "react";
import {
  LineChart,
  Line,
  AreaChart,
  Area,
  BarChart,
  Bar,
  ResponsiveContainer,
  XAxis,
  Tooltip,
  YAxis,
} from "recharts";
import { motion, animate } from "framer-motion";
function Count({ v }) {
  const [value, set] = useState(v);
  useEffect(() => {
    if (!Number.isFinite(v)) return set(v);
    const a = animate(0, v, {
      duration: matchMedia("(prefers-reduced-motion: reduce)").matches
        ? 0
        : 0.55,
      onUpdate: (x) => set(+x.toFixed(2)),
    });
    return () => a.stop();
  }, [v]);
  return <strong>{value ?? "—"}</strong>;
}
function pretty(v) {
  return JSON.stringify(v, null, 2)
    .split(/("[\w-]+":)/g)
    .map((t, i) =>
      i % 2 ? (
        <span key={i} style={{ color: "#73dfc9" }}>
          {t}
        </span>
      ) : (
        t
      ),
    );
}
export default function Monitor({ stats, fn, show, logVersion }) {
  const [filter, setFilter] = useState(""),
    [clear, setClear] = useState(null),
    [copy, setCopy] = useState("");
  if (!fn || !stats)
    return (
      <p className="panel">
        {fn ? "Loading…" : "Select or create a function to see its executions."}
      </p>
    );
  const hidden = clear?.version === logVersion;
  const rows = hidden
      ? stats.rows.filter((row) => row.time > clear.time)
      : stats.rows,
    data = stats.metrics.map((r) => ({
      ...r,
      success:
        r.invocations != null && r.errors != null
          ? r.invocations - r.errors
          : null,
      at: new Date(r.time).toLocaleTimeString(),
    }));
  const sum = (k) =>
    data.some((r) => r[k] != null)
      ? data.reduce((t, r) => t + (r[k] || 0), 0)
      : null;
  const total = sum("invocations"),
    errors = sum("errors"),
    dur = data.filter((r) => r.duration != null);
  return (
    <>
      <div className="numbers">
        {Object.entries({
          Invocations: total,
          Successful: total != null && errors != null ? total - errors : null,
          Failed: errors,
          "Error rate (%)":
            total && errors != null ? (errors * 100) / total : null,
          "Mean duration (ms)": dur.length
            ? sum("duration") / dur.length
            : null,
          "Peak concurrency":
            sum("concurrency") != null
              ? Math.max(...data.map((d) => d.concurrency || 0))
              : null,
          Throttles: sum("throttles"),
          "Last execution": stats.rows.length
            ? new Date(stats.rows[0].time).toLocaleTimeString()
            : null,
        }).map(([k, v]) => (
          <div key={k}>
            {k}
            <Count v={v} />
          </div>
        ))}
      </div>
      {data.length ? (
        <div className="graphs">
          {[
            [
              LineChart,
              "Invocations",
              <Line dataKey="invocations" stroke="#2878d4" strokeWidth={3} />,
            ],
            [
              AreaChart,
              "Duration (ms)",
              <Area dataKey="duration" dot fill="#e1d4ff" stroke="#9875e8" />,
            ],
            [
              BarChart,
              "Success & errors",
              <>
                <Bar dataKey="success" fill="#25c2a0" />
                <Bar dataKey="errors" fill="#ff7849" />
              </>,
            ],
          ].map(([Chart, title, child]) => (
            <div key={title} className="panel">
              {title}
              <ResponsiveContainer width="100%" height={200}>
                <Chart data={data}>
                  <XAxis dataKey="at" hide />
                  <YAxis width={42} />
                  <Tooltip />
                  {child}
                </Chart>
              </ResponsiveContainer>
            </div>
          ))}
        </div>
      ) : (
        <p>No metrics in this time range.</p>
      )}
      <h3 className="mt-8">Execution console · {fn.name}</h3>
      <div className="actions">
        <input
          placeholder="Filter logs"
          aria-label="Filter logs"
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <button
          className="secondary"
          onClick={() => {
            setClear({ version: logVersion, time: Date.now() });
            setCopy("");
          }}
        >
          Clear console
        </button>
        {hidden && (
          <button className="secondary" onClick={() => setClear(null)}>
            Restore logs
          </button>
        )}
        <span role="status">{copy}</span>
      </div>
      {rows
        .filter((r) =>
          JSON.stringify(r).toLowerCase().includes(filter.toLowerCase()),
        )
        .map((r) => (
          <details key={r.id}>
            <summary style={{ color: r.ok ? "#087966" : "#c43822" }}>
              {r.ok ? "Success" : "Failed"} · {r.source} ·{" "}
              {new Date(r.time).toLocaleString()} · {r.duration} ms · {r.id}
            </summary>
            <pre>{pretty(r)}</pre>
            <div className="actions">
              <button
                className="secondary"
                disabled={r.output === "[omitted]"}
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(
                      JSON.stringify(r.output, null, 2),
                    );
                    setCopy("Copied");
                  } catch {
                    setCopy("Clipboard unavailable");
                  }
                }}
              >
                Copy output
              </button>
              <button className="secondary" onClick={() => show(r)}>
                View execution
              </button>
            </div>
          </details>
        ))}
      {!hidden && (
        <pre>
          {stats.logs
            .filter((l) => l.toLowerCase().includes(filter.toLowerCase()))
            .join("\n") || "No matching logs"}
        </pre>
      )}
    </>
  );
}
