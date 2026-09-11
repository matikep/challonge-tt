import { useEffect, useMemo, useRef, useState } from "react";
import { seedOrder } from "../state/bracket.js";
import "./shuffle.css";

const FLICKER_MS = 55;
const LOCK_MS = 190;

/**
 * Sorteo animado: los nombres giran en cada casilla y se van fijando de a uno
 * hasta revelar los cruces de primera ronda.
 */
export default function ShuffleOverlay({ seeds, size, teams, onDone }) {
  const order = useMemo(() => seedOrder(size), [size]);
  const pairs = useMemo(
    () =>
      Array.from({ length: size / 2 }, (_, i) => [
        order[2 * i] - 1,
        order[2 * i + 1] - 1,
      ]),
    [order, size],
  );

  const [locked, setLocked] = useState(0);
  const [tick, setTick] = useState(0);
  const doneRef = useRef(onDone);
  doneRef.current = onDone;

  const total = size;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

  useEffect(() => {
    if (reduced) {
      setLocked(total);
      const t = setTimeout(() => doneRef.current(), 400);
      return () => clearTimeout(t);
    }
    const flick = setInterval(() => setTick((t) => t + 1), FLICKER_MS);
    const lock = setInterval(() => {
      setLocked((n) => {
        if (n >= total) {
          clearInterval(lock);
          clearInterval(flick);
          setTimeout(() => doneRef.current(), 900);
          return n;
        }
        return n + 1;
      });
    }, LOCK_MS);
    return () => {
      clearInterval(flick);
      clearInterval(lock);
    };
  }, [total, reduced]);

  // Orden de fijado: casilla a casilla siguiendo los cruces
  const lockIndex = useMemo(() => {
    const map = new Array(size).fill(0);
    pairs.flat().forEach((seedIdx, position) => (map[seedIdx] = position));
    return map;
  }, [pairs, size]);

  const label = (seedIdx) => {
    if (lockIndex[seedIdx] < locked) {
      const id = seeds[seedIdx];
      return {
        text: id ? teams.find((t) => t.id === id)?.name : "LIBRE",
        fixed: true,
        bye: !id,
      };
    }
    const pool = teams.length ? teams : [{ name: "???" }];
    return {
      text: pool[(tick + seedIdx * 3) % pool.length].name,
      fixed: false,
      bye: false,
    };
  };

  return (
    <div className="shuffle" role="status" aria-live="polite">
      <div className="shuffle-head">
        <p className="eyebrow">Sorteo en vivo</p>
        <h2>Definiendo los cruces</h2>
      </div>

      <div className="shuffle-grid" data-size={size}>
        {pairs.map(([a, b], i) => (
          <div className="shuffle-pair" key={i}>
            <span className="shuffle-num">{i + 1}</span>
            {[a, b].map((s) => {
              const { text, fixed, bye } = label(s);
              return (
                <div
                  key={s}
                  className={`shuffle-slot ${fixed ? "is-fixed" : ""} ${bye ? "is-bye" : ""}`}
                >
                  {text}
                </div>
              );
            })}
          </div>
        ))}
      </div>

      <p className="shuffle-foot">
        {locked >= total
          ? "¡Cuadro definido!"
          : `${locked} / ${total} posiciones`}
      </p>
    </div>
  );
}
