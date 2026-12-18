import { chromium } from "playwright";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
const dir = mkdtempSync(join(tmpdir(), "latexgpt-test-"));
const sample = join(dir, "Rapporto annuale.pdf");
execFileSync(".venv/bin/python", ["tests/sample.py", sample]);
const browser = await chromium.launch();
try {
  const page = await browser.newPage({
    viewport: { width: 1440, height: 940 },
  });
  const errors = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e);
  });
  page.on("response", (r) => {
    if (!r.ok() && !r.url().endsWith("/compile"))
      errors.push(r.status() + " " + r.url());
  });
  const snap = async (name) => {
    if (process.env.SCREENSHOTS)
      await page.screenshot({
        path: join(process.env.SCREENSHOTS, name + ".png"),
      });
  };
  const click = (id) => page.click("#" + id);
  const ready = () => page.waitForSelector("#pdf:enabled");
  await page.goto("http://127.0.0.1:3210");
  await page.waitForSelector("#account:enabled");
  if (!process.env.LIVE) {
    await page.route("**/status", (route) => route.fulfill({ body: "true" }));
    await page.reload();
    await page.waitForSelector(".online");
    await page.route("**/ai", (route) =>
      route.fulfill({
        json: {
          message: "Propongo una modifica al titolo.",
          changes: [{ id: "1.2", old: "solare", new: "pulita" }],
        },
      }),
    );
  }
  await page.keyboard.press("Tab");
  assert(await page.locator("#brand:focus-visible").count());
  await snap("home");
  await page.setInputFiles("#file", sample);
  await ready();
  await page.fill(
    "#request",
    "Nel titolo sostituisci solo “solare” con “pulita”.",
  );
  await click("send");
  await page.waitForSelector("#proposal", { timeout: 160000 });
  await page.waitForTimeout(500);
  await snap("review");
  await page.reload();
  await click("resume");
  await page.waitForSelector("#proposal");
  await page.click("#proposal .primary");
  await page.waitForSelector("#proposal", { state: "hidden", timeout: 8000 });
  await ready();
  await page.waitForTimeout(1200);
  await snap("editor");
  async function download() {
    const waiting = page.waitForEvent("download");
    await click("pdf");
    return readFileSync(await (await waiting).path());
  }
  const modified = await download();
  assert.notDeepEqual(modified, readFileSync(sample));
  execFileSync(".venv/bin/python", ["tests/verify.py", sample], {
    input: modified,
  });
  await click("original");
  await ready();
  assert.deepEqual(await download(), readFileSync(sample));
  await click("undo");
  await ready();
  assert.deepEqual(await download(), readFileSync(sample));
  await click("brand");
  await click("create");
  await ready();
  await click("showCode");
  const content = await page.inputValue("#source");
  await page.fill(
    "#source",
    content.replace("\\null", "\\commandthatdoesnotexist"),
  );
  await page.waitForSelector("#message");
  assert(await page.isDisabled("#pdf"));
  await page.fill("#source", content.replace("\\null", "Ciao"));
  await ready();
  await page.reload();
  await click("archive");
  await page.waitForSelector("#library[open]");
  await snap("archive");
  await page.fill("#filter", "Rapporto");
  await page.click("#records button:first-child");
  await ready();
  assert((await page.innerText("#thread")).includes("pulita"));
  await page.setViewportSize({ width: 390, height: 844 });
  await snap("mobile");
  await click("viewTab");
  await page.waitForSelector("canvas");
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  );
  await snap("mobile-pdf");
  await click("archive");
  await page.keyboard.press("Escape");
  assert(await page.locator("#archive:focus").count());
  assert.deepEqual(errors, []);
  console.log("OK");
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
