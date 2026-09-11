// Servidor para el día del torneo: sirve dist/ + la sincronización.
//   npm run build && npm start
// En Coolify corre dentro del contenedor del Dockerfile.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, join, normalize } from "node:path";
import { syncMiddleware, claveDeAdministracion } from "./server/sync.mjs";

const PORT = Number(process.env.PORT) || 5173;
const DIST = new URL("./dist/", import.meta.url).pathname;
const PUBLICA = process.env.PUBLIC_URL || `http://localhost:${PORT}`;

const TIPOS = {
  ".html": "text/html; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".json": "application/json",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

createServer((req, res) =>
  syncMiddleware(req, res, async () => {
    const pedido = decodeURIComponent((req.url || "/").split("?")[0]);
    // normalize() corta los ../ antes de tocar el disco
    const rel = normalize(pedido)
      .replace(/^(\.\.[/\\])+/, "")
      .replace(/^\/+/, "");
    for (const archivo of [rel, "index.html"]) {
      try {
        const cuerpo = await readFile(join(DIST, archivo));
        res.writeHead(200, {
          "content-type": TIPOS[extname(archivo)] || "application/octet-stream",
          // Los assets llevan hash en el nombre; el index no, así que no se cachea
          "cache-control": archivo.startsWith("assets/")
            ? "public, max-age=31536000, immutable"
            : "no-cache",
        });
        return res.end(cuerpo);
      } catch {
        /* probamos con index.html */
      }
    }
    res.writeHead(404).end('No encontrado. ¿Corriste "npm run build"?');
  }),
).listen(PORT, "0.0.0.0", () => {
  // El link de administración sale solo por el log: no se muestra a nadie más.
  console.log(`\n  Taca-Taca listo en el puerto ${PORT}`);
  console.log(`  Público:        ${PUBLICA}`);
  console.log(
    `  Administración: ${PUBLICA}/#/sorteo?k=${claveDeAdministracion()}`,
  );
  console.log("  Los links de cada mesa aparecen en la pantalla de Sorteo.\n");
});
