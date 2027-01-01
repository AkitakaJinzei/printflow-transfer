# Architecture

```mermaid
flowchart TD
  V["Shared Vite build on Vercel"] --> C["Customer browser"]
  V --> R["Receiving browser"]
  C <-->|WSS| S["One Node process"]
  R <-->|WSS| S
  S --> M["Volatile rooms and job states"]
  C <-->|WebRTC| R
  C <-->|Encrypted packets| T["Optional TURN"]
  T <-->|Encrypted packets| R
  R --> D["Authorized folder or local download"]
```

Each room has a UUID, collision-checked eight-digit lookup code, 256-bit invitation token, creation and expiry times, owner socket, sender set and job map. The owner socket's connection is the online status. Each socket belongs to at most one room. Only the matched owner and submitting socket receive job events. A pending request becomes eligible on approval. The server starts eligible jobs in insertion order while room capacity remains. Each customer may have one live request. Jobs expire or disappear on terminal events.

Signaling validates and forwards metadata. A receiver keeps temporary history locally in its tab across code rotation. Download before clearing history, leaving or refreshing. A restart, rolling replacement or failover drops rooms. Run one replica, without cluster mode. Sticky routing alone cannot ensure that new senders find the owner. For later scale, encode a shard routing prefix in invitations and codes, dispatch both roles to the same process and drain old shards. No shared database is needed for that design.

## Future Electron POS

Reuse the shared schemas and ordered transfer protocol from a sandboxed renderer. Replace the folder sink with a narrow preload API. Have the main process validate the manifest again, enforce a user-approved Windows root, reserve unique paths, write temporary files and commit after verification. Create a local order UUID mapped to transfer ID, receipt hashes, instructions and a POS transaction. Require operator confirmation for queueing and printing. Avoid exposing Node or arbitrary paths to web content. The standalone website does not install or depend on this integration.
