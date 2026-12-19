export const kind = (name) => name?.split(".").pop().toLowerCase();
export const size = (n) =>
  n < 1024
    ? n + " B"
    : n < 1048576
      ? (n / 1024).toFixed(1) + " KB"
      : (n / 1048576).toFixed(2) + " MB";
export const waiting = (job) =>
  job && ["queued", "processing"].includes(job.state);
export const when = (stamp) =>
  new Date(stamp).toLocaleString(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    second: "2-digit",
  });
export function metrics(jobs) {
  const completed = jobs.filter((j) => j.state === "complete");
  const failed = jobs.filter((j) => j.state === "failed").length;
  const resolved = completed.length + failed;
  const durations = completed.map((j) => j.durationMs).sort((a, b) => a - b);
  return {
    completed,
    failed,
    pending: jobs.length - resolved,
    rate: resolved
      ? Math.round((completed.length / resolved) * 1000) / 10 + "%"
      : "—",
    p95: durations.length
      ? durations[Math.ceil(durations.length * 0.95) - 1] + " ms"
      : "—",
    bytes: jobs.reduce((n, j) => n + j.inputBytes, 0),
  };
}
