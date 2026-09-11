import { useEffect, useState } from "react";

/**
 * Reloj de pared para las vistas que muestran cuenta regresiva.
 *
 * El estado del torneo guarda cuándo arrancó el partido, no los segundos que
 * quedan, así que el tiempo se deriva contra `Date.now()`. Este hook fuerza el
 * re-render mientras haya algo que contar, y se apaga cuando no.
 *
 * @param {boolean} activo  si false no arma ningún intervalo
 * @param {number} cadaMs   250 en el celular del árbitro, 500 alcanza en el bracket
 */
export function useAhora(activo, cadaMs = 250) {
  const [ahora, setAhora] = useState(() => Date.now());

  useEffect(() => {
    if (!activo) return;
    const id = setInterval(() => setAhora(Date.now()), cadaMs);
    return () => clearInterval(id);
  }, [activo, cadaMs]);

  return ahora;
}

/** Segundos que faltan (negativo = tiempo cumplido). null si no hay reloj. */
export function restanteDe(reloj, ahora) {
  return reloj ? reloj.duracion - (ahora - reloj.inicio) / 1000 : null;
}
