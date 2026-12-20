"use strict";
const FitnessInsights = (() => {
  const groups = [
    "Pectoraux",
    "Dos",
    "Épaules",
    "Biceps",
    "Triceps",
    "Jambes",
    "Abdos",
  ];
  const groupOf = (entry) => {
    const muscle = entry?.muscle?.toLowerCase();
    if (
      ["abduction", "adduction", "ischios", "mollets", "quadriceps"].includes(
        muscle,
      )
    )
      return "Jambes";
    return groups.find((g) => muscle === g.toLowerCase()) || "Autres";
  };
  const civil = (date) => date.toISOString().slice(0, 10);
  const parse = (day) => new Date(day + "T12:00:00Z");
  const shift = (day, offset) =>
    civil(new Date(parse(day).getTime() + offset * 86400000));
  const monthStart = (year, month) =>
    civil(new Date(Date.UTC(year, month - 1, 1)));
  function move(day, period, delta) {
    const d = parse(day);
    if (period === "year") return monthStart(d.getUTCFullYear() + delta, 1);
    if (period === "month")
      return monthStart(d.getUTCFullYear(), d.getUTCMonth() + 1 + delta);
    return shift(Fit.monday(day), 7 * delta);
  }
  function ranges(period, anchor, years = []) {
    const d = parse(anchor);
    const y = d.getUTCFullYear(),
      m = d.getUTCMonth() + 1;
    const entry = (label, start, end) => ({ label, start, end });
    if (period === "week") {
      const first = Fit.monday(anchor);
      return ["Lun", "Mar", "Mer", "Jeu", "Ven", "Sam", "Dim"].map((label, i) =>
        entry(label, shift(first, i), shift(first, i + 1)),
      );
    }
    if (period === "month") {
      const first = monthStart(y, m),
        end = monthStart(y, m + 1);
      const weeks = [];
      for (
        let cursor = Fit.monday(first);
        cursor < end;
        cursor = shift(cursor, 7)
      ) {
        const next = shift(cursor, 7);
        weeks.push(
          entry(
            "S" + (weeks.length + 1),
            cursor < first ? first : cursor,
            next > end ? end : next,
          ),
        );
      }
      return weeks;
    }
    if (period === "year")
      return Array.from({ length: 12 }, (_, i) =>
        entry("JFMAMJJASOND"[i], monthStart(y, i + 1), monthStart(y, i + 2)),
      );
    return (years.length ? years : [y]).map((year) =>
      entry(String(year), monthStart(year, 1), monthStart(year + 1, 1)),
    );
  }
  const inRange = (day, r) => day >= r.start && day < r.end;
  const isComplete = (o) =>
    FITNESS_PROGRESSION_2027.compare(o, o) !== "incomparable";
  function duration(row) {
    if (!row.archived && (row.reportedStart || row.reportedEnd)) {
      const implicit = (stamp) =>
        new Date(stamp).toLocaleTimeString("fr-FR", {
          hour: "2-digit",
          minute: "2-digit",
        });
      const minutes = (text) => {
        const [h, m] = text.split(":").map(Number);
        return h * 60 + m;
      };
      const from = minutes(row.reportedStart || implicit(row.startedAt)),
        to = minutes(row.reportedEnd || implicit(row.finishedAt));
      return (1440 + to - from) % 1440;
    }
    return row.archived
      ? Number.isFinite(+row.duration) && +row.duration > 0
        ? +row.duration
        : null
      : row.finishedAt > row.startedAt
        ? (row.finishedAt - row.startedAt) / 60000
        : null;
  }
  const mean = (a) => (a.length ? Fit.sum(a) / a.length : null);
  const round = (n) => Math.round(n * 10) / 10;
  const formatMinutes = (n) => {
    const m = Math.round(n);
    return m >= 60
      ? Math.floor(m / 60) + " h " + String(m % 60).padStart(2, "0")
      : m + " min";
  };
  const formatDate = (d) =>
    parse(d).toLocaleDateString("fr-FR", { timeZone: "UTC" });
  const maxLoad = (o) => Math.max(...o.sets.map((set) => set.load));
  const reps = (o) => Fit.sum(o.sets.map((set) => set.reps));
  function comparableSeries(rows, selected) {
    const engine = FITNESS_PROGRESSION_2027;
    const sorted = rows
      .filter(isComplete)
      .sort((a, b) => a.finishedAt - b.finishedAt);
    const last = sorted.find((x) => x.sessionId === selected) || sorted.at(-1);
    return last ? sorted.filter((o) => engine.comparable(o, last)) : [];
  }
  // The original index follows the load when it changes and repetitions at
  // equal load. The 2027 engine supplies the eligibility and direction.
  function progressionChange(rows) {
    const ordered = comparableSeries(rows);
    const engine = FITNESS_PROGRESSION_2027;
    let index = 1,
      comparisons = 0;
    for (let i = 1; i < ordered.length; i++) {
      const current = ordered[i],
        previous = ordered[i - 1];
      const result = engine.compare(current, previous);
      const sameLoads = current.sets.every(
        (set, j) => set.load === previous.sets[j].load,
      );
      if (sameLoads) index *= reps(current) / reps(previous);
      else if (result === "progression_charge" || result === "en_retrait") {
        index *= mean(
          current.sets.map((set, j) => set.load / previous.sets[j].load),
        );
      } else continue;
      comparisons++;
    }
    return comparisons ? (index - 1) * 100 : null;
  }

  function globalProgress(rows) {
    const exercises = new Map();
    for (const row of rows) {
      const key = row.exerciseId;
      if (!exercises.has(key)) exercises.set(key, []);
      exercises.get(key).push(row);
    }
    return mean(
      [...exercises.values()].map(progressionChange).filter(Number.isFinite),
    );
  }

  function attendancePercent(days, buckets, today) {
    const tomorrow = shift(today, 1);
    const periods = buckets.map(({ start, end }) => ({
      start,
      end: end < tomorrow ? end : tomorrow,
    }));
    const elapsed = Fit.sum(
      periods.map(({ start, end }) =>
        Math.max(0, (parse(end) - parse(start)) / 86400000),
      ),
    );
    if (!elapsed) return null;
    const active = new Set(
      [...days].filter((day) => periods.some((r) => inRange(day, r))),
    );
    return Math.round((100 * active.size) / elapsed);
  }

  function create({
    esc,
    icon,
    pathUrl,
    button,
    card,
    label,
    bases,
    thumb,
    media,
    series,
    badgeText,
    data,
    progressRows,
    today,
  }) {
    const ui = {
      pview: "overview",
      pp: "all",
      pg: "Tous",
      pf: "all",
      hm: "count",
      pd: "",
      ps: "evolution",
      protocol: "",
      op: "week",
      oa: "",
      hp: "week",
      ha: "",
      ca: "",
      cal: "month",
      returnMonth: "",
      day: "",
      record: "",
    };
    const names = {
      week: "Semaine",
      month: "Mois",
      year: "Année",
      all: "Toutes",
    };
    const subNames = {
      evolution: "Évolution",
      history: "Historique",
      stats: "Statistiques",
    };
    const groupForId = (id) => groupOf(FITNESS_ENGINE_2027.catalog[id]);
    const set = (key, value) => "insight:" + key + ":" + value;
    const tabs = (items, key, classes = "tabs") =>
      `<div class="${classes}">${Object.entries(items)
        .map(
          ([v, n]) =>
            `<button data-do="${esc(set(key, v))}" class="${ui[key] === v ? "on" : ""}" aria-pressed="${ui[key] === v}">${esc(n)}</button>`,
        )
        .join("")}</div>`;
    function change(key, value) {
      if (key === "hs" || key === "os") {
        const target = key === "hs" ? "ha" : "oa",
          p = ui[key === "hs" ? "hp" : "op"];
        ui[target] = move(ui[target] || today(), p, +value);
      } else if (key === "cs") {
        ui.ca = move(ui.ca || today(), ui.cal, +value);
        ui.day = "";
      } else if (key === "cm") {
        ui.ca = ui.returnMonth;
        ui.cal = "month";
        ui.day = "";
        ui.returnMonth = "";
      } else if (Object.hasOwn(ui, key)) {
        if (key === "cal") {
          ui.returnMonth = value === "year" ? ui.ca || ui.ha || today() : "";
          ui.day = "";
        }
        ui[key] = value;
        if (key === "pd") {
          ui.protocol = "";
          ui.ps = "evolution";
        }
        if (key === "hp") ui.record = "";
        if (key === "day") ui.record = "";
      }
    }
    function periodNav(kind, key, period, anchor) {
      if (period === "all") return "";
      const d = parse(anchor),
        range = ranges(period, anchor);
      const title =
        period === "year"
          ? String(d.getUTCFullYear())
          : period === "month"
            ? d.toLocaleDateString("fr-FR", {
                month: "long",
                year: "numeric",
                timeZone: "UTC",
              })
            : formatDate(range[0].start) +
              " – " +
              formatDate(shift(range.at(-1).end, -1));
      return `<div class="history-year"><button data-do="${set(kind, -1)}" aria-label="Période précédente">‹</button><b class="history-period-title">${title}</b><button data-do="${set(kind, 1)}" aria-label="Période suivante">›</button></div>
        <div class="field"><label>Choisir une date<input type="date" data-insight-date="${key}" value="${anchor}"></label></div>`;
    }
    function compactStats(entries, cls = "metrics") {
      return `<div class="${cls}">${entries.map(([value, caption]) => `<div class="metric"><b>${esc(value)}</b><span>${esc(caption)}</span></div>`).join("")}</div>`;
    }
    function dataForProgress() {
      const rows = progressRows().filter(isComplete);
      const root = ui.pp === "all" ? null : move(today(), "month", -+ui.pp);
      return root ? rows.filter((o) => o.date >= root) : rows;
    }
    function nutrition() {
      try {
        return Sync.decode(localStorage.getItem(Sync.cache), "sculptex");
      } catch (_) {
        return [];
      }
    }
    function analyze(o, rows, food) {
      return FITNESS_PROGRESSION_2027.analyze(o, rows, data().checks, food);
    }
    function overview() {
      const anchor = ui.oa || today(),
        buckets = ranges(ui.op, anchor);
      const current = data().logs.filter((log) =>
        buckets.some((r) => inRange(log.date, r)),
      );
      const exercises = current.flatMap((h) =>
        h.exercises.filter((e) => e.sets.some((x) => x.reps !== null)),
      );
      const labels = [...groups, "Autres"];
      const distr = labels.map((name) => ({
        name,
        pct: exercises.length
          ? (100 * exercises.filter((e) => groupOf(e) === name).length) /
            exercises.length
          : 0,
      }));
      const perExercise = new Map(),
        food = nutrition();
      const scoped = progressRows()
        .filter(isComplete)
        .filter((o) => buckets.some((r) => inRange(o.date, r)));
      scoped.forEach((o) =>
        perExercise.set(o.id, (perExercise.get(o.id) || []).concat(o)),
      );
      const comparisons = [...perExercise.values()]
        .map((rows) => {
          const ordered = comparableSeries(rows);
          return ordered.length
            ? {
                row: ordered.at(-1),
                result: analyze(ordered.at(-1), ordered, food),
              }
            : null;
        })
        .filter(Boolean);
      const chronological = progressRows()
        .filter(isComplete)
        .sort((a, b) => a.finishedAt - b.finishedAt);
      const latest = chronological.at(-1);
      const latestResult = latest ? analyze(latest, chronological, food) : null;
      const global = globalProgress(scoped);
      return (
        tabs(
          { week: "Semaine", month: "Mois", year: "Année" },
          "op",
          "tabs overview-period-tabs",
        ) +
        periodNav("os", "oa", ui.op, anchor) +
        '<div class="overview-title-row"><h2>Résumé global</h2></div>' +
        `<div class="overview-metrics">${[
          [current.length, "Séances réalisées", "dumbbell"],
          [exercises.length, "Exercices effectués", "chart"],
          [
            formatMinutes(Fit.sum(current.map((h) => duration(h) || 0))),
            "Temps total",
            "clock",
          ],
          [
            global === null
              ? "—"
              : (round(global) > 0 ? "+" : "") +
                round(global).toLocaleString("fr-FR") +
                " %",
            "Progression globale",
            "trend",
          ],
        ]
          .map(
            ([n, l, ic]) =>
              `<div class="overview-metric"><span class="overview-metric-icon">${icon(ic)}</span><b>${esc(n)}</b><span>${l}</span></div>`,
          )
          .join("")}</div>` +
        '<p class="tiny muted overview-progress-method">Moyenne des évolutions par exercice selon les séries 2027 comparables. Deux relevés exploitables au minimum.</p>' +
        '<div class="overview-section-head"><h2>Évolution du temps d’entraînement</h2></div>' +
        `<div class="overview-panel duration-panel">${historyVolumeBars(
          buckets.map((r) => ({
            ...r,
            duration: Fit.sum(
              current
                .filter((h) => inRange(h.date, r))
                .map((h) => duration(h) || 0),
            ),
          })),
          "duration",
        )}</div>` +
        '<div class="overview-section-head"><h2>Répartition par groupe musculaire</h2></div>' +
        `<div class="overview-panel">${overviewDonut(distr, exercises.length)}</div>` +
        (latestResult
          ? card(
              `<h3>Dernière performance</h3><p><b>${esc(latest.name)}</b> · ${esc(badgeText(latestResult))}</p>`,
            )
          : '<div class="empty">Aucun exercice complet pour le moment.</div>') +
        (comparisons.length > 1
          ? card(
              "<h3>Badges de la période</h3>" +
                comparisons
                  .slice(0, 8)
                  .map(
                    ({ row, result }) =>
                      `<p><b>${esc(row.name)}</b> · ${esc(badgeText(result))}</p>`,
                  )
                  .join(""),
            )
          : "")
      );
    }
    function performanceList() {
      const rows = dataForProgress(),
        food = nutrition();
      const items = Object.values(FITNESS_ENGINE_2027.catalog).map((e) => {
        const history = rows.filter((o) => o.id === e.id);
        const last = comparableSeries(history).at(-1);
        return { e, last, status: last ? analyze(last, history, food) : null };
      });
      const visible = items.filter(
        ({ e, last, status }) =>
          (ui.pg === "Tous" || groupOf(e) === ui.pg) &&
          (ui.pf === "all" ||
            (ui.pf === "trained"
              ? !!last
              : status?.badge.startsWith("progression_"))),
      );
      return (
        tabs(
          { 1: "1 mois", 3: "3 mois", 6: "6 mois", 12: "1 an", all: "Toutes" },
          "pp",
        ) +
        tabs(
          { all: "Tous", trained: "Enregistrés", increasing: "En progression" },
          "pf",
          "progress-home-tabs",
        ) +
        tabs(
          Object.fromEntries(["Tous", ...groups, "Autres"].map((g) => [g, g])),
          "pg",
          "filter-row",
        ) +
        (!rows.length
          ? '<div class="empty">Aucun exercice complet pour le moment.</div>'
          : "") +
        `<div class="panel progress-list">${visible
          .map(
            (
              { e, last, status },
              i,
            ) => `<button class="progress-row" data-do="${set("pd", e.id)}">
          <span class="num">${i + 1}</span>${thumb(e.id, false)}<span><b class="ex-name">${esc(e.name)}</b><span class="ex-sub">${esc(groupOf(e))}</span>
          <span class="tiny muted">${esc(last ? series(last) : "Aucun relevé 2027")}</span></span><span class="chev">${icon("chevron")}</span>
          ${status ? `<span class="trend">${esc(badgeText(status))}</span>` : ""}</button>`,
          )
          .join("")}</div>`
      );
    }
    function chart(title, points) {
      return `<div class="section-title">${esc(title)}</div><div class="chart performance-chart" tabindex="0">${performanceLineChart(points, title)}</div>`;
    }
    function detail(e) {
      const rows = dataForProgress().filter((o) => o.id === e.id);
      const samples = [
        ...new Map(
          rows.map((o) => [
            JSON.stringify([
              o.loadBasis,
              o.restSeconds,
              o.perSide,
              o.target,
              o.conditions,
              o.sets.length,
            ]),
            o,
          ]),
        ).values(),
      ];
      const selected = comparableSeries(rows, ui.protocol);
      const last = selected.at(-1),
        first = selected[0];
      const h = performanceHeroProfile(e.id, e);
      const src = media(e.id).image || "assets/hero-progress-v20.jpg";
      const nonBody = last?.loadBasis !== "bodyweight";
      const changeLabel = (value) =>
        value > 0 ? "+" + round(value) : String(round(value));
      const body =
        ui.ps === "history"
          ? card(
              rows
                .slice()
                .reverse()
                .map(
                  (o) =>
                    `<div class="last-row"><span>${formatDate(o.date)} · ${esc(label(o.code))}</span><b>${esc(series(o))}</b></div>`,
                )
                .join("") || "Aucune séance 2027 pour cet exercice.",
            )
          : ui.ps === "stats"
            ? compactStats([
                [selected.length, "Séances comparables"],
                [
                  nonBody && selected.length
                    ? Math.max(...selected.map(maxLoad)) + " kg"
                    : "—",
                  "Charge maximale",
                ],
                [
                  selected.length ? round(mean(selected.map(reps))) : "—",
                  "Répétitions moyennes",
                ],
                [
                  selected.length > 1
                    ? changeLabel(reps(last) - reps(first))
                    : "—",
                  "Écart de répétitions",
                ],
              ])
            : card(
                chart(
                  "Évolution des charges",
                  nonBody
                    ? selected.map((o) => ({
                        x: o.date,
                        y: maxLoad(o),
                        labelText: maxLoad(o) + " kg",
                      }))
                    : [],
                ) +
                  chart(
                    "Évolution des répétitions",
                    selected.map((o) => ({
                      x: o.date,
                      y: reps(o),
                      r: o.sets.map((x) => x.reps).join("/"),
                    })),
                  ),
              ) +
              (last
                ? card(esc(badgeText(analyze(last, rows, nutrition()))))
                : "");
      const codes = [...new Set(rows.map((o) => o.code))];
      const bySession = codes.length
        ? `<details class="card"><summary>Dernières performances par séance</summary>
        ${codes
          .map((code) => {
            const history = rows
              .filter((o) => o.code === code)
              .sort((a, b) => a.finishedAt - b.finishedAt);
            const latest = history.at(-1),
              verdict = analyze(latest, history, nutrition());
            return `<p><b>${esc(label(code))}</b> · ${esc(series(latest))} · ${esc(badgeText(verdict))}</p>`;
          })
          .join("")}</details>`
        : "";
      return (
        `<div class="detail-hero detail-performance-hero perf-family-${h.family} ${h.titleClass}" style="--detail-image:url('${esc(pathUrl(src))}');--perf-position:${h.position}">
        ${button(set("pd", ""), "Retour aux performances")}<h2>${esc(e.name)}</h2></div>` +
        tabs(
          { 1: "1 mois", 3: "3 mois", 6: "6 mois", 12: "1 an", all: "Toutes" },
          "pp",
          "filter-row",
        ) +
        tabs(subNames, "ps", "progress-home-tabs") +
        (samples.length > 1
          ? `<div class="field"><label>Protocole<select data-insight-date="protocol"><option value="">Dernier protocole</option>${samples
              .map(
                (o) =>
                  `<option value="${esc(o.sessionId)}" ${o.sessionId === ui.protocol ? "selected" : ""}>${esc([bases[o.loadBasis], o.target, `${o.restSeconds} s`, o.conditions, formatDate(o.date)].filter(Boolean).join(" · "))}</option>`,
              )
              .join("")}</select></label></div>`
          : "") +
        (last
          ? `<p class="tiny muted">Unité pour ce protocole · ${esc(bases[last.loadBasis])}</p>`
          : "") +
        body +
        bySession
      );
    }
    function athleticProgress() {
      const byBlock = new Map(),
        byGuide = new Map();
      const planKey = (x) => JSON.stringify(x);
      for (const h of data()
        .logs.slice()
        .sort((a, b) => a.finishedAt - b.finishedAt)) {
        if (!h.cardio) continue;
        for (const row of h.cardio.results) {
          if (row.skipped) continue;
          const key = h.code + " · Bloc " + (row.block + 1);
          const config = planKey(h.cardio.blocks[row.block]);
          byBlock.set(
            key,
            (byBlock.get(key) || []).concat({ row, date: h.date, config }),
          );
        }
        for (const [key, g] of Object.entries(h.guides)) {
          if (!g.index) continue;
          byGuide.set(
            key,
            (byGuide.get(key) || []).concat({
              g,
              date: h.date,
              config: planKey([g.steps, g.rest]),
            }),
          );
        }
      }
      const relevant = (rows) =>
        rows.filter((x) => x.config === rows.at(-1).config);
      const points = (rows, metric) =>
        relevant(rows).flatMap((x) =>
          Number.isFinite(metric(x)) ? [{ x: x.date, y: metric(x) }] : [],
        );
      return (
        '<section class="ath-progress-section is-open"><h2>Performances athlétiques</h2>' +
        ([...byBlock]
          .map(
            ([
              key,
              rows,
            ]) => `<details class="card"><summary>${esc(key)} · ${relevant(rows).length} relevé(s) comparables</summary>
          ${chart(
            "Distance (km)",
            points(rows, (x) => x.row.distanceKm),
          )}${chart(
            "Durée réelle (s)",
            points(rows, (x) => x.row.actualSeconds),
          )}
          ${rows
            .slice()
            .reverse()
            .map(
              ({ row, date }) =>
                `<p>${formatDate(date)} · ${esc(row.difficulty)}</p>`,
            )
            .join("")}</details>`,
          )
          .join("") || '<p class="empty">Aucun relevé athlétique.</p>') +
        "<h2>Circuits abdominaux et mobilité</h2>" +
        ([...byGuide]
          .map(
            ([
              key,
              rows,
            ]) => `<details class="card"><summary>${key === "M" ? "Mobilité" : "Circuit " + esc(key)} · ${relevant(rows).length} relevé(s) comparables</summary>
          ${chart(
            "Mouvements validés",
            points(rows, (x) => x.g.index),
          )}${chart(
            "Durée (s)",
            points(rows, (x) => Math.round(x.g.elapsed)),
          )}</details>`,
          )
          .join("") ||
          '<p class="empty">Aucune séance guidée enregistrée.</p>') +
        "</section>"
      );
    }
    function progress() {
      const e = FITNESS_ENGINE_2027.catalog[ui.pd];
      return e
        ? detail(e)
        : tabs(
            { overview: "Vue d’ensemble", performance: "Performances" },
            "pview",
            "progress-home-tabs",
          ) +
            (ui.pview === "overview"
              ? overview()
              : performanceList() + athleticProgress()) +
            button("check", "Bilan sportif");
    }
    function overviewDonut(distribution, total) {
      const palette = [
        "#f2cf72",
        "#d7ad50",
        "#f0d596",
        "#9e8655",
        "#c9973d",
        "#b9934b",
      ];
      let cursor = 0,
        stops = [];
      const color = (i) => palette[i % palette.length];
      distribution.forEach((x, i) => {
        if (!x.pct) return;
        const from = cursor,
          to = cursor + x.pct;
        stops.push(`${color(i)} ${from}% ${to}%`);
        cursor = to;
      });
      if (cursor < 100) stops.push(`#2b2924 ${cursor}% 100%`);
      return `<div class="overview-donut-wrap"><div class="overview-donut" style="background:conic-gradient(${stops.join(",")})"><div><b>${total}</b><span>exercices</span></div></div><div class="overview-legend">${distribution.map((x, i) => `<div><span><i style="background:${color(i)}"></i>${x.name}</span><b>${round(x.pct)}%</b></div>`).join("")}</div></div>`;
    }

    function performanceHeroProfile(id, e) {
      const raw = String(e?.name || "");
      const name = raw
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
      const group = String(groupForId(id) || "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();

      // Four display families keep the automatic banner reliable without altering
      // any source thumbnail. A small set of verified exercises gets a precise
      // focal point; every other exercise falls back to its family defaults.
      let family = "vertical";
      if (
        /hack squat|squat|fente|leg press|presse a cuisses|leg extension|leg curl|mollet|mollets|hip thrust|souleve de terre|deadlift/.test(
          name,
        ) ||
        group.includes("jamb")
      )
        family = "lower";
      else if (
        /elevation lateral|elevations lateral|tirage menton|ecarte|barre|developpe epaule|oiseau|reverse fly/.test(
          name,
        )
      )
        family = "wide";
      else if (
        /machine|assis|assise|pec deck|butterfly|presse|rowing assis|tirage horizontal/.test(
          name,
        )
      )
        family = "machine";

      const overrides = [
        [/developpe couche.*machine convergente/, "machine", "77% 43%"],
        [/tirage menton/, "wide", "76% 38%"],
        [/ecarte unilateral.*poulie basse/, "vertical", "72% 44%"],
        [/elevations? laterales?.*halteres/, "wide", "72% 40%"],
        [/hack squat/, "lower", "72% 48%"],
        [/developpe epaule.*assis.*haltere/, "machine", "75% 39%"],
      ];
      let position = null;
      for (const [rx, f, pos] of overrides) {
        if (rx.test(name)) {
          family = f;
          position = pos;
          break;
        }
      }
      const defaults = {
        machine: "76% 42%",
        vertical: "73% 43%",
        wide: "75% 40%",
        lower: "72% 48%",
      };
      const len = raw.length;
      const titleClass =
        len > 48
          ? "perf-title-very-long"
          : len > 31
            ? "perf-title-long"
            : "perf-title-normal";
      return { family, position: position || defaults[family], titleClass };
    }

    function performanceLineChart(nums, title) {
      const repLines = nums.map((n) => {
        const parts = String(n.r || "").split("/"),
          lines = [];
        for (let i = 0; i < parts.length; i += 4)
          lines.push(parts.slice(i, i + 4).join("/"));
        return lines;
      });
      const labelRows = Math.max(1, ...repLines.map((x) => x.length));
      const W = Math.max(320, 96 + (nums.length - 1) * 92),
        H = 205 + (labelRows - 1) * 12,
        left = 46,
        right = W - 46,
        top = 34,
        bottom = 155;
      const values = nums.map((n) => n.y),
        min = values.length ? Math.min(...values) : 0,
        max = values.length ? Math.max(...values) : 0;
      // The curve is an index starting at 100. A minimum 30-point span prevents
      // a small repetition gain from filling the chart's entire vertical range.
      const span = Math.max(30, (max - min) * 1.5),
        mid = (min + max) / 2,
        low = mid - span / 2;
      const pts = nums.map((n, i) => ({
        n,
        x:
          nums.length === 1
            ? W / 2
            : left + (i * (right - left)) / (nums.length - 1),
        y: bottom - ((n.y - low) / span) * (bottom - top),
        lines: repLines[i],
      }));
      return `<svg class="performance-chart-svg" style="min-width:${W}px" viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(title)}"><g class="chart-grid">${[0, 1, 2, 3].map((i) => `<line x1="${left}" y1="${top + (i * (bottom - top)) / 3}" x2="${right}" y2="${top + (i * (bottom - top)) / 3}"/>`).join("")}</g><polyline class="chart-line" points="${pts.map((p) => `${p.x},${p.y}`).join(" ")}"/>${pts.map((p) => `<g><title>${esc(formatDate(p.n.x))} : ${esc(p.n.labelText ?? p.n.label ?? p.n.y)}${p.n.r ? ", " + esc(p.n.r) : ""}</title><circle class="chart-point" cx="${p.x}" cy="${p.y}" r="4"/><text class="chart-label" x="${p.x}" y="${p.y - 12}" text-anchor="middle">${esc(p.n.labelText ?? p.n.label ?? p.n.y)}</text>${p.lines.map((line, i) => (line ? `<text class="chart-rep-label" x="${p.x}" y="${p.y + 19 + i * 12}" text-anchor="middle">${esc(line)}</text>` : "")).join("")}<text class="chart-date-label" x="${p.x}" y="${H - 10}" text-anchor="middle">${esc(formatDate(p.n.x).slice(0, 5))}</text></g>`).join("")}</svg>`;
    }

    function historyVolumeBars(items, mode) {
      const vals = items.map((x) => x[mode] || 0),
        max = Math.max(1, ...vals);
      const fmt = (v) => (mode === "duration" ? formatMinutes(v) : String(v));
      return `<div class="history-volume-chart">${items
        .map((x, i) => {
          const v = vals[i],
            pct = v ? Math.max(7, Math.round((v / max) * 100)) : 0;
          return `<div class="history-volume-col"><span class="history-volume-value" style="bottom:calc(${pct}% + 4px)">${fmt(v)}</span><i style="height:${pct}%"></i><label>${esc(x.label)}</label></div>`;
        })
        .join("")}</div>`;
    }

    function archiveRows() {
      return data()
        .archive.history.filter((row) => Fit.date(row.date))
        .map((row) => ({
          date: row.date,
          code: row.session,
          archived: true,
          duration: row.duration,
          start: row.start,
          end: row.end,
        }));
    }
    function historyRow(row) {
      const mins = duration(row);
      const title = row.archived
        ? "Séance Fitness archivée"
        : row.freeName || label(row.code);
      if (row.archived)
        return `<div class="history-session-row"><span><b>${title}</b><span>${formatDate(row.date)}</span></span><b>${mins ? formatMinutes(mins) : "Durée non renseignée"}</b></div>`;
      return `<button class="history-session-row" data-do="${esc(set("record", row.sessionId))}"><span><b>${esc(title)}</b><span>${formatDate(row.date)}</span></span><span><b>${mins ? formatMinutes(mins) : "Durée non renseignée"}</b><span>${row.exercises.filter((e) => e.sets.some((s) => s.reps !== null)).length} exercices</span></span><i>›</i></button>`;
    }
    function calendar(rows, visits) {
      const anchor = ui.ca || ui.ha || today(),
        d = parse(anchor),
        y = d.getUTCFullYear(),
        m = d.getUTCMonth() + 1;
      const weekday = ["L", "M", "M", "J", "V", "S", "D"];
      const stats = (day) => {
        const n = rows.filter((h) => h.date === day).length;
        return { n, v: visits.includes(day) };
      };
      const cells = (month, annual) => {
        const first = monthStart(y, month),
          last = monthStart(y, month + 1);
        const offset = (parse(first).getUTCDay() + 6) % 7;
        const blankClass = annual ? "annual-blank" : "calendar-blank";
        let html =
          `<span class="${blankClass}" aria-hidden="true"></span>`.repeat(
            offset,
          );
        for (let day = first; day < last; day = shift(day, 1)) {
          const { n, v } = stats(day),
            number = +day.slice(-2);
          const title = `${number} · ${n} séance(s) Fitness${v ? " · visite Basic-Fit" : ""}`;
          const badge =
            n || v
              ? `<small aria-hidden="true">${n ? (n === 1 ? "✓" : n) : ""}${v ? " •" : ""}</small>`
              : "";
          if (annual)
            html += `<span class="annual-day ${n || v ? "trained" : ""}" aria-label="${title}"><b>${number}</b>${badge}</span>`;
          else
            html += `<button class="training-day ${n || v ? "trained" : ""} ${ui.day === day ? "selected" : ""}" data-do="${set("day", day)}" aria-label="${title}" aria-pressed="${ui.day === day}"><b>${number}</b>${badge}</button>`;
        }
        return html;
      };
      const annual = ui.cal === "year";
      const grid = annual
        ? `<div class="training-annual-grid">${Array.from(
            { length: 12 },
            (_, i) => {
              const month = monthStart(y, i + 1),
                name = parse(month).toLocaleDateString("fr-FR", {
                  month: "long",
                  timeZone: "UTC",
                });
              return `<button class="annual-month" data-calendar-month="${month}" aria-label="${name} ${y}"><span class="annual-month-name">${name}</span><span class="annual-month-grid">
        ${weekday.map((w) => `<span class="annual-weekday">${w}</span>`).join("")}${cells(i + 1, true)}</span></button>`;
            },
          ).join("")}</div>`
        : `<div class="training-calendar-grid">${weekday.map((w) => `<span class="calendar-weekday">${w}</span>`).join("")}${cells(m, false)}</div>
        <div class="calendar-day-details" aria-live="polite">${
          ui.day
            ? `<div class="calendar-detail-heading">Activité du ${formatDate(ui.day)}</div>${visits.includes(ui.day) ? "<p>Visite Basic-Fit</p>" : ""}${
                rows
                  .filter((h) => h.date === ui.day)
                  .map(historyRow)
                  .join("") || "<p>Aucune séance Fitness ce jour.</p>"
              }`
            : "Touchez une date pour consulter son activité."
        }</div>`;
      const prefix = annual ? String(y) : anchor.slice(0, 7);
      return `<section class="card training-calendar"><h2>Calendrier d’entraînement</h2><div class="calendar-stats"><div><span>${annual ? "Cette année" : "Ce mois-ci"}</span><b>${rows.filter((h) => h.date.startsWith(prefix)).length}</b><small>Séances Fitness</small></div><div><span>${annual ? "Cette année" : "Ce mois-ci"}</span><b>${visits.filter((day) => day.startsWith(prefix)).length}</b><small>Visites Basic-Fit</small></div></div>
        ${annual ? '<button type="button" class="calendar-back-to-month" data-do="' + set("cm", "") + '">‹ Retour au mois</button>' : ""}
        <div class="calendar-month-bar ${annual ? "calendar-year-bar" : ""}"><button data-do="${set("cs", -1)}" aria-label="Période précédente du calendrier">‹</button>
        ${annual ? `<h3>${y}</h3>` : `<button type="button" class="calendar-month-title" data-do="${set("cal", "year")}" aria-label="Afficher le calendrier annuel ${y}">${d.toLocaleDateString("fr-FR", { month: "long", year: "numeric", timeZone: "UTC" })}</button>`}
        <button data-do="${set("cs", 1)}" aria-label="Période suivante du calendrier">›</button></div>${grid}</section>`;
    }
    function history(controls, recap) {
      const anchor = ui.ha || today(),
        rows = [...archiveRows(), ...data().logs],
        visits = data().visits;
      const years = [
        ...new Set(
          [...rows.map((h) => h.date), ...visits, today()].map(
            (d) => +d.slice(0, 4),
          ),
        ),
      ].sort((a, b) => a - b);
      const record = data().logs.find((r) => r.sessionId === ui.record);
      if (record)
        return (
          button(set("record", ""), "Retour à l’historique") +
          card(
            `<h2>${esc(record.freeName || label(record.code))}</h2><p>${formatDate(record.date)} · ${duration(record) ? formatMinutes(duration(record)) : "Durée non renseignée"}</p>` +
              record.exercises
                .filter((e) => series(e))
                .map(
                  (e) =>
                    `<div class="history-row"><b>${esc(e.name)}</b><p>${esc(series(e))}</p><small>${esc(bases[e.loadBasis])} · ${e.restSeconds} s${e.conditions ? " · " + esc(e.conditions) : ""}</small></div>`,
                )
                .join("") +
              (record.cardio ? recap(record) : ""),
          )
        );
      const buckets = ranges(ui.hp, anchor, years);
      const selected = rows.filter((h) =>
        buckets.some((r) => inRange(h.date, r)),
      );
      const selectedVisits = visits.filter((d) =>
        buckets.some((r) => inRange(d, r)),
      );
      const days = new Set([...selected.map((h) => h.date), ...selectedVisits]);
      const known = selected.map(duration).filter((n) => n !== null);
      const weeks = new Map();
      for (const dt of days) {
        const week = Fit.monday(dt);
        weeks.set(week, (weeks.get(week) || 0) + 1);
      }
      const minutesByWeek = new Map();
      for (const row of selected)
        if (duration(row) !== null) {
          const week = Fit.monday(row.date);
          minutesByWeek.set(
            week,
            (minutesByWeek.get(week) || 0) + duration(row),
          );
        }
      const firstActivity = [...rows.map((h) => h.date), ...visits].sort()[0];
      const attendanceBuckets =
        ui.hp === "all" && firstActivity
          ? [{ start: firstActivity, end: shift(today(), 1) }]
          : buckets;
      const attendance = attendancePercent(days, attendanceBuckets, today());
      const avg = mean(known);
      const totals = buckets.map((r) => {
        const sessions = selected.filter((h) => inRange(h.date, r));
        return {
          ...r,
          count: sessions.length,
          duration: Fit.sum(sessions.map((h) => duration(h) || 0)),
          visits: selectedVisits.filter((d) => inRange(d, r)).length,
        };
      });
      const y = anchor.slice(0, 4),
        yearDays = new Set(
          [...rows.map((h) => h.date), ...visits].filter((d) =>
            d.startsWith(y),
          ),
        );
      const annualWeeks = new Map();
      for (const day of yearDays) {
        const monday = Fit.monday(day);
        annualWeeks.set(monday, (annualWeeks.get(monday) || 0) + 1);
      }
      const distribution = Array.from(
        { length: 7 },
        (_, i) => [...annualWeeks.values()].filter((n) => n === i + 1).length,
      );
      return (
        tabs(names, "hp", "progress-home-tabs history-home-tabs") +
        periodNav("hs", "ha", ui.hp, anchor) +
        compactStats(
          [
            [selected.length, "Séances Fitness"],
            [selectedVisits.length, "Visites Basic-Fit"],
            [days.size, "Jours d’assiduité"],
            [attendance === null ? "—" : attendance + " %", "Assiduité"],
            [formatMinutes(Fit.sum(known)), "Durée totale connue"],
            [avg === null ? "—" : formatMinutes(avg), "Durée moyenne / séance"],
            [
              formatMinutes(Math.max(0, ...minutesByWeek.values())),
              "Meilleure semaine",
            ],
            [
              [...weeks.values()].filter((n) => n >= 5).length,
              "Semaines avec ≥ 5 jours actifs",
            ],
          ],
          "history-grid",
        ) +
        '<p class="tiny muted">Assiduité : jours actifs distincts, rapportés aux jours civils écoulés de la période. Une séance et une visite le même jour comptent une seule fois.</p>' +
        calendar(rows, visits) +
        card(
          "<h2>Graphique d’activité</h2>" +
            tabs(
              { count: "Séances", visits: "Visites", duration: "Durée" },
              "hm",
              "filter-row",
            ) +
            historyVolumeBars(totals, ui.hm),
        ) +
        card(
          `<h2>Résultats hebdomadaires · ${y}</h2><div class="weekly-results">${distribution.map((n, i) => `<div class="weekly-result"><b>${i + 1}/7</b><span>${n} semaine${n !== 1 ? "s" : ""}</span></div>`).join("")}</div>`,
        ) +
        card(
          "<h2>Séances de la période</h2>" +
            selected
              .slice()
              .sort((a, b) => b.date.localeCompare(a.date))
              .map(historyRow)
              .join(""),
        ) +
        `<div class="panel">${years
          .slice()
          .reverse()
          .map((yr) => {
            const a = Fit.attendance(data(), yr);
            return card(
              `<h3>${yr} · ${a.days} jours</h3>${a.sessions} séances Fitness · ${a.visits} visites Basic-Fit`,
            );
          })
          .join("")}</div>` +
        controls()
      );
    }
    return {
      change,
      progress,
      history,
      groups,
      saveUI: () => ({ ...ui }),
      restoreUI: (state) => Object.assign(ui, state),
      resetRecord: () => {
        ui.record = "";
      },
    };
  }
  return {
    create,
    groupOf,
    ranges,
    comparableSeries,
    duration,
    progressionChange,
    globalProgress,
    attendancePercent,
  };
})();
