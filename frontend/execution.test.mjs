import { chromium } from "playwright";
import assert from "node:assert/strict";

const browser = await chromium.launch({ channel: "msedge" });
const name = "Trace" + Date.now();
const base = "http://localhost:5173/local";
let created = false;
const page = await browser.newPage({
  viewport: { width: 1366, height: 768 },
  reducedMotion: "no-preference",
});
page.setDefaultTimeout(20000);
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
async function post(path, data) {
  const response = await page.request.post(base + path, { data });
  assert.equal(response.status(), 200, await response.text());
}
async function visible(selector) {
  const box = await page.locator(selector).boundingBox();
  assert(
    box && box.y >= 66 && box.y + box.height <= page.viewportSize().height,
    selector + " outside screen " + JSON.stringify(box),
  );
}
try {
  assert.equal(
    (await (await page.request.get(base + "/health")).json()).mode,
    "Demo",
  );
  await post("/functions", {
    name,
    description: "Output visibility test",
    handler: "index.handler",
    template: "s3_handler",
    memory: 256,
    timeout: 5,
    runtime: "python3.13",
    architecture: "arm64",
  });
  created = true;
  await post("/functions/" + name + "/deploy", {});
  await post("/functions/" + name + "/triggers", { type: "s3", enabled: true });
  await page.goto("http://localhost:5173");
  await page.locator(".online").waitFor();
  await page.getByLabel("Select function").selectOption(name);
  const click = (label) =>
    page.getByRole("button", { name: label, exact: true }).click();
  const output = page.locator("#architecture pre");
  await click("Invoke");
  await output.filter({ hasText: "hello.txt" }).waitFor();
  await click("Try with hello.txt");
  await page.locator(".run-success").filter({ hasText: "Amazon S3" }).waitFor();
  assert.equal(JSON.parse(await output.innerText()).bytes, 19);
  await page
    .locator(".trace .current")
    .filter({ hasText: "Amazon S3" })
    .waitFor();
  await visible(".map");
  await visible("#architecture pre");
  await page.screenshot({ path: "execution-desktop.png" });
  await page.locator(".trace .current").filter({ hasText: "Output" }).waitFor();
  await click("Replay");
  await page
    .locator(".map animateMotion")
    .first()
    .waitFor({ state: "attached" });
  await page
    .locator(".trace .current")
    .filter({ hasText: "AWS Lambda" })
    .waitFor();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.reload();
  await output.filter({ hasText: "hello.txt" }).waitFor();
  await click("Run sample upload");
  await page
    .locator(".trace .current")
    .filter({ hasText: "Amazon S3" })
    .waitFor();
  await visible(".map");
  await visible("#architecture pre");
  await page.screenshot({ path: "execution-mobile.png" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  assert.deepEqual(errors, []);
  console.log(
    "Sample file, manual invocation, animated path, replay, reload and viewport checks passed",
  );
} finally {
  if (created)
    await page.request.delete(base + "/functions/" + name, {
      data: { confirm: name },
    });
  await browser.close();
}
