# Verification plan

Use synthetic documents only. Record OS, device, browser version, topology, candidate type, duration, expected and actual digest, bytes saved, operator actions and failures. Use Get-FileHash -Algorithm SHA256 on Windows or sha256sum on Linux. Never collect customer filenames, invitation links, SDP or credentials in reports.

## Reproduce locally

Follow README.md first. Run npm test for all core, signaling and component cases. For one suite, use npx vitest run tests/server.test.ts or substitute model.test.ts or forms.test.tsx. Run npm run e2e with ports 3001 and 5173 free. The generated files in test-results are disposable. The STUN helper answers IPv4 binding requests only on loopback. It does not relay files or substitute for peer connections.

Extra PowerShell runs from separate clean terminals are below. Remove environment overrides before normal use. No paid TURN account is needed for the unavailable-relay case.

```powershell
$env:SHORT_ROOM="1"
npm.cmd run e2e -- -g E8
Remove-Item Env:SHORT_ROOM
$env:BROKEN_TURN="1"
$env:RELAY_ONLY="1"
$env:TURN_URLS="turn:127.0.0.1:3499"
$env:TURN_SECRET=node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
npm.cmd run e2e -- -g E9
```

For Firefox or WebKit use npx.cmd playwright install firefox webkit then set $env:BROWSER="firefox" or "webkit" and run npm.cmd run e2e -- -g "E1|E5". To use an installed Chromium-based browser set CHROME_BIN to the executable path and leave BROWSER unset. For a real relay set TURN_URLS and TURN_SECRET in a dedicated server test environment and RELAY_ONLY=1, then run npm run e2e -- -g E1. Confirm TURN allocations and selected pair. Keep the secret out of Vite and test logs.

## Manual release matrix

1. Same Wi-Fi. Open the HTTPS site on a shop PC and a phone. Scan the on-screen QR with the camera. Confirm name, code and approval. Send five generated files separately at 1 KB, 1 MB, 10 MB, 50 MB and 100 MB. Record progress, receipt, download hashes and receiver memory before, during and after clearing history.
2. Repeat from a second Wi-Fi network, then disable customer Wi-Fi and use mobile data. Confirm the selected candidate pair in browser WebRTC diagnostics. Exercise real Chrome, Edge, Firefox, macOS Safari, Android Chrome and iOS Safari. Test screen lock and background suspension.
3. Restrictive NAT. On an authorized lab network block direct UDP between endpoints while permitting the TURN TLS port. Confirm encrypted relay fallback and hash equality. Repeat with relay-only, then disable the relay and require retry without success. Restore the network policy.
4. Use a lab router to limit throughput to 1 Mbps and add 150 ms latency. Browser HTTP throttles may miss WebRTC. Send 10 MB. Observe throughput and ETA settling, and stable write backlog. Interrupt connectivity for over a minute. Verify no false receipt. Rejoin and resend from zero.
5. Create two shops, then three senders per shop. Approve all with concurrency two. Verify queue order, cancellation releasing a slot, no cross-shop entries and correct instruction exports. Test rejection and duplicate names. Close rooms and check that fresh joins fail. Run server tests for registry cleanup.
6. Restart the signaling process while sending. Expect disconnect, new room required, old invitation unavailable. Verify no recovered history from server. Confirm existing local downloads remain.
7. Test a restricted writable folder on a dedicated test profile. Deny permission, allow it, then simulate insufficient space on a disposable volume. Verify errors and fallback. Check UUID-prefixed saves, committed files, empty entries, safe retry and no auto-open. Use a desktop without directory support for fallback.
8. Review deployment headers, TLS and effective IP limits. Inspect browser signaling frames using synthetic documents only. Expect metadata, SDP, ICE and lifecycle messages, no binary payloads. Test one accepted valid example per format, misleading signatures, names with traversal and control characters, invalid page ranges and oversized metadata. Perform keyboard, focus, contrast and screen-reader checks in both themes.
