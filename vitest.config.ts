import { defineConfig } from "vitest/config";
import path from "node:path";

// Unit tests only: no database, no network, no Next.js runtime.
export default defineConfig({
  resolve: {
    alias: { "@": path.resolve(__dirname, ".") },
  },
  test: {
    environment: "node",
    include: ["**/*.test.ts"],
    exclude: ["node_modules/**", ".next/**", ".claude/**", "ResaPrestaTutoRef/**"],
  },
});
