import { chromium } from "playwright";
import assert from "node:assert/strict";
const browser = await chromium.launch({ channel: "msedge", headless: true });
const name = "UI" + Date.now();
let demo = false;
try {
  const page = await browser.newPage({
    viewport: { width: 1360, height: 900 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(12000);
  const errors = [];
  page.on("pageerror", (e) => {
    console.error(e);
    errors.push(e);
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(0, 300));
  });
  await page.goto("http://localhost:5173");
  await page.getByText("Demo Mode", { exact: true }).waitFor();
  await page.locator(".online").waitFor();
  demo = true;
  await page.locator(".monaco-editor").first().waitFor({ timeout: 60000 });
  await page.screenshot({ path: "desktop.png" });
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.getByText("Launch Workspace").click();
  await page.getByPlaceholder("my-first-function").fill("reset");
  await click("Reset");
  assert.equal(
    await page.getByPlaceholder("my-first-function").inputValue(),
    "",
  );
  await page.getByPlaceholder("my-first-function").fill(name);
  await page.getByLabel("Runtime").selectOption("python3.12");
  await page.getByLabel("Architecture", { exact: true }).selectOption("x86_64");
  await page.getByLabel("Handler", { exact: true }).selectOption("index.main");
  await page.getByLabel(/Memory/).fill("512");
  await page.getByLabel(/Timeout/).fill("15");
  await page.locator(".monaco-editor .view-lines").first().click();
  await page.keyboard.press("Control+a");
  await page.keyboard.insertText(
    'def handle(event):\n    return {"custom":event.get("name")}',
  );
  await click("Create Function");
  await click("Deploy Function");
  await page.getByText(/Demo deployment completed/).waitFor();
  await page.getByLabel(/Manual event/).fill('{"name":"TestRunner"}');
  await click("Invoke");
  await page
    .locator("#architecture pre")
    .filter({ hasText: '"custom": "TestRunner"' })
    .waitFor();
  await page.getByLabel("Approved template").selectOption("api_handler");
  await click("Save configuration");
  await page.getByText(/Draft · UI/).waitFor();
  await click("Deploy Function");
  await page.getByText(/Demo deployment completed/).waitFor();
  await click("Refresh functions");
  await page.getByLabel("Select function").selectOption("");
  await page.getByLabel("Select function").selectOption(name);
  assert.equal(
    await page.getByLabel("Approved template").inputValue(),
    "api_handler",
  );
  await page.locator('.react-flow__node[data-id="api"]').click();
  await click("Configure trigger");
  await click("API Gateway");
  await click("Enable API Gateway");
  await click("Send Request");
  await page.getByText(/HTTP 200/).waitFor();
  await page
    .locator("#architecture pre")
    .filter({ hasText: '"name": "LambdaVerse"' })
    .waitFor();
  await click("Replay");
  const history = page.locator("#monitoring summary");
  await history.first().waitFor();
  await page.locator(".map").screenshot({ path: "architecture.png" });
  await page.getByLabel("Time range").selectOption("6");
  await page.getByLabel("Filter logs").fill("API");
  await history.first().click();
  await click("Copy output");
  await page.getByText("Copied", { exact: true }).waitFor();
  await click("View execution");
  await click("Clear console");
  assert.equal(await history.count(), 0);
  await click("Restore logs");
  await page.getByLabel("Filter logs").fill("");
  await click("Refresh");
  await history.first().waitFor();
  await click("Disable API Gateway");
  page.once("dialog", (d) => d.accept());
  await click("Remove trigger");
  await page
    .getByRole("button", { name: "Remove trigger" })
    .waitFor({ state: "hidden" });
  await page.getByLabel("Approved template").selectOption("s3_handler");
  await click("Deploy Function");
  await page.getByText(/Demo deployment completed/).waitFor();
  await click("Amazon S3");
  await click("Enable Amazon S3");
  await page.locator("input[type=file]").setInputFiles({
    name: "event.json",
    mimeType: "application/json",
    buffer: Buffer.from("{}"),
  });
  await click("Upload file");
  await page
    .locator("#architecture pre")
    .filter({ hasText: '"bytes": 2' })
    .waitFor();
  await history.filter({ hasText: "s3" }).first().waitFor();
  await click("EventBridge");
  await page.getByLabel("Approved template").selectOption("scheduled_handler");
  await click("Deploy Function");
  await page.getByText(/Demo deployment completed/).waitFor();
  await page.getByLabel(/Schedule expression/).fill("rate(1 minute)");
  await click("Enable EventBridge");
  await click("Manual test");
  await history.filter({ hasText: "manual" }).first().waitFor();
  await history
    .filter({ hasText: "schedule" })
    .first()
    .waitFor({ timeout: 85000 });
  await click("Disable EventBridge");
  await page
    .locator("#architecture pre")
    .filter({ hasText: '"scheduled": true' })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.evaluate(() => scrollTo(0, 0));
  await page.waitForTimeout(500);
  await page.screenshot({ path: "mobile.png" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  page.on("dialog", (d) => d.accept());
  await click("Delete");
  await page.getByRole("button", { name: "Create Function" }).waitFor();
  assert.equal(errors.length, 0);
  console.log("Demo browser lifecycle passed");
} finally {
  if (demo)
    await browser
      .contexts()[0]
      .request.delete("http://localhost:5173/local/functions/" + name, {
        data: { confirm: name },
      });
  await browser.close();
}
