// Copia el worker de MapLibre a public/ para servirlo sin transformar (Vite lo rompe si lo procesa).
import { mkdirSync, copyFileSync, readdirSync } from "node:fs";
const dist = new URL("./node_modules/maplibre-gl/dist/", import.meta.url);
const destino = new URL("./public/maplibre/", import.meta.url);
mkdirSync(destino, { recursive: true });
for (const f of readdirSync(dist).filter((x) => /^maplibre-gl-(worker|shared)\.mjs$/.test(x))) copyFileSync(new URL(f, dist), new URL(f, destino));
console.log("worker de MapLibre copiado a public/maplibre/");
