import { expect, it } from "vitest";
import {
  safe,
  clean,
  signature,
  defaults,
  manifest,
  total,
  specs,
} from "../packages/shared/src/model.ts";
import { Check, meter } from "../packages/shared/src/transfer.ts";
it("U1 rejects unsafe names and metadata", () => {
  for (const n of [
    "../a.txt",
    "a.exe.pdf",
    "C:\\a.pdf",
    "CON.pdf",
    "evil.docm",
    "a\u202epdf.txt",
    "<script>.txt",
    "file.exe",
  ])
    expect(safe(n)).toBe(false);
  expect(clean("a/b.pdf")).toBe("a_b.pdf");
  for (const p of [
    { copies: 0 },
    { pages: "7-2" },
    { notes: "<img>" },
    { size: "Custom" },
    { paper: "" },
  ])
    expect(specs.safeParse({ ...defaults, ...p }).success).toBe(false);
  const m = manifest({ file: 10, batch: 12, chunk: 4 }),
    f = { name: "a.pdf", bytes: 8, print: defaults };
  expect(total(m.parse({ customer: "", files: [f] }))).toBe(8);
  for (const files of [
    [f, f],
    [f, { ...f, name: "b.pdf" }],
    [{ ...f, bytes: 11 }],
    [],
  ])
    expect(m.safeParse({ customer: "", files }).success).toBe(false);
});
it("U2 signatures", () => {
  for (const e of ["pdf", "png", "webp", "tiff", "doc", "xlsx", "jpg", "exe"])
    expect(signature("a." + e, new Uint8Array(10))).toBe(false);
  expect(signature("a.txt", new TextEncoder().encode("MZx"))).toBe(false);
});
it("U3 ordered reconstruction, progress and SHA-256 corruption", () => {
  const src = new TextEncoder().encode("abcdef"),
    a = new Check("x.txt", 6, 4),
    b = new Check("x.txt", 6, 4);
  expect(() => a.finish()).toThrow();
  expect(() => a.push(src)).toThrow();
  const parts = [src.slice(0, 4), src.slice(4)];
  for (const p of parts) {
    a.push(p);
    b.push(p);
  }
  expect(Buffer.concat(parts).toString()).toBe("abcdef");
  expect(b.finish(a.finish())).toHaveLength(64);
  const c = new Check("x.txt", 6, 6);
  c.push(src);
  expect(() => c.finish("wrong")).toThrow();
  expect(meter(50, 100, 1000)).toEqual({ speed: 50, eta: 1, percent: 50 });
});
