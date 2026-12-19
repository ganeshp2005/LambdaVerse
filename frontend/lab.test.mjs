import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { chromium } from "playwright";

const browser = await chromium.launch({ channel: "msedge", headless: true });
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  reducedMotion: "reduce",
});
const base = "http://localhost:5173/local";
const failures = [];
page.setDefaultTimeout(30000);
page.on("pageerror", (error) => failures.push(error.message));
const click = (name) => page.getByRole("button", { name, exact: true }).click();
const name = "lv-reliability-lab";
let created = false;
try {
  assert.equal(
    (await (await page.request.get(base + "/health")).json()).mode,
    "Demo",
  );
  const original = await (await page.request.get(base + "/functions")).json();
  assert(
    !original.some((fn) => fn.name === name),
    "Use an empty lab slot for this test",
  );
  await page.goto("http://localhost:5173/#lab");
  await page.locator(".online").waitFor();
  await page.screenshot({ path: "lab-start.png" });
  const creation = page.waitForResponse(
    (r) =>
      r.url() === base + "/functions" &&
      r.request().method() === "POST" &&
      r.ok(),
  );
  await click("Run experiment");
  created = (await (await creation).json()).name === name;
  await page.getByText("Experiment complete", { exact: true }).waitFor();
  assert.match(
    await page.locator(".lab-findings").innerText(),
    /4 of 5 unique files processed/,
  );
  await page.locator(".lab-results").screenshot({ path: "lab-results.png" });
  await page.locator(".lab-delivery button").nth(1).click();
  await page.getByRole("button", { name: "Trace event" }).first().click();
  await page.locator(".execution-output .run-error").waitFor();
  await click("Repair and retry");
  await page.getByText(/Queue cleared/).waitFor();
  const publishSample = process.argv.includes("--save-sample");
  if (publishSample) await mkdir("../docs", { recursive: true });
  await page.evaluate(() => document.fonts.ready);
  const pdf = await page.pdf({
    preferCSSPageSize: true,
    printBackground: true,
  });
  assert.equal(
    pdf.toString("latin1").match(/\/Type\s*\/Page\b/g)?.length,
    1,
    "The report must fit a single A4 page",
  );
  if (publishSample) await writeFile("../docs/reliability-report.pdf", pdf);
  for (const format of ["CSV", "JSON"]) {
    const download = page.waitForEvent("download");
    await click(format);
    const content = await readFile(await (await download).path(), "utf8");
    if (publishSample)
      await writeFile(
        "../docs/reliability-report." + format.toLowerCase(),
        content,
      );
    if (format === "JSON") {
      const data = JSON.parse(content);
      assert.equal(data.summary.baseline.unique, 3);
      assert.equal(data.summary.policy.calls, 8);
      assert.equal(data.summary.policy.duplicates, 0);
      assert.equal(data.summary.afterRepair.unique, 5);
      assert.deepEqual(data.unresolved, []);
    } else assert.equal(content.split("\r\n").length, 17);
  }
  await click("View monitoring");
  await page.locator("#monitoring summary").first().waitFor();
  assert.equal(await page.locator("#monitoring summary").count(), 15);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await page.getByText("Previous experiment", { exact: true }).waitFor();
  await page.locator(".lab-results").screenshot({ path: "lab-mobile.png" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await page.getByLabel("Traffic scenario").selectOption("repeat");
  await page.getByLabel("Skip duplicate events").uncheck();
  await click("Run experiment");
  await page.getByText("Experiment complete", { exact: true }).waitFor();
  assert.equal(await page.locator(".lab-state.skipped").count(), 0);
  assert.deepEqual(failures, []);
  console.log(
    "Lab comparison, trace, recovery, downloads, monitoring and mobile checks passed",
  );
} finally {
  if (created)
    await page.request.delete(base + "/functions/" + name, {
      data: { confirm: name },
    });
  await browser.close();
}
