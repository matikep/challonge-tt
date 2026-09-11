import { useSyncExternalStore } from "react";
import { reduce, EMPTY } from "./actions.js";

const CACHE = "tacataca:v1"; // solo para pintar algo al instante mientras conecta
const COLA = "tacataca:cola"; // acciones sin confirmar: sobreviven a que se recargue el celular
// Una clave por rol ({ admin, "1", "2" }), guardada solo después de que el
// servidor la confirmó. Así el admin puede abrir el link de una mesa en su
// navegador sin perder su propia clave.
const CLAVES = "tacataca:claves";
// Copia del torneo que tenía este navegador cuando el servidor llegó vacío
const RESPALDO = "tacataca:respaldo";

const leer = (clave, porDefecto) => {
  try {
    return JSON.parse(localStorage.getItem(clave)) ?? porDefecto;
  } catch {
    return porDefecto;
  }
};
const escribir = (clave, valor) => {
  try {
    localStorage.setItem(clave, JSON.stringify(valor));
  } catch {
    /* modo incógnito o disco lleno: el servidor sigue siendo la verdad */
  }
};

let state = { ...EMPTY, ...leer(CACHE, {}) };
let ultimoServidor = null; // para deshacer lo optimista si el servidor lo rechaza
let conectado = false;
// Acciones que no llegaron al servidor. Van a localStorage porque si el celular
// se recarga o se bloquea a mitad de un corte, los goles no se pueden perder.
let pendientes = leer(COLA, []);
let claves = leer(CLAVES, {});
let acceso = { rol: "cargando" };
let aviso = null;
let respaldo = leer(RESPALDO, null);
let recienCreado = false;

const listeners = new Set();
const emit = () => listeners.forEach((l) => l());
const suscribir = (l) => (listeners.add(l), () => listeners.delete(l));

// --- claves y acceso -------------------------------------------------------------

const mesaDeLaRuta = () => location.hash.match(/^#\/mesa\/(\d+)/)?.[1];

/** La clave que corresponde a la pantalla: la de su mesa si es un link de mesa, si no la de admin. */
function claveActual() {
  const mesa = mesaDeLaRuta();
  return (mesa && claves[mesa]) || claves.admin || "";
}

/** fetch a la API con la clave de esta pantalla. */
export function api(ruta, opciones = {}) {
  const k = claveActual();
  return fetch(ruta, {
    ...opciones,
    headers: { ...opciones.headers, ...(k ? { "x-clave": k } : {}) },
  });
}

async function consultarAcceso(clave) {
  const res = await fetch("/api/acceso", {
    headers: clave ? { "x-clave": clave } : {},
    // Con el Wi-Fi del lugar colgado, sin tope el celular queda en blanco
    // minutos. Al vencer cae al catch y usa lo que tenga guardado.
    signal: AbortSignal.timeout?.(6000),
  });
  // Un hosting estático contesta cualquier ruta con el index.html: eso no es
  // un servidor del torneo, y hay que decirlo en vez de fallar callado.
  if (!res.ok || !res.headers.get("content-type")?.includes("json"))
    throw new Error("sin servidor del torneo");
  return res.json();
}

// Cada llamada nueva invalida el resultado de las anteriores: si dos consultas
// se cruzan (un cambio de ruta mientras la otra espera), gana la más reciente.
let ronda = 0;

/**
 * Los links traen el código: #/mesa/1?k=XXXX. Se verifica contra el servidor,
 * se guarda según el rol que resulte y se borra de la barra de direcciones,
 * para que no quede a la vista en el proyector ni en una captura.
 */
async function actualizarAcceso() {
  const mia = ++ronda;
  const [ruta, query] = location.hash.split("?");
  const delLink = query ? new URLSearchParams(query).get("k") : null;
  let nuevo;

  try {
    let linkVencido = false;
    if (delLink) {
      const a = await consultarAcceso(delLink);
      if (a.rol === "admin") claves.admin = delLink;
      else if (a.rol === "mesa") claves[a.mesa] = delLink;
      else linkVencido = true;
      escribir(CLAVES, claves);
      history.replaceState(null, "", ruta || "#/");
    }

    const usada = claveActual();
    nuevo = await consultarAcceso(usada);
    if (nuevo.claveInvalida) {
      // La regeneraron: se olvida, para no seguir mandándola
      for (const rol of Object.keys(claves))
        if (claves[rol] === usada) delete claves[rol];
      escribir(CLAVES, claves);
    }
    if (linkVencido && nuevo.rol === "publico")
      nuevo = { ...nuevo, claveInvalida: true };
  } catch {
    // Sin servidor: nos fiamos de lo guardado. Igual el servidor valida al escribir.
    const mesa = mesaDeLaRuta();
    nuevo = claves.admin
      ? { rol: "admin" }
      : mesa && claves[mesa]
        ? { rol: "mesa", mesa }
        : { rol: "publico", sinServidor: true };
  }

  if (mia !== ronda) return;
  acceso = nuevo;
  emit();
}

// --- avisos ------------------------------------------------------------------------

let avisoTimer;
function avisar(texto) {
  aviso = texto;
  clearTimeout(avisoTimer);
  avisoTimer = setTimeout(() => {
    aviso = null;
    emit();
  }, 5000);
  emit();
}

// --- canal de bajada: el servidor empuja el estado ---------------------------

if (typeof EventSource !== "undefined") {
  const es = new EventSource("/api/state");

  es.onmessage = (e) => {
    const servidor = { ...EMPTY, ...JSON.parse(e.data) };
    // Si el servidor llega vacío y este navegador tenía un torneo, se guarda
    // una copia antes de pisarla: un volumen mal montado o un redeploy no la
    // borran sin aviso. El organizador decide si la restaura.
    if (!servidor.teams.length && state.teams?.length) {
      respaldo = { guardado: Date.now(), estado: state };
      escribir(RESPALDO, respaldo);
    }
    state = ultimoServidor = servidor;
    escribir(CACHE, state);
    if (!conectado) {
      conectado = true;
      vaciarCola();
      // Solo para recuperarse de un arranque sin servidor. En la carga inicial
      // NO: esa consulta ya está en vuelo, y una segunda llegaría después, sin
      // el código del link (la primera ya lo borró de la URL), y pisaría el aviso.
      if (acceso.sinServidor) actualizarAcceso();
    }
    emit();
  };

  // EventSource reintenta solo; acá solo marcamos el estado para la UI
  es.onerror = () => {
    if (conectado) {
      conectado = false;
      emit();
    }
  };
}

if (typeof window !== "undefined") {
  actualizarAcceso();
  addEventListener("hashchange", actualizarAcceso);
}

// --- canal de subida: mandamos acciones -------------------------------------

async function enviar(lote) {
  const res = await api("/api/action", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(lote),
  });
  if (res.status === 401 || res.status === 403) {
    const { error } = await res.json().catch(() => ({}));
    throw Object.assign(new Error(error || "sin permiso"), { permiso: true });
  }
  if (!res.ok) throw new Error(`El servidor respondió ${res.status}`);
}

/**
 * Falta de permiso no es un corte de red: reintentar no sirve. Se descarta y se
 * vuelve a lo que dice el servidor, para no mostrar un gol que no existe.
 */
function rechazar(err) {
  if (ultimoServidor) state = ultimoServidor;
  avisar(`No se guardó: ${err.message}`);
  // Si el organizador regeneró el código, la pantalla pasa a "link vencido"
  // en vez de seguir aceptando toques que el servidor va a rechazar.
  actualizarAcceso();
}

function vaciarCola() {
  if (!pendientes.length) return;
  const cola = pendientes;
  pendientes = [];
  escribir(COLA, pendientes);
  enviar(cola).catch((err) => {
    if (err.permiso) return rechazar(err);
    pendientes = cola.concat(pendientes);
    escribir(COLA, pendientes);
    console.error("[sync] no se pudo reenviar la cola:", err.message);
  });
}

let nSec = 0;
const nuevoId = () =>
  globalThis.crypto?.randomUUID?.() ??
  `a${Date.now()}-${nSec++}-${Math.random().toString(36).slice(2)}`;

/**
 * Aplica la acción localmente (para que el celular responda al toque) y la manda
 * al servidor, que es quien manda. Si se corta la red, queda en cola.
 */
export function dispatch(accion) {
  // El id deja que el servidor descarte repetidos: si una acción se reenvía
  // porque no llegó la respuesta, el gol no se cuenta dos veces.
  const action = { ...accion, id: nuevoId() };
  state = reduce(state, action);
  escribir(CACHE, state);
  emit();

  enviar([action]).catch((err) => {
    if (err.permiso) return rechazar(err);
    pendientes.push(action);
    escribir(COLA, pendientes);
    if (conectado) {
      conectado = false;
      emit();
    }
  });
}

export const useStore = () =>
  useSyncExternalStore(
    suscribir,
    () => state,
    () => state,
  );

export const useConexion = () =>
  useSyncExternalStore(
    suscribir,
    () => conectado,
    () => true,
  );

/**
 * { rol: "cargando" | "admin" | "mesa" | "publico",
 *   mesa?, claveInvalida?, sinServidor?, sinOrganizador? }
 */
export const useAcceso = () =>
  useSyncExternalStore(
    suscribir,
    () => acceso,
    () => acceso,
  );

export const useAviso = () =>
  useSyncExternalStore(
    suscribir,
    () => aviso,
    () => null,
  );

export const getState = () => state;

// --- organizador ---------------------------------------------------------------

/** Primer ingreso: reclama el torneo y este navegador queda como organizador. */
export async function crearTorneo() {
  const res = await fetch("/api/crear", { method: "POST" });
  const cuerpo = await res.json().catch(() => ({}));
  if (!res.ok)
    throw new Error(cuerpo.error || `el servidor respondió ${res.status}`);
  claves.admin = cuerpo.admin;
  escribir(CLAVES, claves);
  recienCreado = true;
  await actualizarAcceso();
}

/** true justo después de crear: la app muestra el link para que lo guarden. */
export const useRecienCreado = () =>
  useSyncExternalStore(
    suscribir,
    () => recienCreado,
    () => false,
  );

export function cerrarBienvenida() {
  recienCreado = false;
  emit();
}

/** Link de organizador con el código que tiene este navegador. */
export const linkOrganizador = () =>
  claves.admin ? `${location.origin}/#/sorteo?k=${claves.admin}` : null;

/** Tras regenerar el código de organizador, este navegador sigue siendo admin. */
export function guardarClaveAdmin(k) {
  claves.admin = k;
  escribir(CLAVES, claves);
}

// --- respaldo ------------------------------------------------------------------

/** { guardado: epoch ms, estado } | null */
export const useRespaldo = () =>
  useSyncExternalStore(
    suscribir,
    () => respaldo,
    () => null,
  );

export function descartarRespaldo() {
  respaldo = null;
  try {
    localStorage.removeItem(RESPALDO);
  } catch {
    /* nada que borrar */
  }
  emit();
}

export function restaurarRespaldo() {
  if (!respaldo) return;
  dispatch({ type: "replace", data: respaldo.estado });
  descartarRespaldo();
}

// --- acciones (las firmas no cambiaron: las vistas siguen igual) -------------

export const setState = (patch) =>
  dispatch({
    type: "patch",
    data: typeof patch === "function" ? patch(state) : patch,
  });

export const reportResult = (matchId, score, table) =>
  dispatch({ type: "result", matchId, score, table });

export const undoResult = (matchId) => dispatch({ type: "undo", matchId });

export const assignTable = (mesa, matchId) =>
  dispatch({ type: "assign", mesa, matchId });

export const bumpLive = (mesa, side, delta) =>
  dispatch({ type: "goal", mesa, side, delta });

export const setLive = (mesa, score) =>
  dispatch({ type: "setLive", mesa, score });

/** Arranca el reloj del partido en esa mesa. `segundos` null lo borra. */
export const setReloj = (mesa, segundos) =>
  dispatch({ type: "reloj", mesa, duracion: segundos });

export const resetAll = () => dispatch({ type: "replace", data: {} });

export function exportJSON() {
  const blob = new Blob([JSON.stringify(state, null, 2)], {
    type: "application/json",
  });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = `torneo-${new Date().toISOString().slice(0, 10)}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
}

export async function importJSON(file) {
  const data = JSON.parse(await file.text());
  if (!Array.isArray(data.teams)) throw new Error("Archivo de torneo inválido");
  dispatch({ type: "replace", data });
}
