# Traceability checklist
|ID | Acceptance | Implementation target | Evidence |
|---|---|---|---|
|R1|Single site, no accounts, DB or cloud files|web + signaling-server|build, browser|
|R2|Isolated expiring rooms, invitation, approval, queue|signaling-server|integration|
|R3|Encrypted ordered WebRTC, flow control, verification, receipt|web/src/peer.ts|browser byte comparisons|
|R4|Formats, sizes, settings per document, PHP|shared + forms|unit, browser|
|R5|QR, dashboard, history, downloads, local folder|web|browser + manual|
|R6|Responsive views, help, recovery, themes|web|mobile viewport + manual|
|R7|Limits, origin, validation, TURN credentials|server + shared|integration + security review|
|R8|CI, hosting, rollback, future POS|workflows + docs|local checks + operator verification|
|R9|Real networks, browser matrix, load|test plan|manual where unavailable|

## Release candidate review

- [x] R1 — one web root and one signaling process, clean build, E1 and E3.
- [x] R2 — expiry, lifecycle, capacity, approval, rejection and isolation, S1–S6 and E3–E8.
- [x] R3 — real peer bytes, cancellation, acknowledgment and relay exercises, U3 and E1–E4, E6 and E9.
- [x] R4 — schemas, forms, signature and size checks, local reference rates. U1–U4, E1 and E5 cover a subset. No automatic quote or page count.
- [x] R5 — dynamic QR link, dashboard, history, folder and download controls. E1–E7 exercise the download path.
- [x] R6 — light/dark UI, join and status views, dialogs, responsive forms, E1 viewport and E7/E9 recovery checks.
- [x] R7 — application controls and security review. See S2–S6 and SECURITY.md.
- [x] R8 — deployment assets and runbooks, architecture and POS extension design.
- [ ] R9 — Firefox transfer failure, real devices, public networks, load tests and production relay remain open.
- [ ] Manual sign-off for physical QR scan, native folder permissions, all document variants, rates, accessibility, provider headers and CI execution.
