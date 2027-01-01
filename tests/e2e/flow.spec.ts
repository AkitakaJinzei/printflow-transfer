import { test, expect, type Page, type Browser } from "@playwright/test";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
const click = (p: Page, text: string) =>
  p.getByRole("button", { name: text }).first().click();
async function shop(b: Browser, name = "Print One") {
  const r = await b.newPage();
  await r.goto("/");
  await click(r, "Receive Files");
  await r.getByLabel("Shop display name").fill(name);
  await click(r, "Create room");
  await expect(r.getByTestId("code")).toBeVisible();
  return r;
}
async function join(b: Browser, r: Page, link = false) {
  const s = await b.newPage({ viewport: { width: 375, height: 812 } });
  if (link) await s.goto(await r.getByLabel("Invitation link").inputValue());
  else {
    await s.goto("/");
    await click(s, "Send Files");
    await s
      .getByLabel("Room code")
      .fill(await r.getByTestId("code").innerText());
    await click(s, "Join room");
  }
  await expect(s.getByText("Select documents")).toBeVisible();
  expect(
    await s.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(375);
  return s;
}
const file = (n: number, name = "proof.txt") => ({
  name,
  mimeType: "text/plain",
  buffer: Buffer.alloc(n, 65),
});
const select = (s: Page, files: ReturnType<typeof file>[]) =>
  s.getByLabel("Choose files").setInputFiles(files);
async function download(p: Page, label: string) {
  const d = p.waitForEvent("download");
  await click(p, label);
  return readFile(await (await d).path());
}
async function receipt(s: Page, r: Page) {
  await click(r, "Accept");
  await expect(s.getByText("Received", { exact: true }).first()).toBeVisible({
    timeout: 120000,
  });
  await expect(r.getByText("Received", { exact: true }).first()).toBeVisible();
}
const hash = (b: Buffer) => createHash("sha256").update(b).digest("hex");
test("E1 manual join, mobile, multiple files, instructions, ZIP, verified downloads", async ({
  browser: b,
}) => {
  const r = await shop(b),
    s = await join(b, r);
  const files = [file(1024), file(1000000, "notes.txt")];
  await select(s, files);
  await s.getByText(/Printing specifications/).click();
  await s.getByLabel("Additional instructions").first().fill("Bind left");
  await click(s, "Request transfer");
  await expect(r.getByText(/Bind left/).first()).toBeVisible();
  await receipt(s, r);
  for (const f of files)
    expect(hash(await download(r, "Download " + f.name))).toBe(hash(f.buffer));
  expect((await download(r, "Download instructions")).toString()).toContain(
    "Bind left",
  );
  expect((await download(r, "Download ZIP")).subarray(0, 2).toString()).toBe(
    "PK",
  );
  await s.close();
  await r.close();
});
import { writeFile } from "node:fs/promises";
async function disk(s: Page, path: string, n: number) {
  const buf = Buffer.alloc(n, 65);
  for (let i = 0; i < n; i += 1021) buf[i] = 33 + (i % 90);
  await writeFile(path, buf);
  await s.getByLabel("Choose files").setInputFiles(path);
  return hash(buf);
}
for (const mb of [10, 50, 100])
  test("E2 verified " + mb + " MB", async ({ browser: b }, info) => {
    const r = await shop(b),
      s = await join(b, r, true);
    const expected = await disk(s, info.outputPath("large.txt"), mb * 1000000);
    await click(s, "Request transfer");
    const start = Date.now();
    await receipt(s, r);
    await expect(s.getByText(/100%/)).toBeVisible();
    const actual = hash(await download(r, "Download large.txt"));
    console.log({
      mb,
      actual,
      ms: Date.now() - start,
      heap: await r.evaluate(
        () => Reflect.get(performance, "memory")?.usedJSHeapSize,
      ),
    });
    expect(actual).toBe(expected);
    await s.close();
    await r.close();
  });
test("E3 simultaneous independent shops and private downloads", async ({
  browser: b,
}) => {
  const rooms = await Promise.all(["Shop A", "Shop B"].map((n) => shop(b, n)));
  const senders = await Promise.all(rooms.map((r) => join(b, r, true)));
  await Promise.all(
    senders.map(async (s, i) => {
      await select(s, [file(1000000, i + ".txt")]);
      await click(s, "Request transfer");
    }),
  );
  await Promise.all(rooms.map((r, i) => receipt(senders[i], r)));
  for (const [i, r] of rooms.entries()) {
    await expect(r.getByText("Download " + i + ".txt")).toBeVisible();
    await expect(r.getByText("Download " + (1 - i) + ".txt")).toHaveCount(0);
    await r.close();
    await senders[i].close();
  }
});
test("E4 rejection, active cancellation, retry, closed room recovery", async ({
  browser: b,
}, info) => {
  const r = await shop(b),
    s = await join(b, r, true);
  const url = await r.getByLabel("Invitation link").inputValue();
  await disk(s, info.outputPath("cancel.txt"), 50000000);
  await click(s, "Request transfer");
  await click(r, "Reject");
  await expect(s.getByText(/Rejected by shop/)).toBeVisible();
  await click(s, "Retry transfer");
  await click(r, "Accept");
  await expect
    .poll(() =>
      s
        .locator("progress")
        .first()
        .evaluateAll((els) => Number(els[0]?.getAttribute("value") || 0)),
    )
    .toBeGreaterThan(0);
  await click(s, "Cancel transfer");
  await expect(r.getByText(/Cancelled/)).toBeVisible();
  await expect(s.getByText("Retry transfer")).toBeVisible();
  await click(r, "Close room");
  await expect(s.getByRole("alert")).toBeVisible();
  await s.goto("/");
  await s.goto(url);
  await s.reload();
  await expect(s.getByRole("alert")).toContainText("unavailable");
  await s.close();
  await r.close();
});
test("E5 invalid, duplicate, oversized", async ({ browser: b }, info) => {
  const r = await shop(b),
    s = await join(b, r);
  await select(s, [file(20, "a.exe")]);
  await expect(s.getByRole("alert")).toContainText("Unsupported");
  await select(s, [file(20), file(30)]);
  await expect(s.getByRole("alert")).toContainText("Duplicate");
  await disk(s, info.outputPath("big.txt"), 100000001);
  await expect(s.getByRole("alert")).toContainText("too large");
  await s.close();
  await r.close();
});
test("E6 two senders share one shop, both downloads verified", async ({
  browser: b,
}) => {
  const r = await shop(b),
    senders = await Promise.all([join(b, r), join(b, r, true)]);
  await Promise.all(
    senders.map(async (s, i) => {
      await select(s, [file(1000000 + i, "customer" + i + ".txt")]);
      await click(s, "Request transfer");
    }),
  );
  await expect(r.getByText("Accept", { exact: true })).toHaveCount(2);
  await click(r, "Accept");
  await click(r, "Accept");
  await expect(r.getByText("Received", { exact: true })).toHaveCount(2);
  for (const [i, s] of senders.entries()) {
    expect(hash(await download(r, "Download customer" + i))).toBe(
      hash(file(1000000 + i).buffer),
    );
    await s.close();
  }
  await r.close();
});
test("E7 offline shop returns recovery message without approval", async ({
  browser: b,
}) => {
  const r = await shop(b),
    s = await join(b, r);
  await select(s, [file(1000)]);
  await click(s, "Request transfer");
  await expect(r.getByText("Accept", { exact: true })).toBeVisible();
  await r.close();
  await expect(s.getByRole("alert")).toContainText(/new code|reconnect/);
  await expect(s.getByLabel("Room code")).toBeVisible();
  await s.close();
});
if (process.env.SHORT_ROOM)
  test("E8 expired invitation denied", async ({ browser: b }) => {
    const r = await shop(b),
      url = await r.getByLabel("Invitation link").inputValue();
    await expect(r.getByRole("alert")).toContainText("expired");
    const s = await b.newPage();
    await s.goto(url);
    await expect(s.getByRole("alert")).toContainText("unavailable");
    await s.close();
    await r.close();
  });
if (process.env.BROKEN_TURN)
  test("E9 unreachable relay produces recovery and no file", async ({
    browser: b,
  }) => {
    const r = await shop(b),
      s = await join(b, r);
    await select(s, [file(1024)]);
    await click(s, "Request transfer");
    await click(r, "Accept");
    await expect(s.getByText("Retry transfer")).toBeVisible({ timeout: 80000 });
    await expect(r.getByText("Download proof.txt")).toHaveCount(0);
    await s.close();
    await r.close();
  });
