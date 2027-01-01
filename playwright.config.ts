import { defineConfig } from "@playwright/test";
const webkit = process.env.BROWSER === "webkit";
const firefox = process.env.BROWSER === "firefox";
export default defineConfig({
  testDir: "tests/e2e",
  timeout: 180000,
  workers: 1,
  expect: { timeout: 15000 },
  use: {
    baseURL: "http://localhost:5173",
    actionTimeout: 15000,
    browserName: webkit ? "webkit" : firefox ? "firefox" : "chromium",
    launchOptions: webkit
      ? {}
      : firefox
        ? { firefoxUserPrefs: { "media.peerconnection.ice.loopback": true } }
        : {
            args: ["--allow-loopback-in-peer-connection"],
            executablePath: process.env.CHROME_BIN,
          },
  },
  webServer: {
    command:
      'npx concurrently -k "node --import tsx tests/stun.ts" "npm run dev"',
    url: "http://localhost:5173",
    reuseExistingServer: false,
    env: {
      ROOM_MS: process.env.SHORT_ROOM ? "2500" : "14400000",
      STUN_URLS: "stun:127.0.0.1:3489",
      JOIN_RATE: "100",
      CREATE_RATE: "50",
    },
  },
});
