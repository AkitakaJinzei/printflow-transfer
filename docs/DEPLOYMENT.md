# Deployment runbook

Use Node 24, a single persistent Node process and one static web build. The standalone app has no migrations or shop records. The deployment targets below require your accounts. Check provider pricing before selecting resources.

## Local network

First follow README.md. For a two-device trial use trusted HTTPS on a reverse proxy reachable by both devices, for example an existing Caddy installation on the receiving computer. Reserve a LAN IP such as 192.168.1.20. Use a certificate trusted on both devices. A Caddyfile for a private test is below.

```
https://192.168.1.20 {
  tls internal
  reverse_proxy /socket.io/* 127.0.0.1:3001
  reverse_proxy localhost:5173
}
```

Set FRONTEND_URL, ALLOWED_ORIGINS and VITE_SIGNAL_URL to https://192.168.1.20 without trailing slash. Restart npm run dev and run caddy run in the directory with the Caddyfile. Allow TCP 443 on the private network only. Use a trusted development CA on the test devices or use the public staging deployment instead. Never share a CA private key. Do not expose Vite on the public internet. Open the HTTPS address on both devices and scan the new QR. Avoid guest Wi-Fi client isolation. Remove test trust and firewall exceptions after testing.

## GitHub

Create an empty private repository. Check that .env and document samples are absent from git status. Run in the extracted root, replacing the remote.

```sh
git init -b main
git add .
git status
git commit -m "Build PrintFlow Transfer and verification suite"
git remote add origin https://github.com/YOUR-ACCOUNT/printflow-transfer.git
git push -u origin main
```

Require the verify job on pull requests. Use the same repo root for both providers. No provider account is needed by customers or shop operators.

## Render and Vercel

1. Pick a stable frontend domain. Create a Render Web Service from main, Node runtime, root directory left blank, build command npm ci --include=dev, start command npm start, health path /health. Use an always-on single instance. Set NODE_VERSION=24 and NODE_ENV=production. Let the provider assign PORT. Set FRONTEND_URL and ALLOWED_ORIGINS to the exact HTTPS web origin. Comma-separate additional trusted origins without spaces. Avoid preview wildcards.
2. Set the server-only ICE and limit variables below. Verify the TLS proxy forwards WebSocket upgrades and overwrites X-Forwarded-Proto with https. Keep the raw origin port private. Only set TRUST_PROXY=1 when the rightmost X-Forwarded-For entry is a trustworthy client IP. Otherwise the default buckets by socket peer and can throttle unrelated shops behind one proxy. Test before launch.
3. Import the same repository into Vercel. Select Other, root directory repository root. vercel.json runs npm ci --include=dev and npm run build and publishes apps/web/dist. Set only VITE_SIGNAL_URL to the full HTTPS Render origin, without /socket.io or a trailing slash. Pin connect-src in vercel.json to the specific wss:// signaling origin in place of wss: once known. Redeploy after changing Vite variables.
4. If the assigned Vercel domain differs, update the server allowlist and restart it. Check the health URL for {"ok":true}. Confirm a 101 WebSocket upgrade, no mixed content, and working QR join on a different network. Test a disallowed origin. Keep logs free of tokens and customer metadata.

## Server settings

| Key | Initial deployment recommendation |
|---|---|
| STUN_URLS | stun:turn.example.org:3478 |
| TURN_URLS | turn:turn.example.org:3478?transport=udp,turns:turn.example.org:5349?transport=tcp |
| TURN_SECRET | Server-only shared random value of at least 32 characters |
| RELAY_ONLY | 0 allows direct and fallback, 1 forces relay testing or address privacy |
| ROOM_MS / TRANSFER_MS | 14400000 / 1800000, four hours and thirty minutes respectively |
| MAX_FILE_BYTES / MAX_BATCH_BYTES | 100000000 / 150000000, decimal bytes |
| CHUNK_BYTES | 16384, allowed range 1024–32768 |
| MAX_ROOMS / MAX_CONNECTIONS | 200 / 1000 upper bounds, lower until load tested |
| MAX_SENDERS / MAX_CONCURRENT | 20 joined / 2 active per room |
| CONNECT_RATE / CREATE_RATE / JOIN_RATE / REQUEST_RATE | 80 / 15 / 12 / 40 per IP per minute, tune after shared Wi-Fi tests |

Use .env.example locally. Leave STUN_URLS and TURN_URLS empty only for local host-candidate trials. The application has no built-in public relay. Keep credentials out of the client and Git.

## TURN

Choose a managed TURN REST service compatible with coturn time-limited HMAC credentials or operate a separate public coturn host. A provider using a proprietary credential API needs an adapter. Generate the secret once with node -e "console.log(require('node:crypto').randomBytes(48).toString('hex'))" in a private terminal and place it in both secret stores. Synchronize clocks. Example coturn settings follow. Substitute live DNS, secret and certificate paths.

```ini
realm=turn.example.org
use-auth-secret
static-auth-secret=REPLACE_AT_DEPLOYMENT
listening-port=3478
tls-listening-port=5349
cert=/etc/turn/fullchain.pem
pkey=/etc/turn/key.pem
min-port=49160
max-port=49259
no-cli
no-multicast-peers
total-quota=80
user-quota=4
```

Use valid certificates. Permit UDP/TCP 3478, TLS TCP 5349 and the UDP relay range. Configure external-ip if behind NAT. Block private, loopback, link-local, multicast and infrastructure peer destinations at the relay and firewall, including IPv6. Limit bandwidth and spend, monitor allocations and test quota exhaustion. Consider a dedicated TLS listener on 443 for restrictive networks. Set RELAY_ONLY=1 temporarily. Verify a selected relay candidate in browser WebRTC diagnostics, transfer a known file and compare its SHA-256. Restore 0 for direct-first operation. Never deploy the test STUN responder.

## Updates and rollback

Test changes on staging with its own server, origins and credentials. Tag a known good Git revision. Drain sessions and announce maintenance before replacing the signaling process. Keep protocol versions compatible during rollout or replace both deployments during downtime. Deploy the server then the web build and repeat receipt and isolation tests. Roll back both to the same previous revision and restore matching environment variables. Have shops reload and generate fresh rooms. No per-shop redeployment is required.

Provider references: [Render WebSockets](https://render.com/docs/websocket), [Vercel configuration](https://vercel.com/docs/project-configuration/vercel-json), [coturn options](https://github.com/coturn/coturn/wiki/turnserver).
