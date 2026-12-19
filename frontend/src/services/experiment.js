// The lab orchestrates real calls to the local demo API. A logical event can
// have more than one delivery, and each delivery may need several attempts.
export const scenarios = {
  mixed: {
    title: "Mixed traffic",
    description: "One repeat, one temporary fault and one persistent fault.",
    deliveries: ["A", "B", "A", "C", "D", "E"],
    faults: { B: "temporary", D: "persistent" },
  },
  retry: {
    title: "Temporary faults",
    description:
      "Three events are missing their file size on the first attempt.",
    deliveries: ["A", "B", "C", "D", "E", "F"],
    faults: { A: "temporary", C: "temporary", F: "temporary" },
  },
  repeat: {
    title: "Duplicate deliveries",
    description: "Six deliveries carry only three distinct event IDs.",
    deliveries: ["A", "A", "B", "A", "C", "B"],
    faults: {},
  },
  clean: {
    title: "No faults",
    description: "Six different files arrive with complete metadata.",
    deliveries: ["A", "B", "C", "D", "E", "F"],
    faults: {},
  },
};

const worker = {
  name: "lv-reliability-lab",
  description: "LambdaVerse reliability lab / file processor",
  runtime: "python3.13",
  architecture: "arm64",
  template: "s3_handler",
  memory: 256,
  timeout: 5,
  handler: "index.handler",
};

export async function prepareLab(request) {
  const health = await request("/health");
  if (health.mode !== "Demo")
    throw Error("This experiment only runs in Demo Mode.");
  const functions = await request("/functions");
  const existing = functions.find((f) => f.name === worker.name);
  const path = "/functions/" + worker.name;
  if (existing) {
    const same = (config) =>
      config &&
      !config.code &&
      Object.entries(worker).every(([k, v]) => config[k] === v);
    if (
      !same(existing) ||
      (existing.live && !same(existing.live)) ||
      existing.status !== "Active" ||
      !existing.triggers.s3?.enabled ||
      existing.triggers.schedule?.enabled
    ) {
      throw Error(
        "The lab function was changed. Check lv-reliability-lab in Functions and restore the original S3 template and trigger, or remove it after saving your work.",
      );
    }
    return existing;
  }
  if (functions.length >= 5)
    throw Error(
      "The lab needs one free demo function slot. Review your five functions before retrying.",
    );
  await request("/functions", "POST", worker);
  const deployed = await request(path + "/deploy", "POST", {});
  if (deployed.status !== "Active")
    throw Error("The lab worker did not become active.");
  return request(path + "/triggers", "POST", { type: "s3", enabled: true });
}

export function newExperiment(settings) {
  const scenario = scenarios[settings.scenario];
  return {
    id: crypto.randomUUID(),
    started: Date.now(),
    worker: worker.name,
    mode: "Local demo",
    settings: { ...settings },
    complete: false,
    events: scenario.deliveries.map((key, i) => ({
      key,
      number: i + 1,
      file: "sample-" + key + ".txt",
      fault: scenario.faults[key] || "none",
      duplicate: scenario.deliveries.indexOf(key) !== i,
    })),
    baseline: [],
    policy: [],
    repairs: [],
  };
}

function execute(request, event, malformed) {
  // Inject a malformed notification through the manual test path. A normal
  // upload always has a size, so never label the injection as an S3 upload.
  if (malformed)
    return request("/functions/" + worker.name + "/invoke", "POST", {
      source: "manual",
      input: { Records: [{ s3: { object: { key: event.file } } }] },
    });
  const content = "LambdaVerse sample " + event.key + "\n";
  return request("/upload", "POST", {
    id: worker.name,
    file: event.file,
    data: btoa(content),
  });
}

export async function runExperiment(report, request, update, wait) {
  for (const arm of ["baseline", "policy"]) {
    const acknowledged = new Set();
    const retries = arm === "policy" ? report.settings.retries : 0;
    for (const event of report.events) {
      const item = { ...event, attempts: [], state: "running" };
      report[arm].push(item);
      if (
        arm === "policy" &&
        report.settings.dedup &&
        acknowledged.has(event.key)
      ) {
        item.state = "skipped";
        update(report, arm, item);
        continue;
      }
      for (let i = 0; i <= retries; i++) {
        const delay = i ? 250 * 2 ** (i - 1) : 0;
        if (delay) {
          item.state = "waiting";
          item.delay = delay;
          update(report, arm, item);
          await wait(delay);
        }
        item.state = "running";
        update(report, arm, item);
        const injected =
          event.fault === "persistent" ||
          (event.fault === "temporary" && i === 0);
        const row = await execute(request, event, injected);
        item.attempts.push({ ...row, injected, delay });
        if (row.ok) {
          acknowledged.add(event.key);
          item.state = i ? "recovered" : "success";
          break;
        }
        if (i === retries) item.state = "failed";
      }
      update(report, arm, item);
    }
  }
  report.complete = true;
  report.finished = Date.now();
  return report;
}

export function failedEvents(report) {
  const resolved = new Set(
    [...report.policy, ...report.repairs]
      .filter((item) => item.attempts.at(-1)?.ok)
      .map((item) => item.key),
  );
  return report.policy.filter(
    (item) => item.state === "failed" && !resolved.has(item.key),
  );
}

export async function repairExperiment(report, request, update) {
  for (const event of failedEvents(report)) {
    const row = await execute(request, event, false);
    report.repairs.push({
      ...event,
      state: row.ok ? "recovered" : "failed",
      attempts: [{ ...row, injected: false, delay: 0 }],
    });
    update(report, "repairs", report.repairs.at(-1));
  }
}

export function summarize(items) {
  const runs = items.flatMap((item) => item.attempts);
  const times = runs.map((run) => run.duration).sort((a, b) => a - b);
  const processed = items.filter((item) => item.attempts.at(-1)?.ok);
  const unique = new Set(processed.map((item) => item.key)).size;
  return {
    unique,
    duplicates: processed.length - unique,
    calls: runs.length,
    errors: runs.filter((run) => !run.ok).length,
    retries: items.reduce(
      (n, item) => n + Math.max(0, item.attempts.length - 1),
      0,
    ),
    p95: times[Math.ceil(times.length * 0.95) - 1] ?? null,
  };
}

export function evidence(report) {
  const total = new Set(report.events.map((event) => event.key)).size;
  return {
    ...report,
    total,
    method:
      "Demo S3 uploads with manual missing-size notifications for fault injection. Delays are client-side backoff. P95 is nearest-rank local handler duration in ms.",
    summary: {
      baseline: summarize(report.baseline),
      policy: summarize(report.policy),
      afterRepair: summarize([...report.policy, ...report.repairs]),
    },
    unresolved: failedEvents(report).map((event) => event.file),
  };
}

export function csv(report) {
  const rows = [
    [
      "run_id",
      "mode",
      "scenario",
      "retry_limit",
      "deduplicate",
      "phase",
      "delivery",
      "file",
      "fault",
      "state",
      "attempt",
      "request_id",
      "source",
      "injected",
      "ok",
      "delay_ms",
      "handler_ms",
      "utc",
    ],
  ];
  for (const phase of ["baseline", "policy", "repairs"]) {
    for (const item of report[phase]) {
      const base = [
        report.id,
        "local demo",
        report.settings.scenario,
        report.settings.retries,
        report.settings.dedup,
        phase,
        item.number,
        item.file,
        item.fault,
        item.state,
      ];
      if (!item.attempts.length)
        rows.push([...base, 0, "", "", "", "", "", "", ""]);
      item.attempts.forEach((run, i) =>
        rows.push([
          ...base,
          i + 1,
          run.id,
          run.source,
          run.injected,
          run.ok,
          run.delay,
          run.duration,
          new Date(run.time).toISOString(),
        ]),
      );
    }
  }
  return rows.map((row) => row.join(",")).join("\r\n");
}
