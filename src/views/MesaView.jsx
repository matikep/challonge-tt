import { useEffect, useMemo, useState } from "react";
import {
  useStore,
  useConexion,
  useAcceso,
  bumpLive,
  reportResult,
  assignTable,
} from "../state/store.js";
import { resolveBracket, roundLabel, champion } from "../state/bracket.js";
import ThemeToggle from "../components/ThemeToggle.jsx";
import Reloj from "../components/Reloj.jsx";
import { useAhora, restanteDe } from "../hooks/useAhora.js";
import "./mesa.css";

/**
 * Panel del árbitro. Cada mesa tiene su propio link (#/mesa/1, #/mesa/2), así
 * que dos árbitros trabajan en paralelo sin elegir nada ni pisarse.
 */
export default function MesaView({ mesa }) {
  const s = useStore();
  const online = useConexion();
  const acceso = useAcceso();
  const [cerrando, setCerrando] = useState(false);

  useEffect(() => {
    document.body.classList.add("mesa-body");
    return () => document.body.classList.remove("mesa-body");
  }, []);

  const M = useMemo(
    () => resolveBracket(s.size, s.seeds, s.results, { reset: s.reset }),
    [s.size, s.seeds, s.results, s.reset],
  );

  // Un solo tick para toda la pantalla: el reloj y el botón de finalizar tienen
  // que enterarse del mismo segundo. Va antes de cualquier return: es un hook.
  const relojMesa = s.reloj?.[mesa] ?? null;
  const ahora = useAhora(Boolean(relojMesa));

  const name = (id) => s.teams.find((t) => t.id === id)?.name ?? "—";
  const mesasValidas = Array.from({ length: s.mesas }, (_, i) => String(i + 1));

  const barra = (
    <header className="mz-top">
      <span className={`mz-dot ${online ? "is-on" : ""}`} aria-hidden="true" />
      <span className="mz-torneo">{s.torneo}</span>
      <span className="mz-acciones">
        <ThemeToggle className="mz-swap" />
        {mesasValidas.includes(mesa) && (
          <span className="mz-chapa">Mesa {mesa}</span>
        )}
      </span>
    </header>
  );

  // Sin número de mesa (o fuera de rango): ofrecemos los links que sí existen
  if (!mesasValidas.includes(mesa)) {
    return (
      <div className="mz">
        {barra}
        <div className="mz-pick">
          <p className="eyebrow">Abrí el link de tu mesa</p>
          {mesasValidas.map((m) => (
            <a key={m} className="mz-big-pick" href={`#/mesa/${m}`}>
              MESA {m}
            </a>
          ))}
          <p className="mz-nota">
            Cada mesa tiene su propio link con código. Te lo pasa el
            organizador.
          </p>
        </div>
      </div>
    );
  }

  // El servidor igual rechaza lo que no corresponde; esto evita que el árbitro
  // cargue un partido entero para enterarse al final.
  const autorizado =
    acceso.rol === "admin" || (acceso.rol === "mesa" && acceso.mesa === mesa);

  if (!autorizado) {
    return (
      <div className="mz">
        {barra}
        <div className="mz-pick">
          <p className="eyebrow">Sin permiso</p>
          <p className="mz-sinpermiso">
            {acceso.claveInvalida
              ? `El código de este link ya no es válido. Pedile al organizador el link nuevo de la mesa ${mesa}.`
              : `Este celular no tiene el código de la mesa ${mesa}. Abrí el link que te pasó el organizador.`}
          </p>
        </div>
      </div>
    );
  }

  const campeon = champion(M);
  const id = s.assign[mesa];
  const m = id ? M.get(id) : null;
  const activo = m && m.status === "ready";
  const score = s.live[mesa] ?? [0, 0];
  const empate = score[0] === score[1];
  const restante = restanteDe(relojMesa, ahora);
  const cumplido = restante !== null && restante <= 0;

  return (
    <div className="mz">
      {barra}

      {!online && (
        <p className="mz-offline" role="alert">
          Sin conexión con el servidor · los goles se mandan al reconectar
        </p>
      )}

      {campeon ? (
        <div className="mz-fin">
          <p className="eyebrow">Campeón</p>
          <h2>{name(campeon)}</h2>
        </div>
      ) : !activo ? (
        <div className="mz-cola">
          <p className="eyebrow">Elegí el partido de la mesa {mesa}</p>
          <ul>
            {[...M.values()]
              .filter(
                (c) =>
                  c.status === "ready" &&
                  !Object.values(s.assign).filter(Boolean).includes(c.id),
              )
              .map((c) => (
                <li key={c.id}>
                  <button onClick={() => assignTable(mesa, c.id)}>
                    <span className="mz-cola-ronda">
                      {roundLabel(c, s.size)}
                    </span>
                    <span className="mz-cola-vs">
                      {name(c.teams[0])} <i>vs</i> {name(c.teams[1])}
                    </span>
                  </button>
                </li>
              ))}
          </ul>
          <p className="mz-nota">
            Si no aparece ninguno, todavía se están jugando los anteriores.
          </p>
        </div>
      ) : (
        <>
          <p className="mz-ronda">{roundLabel(m, s.size)}</p>

          <Reloj
            mesa={mesa}
            reloj={relojMesa}
            restante={restante}
            empate={empate}
          />

          <div className="mz-lados">
            {[0, 1].map((i) => (
              <section className="mz-lado" key={i}>
                <div className="mz-cab">
                  <h2 className="mz-equipo">{name(m.teams[i])}</h2>
                  <output className="mz-num">{score[i]}</output>
                </div>
                <div className="mz-acc">
                  <button
                    className="mz-gol"
                    onClick={() => bumpLive(mesa, i, 1)}
                    aria-label={`Gol de ${name(m.teams[i])}`}
                  >
                    + GOL
                  </button>
                  <button
                    className="mz-menos"
                    onClick={() => bumpLive(mesa, i, -1)}
                    disabled={score[i] === 0}
                    aria-label={`Quitar un gol a ${name(m.teams[i])}`}
                  >
                    −
                  </button>
                </div>
              </section>
            ))}
          </div>

          <footer className="mz-pie">
            {cerrando ? (
              <>
                <p className="mz-conf">
                  {score[0]}–{score[1]} · gana{" "}
                  <strong>{name(m.teams[score[0] > score[1] ? 0 : 1])}</strong>
                </p>
                <div className="mz-conf-btns">
                  <button
                    className="mz-volver"
                    onClick={() => setCerrando(false)}
                  >
                    Volver
                  </button>
                  <button
                    className="mz-si"
                    onClick={() => (
                      reportResult(m.id, score, mesa),
                      setCerrando(false)
                    )}
                  >
                    Sí, finalizar
                  </button>
                </div>
              </>
            ) : (
              <button
                className={`mz-fin-btn ${cumplido && !empate ? "is-listo" : ""}`}
                disabled={empate}
                onClick={() => setCerrando(true)}
              >
                {empate && cumplido
                  ? "Empate: se define con gol de oro"
                  : "Finalizar partido"}
              </button>
            )}
          </footer>
        </>
      )}
    </div>
  );
}
