// Reducer isomórfico: lo usan el navegador Y el servidor.
// Nada de APIs del DOM acá adentro.

import { resolveBracket, playable } from "./bracket.js";

export const EMPTY = {
  size: 8,
  teams: [],
  seeds: [],
  results: {},
  assign: { 1: null, 2: null },
  live: { 1: [0, 0], 2: [0, 0] },
  // Reloj por mesa: { inicio: epoch ms, duracion: segundos } | null.
  // Guardamos el ARRANQUE, no los segundos restantes: así el tiempo se deriva
  // en cada pantalla sin mandar una acción por segundo, y sobrevive a que el
  // celular se recargue o se bloquee.
  reloj: { 1: null, 2: null },
  mesas: 2,
  reset: true,
  phase: "setup",
  torneo: "🇨🇱 Torneo de TacaTaca 2026 · Fiestas Patrias 🇨🇱",
};

const clampGol = (n) => Math.max(0, Math.min(99, n));

/** Libera la mesa que tenga asignado `matchId` y deja su marcador en 0. */
function liberarMesa(state, matchId) {
  const assign = { ...state.assign };
  const live = { ...state.live };
  const reloj = { ...state.reloj };
  for (const m of Object.keys(assign)) {
    if (assign[m] !== matchId) continue;
    assign[m] = null;
    live[m] = [0, 0];
    reloj[m] = null;
  }
  return { assign, live, reloj };
}

/**
 * Aplica una acción. SIEMPRE devuelve un estado nuevo — nunca muta el anterior.
 * El servidor es el único que llama a esto de forma autoritativa; el cliente lo
 * aplica igual de forma optimista para que el celular responda al instante.
 */
/**
 * Deja las mesas coherentes con el cuadro:
 *  1. suelta la mesa cuyo partido ya no se puede jugar (p. ej. tras deshacer),
 *  2. descarta mesas que ya no existen (pasar a 1 mesa para la gran final),
 *  3. carga automáticamente el siguiente partido en cada mesa libre.
 * Es idempotente: correrla de más no rompe nada.
 */
function sanearMesas(state) {
  const M = resolveBracket(state.size, state.seeds, state.results, {
    reset: state.reset,
  });
  const assign = { ...state.assign };
  const live = { ...state.live };
  const reloj = { ...state.reloj };
  let cambio = false;

  for (const mesa of Object.keys(assign)) {
    if (!assign[mesa]) continue;
    const partido = M.get(assign[mesa]);
    const sobra = Number(mesa) > state.mesas;
    if (sobra || !partido || partido.status !== "ready") {
      assign[mesa] = null;
      live[mesa] = [0, 0];
      reloj[mesa] = null;
      cambio = true;
    }
  }

  const ocupados = new Set(Object.values(assign).filter(Boolean));
  const cola = playable(M).filter((m) => !ocupados.has(m.id));
  let i = 0;

  for (let n = 1; n <= state.mesas; n++) {
    const mesa = String(n);
    if (assign[mesa] || i >= cola.length) continue;
    assign[mesa] = cola[i++].id;
    live[mesa] = [0, 0];
    reloj[mesa] = null;
    cambio = true;
  }

  return cambio ? { ...state, assign, live, reloj } : state;
}

export function reduce(state, action) {
  switch (action.type) {
    // Cambios de configuración (nombre, equipos, tamaño, mesas...). Merge shallow:
    // nunca toca live/results/assign, así que no pisa lo que carga un árbitro.
    case "patch":
      return sanearMesas({ ...state, ...action.data });

    case "goal": {
      const cur = state.live[action.mesa] ?? [0, 0];
      const next = cur.map((v, i) =>
        i === action.side ? clampGol(v + action.delta) : v,
      );
      return { ...state, live: { ...state.live, [action.mesa]: next } };
    }

    // Arranca el reloj del partido (o lo borra con duracion null).
    // El sello de tiempo lo pone el servidor al re-aplicar la acción, así que
    // todas las pantallas cuentan contra el mismo reloj.
    case "reloj":
      return {
        ...state,
        reloj: {
          ...state.reloj,
          [action.mesa]: action.duracion
            ? { inicio: Date.now(), duracion: action.duracion }
            : null,
        },
      };

    case "setLive":
      return {
        ...state,
        live: { ...state.live, [action.mesa]: action.score.map(clampGol) },
      };

    case "assign": {
      const assign = { ...state.assign };
      for (const m of Object.keys(assign))
        if (assign[m] === action.matchId) assign[m] = null;
      assign[action.mesa] = action.matchId;
      return sanearMesas({
        ...state,
        assign,
        live: { ...state.live, [action.mesa]: [0, 0] },
        reloj: { ...state.reloj, [action.mesa]: null },
      });
    }

    case "result": {
      if (action.score[0] === action.score[1]) return state; // el taca-taca no empata
      return sanearMesas({
        ...state,
        results: {
          ...state.results,
          [action.matchId]: {
            score: action.score,
            table: action.table ?? null,
            at: Date.now(),
          },
        },
        ...liberarMesa(state, action.matchId),
      });
    }

    case "undo": {
      const { [action.matchId]: _drop, ...rest } = state.results;
      return sanearMesas({ ...state, results: rest });
    }

    // Sorteo, importación de JSON, borrar todo.
    case "replace":
      return sanearMesas({ ...EMPTY, ...action.data });

    default:
      return state;
  }
}
