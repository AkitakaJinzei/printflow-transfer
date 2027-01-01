import type { Socket } from "socket.io-client";
import { type Job, total } from "../../../packages/shared/src/model.ts";
import {
  Check,
  meter,
  windowBytes,
} from "../../../packages/shared/src/transfer.ts";
export type Progress = {
  bytes: number;
  speed: number;
  eta: number;
  percent: number;
};
export type Result = { blobs: Blob[]; saved: string[] };
type Options = {
  job: Job;
  socket: Socket;
  config: RTCConfiguration;
  chunk: number;
  files?: File[];
  folder?: FileSystemDirectoryHandle;
  progress: (p: Progress) => void;
  done: (v: Result) => void;
  fail: (reason: string) => void;
};
export function connect({
  job: { id, data },
  socket,
  config,
  chunk,
  files,
  folder,
  progress,
  done,
  fail,
}: Options) {
  const pc = new RTCPeerConnection(config),
    result: Result = { blobs: [], saved: [] };
  let dc: RTCDataChannel,
    stopped = false,
    finished = false,
    timer: number,
    index = 0,
    base = 0,
    started = 0;
  let write: FileSystemWritableFileStream | undefined,
    parts: ArrayBuffer[] = [],
    check: Check,
    credit = 0;
  const current = () => data.files[index];
  function stop() {
    stopped = true;
    clearTimeout(timer);
    socket.off("signal", receive);
    dc?.close();
    pc.close();
    void write?.abort().catch(() => {});
    parts = [];
  }
  function error(e?: unknown) {
    if (stopped || finished) return;
    stop();
    fail(
      e instanceof DOMException
        ? "Connection or disk error. Check permissions, space and network, then retry."
        : e instanceof Error
          ? e.message
          : "Connection failed. Check TURN and network, then retry.",
    );
  }
  function touch() {
    clearTimeout(timer);
    timer = window.setTimeout(
      () =>
        error(Error("Transfer timeout. Check network and TURN, then retry.")),
      60000,
    );
  }
  touch();
  function report() {
    touch();
    progress({
      bytes: base + check.offset,
      ...meter(base + check.offset, total(data), performance.now() - started),
    });
  }
  const emit = (m: unknown) => socket.emit("signal", id, m);
  pc.onicecandidate = (e) => {
    if (e.candidate && !stopped) emit(e.candidate.toJSON());
  };
  pc.onconnectionstatechange = () => {
    if (pc.connectionState === "failed") error();
  };
  const pending: RTCIceCandidateInit[] = [];
  let signalChain = Promise.resolve();
  function receive(
    key: string,
    m: RTCSessionDescriptionInit | RTCIceCandidateInit,
  ) {
    if (id !== key) return;
    signalChain = signalChain
      .then(async () => {
        if ("type" in m) {
          await pc.setRemoteDescription(m);
          for (const c of pending.splice(0)) await pc.addIceCandidate(c);
          if (!files) {
            await pc.setLocalDescription(await pc.createAnswer());
            emit(pc.localDescription!.toJSON());
          }
        } else if (pc.remoteDescription) await pc.addIceCandidate(m);
        else if (pending.length < 64) pending.push(m);
        else error();
      })
      .catch(error);
  }
  socket.on("signal", receive);
  function init() {
    const f = current();
    check = new Check(f.name, f.bytes, chunk);
    if (!started) started = performance.now();
  }
  function ready() {
    credit = Math.min(windowBytes, current().bytes - check.offset);
    dc.send("ready:" + index + ":" + check.offset);
  }
  async function open() {
    init();
    if (folder) {
      const name = id + "-" + current().name;
      const handle = await folder.getFileHandle(name, { create: true });
      write = await handle.createWritable();
      if (stopped) {
        await write.abort();
        return;
      }
      result.saved.push(name);
    }
    ready();
  }
  async function sendBlock(msg: unknown) {
    if (msg !== "ready:" + index + ":" + check.offset || !current())
      throw Error("Unexpected acknowledgment.");
    const f = files![index],
      start = check.offset;
    const bytes = new Uint8Array(
      await f.slice(start, start + windowBytes).arrayBuffer(),
    );
    for (let i = 0; i < bytes.length; i += chunk) {
      while (!stopped && dc.bufferedAmount > windowBytes)
        await new Promise((r) => setTimeout(r, 8));
      if (stopped) return;
      const b = bytes.subarray(i, i + chunk);
      check.push(b);
      dc.send(b);
    }
    report();
    if (check.offset === f.size) {
      dc.send("sha256:" + check.finish());
      base += f.size;
      index++;
      if (current()) init();
    }
  }
  async function ingest(msg: string | ArrayBuffer) {
    if (typeof msg === "string") {
      if (!/^sha256:[a-f0-9]{64}$/.test(msg)) throw Error("Invalid digest.");
      check.finish(msg.slice(7));
      if (write) {
        await write.close();
        write = undefined;
      } else
        result.blobs.push(
          new Blob(parts, { type: "application/octet-stream" }),
        );
      parts = [];
      base += current().bytes;
      index++;
      if (stopped) return;
      if (current()) await open();
      else {
        finished = true;
        clearTimeout(timer);
        done(result);
        socket.emit("action", id, "complete");
      }
      return;
    }
    check.push(new Uint8Array(msg));
    if (write) await write.write(msg);
    else parts.push(msg);
    if (check.offset % windowBytes === 0 || check.offset === current().bytes) {
      report();
      if (check.offset < current().bytes) ready();
    }
  }
  function attach(channel: RTCDataChannel) {
    if (
      dc ||
      channel.label !== id ||
      !channel.ordered ||
      channel.maxRetransmits !== null ||
      channel.maxPacketLifeTime !== null
    ) {
      channel.close();
      error();
      return;
    }
    dc = channel;
    dc.binaryType = "arraybuffer";
    dc.onerror = () => error();
    dc.onclose = () => {
      if (!stopped && !finished) window.setTimeout(() => error(), 1500);
    };
    dc.onopen = () => {
      if (files) init();
      else void open().catch(error);
    };
    let chain = Promise.resolve(),
      queued = 0;
    dc.onmessage = ({ data: msg }) => {
      if (stopped || finished) return;
      if (
        typeof msg === "string"
          ? msg.length > 100
          : files ||
            !(msg instanceof ArrayBuffer) ||
            (credit -= msg.byteLength) < 0
      ) {
        error();
        return;
      }
      if (++queued > windowBytes / 1024 + 2) {
        error();
        return;
      }
      chain = chain
        .then(async () => {
          if (!stopped && !finished)
            await (files ? sendBlock(msg) : ingest(msg));
          queued--;
        })
        .catch(error);
    };
  }
  if (files) {
    attach(pc.createDataChannel(id, { ordered: true }));
    void (async () => {
      await pc.setLocalDescription(await pc.createOffer());
      emit(pc.localDescription!.toJSON());
    })().catch(error);
  } else pc.ondatachannel = (e) => attach(e.channel);
  return stop;
}
