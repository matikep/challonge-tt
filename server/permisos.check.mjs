// Chequeo de permisos. Correr: npm run check
import assert from "node:assert/strict";
import { puede } from "./permisos.mjs";

const st = { assign: { 1: "W1-0", 2: "W1-1" } };
const admin = { rol: "admin" };
const m1 = { rol: "mesa", mesa: "1" };
const pub = { rol: "publico" };
const gol = (mesa) => ({ type: "goal", mesa, side: 0, delta: 1 });

// Admin: todo
for (const type of [
  "patch",
  "replace",
  "undo",
  "result",
  "goal",
  "reloj",
  "assign",
])
  assert.ok(puede(admin, { type, mesa: "2" }, st), `admin no pudo ${type}`);

// Público: nada
assert.equal(puede(pub, gol("1"), st), false, "el público cargó un gol");

// Mesa 1: lo suyo sí
assert.ok(puede(m1, gol("1"), st));
assert.ok(puede(m1, { type: "reloj", mesa: "1", duracion: 120 }, st));
assert.ok(puede(m1, { type: "result", matchId: "W1-0", table: "1" }, st));
assert.ok(puede(m1, { type: "assign", mesa: "1", matchId: "W1-3" }, st));

// Mesa 1: lo de la mesa 2 no
assert.equal(
  puede(m1, gol("2"), st),
  false,
  "mesa 1 cargó un gol en la mesa 2",
);
assert.equal(
  puede(m1, { type: "result", matchId: "W1-1", table: "2" }, st),
  false,
);
// Ni cerrar el partido de la otra mesa diciendo que es suyo
assert.equal(
  puede(m1, { type: "result", matchId: "W1-1", table: "1" }, st),
  false,
  "mesa 1 cerró el partido de la mesa 2",
);
// Ni robarle el partido que se está jugando en la otra mesa
assert.equal(
  puede(m1, { type: "assign", mesa: "1", matchId: "W1-1" }, st),
  false,
);

// Configuración y deshacer: solo admin
for (const type of ["patch", "replace", "undo"])
  assert.equal(puede(m1, { type }, st), false, `mesa 1 pudo ${type}`);

// Basura
assert.equal(puede(admin, null, st), false);
assert.equal(puede(admin, { tipo: "goal" }, st), false);

console.log(
  "✓ permisos ok — cada mesa solo toca lo suyo, el público solo mira",
);
