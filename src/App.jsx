import { useEffect, useState } from "react";
import {
  useStore,
  useAcceso,
  useAviso,
  useConexion,
  useRecienCreado,
  useRespaldo,
  crearTorneo,
  cerrarBienvenida,
  linkOrganizador,
  restaurarRespaldo,
  descartarRespaldo,
} from "./state/store.js";
import SetupView from "./views/SetupView.jsx";
import BracketView from "./views/BracketView.jsx";
import MesaView from "./views/MesaView.jsx";
import ThemeToggle from "./components/ThemeToggle.jsx";
import "./styles/app.css";

const TABS = [
  { id: "sorteo", label: "Sorteo" },
  { id: "bracket", label: "Bracket" },
];

/** Devuelve ["mesa", "1"] para #/mesa/1?k=... — el código no es parte de la ruta. */
function useHash() {
  const leer = () =>
    (location.hash.slice(2).split("?")[0] || "sorteo").split("/");
  const [partes, setPartes] = useState(leer);
  useEffect(() => {
    const on = () => setPartes(leer());
    addEventListener("hashchange", on);
    return () => removeEventListener("hashchange", on);
  }, []);
  return [partes[0], partes[1], (h) => (location.hash = `#/${h}`)];
}

/** Recién desplegado: la primera persona que entra puede quedar como organizador. */
function CrearTorneo() {
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState(null);

  const crear = async () => {
    setCreando(true);
    setError(null);
    try {
      await crearTorneo();
    } catch (e) {
      setError(e.message);
      setCreando(false);
    }
  };

  return (
    <section className="crear">
      <p className="eyebrow">Torneo nuevo</p>
      <h2>Este torneo todavía no tiene organizador</h2>
      <p>
        Al crearlo, la app genera un código al azar y este navegador queda como
        organizador. Después te muestra tu link para que lo guardes.
      </p>
      <button className="primary big" onClick={crear} disabled={creando}>
        {creando ? "Creando…" : "Crear torneo"}
      </button>
      {error && (
        <p className="crear-error" role="alert">
          No se pudo crear: {error}
        </p>
      )}
    </section>
  );
}

/** Justo después de crear: el link de organizador para guardarlo. */
function Bienvenida() {
  const [copiado, setCopiado] = useState(false);
  const copiar = () =>
    navigator.clipboard
      ?.writeText(linkOrganizador())
      .then(() => setCopiado(true));

  return (
    <div className="banda banda-ok" role="status">
      <span>
        Torneo creado. Guarda tu link de organizador: sin él no puedes
        administrar desde otro equipo. También está en Sorteo, en 🔑.
      </span>
      <button onClick={copiar}>{copiado ? "Copiado ✓" : "Copiar link"}</button>
      <button onClick={cerrarBienvenida}>Listo</button>
    </div>
  );
}

/** El servidor llegó vacío y este navegador tenía un torneo guardado. */
function Respaldo({ respaldo }) {
  const fecha = new Date(respaldo.guardado).toLocaleString("es-CL", {
    dateStyle: "short",
    timeStyle: "short",
  });
  const equipos = respaldo.estado.teams?.length ?? 0;

  return (
    <div className="banda banda-info" role="status">
      <span>
        Este navegador guardó una copia de un torneo anterior ({equipos}{" "}
        equipos, {fecha}).
      </span>
      <button onClick={restaurarRespaldo}>Restaurar</button>
      <button onClick={descartarRespaldo}>Descartar</button>
    </div>
  );
}

export default function App() {
  const [route, arg, go] = useHash();
  const state = useStore();
  const acceso = useAcceso();
  const aviso = useAviso();
  const online = useConexion();
  const recienCreado = useRecienCreado();
  const respaldo = useRespaldo();

  const toast = aviso && (
    <p className="toast" role="alert">
      {aviso}
    </p>
  );

  // Una fracción de segundo: evita mostrarle al público los controles del admin
  if (acceso.rol === "cargando")
    return <div className="cargando" aria-busy="true" />;

  // Un link por mesa: #/mesa/1 y #/mesa/2. MesaView valida el permiso.
  if (route === "mesa")
    return (
      <>
        <MesaView mesa={arg} />
        {toast}
      </>
    );

  // Proyector y espectadores: el cuadro solo, en solo lectura. La ventana de
  // proyección también es de solo lectura aunque la abra el organizador.
  if (route === "proyeccion" || acceso.rol !== "admin") {
    return (
      <div className="app is-proyeccion">
        <header className="topbar">
          <div className="brand">
            <span className="brand-mark" aria-hidden="true" />
            <h1>{state.torneo}</h1>
          </div>
          <ThemeToggle className="ghost proy-tema" />
        </header>
        <div className="bandas">
          {acceso.claveInvalida && (
            <p className="banda" role="alert">
              El código de este link ya no es válido. Pedile uno nuevo al
              organizador.
            </p>
          )}
          {acceso.sinServidor && (
            <p className="banda" role="alert">
              No hay conexión con el servidor del torneo: lo que ves puede estar
              desactualizado.
            </p>
          )}
        </div>
        <main className="stage">
          {acceso.sinOrganizador ? <CrearTorneo /> : <BracketView proyeccion />}
        </main>
        {toast}
      </div>
    );
  }

  const tab = TABS.some((t) => t.id === route) ? route : "sorteo";

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark" aria-hidden="true" />
          <h1>{state.torneo}</h1>
        </div>

        <nav className="tabs" aria-label="Secciones">
          {TABS.map((t) => (
            <button
              key={t.id}
              className={`tab ${tab === t.id ? "is-active" : ""}`}
              aria-current={tab === t.id ? "page" : undefined}
              onClick={() => go(t.id)}
            >
              {t.label}
            </button>
          ))}
        </nav>

        <div className="topbar-actions">
          {Array.from({ length: state.mesas }, (_, i) => String(i + 1)).map(
            (mesa) => (
              <button
                key={mesa}
                className="ghost"
                onClick={() =>
                  open(`#/mesa/${mesa}`, `mesa${mesa}`, "width=460,height=820")
                }
              >
                ⚑ Mesa {mesa}
              </button>
            ),
          )}
          <button
            className="ghost"
            onClick={() =>
              open("#/proyeccion", "proyeccion", "width=1024,height=768")
            }
          >
            ⛶ Proyección
          </button>
          <ThemeToggle />
        </div>
      </header>

      <div className="bandas">
        {!online && (
          <p className="banda" role="alert">
            Sin conexión con el servidor: lo que cargues se guarda al
            reconectar.
          </p>
        )}
        {recienCreado && <Bienvenida />}
        {respaldo && !state.teams.length && <Respaldo respaldo={respaldo} />}
      </div>

      <main className="stage">
        {tab === "sorteo" && <SetupView onDone={() => go("bracket")} />}
        {tab === "bracket" && <BracketView />}
      </main>
      {toast}
    </div>
  );
}
