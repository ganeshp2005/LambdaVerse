import tailwind from "@tailwindcss/vite";
export default {
  plugins: [tailwind()],
  server: {
    proxy: {
      "/local": { target: "http://127.0.0.1:8787", rewrite: (p) => p.slice(6) },
    },
  },
  esbuild: { jsx: "automatic" },
};
