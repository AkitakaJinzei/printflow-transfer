import { io, type Socket } from "socket.io-client";
import { connect, type Progress, type Result } from "./peer";
import {
  type Room,
  type Batch,
  type Job,
  total,
} from "../../../packages/shared/src/model";
export type Entry = Job & {
  status: string;
  ended?: boolean;
  progress?: Progress;
  result?: Result;
  stop?: () => void;
  folder?: FileSystemDirectoryHandle;
};
export class Session {
  socket?: Socket;
  room?: Room;
  receiver = false;
  online = false;
  busy = false;
  count = 0;
  notice = "";
  history = new Map<string, Entry>();
  files?: File[];
  data?: Batch;
  folder?: FileSystemDirectoryHandle;
  refresh: () => void;
  constructor(refresh: () => void) {
    this.refresh = refresh;
  }
  message = (m: string) => {
    this.notice = m;
    this.refresh();
  };
  get entries() {
    return [...this.history.values()].reverse();
  }
  get active() {
    return this.entries.filter((e) => !e.ended);
  }
  disconnect() {
    this.socket?.removeAllListeners().disconnect();
    this.socket = undefined;
    this.online = this.busy = false;
    for (const e of this.active) {
      e.stop?.();
      delete e.stop;
      e.ended = true;
      e.status = "Disconnected. Start again.";
    }
    this.files = undefined;
    this.data = undefined;
    this.count = 0;
    this.refresh();
  }
  start(receiver: boolean, value: string | { code: string; token?: string }) {
    this.disconnect();
    this.receiver = receiver;
    this.room = undefined;
    this.busy = true;
    this.message("");
    if (!window.RTCPeerConnection) {
      this.busy = false;
      return this.message("WebRTC unavailable. Use a current browser.");
    }
    const url = import.meta.env.VITE_SIGNAL_URL || "http://localhost:3001";
    if (location.protocol === "https:" && !url.startsWith("https://")) {
      this.busy = false;
      return this.message(
        "Secure signaling URL required. Contact the operator.",
      );
    }
    const s = (this.socket = io(url, {
      transports: ["websocket"],
      reconnection: false,
      timeout: 10000,
    }));
    s.on("connect", () => s.emit(receiver ? "create" : "join", value));
    s.on(receiver ? "room" : "joined", (room: Room) => {
      this.room = room;
      this.busy = false;
      this.online = true;
      this.message("");
    });
    s.on("customers", (n: number) => {
      this.count = n;
      this.refresh();
    });
    s.on("problem", (m: string) => {
      this.busy = false;
      if (!this.online) this.disconnect();
      this.message(m);
    });
    const lost = (reason: string) => {
      this.disconnect();
      this.message(reason);
    };
    s.on("closed", lost);
    s.on("connect_error", () =>
      lost("Cannot reach signaling. Check your internet connection and retry."),
    );
    s.on("disconnect", () =>
      lost(
        "Connection lost. Check your network and reconnect with a current code.",
      ),
    );
    s.on("waiting", (id: string) => {
      this.busy = false;
      this.history.set(id, {
        id,
        data: this.data!,
        status: "Waiting for approval",
      });
      this.refresh();
    });
    s.on("incoming", (job: Job) => {
      if (this.history.size >= 100) {
        s.emit("action", job.id, "reject");
        return this.message("History full. Save files and clear history.");
      }
      this.history.set(job.id, { ...job, status: "Pending" });
      this.refresh();
    });
    s.on("queued", (id: string) => {
      const e = this.history.get(id);
      if (e) e.status = "Queued";
      this.refresh();
    });
    s.on("begin", (id: string, config: RTCConfiguration) => {
      const e = this.history.get(id);
      if (!e || e.ended) return;
      e.status = "Connecting";
      const fail = (reason: string) => {
        e.status = reason;
        e.ended = true;
        s.emit("action", id, "cancel");
        this.refresh();
      };
      try {
        e.stop = connect({
          job: e,
          chunk: this.room!.limits.chunk,
          config,
          files: receiver ? undefined : this.files,
          folder: e.folder,
          socket: s,
          progress: (p) => {
            e.progress = p;
            e.status = p.percent === 100 ? "Verifying" : "Transferring";
            this.refresh();
          },
          done: (r) => {
            e.result = r;
            this.refresh();
          },
          fail,
        });
      } catch {
        fail("WebRTC setup failed. Check ICE configuration and retry.");
      }
      this.refresh();
    });
    s.on("ended", (id: string, reason: string) => {
      const e = this.history.get(id);
      if (!e) return;
      e.stop?.();
      delete e.stop;
      if (!e.ended) e.status = reason;
      e.ended = true;
      this.files = undefined;
      this.data = undefined;
      this.refresh();
    });
  }
  request(data: Batch, files: File[]) {
    if (new TextEncoder().encode(JSON.stringify(data)).length > 24000)
      return this.message("Instructions too long. Split the batch.");
    this.clear();
    this.files = files;
    this.data = data;
    this.busy = true;
    this.message("");
    this.socket?.emit("request", data);
  }
  act(e: Entry, op: string) {
    if (op === "accept") {
      if (
        !this.folder &&
        this.entries.reduce(
          (n, j) =>
            n +
            (!j.folder && (j.result || (!j.ended && j.status !== "Pending"))
              ? total(j.data)
              : 0),
          total(e.data),
        ) > 200000000
      )
        return this.message(
          "Memory limit. Save downloads and clear history, choose a folder or request a smaller batch.",
        );
      e.folder = this.folder;
      e.status = "Approving";
    }
    this.socket?.emit("action", e.id, op);
    this.message("");
  }
  clear() {
    for (const e of this.entries) if (e.ended) this.history.delete(e.id);
    this.refresh();
  }
}
