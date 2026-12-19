import { useState } from "react";
import {
  Activity,
  ArrowUpRight,
  CheckCircle2,
  CirclePlay,
  AlertCircle,
  Workflow,
  RotateCcw,
  X,
  ChevronRight,
  Cloud,
  HardDrive,
  Timer,
  ArrowRight,
} from "lucide-react";
import { ModuleArt } from "./Art";
import { cloud } from "./client";
import { size, when, waiting } from "./display";

const local = [
  [
    "File upload",
    "HTTP API",
    "The browser sends a UTF-8 file and the duplicate removal setting. The Python API checks the name and file size, then creates a job ID.",
    "POST /api/jobs",
  ],
  [
    "Storage",
    "Local disk",
    "The API saves the original under its job ID, records the queued state and submits the ID to a single background worker.",
    "incoming/<id>",
  ],
  [
    "Processing",
    "Python worker",
    "The worker cleans CSV records, formats JSON or normalizes text. Invalid inputs produce a failed job with an explanation. The server resubmits unfinished jobs on restart.",
    "process_job(store, id)",
  ],
  [
    "Result",
    "File & report",
    "The worker writes the result and saves counts and timings to the job record. The browser checks the state and enables downloads after completion.",
    "GET /api/jobs/<id>/file",
  ],
];
const aws = [
  [
    "File upload",
    "API Gateway",
    "API Gateway checks the access token. The API Lambda checks the owner, validates the upload and assigns a job ID.",
    "POST /jobs",
  ],
  [
    "Storage",
    "Amazon S3",
    "The API writes the input to a private S3 bucket. Only a new object under incoming/ triggers the worker. Generated outputs cannot trigger another run.",
    "s3:ObjectCreated:*",
  ],
  [
    "Processing",
    "AWS Lambda",
    "The worker Lambda receives the S3 notification, looks up the job ID and runs the shared Python processing code. It ignores jobs that are already complete.",
    "file_cloud.worker",
  ],
  [
    "Result",
    "Amazon S3",
    "The worker writes the result under output/ and the record under jobs/. The authenticated browser retrieves the output through the API. Objects have a seven-day expiry policy.",
    "GET /jobs/<id>/file",
  ],
];
function stageValue(job, i) {
  if (!job) return "";
  return [
    size(job.inputBytes),
    job.started
      ? Math.max(0, job.started - job.created) + " ms to start"
      : "Queued",
    job.durationMs != null
      ? job.durationMs + " ms"
      : job.started
        ? "Running"
        : "Waiting",
    job.state === "failed"
      ? "No output"
      : job.state === "complete"
        ? size(job.outputBytes)
        : "Waiting",
  ][i];
}

export function Pipeline({ job, explore, remote = cloud }) {
  const map = remote ? aws : local;
  const detail = !explore;
  const [focus, setFocus] = useState(detail ? 0 : null);
  const [cycle, replay] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [closed, setClosed] = useState(null);
  const running = waiting(job);
  const failed = job?.state === "failed";
  const auto = !detail && job && closed !== job.id;
  const active = playing || (auto && !running);
  const ready = job && !running;
  const Symbol = failed ? AlertCircle : ready ? CheckCircle2 : Activity;
  return (
    <section className={"card pipeline" + (detail ? " expanded" : "")}>
      <div className="row spread section-heading">
        <h2>
          <Workflow />
          Execution pipeline
        </h2>
        <button
          className="quiet"
          onClick={() => {
            replay(cycle + 1);
            setPlaying(true);
          }}
          disabled={!!running}
        >
          {job ? <RotateCcw /> : <CirclePlay />}
          {job ? "Replay" : "Preview flow"}
        </button>
      </div>
      <div className="schematic">
        <div
          key={(job?.id || "preview") + cycle}
          className={
            "modules" +
            (active ? " moving" : "") +
            (failed ? " stopped" : "") +
            (running ? " waiting" : "")
          }
          onAnimationEnd={(e) => {
            if (e.animationName === "trace-end") {
              setPlaying(false);
              setClosed(job?.id);
            }
          }}
        >
          {map.map(([title, label], i) => (
            <button
              key={title}
              className={"module step" + i}
              aria-pressed={focus === i}
              onClick={() => setFocus(focus === i && !detail ? null : i)}
            >
              <ModuleArt index={i} failed={failed} />
              <strong>{title}</strong>
              <span>{failed && i === 3 ? "No output" : label}</span>
              {i < 3 && (
                <span className="connector" aria-hidden="true">
                  <i />
                  <ChevronRight />
                </span>
              )}
            </button>
          ))}
          <span className="end-marker" />
        </div>
      </div>
      {focus != null && (
        <div className="explanation">
          <div className="row spread">
            <h3>
              {map[focus][1]}{" "}
              {job && <small> · {stageValue(job, focus)}</small>}
            </h3>
            {!detail && (
              <button
                aria-label="Close stage details"
                onClick={() => setFocus(null)}
              >
                <X />
              </button>
            )}
            {detail && (
              <button
                className="quiet"
                onClick={() => setFocus((focus + 1) % 4)}
              >
                Next stage
                <ArrowRight />
              </button>
            )}
          </div>
          <p>{map[focus][2]}</p>
          <code>{map[focus][3]}</code>
        </div>
      )}
      {!detail && (
        <div className="pipe-footer row spread">
          <div
            className={"row pipeline-state " + (job?.state || "")}
            role="status"
          >
            <Symbol />
            {job ? (
              <span>
                <b>{job.name}</b> ·{" "}
                {running ? job.state : failed ? "Failed" : "Complete"}
                {job.finished != null &&
                  " in " + Math.max(0, job.finished - job.created) + " ms"}
              </span>
            ) : (
              <span>
                {playing
                  ? "Preview only · No files sent"
                  : "Waiting for a file"}
              </span>
            )}
          </div>
          <div className="row">
            {ready && (
              <button
                className="link view-output"
                onClick={() =>
                  document
                    .getElementById("output")
                    ?.scrollIntoView({ block: "start" })
                }
              >
                View result ↓
              </button>
            )}
            <button className="link" onClick={explore}>
              View architecture
              <ArrowUpRight />
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export function Architecture({ job }) {
  const [remote, setRemote] = useState(cloud);
  const different = remote !== cloud;
  return (
    <>
      <div className="row spread wrap top-actions">
        <div className="toggle">
          <button aria-pressed={!remote} onClick={() => setRemote(false)}>
            <HardDrive />
            Local
          </button>
          <button aria-pressed={remote} onClick={() => setRemote(true)}>
            <Cloud />
            AWS
          </button>
        </div>
        <span className="tiny">
          {different
            ? "Reference diagram only. Your connection stays on " +
              (cloud ? "AWS." : "this computer.")
            : "Connected environment · " + (cloud ? "AWS" : "Local")}
        </span>
      </div>
      <Pipeline
        remote={remote}
        job={different ? null : job}
        key={String(remote)}
      />
      {!different && job && (
        <section className="card trace">
          <div className="section-heading row spread wrap">
            <h2>
              <Timer />
              Job timeline
            </h2>
            <b>{job.name}</b>
          </div>
          {[
            ["Upload accepted", job.created],
            ["Worker started", job.started],
            [
              job.state === "failed" ? "Processing failed" : "Output saved",
              job.finished,
            ],
          ].map(([label, time]) => (
            <div className="trace-row" key={label}>
              <b>{label}</b>
              <span>{time ? when(time) : "Waiting"}</span>
              <code>
                {time ? "+" + Math.max(0, time - job.created) + " ms" : "—"}
              </code>
            </div>
          ))}
          <p className="padding tiny">Job ID · {job.id}</p>
        </section>
      )}
    </>
  );
}
