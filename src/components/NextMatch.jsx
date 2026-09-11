import { roundLabel } from "../state/bracket.js";
import { assignTable } from "../state/store.js";
import RelojChico from "./RelojChico.jsx";
import "./sidebar.css";

/** Las mesas que están jugando ahora, con el marcador que mueve el árbitro. */
export function PartidosActuales({
  M,
  teams,
  size,
  mesas,
  assign,
  live,
  reloj,
  podio,
}) {
  const name = (id) => teams.find((t) => t.id === id)?.name ?? "—";
  const lista = Array.from({ length: mesas }, (_, i) => String(i + 1));

  if (podio) {
    const [primero, segundo, tercero] = podio;
    return (
      <section className="panel champ">
        <p className="eyebrow">Campeón</p>
        <h2>{name(primero)}</h2>
        <p className="champ-sub">🏆 Torneo finalizado</p>
        <ol className="champ-podio">
          <li>
            <span>🥈 2°</span>
            {name(segundo)}
          </li>
          {tercero && (
            <li>
              <span>🥉 3°</span>
              {name(tercero)}
            </li>
          )}
        </ol>
      </section>
    );
  }

  return (
    <section className="panel next">
      <div className="next-mesas">
        {lista.map((mesa) => {
          const m = assign[mesa] ? M.get(assign[mesa]) : null;
          const activo = m && m.status === "ready";
          const score = live?.[mesa] ?? [0, 0];

          return (
            <article
              key={mesa}
              className={`next-mesa ${activo ? "is-on" : ""}`}
            >
              <div className="nm-head">
                <p className="eyebrow">Mesa {mesa}</p>
                {activo && <p className="next-round">{roundLabel(m, size)}</p>}
              </div>
              {activo && <RelojChico reloj={reloj?.[mesa]} />}

              {activo ? (
                <div className="nm-marcador">
                  <span className="nm-eq">{name(m.teams[0])}</span>
                  <span className="nm-gol">{score[0]}</span>
                  <span className="nm-eq nm-eq-b">{name(m.teams[1])}</span>
                  <span className="nm-gol">{score[1]}</span>
                </div>
              ) : (
                <p className="next-idle">
                  Sin partidos disponibles para esta mesa
                </p>
              )}
            </article>
          );
        })}
      </div>
    </section>
  );
}

/** La cola: se cargan solos en las mesas, pero se pueden forzar o resolver a mano. */
export function ProximosPartidos({ M, teams, size, mesas, assign, onPick }) {
  const name = (id) => teams.find((t) => t.id === id)?.name ?? "—";
  const enMesa = Object.values(assign).filter(Boolean);
  const cola = [...M.values()].filter(
    (m) => m.status === "ready" && !enMesa.includes(m.id),
  );
  const lista = Array.from({ length: mesas }, (_, i) => String(i + 1));

  return (
    <section className="panel next">
      <div className="panel-head">
        <p className="eyebrow">Próximos partidos</p>
        <span className="next-count">{cola.length} en cola</span>
      </div>

      <ul className="next-queue scroll">
        {cola.map((m) => (
          <li key={m.id}>
            <div className="nq-info">
              <span className={`nq-tag nq-${m.bracket.toLowerCase()}`}>
                {roundLabel(m, size)}
              </span>
              <span className="nq-vs">
                {name(m.teams[0])} <i>vs</i> {name(m.teams[1])}
              </span>
            </div>
            <div className="nq-actions">
              {lista.map((mesa) => (
                <button
                  key={mesa}
                  onClick={() => assignTable(mesa, m.id)}
                  title={`Pasar a la mesa ${mesa}`}
                >
                  M{mesa}
                </button>
              ))}
              {/* Si el equipo no está, se carga el resultado sin ocupar mesa */}
              <button
                className="nq-directo"
                onClick={() => onPick(m, null)}
                title="Cargar resultado sin mesa"
              >
                ✎
              </button>
            </div>
          </li>
        ))}
        {!cola.length && (
          <p className="empty">No hay más partidos listos por ahora.</p>
        )}
      </ul>
    </section>
  );
}
