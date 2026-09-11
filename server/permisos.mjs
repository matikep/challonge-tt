// Qué puede hacer cada clave. Puro (sin disco ni red) para poder probarlo solo.
//
//   admin      → todo
//   mesa N     → solo lo que pasa en SU mesa: goles, reloj, tomar un partido
//                libre y cerrar el que tiene asignado
//   publico    → nada: puede mirar el SSE, pero no escribir

const DE_MESA = new Set(["goal", "setLive", "reloj"]);

/**
 * @param {{rol: "admin"} | {rol: "mesa", mesa: string} | {rol: "publico"}} acceso
 * @param {{type: string, mesa?: string, table?: string, matchId?: string}} accion
 * @param {{assign: Record<string, string|null>}} state estado ANTES de aplicar la acción
 * @returns {boolean}
 */
export function puede(acceso, accion, state) {
  if (!accion || typeof accion.type !== "string") return false;
  if (acceso.rol === "admin") return true;
  if (acceso.rol !== "mesa") return false;

  const propia = acceso.mesa;

  if (DE_MESA.has(accion.type)) return String(accion.mesa) === propia;

  if (accion.type === "assign") {
    if (String(accion.mesa) !== propia) return false;
    // Tomar un partido libre sí; quitarle a la otra mesa el que está jugando, no
    return !Object.entries(state.assign ?? {}).some(
      ([mesa, id]) => mesa !== propia && id === accion.matchId,
    );
  }

  if (accion.type === "result") {
    // Solo el partido que de verdad está en su mesa, diga lo que diga `table`
    return (
      String(accion.table) === propia &&
      state.assign?.[propia] === accion.matchId
    );
  }

  return false; // patch, replace, undo: configuración del torneo, solo admin
}
