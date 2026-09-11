import { useEffect, useState } from "react";
import { api, guardarClaveAdmin } from "../state/store.js";

async function pedirCodigos(opciones) {
  const res = await api("/api/claves", opciones);
  if (!res.ok) {
    const { error } = await res.json().catch(() => ({}));
    throw new Error(error || `el servidor respondió ${res.status}`);
  }
  return res.json();
}

const rotarCodigo = (cuerpo) =>
  pedirCodigos({
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(cuerpo),
  });

/**
 * Links para repartir: el público (sin código) y uno por mesa con su código.
 * El código de cada mesa solo sirve para esa mesa; si alguien comparte su link,
 * se genera otro y el anterior deja de funcionar.
 */
export default function LinksArbitros({ mesas = 2 }) {
  const [codigos, setCodigos] = useState(null);
  const [error, setError] = useState(null);
  const [copiado, setCopiado] = useState(null);

  useEffect(() => {
    let vivo = true;
    pedirCodigos()
      .then((d) => vivo && setCodigos(d))
      .catch((e) => vivo && setError(e.message));
    return () => {
      vivo = false;
    };
  }, []);

  const rotarMesa = (mesa) => {
    if (
      !confirm(
        `¿Generar un código nuevo para la mesa ${mesa}? El link anterior deja de funcionar.`,
      )
    )
      return;
    rotarCodigo({ mesa })
      .then(setCodigos)
      .catch((e) => setError(e.message));
  };

  const rotarAdmin = () => {
    if (
      !confirm(
        "¿Generar un código de organizador nuevo? El link anterior deja de funcionar en todos los equipos que lo tengan. Este navegador sigue como organizador.",
      )
    )
      return;
    rotarCodigo({ admin: true })
      .then((d) => {
        guardarClaveAdmin(d.admin);
        setCodigos(d);
      })
      .catch((e) => setError(e.message));
  };

  const copiar = (texto, cual) =>
    navigator.clipboard?.writeText(texto).then(() => {
      setCopiado(cual);
      setTimeout(() => setCopiado(null), 1500);
    });

  const origen = location.origin;
  const mesasLista = Array.from({ length: mesas }, (_, i) => String(i + 1));

  return (
    <div className="lan">
      <p className="eyebrow">Links del torneo</p>

      {error && (
        <p className="lan-nota lan-error" role="alert">
          No se pudieron leer los códigos: {error}
        </p>
      )}

      <ul>
        <li>
          <span className="lan-mesa" title="Público: proyector y espectadores">
            👁
          </span>
          <code>{origen}</code>
          <button className="ghost" onClick={() => copiar(origen, "pub")}>
            {copiado === "pub" ? "Copiado" : "Copiar"}
          </button>
        </li>

        {codigos &&
          mesasLista.map((m) => {
            const link = `${origen}/#/mesa/${m}?k=${codigos.mesas[m]}`;
            return (
              <li key={m}>
                <span className="lan-mesa">M{m}</span>
                <code>{link}</code>
                <button className="ghost" onClick={() => copiar(link, m)}>
                  {copiado === m ? "Copiado" : "Copiar"}
                </button>
                <button
                  className="ghost"
                  onClick={() => rotarMesa(m)}
                  title="Generar código nuevo"
                  aria-label={`Generar código nuevo para la mesa ${m}`}
                >
                  ↻
                </button>
              </li>
            );
          })}

        {codigos?.admin && (
          <li className="lan-admin">
            <span className="lan-mesa" title="Organizador">
              🔑
            </span>
            {/* Enmascarado: esta pantalla puede estar proyectada */}
            <code>{origen}/#/sorteo?k=••••••</code>
            <button
              className="ghost"
              onClick={() =>
                copiar(`${origen}/#/sorteo?k=${codigos.admin}`, "admin")
              }
            >
              {copiado === "admin" ? "Copiado" : "Copiar"}
            </button>
            <button
              className="ghost"
              onClick={rotarAdmin}
              title="Generar código de organizador nuevo"
              aria-label="Generar código de organizador nuevo"
            >
              ↻
            </button>
          </li>
        )}
      </ul>

      <p className="lan-nota">
        Cada link de mesa solo sirve para esa mesa. Si alguien lo comparte, ↻
        genera uno nuevo y el anterior deja de funcionar. El de 🔑 administra
        todo: no lo compartas.
      </p>
    </div>
  );
}
