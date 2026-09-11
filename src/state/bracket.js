// Motor de doble eliminación.
//
// Todo el bracket es DERIVADO: guardamos solo (size, seeds, results) y esta
// función reconstruye el cuadro completo. Deshacer un resultado = borrar una
// clave. No hay estado duplicado que se pueda desincronizar.

export const wid = (r, i) => `W${r}-${i}`;
export const lid = (r, i) => `L${r}-${i}`;

/** Orden de siembra estándar: para 8 → [1,8,4,5,2,7,3,6] */
export function seedOrder(size) {
  let arr = [1, 2];
  while (arr.length < size) {
    const sum = arr.length * 2 + 1;
    arr = arr.flatMap((s) => [s, sum - s]);
  }
  return arr;
}

/** Cantidad de partidos en la ronda R del losers bracket. */
function lbMatchCount(size, R) {
  const j = Math.floor(R / 2);
  return R % 2 === 1 ? size / 2 ** (j + 2) : size / 2 ** (j + 1);
}

export function lbRoundCount(size) {
  return 2 * (Math.log2(size) - 1);
}

function emptyMatches(size) {
  const k = Math.log2(size);
  const M = new Map();
  const add = (id, bracket, round, slot) =>
    M.set(id, {
      id,
      bracket,
      round,
      slot,
      teams: [undefined, undefined],
      score: null,
      table: null,
      status: "waiting",
      winner: null,
      loser: null,
    });

  for (let r = 1; r <= k; r++)
    for (let i = 0; i < size / 2 ** r; i++) add(wid(r, i), "W", r, i);

  for (let R = 1; R <= lbRoundCount(size); R++)
    for (let i = 0; i < lbMatchCount(size, R); i++) add(lid(R, i), "L", R, i);

  add("GF", "GF", 1, 0);
  add("GFR", "GF", 2, 0);
  return M;
}

/** A dónde va el GANADOR de este partido. */
function winDest(m, size) {
  const k = Math.log2(size);
  const lbR = lbRoundCount(size);

  if (m.bracket === "W") {
    if (m.round < k)
      return { id: wid(m.round + 1, m.slot >> 1), slot: m.slot & 1 };
    return { id: "GF", slot: 0 };
  }
  if (m.bracket === "L") {
    if (m.round === lbR) return { id: "GF", slot: 1 };
    const next = m.round + 1;
    // Ronda par: 1 a 1 con la impar previa (slot 0; el slot 1 lo ocupa el que cae de winners).
    return next % 2 === 0
      ? { id: lid(next, m.slot), slot: 0 }
      : { id: lid(next, m.slot >> 1), slot: m.slot & 1 };
  }
  return null; // GF/GFR se resuelven aparte
}

/** A dónde va el PERDEDOR. Solo los de winners siguen vivos. */
function loseDest(m, size) {
  if (m.bracket !== "W") return null;
  if (m.round === 1) return { id: lid(1, m.slot >> 1), slot: m.slot & 1 };

  const R = 2 * (m.round - 1);
  const n = lbMatchCount(size, R);
  // ponytail: inversión en rondas pares para separar revanchas tempranas.
  // No es el algoritmo anti-rematch completo de Challonge; alcanza para 8/16 equipos.
  const idx = m.round % 2 === 0 ? n - 1 - m.slot : m.slot;
  return { id: lid(R, idx), slot: 1 };
}

/**
 * @param size    8 | 16
 * @param seeds   array largo `size`: teamId en la posición de siembra, o null = BYE
 * @param results { [matchId]: { score: [a, b], table } }
 * @param opts    { reset: bool } — si el finalista de losers gana la GF, ¿hay revancha?
 */
export function resolveBracket(size, seeds, results = {}, opts = {}) {
  const { reset = true } = opts;
  const M = emptyMatches(size);
  const order = seedOrder(size);

  for (let i = 0; i < size / 2; i++) {
    M.get(wid(1, i)).teams = [
      seeds[order[2 * i] - 1] ?? null,
      seeds[order[2 * i + 1] - 1] ?? null,
    ];
  }

  const put = (dest, team) => {
    if (!dest) return false;
    const t = M.get(dest.id);
    if (t.teams[dest.slot] !== undefined) return false;
    t.teams[dest.slot] = team;
    return true;
  };

  let changed = true;
  let guard = 0;
  while (changed && guard++ < 100) {
    changed = false;
    for (const m of M.values()) {
      if (m.status === "done" || m.status === "bye" || m.status === "empty")
        continue;

      const [a, b] = m.teams;
      if (a === undefined || b === undefined) continue; // faltan rivales

      if (a === null && b === null) {
        m.status = "empty";
      } else if (a === null || b === null) {
        m.status = "bye";
        m.winner = a ?? b;
      } else {
        const r = results[m.id];
        if (!r || r.score[0] === r.score[1]) {
          m.status = "ready"; // jugable, sin resultado válido todavía
          continue;
        }
        const homeWins = r.score[0] > r.score[1];
        m.status = "done";
        m.score = r.score;
        m.table = r.table ?? null;
        m.winner = homeWins ? a : b;
        m.loser = homeWins ? b : a;
      }

      if (m.id === "GF") {
        // Si gana el que viene de losers, ambos tienen 1 derrota → revancha.
        const needsReset = reset && m.winner && m.winner === m.teams[1];
        const gfr = M.get("GFR");
        gfr.teams = needsReset ? [m.teams[0], m.teams[1]] : [null, null];
        changed = true;
        continue;
      }
      if (m.bracket === "GF") continue; // GFR no propaga

      changed = put(winDest(m, size), m.winner) || changed;
      changed = put(loseDest(m, size), m.loser) || changed;
    }
  }
  return M;
}

export function champion(M) {
  const gfr = M.get("GFR");
  if (gfr.status === "done") return gfr.winner;
  const gf = M.get("GF");
  if (gf.status === "done" && gfr.status === "empty") return gf.winner;
  return null;
}

/** [1°, 2°, 3°] cuando terminó el torneo; null si no. 3° = el que perdió la final de losers. */
export function podium(M) {
  const first = champion(M);
  if (!first) return null;
  const gfr = M.get("GFR");
  const second = gfr.status === "done" ? gfr.loser : M.get("GF").loser;
  const lbFinal = Math.max(
    ...[...M.values()].filter((m) => m.bracket === "L").map((m) => m.round),
  );
  return [first, second, M.get(lid(lbFinal, 0)).loser];
}

/** Partidos jugables ahora, en orden de disputa. */
export function playable(M) {
  return [...M.values()]
    .filter((m) => m.status === "ready")
    .sort((x, y) => order(x) - order(y));
}

// Peso para ordenar cronológicamente: winners R1, losers R1, winners R2, losers R2/R3...
function order(m) {
  if (m.bracket === "GF") return 1000 + m.round;
  if (m.bracket === "W") return m.round * 10;
  return Math.floor((m.round + 1) / 2) * 10 + 5 + (m.round % 2);
}

export function roundLabel(m, size) {
  if (m.bracket === "GF") return m.round === 1 ? "GRAN FINAL" : "REVANCHA";
  const n = size / 2 ** m.round;
  if (m.bracket === "W")
    return (
      { 8: "OCTAVOS", 4: "CUARTOS", 2: "SEMIFINAL", 1: "FINAL WINNERS" }[n] ??
      `RONDA ${m.round}`
    );
  const last = lbRoundCount(size);
  if (m.round === last) return "FINAL LOSERS";
  if (m.round === last - 1) return "SEMI LOSERS";
  return `REPECHAJE ${m.round}`;
}
