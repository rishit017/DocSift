import { chromium } from "playwright";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { mkdirSync } from "node:fs";
mkdirSync(".local", { recursive: true });
const browser = await chromium.launch({
  channel: process.env.CHANNEL || "chrome",
  headless: true,
});
const page = await browser.newPage({
  viewport: { width: 1440, height: 900 },
  reducedMotion: "reduce",
});
page.setDefaultTimeout(12500);
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
page.on("console", (m) => {
  if (m.type() === "error") console.log(m.text().slice(0, 250));
});
const shot = async (name: string) => {
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({ path: ".local/" + name + ".png" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "overflow " + name,
  );
};
const click = (s: string) => page.getByText(s, { exact: true }).first().click();
const btn = (name: string) => page.getByRole("button", { name, exact: true });
const label = (s: string) => page.getByLabel(s, { exact: true });
const email = randomUUID() + "@example.org",
  pw = randomUUID();
try {
  await page.goto("http://127.0.0.1:5173/", { waitUntil: "networkidle" });
  await shot("home");
  await btn("Product").focus();
  await page.keyboard.press("ArrowDown");
  await page.locator("#products a").first().waitFor();
  await page.keyboard.press("Escape");
  await page.locator("#products").waitFor({ state: "hidden" });
  await page.locator(".selector button").first().focus();
  await page.keyboard.press("ArrowDown");
  await page.getByRole("heading", { name: "Read printed text" }).waitFor();
  await page.locator(".heroActions a[href='#sample']").click();
  await page.getByLabel("March 4, 2025").check();
  assert.equal(await label("Receipt date").inputValue(), "2025-03-04");
  await btn("Confirm and preview row").click();
  await btn("Date confirmed").waitFor();
  await btn("Reset").click();
  assert.equal(await label("Receipt date").inputValue(), "2025-04-03");
  await label("Receipt date").fill("2025-03-04");
  await btn("Confirm and preview row").click();
  await page
    .getByText("72032,Atlas Works,2025-03-04", { exact: false })
    .waitFor();
  await page.evaluate(() => localStorage.setItem("theme", "dark"));
  await page.goto("http://127.0.0.1:5173/", { waitUntil: "networkidle" });
  assert.equal(
    await page.evaluate(() => getComputedStyle(document.body).backgroundColor),
    "rgb(248, 248, 246)",
  );
  for (const width of [768, 320, 390]) {
    await page.setViewportSize({ width, height: 844 });
    await page.evaluate(() => scrollTo(0, 0));
    await shot("mobile" + width);
    await btn("Menu").click();
    await btn("Product").click();
    await page.locator("#products a").last().waitFor();
    await shot("nav" + width);
    await page.keyboard.press("Escape");
    await page.keyboard.press("Escape");
  }
  await page.getByRole("link", { name: "Launch workspace" }).last().click();
  await label("Name").fill("Avery Ellis");
  await label("Email").fill(email);
  await page.locator("[name=password]").fill(pw);
  await page.keyboard.press("Enter");
  await btn("Upload").waitFor();
  await shot("dashmobile");
  await page.setViewportSize({ width: 1440, height: 900 });
  await click("Templates");
  await label("Template name").fill("Orders");
  await label("Field labels, comma separated").fill("Customer, City");
  await btn("Save template").click();
  await click("Settings");
  await page.getByLabel("Default currency").fill("GBP");
  await btn("Save settings").click();
  await page.getByText("Settings saved").waitFor();
  await click("Dashboard");
  await btn("Upload").click();
  await page
    .locator("input[type=file]")
    .setInputFiles([
      "fixtures/invoice-00.pdf",
      "fixtures/receipt-14.pdf",
      "fixtures/contract.pdf",
    ]);
  await page.getByText("Needs review", { exact: true }).last().waitFor();
  await btn("Done").click();
  await page.locator(".docrow .REVIEW").nth(2).waitFor({ timeout: 40000 });
  await shot("dashboard");
  await page.locator(".docrow").filter({ hasText: "contract.pdf" }).click();
  await page.getByTitle("Next page").click();
  await page.getByAltText("Original page 2").waitFor();
  await btn("Raw text").click();
  await page.getByText("Page two", { exact: false }).first().waitFor();
  await btn("Original").click();
  await click("Documents");
  await page.locator(".docrow").filter({ hasText: "invoice-00.pdf" }).click();
  await page
    .locator(".canvas img")
    .evaluate((el: HTMLImageElement) => el.decode());
  await shot("review");
  await page.getByTitle("Zoom in").click();
  await page.getByTitle("Fit width").click();
  await label("Notes").fill("retain edits");
  await label("Tags, comma separated").fill("test, blue");
  page.once("dialog", (d) => d.dismiss());
  await click("Next pending");
  await page.keyboard.press("Control+s");
  await page.getByText("Draft saved").waitFor();
  await page.reload();
  await page.locator("textarea").waitFor();
  assert.equal(await page.locator("textarea").inputValue(), "retain edits");
  await page.setViewportSize({ width: 375, height: 812 });
  await page
    .locator(".canvas img")
    .evaluate((el: HTMLImageElement) => el.decode());

  await shot("reviewmobile");

  await btn("Mark reviewed").click();
  await btn("Reopen for review").click();
  await btn("Mark reviewed").click();
  await btn("Reopen for review").waitFor();
  await btn("Menu").click();
  await click("Exports");
  await page.locator(".checks input").check();
  const download = page.waitForEvent("download");
  await page.getByText("Export selected", { exact: false }).click();
  assert.match((await download).suggestedFilename(), /csv$/);
  await shot("exports");
  await btn("Menu").click();
  await click("Sign out");
  await label("Email").fill(email);
  await label("Password").fill(pw);
  await btn("Sign in").click();
  await btn("Menu").click();
  await click("Documents");
  await label("Search").fill("blue");
  await page.locator(".docrow").filter({ hasText: "invoice-00.pdf" }).click();
  page.once("dialog", (d) => d.accept());
  await page.getByTitle("Delete document").click();
  await label("Search").waitFor();
  assert.deepEqual(errors, []);
  console.log("Browser workflow passed");
} catch (e) {
  console.error(
    errors,
    await page
      .locator("body")
      .innerText()
      .then((t) => t.slice(0, 600)),
  );
  await page.screenshot({ path: ".local/failed.png" });
  throw e;
} finally {
  await browser.close();
}
