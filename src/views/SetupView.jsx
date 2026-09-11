import { useRef, useState } from "react";
import {
  useStore,
  setState,
  exportJSON,
  importJSON,
  resetAll,
} from "../state/store.js";
import ShuffleOverlay from "../components/ShuffleOverlay.jsx";
import LinksArbitros from "../components/LinksArbitros.jsx";
import "./setup.css";

const COLORS = [
  "#c8f051",
  "#ff6b4a",
  "#4ad4ff",
  "#ffb340",
  "#c88bff",
  "#4affa8",
  "#ff5f9e",
  "#8fa6ff",
];
const uid = () => Math.random().toString(36).slice(2, 9);

export default function SetupView({ onDone }) {
  const s = useStore();
  const [draft, setDraft] = useState("");
  const [shuffling, setShuffling] = useState(null);
  const fileRef = useRef(null);

  const addTeams = (text) => {
    const nuevos = text
      .split(/[\n,;]+/)
      .map((n) => n.trim())
      .filter(Boolean)
      .filter(
        (n) => !s.teams.some((t) => t.name.toLowerCase() === n.toLowerCase()),
      )
      .slice(0, s.size - s.teams.length)
      .map((name, i) => ({
        id: uid(),
        name,
        color: COLORS[(s.teams.length + i) % COLORS.length],
      }));
    if (nuevos.length) setState({ teams: [...s.teams, ...nuevos] });
    setDraft("");
  };

  const removeTeam = (id) =>
    setState({
      teams: s.teams.filter((t) => t.id !== id),
      seeds: [],
      results: {},
    });

  const rename = (id, name) =>
    setState({ teams: s.teams.map((t) => (t.id === id ? { ...t, name } : t)) });

  const sortear = () => {
    const shuffled = [...s.teams];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    const seeds = [
      ...shuffled.map((t) => t.id),
      ...Array(s.size - shuffled.length).fill(null),
    ];
    setShuffling(seeds);
  };

  const confirmar = () => {
    setState({
      seeds: shuffling,
      results: {},
      phase: "live",
      assign: { 1: null, 2: null },
    });
    setShuffling(null);
    onDone?.();
  };

  const libres = s.size - s.teams.length;
  const puedeSortear = s.teams.length >= 3;
  const yaSorteado = s.seeds.length > 0;

  return (
    <div className="setup">
      {shuffling && (
        <ShuffleOverlay
          seeds={shuffling}
          size={s.size}
          teams={s.teams}
          onDone={confirmar}
        />
      )}

      <section className="setup-col panel">
        <div className="panel-head">
          <p className="eyebrow">1 · Configuración</p>
        </div>
        <div className="setup-body">
          <label className="field">
            <span>Nombre del torneo</span>
            <input
              value={s.torneo}
              onChange={(e) => setState({ torneo: e.target.value })}
              maxLength={40}
            />
          </label>

          <fieldset className="field">
            <legend>Tamaño del cuadro</legend>
            <div className="segmented">
              {[8, 16].map((n) => (
                <button
                  key={n}
                  className={s.size === n ? "is-on" : ""}
                  disabled={s.teams.length > n}
                  onClick={() => setState({ size: n, seeds: [], results: {} })}
                >
                  {n} equipos
                </button>
              ))}
            </div>
            {libres > 0 && (
              <p className="hint">
                {libres} {libres === 1 ? "cruce pasa" : "cruces pasan"} libre
                por bye.
              </p>
            )}
          </fieldset>

          <fieldset className="field">
            <legend>Mesas simultáneas</legend>
            <div className="segmented">
              {[1, 2].map((n) => (
                <button
                  key={n}
                  className={s.mesas === n ? "is-on" : ""}
                  onClick={() => setState({ mesas: n })}
                >
                  {n} mesa{n > 1 ? "s" : ""}
                </button>
              ))}
            </div>
            <p className="hint">
              Poné 1 para las finales, cuando se juega un solo partido.
            </p>
          </fieldset>

          <label className="check">
            <input
              type="checkbox"
              checked={s.reset}
              onChange={(e) => setState({ reset: e.target.checked })}
            />
            <span>
              Revancha en la gran final
              <em>
                Si el que viene del repechaje gana, se juega un partido extra.
              </em>
            </span>
          </label>

          <LinksArbitros mesas={s.mesas} />

          <div className="setup-io">
            <button className="ghost" onClick={exportJSON}>
              ↓ Exportar
            </button>
            <button className="ghost" onClick={() => fileRef.current.click()}>
              ↑ Importar
            </button>
            <button
              className="ghost danger"
              onClick={() => confirm("¿Borrar todo el torneo?") && resetAll()}
            >
              Borrar todo
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) importJSON(f).catch((err) => alert(err.message));
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </section>

      <section className="setup-col panel">
        <div className="panel-head">
          <p className="eyebrow">2 · Equipos</p>
          <span className="count">
            {s.teams.length}
            <i>/{s.size}</i>
          </span>
        </div>

        <div className="setup-body">
          <label className="field">
            <span>Agregar (uno por línea, o separados por coma)</span>
            <textarea
              rows={3}
              value={draft}
              placeholder={"Equipo 1\nEquipo 2\nEquipo 3"}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && (e.metaKey || e.ctrlKey))
                  addTeams(draft);
              }}
            />
          </label>
          <button
            className="primary"
            disabled={!draft.trim() || s.teams.length >= s.size}
            onClick={() => addTeams(draft)}
          >
            + Agregar equipos
          </button>

          <ul className="team-list scroll">
            {s.teams.map((t, i) => (
              <li key={t.id}>
                <span className="team-dot" style={{ background: t.color }} />
                <span className="team-idx">
                  {String(i + 1).padStart(2, "0")}
                </span>
                <input
                  value={t.name}
                  onChange={(e) => rename(t.id, e.target.value)}
                  maxLength={28}
                />
                <button
                  className="ghost danger"
                  onClick={() => removeTeam(t.id)}
                  aria-label={`Quitar ${t.name}`}
                >
                  ✕
                </button>
              </li>
            ))}
            {!s.teams.length && (
              <p className="empty">Todavía no hay equipos inscritos.</p>
            )}
          </ul>
        </div>
      </section>

      <section className="setup-col panel setup-go">
        <div className="panel-head">
          <p className="eyebrow">3 · Sorteo</p>
        </div>
        <div className="setup-body go-body">
          <p className="go-copy">
            {yaSorteado
              ? "El cuadro ya está sorteado. Volver a sortear borra todos los resultados cargados."
              : "Mezcla los equipos al azar y arma los cruces de primera ronda con animación para la transmisión."}
          </p>
          <button
            className="primary big"
            disabled={!puedeSortear}
            onClick={sortear}
          >
            {yaSorteado ? "↻ Re-sortear" : "⚡ Sortear cuadro"}
          </button>
          {!puedeSortear && (
            <p className="hint">Se necesitan al menos 3 equipos.</p>
          )}
          {yaSorteado && (
            <button className="ghost" onClick={onDone}>
              Ir al bracket →
            </button>
          )}
        </div>
      </section>
    </div>
  );
}
