# Recovery

| Symptom | Action |
|---|---|
| npm blocked by PowerShell | Use npm.cmd and npx.cmd in VS Code with Node 24 installed. Restart the terminal after installation. |
| Cannot reach signaling | Check /health, the compiled VITE_SIGNAL_URL, HTTPS origin allowlist, WSS upgrade and forwarded protocol. Restart Vite after environment changes. |
| Invalid room or QR | Confirm the receiving tab is open, check expiry, capacity and exact code. A localhost QR works only on the same computer. Wait a minute after a rate warning. |
| Waiting for approval | Ask the operator to accept. Queued jobs wait for a slot. Submit again after expiry. |
| ICE failure or timeout | Try a supported browser and a different network. Verify TURN ports, clock, credentials, quota and TLS certificate. A relay is needed on some networks. |
| File rejected | Check format, signature, duplicate names and decimal size limits. Export as PDF. Remove unsafe punctuation. Split batches and shorten long notes. |
| Progress stopped | Keep both tabs in the foreground. Check connectivity and disk space. Cancel and resend from byte zero. |
| Integrity error | Discard suspect files, verify the original and retry. Compare Get-FileHash results if needed. |
| Folder permission denied | Select a writable folder in a secure context or use downloads. Free disk space. Check earlier commits and empty entries before resending. |
| Missing ZIP | Only in-memory multi-file batches up to 25 MB qualify. Instructions are a separate text download. |
| Server restart or room closed | Save existing downloads before reloading. Create a new room, rejoin and resend as needed. No server-side restoration exists. |
