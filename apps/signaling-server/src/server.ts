import { createServer } from "node:http";
import { randomBytes, randomInt, randomUUID, createHmac } from "node:crypto";
import express from "express";
import helmet from "helmet";
import { Server, type Socket } from "socket.io";
import { z } from "zod";
import {
  manifest,
  shop,
  signal,
  type Room,
} from "../../../packages/shared/src/model.ts";
export function uniqueCode(
  taken: (code: string) => boolean,
  draw = () => String(randomInt(10000000, 100000000)),
) {
  for (let i = 0; i < 32; i++) {
    const code = draw();
    if (!taken(code)) return code;
  }
  throw Error("Capacity");
}
type Session = {
  id: string;
  owner: Socket;
  info: Room;
  senders: Set<Socket>;
  jobs: Map<
    string,
    {
      sender: Socket;
      state: "pending" | "approved" | "active";
      until: number;
      offered?: boolean;
      answered?: boolean;
      candidates?: number;
    }
  >;
};
export function service(env: NodeJS.ProcessEnv = process.env) {
  const num = (key: string, d: number, max = 1e9) =>
    z.coerce
      .number()
      .int()
      .min(1)
      .max(max)
      .parse(env[key] ?? d);
  const limits = {
    file: num("MAX_FILE_BYTES", 100000000),
    batch: num("MAX_BATCH_BYTES", 150000000),
    chunk: num("CHUNK_BYTES", 16384, 32768),
  };
  if (limits.chunk < 1024) throw Error("Chunk too small");
  const origins = (
    env.ALLOWED_ORIGINS ||
    env.FRONTEND_URL ||
    "http://localhost:5173"
  ).split(",");
  const prod = env.NODE_ENV === "production";
  if (prod && origins.some((o) => !o.startsWith("https://")))
    throw Error("HTTPS origins required");
  const app = express();
  app.use(helmet());
  app.get("/health", (_, r) => r.json({ ok: true }));
  const http = createServer(app),
    rates = new Map<string, { n: number; end: number }>();
  function allow(k: string, n: number) {
    let v = rates.get(k);
    if (!v || v.end <= Date.now()) {
      if (rates.size >= 20000) return false;
      v = { n: 0, end: Date.now() + 60000 };
      rates.set(k, v);
    }
    return ++v.n <= n;
  }
  const ip = (r: import("node:http").IncomingMessage) =>
    env.TRUST_PROXY === "1"
      ? String(r.headers["x-forwarded-for"] || "")
          .split(",")
          .pop()!
          .trim()
      : r.socket.remoteAddress;
  const io = new Server(http, {
    connectTimeout: 10000,
    transports: ["websocket"],
    maxHttpBufferSize: 32768,
    perMessageDeflate: false,
    cors: { origin: origins },
    allowRequest: (r, done) =>
      done(
        null,
        origins.includes(r.headers.origin || "") &&
          (!prod || r.headers["x-forwarded-proto"] === "https") &&
          allow("open" + ip(r), num("CONNECT_RATE", 80)),
      ),
  });
  const rooms = new Map<string, Session>();
  io.engine.on("connection", (conn) => {
    conn.on("packet", (packet: { type: string; data?: unknown }) => {
      if (
        packet.type === "message" &&
        (typeof packet.data !== "string" ||
          !["0", "1", "2"].includes(packet.data[0]))
      )
        conn.close(true);
    });
  });
  const turn = env.TURN_URLS?.split(",");
  if (env.RELAY_ONLY === "1" && !turn) throw Error("Relay-only needs TURN");
  if (turn && (!env.TURN_SECRET || env.TURN_SECRET.length < 32))
    throw Error("Configure TURN secret");
  function ice() {
    const iceServers: RTCIceServer[] = [];
    if (env.STUN_URLS) iceServers.push({ urls: env.STUN_URLS.split(",") });
    if (turn) {
      const username =
        Math.floor(Date.now() / 1000 + 3600) + ":" + randomUUID();
      iceServers.push({
        urls: turn,
        username,
        credential: createHmac("sha1", env.TURN_SECRET!)
          .update(username)
          .digest("base64"),
      });
    }
    return {
      iceServers,
      iceTransportPolicy: env.RELAY_ONLY === "1" ? "relay" : "all",
    };
  }
  function pump(r: Session) {
    let slots =
      num("MAX_CONCURRENT", 2) -
      [...r.jobs.values()].filter((j) => j.state === "active").length;
    for (const [id, j] of r.jobs)
      if (j.state === "approved" && slots-- > 0) {
        j.state = "active";
        j.until = Date.now() + num("TRANSFER_MS", 1800000);
        for (const s of [r.owner, j.sender]) s.emit("begin", id, ice());
      }
  }
  function end(r: Session, id: string, reason: string) {
    const j = r.jobs.get(id);
    if (!j) return;
    r.jobs.delete(id);
    for (const s of [r.owner, j.sender]) s.emit("ended", id, reason);
    pump(r);
  }
  function close(r: Session) {
    rooms.delete(r.info.code);
    r.jobs.clear();
    for (const s of [...r.senders, r.owner]) {
      s.emit("closed", "Room closed, expired or offline. Get a new code.");
      s.disconnect(true);
    }
  }
  function sweep() {
    for (const [k, v] of rates) if (v.end <= Date.now()) rates.delete(k);
    for (const r of rooms.values()) {
      if (r.info.expires <= Date.now()) close(r);
      else
        for (const [id, j] of r.jobs)
          if (j.until <= Date.now()) end(r, id, "Timed out. Retry.");
    }
  }
  const timer = setInterval(sweep, 1000);
  timer.unref();
  http.on("close", () => clearInterval(timer));
  io.on("connection", (s) => {
    const addr = ip(s.request);
    if (io.engine.clientsCount > num("MAX_CONNECTIONS", 1000)) {
      s.disconnect(true);
      return;
    }
    let room: Session | undefined;
    const idle = setTimeout(() => {
      if (!room) s.disconnect(true);
    }, 120000);
    let count = 0,
      reset = 0;
    s.use(([event, ...args], next) => {
      if (Date.now() > reset) {
        reset = Date.now() + 10000;
        count = 0;
      }
      let invalid = true;
      try {
        invalid = JSON.stringify(args).length > 30000;
      } catch {
        invalid = true;
      }
      if (++count > 160 || args.some((a) => Buffer.isBuffer(a)) || invalid) {
        s.disconnect(true);
        return;
      }
      if (room && room.info.expires <= Date.now()) {
        close(room);
        return;
      }
      if (typeof event === "string" && args.length <= 2) next();
    });
    const error = (msg = "Invalid request. Check your inputs and retry.") =>
      s.emit("problem", msg);
    s.on("create", (value) => {
      const name = shop.safeParse(value);
      if (room || !name.success) return error();
      if (
        rooms.size >= num("MAX_ROOMS", 200) ||
        !allow("create" + addr, num("CREATE_RATE", 15))
      )
        return error("Room limit reached. Try again later.");
      const code = uniqueCode((c) => rooms.has(c)),
        created = Date.now();
      const info = {
        name: name.data,
        created,
        code,
        limits,
        token: randomBytes(32).toString("hex"),
        expires: created + num("ROOM_MS", 14400000),
      };
      room = {
        id: randomUUID(),
        owner: s,
        info,
        senders: new Set(),
        jobs: new Map(),
      };
      rooms.set(code, room);
      s.emit("room", info);
    });
    s.on("join", (value) => {
      if (room) return error();
      if (!allow("join" + addr, num("JOIN_RATE", 12)))
        return error("Too many attempts. Wait one minute.");
      const a = z
        .strictObject({
          code: z.string().regex(/^\d{8}$/),
          token: z
            .string()
            .regex(/^[a-f0-9]{64}$/)
            .optional(),
        })
        .safeParse(value);
      const r = a.success ? rooms.get(a.data.code) : undefined;
      if (
        !r ||
        !a.success ||
        r.info.expires <= Date.now() ||
        !r.owner.connected ||
        (a.data.token && a.data.token !== r.info.token) ||
        r.senders.size >= num("MAX_SENDERS", 20)
      )
        return error(
          "Room unavailable. Check the code, expiry and shop connection.",
        );
      room = r;
      r.senders.add(s);
      r.owner.emit("customers", r.senders.size);
      s.emit("joined", { ...r.info, token: undefined });
    });
    s.on("request", (value) => {
      const r = room;
      if (
        !r ||
        !r.senders.has(s) ||
        [...r.jobs.values()].some((j) => j.sender === s)
      )
        return error();
      if (!allow("job" + addr, num("REQUEST_RATE", 40)))
        return error("Request limit reached. Wait one minute.");
      const m = manifest(limits).safeParse(value);
      if (!m.success || Buffer.byteLength(JSON.stringify(value)) > 24000)
        return error();
      const id = randomUUID();
      r.jobs.set(id, {
        sender: s,
        state: "pending",
        until: Date.now() + 300000,
      });
      s.emit("waiting", id);
      r.owner.emit("incoming", { id, data: m.data });
    });
    s.on("action", (id, op) => {
      const r = room,
        j = r?.jobs.get(id);
      if (!r || !j || (s !== r.owner && s !== j.sender)) return error();
      if (op === "cancel") return end(r, id, "Cancelled. Retry to start over.");
      if (s !== r.owner) return error();
      if (op === "complete" && j.state === "active")
        return end(r, id, "Received");
      if (j.state !== "pending") return error();
      if (op === "reject") return end(r, id, "Rejected by shop.");
      if (op !== "accept") return error();
      j.state = "approved";
      for (const peer of [s, j.sender]) peer.emit("queued", id);
      pump(r);
    });
    s.on("signal", (id, value) => {
      const r = room,
        j = r?.jobs.get(id),
        m = signal.safeParse(value);
      if (
        !r ||
        !j ||
        j.state !== "active" ||
        (s !== r.owner && s !== j.sender) ||
        !m.success
      )
        return error();
      if ("type" in m.data) {
        if (m.data.type === "offer") {
          if (s !== j.sender || j.offered) return error();
          j.offered = true;
        } else {
          if (s !== r.owner || !j.offered || j.answered) return error();
          j.answered = true;
        }
      } else {
        j.candidates = (j.candidates ?? 0) + 1;
        if (j.candidates > 128) return error();
      }
      (s === r.owner ? j.sender : r.owner).emit("signal", id, m.data);
    });
    s.on("disconnect", () => {
      clearTimeout(idle);
      const r = room;
      if (!r || rooms.get(r.info.code) !== r) return;
      if (s === r.owner) return close(r);
      r.senders.delete(s);
      r.owner.emit("customers", r.senders.size);
      for (const [id, j] of r.jobs)
        if (j.sender === s) end(r, id, "Sender offline. Start again.");
    });
  });
  return { http, io, rooms, sweep };
}
