import assert from "node:assert/strict";
import { chromium } from "playwright";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createInterface } from "node:readline";
import { mkdtemp, readFile, rmdir } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { unzipSync, strFromU8 } from "fflate";
import { dataset, inspectRows, profile, asCsv } from "./src/files/quality.js";

const data = dataset(
  'id,Value\r\n"q,""x""",0\r\n"hello\nthere",0\r\nx,0\r\ny,3\r\nz,\r\n',
);
const field = profile(data, 1);
assert.deepEqual(field.range, [-1.125, 1.875]);
const checks = inspectRows(data, field, {
  column: 1,
  required: true,
  unusual: true,
  min: "",
  max: "",
});
assert.equal(checks.flagged.length, 2);
assert.deepEqual(dataset(asCsv(data.header, checks.all)).rows, data.rows);
assert.equal(
  profile(dataset("Code\r\n0001234567890123456789\r\n"), 0).count,
  0,
);

const dir = await mkdtemp(join(tmpdir(), "lv-features-"));
const server = spawn(
  "python",
  ["../run_project.py", "--port", "0", "--data", dir],
  { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] },
);
const lines = createInterface({ input: server.stdout });
const [line] = await once(lines, "line");
const url = line.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
assert(url);
const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({
  viewport: { width: 1366, height: 850 },
  reducedMotion: "reduce",
});
const errors = [];
page.on("pageerror", (err) => {
  errors.push(err.message);
  console.error(err.message);
});
page.setDefaultTimeout(12000);
const button = (name) => page.getByRole("button", { name, exact: true });
const click = (name) => button(name).click();
const go = async (name) => {
  await page.getByRole("link", { name, exact: true }).click();
  await page.locator("nav a[aria-current]").filter({ hasText: name }).waitFor();
};
const get = async (name) => {
  const ev = page.waitForEvent("download");
  await click(name);
  return readFile(await (await ev).path());
};
const desktop = async (name) => {
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.evaluate(() => {
    window.scrollTo(0, 0);
  });
  await page.mouse.move(1, 1);
  await page.screenshot({ path: "files-" + name + ".png", fullPage: true });
};
const mobile = async (name) => {
  for (const width of [320, 390, 800, 1120]) {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Page overflow in " + name + " at " + width,
    );
    if (width === 390)
      await page.screenshot({
        path: "files-mobile-" + name + ".png",
        fullPage: true,
      });
  }
  await page.setViewportSize({ width: 1366, height: 850 });
};
const file = (name, content) => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.from(content),
});
try {
  await page.goto(url);
  await page.locator(".connected").waitFor();
  await click("Run demo batch");
  await page.getByText("3 of 3 finished").waitFor();
  assert.equal(await page.locator(".queue-entry .complete").count(), 3);
  await page.reload();
  await page.getByText("3 of 3 finished").waitFor();
  await desktop("batch");
  await mobile("batch");
  const zipped = unzipSync(await get("Download ZIP"));
  assert.deepEqual(Object.keys(zipped), [
    "01-orders.csv",
    "02-products.json",
    "03-notes.txt",
    "report.json",
  ]);
  assert.equal(
    JSON.parse(strFromU8(zipped["report.json"])).completed[0].stats[
      "Rows kept"
    ],
    16,
  );
  assert.equal(
    JSON.parse(strFromU8(zipped["02-products.json"])).products.length,
    2,
  );
  assert.equal(dataset(strFromU8(zipped["01-orders.csv"])).rows.length, 16);
  assert(strFromU8(zipped["03-notes.txt"]).includes("Stock updated daily.\n"));
  await click("Check quality");
  await page.locator(".quality-ring").waitFor();
  const report = JSON.parse(await get("Review report"));
  assert.deepEqual(
    [report.records, report.accepted, report.flagged],
    [16, 13, 3],
  );
  assert.deepEqual(
    report.issues.map((e) => e.record),
    [5, 9, 13],
  );
  assert.equal(dataset((await get("Accepted CSV")).toString()).rows.length, 13);
  await click("Review");
  assert.equal(await page.locator(".review tbody tr").count(), 3);
  await desktop("quality");
  await mobile("quality");
  await page.getByLabel("Search records").fill("outlier");
  assert.equal(await page.locator(".review tbody tr").count(), 1);
  await click("Inspect record 9");
  await page.screenshot({ path: "files-approval.png" });
  await click("Accept this record");
  const reviewed = JSON.parse(await get("Review report"));
  assert.deepEqual(
    [reviewed.accepted, reviewed.flagged, reviewed.approved],
    [14, 2, 1],
  );
  assert.equal(reviewed.issues[1].approved, true);
  assert.equal(dataset((await get("Accepted CSV")).toString()).rows.length, 14);
  await click("Accepted");
  await click("Inspect record 9");
  await click("Undo approval");
  await click("Review");
  await click("Inspect record 9");
  await click("Accept this record");
  await page.getByLabel("Search records").fill("");
  await page.getByLabel("Flag statistical outliers").uncheck();
  assert.equal(JSON.parse(await get("Review report")).approved, 0);
  assert.equal(await page.locator(".review tbody tr").count(), 2);
  await page.getByLabel("Maximum").fill("2000");
  assert.equal(await page.locator(".review tbody tr").count(), 4);
  await page.getByLabel("Minimum").fill("2100");
  assert(await button("Accepted CSV").isDisabled());
  await page.getByLabel("Analysis column").selectOption({ label: "Units" });
  await click("All rows");
  await click("Next page");
  assert.equal(await page.locator(".review tbody tr").count(), 4);
  await go("Workspace");
  await desktop("console");
  await go("Batch queue");
  await click("Clear queue");
  await go("Workspace");
  await page
    .locator("input[type=file]")
    .setInputFiles([
      file("one.txt", "Hello  "),
      file("broken.json", '{"bad":}'),
      file("one.txt", "World"),
    ]);
  await click("Process queue (3)");
  await page.getByText("3 of 3 finished").waitFor();
  assert.equal(await page.locator(".queue-entry .failed.badge").count(), 1);
  const mixed = unzipSync(await get("Download ZIP"));
  assert.equal(strFromU8(mixed["01-one.txt"]), "Hello\n");
  assert.equal(strFromU8(mixed["02-one.txt"]), "World\n");
  await click("Fix input");
  await page.getByLabel("File content").fill('{"bad":false}');
  await click("Submit correction");
  await page.getByText("3 complete", { exact: true }).waitFor();
  await click("Clear queue");
  await go("Workspace");
  await click("Paste data");
  await click("JSON");
  await click("Load example");
  await page.getByLabel("File content").fill('{"x":}');
  await page.screenshot({ path: "files-editor.png" });
  await click("Process file");
  await page.locator(".result .failed").waitFor();
  await click("Fix input");
  await page.getByLabel("File content").fill('{"x":7}');
  await click("Submit correction");
  await page.locator(".result .complete").waitFor();
  assert.equal(JSON.parse(await get("Download file")).x, 7);
  const big =
    "Code,Qty\n" +
    Array.from({ length: 230 }, (_, i) => "part_" + i + ",3").join("\n") +
    "\nlast,";
  await page.locator("input[type=file]").setInputFiles(file("big.csv", big));
  await click("Process file");
  await page.locator(".result h3").filter({ hasText: "big.csv" }).waitFor();
  await click("Check quality");
  await page.locator(".quality-ring").waitFor();
  const extended = JSON.parse(await get("Review report"));
  assert.equal(extended.records, 231);
  assert.equal(extended.issues[0].record, 231);
  await click("Run orders example");
  await page.getByText("81.3%", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "Advanced workflows passed. Verified demo bundle, mixed batches, retry, editing, full-file quality checks, rule changes, exports and responsive layouts.",
  );
} catch (e) {
  console.error(
    page.url(),
    (await page.locator("body").innerText()).slice(-1200),
  );
  throw e;
} finally {
  // This server has its own per-test temporary directory and ephemeral port.
  for (const job of await (await fetch(url + "api/jobs")).json()) {
    await fetch(url + "api/jobs/" + job.id, {
      method: "DELETE",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ confirm: job.id }),
    });
  }
  await browser.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  for (const folder of ["incoming", "output", "jobs"])
    await rmdir(join(dir, folder)).catch(() => {});
  await rmdir(dir).catch(() => {});
}
