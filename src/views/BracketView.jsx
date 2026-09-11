import { useMemo, useState } from "react";
import { useStore } from "../state/store.js";
import { resolveBracket, champion, podium } from "../state/bracket.js";
import { computeStats, computeMedals } from "../state/stats.js";
import BracketTree from "../components/BracketTree.jsx";
import {
  PartidosActuales,
  ProximosPartidos,
} from "../components/NextMatch.jsx";
import Medals from "../components/Medals.jsx";
import ScoreDialog from "../components/ScoreDialog.jsx";
import "./bracket-view.css";

export default function BracketView({ proyeccion = false }) {
  const s = useStore();
  const [dialog, setDialog] = useState(null);

  const M = useMemo(
    () => resolveBracket(s.size, s.seeds, s.results, { reset: s.reset }),
    [s.size, s.seeds, s.results, s.reset],
  );
  const rows = useMemo(() => computeStats(M, s.teams), [M, s.teams]);
  const medals = useMemo(() => computeMedals(rows), [rows]);
  const campeon = champion(M);

  if (!s.seeds.length) {
    return (
      <div className="bv-empty">
        <p className="eyebrow">Sin cuadro</p>
        <h2>Todavía no se sorteó el torneo</h2>
        <p>
          {proyeccion ? (
            "El cuadro aparece acá apenas se haga el sorteo."
          ) : (
            <>
              Andá a la pestaña <strong>Sorteo</strong>, cargá los equipos y
              sorteá los cruces.
            </>
          )}
        </p>
      </div>
    );
  }

  const mesaDe = (id) =>
    Object.entries(s.assign).find(([, v]) => v === id)?.[0] ?? null;

  return (
    <div className={`bv ${proyeccion ? "is-solo" : ""}`}>
      <div className="bv-tree">
        <BracketTree
          M={M}
          teams={s.teams}
          size={s.size}
          assign={s.assign}
          onPick={
            proyeccion ? null : (m) => setDialog({ m, mesa: mesaDe(m.id) })
          }
        />
      </div>

      {!proyeccion && (
        <aside className="bv-side">
          <PartidosActuales
            M={M}
            teams={s.teams}
            size={s.size}
            mesas={s.mesas}
            assign={s.assign}
            live={s.live}
            reloj={s.reloj}
            podio={podium(M)}
          />
          {!campeon && (
            <ProximosPartidos
              M={M}
              teams={s.teams}
              size={s.size}
              mesas={s.mesas}
              assign={s.assign}
              onPick={(m, mesa) => setDialog({ m, mesa })}
            />
          )}
          <Medals medals={medals} />
        </aside>
      )}

      {dialog && (
        <ScoreDialog
          match={M.get(dialog.m.id)}
          teams={s.teams}
          size={s.size}
          mesa={dialog.mesa}
          inicial={dialog.mesa ? s.live[dialog.mesa] : null}
          onClose={() => setDialog(null)}
        />
      )}
    </div>
  );
}
