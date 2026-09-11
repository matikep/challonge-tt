import { useEffect } from "react";
import { setReloj } from "../state/store.js";
import "./reloj.css";

const OPCIONES = [120, 180];
const AVISO = 30; // segundos en los que el reloj pasa a rojo

const mmss = (seg) => {
  const abs = Math.abs(Math.floor(seg));
  return `${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
};

/** Pitido corto al cumplirse el tiempo. Sin assets: oscilador de Web Audio. */
function pitido() {
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const osc = ctx.createOscillator();
    const vol = ctx.createGain();
    osc.connect(vol);
    vol.connect(ctx.destination);
    osc.frequency.value = 880;
    vol.gain.setValueAtTime(0.0001, ctx.currentTime);
    vol.gain.exponentialRampToValueAtTime(0.35, ctx.currentTime + 0.01);
    vol.gain.exponentialRampToValueAtTime(0.0001, ctx.currentTime + 0.7);
    osc.start();
    osc.stop(ctx.currentTime + 0.7);
    setTimeout(() => ctx.close(), 900);
  } catch {
    /* sin audio disponible: el aviso visual alcanza */
  }
}

/**
 * Reloj del partido. Presentacional: el tick lo lleva la vista que lo contiene,
 * así el resto de la pantalla (el botón de finalizar) se entera al mismo tiempo.
 */
export default function Reloj({ mesa, reloj, restante, empate }) {
  const cumplido = restante !== null && restante <= 0;

  // El pitido va en un efecto, no en el render: suena una vez, al cruzar el 0.
  useEffect(() => {
    if (cumplido) pitido();
  }, [cumplido]);

  if (!reloj) {
    return (
      <div className="rj rj-elegir">
        <span className="rj-lbl">Duración del partido</span>
        <div className="rj-ops">
          {OPCIONES.map((seg) => (
            <button
              key={seg}
              className="rj-op"
              onClick={() => setReloj(mesa, seg)}
            >
              {seg / 60} MIN
            </button>
          ))}
        </div>
      </div>
    );
  }

  const oro = cumplido && empate;
  const estado = oro
    ? "oro"
    : cumplido
      ? "fin"
      : restante <= AVISO
        ? "aviso"
        : "corre";
  const rotulo = oro
    ? "Gol de oro"
    : cumplido
      ? "Tiempo cumplido"
      : restante <= AVISO
        ? "Último tramo"
        : `Partido de ${reloj.duracion / 60} min`;

  return (
    <div className={`rj rj-${estado}`} role="timer">
      <div className="rj-info">
        <span className="rj-lbl">{rotulo}</span>
        <button
          className="rj-reset"
          onClick={() => setReloj(mesa, null)}
          aria-label="Reiniciar el reloj"
        >
          ↻
        </button>
      </div>
      <output className="rj-num">
        {oro && <span className="rj-mas">+</span>}
        {mmss(restante)}
      </output>
    </div>
  );
}
