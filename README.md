# PrintFlow Transfer

**Send. Receive. Print.** A shared website for independent print shops. Each receiving browser creates its own temporary room. No accounts, database or document upload service. Keep both tabs online and awake until the shop confirms receipt.

## Start in VS Code on Windows 11

Install Node.js 24 with npm. Extract the archive, open the folder containing package.json in VS Code, and use Terminal → New Terminal. These PowerShell commands start both services.

```powershell
node --version
npm.cmd --version
Copy-Item .env.example .env
npm.cmd ci
npm.cmd run dev
```

Copy the example only on first setup. If using Bash, use cp and npm. Open [localhost](http://localhost:5173) in two separate browser profiles. In one choose Receive Files and create a room. In the other choose Send Files, enter the code, verify the shop, add a document and request transfer. Accept it on the receiver, wait for Received, then download. Ctrl+C stops both services. A phone cannot use your computer's localhost URL. See [deployment](docs/DEPLOYMENT.md) for LAN and internet setup.

## Verification

Stop the development servers first. Run these from the repository root with a clean development configuration.

```sh
npm ci
npm run lint
npm run typecheck
npm test
npm run build
npm audit --audit-level=critical
npx playwright install chromium
npm run e2e
```

The Playwright suite starts its own servers on 5173 and 3001 and an isolated loopback STUN responder on UDP 3489. Production uses operator-configured ICE services. See [test procedures](docs/TEST_PLAN.md) and [actual results](docs/TEST_REPORT.md) before relying on a particular browser or network.

## Project map

| Path | Contents |
|---|---|
| apps/web/src | React views, styles, session controller and RTC engine |
| apps/signaling-server/src | Node service entry, room registry, admission and routing |
| packages/shared/src | Zod schemas, signatures, incremental integrity and progress |
| tests | Vitest, integration, component and local STUN harness |
| tests/e2e | Playwright workflows with generated disposable documents |
| docs/evidence | Local verification output |
| .github/workflows | Continuous integration |
| Root | One npm lockfile, TS, Vite, ESLint, Playwright, Vercel and environment settings |

One root dependency graph keeps shared types identical. Features are grouped by responsibility. Join, selection, progress, errors and history are states of a live session, so transitions preserve its sockets. Help, settings and privacy use dialogs.

## Reference

[User guide](docs/USER_GUIDE.md) · [Architecture](docs/ARCHITECTURE.md) · [Checklist](docs/REQUIREMENTS.md) · [Protocol](docs/TRANSFER_PROTOCOL.md) · [Security](docs/SECURITY.md) · [Troubleshooting](docs/TROUBLESHOOTING.md) · [Changes](docs/CHANGELOG.md)
