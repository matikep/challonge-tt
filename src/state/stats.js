// Estadísticas y reconocimientos. Todo se deriva de los marcadores, que son por equipo.

export function computeStats(M, teams) {
  const base = () => ({ pj: 0, pg: 0, pp: 0, gf: 0, gc: 0, lbWins: 0 });
  const byId = Object.fromEntries(
    teams.map((t) => [t.id, { ...t, ...base() }]),
  );

  for (const m of M.values()) {
    if (m.status !== "done" || !m.score) continue;
    const [a, b] = m.teams;
    const [ga, gb] = m.score;
    if (!byId[a] || !byId[b]) continue;

    for (const [me, mine, theirs] of [
      [a, ga, gb],
      [b, gb, ga],
    ]) {
      const s = byId[me];
      s.pj++;
      s.gf += mine;
      s.gc += theirs;
      if (mine > theirs) {
        s.pg++;
        if (m.bracket === "L") s.lbWins++;
      } else s.pp++;
    }
  }

  return Object.values(byId).sort(
    (x, y) => y.pg - x.pg || y.gf - y.gc - (x.gf - x.gc) || y.gf - x.gf,
  );
}

const pick = (rows, score) => {
  const valid = rows.filter((r) => score(r) !== null);
  if (!valid.length) return null;
  return valid.reduce((best, r) => (score(r) > score(best) ? r : best));
};

/** 3 reconocimientos, todos derivables del marcador por equipo. */
export function computeMedals(rows) {
  const jugaron = rows.filter((r) => r.pj > 0);
  // Promedio y no total: con el total ganaría el que quedó eliminado primero
  const conDos = rows.filter((r) => r.pj >= 2);

  return [
    {
      key: "balon",
      icon: "⚽",
      title: "Balón de Oro",
      sub: "Más goles a favor",
      team: pick(jugaron, (r) => r.gf),
      value: (r) => `${r.gf} goles`,
      tone: "marca",
    },
    {
      key: "guante",
      icon: "🧤",
      title: "Guante de Oro",
      sub: "Menos goles recibidos por partido (mín. 2 PJ)",
      team: pick(conDos, (r) => -(r.gc / r.pj)),
      value: (r) => `${(r.gc / r.pj).toFixed(1)} recibidos por partido`,
      tone: "marca-2",
    },
    {
      key: "fenix",
      icon: "🔥",
      title: "El Ave Fénix",
      sub: "Más partidos ganados saliendo del repechaje",
      team: pick(
        jugaron.filter((r) => r.lbWins > 0),
        (r) => r.lbWins,
      ),
      value: (r) => `${r.lbWins} ganados en el repechaje`,
      tone: "alerta",
    },
  ];
}
