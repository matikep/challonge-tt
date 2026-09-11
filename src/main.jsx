import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import "./styles/global.css";
import { temaGuardado, aplicarTema } from "./state/theme.js";

aplicarTema(temaGuardado()); // antes del primer render: evita el destello
import App from "./App.jsx";

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
