import { sha256 } from "@noble/hashes/sha2.js";
import { bytesToHex } from "@noble/hashes/utils.js";
import { signature } from "./model.ts";
export const windowBytes = 524288;
export function meter(bytes: number, total: number, ms: number) {
  const speed = (bytes * 1000) / Math.max(1, ms);
  return {
    speed,
    eta: speed ? Math.ceil((total - bytes) / speed) : 0,
    percent: Math.floor((bytes * 100) / total),
  };
}
export class Check {
  private hash = sha256.create();
  offset = 0;
  constructor(
    readonly name: string,
    readonly size: number,
    readonly chunk: number,
  ) {}
  push(b: Uint8Array) {
    if (
      !b.length ||
      b.length !==
        Math.min(
          this.size - this.offset,
          this.chunk,
          windowBytes - (this.offset % windowBytes),
        )
    )
      throw Error("Invalid chunk length.");
    if (!this.offset && !signature(this.name, b))
      throw Error("File signature mismatch.");
    this.offset += b.length;
    this.hash.update(b);
  }
  finish(expected?: string) {
    if (this.offset !== this.size) throw Error("Incomplete document.");
    const digest = bytesToHex(this.hash.digest());
    if (expected !== undefined && expected !== digest)
      throw Error("Integrity mismatch. Retry with the original.");
    return digest;
  }
}
