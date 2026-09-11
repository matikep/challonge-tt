import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { syncMiddleware, claveDeAdministracion } from "./server/sync.mjs";

/** El mismo middleware de sync corre en dev y en producción. */
const sync = () => ({
  name: "torneo-sync",
  // Cuerpo de bloque a propósito: si devolvemos el valor de .use(), Vite lo
  // interpreta como un hook "post" y explota al arrancar.
  configureServer(s) {
    s.middlewares.use(syncMiddleware);
    s.httpServer?.once("listening", () => {
      const port = s.config.server.port;
      console.log(
        `\n  Administración: http://localhost:${port}/#/sorteo?k=${claveDeAdministracion()}\n`,
      );
    });
  },
  configurePreviewServer(s) {
    s.middlewares.use(syncMiddleware);
  },
});

export default defineConfig({
  plugins: [react(), sync()],
  server: {
    host: true,
    port: Number(process.env.PORT) || 5173,
    // Vite sirve la carpeta del proyecto: sin esto, cualquiera en la red podría
    // bajarse las claves. Reemplaza la lista por defecto, por eso la repite.
    fs: {
      deny: [
        ".env",
        ".env.*",
        "*.{crt,pem}",
        "**/.git/**",
        ".claves.json",
        ".torneo.json",
      ],
    },
  },
});
