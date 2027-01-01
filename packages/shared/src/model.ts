import { z } from "zod";
export const formats =
  "pdf doc docx xls xlsx ppt pptx txt jpg jpeg png webp tiff".split(" ");
export const ext = (name: string) => name.split(".").pop()!.toLowerCase();
export const clean = (name: string) =>
  name
    .normalize("NFC")
    .replace(/[<>:"/\\|?*\p{Cc}\p{Cf}]/gu, "_")
    .replace(/\.\.+/g, "_")
    .trim();
export const safe = (name: string) =>
  name === clean(name) &&
  !/^([.]|(?:con|aux|nul|prn|com\d|lpt\d)[ .])/i.test(name) &&
  !/[. ]\.|\.(exe|bat|cmd|scr|js|vbs|msi|com|ps1|lnk)\./i.test(name) &&
  name.includes(".") &&
  formats.includes(ext(name)) &&
  new TextEncoder().encode(name).length <= 180;
const field = (n: number) =>
  z
    .string()
    .max(n)
    .regex(/^[^<>\p{Cc}\p{Cf}]*$/u);
export const shop = field(60).trim().min(1);
export const specs = z
  .strictObject({
    copies: z.number().int().min(1).max(999),
    size: z.enum(["A4", "A3", "Letter", "Legal", "Custom"]),
    custom: field(40),
    color: z.enum(["Black and White", "Colored"]),
    orientation: z.enum(["Portrait", "Landscape"]),
    sides: z.enum(["Single-sided", "Double-sided"]),
    pages: z
      .string()
      .max(100)
      .regex(/^(?:[1-9]\d*(?:-[1-9]\d*)?(?:, *[1-9]\d*(?:-[1-9]\d*)?)*)?$/)
      .refine(
        (v) =>
          !v ||
          v.split(",").every((r) => {
            const [a, b = a] = r.split("-").map(Number);
            return a <= b && b <= 999999;
          }),
      ),
    paper: field(40).trim().min(1),
    notes: field(250),
  })
  .refine((v) => v.size !== "Custom" || !!v.custom.trim());
export type Specs = z.infer<typeof specs>;
export const defaults: Specs = {
  copies: 1,
  size: "A4",
  custom: "",
  color: "Black and White",
  orientation: "Portrait",
  sides: "Single-sided",
  pages: "",
  paper: "Plain",
  notes: "",
};
export type Limits = { file: number; batch: number; chunk: number };
export const manifest = (l: Limits) =>
  z
    .strictObject({
      customer: field(60),
      files: z
        .array(
          z.strictObject({
            name: z.string().max(150).refine(safe),
            bytes: z.number().int().positive().max(l.file),
            print: specs,
          }),
        )
        .min(1)
        .max(20),
    })
    .refine(
      (m) =>
        new Set(m.files.map((f) => f.name.toLowerCase())).size ===
          m.files.length && m.files.reduce((a, f) => a + f.bytes, 0) <= l.batch,
    );
export type Batch = z.infer<ReturnType<typeof manifest>>;
export const total = (m: Batch) => m.files.reduce((a, f) => a + f.bytes, 0);
export type Room = {
  name: string;
  code: string;
  expires: number;
  limits: Limits;
  token?: string;
};
export type Job = { id: string; data: Batch };
export const signal = z.union([
  z.strictObject({
    type: z.enum(["offer", "answer"]),
    sdp: z.string().startsWith("v=0").max(12000),
  }),
  z.strictObject({
    candidate: z.string().startsWith("candidate:").max(1024),
    sdpMid: z.string().max(30).nullable(),
    sdpMLineIndex: z.number().int().min(0).max(32).nullable(),
    usernameFragment: z.string().max(256).nullable().optional(),
  }),
]);
export function signature(name: string, b: Uint8Array) {
  const s = String.fromCharCode(...b.slice(0, 16));
  if (s.startsWith("MZ") || s.startsWith("#!") || s.startsWith("\x7fELF"))
    return false;
  switch (ext(name)) {
    case "txt":
      return !b.includes(0);
    case "jpg":
    case "jpeg":
      return s.startsWith("\xff\xd8\xff");
    case "pdf":
      return s.startsWith("%PDF-");
    case "png":
      return s.startsWith("\x89PNG\r\n\x1a\n");
    case "webp":
      return s.startsWith("RIFF") && s.slice(8, 12) === "WEBP";
    case "tiff":
      return s.startsWith("II*\0") || s.startsWith("MM\0*");
    case "doc":
    case "xls":
    case "ppt":
      return s.startsWith("\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1");
    case "docx":
    case "xlsx":
    case "pptx":
      return s.startsWith("PK\x03\x04");
    default:
      return false;
  }
}
