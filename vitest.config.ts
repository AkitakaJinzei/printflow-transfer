import { defineConfig } from "vitest/config";
export default defineConfig({
  test: {
    include: ["**/*.test.ts", "**/*.test.tsx"],
    coverage: {
      include: [
        "packages/shared/src/*.ts",
        "apps/signaling-server/src/server.ts",
      ],
    },
  },
});
