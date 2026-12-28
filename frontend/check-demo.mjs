import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { chromium } from "playwright";
import { preview } from "vite";

const browser = await chromium.launch();
const server = await preview({
  mode: "demo",
  preview: { host: "127.0.0.1", port: 0 },
});
try {
  const page = await browser.newPage();
  const url = server.resolvedUrls.local[0];
  const requests = [];
  page.on("request", (request) => requests.push(request.url()));
  await page.goto(url);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.locator(".changed-cell").waitFor();
  assert.match(await page.locator(".trace").innerText(), /no results/);
  assert.ok(requests.every((request) => request.startsWith(url)));

  // Editing and export should still work after disconnecting.
  await page.context().setOffline(true);
  await page.getByLabel("Revenue ($)").fill("248.7");
  await page.getByLabel("Operating margin (%)").fill("22.4");
  await click("Update both");
  await click("Update slide");
  await page.getByText("Updated slide", { exact: true }).waitFor();
  assert.deepEqual(
    await page.locator(".slide tbody td:last-child").allTextContents(),
    ["$248.70", "22.4%"],
  );

  const download = page.waitForEvent("download");
  await page.getByRole("link", { name: "Download updated" }).click();
  const bytes = await readFile(await (await download).path());
  assert.equal(bytes.subarray(0, 2).toString(), "PK");

  await click("Restore original");
  await page.getByLabel("Operating margin (%)").clear();
  await click("Refresh margin");
  await page.locator(".question").waitFor();
  assert.equal(
    await page.getByRole("button", { name: "Update slide" }).count(),
    0,
  );
} finally {
  await browser.close();
  server.httpServer.close();
}
