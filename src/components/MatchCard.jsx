import { roundLabel } from "../state/bracket.js";

const nombre = (teams, id) => teams.find((t) => t.id === id)?.name;
const color = (teams, id) => teams.find((t) => t.id === id)?.color;

/** Una llave del cuadro. `undefined` = sin definir, `null` = bye. */
export default function MatchCard({
  match: m,
  teams,
  size,
  mesa,
  onClick,
  refCb,
}) {
  const isDone = m.status === "done";
  const clickable = Boolean(onClick) && (m.status === "ready" || isDone);

  const Side = ({ i }) => {
    const id = m.teams[i];
    const gano = isDone && m.winner === id;
    const perdio = isDone && m.loser === id;

    return (
      <div className={`ms ${gano ? "is-win" : ""} ${perdio ? "is-lose" : ""}`}>
        <span
          className="ms-bar"
          style={{ background: color(teams, id) || "transparent" }}
        />
        <span className="ms-name">
          {id === undefined ? (
            <i>Por definir</i>
          ) : id === null ? (
            <i>Libre</i>
          ) : (
            nombre(teams, id)
          )}
        </span>
        <span className="ms-score">
          {isDone ? m.score[i] : m.status === "bye" && id ? "✓" : "–"}
        </span>
      </div>
    );
  };

  return (
    <div
      ref={refCb}
      data-match={m.id}
      className={`match is-${m.status} ${mesa ? "is-live" : ""} ${clickable ? "is-click" : ""}`}
      role={clickable ? "button" : undefined}
      tabIndex={clickable ? 0 : undefined}
      onClick={clickable ? onClick : undefined}
      onKeyDown={
        clickable
          ? (e) =>
              (e.key === "Enter" || e.key === " ") &&
              (e.preventDefault(), onClick())
          : undefined
      }
      aria-label={`${roundLabel(m, size)}: ${nombre(teams, m.teams[0]) ?? "por definir"} contra ${nombre(teams, m.teams[1]) ?? "por definir"}`}
    >
      {mesa && <span className="match-mesa">MESA {mesa}</span>}
      <Side i={0} />
      <Side i={1} />
    </div>
  );
}
