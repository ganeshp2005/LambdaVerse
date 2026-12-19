import {
  useEffect,
  useLayoutEffect,
  useState,
  useRef,
  lazy,
  Suspense,
} from "react";
import { RefreshCw, Play, RotateCcw } from "lucide-react";
import ExecutionOutput from "./components/ExecutionOutput";
import { Icon } from "./illustrations/Cloud";
import { aws, api } from "./services/api";
import Hero from "./components/Hero";
import ReliabilityLab from "./sections/ReliabilityLab";
import Workspace from "./sections/Workspace";
const MapView = lazy(() => import("./diagrams/MapView")),
  Monitor = lazy(() => import("./sections/Monitor"));
const sources = {
  s3: "Amazon S3",
  api: "API Gateway",
  schedule: "EventBridge",
};
function Heading({ step, title, children }) {
  return (
    <div className="heading">
      <div>
        <small>
          0{step} <i />{" "}
          {
            ["Workspace", "Event sources", "Visual explorer", "Observability"][
              step - 1
            ]
          }
        </small>
        <h2>{title}</h2>
      </div>
      {children}
    </div>
  );
}
export default function App() {
  const [list, setList] = useState([]),
    [version, setVersion] = useState(0),
    [logVersion, setLogVersion] = useState(0),
    [fn, setFunction] = useState(null),
    [operation, setOperation] = useState(null),
    [error, setError] = useState(""),
    [code, setCode] = useState(),
    [stage, setStage] = useState(""),
    [source, setSource] = useState("s3"),
    [body, setBody] = useState('{"name": "LambdaVerse"}'),
    [rate, setRate] = useState("rate(5 minutes)"),
    [file, setFile] = useState(),
    [event, setEvent] = useState(null),
    [result, setResult] = useState(null),
    [hours, setHours] = useState(1),
    [stats, setStats] = useState(null),
    [message, setMessage] = useState("");
  const busy = !!operation;
  const path = "/functions/" + fn?.name,
    active = fn?.status === "Active" || (fn?.status === "Draft" && !!fn.live),
    enabled = fn?.triggers[source]?.enabled,
    seen = useRef(null),
    execution = useRef(null),
    restore = useRef(false),
    pending = useRef(null);
  const sampleAvailable =
    !aws &&
    active &&
    fn.live.template === "s3_handler" &&
    fn.triggers.s3?.enabled;
  async function run(work, scope = "workspace") {
    if (busy) return;
    setOperation(scope);
    setError("");
    setStage("");
    try {
      await work();
    } catch (e) {
      setError(e.message);
      setStage("");
      if (!pending.current) setEvent((prev) => (prev?.pending ? null : prev));
    } finally {
      setOperation(null);
    }
  }
  async function refresh() {
    const functions = await api("/functions");
    setList(functions);
    return functions;
  }
  async function refreshLab(worker) {
    await refresh();
    if (worker?.name === fn?.name) setFunction(worker);
  }
  function inspectLab(name, row) {
    run(async () => {
      const worker = await api("/functions/" + name);
      select(worker);
      setSource("s3");
      if (row) show(row);
      else
        requestAnimationFrame(() =>
          document
            .getElementById("monitoring")
            ?.scrollIntoView({ behavior: "instant" }),
        );
    });
  }
  function init() {
    run(async () => {
      setCode(null);
      const h = await api("/health");
      if (h.mode !== (aws ? "AWS" : "Demo"))
        throw Error("Backend mode mismatch");
      const functions = await refresh();
      const last = sessionStorage.getItem(h.mode + "Selection");
      const selected = functions.find((c) => c.name === last);
      if (selected) select(selected);
      else if (
        !aws &&
        functions.length === 1 &&
        ["#architecture", "#events"].includes(location.hash)
      )
        select(functions[0]);
      setCode(h.templates);
    });
  }
  function select(c) {
    sessionStorage.setItem((aws ? "AWS" : "Demo") + "Selection", c?.name || "");
    setVersion((v) => v + 1);
    setFile(null);
    setFunction(c);
    setRate(c?.triggers.schedule?.rate || "rate(5 minutes)");
    setStage("");
    setResult(null);
    setEvent(null);
    setStats(null);
    seen.current = null;
    restore.current = !!c;
    pending.current = null;
    setMessage("");
    setError("");
  }
  function show(row, focus = true) {
    restore.current = false;
    setResult(row);
    setEvent({ ...row, focus });
  }
  useLayoutEffect(() => {
    if (!event?.focus) return;
    const frame = requestAnimationFrame(() => {
      execution.current?.scrollIntoView({
        behavior: "instant",
        block: "start",
      });
      execution.current?.focus({ preventScroll: true });
    });
    return () => cancelAnimationFrame(frame);
  }, [event]);
  useEffect(() => {
    if (!code || !["#architecture", "#events", "#lab"].includes(location.hash))
      return;
    const target = document.getElementById(location.hash.slice(1));
    target?.scrollIntoView({ behavior: "instant" });
  }, [code]);
  const current = useRef();
  current.current = fn?.name + ":" + hours;
  async function monitor() {
    const n = fn?.name;
    if (!n) return;
    const q = "?id=" + n + "&hours=" + hours;
    const logs = await api("/logs" + q);
    const metrics = await api("/metrics" + q);
    if (current.current !== n + ":" + hours) return;
    setStats({ ...logs, metrics, updated: new Date().toLocaleTimeString() });
    const newest = logs.rows.find((r) => r.source === "schedule");
    const match =
      pending.current &&
      logs.rows.find(
        (r) =>
          (r.objectKey ?? r.input?.Records?.[0]?.s3?.object?.key) ===
          pending.current,
      );
    if (match) {
      show(match, false);
      pending.current = null;
      setMessage("S3 execution received");
    } else if (
      newest &&
      !pending.current &&
      seen.current !== null &&
      newest.id !== seen.current
    )
      show(newest, false);
    else if (restore.current && logs.rows.length) {
      restore.current = false;
      setResult(logs.rows[0]);
    }
    seen.current = newest?.id || "";
  }
  useEffect(init, []);
  useEffect(() => {
    if (!fn) return;
    // The manager has a single reserved slot. Avoid overlapping deploy and log reads.
    if (busy) return;
    monitor().catch((e) => setError(e.message));
    const timer = setInterval(
      () => {
        if (
          !document.hidden &&
          (pending.current || fn.triggers.schedule?.enabled)
        )
          monitor().catch((e) => setError(e.message));
      },
      aws ? 15000 : 4000,
    );
    return () => clearInterval(timer);
  }, [fn, hours, busy, logVersion]);
  async function save(form) {
    const c = await api(fn ? path : "/functions", fn ? "PUT" : "POST", form);
    select(c);
    await refresh();
  }
  async function deploy(form) {
    setStage("Preparing function");
    let c = fn;
    if (fn.status !== "Pending") {
      c = await api(path, "PUT", form);
      setFunction(c);
      setStage("Packaging code and uploading deployment package");
      c = await api(path + "/deploy", "POST", {});
      setFunction(c);
      setStage("Configuring Lambda");
    }
    for (let i = 0; c.status === "Pending" && i < 35; i++) {
      setStage("Waiting for AWS confirmation");
      await new Promise((r) => setTimeout(r, 2200));
      c = await api(path);
      setFunction(c);
    }
    if (!aws) await new Promise((r) => setTimeout(r, 900));
    await refresh();
    if (c.status !== "Active")
      throw Error(c.reason || "Still pending. Check deployment again.");
    setStage(aws ? "Deployment completed" : "Demo deployment completed");
  }
  async function toggle() {
    const v = await api(
      source === "schedule" ? "/schedules" : path + "/triggers",
      "POST",
      { type: source, id: fn.name, enabled: !enabled, rate },
    );
    setFunction(v);
    await refresh();
  }
  async function startExample() {
    const template = {
      api: "api_handler",
      s3: "s3_handler",
      schedule: "scheduled_handler",
    }[source];
    const name = source + "-demo-" + Date.now().toString(36);
    const draft = await api("/functions", "POST", {
      name,
      template,
      description: "Demo for " + sources[source],
      memory: 256,
      timeout: 5,
      runtime: "python3.13",
      architecture: "arm64",
      handler: "index.handler",
    });
    select(draft);
    const path = "/functions/" + name;
    const deployed = await api(path + "/deploy", "POST", {});
    if (deployed.status !== "Active") throw Error("Demo deployment failed");
    const ready = await api(path + "/triggers", "POST", {
      type: source,
      enabled: true,
      rate: "rate(1 minute)",
    });
    select(ready);
    await refresh();
    setStage("Demo deployment completed");
  }
  async function removeTrigger() {
    const updated = await api(path + "/triggers/" + source, "DELETE", {
      confirm: source,
    });
    setFunction(updated);
    if (source === "schedule") setRate("rate(5 minutes)");
    await refresh();
  }
  async function invoke(s, manual = '{"name":"LambdaVerse"}', upload = file) {
    if (pending.current)
      throw Error("Wait for the S3 result or stop tracking it first.");
    let input =
      s === "api"
        ? { httpMethod: "POST", body: JSON.parse(body) }
        : JSON.parse(manual);
    if (s === "s3" && !upload) throw Error("Choose a file first");
    restore.current = false;
    setMessage("");
    setEvent({ pending: true, source: s, key: Date.now() });
    setResult(null);
    let r;
    if (s === "s3") {
      if (upload.size > 1048576) throw Error("Maximum file size is 1 MiB");
      const data = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result.split(",")[1]);
        reader.onerror = reject;
        reader.readAsDataURL(upload);
      });
      r = await api("/upload", "POST", {
        id: fn.name,
        file: upload.name,
        data,
      });
    } else r = await api(path + "/invoke", "POST", { source: s, input });
    if (r.pending) {
      pending.current = r.key;
      setMessage("Uploaded " + r.key + " · Waiting for CloudWatch");
      setEvent({ pending: true, source: s, focus: true });
    } else show(r);
  }
  function sampleUpload() {
    const sample = new File(["Hello, LambdaVerse!"], "hello.txt", {
      type: "text/plain",
    });
    run(() => invoke("s3", undefined, sample));
  }
  function magnetic(e) {
    if (
      e.pointerType !== "mouse" ||
      matchMedia("(prefers-reduced-motion: reduce)").matches
    )
      return;
    let el = e.target.closest(".cta,.panel,#home");
    if (!el) return;
    let r = el.getBoundingClientRect();
    el.style.setProperty("--x", (e.clientX - r.left) / r.width - 0.5);
    el.style.setProperty("--y", (e.clientY - r.top) / r.height - 0.5);
  }
  return (
    <div onPointerMove={magnetic}>
      <Hero connected={!!code} init={init} />
      {!aws && (
        <ReliabilityLab
          busy={busy}
          connected={!!code}
          run={run}
          refresh={refreshLab}
          inspect={inspectLab}
        />
      )}
      {error && (
        <button role="alert" onClick={() => setError("")}>
          {error} ×
        </button>
      )}
      <main>
        <section id="functions">
          <div className="wrap">
            <Heading step={1} title="Lambda functions">
              <div className="actions">
                <select
                  aria-label="Select function"
                  value={fn?.name || ""}
                  onChange={(e) =>
                    select(list.find((c) => c.name === e.target.value))
                  }
                  disabled={busy}
                >
                  <option value="">New function</option>
                  {list.map((c) => (
                    <option key={c.name} value={c.name}>
                      {c.name} · {c.status}
                    </option>
                  ))}
                </select>
                <button
                  className="secondary"
                  aria-label="Refresh functions"
                  disabled={busy}
                  onClick={() =>
                    run(async () => {
                      if (fn) select(await api(path));
                      await refresh();
                    })
                  }
                >
                  <RefreshCw />
                </button>
              </div>
            </Heading>
            <Workspace
              key={version}
              fn={fn}
              busy={busy}
              code={code || {}}
              save={(f) => run(() => save(f))}
              deploy={(f) => run(() => deploy(f))}
              invoke={(s, input) => run(() => invoke(s, input))}
              remove={() =>
                confirm("Delete " + fn.name + " and its triggers?") &&
                run(async () => {
                  await api(path, "DELETE", { confirm: fn.name });
                  select(null);
                  await refresh();
                })
              }
            />
            {fn && (
              <p className="note">
                {fn.status} · {fn.name} {fn.arn} {stage}
                {fn.live && (
                  <span className="block">
                    Deployed · {fn.live.runtime} · {fn.live.architecture} ·{" "}
                    {fn.live.memory} MB · {fn.live.timeout}s · {fn.live.handler}{" "}
                    · {fn.live.template}
                  </span>
                )}
              </p>
            )}
          </div>
        </section>
        <section id="events">
          <div className="wrap">
            <Heading step={2} title="Event triggers" />
            <fieldset disabled={busy} className="panel events">
              <div>
                {Object.entries(sources).map(([s, l]) => (
                  <button
                    key={s}
                    onClick={() => {
                      setSource(s);
                      if (s !== source) setFile(null);
                    }}
                    aria-pressed={s === source}
                  >
                    <Icon id={s} size={58} />
                    {l}
                  </button>
                ))}
              </div>
              <div>
                <h3>
                  {sources[source]}{" "}
                  {enabled
                    ? "· Enabled"
                    : fn?.triggers[source]
                      ? "· Disabled"
                      : ""}
                </h3>
                {active && (
                  <p className="mb-3">
                    Target · {fn.name} · {fn.live.template}
                  </p>
                )}
                {source === "s3" ? (
                  <label>
                    ObjectCreated · TXT, CSV or JSON up to 1 MiB
                    <input
                      key={version}
                      type="file"
                      accept=".json,.txt,.csv"
                      onChange={(e) => setFile(e.target.files[0])}
                    />
                    {file && (
                      <span>
                        {file.name} · {file.size} bytes
                      </span>
                    )}
                  </label>
                ) : source === "api" ? (
                  <label>
                    POST · JSON request body
                    <textarea
                      rows="4"
                      value={body}
                      onChange={(e) => setBody(e.target.value)}
                    />
                  </label>
                ) : (
                  <label>
                    Schedule expression · disable to edit
                    <input
                      value={rate}
                      disabled={enabled}
                      onChange={(e) => setRate(e.target.value)}
                    />
                  </label>
                )}
                <div className="actions">
                  <button
                    disabled={!active}
                    className="primary"
                    onClick={() => run(toggle)}
                  >
                    {enabled ? "Disable" : "Enable"} {sources[source]}
                  </button>
                  <button
                    disabled={!active || (!enabled && source !== "schedule")}
                    className="secondary"
                    onClick={() =>
                      run(() =>
                        invoke(source === "schedule" ? "manual" : source),
                      )
                    }
                  >
                    {source === "api"
                      ? "Send Request"
                      : source === "s3"
                        ? "Upload file"
                        : "Manual test"}
                  </button>
                  {active && fn.triggers[source] && (
                    <button
                      className="danger"
                      onClick={() =>
                        confirm(
                          "Remove " +
                            sources[source] +
                            " from " +
                            fn.name +
                            "?",
                        ) && run(removeTrigger)
                      }
                    >
                      Remove trigger
                    </button>
                  )}
                </div>
                {source === "s3" && sampleAvailable && (
                  <button className="secondary mt-3" onClick={sampleUpload}>
                    <Play /> Try with hello.txt
                  </button>
                )}
                {source === "schedule" &&
                  enabled &&
                  fn.triggers.schedule.next && (
                    <p>
                      Next demo run ·{" "}
                      {new Date(
                        (stats?.next ?? fn.triggers.schedule.next) * 1000,
                      ).toLocaleString()}
                    </p>
                  )}
                {!active && (
                  <div className="actions mt-4">
                    {!aws && !fn && code && list.length < 5 && (
                      <button
                        className="primary"
                        onClick={() => run(startExample)}
                      >
                        Create and enable {sources[source]} demo
                      </button>
                    )}
                    <a className="secondary" href="#functions">
                      Select or deploy a function
                    </a>
                  </div>
                )}
              </div>
            </fieldset>
          </div>
        </section>
        <section id="architecture">
          <div className="wrap">
            <Heading step={3} title="Event architecture" />
            <div
              className="execution panel"
              tabIndex={-1}
              ref={execution}
              aria-label="Execution and output"
            >
              <div className="execution-tools">
                <h3>{fn?.name || "Event flow"}</h3>
                <div className="actions">
                  {sampleAvailable && (
                    <button
                      className="primary"
                      onClick={sampleUpload}
                      disabled={busy}
                    >
                      <Play /> Run sample upload
                    </button>
                  )}
                  <button
                    className="secondary"
                    disabled={!result || busy}
                    onClick={() => show(result)}
                  >
                    <RotateCcw />
                    Replay
                  </button>
                </div>
              </div>
              <div className="execution-content">
                <ExecutionOutput
                  result={result}
                  pending={event?.pending}
                  message={message}
                  sampleAvailable={sampleAvailable}
                />
                <Suspense
                  fallback={<div className="map">Loading architecture…</div>}
                >
                  <MapView
                    event={event}
                    configure={(id) => {
                      if (sources[id]) setSource(id);
                      document
                        .getElementById(
                          sources[id]
                            ? "events"
                            : id === "logs" || id === "output"
                              ? "monitoring"
                              : "functions",
                        )
                        .scrollIntoView();
                    }}
                  />
                </Suspense>
              </div>
              {pending.current && (
                <button
                  className="secondary"
                  onClick={() => {
                    pending.current = null;
                    setEvent(null);
                    setMessage(
                      "Tracking stopped. Check history for the eventual result.",
                    );
                  }}
                >
                  Stop tracking
                </button>
              )}
            </div>
          </div>
        </section>
        <section id="monitoring">
          <div className="wrap">
            <Heading step={4} title="Monitoring">
              <div className="actions">
                <select
                  aria-label="Time range"
                  value={hours}
                  onChange={(e) => {
                    setHours(+e.target.value);
                    setStats(null);
                  }}
                >
                  {[1, 6, 24].map((h) => (
                    <option key={h} value={h}>
                      Last {h}h
                    </option>
                  ))}
                </select>
                <button
                  className="secondary"
                  disabled={!fn || busy}
                  onClick={() => {
                    setStats(null);
                    setLogVersion((v) => v + 1);
                  }}
                >
                  <RefreshCw />
                  Refresh
                </button>
              </div>
            </Heading>
            <p>
              {aws
                ? "CloudWatch · Reporting may be delayed"
                : "Demo Mode · Simulated metrics"}{" "}
              {stats && " · Updated " + stats.updated}
            </p>
            <Suspense fallback="Loading charts…">
              <Monitor
                key={fn?.name}
                logVersion={logVersion}
                stats={stats}
                fn={fn}
                show={show}
              />
            </Suspense>
          </div>
        </section>
      </main>
      {operation === "workspace" && (
        <div className="busy" role="status">
          {stage || "Working…"}
          {stage && (
            <progress
              className="block mt-2"
              aria-label="Deployment in progress"
            />
          )}
        </div>
      )}
    </div>
  );
}
