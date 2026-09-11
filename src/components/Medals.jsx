import "./sidebar.css";

export default function Medals({ medals }) {
  return (
    <section className="panel medals">
      <div className="panel-head">
        <p className="eyebrow">Reconocimientos</p>
      </div>
      <ul>
        {medals.map((md) => (
          <li
            key={md.key}
            className={`medal tone-${md.tone} ${md.team ? "" : "is-empty"}`}
          >
            <span className="medal-icon" aria-hidden="true">
              {md.icon}
            </span>
            <div className="medal-txt">
              <p className="medal-title">{md.title}</p>
              <p className="medal-sub">{md.sub}</p>
            </div>
            <div className="medal-val">
              <p className="medal-team">{md.team?.name ?? "—"}</p>
              <p className="medal-num">
                {md.team ? md.value(md.team) : "sin datos"}
              </p>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Tabla general. Oculta a pedido: no está montada en BracketView.
    Para volver a mostrarla, importarla y renderizarla en el sidebar. */
export function StatsTable({ rows }) {
  return (
    <section className="panel stats">
      <div className="panel-head">
        <p className="eyebrow">Tabla general</p>
      </div>
      <div className="scroll">
        <table>
          <thead>
            <tr>
              <th scope="col">Equipo</th>
              <th scope="col" title="Partidos jugados">
                PJ
              </th>
              <th scope="col" title="Ganados">
                PG
              </th>
              <th scope="col" title="Goles a favor">
                GF
              </th>
              <th scope="col" title="Goles en contra">
                GC
              </th>
              <th scope="col" title="Diferencia">
                DIF
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id}>
                <th scope="row">
                  <span className="st-dot" style={{ background: r.color }} />
                  {r.name}
                </th>
                <td>{r.pj}</td>
                <td>{r.pg}</td>
                <td>{r.gf}</td>
                <td>{r.gc}</td>
                <td
                  className={
                    r.gf - r.gc > 0 ? "pos" : r.gf - r.gc < 0 ? "neg" : ""
                  }
                >
                  {r.gf - r.gc > 0 ? "+" : ""}
                  {r.gf - r.gc}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!rows.length && <p className="empty">Sin partidos jugados.</p>}
      </div>
    </section>
  );
}
