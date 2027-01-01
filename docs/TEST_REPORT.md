# PrintFlow Transfer verification report

**2027-01-01 · Local release candidate.** Chromium passed the main acceptance workflow, including verified downloads through 100 MB. WebKit passed the two selected tests. Firefox transfer checks failed in this environment. Public deployment and physical-device acceptance remain outstanding.

## Execution environment

Debian 13 x64 sandbox, Node 24.24.0, npm 11.21.3, Vitest 5.1.2, Playwright 1.66.1. Headless Chromium 158.0.8127.0 from @sparticuz/chromium, Playwright Firefox 162.0.1 and WebKit 27.2 on Linux. Independent browser contexts on one machine. Mobile means a 375 × 812 viewport. Loopback networking only. Browser tests used the Vite development server and real Node signaling. A separate production build and static landing-page rendering were checked.

## Results

| ID | Test and expected outcome | Actual result | Status |
|---|---|---|---|
| B1 | Clean npm ci, lint, typecheck, tests and production build succeed | Clean copy installed 356 packages and completed all commands | Pass |
| B2 | No critical dependency findings | npm audit reported 0 known vulnerabilities | Pass |
| U1 | Reject traversal, executable disguise, unsafe text, invalid specs and manifest limits | Invalid examples rejected, valid batch totaled correctly | Pass |
| U2 | Reject invalid signatures | Invalid samples and MZ prefix rejected | Pass |
| U3 | Reconstruct ordered chunks, verify digest and meter, reject corruption | Original bytes recovered, bad length and digest threw, speed and ETA matched | Pass |
| U4 | Disable empty submission and allow printing edits | React Testing Library verified disabled button and copy input | Pass |
| S1 | Eight-digit format and retry collision | First collision skipped | Pass |
| S2 | Health, separate shops, gated offer, answer, ICE, completion and cleanup | Unauthorized requests blocked, allowed signals routed, closed room removed | Pass |
| S3 | Origin and token checks, join rate, rejection, expiry and reconnect | Invalid attempts denied, expired state removed, reconnect lacked prior privileges | Pass |
| S4 | Two senders with one active slot | Queued job started on disconnect, cancel emptied jobs | Pass |
| S5 | Limit connections and oversized metadata | Invalid payload rejected, oversize disconnected, excess client refused | Pass |
| S6 | Issue temporary TURN credentials on approval | Future timestamp and credential distinct from secret | Pass |
| E1 | Chromium manual join, mobile width, 1,024 B and 1 MB, instructions and ZIP | Both download hashes matched, Bind left exported, ZIP header recognized | Pass |
| E2a | 10 MB invitation-link transfer | SHA-256 matched, 100% shown, 2.023 s | Pass |
| E2b | 50 MB invitation-link transfer | SHA-256 matched, 100% shown, 7.404 s | Pass |
| E2c | 100 MB invitation-link transfer | SHA-256 matched, 100% shown, 9.405 s | Pass |
| E3 | Two shops receive concurrently | Each saw only its intended download | Pass |
| E4 | Reject, resubmit, cancel in progress, deny closed room | Retry controls appeared, receiver saw cancellation, stale link refused | Pass |
| E5 | Reject executable, duplicate and oversized inputs | All rejected, including 100,000,001 bytes | Pass |
| E6 | Two customers at one shop | Both files downloaded with matching hashes | Pass |
| E7 | Receiver leaves before approval | Sender saw recovery message and join form | Pass |
| E8 | Expire room at 2.5 seconds | Receiver notified and expired invitation denied | Pass |
| E9 | Force unavailable TURN | Retry shown, no download created | Pass |
| T1 | Chromium E1 with relay-only transport | Local UDP TURN accepted ephemeral credentials and both download hashes matched | Pass |
| W1 | Linux WebKit E1 and E5 | Both passed | Pass |
| F1 | Firefox E1 and E3 direct | Receipt timeouts. Separate Firefox diagnostic reported ICE failure | Fail |
| F2 | Firefox E1 using local TURN | Connection failure and no receipt within 45 seconds | Fail |
| F3 | Firefox E5 validation | Passed in direct run. A separate relay-run setup timed out waiting for shop input during development | Pass |
| M1 | Real Chrome, Edge, Safari, iOS, Android and physical QR | Hardware and branded browser matrix unavailable | Blocked |
| M2 | Real Wi-Fi, mobile data, NAT, public TURN and TLS deployment | No external endpoints or independent networks configured | Blocked |
| M3 | Native folder streaming, disk full, permissions, macros, all format variants and assistive technology | Manual matrix pending | Not Run |
| M4 | Slow links, actual server restart during transfer, load and independent security assessment | Procedures supplied, disconnect and room cleanup exercised separately | Not Run |

## Evidence and interpretation

The archive contains raw command logs under docs/evidence. Unit and integration run totals are 10 passed in 3 files. V8 coverage for the signaling service and shared model and transfer helpers was 87.07% statements, 82.37% branches, 95.91% functions and 92.37% lines. This excludes the browser controller, RTC orchestration, UI and process bootstrap. Chromium ran nine default cases plus E8, E9 and a relay-only repeat of E1. Direct runs used a loopback STUN responder. The separate temporary fixture used node-turn 0.0.6 outside the application with ephemeral matching credentials. This does not validate coturn, public NAT traversal or TLS relay service.

For E2, observed receiver JavaScript heap samples after download were approximately 35.1, 76.6 and 123 MB. These coarse snapshots exclude some native and Blob storage and are not peak RSS or a leak test. The fallback holds the received batch in memory. Elapsed times include browser approval and download handling. Test files contained generated ASCII bytes. Tests verified the invitation URL encoded into the QR, without scanning a physical display. ZIP checks inspected the header. Individual downloads were independently hashed using Node crypto.

## Defects and disposition

- The installed Chromium launcher pointed at a missing binary. A standalone headless Chromium executable was selected using CHROME_BIN. Linux WebKit required additional runtime libraries, supplied in scratch before the passing rerun.
- Host-only Chromium initially gathered no usable candidate. Added an isolated loopback STUN responder to the test harness and verified direct and relay-only transfers. No mock peer or file transport was used.
- The sandbox denied the tsx command-line IPC socket. Node now loads tsx through --import. A strict typing issue in packet filtering was corrected. Clean build and tests passed after those changes.
- Firefox signaling worked but the transfer did not establish. The sandbox has only loopback and restricts interface enumeration. This is a possible contributor, not a proven cause. Retest on normal networks with public STUN and TURN before promising Firefox support.
- npm warned about the environment proxy setting and esbuild install-script approval. Installation and build completed. No external GitHub workflow, hosting or paid service was changed.
