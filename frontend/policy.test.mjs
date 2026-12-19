import test from "node:test";
import assert from "node:assert/strict";
import {
  scenarios,
  prepareLab,
  newExperiment,
  runExperiment,
  repairExperiment,
  evidence,
} from "./src/services/experiment.js";

const noop = () => {};
async function simulate(path, method, data) {
  assert.equal(method, "POST");
  const injected = path.endsWith("/invoke");
  if (injected) {
    assert.equal(data.source, "manual");
    assert.equal(data.input.Records[0].s3.object.size, undefined);
  } else {
    assert.equal(path, "/upload");
    assert(atob(data.data).includes(data.file.slice(-5, -4)));
  }
  return {
    id: crypto.randomUUID(),
    ok: !injected,
    duration: 1,
    source: injected ? "manual" : "s3",
  };
}

for (const scenario of Object.keys(scenarios)) {
  test(scenario + " · retry limits, duplicate policy and repair", async () => {
    for (const retries of [0, 1, 2, 3])
      for (const dedup of [false, true]) {
        const report = newExperiment({ scenario, retries, dedup });
        const delays = [];
        await runExperiment(report, simulate, noop, (ms) => delays.push(ms));
        const {
          summary: { baseline, policy },
          total,
        } = evidence(report);
        const [distinct, firstSuccess, temporary, persistent] = {
          mixed: [5, 3, 1, 1],
          repeat: [3, 3, 0, 0],
          retry: [6, 3, 3, 0],
          clean: [6, 6, 0, 0],
        }[scenario];
        assert.equal(total, distinct);
        assert.equal(baseline.calls, 6);
        assert.equal(baseline.unique, firstSuccess);
        assert.equal(policy.unique, firstSuccess + (retries ? temporary : 0));
        assert.equal(policy.duplicates, dedup ? 0 : 6 - distinct);
        assert.equal(
          policy.retries,
          persistent * retries + (retries ? temporary : 0),
        );
        assert.equal(policy.calls, (dedup ? distinct : 6) + policy.retries);
        assert.equal(policy.errors, persistent * (retries + 1) + temporary);
        assert.deepEqual(delays, [
          ...Array(retries ? temporary : 0).fill(250),
          ...[250, 500, 1000].slice(0, persistent * retries),
        ]);
        await repairExperiment(report, simulate, noop);
        assert.equal(evidence(report).summary.afterRepair.unique, total);
        assert.deepEqual(evidence(report).unresolved, []);
        await repairExperiment(
          report,
          () => assert.fail("Redrove an already successful event"),
          noop,
        );
      }
  });
}

test("AWS mode never receives experiment writes", async () => {
  const calls = [];
  await assert.rejects(
    prepareLab(async (path) => {
      calls.push(path);
      return { mode: "AWS" };
    }),
    /Demo Mode/,
  );
  assert.deepEqual(calls, ["/health"]);
});

test("Existing unrelated functions are left alone", async () => {
  await assert.rejects(
    prepareLab(async (path, method) => {
      assert(!method);
      return path === "/health"
        ? { mode: "Demo" }
        : [{ name: "lv-reliability-lab", description: "my work" }];
    }),
    /changed/,
  );
});

test("Transport errors interrupt the run instead of counting as injected failures", async () => {
  const report = newExperiment({ scenario: "mixed", dedup: true, retries: 1 });
  await assert.rejects(
    runExperiment(
      report,
      () => {
        throw Error("offline");
      },
      noop,
      noop,
    ),
    /offline/,
  );
  assert.equal(report.complete, false);
  assert.equal(report.baseline[0].attempts.length, 0);
});
