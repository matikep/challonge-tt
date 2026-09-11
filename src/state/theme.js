// El tema es POR DISPOSITIVO, no se sincroniza: el proyector de la sede puede ir
// claro mientras el celular del árbitro sigue oscuro.
const KEY = "tacataca:tema";

export function temaGuardado() {
  try {
    return localStorage.getItem(KEY) === "claro" ? "claro" : "oscuro";
  } catch {
    return "oscuro";
  }
}

export function aplicarTema(tema) {
  document.documentElement.dataset.tema = tema;
  try {
    localStorage.setItem(KEY, tema);
  } catch {
    /* modo incógnito: vale para esta sesión igual */
  }
}
