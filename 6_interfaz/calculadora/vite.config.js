import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";

const raiz = fileURLToPath(new URL("../../", import.meta.url));

// La calculadora importa el motor y los datos desde las capas del proyecto, sin copiarlos.
export default defineConfig({
  plugins: [react()],
  server: { port: 5174, strictPort: true, fs: { allow: [raiz] } },
  resolve: { alias: { "@proyecto": raiz } },
});
