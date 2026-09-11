// Chequeo del motor de brackets. Correr: npm run check
import assert from "node:assert/strict";
import {
  resolveBracket,
  champion,
  podium,
  playable,
  lbRoundCount,
} from "./bracket.js";

// --- Estructura -------------------------------------------------------------
for (const [size, wb, lb] of [
  [8, 7, 6],
  [16, 15, 14],
]) {
  const M = resolveBracket(size, Array(size).fill(null));
  const count = (b) => [...M.values()].filter((m) => m.bracket === b).length;
  assert.equal(count("W"), wb, `${size}: partidos winners`);
  assert.equal(count("L"), lb, `${size}: partidos losers`);
  assert.equal(lbRoundCount(size), size === 8 ? 4 : 6);
}

// --- Simulación de torneos completos ---------------------------------------
function simulate(size, teamCount, rng) {
  const teams = Array.from({ length: teamCount }, (_, i) => `T${i + 1}`);
  const seeds = [...teams, ...Array(size - teamCount).fill(null)];
  const results = {};
  const losses = Object.fromEntries(teams.map((t) => [t, 0]));
  let played = 0;

  for (let step = 0; step < 200; step++) {
    const M = resolveBracket(size, seeds, results);
    if (champion(M)) return { M, losses, played };
    const next = playable(M);
    if (!next.length)
      throw new Error(`${size}/${teamCount}: trabado sin campeón`);

    const m = next[0];
    assert.notEqual(
      m.teams[0],
      m.teams[1],
      "un equipo no puede jugar contra sí mismo",
    );
    const a = 5;
    const b = Math.floor(rng() * 5); // 5-x, nunca empate
    results[m.id] = { score: [a, b], table: 1 };
    losses[m.teams[1]]++;
    played++;
  }
  throw new Error("no convergió");
}

let seed = 42;
const rng = () =>
  (seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648;

for (const size of [8, 16]) {
  for (let n = 3; n <= size; n++) {
    const { M, losses, played } = simulate(size, n, rng);
    const champ = champion(M);
    assert.ok(champ, `${size}/${n}: sin campeón`);
    assert.ok(
      losses[champ] <= 1,
      `${size}/${n}: el campeón perdió ${losses[champ]} veces`,
    );

    const [p1, p2, p3] = podium(M);
    assert.equal(p1, champ, `${size}/${n}: 1° no es el campeón`);
    assert.ok(p2 && p3, `${size}/${n}: podio incompleto`);
    assert.equal(new Set([p1, p2, p3]).size, 3, `${size}/${n}: podio repetido`);

    for (const [t, l] of Object.entries(losses))
      if (t !== champ)
        assert.equal(l, 2, `${size}/${n}: ${t} quedó con ${l} derrotas`);

    assert.ok(
      played <= 2 * n - 1,
      `${size}/${n}: ${played} partidos para ${n} equipos`,
    );

    // Ningún equipo puede estar en dos partidos "listos" al mismo tiempo
    const ready = playable(M).flatMap((m) => m.teams);
    assert.equal(
      new Set(ready).size,
      ready.length,
      "equipo duplicado entre partidos activos",
    );
  }
}

console.log(
  "✓ bracket ok — 8 y 16 equipos, con y sin byes, doble eliminación completa",
);
