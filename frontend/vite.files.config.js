import { resolve } from "node:path";
import { loadEnv } from "vite";
export default ({ mode }) => {
  const remote = loadEnv(mode, process.cwd()).VITE_FILES_API;
  return {
    esbuild: { jsx: "automatic" },
    build: {
      outDir: remote && remote !== "/api" ? "dist-cloud" : "dist-files",
      rollupOptions: { input: resolve("files.html") },
    },
    server: { proxy: { "/api": "http://127.0.0.1:8000" } },
  };
};
