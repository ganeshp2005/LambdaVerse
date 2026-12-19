import { chromium } from "playwright";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdtemp, readFile, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";

const dir = await mkdtemp(join(tmpdir(), "lv-processor-"));
const server = spawn(
  "python",
  ["../run_project.py", "--port", "0", "--data", dir],
  { windowsHide: true, stdio: ["ignore", "pipe", "inherit"] },
);
const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  const lines = createInterface({ input: server.stdout });
  const [urlLine] = await once(lines, "line");
  const url = urlLine.match(/http:\/\/127\.0\.0\.1:\d+\//)?.[0];
  assert(url);
  const page = await browser.newPage({
    viewport: { width: 1366, height: 850 },
    reducedMotion: "reduce",
  });
  const errors = [];
  page.setDefaultTimeout(7500);
  const go = async (name) => {
    await page.getByRole("link", { name, exact: true }).click();
    await page
      .locator('nav [aria-current="page"]')
      .filter({ hasText: name })
      .waitFor();
  };
  page.on("pageerror", (err) => errors.push(err.message));
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const fits = async (width) => {
    await page.setViewportSize({ width, height: 844 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Page overflow at " + width + " px",
    );
  };
  const download = async (name) => {
    const event = page.waitForEvent("download");
    await click(name);
    return readFile(await (await event).path(), "utf8");
  };
  async function upload(name, content) {
    await page.locator("input[type=file]").setInputFiles({
      name,
      mimeType: "text/plain",
      buffer: Buffer.from(content),
    });
    await click("Process file");
    await page.locator(".result h3").filter({ hasText: name }).waitFor();
  }
  await page.goto(url);
  await page.locator(".connected").waitFor();
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: "files-start.png", fullPage: true });
  for (const w of [320, 768, 855, 1024]) await fits(w);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "files-mobile-start.png", fullPage: true });
  await page.setViewportSize({ width: 1366, height: 850 });
  await click("How it works");
  await click("Close");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("Preview flow");
  await page.locator(".modules.moving").waitFor();
  assert(
    await page.evaluate(() =>
      document.getAnimations().some((a) => a.animationName === "packet"),
    ),
  );
  await page.locator(".modules.moving").waitFor({ state: "detached" });
  await page.locator(".step1").click();
  await page.getByText("incoming/<id>").waitFor();
  await click("Close stage details");
  await click("Try sample CSV");
  await page.locator(".result .complete").waitFor();
  await page.locator(".modules.moving").waitFor();
  await click("Replay");
  assert.equal(await page.locator(".modules.moving").count(), 1);
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".modules.moving").waitFor({ state: "detached" });
  await click("View result ↓");
  assert.equal(await page.locator('[data-change="Duplicate"]').count(), 2);
  assert.equal(await page.locator('[data-change="Removed"]').count(), 1);
  const sample = await download("Download file");
  assert.equal(
    sample,
    "Product,City,Units\r\nNotebook,Chennai,12\r\nPen,Pune,40\r\nMarker,Delhi,18\r\nFolder,Mumbai,25\r\n",
  );
  const report = JSON.parse(await download("Save report"));
  assert.equal(report.stats["Duplicates removed"], 2);
  assert.equal(report.stats["Blank rows removed"], 1);
  assert.equal(report.stats["Rows kept"], 4);
  await click("Original");
  assert((await page.locator("pre").innerText()).includes(" Pen, Pune"));
  await click("Processed");
  await click("Compare");
  assert.equal(await page.locator(".preview.after tr").count(), 5);
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "files-result.png", fullPage: true });
  const pdf = await page.pdf({ format: "A4", printBackground: true });
  assert(pdf.length > 1000);
  await fits(390);
  assert(
    await page
      .locator(".before .table-scroll")
      .evaluate((el) => el.scrollWidth <= el.clientWidth),
    "The phone sample must show all change labels",
  );
  await page.screenshot({ path: "files-mobile-result.png", fullPage: true });
  await fits(320);
  await page.setViewportSize({ width: 1366, height: 850 });
  await page.reload();
  await page.locator(".result .complete").waitFor();
  assert.equal(await download("Download file"), sample);
  await upload("notes.txt", "Hello  \r\nworld!  ");
  await page.locator(".result .complete").waitFor();
  assert.equal(await download("Download file"), "Hello\nworld!\n");
  await upload("invalid.json", '{"bad":}');
  await page.getByText(/JSON line/).waitFor();
  await upload("data.json", '{"number":12345678901234567890}');
  await page.locator(".result .complete").waitFor();
  assert.equal(
    await download("Download file"),
    '{\n  "number": 12345678901234567890\n}\n',
  );
  await go("Analytics");
  assert.equal(await page.locator(".plot button").count(), 3);
  await click("Total");
  await page.screenshot({ path: "files-analytics.png", fullPage: true });
  await click("JSON");
  assert.equal(await page.locator(".plot button").count(), 1);
  await page.locator(".plot button").click();
  await page.locator(".result h3").filter({ hasText: "data.json" }).waitFor();
  await go("Analytics");
  await fits(320);
  await page.setViewportSize({ width: 1366, height: 850 });
  await go("Architecture");
  await click("AWS");
  await page.locator(".step2").click();
  await page.getByText(/worker Lambda receives/).waitFor();
  await page.screenshot({ path: "files-architecture.png", fullPage: true });
  await click("Local");
  await fits(320);
  await go("History");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.getByLabel("Filter status").selectOption("failed");
  assert.equal(await page.locator(".entry").count(), 1);
  await page.getByLabel("Filter status").selectOption("");
  await page.getByLabel("Search filenames").fill("inventory");
  assert.equal(await page.locator(".entry").count(), 1);
  await page.getByLabel("Search filenames").fill("");
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.screenshot({ path: "files-mobile.png", fullPage: true });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  page.on("dialog", (d) => d.accept());
  for (const name of [
    "notes.txt",
    "invalid.json",
    "data.json",
    "inventory.csv",
  ]) {
    await click("Delete " + name);
    await page
      .getByRole("button", { name: "Delete " + name })
      .waitFor({ state: "detached" });
  }
  assert.equal(await page.locator(".entry").count(), 0);
  await go("Workspace");
  await page.locator("button.json").click();
  await page.locator(".result .complete").waitFor();
  assert.equal(JSON.parse(await download("Download file")).products.length, 2);
  await click("View sample files");
  await page.locator("button.txt").click();
  await page.locator(".result h3").filter({ hasText: "notes.txt" }).waitFor();
  await page.locator(".result .complete").waitFor();
  assert((await download("Download file")).startsWith("Campus store notes\n"));
  await page.getByRole("checkbox").uncheck();
  await click("Try sample CSV");
  await page
    .locator(".result h3")
    .filter({ hasText: "inventory.csv" })
    .waitFor();
  await page.locator(".result .complete").waitFor();
  assert.equal(await page.locator(".after tr").count(), 7);
  assert.equal(await page.locator('[data-change="Duplicate"]').count(), 0);
  await upload("quoted.csv", 'Name;Text\n"One";"He said ""hi""\nMore"\n');
  await page.locator(".result .complete").waitFor();
  assert.equal(await page.locator(".before tr").count(), 2);
  assert.equal(
    await page.locator(".after tr:last-child td").last().textContent(),
    'He said "hi"\nMore',
  );
  await go("History");
  for (const name of [
    "quoted.csv",
    "products.json",
    "inventory.csv",
    "notes.txt",
  ]) {
    await click("Delete " + name);
    await page
      .getByRole("button", { name: "Delete " + name })
      .waitFor({ state: "detached" });
  }
  assert.equal(await page.locator(".entry").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Files UI passed: animation, samples, CSV comparisons, analytics, architecture, uploads, exact downloads, errors, reports, reload, history, mobile and cleanup",
  );
} finally {
  await browser.close();
  if (server.exitCode === null) {
    server.kill();
    await once(server, "exit");
  }
  for (const folder of ["incoming", "output", "jobs"])
    await rmdir(join(dir, folder)).catch(() => {});
  await rmdir(dir).catch(() => {});
}
