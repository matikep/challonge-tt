import { useCallback, useLayoutEffect, useRef, useState } from "react";
import { lbRoundCount, roundLabel } from "../state/bracket.js";
import MatchCard from "./MatchCard.jsx";
import "./bracket-tree.css";

const PAD = 24;
// Ancho de tarjeta: la base es la del CSS; si sobra ancho crece hasta el tope
const ANCHO_BASE = 176;
const ANCHO_MAX = 280;

function groupRounds(matches, bracket) {
  const rounds = new Map();
  for (const m of matches) {
    if (m.bracket !== bracket) continue;
    if (!rounds.has(m.round)) rounds.set(m.round, []);
    rounds.get(m.round).push(m);
  }
  return [...rounds.entries()]
    .sort(([a], [b]) => a - b)
    .map(([round, ms]) => ({ round, ms: ms.sort((a, b) => a.slot - b.slot) }));
}

/**
 * Winners y losers en la misma pantalla, sin scroll: el cuadro se escala
 * para entrar en el espacio disponible.
 */
export default function BracketTree({ M, teams, size, assign, onPick }) {
  const outer = useRef(null);
  const inner = useRef(null);
  const nodes = useRef(new Map());
  const anchoRef = useRef(ANCHO_BASE);
  const [fit, setFit] = useState({ k: 1, dx: 0, dy: 0 });
  const [links, setLinks] = useState([]);

  const all = [...M.values()];
  const wb = groupRounds(all, "W");
  const lb = groupRounds(all, "L");
  const gf = all.filter((m) => m.bracket === "GF" && m.status !== "empty");
  const mesaDe = (id) => Object.entries(assign).find(([, v]) => v === id)?.[0];

  const measure = useCallback(() => {
    const box = outer.current;
    const el = inner.current;
    if (!box || !el) return;

    // Si el cuadro queda limitado por el alto, sobra ancho a los costados: las
    // tarjetas se ensanchan hasta ocuparlo, sin achicar la escala. Donde el
    // límite es el ancho (proyector 4:3) se quedan en la base, porque
    // ensancharlas achicaría todo el cuadro, y la letra con él.
    const kAlto = Math.min(1, (box.clientHeight - PAD) / el.offsetHeight);
    if (kAlto > 0) {
      const cols = Math.max(Math.log2(size), lbRoundCount(size)) + 1; // +1: la final
      const fijo = el.offsetWidth - cols * anchoRef.current; // separaciones y márgenes
      const ideal = ((box.clientWidth - PAD) / kAlto - fijo) / cols;
      const ancho = Math.round(
        Math.min(ANCHO_MAX, Math.max(ANCHO_BASE, ideal)),
      );
      if (Math.abs(ancho - anchoRef.current) > 1) {
        anchoRef.current = ancho;
        // Directo al DOM: el ancho nuevo se lee en esta misma medición
        box.style.setProperty("--bt-card-w", `${ancho}px`);
      }
    }

    const raw = Math.min(
      1,
      (box.clientWidth - PAD) / el.offsetWidth,
      (box.clientHeight - PAD) / el.offsetHeight,
    );
    const k = raw > 0 ? raw : 1;
    // Centrado explícito: un hijo más grande que su celda no se centra solo.
    const dx = (box.clientWidth - el.offsetWidth * k) / 2;
    const dy = (box.clientHeight - el.offsetHeight * k) / 2;
    setFit((prev) =>
      Math.abs(prev.k - k) < 0.002 &&
      Math.abs(prev.dx - dx) < 1 &&
      Math.abs(prev.dy - dy) < 1
        ? prev
        : { k, dx, dy },
    );

    // Conectores: codo desde el borde derecho del origen al izquierdo del destino
    const base = el.getBoundingClientRect();
    const pos = (id) => {
      const n = nodes.current.get(id);
      if (!n) return null;
      const r = n.getBoundingClientRect();
      return {
        l: (r.left - base.left) / k,
        r: (r.right - base.left) / k,
        y: (r.top + r.height / 2 - base.top) / k,
      };
    };

    const out = [];
    const link = (from, to) => {
      const a = pos(from);
      const b = pos(to);
      if (!a || !b || b.l <= a.r) return;
      const mx = a.r + (b.l - a.r) / 2;
      out.push({
        d: `M${a.r} ${a.y} H${mx} V${b.y} H${b.l}`,
        key: `${from}>${to}`,
      });
    };

    const k2 = Math.log2(size);
    const lbR = lbRoundCount(size);
    for (const m of M.values()) {
      if (m.status === "empty") continue;
      if (m.bracket === "W")
        link(m.id, m.round < k2 ? `W${m.round + 1}-${m.slot >> 1}` : "GF");
      else if (m.bracket === "L")
        link(
          m.id,
          m.round === lbR
            ? "GF"
            : (m.round + 1) % 2 === 0
              ? `L${m.round + 1}-${m.slot}`
              : `L${m.round + 1}-${m.slot >> 1}`,
        );
    }
    // Solo re-renderizar si los trazos cambiaron de verdad: si no, bucle infinito.
    setLinks((prev) =>
      prev.length === out.length && prev.every((p, i) => p.d === out[i].d)
        ? prev
        : out,
    );
  }, [M, size]);

  useLayoutEffect(() => {
    measure();
    const ro = new ResizeObserver(measure);
    if (outer.current) ro.observe(outer.current);
    if (inner.current) ro.observe(inner.current);
    // Las fuentes web cambian el ancho de las llaves después del primer layout
    document.fonts?.ready.then(measure);
    addEventListener("resize", measure);
    return () => {
      ro.disconnect();
      removeEventListener("resize", measure);
    };
  }, [measure]);

  const setNode = (id) => (el) =>
    el ? nodes.current.set(id, el) : nodes.current.delete(id);

  const Column = ({ round, ms, bracket }) => (
    <div className="bt-round">
      <p className="bt-round-title">{roundLabel(ms[0], size)}</p>
      <div className="bt-col">
        {ms.map((m) =>
          m.status === "empty" ? (
            <div className="match is-empty" key={m.id} aria-hidden="true" />
          ) : (
            <MatchCard
              key={m.id}
              match={m}
              teams={teams}
              size={size}
              mesa={mesaDe(m.id)}
              refCb={setNode(m.id)}
              onClick={onPick ? () => onPick(m) : undefined}
            />
          ),
        )}
      </div>
    </div>
  );

  return (
    <div className="bt-fit" ref={outer}>
      <div
        className="bt-inner"
        ref={inner}
        style={{
          transform: `translate(${fit.dx}px, ${fit.dy}px) scale(${fit.k})`,
        }}
      >
        <svg className="bt-links" aria-hidden="true">
          {links.map(({ d, key }) => (
            <path key={key} d={d} />
          ))}
        </svg>

        <div className="bt-stacks">
          <section className="bt-bracket bt-w">
            <h3 className="bt-label">Winners</h3>
            <div className="bt-rounds">
              {wb.map((c) => (
                <Column key={c.round} {...c} bracket="W" />
              ))}
            </div>
          </section>

          <section className="bt-bracket bt-l">
            <h3 className="bt-label">Losers · repechaje</h3>
            <div className="bt-rounds">
              {lb.map((c) => (
                <Column key={c.round} {...c} bracket="L" />
              ))}
            </div>
          </section>
        </div>

        <section className="bt-bracket bt-gf">
          <h3 className="bt-label">Final</h3>
          <div className="bt-col bt-col-gf">
            {gf.map((m) => (
              <div className="bt-gf-slot" key={m.id}>
                <p className="bt-round-title">{roundLabel(m, size)}</p>
                <MatchCard
                  match={m}
                  teams={teams}
                  size={size}
                  mesa={mesaDe(m.id)}
                  refCb={setNode(m.id)}
                  onClick={onPick ? () => onPick(m) : undefined}
                />
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
