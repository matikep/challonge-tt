import { useAhora, restanteDe } from "../hooks/useAhora.js";

const mmss = (seg) => {
  const abs = Math.abs(Math.floor(seg));
  return `${String(Math.floor(abs / 60)).padStart(2, "0")}:${String(abs % 60).padStart(2, "0")}`;
};

/** Solo lectura: el operador ve en el bracket el reloj que corre el árbitro. */
export default function RelojChico({ reloj }) {
  const ahora = useAhora(Boolean(reloj), 500);
  const restante = restanteDe(reloj, ahora);

  if (restante === null) return <p className="nm-reloj is-off">sin reloj</p>;

  const estado = restante <= 0 ? "fin" : restante <= 30 ? "aviso" : "corre";

  return (
    <p className={`nm-reloj is-${estado}`}>
      {restante <= 0 && "+"}
      {mmss(restante)}
    </p>
  );
}
