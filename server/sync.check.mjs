// Chequeo del servidor de punta a punta: levanta server.mjs con un disco
// temporal y prueba el reclamo del torneo, permisos, códigos y persistencia.
// Correr: npm run check (también corre en el Dockerfile, antes de compilar).
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { setTimeout as esperar } from "node:timers/promises";
import { fileURLToPath } from "node:url";

const PORT = 5300 + Math.floor(Math.random() * 600);
const U = `http://127.0.0.1:${PORT}`;
const RAIZ = fileURLToPath(new URL("..", import.meta.url));

async function arrancar(env) {
  const proc = spawn(process.execPath, ["server.mjs"], {
    cwd: RAIZ,
    // TORNEO_CLAVE_ADMIN vacía salvo que la prueba la pida: que no se cuele
    // la del entorno de quien corre el chequeo
    env: { ...process.env, PORT: String(PORT), TORNEO_CLAVE_ADMIN: "", ...env },
    stdio: "ignore",
  });
  for (let i = 0; i < 50; i++) {
    try {
      await fetch(`${U}/api/acceso`);
      return proc;
    } catch {
      await esperar(100);
    }
  }
  proc.kill();
  throw new Error("el servidor no arrancó");
}

function cerrar(proc) {
  if (proc.exitCode !== null || proc.signalCode !== null)
    return Promise.resolve();
  return new Promise((ok) => {
    proc.once("exit", ok);
    proc.kill();
  });
}

async function req(ruta, { clave, body } = {}) {
  const res = await fetch(U + ruta, {
    method: body === undefined ? "GET" : "POST",
    headers: {
      ...(clave ? { "x-clave": clave } : {}),
      ...(body !== undefined ? { "content-type": "application/json" } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: await res.json().catch(() => null) };
}

/** Primer mensaje del SSE público, tal como lo ve un espectador. */
async function sse() {
  const res = await fetch(`${U}/api/state`);
  const lector = res.body.getReader();
  let crudo = "";
  while (!crudo.includes("\n\n")) {
    const { value, done } = await lector.read();
    if (done) break;
    crudo += new TextDecoder().decode(value);
  }
  await lector.cancel();
  const estado = JSON.parse(
    crudo.slice(crudo.indexOf("data: ") + 6, crudo.indexOf("\n\n")),
  );
  return { crudo, estado };
}

const dirs = [];
const disco = () => {
  const d = mkdtempSync(join(tmpdir(), "torneo-"));
  dirs.push(d);
  return d;
};
const leerClaves = (dir) =>
  JSON.parse(readFileSync(join(dir, ".claves.json"), "utf8"));
const gol = (mesa, id) => ({ type: "goal", mesa, side: 0, delta: 1, id });
const equipos = Array.from({ length: 8 }, (_, i) => ({
  id: `t${i}`,
  name: `E${i}`,
}));
const accion = (clave, ...lote) => req("/api/action", { clave, body: lote });

let srv;
try {
  // --- 1. Recién desplegado: se reclama una sola vez -----------------------------
  const d1 = disco();
  srv = await arrancar({ DATA_DIR: d1 });
  assert.deepEqual((await req("/api/acceso")).json, {
    rol: "publico",
    sinOrganizador: true,
  });
  const creado = await req("/api/crear", { body: {} });
  assert.equal(creado.status, 200);
  const A = creado.json.admin;
  assert.equal(
    (await req("/api/crear", { body: {} })).status,
    409,
    "se pudo reclamar dos veces",
  );
  assert.deepEqual(
    (await req("/api/acceso")).json,
    { rol: "publico" },
    "sigue ofreciendo Crear torneo",
  );
  assert.deepEqual((await req("/api/acceso", { clave: A })).json, {
    rol: "admin",
  });
  const claves = leerClaves(d1);
  assert.equal(claves.admin, A, "el código del botón no es el de los logs");
  const [M1, M2] = [claves.mesas["1"], claves.mesas["2"]];

  // --- 2. Permisos -----------------------------------------------------------------
  const inicial = { size: 8, teams: equipos, mesas: 2 };
  inicial.seeds = equipos.map((e) => e.id);
  assert.equal(
    (await accion(A, { type: "replace", data: inicial })).status,
    200,
  );
  assert.equal((await accion(null, gol("1", "x"))).status, 401);
  assert.equal(
    (await accion(M1, gol("2", "x"))).status,
    403,
    "mesa 1 tocó la mesa 2",
  );
  assert.equal(
    (await accion(M1, { type: "patch", data: { torneo: "hackeado" } })).status,
    403,
  );
  assert.equal((await accion(M1, gol("1", "g1"))).status, 200);
  assert.equal(
    (await accion(M1, gol("1", "g2"), gol("2", "g3"))).status,
    403,
    "se aceptó un lote con una acción prohibida",
  );
  assert.equal(
    (await accion(M1, gol("1", "g2"))).status,
    200,
    "el gol del lote rechazado quedó marcado como visto",
  );
  assert.equal((await accion(M1, gol("1", "g1"))).status, 200);
  let { crudo, estado } = await sse();
  assert.deepEqual(estado.live["1"], [2, 0], "gol duplicado o perdido");
  assert.notEqual(estado.torneo, "hackeado");

  // --- 3. Códigos ------------------------------------------------------------------
  assert.equal((await req("/api/claves", { clave: M1 })).status, 403);
  assert.equal((await req("/api/claves")).status, 403);
  assert.equal(
    (await req("/api/claves", { clave: M1, body: { admin: true } })).status,
    403,
    "una mesa rotó el código de organizador",
  );
  const nuevaM1 = (await req("/api/claves", { clave: A, body: { mesa: "1" } }))
    .json.mesas["1"];
  assert.notEqual(nuevaM1, M1);
  assert.equal(
    (await req("/api/acceso", { clave: M1 })).json.claveInvalida,
    true,
  );
  assert.deepEqual((await req("/api/acceso", { clave: M2 })).json, {
    rol: "mesa",
    mesa: "2",
  });
  const rotada = await req("/api/claves", { clave: A, body: { admin: true } });
  assert.equal(rotada.status, 200);
  const A2 = rotada.json.admin;
  assert.notEqual(A2, A);
  assert.equal(
    (await req("/api/acceso", { clave: A })).json.claveInvalida,
    true,
    "el código de organizador viejo sigue sirviendo",
  );
  assert.deepEqual((await req("/api/acceso", { clave: A2 })).json, {
    rol: "admin",
  });

  // --- 4. Fugas y persistencia -------------------------------------------------------
  ({ crudo } = await sse());
  for (const k of [A, A2, M1, nuevaM1, M2])
    assert.ok(!crudo.includes(k), "el SSE público expone un código");
  await esperar(400);
  assert.equal(statSync(join(d1, ".claves.json")).mode & 0o777, 0o600);
  await cerrar(srv);
  srv = await arrancar({ DATA_DIR: d1 });
  ({ estado } = await sse());
  assert.deepEqual(
    estado.live["1"],
    [2, 0],
    "el torneo no sobrevivió al reinicio",
  );
  assert.deepEqual(
    (await req("/api/acceso")).json,
    { rol: "publico" },
    "tras reiniciar se podía volver a reclamar",
  );
  assert.equal((await req("/api/crear", { body: {} })).status, 409);
  assert.deepEqual((await req("/api/acceso", { clave: A2 })).json, {
    rol: "admin",
  });
  await cerrar(srv);

  // --- 5. Entrar con el link de los logs también cierra "Crear torneo" -----------
  const d2 = disco();
  srv = await arrancar({ DATA_DIR: d2 });
  const deLogs = leerClaves(d2).admin;
  assert.deepEqual((await req("/api/acceso", { clave: deLogs })).json, {
    rol: "admin",
  });
  assert.equal(
    (await req("/api/crear", { body: {} })).status,
    409,
    "se pudo reclamar después de que entró el organizador",
  );
  await cerrar(srv);

  // --- 6. Con TORNEO_CLAVE_ADMIN no hay nada que reclamar ni que rotar --------------
  const fija = "clave-fija-de-prueba";
  srv = await arrancar({ DATA_DIR: disco(), TORNEO_CLAVE_ADMIN: fija });
  assert.deepEqual((await req("/api/acceso")).json, { rol: "publico" });
  assert.equal((await req("/api/crear", { body: {} })).status, 409);
  assert.deepEqual((await req("/api/acceso", { clave: fija })).json, {
    rol: "admin",
  });
  assert.equal(
    (await req("/api/claves", { clave: fija, body: { admin: true } })).status,
    409,
  );
} finally {
  if (srv) await cerrar(srv);
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
}

console.log(
  "✓ servidor ok — reclamo único, permisos por mesa, códigos rotables, sin fugas, persiste",
);
