import { useState } from "react";
import { temaGuardado, aplicarTema } from "../state/theme.js";

export default function ThemeToggle({ className = "ghost" }) {
  const [tema, setTema] = useState(temaGuardado);

  const alternar = () => {
    const siguiente = tema === "claro" ? "oscuro" : "claro";
    aplicarTema(siguiente);
    setTema(siguiente);
  };

  return (
    <button
      className={className}
      onClick={alternar}
      title={`Cambiar a tema ${tema === "claro" ? "oscuro" : "claro"}`}
      aria-label={`Cambiar a tema ${tema === "claro" ? "oscuro" : "claro"}`}
    >
      {tema === "claro" ? "☾" : "☀"}
    </button>
  );
}
