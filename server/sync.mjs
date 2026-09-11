// Sincronización en tiempo real sin dependencias:
//   GET  /api/state   → SSE público: empuja el estado a cada pantalla
//   POST /api/action  → aplica acciones (requiere clave en `x-clave`)
//   GET  /api/acceso  → qué rol tiene la clave enviada
//   POST /api/crear   → reclama el torneo si todavía no tiene organizador
//   GET  /api/claves  → códigos de organizador y de mesas (solo admin)
//   POST /api/claves  → código nuevo para una mesa o para el organizador (solo admin)
//
// El servidor es el ÚNICO escritor: dos árbitros cargando goles a la vez no se
// pisan porque cada uno manda una acción, no el estado entero.
//
// Las claves viven en un archivo aparte y NUNCA salen por /api/state, que es
// público: el proyector y cualquier espectador lo leen.

import { mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { reduce, EMPTY } from "../src/state/actions.js";
import { puede } from "./permisos.mjs";

// En Coolify, DATA_DIR apunta al volumen persistente. Sin volumen, cada
// redeploy borra el torneo: el contenedor arranca con disco nuevo.
const DIR = process.env.DATA_DIR || ".";
const FILE = join(DIR, ".torneo.json");
const FILE_CLAVES = join(DIR, ".claves.json");
const MAX_BODY = 1_000_000; // un torneo de 16 equipos no llega ni a 10 kB
const MESAS = ["1", "2"];

/** Escribe completo o nada: un corte a mitad de escritura no deja un JSON roto. */
function escribirAtomico(ruta, datos, modo) {
  const tmp = `${ruta}.tmp`;
  writeFileSync(tmp, datos, { mode: modo });
  renameSync(tmp, ruta);
}

function cargar() {
  try {
    return { ...EMPTY, ...JSON.parse(readFileSync(FILE, "utf8")) };
  } catch (err) {
    if (err.code !== "ENOENT")
      console.error(`[sync] ${FILE} ilegible, arranco vacío:`, err.message);
    return EMPTY;
  }
}

let state = cargar();
const clients = new Set();
let guardarPendiente = null;

// --- claves ------------------------------------------------------------------

// 9 bytes = 72 bits: adivinar uno por fuerza bruta no es un riesgo real
const nuevaClave = () => randomBytes(9).toString("base64url");

let claves = null;

function guardarClaves() {
  try {
    mkdirSync(DIR, { recursive: true });
    escribirAtomico(FILE_CLAVES, JSON.stringify(claves, null, 2), 0o600);
  } catch (err) {
    console.error(
      `\n[sync] ⚠ NO SE PUEDE ESCRIBIR EN ${DIR}: ${err.message}\n` +
        "       El torneo NO se va a guardar. Revisa el volumen persistente.\n",
    );
  }
}

/** Se inicializan al primer uso, no al importar: `vite build` no debe generar claves. */
function lasClaves() {
  if (claves) return claves;
  let guardadas = {};
  try {
    guardadas = JSON.parse(readFileSync(FILE_CLAVES, "utf8"));
  } catch (err) {
    if (err.code !== "ENOENT")
      console.error(`[sync] ${FILE_CLAVES} ilegible, genero claves nuevas`);
  }
  claves = {
    admin: guardadas.admin || nuevaClave(),
    mesas: { ...guardadas.mesas },
    // false hasta que alguien usa el código de organizador por primera vez
    reclamado: Boolean(guardadas.reclamado),
  };
  for (const m of MESAS) claves.mesas[m] ||= nuevaClave();
  guardarClaves();
  return claves;
}

/** La de la variable de entorno manda sobre la generada, si está definida. */
const claveAdmin = () => process.env.TORNEO_CLAVE_ADMIN || lasClaves().admin;

/**
 * Recién desplegado nadie administra: la primera persona que entra puede
 * reclamar el torneo. Con TORNEO_CLAVE_ADMIN definida no hay nada que reclamar.
 */
const sinOrganizador = () =>
  !process.env.TORNEO_CLAVE_ADMIN && !lasClaves().reclamado;

function marcarReclamado() {
  const c = lasClaves();
  if (c.reclamado) return;
  c.reclamado = true;
  guardarClaves();
}

function igual(a, b) {
  const x = Buffer.from(String(a));
  const y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
}

/**
 * @returns {{rol:"admin"}|{rol:"mesa",mesa:string}|
 *   {rol:"publico",claveInvalida?:true,sinOrganizador?:true}}
 */
export function accesoDe(clave) {
  const publico = (extra) => ({
    rol: "publico",
    ...extra,
    ...(sinOrganizador() ? { sinOrganizador: true } : {}),
  });

  if (!clave) return publico();
  if (igual(clave, claveAdmin())) {
    // Entrar como organizador por cualquier vía (el botón o el link de los
    // logs) cierra "Crear torneo": nadie más puede reclamarlo después.
    marcarReclamado();
    return { rol: "admin" };
  }
  for (const [mesa, c] of Object.entries(lasClaves().mesas))
    if (igual(clave, c)) return { rol: "mesa", mesa };
  return publico({ claveInvalida: true });
}

/** Para el log de arranque: queda como acceso de respaldo del organizador. */
export function claveDeAdministracion() {
  return claveAdmin();
}

// --- deduplicación -----------------------------------------------------------

// Ids ya aplicados: si un celular reenvía una acción porque se le cortó el
// Wi-Fi antes de recibir la respuesta, el gol no se cuenta dos veces.
const vistos = new Set();
const ordenVistos = [];
const MAX_VISTOS = 1000;

function marcarVisto(id) {
  vistos.add(id);
  ordenVistos.push(id);
  if (ordenVistos.length > MAX_VISTOS) vistos.delete(ordenVistos.shift());
}

// --- persistencia y reparto ----------------------------------------------------

function guardar() {
  clearTimeout(guardarPendiente);
  guardarPendiente = setTimeout(() => {
    try {
      mkdirSync(DIR, { recursive: true });
      escribirAtomico(FILE, JSON.stringify(state, null, 2));
    } catch (err) {
      console.error("[sync] ⚠ no se pudo guardar el torneo:", err.message);
    }
  }, 250);
}

function repartir() {
  const payload = `data: ${JSON.stringify(state)}\n\n`;
  for (const res of clients) {
    try {
      res.write(payload);
    } catch {
      clients.delete(res);
    }
  }
}

function leerBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (c) => {
      data += c;
      if (data.length > MAX_BODY) {
        reject(new Error("cuerpo demasiado grande"));
        req.destroy();
      }
    });
    req.on("end", () => resolve(data));
    req.on("error", reject);
  });
}

const json = (res, code, body) => {
  res.writeHead(code, {
    "content-type": "application/json",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(body));
};

async function leerJSON(req) {
  try {
    return JSON.parse(await leerBody(req));
  } catch {
    return undefined;
  }
}

// --- rutas -----------------------------------------------------------------------

function sse(req, res) {
  res.writeHead(200, {
    "content-type": "text/event-stream",
    "cache-control": "no-cache, no-transform",
    connection: "keep-alive",
    "x-accel-buffering": "no",
  });
  res.write(`data: ${JSON.stringify(state)}\n\n`);
  clients.add(res);

  // Sin latidos, el proxy (Cloudflare corta a los 100 s) o el ahorro de energía
  // del celular cierran la conexión
  const latido = setInterval(() => {
    try {
      res.write(": ping\n\n");
    } catch {
      clearInterval(latido);
    }
  }, 25_000);

  const cerrar = () => {
    clearInterval(latido);
    clients.delete(res);
  };
  req.on("close", cerrar);
  req.on("error", cerrar);
}

async function acciones(req, res, acceso) {
  if (req.method !== "POST") return json(res, 405, { error: "usa POST" });
  if (acceso.rol === "publico")
    return json(res, 401, {
      error: acceso.claveInvalida
        ? "el código de este link ya no es válido"
        : "falta el código del torneo",
    });

  const parsed = await leerJSON(req);
  if (parsed === undefined) return json(res, 400, { error: "JSON inválido" });
  const lote = Array.isArray(parsed) ? parsed : [parsed];

  // Todo o nada: se valida contra el estado que va quedando, y solo si el lote
  // entero pasa se confirma. Los ids se marcan como vistos recién al confirmar;
  // si no, un lote rechazado a medias perdería goles en el reintento.
  let s = state;
  const nuevos = new Set();
  for (const a of lote) {
    if (!a || typeof a.type !== "string")
      return json(res, 400, { error: "acción mal formada" });
    if (!puede(acceso, a, s))
      return json(res, 403, { error: `sin permiso para "${a.type}"` });
    if (a.id && (vistos.has(a.id) || nuevos.has(a.id))) continue;
    s = reduce(s, a);
    if (a.id) nuevos.add(a.id);
  }

  nuevos.forEach(marcarVisto);
  state = s;
  guardar();
  repartir();
  return json(res, 200, { ok: true });
}

/**
 * Primer ingreso. No hay await entre la verificación y el marcado: dos
 * pedidos simultáneos no pueden reclamarlo los dos. Devuelve el mismo código
 * que muestra el log, así el organizador tiene dos caminos para entrar.
 */
function crear(req, res) {
  if (req.method !== "POST") return json(res, 405, { error: "usa POST" });
  if (!sinOrganizador())
    return json(res, 409, { error: "este torneo ya tiene organizador" });
  marcarReclamado();
  return json(res, 200, { admin: claveAdmin() });
}

async function rutaClaves(req, res, acceso) {
  if (acceso.rol !== "admin") return json(res, 403, { error: "solo admin" });

  if (req.method === "POST") {
    const body = await leerJSON(req);
    if (body?.admin === true) {
      // Si alguien reclamó el torneo antes que el organizador, este es el
      // camino para dejarlo afuera: entrar con el link de los logs y rotar.
      if (process.env.TORNEO_CLAVE_ADMIN)
        return json(res, 409, {
          error: "el código de organizador está fijado con TORNEO_CLAVE_ADMIN",
        });
      lasClaves().admin = nuevaClave();
    } else {
      const mesa = String(body?.mesa ?? "");
      if (!MESAS.includes(mesa))
        return json(res, 400, { error: "mesa inválida" });
      lasClaves().mesas[mesa] = nuevaClave();
    }
    guardarClaves();
  }
  return json(res, 200, { admin: claveAdmin(), mesas: lasClaves().mesas });
}

/** Middleware compatible con Connect (Vite) y con node:http a secas. */
export function syncMiddleware(req, res, next) {
  const url = (req.url || "").split("?")[0];
  const seguir = next || (() => json(res, 404, { error: "no encontrado" }));

  if (url === "/api/state") return sse(req, res);

  if (!url.startsWith("/api/")) return seguir();

  if (url === "/api/crear") return crear(req, res);

  const acceso = accesoDe(req.headers["x-clave"]);
  const falla = (err) => {
    console.error("[sync]", err);
    if (!res.headersSent) json(res, 500, { error: "error interno" });
  };

  if (url === "/api/acceso") return json(res, 200, acceso);
  if (url === "/api/action")
    return void acciones(req, res, acceso).catch(falla);
  if (url === "/api/claves")
    return void rutaClaves(req, res, acceso).catch(falla);

  return json(res, 404, { error: "no encontrado" });
}
