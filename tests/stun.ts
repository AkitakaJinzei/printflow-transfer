// IPv4 loopback-only STUN Binding responder for isolated browser test runners.
import { createSocket } from "node:dgram";
const udp = createSocket("udp4");
udp.on("message", (m, peer) => {
  if (
    peer.address !== "127.0.0.1" ||
    m.length < 20 ||
    m.readUInt16BE(0) !== 1 ||
    m.readUInt32BE(4) !== 0x2112a442
  )
    return;
  const reply = Buffer.alloc(32);
  reply.writeUInt16BE(0x101);
  reply.writeUInt16BE(12, 2);
  m.copy(reply, 4, 4, 20);
  reply.writeUInt16BE(0x20, 20);
  reply.writeUInt16BE(8, 22);
  reply[25] = 1;
  reply.writeUInt16BE(peer.port ^ 0x2112, 26);
  reply.writeUInt32BE(0x7f000001 ^ 0x2112a442, 28);
  udp.send(reply, peer.port, peer.address);
});
udp.bind(3489, "127.0.0.1", () => console.log("Test STUN ready"));
