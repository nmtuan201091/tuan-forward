import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// Dev server proxy: trỏ /api sang backend FastAPI/NestJS khi làm MVP thật.
export default defineConfig({
  plugins: [react()],
  server: {
    port: 5173,
    proxy: {
      "/api": {
        target: process.env.VITE_PROXY_TARGET || "http://127.0.0.1:8000",
        changeOrigin: true,
        rewrite: (p) => p.replace(/^\/api/, ""),
      },
    },
  },
  build: {
    rollupOptions: {
      output: {
        // Tách vendor thành chunk riêng để tận dụng cache & giữ chunk dưới ngưỡng cảnh báo 500 kB.
        manualChunks(id: string) {
          if (!id.includes("node_modules")) return undefined;
          if (id.includes("oidc-client-ts")) return "vendor-oidc";
          if (id.includes("@tanstack/react-query") || id.includes("@tanstack/query-core")) return "vendor-query";
          if (id.includes("react-router") || id.includes("@remix-run")) return "vendor-router";
          if (id.includes("react-dom") || id.includes("/react/") || id.includes("scheduler")) return "vendor-react";
          return "vendor";
        },
      },
    },
  },
});
