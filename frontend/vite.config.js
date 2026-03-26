import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";

// Basic Vite config for the demo frontend.
export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), "");
  const proxyTarget = env.VITE_DEV_PROXY_TARGET || "http://127.0.0.1:8003";

  return {
    plugins: [react()],
    server: {
      host: "0.0.0.0",
      port: 5173,
      allowedHosts: true,
      proxy: {
        // Use a dev proxy so frontend works from localhost, 127.0.0.1,
        // or a LAN IP without hard-coding the backend host into browser requests.
        "/api": {
          target: proxyTarget,
          changeOrigin: true,
        },
        "/public/upload": {
          target: proxyTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
