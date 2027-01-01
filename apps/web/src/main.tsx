import { useState, useReducer, useEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import {
  Printer,
  ArrowUpRight,
  ArrowDownLeft,
  ArrowRight,
  Sun,
  Moon,
  Settings,
  ShieldCheck,
  CircleHelp,
  Layers,
  Wifi,
  X,
} from "lucide-react";
import { Session } from "./session";
import { Sender } from "./Forms";
import { Jobs, Dashboard } from "./Dashboard";
import "./style.css";
const invite = location.hash.match(/^#join\/(\d{8})\/([a-f0-9]{64})$/);
if (invite) history.replaceState(null, "", "/");
function Home({ go }: { go: (p: string) => void }) {
  return (
    <section className="home">
      <div className="badge">
        <span /> Peer-to-peer document transfer
      </div>
      <h1>
        Send. Receive. <em>Print.</em>
      </h1>
      <p className="intro">
        Move documents straight from your device to a print shop.
        <br className="hidden sm:block" /> No sign-up or cloud storage required.
      </p>
      <div className="grid sm:grid-cols-2 gap-5 my-9 text-left">
        <button className="tile green" onClick={() => go("send")}>
          <span className="symbol">
            <ArrowUpRight />
          </span>
          <small>FOR CUSTOMERS</small>
          <strong>Send Files</strong>
          <span>Join a shop with a room code.</span>
          <ArrowRight className="corner" />
        </button>
        <button className="tile" onClick={() => go("receive")}>
          <span className="symbol">
            <ArrowDownLeft />
          </span>
          <small>FOR PRINT SHOPS</small>
          <strong>Receive Files</strong>
          <span>Create a room and share a QR code.</span>
          <ArrowRight className="corner" />
        </button>
      </div>
      <p className="row justify-center">
        <Wifi /> Keep both devices online until receipt is confirmed.
      </p>
    </section>
  );
}
function Info({ page }: { page: string }) {
  return page === "Help" ? (
    <>
      <h2>Help & troubleshooting</h2>
      <p>
        At the shop, choose Receive Files and create a room. Customers can scan
        the QR with their camera or choose Send Files and enter eight digits.
      </p>
      <p>
        Verify the shop, select documents, expand printing settings and request
        transfer. Keep both tabs awake. Wait for Received before leaving.
      </p>
      <p>
        Invalid code? Check room expiry. Stuck connecting? Disable restrictive
        VPNs if permitted or try another network. Ask the operator to check
        TURN. After an interruption, rejoin and resend from the beginning. Check
        for partial saves first.
      </p>
    </>
  ) : page === "Settings" ? (
    <>
      <h2>Local pricing presets</h2>
      <p>
        PHP per printed side for reference only. Confirm the final total with
        the shop. Page counts are unknown.
      </p>
      {["Black and White", "Colored"].map((k) => (
        <label key={k}>
          {k} · ₱
          <input
            type="number"
            min={0}
            step=".01"
            defaultValue={localStorage.getItem(k) || ""}
            onChange={(e) => {
              if (e.target.validity.valid)
                localStorage.setItem(k, e.target.value);
            }}
          />
        </label>
      ))}
      <p>Rates and theme stay on this browser.</p>
    </>
  ) : (
    <>
      <h2>Privacy & security</h2>
      <p>
        Verify the room code and shop name in person. Names are self-declared.
        Encryption cannot authenticate a shop.
      </p>
      <p>
        Signaling handles connection details, filenames and print instructions.
        WebRTC encrypts file bytes between browsers, even over TURN. Peers may
        see network addresses.
      </p>
      <p>
        Downloads and folder saves remain on the receiving computer. Clear
        history to release in-memory copies. Do not enable document macros.
      </p>
    </>
  );
}
function App() {
  const [, refresh] = useReducer((x) => x + 1, 0),
    [s] = useState(() => new Session(refresh));
  const [page, go] = useState(invite ? "send" : "home"),
    [info, show] = useState(""),
    [name, setName] = useState(""),
    [code, setCode] = useState(invite?.[1] || ""),
    [dark, theme] = useState(localStorage.theme === "dark");
  const modal = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (invite) s.start(false, { code: invite[1], token: invite[2] });
    return () => s.disconnect();
  }, [s]);
  useEffect(() => {
    if (info) modal.current?.showModal();
  }, [info]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
    localStorage.theme = dark ? "dark" : "light";
  }, [dark]);
  function leave() {
    if (
      (s.online || s.entries.length) &&
      !confirm("Disconnect and discard session history and unsaved downloads?")
    )
      return;
    s.disconnect();
    s.history.clear();
    s.folder = undefined;
    s.room = undefined;
    s.message("");
    go("home");
  }
  const recv = page === "receive";
  return (
    <>
      <header>
        <div className="row justify-between max-w-6xl mx-auto">
          <button className="brand" onClick={leave}>
            <span>
              <Layers />
            </span>
            PrintFlow <em>Transfer</em>
          </button>
          <nav className="row">
            <button aria-label="Help" onClick={() => show("Help")}>
              <CircleHelp />
            </button>
            <button aria-label="Settings" onClick={() => show("Settings")}>
              <Settings />
            </button>
            <button aria-label="Toggle theme" onClick={() => theme(!dark)}>
              {dark ? <Sun /> : <Moon />}
            </button>
          </nav>
        </div>
      </header>
      <main>
        {page === "home" ? (
          <Home go={go} />
        ) : (
          <div className="stack workspace">
            <div className="row justify-between">
              <button onClick={leave}>← Home</button>
              {s.online && (
                <button
                  onClick={() => {
                    if (!s.active.length || confirm("Stop active requests?")) {
                      s.disconnect();
                      s.message(
                        "Session closed. Save any remaining downloads before leaving.",
                      );
                    }
                  }}
                >
                  {recv ? "Close room" : "Disconnect"}
                </button>
              )}
            </div>
            {s.notice && (
              <div role="alert" className="banner">
                {s.notice}
              </div>
            )}
            {s.online ? (
              <>
                <div>
                  <b className="row">
                    <Wifi /> Online · Keep both devices connected
                  </b>
                  <h2>{s.room!.name}</h2>
                  {!recv && (
                    <p>Verify this shop before sending · Room {s.room!.code}</p>
                  )}
                </div>
                {recv ? <Dashboard s={s} /> : <Sender s={s} />}
              </>
            ) : (
              !s.busy && (
                <form
                  className="card stack"
                  onSubmit={(e) => {
                    e.preventDefault();
                    s.start(recv, recv ? name : { code });
                  }}
                >
                  <Printer />
                  <h2>{recv ? "Receive Files" : "Join room"}</h2>
                  {recv ? (
                    <label>
                      Shop display name
                      <input
                        required
                        maxLength={60}
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Your print shop"
                      />
                    </label>
                  ) : (
                    <label>
                      Room code
                      <input
                        required
                        inputMode="numeric"
                        maxLength={8}
                        pattern="[0-9]{8}"
                        value={code}
                        onChange={(e) => setCode(e.target.value.trim())}
                        placeholder="8-digit code"
                      />
                    </label>
                  )}
                  <button className="primary">
                    {recv ? "Create room" : "Join room"}
                  </button>
                  <p>
                    Both devices must remain online. Share codes only with
                    intended customers.
                  </p>
                </form>
              )
            )}
            {s.busy && <p role="status">Connecting…</p>}
            <Jobs s={s} />
          </div>
        )}
      </main>
      <footer className="row flex-wrap justify-center">
        <button onClick={() => show("Privacy")}>
          <ShieldCheck /> Privacy & security
        </button>
        <button onClick={() => show("Help")}>Help & troubleshooting</button>
      </footer>
      <dialog ref={modal} onClose={() => show("")}>
        <div className="stack">
          <button
            aria-label="Close"
            className="self-end"
            onClick={() => modal.current?.close()}
          >
            <X />
          </button>
          <Info page={info} />
        </div>
      </dialog>
    </>
  );
}
createRoot(document.getElementById("root")!).render(<App />);
