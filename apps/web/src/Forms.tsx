import { useState } from "react";
import { FileUp, X } from "lucide-react";
import {
  type Specs,
  defaults,
  ext,
  formats,
  manifest,
  safe,
  signature,
} from "../../../packages/shared/src/model";
import type { Session } from "./session";
export const size = (n: number) =>
  n >= 1e6 ? (n / 1e6).toFixed(2) + " MB" : (n / 1000).toFixed(2) + " KB";
function Options({ value, set }: { value: Specs; set: (p: Specs) => void }) {
  const fields = {
    size: ["A4", "A3", "Letter", "Legal", "Custom"],
    color: ["Black and White", "Colored"],
    orientation: ["Portrait", "Landscape"],
    sides: ["Single-sided", "Double-sided"],
  };
  return (
    <div className="grid sm:grid-cols-2 gap-3">
      <label>
        Copies
        <input
          type="number"
          min="1"
          max="999"
          required
          value={value.copies || ""}
          onChange={(e) => set({ ...value, copies: +e.target.value })}
        />
      </label>
      {(Object.keys(fields) as (keyof typeof fields)[]).map((k) => (
        <label key={k}>
          {k === "size" ? "Paper size" : k[0].toUpperCase() + k.slice(1)}
          <select
            value={value[k]}
            onChange={(e) => set({ ...value, [k]: e.target.value })}
          >
            {fields[k].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      ))}
      {value.size === "Custom" && (
        <label>
          Custom dimensions
          <input
            required
            maxLength={40}
            value={value.custom}
            onChange={(e) => set({ ...value, custom: e.target.value })}
          />
        </label>
      )}
      <label>
        Paper type
        <input
          required
          maxLength={40}
          value={value.paper}
          onChange={(e) => set({ ...value, paper: e.target.value })}
        />
      </label>
      <label>
        Page range
        <input
          placeholder="All pages or 1-3, 5"
          value={value.pages}
          onChange={(e) => set({ ...value, pages: e.target.value })}
        />
      </label>
      <label>
        Additional instructions
        <input
          maxLength={250}
          value={value.notes}
          onChange={(e) => set({ ...value, notes: e.target.value })}
        />
      </label>
    </div>
  );
}
export function Sender({ s }: { s: Session }) {
  const [items, edit] = useState<{ file: File; print: Specs }[]>([]),
    [common, set] = useState(defaults),
    [customer, name] = useState(""),
    [checking, check] = useState(false);
  const l = s.room!.limits,
    last = s.entries[0];
  async function add(list: File[]) {
    if (checking) return;
    check(true);
    s.message("");
    try {
      const next = [...items];
      for (const file of list) {
        if (!safe(file.name))
          return s.message(
            "Unsupported format or unsafe filename. Rename or export as PDF.",
          );
        if (
          next.some(
            (i) => i.file.name.toLowerCase() === file.name.toLowerCase(),
          )
        )
          return s.message("Duplicate filename. Rename one file.");
        if (!file.size || file.size > l.file)
          return s.message(
            "Empty or too large. Maximum " + size(l.file) + " per file.",
          );
        if (
          next.length >= 20 ||
          next.reduce((n, i) => n + i.file.size, file.size) > l.batch
        )
          return s.message("Batch limit exceeded. Split the batch.");
        if (
          !signature(
            file.name,
            new Uint8Array(await file.slice(0, l.chunk).arrayBuffer()),
          )
        )
          return s.message(
            "File signature mismatch. Check the document format.",
          );
        next.push({ file, print: common });
      }
      edit(next);
    } catch {
      s.message("File unavailable. Select a readable file.");
    } finally {
      check(false);
    }
  }
  if (s.active.length || s.busy) return null;
  return (
    <form
      className="card stack"
      onSubmit={(e) => {
        e.preventDefault();
        const m = manifest(l).safeParse({
          customer,
          files: items.map(({ file, print }) => ({
            name: file.name,
            bytes: file.size,
            print,
          })),
        });
        if (!m.success)
          return s.message(
            "Check copies, page ranges, paper and notes. Avoid angle brackets and control characters.",
          );
        s.request(
          m.data,
          items.map((i) => i.file),
        );
      }}
    >
      <h2>Select documents</h2>
      <label
        className="drop"
        onDragOver={(e) => e.preventDefault()}
        onDrop={(e) => {
          e.preventDefault();
          void add([...e.dataTransfer.files]);
        }}
      >
        <FileUp />
        {checking ? "Checking…" : "Choose files or drop here"}
        <input
          aria-label="Choose files"
          className="sr-only"
          disabled={checking}
          type="file"
          multiple
          accept={formats.map((f) => "." + f).join(",")}
          onChange={(e) => {
            void add([...e.target.files!]);
            e.target.value = "";
          }}
        />
      </label>
      <p>
        {formats.join(" · ").toUpperCase()}
        <br />
        {size(l.file)} each · {size(l.batch)} per batch · 20 files
      </p>
      <label>
        Customer name (optional)
        <input
          maxLength={60}
          value={customer}
          onChange={(e) => name(e.target.value)}
        />
      </label>
      <details>
        <summary>Printing specifications · all files</summary>
        <Options
          value={common}
          set={(v) => {
            set(v);
            edit(items.map((i) => ({ ...i, print: v })));
          }}
        />
        <p>Changing these settings replaces all individual settings.</p>
      </details>
      {items.map(({ file, print }, i) => (
        <div key={file.name} className="row items-start">
          <details className="grow min-w-0">
            <summary>
              {file.name} · {ext(file.name).toUpperCase()} · {size(file.size)}
            </summary>
            <Options
              value={print}
              set={(v) =>
                edit(items.map((j, k) => (i === k ? { ...j, print: v } : j)))
              }
            />
          </details>
          <button
            type="button"
            disabled={checking}
            aria-label={"Remove " + file.name}
            onClick={() => edit(items.filter((_, k) => k !== i))}
          >
            <X />
          </button>
        </div>
      ))}
      <button className="primary" disabled={checking || !items.length}>
        {last?.ended && last.status !== "Received"
          ? "Retry transfer"
          : "Request transfer"}
      </button>
    </form>
  );
}
