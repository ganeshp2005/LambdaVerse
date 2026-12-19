import { useEffect, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  ArrowRight,
  Printer,
  CheckCircle2,
  CircleHelp,
  Download,
  FileJson,
  FileSpreadsheet,
  FileText,
  History,
  LoaderCircle,
  RefreshCw,
  Trash2,
  X,
  AlertCircle,
  FileDown,
  CirclePlay,
  Workflow,
  LayoutGrid,
  ChartColumn,
  ShieldCheck,
  FolderUp,
  ArrowUpRight,
  Search,
  FilePlus2,
  ArrowUpFromLine,
  ChevronRight,
  Clock3,
  Files,
  Layers3,
  ClipboardPaste,
  ScanSearch,
  PenLine,
  HardDrive,
  Cloud,
} from "lucide-react";
import "@fontsource-variable/inter";
import "@fontsource-variable/space-grotesk";
import "@fontsource/jetbrains-mono/latin-400.css";
import { cloud, request, saveAs, sample, setToken } from "./client";
import { size, kind, when, waiting, metrics } from "./display";
import { Mark, UploadArt } from "./Art";
import { Compare } from "./Compare";
import { Pipeline, Architecture } from "./Pipeline";
import Analytics from "./Analytics";
import {
  Batch,
  Editor,
  examples,
  fileError,
  sendFile,
  useBatch,
} from "./Batch";
import { Quality } from "./Quality.jsx";
import { ordersSample } from "./quality.js";
import { Overview, Recent } from "./Overview";
import "./style.css";
import "./workspace.css";

const pages = {
  workspace: [
    LayoutGrid,
    "Workspace",
    "Processing workspace",
    "Clean CSV files, format JSON and normalize text with an event-driven pipeline.",
  ],
  batch: [
    Layers3,
    "Batch queue",
    "Batch processing",
    "Run several files, correct failed inputs and download a ZIP of completed results.",
  ],
  quality: [
    ScanSearch,
    "Data quality",
    "Data quality",
    "Inspect a processed CSV, adjust validation rules and export the records that pass.",
  ],
  analytics: [
    ChartColumn,
    "Analytics",
    "Processing analytics",
    "Measure performance and compare results across saved jobs.",
  ],
  history: [
    History,
    "History",
    "Job history",
    "Search saved runs, inspect their results or download a processed file.",
  ],
  architecture: [
    Workflow,
    "Architecture",
    "System architecture",
    "Select a stage to explore its role in the local and AWS pipelines.",
  ],
};
function route() {
  const hash = location.hash.slice(1);
  return Object.hasOwn(pages, hash) ? hash : "workspace";
}

const formats = {
  csv: [
    FileSpreadsheet,
    "CSV",
    "Trim spaces and remove blank rows. Optionally remove exact duplicates.",
  ],
  json: [
    FileJson,
    "JSON",
    "Validate structure and format with two-space indentation.",
  ],
  txt: [
    FileText,
    "TXT",
    "Normalize line endings, trim trailing spaces and count words.",
  ],
};

function FileIcon({ name }) {
  const [Icon] = formats[kind(name)] || [FileText];
  return (
    <span className={"format " + kind(name)}>
      <Icon />
    </span>
  );
}

function Status({ job }) {
  return (
    <span className={"badge " + job.state}>
      {waiting(job) ? (
        <LoaderCircle className="spin" />
      ) : job.state === "complete" ? (
        <CheckCircle2 />
      ) : (
        <AlertCircle />
      )}
      {job.state}
    </span>
  );
}

function Result({ job, download, pending, refresh, fix, inspect }) {
  function report() {
    const { before, after, ...data } = job;
    saveAs(
      job.name + ".report.json",
      new Blob(
        [
          JSON.stringify(
            { environment: cloud ? "AWS" : "Local", ...data },
            null,
            2,
          ),
        ],
        { type: "application/json" },
      ),
    );
  }
  return (
    <article className="card result">
      <div className="row spread wrap result-top">
        <div className="row">
          <FileIcon name={job.name} />
          <div>
            <div className="row wrap">
              <h3>{job.name}</h3>
              <Status job={job} />
            </div>
            <p className="tiny">
              {when(job.created)}{" "}
              {job.durationMs != null &&
                " · Worker time " + job.durationMs + " ms"}
            </p>
          </div>
        </div>
        {job.state === "complete" && (
          <div className="row wrap result-actions">
            {kind(job.name) === "csv" && (
              <button className="outline" onClick={() => inspect(job.id)}>
                <ScanSearch />
                Check quality
              </button>
            )}
            <button className="border" onClick={() => window.print()}>
              <Printer />
              Print / PDF
            </button>
            <button className="border" onClick={report}>
              <FileDown />
              Save report
            </button>
            <button className="primary" onClick={() => download(job)}>
              <Download />
              Download file
            </button>
          </div>
        )}
      </div>
      {waiting(job) && (
        <div role="status" className="pending row wrap spread">
          <p>{pending || "Waiting for the processor to finish…"}</p>
          <button className="border" onClick={refresh}>
            <RefreshCw />
            Check status
          </button>
        </div>
      )}
      {job.state === "failed" && (
        <div className="problem" role="alert">
          <b>Could not process this file</b>
          <p>{job.error}</p>
          {fix ? (
            <button className="border fix" onClick={fix}>
              <PenLine />
              Fix input
            </button>
          ) : (
            <p>Correct the original and upload it again.</p>
          )}
        </div>
      )}
      {job.state === "complete" && (
        <>
          <div className="summary">
            {Object.entries(job.stats).map(([label, value]) => (
              <div key={label}>
                <strong>{value.toLocaleString()}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
          <Compare job={job} />
          <p className="print-only">
            LambdaVerse Files · {cloud ? "AWS" : "Local processing"} ·{" "}
            {new Date(job.created).toISOString()}
            <br />
            Job {job.id}
          </p>
          <details>
            <summary>Processing details</summary>
            <p>
              Received {when(job.created)} · Worker time {job.durationMs} ms ·
              Total {Math.max(0, job.finished - job.created)} ms
            </p>
            <p>
              {size(job.inputBytes)} → {size(job.outputBytes)}{" "}
              {kind(job.name) === "csv" &&
                " · Duplicate removal " + (job.deduplicate ? "on" : "off")}
            </p>
            <p>Job ID · {job.id}</p>
          </details>
        </>
      )}
    </article>
  );
}

function SampleLibrary({ submit, disabled }) {
  const files = examples();
  const options = [
    ["Clean spreadsheet", "Trim fields and remove blank or repeated rows."],
    ["Format JSON", "Validate nested data and indent each level."],
    ["Normalize text", "Clean line endings and count unique words."],
  ].map(([label, text], i) => [files[i].name, label, text, files[i]]);
  return (
    <section className="library">
      <div className="row spread">
        <h2>Sample files</h2>
        <span className="tiny">Select a file to run it instantly</span>
      </div>
      <div className="examples">
        {options.map(([name, title, description, item]) => (
          <button
            className={"card example " + kind(name)}
            key={name}
            disabled={disabled}
            onClick={() => submit(item)}
          >
            <span className="row spread">
              <FileIcon name={name} />
              <span className="row run-one">
                Run sample
                <ArrowUpRight />
              </span>
            </span>
            <strong>{title}</strong>
            <span>{description}</span>
            <small>{name}</small>
          </button>
        ))}
      </div>
    </section>
  );
}

function Uploader({
  ready,
  busy,
  file,
  dedup,
  setDedup,
  choose,
  pick,
  paste,
  submit,
  connect,
}) {
  const picker = useRef(null);
  const [drag, setDrag] = useState(false);
  return (
    <article className="card upload">
      <div className="row spread section-heading">
        <h2>
          <FolderUp />
          File input
        </h2>
        <span className="limit">1 MiB per file</span>
      </div>
      <div className="upload-content">
        <input
          hidden
          ref={picker}
          type="file"
          multiple
          accept=".txt,.csv,.json"
          onChange={(e) => {
            pick(e.target.files);
            e.target.value = "";
          }}
        />
        <button
          className={"drop" + (drag ? " over" : "")}
          onClick={() => picker.current.click()}
          disabled={!ready || busy}
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            if (ready && !busy) pick(e.dataTransfer.files);
          }}
        >
          {file ? (
            <>
              <FileIcon name={file.name} />
              <b>{file.name}</b>
              <span>{size(file.size)} · Choose a different file</span>
            </>
          ) : (
            <>
              <UploadArt />
              <b>
                Drop files here or <u>browse</u>
              </b>
              <span className="types row">
                {Object.keys(formats).map((t) => (
                  <em key={t}>{t.toUpperCase()}</em>
                ))}
                <span>UTF-8</span>
              </span>
            </>
          )}
        </button>
        {!file || kind(file.name) === "csv" ? (
          <label className="check">
            Remove duplicate CSV rows
            <input
              type="checkbox"
              checked={dedup}
              onChange={(e) => setDedup(e.target.checked)}
            />
          </label>
        ) : (
          <p className="option">{formats[kind(file.name)][2]}</p>
        )}
        <div className="row">
          <button
            className="primary choose"
            disabled={!ready || busy}
            onClick={() => (file ? submit(file) : picker.current.click())}
          >
            {file ? (
              <>
                <CirclePlay />
                Process file
              </>
            ) : (
              <>
                <ArrowUpFromLine />
                Choose file
              </>
            )}
          </button>
          {!file && (
            <button
              className="border paste-btn"
              disabled={!ready || busy}
              onClick={paste}
            >
              <ClipboardPaste />
              Paste data
            </button>
          )}
          {file && (
            <button className="border" onClick={() => choose(null)}>
              Clear
            </button>
          )}
        </div>
        {!ready && !cloud ? (
          <button
            className="border reconnect"
            onClick={connect}
            disabled={busy}
          >
            Reconnect
          </button>
        ) : (
          <p className="storage row">
            <ShieldCheck />
            {cloud
              ? "Private S3 storage · Seven-day expiry"
              : "Files stay on this computer until deleted"}
          </p>
        )}
      </div>
    </article>
  );
}

function JobList({
  jobs,
  ready,
  busy,
  refresh,
  selected,
  open,
  remove,
  download,
}) {
  const [filter, setFilter] = useState(""),
    [query, setQuery] = useState("");
  const visibleJobs = jobs.filter(
    (j) =>
      (!filter || filter === j.state) &&
      j.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const { completed, failed, p95 } = metrics(jobs);
  return (
    <article className="card history">
      <div className="row spread wrap section-heading">
        <h2>
          <Files />
          Saved jobs <em>{jobs.length}</em>
        </h2>
        <button className="border" disabled={busy || !ready} onClick={refresh}>
          <RefreshCw />
          Refresh
        </button>
      </div>
      {!!jobs.length && (
        <div className="row spread wrap filters">
          <div className="row wrap">
            <label className="row search">
              <Search />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                aria-label="Search filenames"
                placeholder="Search filenames"
              />
            </label>
            <select
              aria-label="Filter status"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
            >
              <option value="">All statuses</option>
              {["complete", "failed", "queued", "processing"].map((state) => (
                <option key={state} value={state}>
                  {state}
                </option>
              ))}
            </select>
          </div>
          <p className="tiny">
            {cloud ? "Latest 25 · " : ""}
            {completed.length}/{jobs.length} completed · {failed} failed · P95
            worker time {p95}
          </p>
        </div>
      )}
      {visibleJobs.length === 0 ? (
        <p className="no-jobs">
          {jobs.length
            ? "No matching files."
            : "Your processed files will appear here."}
        </p>
      ) : (
        visibleJobs.map((job) => (
          <div
            key={job.id}
            className={"entry" + (job.id === selected ? " chosen" : "")}
          >
            <button
              className="filename"
              disabled={busy}
              onClick={() => open(job.id)}
            >
              <FileIcon name={job.name} />
              <span>
                <b>{job.name}</b>
                <small>
                  {when(job.created)} · {size(job.inputBytes)}
                </small>
              </span>
            </button>
            <Status job={job} />
            <span className="tiny row duration">
              <Clock3 />
              {job.durationMs != null ? job.durationMs + " ms" : "—"}
            </span>
            <div className="row actions">
              {job.state === "complete" && (
                <button
                  disabled={busy}
                  title="Download file"
                  aria-label={"Download " + job.name}
                  onClick={() => download(job)}
                >
                  <Download />
                </button>
              )}
              <button
                disabled={
                  busy || (waiting(job) && Date.now() - job.created < 900000)
                }
                title="Delete file"
                aria-label={"Delete " + job.name}
                onClick={() => remove(job)}
              >
                <Trash2 />
              </button>
            </div>
          </div>
        ))
      )}
    </article>
  );
}
function App() {
  const [page, setPage] = useState(route);
  const [draft, setDraft] = useState(null);
  const [auditId, selectAudit] = useState(null);
  const lastInput = useRef(null);
  const [showSamples, setShowSamples] = useState(false);
  const [revealTarget, setRevealTarget] = useState("");
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [page]);
  function navigate(next) {
    location.hash = next;
    setPage(next);
    window.scrollTo(0, 0);
  }
  useEffect(() => {
    const changed = () => {
      setPage(route());
    };
    window.addEventListener("hashchange", changed);
    return () => window.removeEventListener("hashchange", changed);
  }, []);
  const [jobs, setJobs] = useState([]),
    [current, setCurrent] = useState(null),
    [file, setFile] = useState(null),
    [dedup, setDedup] = useState(true);
  const [ready, setReady] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [notice, setNotice] = useState("");
  const help = useRef(null),
    result = useRef(null),
    selection = useRef(0);
  const [pollCycle, setPollCycle] = useState(0);
  const remember = "lv-file-selection:" + location.host;
  const selected = current?.id;
  async function handle(work) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await work();
    } catch (err) {
      setError(err.message || "Could not complete this request.");
    } finally {
      setBusy(false);
    }
  }
  function rememberJob(job) {
    selection.current++;
    setPollCycle(selection.current);
    setNotice("");
    setCurrent(job);
    if (job) sessionStorage.setItem(remember, job.id);
    else sessionStorage.removeItem(remember);
  }

  function reveal(target) {
    setShowSamples(false);
    if (route() !== "workspace") navigate("workspace");
    setRevealTarget(target);
  }
  useEffect(() => {
    if (!revealTarget) {
      if (page !== "workspace") window.scrollTo(0, 0);
      return;
    }
    if (page === "workspace") {
      const anchor =
        revealTarget === "output"
          ? document.getElementById("output")
          : window.innerWidth <= 850
            ? result.current?.querySelector(".pipeline")
            : result.current;
      anchor?.scrollIntoView({ block: "start" });
    }
    setRevealTarget("");
  }, [page, revealTarget]);
  async function openJob(id) {
    const job = await request("/jobs/" + id);
    rememberJob(job);
    setJobs((prev) => prev.map((item) => (item.id === id ? job : item)));
    reveal("output");
  }
  async function refresh(keep = true) {
    const rows = await request("/jobs");
    setJobs(rows);
    const wanted = keep ? sessionStorage.getItem(remember) : null;
    const latest = rows.find((item) => item.id === wanted) || rows[0];
    rememberJob(latest ? await request("/jobs/" + latest.id) : null);
  }
  function connect() {
    handle(async () => {
      const health = await request("/health");
      if (health.mode !== (cloud ? "AWS" : "Local"))
        throw Error("Unexpected file server. Check the configured endpoint.");
      await refresh();
      setReady(true);
    });
  }
  useEffect(() => {
    if (!cloud) connect();
  }, []);
  useEffect(() => {
    if (!waiting(current)) return;
    let stopped = false,
      timer;
    const version = selection.current;
    let attempts = 0;
    async function poll() {
      if (stopped || version !== selection.current) return;
      try {
        const job = await request("/jobs/" + selected);
        if (stopped || version !== selection.current) return;
        setCurrent(job);
        setJobs((prev) =>
          prev.map((item) => (item.id === selected ? job : item)),
        );
        if (waiting(job)) {
          if (++attempts < 60) timer = setTimeout(poll, cloud ? 2000 : 650);
          else
            setNotice(
              "This is taking longer than usual. Check status again in a moment.",
            );
        }
      } catch (e) {
        if (!stopped) setNotice("Status check failed. " + e.message);
      }
    }
    timer = setTimeout(poll, cloud ? 1200 : 200);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [selected, current?.state, pollCycle]);

  // Switching results should not leave a previous upload permanently queued in Analytics.
  const backgroundIds = jobs
    .filter((job) => waiting(job) && job.id !== selected)
    .map((job) => job.id)
    .join(",");
  useEffect(() => {
    if (!backgroundIds || !ready) return;
    let stopped = false,
      attempts = 0,
      timer;
    async function pollBackground() {
      for (const id of backgroundIds.split(",")) {
        if (stopped) return;
        try {
          const job = await request("/jobs/" + id);
          if (!stopped && !waiting(job))
            setJobs((rows) =>
              rows.map((item) => (item.id === id ? job : item)),
            );
        } catch {
          // Keep the saved state if the API is unavailable. History also has manual refresh.
        }
      }
      if (!stopped && ++attempts < 20) timer = setTimeout(pollBackground, 5000);
    }
    timer = setTimeout(pollBackground, 1500);
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [backgroundIds, ready]);
  function choose(item) {
    setError("");
    setFile(null);
    if (!item) return;
    const problem = fileError(item);
    if (problem) return setError(problem);
    setFile(item);
  }
  function addJob(job, show = false) {
    if (show) rememberJob(job);
    setJobs((prev) => [job, ...prev].slice(0, cloud ? 25 : undefined));
  }
  function inspect(id) {
    selectAudit(id);
    navigate("quality");
  }
  function submit(item, audit = false) {
    handle(async () => {
      const job = await sendFile(item, dedup);
      lastInput.current = { id: job.id, file: item };
      rememberJob(job);
      setFile(null);
      addJob(job);
      if (audit) inspect(job.id);
      else reveal("pipeline");
    });
  }
  const batch = useBatch({
    jobs,
    navigate,
    handle,
    dedup,
    addJob,
    setError,
    ready,
  });
  function pick(files) {
    if (files.length > 1) batch.queueFiles(files);
    else if (files.length) choose(files[0]);
  }
  const paste = () => setDraft({});
  function edit(file, key) {
    handle(async () => {
      const text = await file.text();
      setDraft({ file, key, text });
    });
  }
  function download(job) {
    handle(async () => {
      const blob = await request("/jobs/" + job.id + "/file");
      saveAs("processed-" + job.name, blob);
    });
  }
  function remove(job) {
    if (
      !confirm(
        "Permanently delete " + job.name + ", its processed file and report?",
      )
    )
      return;
    handle(async () => {
      await request("/jobs/" + job.id, "DELETE", { confirm: job.id });
      setJobs((prev) => prev.filter((item) => item.id !== job.id));
      if (selected === job.id) rememberJob(null);
    });
  }

  const open = (id) => handle(() => openJob(id));
  const [, , title, subtitle] = pages[page];
  return (
    <>
      <header>
        <div className="frame row spread rail">
          <a
            className="logo row"
            href="#workspace"
            aria-label="LambdaVerse Files"
          >
            <Mark />
            <b>
              Lambda<span>Verse</span>
            </b>
          </a>
          <nav aria-label="Main navigation">
            {Object.entries(pages).map(([key, [Icon, label]]) => (
              <a
                key={key}
                className="row"
                aria-label={label}
                aria-current={page === key ? "page" : undefined}
                href={"#" + key}
              >
                <Icon />
                {label}
                {key === "batch" && !!batch.rows.length && (
                  <em>{batch.rows.length}</em>
                )}
              </a>
            ))}
          </nav>
          <Recent jobs={jobs} open={open} busy={busy} />
          <div className="row tools">
            <div className="environment">
              <span className={"mode row " + (ready ? "connected" : "")}>
                <i />
                {cloud ? "AWS" : "Local"}{" "}
                {ready ? "online" : busy ? "connecting" : "offline"}
              </span>
              <small>
                {cloud ? (
                  <>
                    <Cloud />
                    Lambda · S3
                  </>
                ) : (
                  <>
                    <HardDrive />
                    Python · Local disk
                  </>
                )}
              </small>
            </div>
            <button
              className="help"
              aria-label="How it works"
              title="How it works"
              onClick={() => help.current.showModal()}
            >
              <CircleHelp />
              <span>How it works</span>
            </button>
            {cloud && ready && (
              <button
                disabled={busy}
                onClick={() => {
                  setToken("");
                  lastInput.current = null;
                  setDraft(null);
                  selectAudit(null);
                  batch.reset();
                  setJobs([]);
                  rememberJob(null);
                  setReady(false);
                  setFile(null);
                }}
              >
                Sign out
              </button>
            )}
          </div>
        </div>
      </header>
      <main className="frame">
        <div className="hero row spread">
          <div>
            <h1>{title}</h1>
            <p>{subtitle}</p>
          </div>
          {page === "workspace" ? (
            <div className="row launch">
              <button
                className="outline"
                disabled={!ready || busy}
                onClick={() => submit(sample())}
              >
                <CirclePlay />
                Try sample CSV
              </button>
              <button
                className="primary"
                disabled={!ready || busy}
                onClick={batch.demo}
              >
                <Layers3 />
                Run demo batch
              </button>
            </div>
          ) : (
            <button className="primary" onClick={() => navigate("workspace")}>
              <FilePlus2 />
              New job
            </button>
          )}
        </div>
        {cloud && !ready && (
          <form
            className="card padding row wrap"
            onSubmit={(e) => {
              e.preventDefault();
              setToken(e.target.token.value);
              e.target.reset();
              connect();
            }}
          >
            <input
              type="password"
              name="token"
              required
              aria-label="Authorized access token"
              placeholder="Authorized access token"
            />
            <button className="primary">Connect to AWS</button>
          </form>
        )}
        {error && (
          <div className="problem row spread" role="alert">
            {error}
            <button aria-label="Dismiss error" onClick={() => setError("")}>
              <X />
            </button>
          </div>
        )}

        {page === "workspace" && (
          <>
            <Overview
              jobs={jobs}
              navigate={navigate}
              paste={paste}
              quality={() => navigate("quality")}
              disabled={!ready || busy}
            />
            <div className="workspace" ref={result}>
              <Uploader
                {...{
                  ready,
                  busy,
                  file,
                  dedup,
                  setDedup,
                  choose,
                  pick,
                  paste,
                  submit,
                  connect,
                }}
              />
              <Pipeline
                job={current}
                key={selected}
                explore={() => navigate("architecture")}
              />
            </div>
            {current && (
              <section className="output" id="output">
                <div className="row spread">
                  <h2>Processing result</h2>
                  <button className="link" onClick={() => navigate("history")}>
                    View history
                    <ArrowRight />
                  </button>
                </div>
                <Result
                  key={selected}
                  job={current}
                  download={download}
                  pending={notice}
                  inspect={inspect}
                  fix={
                    lastInput.current?.id === current.id
                      ? () => edit(lastInput.current.file)
                      : null
                  }
                  refresh={() => open(selected)}
                />
              </section>
            )}
            {current && !showSamples ? (
              <button
                className="link more-files"
                onClick={() => setShowSamples(true)}
              >
                <Files />
                View sample files
                <ChevronRight />
              </button>
            ) : (
              <SampleLibrary submit={submit} disabled={busy || !ready} />
            )}
          </>
        )}
        {page === "batch" && (
          <Batch
            {...{
              batch,
              busy,
              ready,
              dedup,
              setDedup,
              inspect,
              open,
              edit,
              FileIcon,
            }}
            refresh={() => handle(() => refresh())}
          />
        )}
        {page === "quality" && (
          <Quality
            jobs={jobs}
            target={auditId}
            select={selectAudit}
            demo={() => submit(ordersSample(), true)}
            disabled={!ready || busy}
            status={notice}
            refresh={() => handle(() => refresh())}
          />
        )}
        {page === "history" && (
          <JobList
            {...{ jobs, ready, busy, selected, open, remove, download }}
            refresh={() => handle(() => refresh())}
          />
        )}
        {page === "analytics" && (
          <Analytics
            jobs={jobs}
            open={open}
            start={() => navigate("workspace")}
          />
        )}
        {page === "architecture" && <Architecture job={current} />}
      </main>
      {draft && (
        <Editor
          initial={draft}
          close={() => setDraft(null)}
          send={(item, key) =>
            key == null ? submit(item) : batch.correct(key, item)
          }
        />
      )}
      <dialog ref={help}>
        <div className="row spread">
          <h2>How it works</h2>
          <button aria-label="Close" onClick={() => help.current.close()}>
            <X />
          </button>
        </div>
        <ol>
          <li>
            Choose a UTF-8 file and click <b>Process file</b>. To test
            immediately, click <b>Try sample CSV</b>.
          </li>
          <li>
            Choose several files to fill the batch queue. Click{" "}
            <b>Process queue</b> to submit them. <b>Run demo batch</b> submits
            three examples directly.
          </li>
          <li>
            Open <b>Data quality</b> for a completed CSV. Set a minimum or
            maximum, review flagged rows, then export the accepted CSV and
            review report.
          </li>
          <li>
            A Python worker reads the file. For CSV, use a header with unique
            column names. Duplicates match every column after trimming. JSON is
            validated and indented. Text keeps its line order.
          </li>
          <li>
            Select a pipeline stage to inspect it. Compare Original and
            Processed, then download the result. Save report exports the job
            details and counts without the preview.
          </li>
          <li>
            Use Analytics to inspect run times. Select a History entry to reopen
            it. The trash button deletes the stored original, output and report.
          </li>
        </ol>
        <p>
          CSV files can contain spreadsheet formulas. Only open trusted files in
          spreadsheet software.
        </p>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")).render(<App />);
