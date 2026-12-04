import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// 前端单测基座：jsdom 环境 + Testing Library（解 provider-flux judge nit）。
// 仅覆盖纯前端守卫逻辑，不触真实后端 / 不依赖网络（契约 @b3）。
export default defineConfig({
  plugins: [react()],
  test: {
    globals: true,
    environment: "jsdom",
    include: ["src/**/*.test.{ts,tsx}"],
    setupFiles: ["./src/test-setup.ts"],
  },
});
