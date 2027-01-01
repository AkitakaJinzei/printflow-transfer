import { it, expect, afterEach } from "vitest";
import { service, uniqueCode } from "../apps/signaling-server/src/server.ts";
import { io, type Socket } from "socket.io-client";
import request from "supertest";
import { defaults } from "../packages/shared/src/model.ts";
let server: ReturnType<typeof service>, url: string;
const clients: Socket[] = [];
async function start(env = {}) {
  server = service(env);
  await new Promise<void>((done) => server.http.listen(0, "127.0.0.1", done));
  url = "http://127.0.0.1:" + (server.http.address() as { port: number }).port;
}
function client(origin = "http://localhost:5173") {
  const c = io(url, {
    transports: ["websocket"],
    extraHeaders: { Origin: origin },
    reconnection: false,
  });
  clients.push(c);
  return c;
}
afterEach(async () => {
  clients.splice(0).forEach((c) => c.disconnect());
  if (server) await server.io.close();
});
const next = (c: Socket, e: string) =>
  new Promise<unknown[]>((resolve) => c.once(e, (...args) => resolve(args)));
const data = {
  customer: "Ana",
  files: [{ name: "a.txt", bytes: 5, print: defaults }],
};
async function pair() {
  const a = client(),
    b = client();
  a.emit("create", "Print");
  const [r] = (await next(a, "room")) as [{ code: string; token: string }];
  b.emit("join", { code: r.code });
  await next(b, "joined");
  b.emit("request", data);
  const [id] = await next(b, "waiting");
  return { a, b, id, r };
}
it("S1 code randomness format and collision retry", () => {
  const draws = ["2", "1"];
  expect(uniqueCode(() => false)).toMatch(/^\d{8}$/);
  expect(
    uniqueCode(
      (c) => c === "1",
      () => draws.pop()!,
    ),
  ).toBe("2");
});
it("S2 isolated rooms, gated SDP, candidates, receipt and cleanup", async () => {
  await start();
  await request(server.http).get("/health").expect(200);
  const { a, b, id } = await pair(),
    other = await pair();
  const offer = { type: "offer", sdp: "v=0" };
  for (const c of [b, other.a]) {
    c.emit("signal", id, offer);
    await next(c, "problem");
  }
  b.emit("action", id, "accept");
  await next(b, "problem");
  a.emit("action", id, "accept");
  await next(b, "begin");
  other.b.emit("signal", id, offer);
  await next(other.b, "problem");
  b.emit("signal", id, { bad: true });
  await next(b, "problem");
  for (const [from, to, v] of [
    [b, a, offer],
    [a, b, { ...offer, type: "answer" }],
    [b, a, { candidate: "candidate:1", sdpMid: "0", sdpMLineIndex: 0 }],
  ] as const) {
    from.emit("signal", id, v);
    expect(await next(to, "signal")).toEqual([id, v]);
  }
  a.emit("action", id, "complete");
  expect(await next(b, "ended")).toEqual([id, "Received"]);
  a.disconnect();
  await next(b, "closed");
  expect(server.rooms.size).toBe(1);
});
it("S3 admission, rate, origin, expiry and reconnect", async () => {
  await start({ JOIN_RATE: "3" });
  await next(client("https://invalid.example"), "connect_error");
  const { a, b, r, id } = await pair();
  a.emit("action", id, "reject");
  await next(b, "ended");
  const c = client();
  for (let i = 0; i < 3; i++) {
    c.emit("join", { code: r.code, token: "a".repeat(64) });
    expect(String(await next(c, "problem"))).toContain(
      i === 2 ? "attempts" : "unavailable",
    );
  }
  server.rooms.get(r.code)!.info.expires = 1;
  server.sweep();
  await next(b, "closed");
  expect(server.rooms.size).toBe(0);
  b.connect();
  b.emit("request", data);
  await next(b, "problem");
});
it("S4 queue and sender departure", async () => {
  await start({ MAX_CONCURRENT: "1" });
  const { a, b, r, id } = await pair();
  a.emit("action", id, "accept");
  await next(b, "begin");
  const c = client();
  c.emit("join", { code: r.code, token: r.token });
  await next(c, "joined");
  c.emit("request", {});
  await next(c, "problem");
  c.emit("request", data);
  const [second] = await next(c, "waiting");
  a.emit("action", second, "accept");
  await next(c, "queued");
  expect(
    [...server.rooms.get(r.code)!.jobs.values()].map((j) => j.state),
  ).toEqual(["active", "approved"]);
  b.disconnect();
  await next(c, "begin");
  c.emit("action", second, "cancel");
  await next(c, "ended");
  expect(server.rooms.get(r.code)!.jobs.size).toBe(0);
});
it("S5 connection limits, metadata size and cleanup", async () => {
  await start({ CONNECT_RATE: "3" });
  const { r } = await pair();
  const c = client();
  c.emit("join", { code: r.code });
  await next(c, "joined");
  c.emit("request", { ...data, customer: "x".repeat(25000) });
  await next(c, "problem");
  c.emit("request", "x".repeat(34000));
  await next(c, "disconnect");
  await next(client(), "connect_error");
  expect(server.rooms.get(r.code)!.senders.size).toBe(1);
});
it("S6 temporary TURN credentials only after approval", async () => {
  const secret = "x".repeat(36);
  await start({
    TURN_URLS: "turn:localhost:3478",
    TURN_SECRET: secret,
    RELAY_ONLY: "1",
  });
  const { a, b, id } = await pair();
  a.emit("action", id, "accept");
  const [, ice] = (await next(b, "begin")) as [string, RTCConfiguration];
  expect(ice.iceTransportPolicy).toBe("relay");
  expect(ice.iceServers![0].credential).not.toBe(secret);
  expect(Number(ice.iceServers![0].username!.split(":")[0])).toBeGreaterThan(
    Date.now() / 1000,
  );
});
