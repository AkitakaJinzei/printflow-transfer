# Transfer protocol v1

```mermaid
sequenceDiagram
  participant C as Customer
  participant S as Signaling
  participant R as Shop
  R->>S: create(name)
  S-->>R: room(code, token, expires, limits)
  C->>S: join(code, optional token)
  S-->>C: joined(name, code, expires, limits)
  C->>S: request(manifest)
  S-->>C: waiting(id)
  S-->>R: incoming(id, data)
  R->>S: action(id, accept)
  S-->>C: queued then begin(id, ice)
  S-->>R: queued then begin(id, ice)
  C->>S: signal(id, offer)
  S->>R: offer
  R->>S: signal(id, answer)
  S->>C: answer
  Note over C,R: Trickle ICE through S in both directions
  loop Each document in order
    R->>C: ready with index and offset
    C->>R: Ordered binary chunks per credit window
    C->>R: sha256 digest after final window
  end
  R->>S: action(id, complete)
  S-->>C: ended(id, Received)
  S-->>R: ended(id, Received)
```

## Rules

Socket.IO uses WebSocket only. The URL fragment is #join/CODE/TOKEN. The page removes it on startup. Manual join omits the token. Wrong supplied tokens fail. Only owners receive the invitation secret. Server-generated UUID job IDs are checked against socket membership.

The authoritative schema is packages/shared/src/model.ts. A request contains customer (empty permitted) and 1–20 files with name, bytes and print. Print contains copies (1–999), size, custom, color, orientation, sides, pages, paper and notes. Ranges are comma-separated positive page numbers or ascending intervals. Empty means all. No page-count inference. Reject unknown keys, unsafe names, duplicate names ignoring case and limits above 24,000 UTF-8 bytes for the manifest or 32 KiB transport frames. Application event arguments also have a 30,000-character limit.

Pending → approved → active → terminal. Reject before approval, cancel from either end, or disconnect. Pending and queued deadlines are five minutes from submission. Active transfers default to 30 minutes, room lifetime to four hours. Browser inactivity timeout is 60 seconds. No resume. Start a fresh request with a new ID. Membership ends on disconnect. Cleanup runs every second.

Only active sessions may exchange signal events. Sender creates the sole reliable ordered channel labeled with the job ID. One offer and one answer are allowed. ICE may arrive before remote description and is buffered. Receiver grants one window with ASCII ready:INDEX:OFFSET, both zero-based decimal. A window is at most 524288 bytes. Each ArrayBuffer is the smallest of configured chunk size, remaining document bytes and window remainder. The sender pauses when bufferedAmount exceeds one window. Receiver serializes writes and grants another window only after consumption. Each file ends with sha256: followed by 64 lowercase hex characters from a running hash. Exact length and matching digest are required before committing that file. The next ready advances the index. Only the receiver sends complete after the last file. The acknowledgment confirms the application received the bytes. It cannot prove operator identity, printing or durable retention.

Cancellation aborts an open writer where possible. Already committed files and empty directory entries may remain. A lost final receipt is ambiguous. Check with the shop before resending.
