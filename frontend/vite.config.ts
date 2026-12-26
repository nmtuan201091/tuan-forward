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
});
