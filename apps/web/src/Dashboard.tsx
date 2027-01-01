import { QRCodeSVG } from "qrcode.react";
import { Copy, FolderOpen } from "lucide-react";
import { total, type Batch } from "../../../packages/shared/src/model";
import type { Session, Entry } from "./session";
import { size } from "./Forms";
function describe(f: Batch["files"][number]) {
  const p = f.print;
  return [
    f.name,
    size(f.bytes),
    p.copies + (p.copies === 1 ? " copy" : " copies"),
    p.size === "Custom" ? p.custom : p.size,
    p.paper,
    p.color,
    p.orientation,
    p.sides,
    "Pages " + (p.pages || "All"),
    p.notes,
  ]
    .filter(Boolean)
    .join(" · ");
}
function download(blob: Blob, name: string) {
  const a = document.createElement("a");
  a.download = name;
  a.href = URL.createObjectURL(blob);
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 30000);
}
function RecordView({ s, e }: { s: Session; e: Entry }) {
  const { data, status, result, progress: p } = e;
  const instructions = new Blob(
    [
      [e.id, data.customer || "Guest", ...data.files.map(describe)].join(
        "\r\n",
      ),
    ],
    { type: "text/plain" },
  );
  async function archive() {
    try {
      const { zipSync } = await import("fflate");
      const files: Record<string, Uint8Array> = Object.create(null);
      for (const [i, b] of result!.blobs.entries())
        files[data.files[i].name] = new Uint8Array(await b.arrayBuffer());
      download(
        new Blob([zipSync(files, { level: 0 }) as Uint8Array<ArrayBuffer>]),
        e.id + ".zip",
      );
    } catch {
      s.message("ZIP unavailable. Download individually.");
    }
  }
  let offset = 0;
  return (
    <article className="card stack">
      <div className="row justify-between">
        <strong>
          {data.customer || "Guest"} · {size(total(data))}
        </strong>
        <b role="status">{status}</b>
      </div>
      {p && (
        <div>
          <progress value={p.bytes} max={total(data)} />
          <p>
            {p.percent}% · {size(p.speed)}/s · {p.eta}s remaining
          </p>
        </div>
      )}
      {data.files.map((f, i) => {
        const n = Math.max(0, Math.min(f.bytes, (p?.bytes || 0) - offset));
        offset += f.bytes;
        return (
          <div key={f.name}>
            <p>{describe(f)}</p>
            {p && <progress aria-label={f.name} max={f.bytes} value={n} />}
            {result?.blobs[i] && (
              <button onClick={() => download(result.blobs[i], f.name)}>
                Download {f.name}
              </button>
            )}
            {result?.saved[i] && <p>Saved as {result.saved[i]}</p>}
          </div>
        );
      })}
      <div className="row flex-wrap">
        {status === "Pending" ? (
          <>
            <button className="primary" onClick={() => s.act(e, "accept")}>
              Accept
            </button>
            <button onClick={() => s.act(e, "reject")}>Reject</button>
          </>
        ) : (
          !e.ended && (
            <button onClick={() => s.act(e, "cancel")}>Cancel transfer</button>
          )
        )}
        {s.receiver && (
          <button onClick={() => download(instructions, e.id + ".txt")}>
            Download instructions
          </button>
        )}
        {result && result.blobs.length > 1 && total(data) <= 25000000 && (
          <button onClick={archive}>Download ZIP</button>
        )}
      </div>
    </article>
  );
}
export function Jobs({ s }: { s: Session }) {
  const past = s.entries.filter((e) => e.ended);
  return (
    <>
      {s.active.map((e) => (
        <RecordView s={s} e={e} key={e.id} />
      ))}
      {!!past.length && (
        <>
          <div className="row justify-between">
            <h2>Session history</h2>
            <button
              onClick={() => {
                if (
                  confirm("Remove completed records and in-memory downloads?")
                )
                  s.clear();
              }}
            >
              Clear history
            </button>
          </div>
          {past.map((e) => (
            <RecordView s={s} e={e} key={e.id} />
          ))}
        </>
      )}
    </>
  );
}
export function Dashboard({ s }: { s: Session }) {
  const r = s.room!,
    link = location.origin + "/#join/" + r.code + "/" + r.token;
  const ok = s.entries.filter((e) => e.status === "Received"),
    pending = s.active.filter((e) => e.status === "Pending").length;
  return (
    <>
      <div className="card grid sm:grid-cols-[auto_1fr] items-center gap-6">
        <QRCodeSVG
          value={link}
          size={172}
          marginSize={3}
          className="mx-auto rounded-xl"
        />
        <div className="stack min-w-0">
          <p>Room code · expires {new Date(r.expires).toLocaleTimeString()}</p>
          <strong className="text-4xl tracking-widest" data-testid="code">
            {r.code}
          </strong>
          <div className="row">
            <input
              readOnly
              aria-label="Invitation link"
              onFocus={(e) => e.target.select()}
              value={link}
            />
            <button
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(link);
                  s.message("Link copied.");
                } catch {
                  s.message("Select and copy the link manually.");
                }
              }}
            >
              <Copy /> Copy
            </button>
          </div>
          <button
            onClick={() => {
              if (confirm("Disconnect all customers and replace this code?"))
                s.start(true, r.name);
            }}
          >
            New room code
          </button>
        </div>
      </div>
      <section className="card stack">
        <div className="grid grid-cols-3 gap-4">
          {Object.entries({
            Customers: s.count,
            Pending: pending,
            Active: s.active.length - pending,
            Completed: ok.length,
            Failed: s.entries.length - s.active.length - ok.length,
            Files: ok.reduce((n, e) => n + e.data.files.length, 0),
          }).map(([k, v]) => (
            <div key={k}>
              <strong className="text-2xl">{v}</strong>
              <p>{k}</p>
            </div>
          ))}
        </div>
        {"showDirectoryPicker" in window ? (
          <button
            onClick={async () => {
              try {
                s.folder = s.folder
                  ? undefined
                  : await window.showDirectoryPicker({ mode: "readwrite" });
                s.message("");
              } catch {
                s.message(
                  "Folder not authorized. Check the selected destination before accepting.",
                );
              }
            }}
          >
            <FolderOpen />
            {s.folder
              ? "Saving to " + s.folder.name + " · Switch to downloads"
              : "Choose local folder"}
          </button>
        ) : (
          <p>Folder saving unavailable. Use individual downloads.</p>
        )}
        <p>
          Only accept expected files. Office documents may contain macros.
          Signature checks are not malware scans.
        </p>
      </section>
      {!s.active.length && <p className="text-center">Waiting for requests…</p>}
    </>
  );
}
