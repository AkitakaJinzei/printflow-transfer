import react from "@vitejs/plugin-react";
import tailwind from "@tailwindcss/vite";
import { defineConfig, loadEnv } from "vite";

export default defineConfig(({ command, mode }) => {
  const env = loadEnv(mode, process.cwd(), "VITE_");

  const productionServer =
    "https://printflow-transfer-server.onrender.com";

  const configured = env.VITE_SIGNAL_URL?.trim()
    .replace(/\/+$/, "");

  const signalUrl = configured?.startsWith("https://")
    ? configured
    : productionServer;

  return {
    root: "apps/web",
    envDir: process.cwd(),

    plugins: [react(), tailwind()],

    define:
      command === "build"
        ? {
            "import.meta.env.VITE_SIGNAL_URL":
              JSON.stringify(signalUrl),
          }
        : {},

    server: {
      port: 5173,
      strictPort: true,
      host: true,
    },
  };
});
