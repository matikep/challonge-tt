import { useEffect, useState } from "react";
import { roundLabel } from "../state/bracket.js";
import { reportResult, undoResult } from "../state/store.js";
import "./score-dialog.css";

export default function ScoreDialog({
  match: m,
  teams,
  size,
  mesa,
  inicial,
  onClose,
}) {
  // Arranca desde lo que ya cargó el árbitro en la mesa, si hay algo
  const [score, setScore] = useState(m.score ?? inicial ?? [0, 0]);
  const name = (id) => teams.find((t) => t.id === id)?.name ?? "—";

  useEffect(() => {
    const esc = (e) => e.key === "Escape" && onClose();
    addEventListener("keydown", esc);
    return () => removeEventListener("keydown", esc);
  }, [onClose]);

  const bump = (i, d) =>
    setScore((s) =>
      s.map((v, j) => (j === i ? Math.max(0, Math.min(99, v + d)) : v)),
    );

  const empate = score[0] === score[1];

  return (
    <div className="sd-backdrop" onClick={onClose}>
      <div
        className="sd panel"
        role="dialog"
        aria-modal="true"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="panel-head">
          <p className="eyebrow">
            {roundLabel(m, size)}
            {mesa ? ` · Mesa ${mesa}` : ""}
          </p>
          <button className="ghost" onClick={onClose} aria-label="Cerrar">
            ✕
          </button>
        </div>

        <div className="sd-body">
          {[0, 1].map((i) => (
            <div className="sd-row" key={i}>
              <span className="sd-team">{name(m.teams[i])}</span>
              <div className="sd-stepper">
                <button
                  onClick={() => bump(i, -1)}
                  aria-label={`Restar gol a ${name(m.teams[i])}`}
                >
                  –
                </button>
                <output>{score[i]}</output>
                <button
                  onClick={() => bump(i, 1)}
                  aria-label={`Sumar gol a ${name(m.teams[i])}`}
                >
                  +
                </button>
              </div>
            </div>
          ))}

          {empate && (
            <p className="sd-warn">
              El taca-taca no admite empate: alguien tiene que ganar.
            </p>
          )}

          <div className="sd-actions">
            {m.status === "done" && (
              <button
                className="danger"
                onClick={() => (undoResult(m.id), onClose())}
              >
                Deshacer resultado
              </button>
            )}
            <button
              className="primary"
              disabled={empate}
              onClick={() => (
                reportResult(m.id, score, mesa ?? null),
                onClose()
              )}
            >
              Confirmar {score[0]} – {score[1]}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
