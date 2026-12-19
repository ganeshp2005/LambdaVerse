import { useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  CheckCircle2,
  CirclePlay,
  ClipboardPaste,
  FileArchive,
  FilePlus2,
  FolderUp,
  Layers3,
  LoaderCircle,
  PenLine,
  RefreshCw,
  ScanSearch,
  X,
} from "lucide-react";
import { cloud, request, readFile, sample, saveAs } from "./client";
import { kind, size, waiting } from "./display";
import { ordersSample } from "./quality.js";

const limit = 12;
const sessionKey = "lv-batch:" + location.host;
export function examples() {
  return [
    sample(),
    new File(
      [
        '{"store":"Campus","products":[{"name":"Notebook","units":12},{"name":"Pen","units":40}]}',
      ],
      "products.json",
    ),
    new File(
      [
        "Campus store notes   \r\nCheck stock before ordering.    \r\nStock updated daily. ",
      ],
      "notes.txt",
    ),
  ];
}
export function fileError(file) {
  if (!/\.(csv|txt|json)$/i.test(file.name))
    return "Choose a .csv, .json or .txt file.";
  if (!file.size || file.size > 1048576)
    return "Choose a nonempty file up to 1 MiB.";
  if (!/^[\p{L}\p{N}_ ().-]{1,100}\.(csv|txt|json)$/iu.test(file.name))
    return "Use a filename up to 100 characters with letters, numbers, spaces, dots, parentheses, underscores or hyphens.";
  return "";
}
export async function sendFile(file, dedup) {
  const error = fileError(file);
  if (error) throw Error(error);
  return request("/jobs", "POST", {
    name: file.name,
    deduplicate: dedup,
    data: await readFile(file),
  });
}

function restore() {
  if (cloud) return [];
  try {
    const ids = JSON.parse(sessionStorage.getItem(sessionKey) || "[]");
    return ids.slice(0, limit).map((id) => ({ key: id, id }));
  } catch {
    return [];
  }
}

export function useBatch({
  jobs,
  navigate,
  handle,
  dedup,
  addJob,
  setError,
  ready,
}) {
  const [entries, setEntries] = useState(restore);
  const sequence = useRef(0);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const rows = entries
    .map((entry) => ({ ...entry, job: byId.get(entry.id) }))
    .filter((e) => !e.id || e.job);
  useEffect(() => {
    if (!ready || cloud) return;
    const ids = entries
      .filter((e) => e.id && jobs.some((j) => j.id === e.id))
      .map((e) => e.id);
    sessionStorage.setItem(sessionKey, JSON.stringify(ids));
  }, [entries, jobs, ready]);
  const staged = rows.filter((e) => !e.id && !e.error && !e.sending);
  const active = rows.filter((e) => e.sending || waiting(e.job)).length;
  const good = rows.filter((e) => e.job?.state === "complete");
  const bad = rows.filter((e) => e.error || e.job?.state === "failed");
  const patch = (key, values) =>
    setEntries((all) =>
      all.map((e) => (e.key === key ? { ...e, ...values } : e)),
    );
  function queueFiles(input, runNow = false) {
    const files = Array.from(input);
    if (!files.length) return;
    const existing =
      runNow && !staged.length && !active && !bad.length
        ? []
        : rows.map(({ job, ...entry }) => entry);
    navigate("batch");
    if (files.length + existing.length > limit) {
      setError(
        "The queue holds up to 12 files. Remove some entries or clear the queue first.",
      );
      return;
    }
    setError("");
    const additions = files.map((file) => ({
      key: ++sequence.current,
      file,
      error: fileError(file),
    }));
    setEntries([...existing, ...additions]);
    if (runNow) process(additions);
  }
  function process(items = staged) {
    handle(async () => {
      for (const entry of items) {
        patch(entry.key, { sending: true, error: "" });
        try {
          const job = await sendFile(entry.file, dedup);
          addJob(job, entry === items[0]);
          patch(entry.key, { id: job.id, sending: false });
        } catch (e) {
          patch(entry.key, { sending: false, error: e.message });
        }
      }
    });
  }
  function demo() {
    queueFiles([ordersSample(), ...examples().slice(1)], true);
  }
  async function archive() {
    const { zipSync, strToU8 } = await import("fflate");
    const files = {},
      report = [];
    for (const [i, { job }] of good.entries()) {
      const blob = await request("/jobs/" + job.id + "/file");
      const name = String(i + 1).padStart(2, "0") + "-" + job.name;
      files[name] = new Uint8Array(await blob.arrayBuffer());
      report.push({
        file: name,
        id: job.id,
        inputBytes: job.inputBytes,
        outputBytes: job.outputBytes,
        durationMs: job.durationMs,
        stats: job.stats,
      });
    }
    files["report.json"] = strToU8(
      JSON.stringify(
        { environment: cloud ? "AWS" : "Local", completed: report },
        null,
        2,
      ),
    );
    saveAs(
      "LambdaVerse-results.zip",
      new Blob([zipSync(files, { level: 1 })], { type: "application/zip" }),
    );
  }
  return {
    rows,
    active,
    staged,
    good,
    bad,
    demo,
    queueFiles,
    run: () => process(),
    zip: () => handle(archive),
    correct: (key, file) => {
      patch(key, { file, id: null, error: "" });
      process([{ key, file }]);
    },
    remove: (key) => setEntries((all) => all.filter((e) => e.key !== key)),
    reset: () => setEntries([]),
  };
}

export function Batch({
  batch,
  busy,
  ready,
  dedup,
  setDedup,
  inspect,
  refresh,
  open,
  edit,
  FileIcon,
}) {
  const input = useRef(null);
  const { rows, good, active, bad, staged } = batch;
  const finished = good.length + bad.length;
  const disabled = busy || !ready;
  const add = (items) => {
    if (!disabled) batch.queueFiles(items);
  };
  return (
    <>
      <div
        className="batch-head card"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          add(e.dataTransfer.files);
        }}
      >
        <div className="row">
          <span className="upload-cube">
            <FolderUp />
          </span>
          <div>
            <h2>Drop files here</h2>
            <p>Up to 12 CSV, JSON or TXT files · 1 MiB each</p>
          </div>
        </div>
        <input
          hidden
          type="file"
          multiple
          ref={input}
          accept=".txt,.csv,.json"
          onChange={(e) => {
            add(e.target.files);
            e.target.value = "";
          }}
        />
        <div className="row wrap">
          <button
            className="border"
            disabled={disabled || rows.length >= limit}
            onClick={() => input.current.click()}
          >
            <FilePlus2 />
            Add files
          </button>
          <button
            className="primary"
            disabled={disabled || !staged.length}
            onClick={batch.run}
          >
            <CirclePlay />
            Process queue{staged.length ? " (" + staged.length + ")" : ""}
          </button>
        </div>
      </div>
      <div className="row spread wrap queue-options">
        <label className="check">
          Remove duplicate CSV rows
          <input
            type="checkbox"
            checked={dedup}
            disabled={busy}
            onChange={(e) => setDedup(e.target.checked)}
          />
        </label>
        <span className="tiny">Applies to new submissions</span>
      </div>
      {rows.length ? (
        <>
          <article className="card batch-queue">
            <div className="row spread wrap section-heading">
              <h2>
                <Layers3 />
                Queue progress
              </h2>
              <div className="row">
                <button className="quiet" onClick={refresh} disabled={disabled}>
                  <RefreshCw />
                  Refresh
                </button>
                <button
                  className="quiet"
                  disabled={busy || !!active}
                  onClick={batch.reset}
                >
                  Clear queue
                </button>
              </div>
            </div>
            <div className="queue-stats">
              <div
                className="track"
                role="progressbar"
                aria-label="Finished files"
                aria-valuemin={0}
                aria-valuenow={finished}
                aria-valuemax={rows.length}
              >
                <span
                  style={{ width: (good.length / rows.length) * 100 + "%" }}
                />
                <span
                  style={{ width: (bad.length / rows.length) * 100 + "%" }}
                />
              </div>
              <div className="row wrap spread">
                <b role="status">
                  {finished} of {rows.length} finished
                </b>
                <div className="row wrap">
                  <span>{staged.length} ready</span>
                  <span>{active} active</span>
                  <span>{good.length} complete</span>
                  <span>{bad.length} failed</span>
                </div>
              </div>
            </div>
            {rows.map(({ job, file, key, sending, error }) => {
              const name = job?.name || file.name;
              const state = error
                ? "failed"
                : sending
                  ? "sending"
                  : job?.state || "ready";
              const pending = sending || waiting(job);
              return (
                <div key={key} className="queue-entry">
                  <div className="row">
                    <FileIcon name={name} />
                    <div>
                      <b>{name}</b>
                      <p className="tiny">
                        {size(job?.inputBytes ?? file.size)}
                        {job?.outputBytes != null &&
                          " → " + size(job.outputBytes)}
                        {job?.durationMs != null &&
                          " · " + job.durationMs + " ms"}
                      </p>
                    </div>
                  </div>
                  <span className={"badge " + state}>
                    {pending ? (
                      <LoaderCircle className="spin" />
                    ) : state === "failed" ? (
                      <AlertCircle />
                    ) : state === "complete" ? (
                      <CheckCircle2 />
                    ) : null}
                    {state}
                  </span>
                  <div className="row wrap">
                    {job?.state === "complete" && kind(name) === "csv" && (
                      <button className="link" onClick={() => inspect(job.id)}>
                        <ScanSearch />
                        Check quality
                      </button>
                    )}
                    {job && (
                      <button
                        className="quiet"
                        onClick={() => open(job.id)}
                        disabled={busy}
                      >
                        Open
                      </button>
                    )}
                    {file &&
                      state === "failed" &&
                      file.size <= 1048576 &&
                      ["csv", "json", "txt"].includes(kind(name)) && (
                        <button
                          className="quiet"
                          onClick={() => edit(file, key)}
                          disabled={busy}
                        >
                          <PenLine />
                          Fix input
                        </button>
                      )}
                    <button
                      title="Remove from queue"
                      aria-label={"Remove " + name + " from queue"}
                      onClick={() => batch.remove(key)}
                      disabled={busy || !!pending}
                    >
                      <X />
                    </button>
                  </div>
                  {(error || job?.error) && (
                    <p className="failed">{error || job.error}</p>
                  )}
                </div>
              );
            })}
          </article>
          <div className="row spread wrap archive-row">
            <p className="tiny">
              The ZIP includes completed files and a JSON report.
              <br />
              Clearing the queue keeps submitted jobs in History.
            </p>
            <button
              className="primary"
              disabled={disabled || !good.length || !!active}
              onClick={batch.zip}
            >
              <FileArchive />
              Download ZIP
            </button>
          </div>
        </>
      ) : (
        <article className="card getting-started">
          <Layers3 />
          <h2>Process several files together</h2>
          <p>
            Add files and select Process queue, or run the demo with orders.csv,
            products.json and notes.txt. You can check the orders for data
            issues and download all three results together.
          </p>
          <button className="primary" onClick={batch.demo} disabled={disabled}>
            <CirclePlay />
            Run demo batch
          </button>
        </article>
      )}
    </>
  );
}

export function Editor({ initial, close, send }) {
  const modal = useRef(null);
  const [type, setType] = useState(kind(initial.file?.name) || "csv");
  const [name, setName] = useState(
    initial.file ? initial.file.name.replace(/\.[^\.]+$/, "") : "pasted",
  );
  const [value, setValue] = useState(initial.text || "");
  const file = new File([value], name.trim() + "." + type);
  const error = !name.trim() ? "Give the file a name." : fileError(file);
  useEffect(() => {
    modal.current.showModal();
  }, []);
  async function fill() {
    const file = examples().find((item) => kind(item.name) === type);
    setValue(await file.text());
  }
  return (
    <dialog ref={modal} className="editor" onClose={close}>
      <div className="row spread">
        <h2>
          <ClipboardPaste />
          {initial.file ? "Fix input" : "Paste data"}
        </h2>
        <button aria-label="Close editor" onClick={close}>
          <X />
        </button>
      </div>
      <p>
        {initial.file
          ? "A corrected file starts a new job. The failed run stays in History."
          : "Enter your own data or load an example and change it before processing."}
      </p>
      <div className="row wrap spread">
        <div className="toggle">
          {["csv", "json", "txt"].map((ext) => (
            <button
              key={ext}
              aria-pressed={type === ext}
              onClick={() => setType(ext)}
            >
              {ext.toUpperCase()}
            </button>
          ))}
        </div>
        <button className="link" onClick={fill}>
          Load example
        </button>
      </div>
      <label className="row title-field">
        Filename{" "}
        <input
          aria-label="Filename"
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
        <span>.{type}</span>
      </label>
      <textarea
        spellCheck={false}
        aria-label="File content"
        value={value}
        placeholder={
          {
            csv: "Item,Quantity\nPen,10\nPen,10",
            json: '{"product":"Pen","quantity":10}',
            txt: "Paste plain text here",
          }[type]
        }
        onChange={(e) => setValue(e.target.value)}
      />
      {value && error && (
        <p className="failed" role="alert">
          {error}
        </p>
      )}
      <div className="row spread wrap">
        <p className="tiny">{size(file.size)} · 1 MiB max</p>
        <button
          className="primary"
          disabled={!!error || !value.trim()}
          onClick={() => {
            close();
            send(file, initial.key);
          }}
        >
          <CirclePlay />
          {initial.file ? "Submit correction" : "Process file"}
        </button>
      </div>
    </dialog>
  );
}
