"use strict";
window.runFitness = async function ({
  app,
  esc: E,
  header,
  programGCard,
  programCompCard,
  pathUrl,
  localISODate: today,
  backupChecksum,
  validateBackup,
  download,
  preMigrationSnapshot,
  readArchiveSnapshots,
  defaultState,
  appRevision,
}) {
  const store = await cycleStore(),
    engine = FITNESS_ENGINE_2027,
    S = FITNESS_SESSION_2027,
    C = FITNESS_CARDIO_SESSION_2027,
    A = FITNESS_ATHLETIC_2027;
  const $ = (q) => document.querySelector(q),
    all = (q) => [...document.querySelectorAll(q)];
  function blank(archive, archives = [], ui = null, scroll = null) {
    return verifyCycle({
      schema: 1,
      calendar: "civil-monday",
      archive,
      archives,
      ui,
      scroll,
      visits: [],
      logs: [],
      checks: [],
      draft: null,
      start: null,
      settings: {},
      strategy: {
        programme: "2027",
        weeks: 12,
        goals: "Hypertrophie · épaules et haut des pectoraux",
        decisions: "Double progression, sans changement automatique de charge",
        watch: "Douleurs, fatigue, récupération",
        reviews: [0, 4, 8, 12],
        version: appRevision,
        next: "Bilan initial puis toutes les quatre semaines",
      },
    });
  }
  let s = await store.read();
  if (!s) {
    const archive =
      JSON.parse(preMigrationSnapshot || "null") || defaultState();
    s = blank(
      archive,
      await readArchiveSnapshots(),
      localStorage.getItem("fitness-ui-v9"),
      sessionStorage.getItem("fitness-tab-scroll-v9"),
    );
    await store.save(s);
  }
  verifyCycle(s);
  if (!s.start && s.calendar !== "civil-monday") {
    s.calendar = "civil-monday";
    await store.save(s);
  }
  let dayShown = today();
  let tab = "today",
    detail = "",
    guide = "",
    error = "",
    publicationError = "",
    receptionError = "",
    voice = false;
  const week = () => Fit.week(s.start, today(), s.calendar);
  const plan = () =>
    engine.plan(Math.max(0, Math.min(12, s.start ? week() : 1)));
  const canStart = (code) =>
    !s.draft &&
    s.start &&
    week() >= 0 &&
    week() <= 12 &&
    (code === "LIBRE" || plan().includes(code));
  const label = (x) =>
    x
      ?.replace(/^LIBRE$/, "Séance libre")
      .replace(/^G(\d)A$/, "G$1.1")
      .replace(/^G(\d)B$/, "G$1.2")
      .replace("FULL MIX ", "FM") || "Repos";
  async function sync(publish = true) {
    if (publish && !error) {
      try {
        // Read the committed state without adopting a newer tab's revision.
        const committed = await store.peek();
        const day = today();
        if (committed)
          Sync.publish(
            committed,
            day,
            Fit.week(committed.start, day, committed.calendar),
          );
        publicationError = "";
      } catch (e) {
        publicationError = e.message;
      }
    }
    try {
      Sync.receive();
      receptionError = "";
    } catch (e) {
      receptionError = e.message;
    }
  }
  void sync();
  window.addEventListener("storage", (e) => {
    if (e.key !== Sync.incoming) return;
    void sync(false);
    if (tab === "progress" && !detail && !s.draft) render();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      void sync();
      tick();
      if (!s.draft && !detail) render();
    }
  });
  function report(e) {
    alert(e.message || e);
  }
  function save(send = false, protect = false) {
    if (error) return;
    return store
      .save(s, protect)
      .then(() => {
        if (send) return sync();
      })
      .catch((e) => {
        error =
          "Écriture impossible. Exportez vos données avant de recharger. " +
          e.message;
        render();
        report(error);
      });
  }
  const btn = (action, title, gold = false) =>
    `<button class="btn ${gold ? "gold" : "ghost"}" data-do="${E(action)}">${E(title)}</button>`;
  const card = (x) => `<div class="card">${x}</div>`;
  const field = (title, key, value = "", type = "number", attrs = "") =>
    `<label class="field">${E(title)}<input type="${type}" data-field="${E(key)}" value="${E(value)}" ${type === "number" ? 'inputmode="decimal" min="0" step="any"' : ""} ${attrs}></label>`;
  const grid = (x) => `<div class="param-grid">${x}</div>`;
  const select = (key, values, value) =>
    `<label class="field"><select aria-label="${E(key)}" data-field="${key}">${Object.entries(
      values,
    )
      .map(
        ([v, t]) =>
          `<option value="${E(v)}" ${value === v ? "selected" : ""}>${E(t)}</option>`,
      )
      .join("")}</select></label>`;
  const file = `<label class="btn">Importer JSON<input hidden type="file" id="import" accept=".json,application/json"></label>`;
  const controls = () => {
    const issues = [publicationError, receptionError].filter(Boolean);
    return card(
      btn("export", "Sauvegarder") +
        file +
        btn("rollback", "Annuler la restauration") +
        `<p class="tiny muted">${E(issues.length ? "Synchronisation suspendue · " + issues.join(" · ") : "Données locales · Synchronisation sur la même origine")}</p>`,
    );
  };
  const bases = {
    per_hand: "kg par main",
    total: "kg au total",
    machine: "kg machine",
    bodyweight: "Poids du corps",
  };
  const names = {
    today: "Aujourd’hui",
    program: "Programme",
    progress: "Progression",
    history: "Historique",
  };
  const obs = (h, e) => ({
    ...e,
    programId: "2027",
    exerciseId: e.id,
    sessionId: h.sessionId,
    finishedAt: h.finishedAt,
    date: h.date,
    code: h.code,
  });
  const complete = (e) => e.sets.every((x) => x.reps !== null);
  const observations = () =>
    s.logs.flatMap((h) => h.exercises.map((e) => obs(h, e)));
  const prior = () =>
    observations()
      .filter(complete)
      .sort((a, b) => a.finishedAt - b.finishedAt);
  const badgeText = (a) =>
    [a.badge, a.trend, a.advice]
      .map((k) => words[k])
      .filter(Boolean)
      .join(" · ");
  const series = (e) =>
    e.sets
      .filter((x) => x.reps !== null)
      .map((x) => x.reps + (x.load ? " × " + x.load + " kg" : " reps"))
      .join(" / ");
  const words = {
    progression_reps: "Progression en répétitions",
    progression_charge: "Progression en charge",
    en_retrait: "En retrait",
    maintien: "Maintien",
    mixte: "Mixte",
    charge_hors_cible: "Charge augmentée, objectif non atteint",
    reference_initiale: "Référence initiale",
    progression_reguliere: "Progression régulière",
    stagnation: "Stagnation",
    regression_persistante: "Régression persistante",
    variable: "Variable",
    analyser_recuperation: "Analyser fatigue et récupération",
    observer: "Observer cette baisse",
    envisager_augmentation: "Envisager une hausse de charge",
    maintenir: "Maintenir",
    analyser_stagnation: "Examiner la stagnation",
    recuperation_a_examiner:
      "Récupération signalée difficile : examiner avant de modifier la charge",
    nutrition_a_examiner:
      "Examiner les apports et la récupération avant de modifier la charge",
    attendre_recuperation:
      "Hausse possible : attendre une meilleure récupération",
  };
  function progress() {
    const p = prior();
    let nutrition = [];
    try {
      nutrition = Sync.decode(localStorage.getItem(Sync.cache), "sculptex");
    } catch (_) {
      /* unavailable context */
    }
    return (
      btn("check", "Bilan sportif") +
      (!p.length
        ? card("Aucun exercice complet pour le moment.")
        : Array.from(new Map(p.map((x) => [x.id, x])).values())
            .reverse()
            .map((x) => {
              const history = p.filter((y) => y.id === x.id);
              const bySession = [
                ...new Map(history.map((y) => [y.code, y])).values(),
              ];
              const global = FitnessReferences.common(observations(), x);
              return card(`<b>${E(x.name)}</b><p>Dernière réalisation · ${E(series(global || x))}</p>
                <div class="program-prescription">Tous protocoles comparables · ${E(badgeText(FITNESS_PROGRESSION_2027.analyze(x, history, s.checks, nutrition)))}</div>
                <details><summary>Par séance</summary>${bySession
                  .map(
                    (y) =>
                      `<p>${E(label(y.code))} · ${E(series(y))} · ${E(
                        badgeText(
                          FITNESS_PROGRESSION_2027.analyze(
                            y,
                            history.filter((z) => z.code === y.code),
                            s.checks,
                            nutrition,
                          ),
                        ),
                      )}</p>`,
                  )
                  .join("")}</details>`);
            })
            .join(""))
    );
  }
  const metrics = {
    fatigue_1_5: "Fatigue /5",
    sleep_h: "Sommeil (h)",
    soreness_1_5: "Courbatures /5",
    readiness_1_5: "Disponibilité /5",
  };
  function check() {
    const x = s.checks.find((c) => c.date === today());
    return (
      btn("back", "Retour") +
      card(
        "<h3>Bilan du jour</h3>Récupération sportive." +
          grid(
            Object.entries(metrics)
              .map(([k, t]) => field(t, k, x?.recovery[k]))
              .join(""),
          ) +
          field("Sensations et objectifs", "notes", x?.notes, "text") +
          btn("saveCheck", "Enregistrer", true),
      ) +
      s.checks
        .slice()
        .reverse()
        .map((c) =>
          card(
            E(
              c.date +
                " · " +
                Object.entries(c.recovery)
                  .map(([k, v]) => metrics[k] + " " + v)
                  .join(" · ") +
                " " +
                c.notes,
            ),
          ),
        )
        .join("")
    );
  }
  function historyView() {
    const years = new Set(
      [
        today(),
        ...s.visits,
        ...s.archive.history.map((x) => x.date),
        ...s.logs.map((x) => x.date),
      ].map((d) => d.slice(0, 4)),
    );
    return (
      [...years]
        .sort()
        .reverse()
        .map((y) => {
          const a = Fit.attendance(s, y);
          return card(
            `<h3>${y} · ${a.days} jours</h3>${a.sessions} séances Fitness · ${a.visits} visites Basic-Fit`,
          );
        })
        .join("") +
      controls() +
      s.logs
        .slice()
        .reverse()
        .map((h) =>
          card(
            `<details><summary>${E(h.date)} · ${E(label(h.code))} · ${Math.round((h.finishedAt - h.startedAt) / 60000)} min</summary>${h.exercises
              .filter((e) => series(e))
              .map((e) => `<p>${E(e.name)} · ${E(series(e))}</p>`)
              .join("")}${h.cardio ? recap(h) : ""}</details>`,
          ),
        )
        .join("")
    );
  }
  function program() {
    const p = plan();
    return `<div class="program-home"><h2 class="section-title">Cycle principal G</h2><div class="program-grid">${[
      1, 2, 3,
    ]
      .map((n) =>
        programGCard(n)
          .replace(n === 3 ? "<br>Abdos" : "__", "")
          .replace(
            /<span class="variant-row">.*?<\/span>/,
            `<span class="variant-row">${["A", "B"].map((l, i) => `<button data-do="detail:G${n}${l}">.${i + 1}</button>`).join("")}</span>`,
          ),
      )
      .join(
        "",
      )}</div><h2 class="section-title">Séances complémentaires</h2><div class="complement-grid">${programCompCard("ATHLÉTIQUE", ["A", "B", "C", "D"], p[3].at(-1))}${programCompCard("FULL MIX", ["1", "2"], "1")}</div></div>`;
  }
  const thumb = (id) => {
    for (const [code, list] of Object.entries(FITNESS_DATA.sessions)) {
      const n = list.findIndex((e) => e.id === id) + 1,
        path = FITNESS_THUMBNAILS[code + "|" + n];
      if (n && path) {
        const sheet = FITNESS_OCCURRENCE_SHEETS[code + "|" + n];
        return `<div class="thumb" ${sheet ? 'data-do="sheet:' + E(sheet) + '"' : ""}><img class="official-thumb" src="${E(pathUrl(path))}" alt=""></div>`;
      }
    }
    return "";
  };
  function exercise(e, i, active) {
    const common = FitnessReferences.common(observations(), e);
    const ref = FitnessReferences.historical(
      s.archive,
      e,
      engine.catalog[e.id],
    );
    const note = common
      ? "Dernière réalisation (" +
        label(common.code) +
        ") · " +
        series(common) +
        (common.suggestion
          ? " · Charge suggérée " + common.suggestion + " kg"
          : "")
      : ref.level === "poids_du_corps"
        ? "Poids du corps"
        : ref.kg
          ? (ref.level === "fiable"
              ? "Charge historique"
              : "Charge historique indicative") +
            " · " +
            ref.kg +
            " kg" +
            (ref.date ? " · " + ref.date : " · " + ref.source)
          : "À calibrer";
    const title = `<div class="session-row">${thumb(e.id)}<div class="session-copy"><div class="ex-name">${i + 1}. ${E(e.name)}</div><div class="program-prescription">${e.sets.length} × ${E(e.target)} ${e.perSide ? "/ côté" : ""} · ${e.restSeconds} s</div><div class="ex-sub">${E(e.note)} ${E(note)}</div></div></div>`;
    if (!active) return title;
    return card(
      title +
        grid(
          select("basis:" + i, bases, e.loadBasis) +
            field("Repos (s)", "rest:" + i, e.restSeconds),
        ) +
        field("Conditions / matériel", "cond:" + i, e.conditions, "text") +
        e.sets
          .map(
            (x, j) =>
              grid(
                field(
                  "Série " + (j + 1) + " · reps",
                  "rep:" + i + ":" + j,
                  x.input?.rep ?? x.reps,
                ) +
                  (e.loadBasis === "bodyweight"
                    ? ""
                    : field(
                        bases[e.loadBasis],
                        "kg:" + i + ":" + j,
                        x.input?.kg ?? x.load,
                      )),
              ) +
              btn(
                "set:" + i + ":" + j,
                x.reps ? "Modifier" : "Valider la série",
                !x.reps,
              ) +
              btn("clear:" + i + ":" + j, "Effacer"),
          )
          .join(""),
    );
  }
  function home() {
    const attendance = Fit.weeklyAttendance(s, today());
    return (
      card(
        `<h3>Assiduité · ${attendance.days}/7 jours</h3>${attendance.sessions} séances Fitness · ${attendance.visits} visites Basic-Fit`,
      ) + scheduleView()
    );
  }
  function scheduleView() {
    if (!s.start)
      return (
        card(
          "<h2>Fitness 2027</h2><p>" +
            s.archive.history.length +
            " séances archivées · " +
            s.visits.length +
            " visites importées</p><p>Le cycle de 12 semaines commence le lundi de votre choix. Importez votre sauvegarde et vos visites avant d’activer le programme.</p>" +
            (Fit.isMonday(today())
              ? btn("start", "Activer le programme 2027", true)
              : "<p>Activation possible le lundi.</p>"),
        ) + controls()
      );
    if (week() < 0) return card("Vérifiez la date du téléphone.");
    if (week() > 12)
      return card("Cycle terminé · " + btn("check", "Bilan final"));
    const day = (new Date().getDay() + 6) % 7,
      code = plan()[day];
    return (
      ([0, 1, 5, 9].includes(week())
        ? card(
            btn(
              "check",
              week() <= 1
                ? "Bilan initial"
                : "Bilan à " + (week() - 1) + " semaines",
            ),
          )
        : "") +
      card(
        `<h2>${label(code)}</h2>${code ? btn("detail:" + code, "Voir la séance", true) : "Récupération"}`,
      ) +
      card(
        plan()
          .map(
            (c, i) =>
              `<p>${["Lundi", "Mardi", "Mercredi", "Jeudi", "Vendredi", "Samedi", "Dimanche"][i]} · ${c ? btn("detail:" + c, label(c) + (s.logs.some((h) => h.week === week() && h.code === c) ? " ✓" : "")) : "Repos"}</p>`,
          )
          .join(""),
      ) +
      btn("check", "Bilan sportif") +
      btn("free", "Séance libre")
    );
  }

  const levels = Object.fromEntries(A.difficulty.map((x) => [x, x]));
  const fmt = (x) =>
    Object.entries(x)
      .map(
        ([k, v]) =>
          ({
            machine: "",
            seconds: "Durée (s)",
            speed: "km/h",
            incline: "Pente %",
            resistance: "Résistance",
            level: "Niveau",
          })[k] +
          " " +
          (Array.isArray(v) ? v.join("–") : (v ?? "à confirmer")),
      )
      .join(" · ");
  function preview(code) {
    const draft = engine.createDraft(code);
    const begin = canStart(code) ? btn("begin:" + code, "Commencer", true) : "";
    return (
      btn("back", "Retour") +
      card(`<h2>${label(code)}</h2>${begin}`) +
      (draft
        ? draft.exercises.map((e, i) => exercise(e, i, false)).join("")
        : A.get(code.at(-1))
            .map((b, i) =>
              card(
                `<details><summary>Bloc ${i + 1} · ${Fit.sum(b.map((x) => x.seconds)) / 60} min</summary>${b.map((x) => "<p>" + E(fmt(x)) + "</p>").join("")}</details>`,
              ),
            )
            .join("") + card("Circuit " + code.at(-1) + " · Mobilité"))
    );
  }
  const time = (n) => Math.floor(n / 60) + " min " + Math.floor(n % 60) + " s";
  function summary(g) {
    return (
      Math.floor(g.index / g.steps.length) +
      " tours + " +
      (g.index % g.steps.length) +
      " exercices · " +
      time(g.elapsed)
    );
  }
  function recap(h) {
    return (
      h.cardio.results
        .map(
          (x) =>
            `<p>Bloc ${x.block + 1} · ${E(x.skipped ? "Non réalisé" : x.difficulty)} ${x.distanceKm != null ? E(x.distanceKm) + " km" : ""} ${x.actualSeconds != null ? E(time(x.actualSeconds)) : ""}</p>`,
        )
        .join("") +
      Object.entries(h.guides)
        .map(([k, g]) => {
          const prev = s.logs
            .slice()
            .reverse()
            .find(
              (p) =>
                p.startedAt < h.startedAt &&
                p.guides?.[k]?.rest === g.rest &&
                JSON.stringify(p.guides[k].steps) === JSON.stringify(g.steps),
            );
          return `<p>${k === "M" ? "Mobilité" : "Circuit " + E(k)} · ${summary(g)}${prev ? " · Précédent " + summary(prev.guides[k]) : ""}</p>`;
        })
        .join("")
    );
  }
  function athletic(h) {
    const d = h.cardio,
      x = C.current(d);
    return (
      card(recap(h)) +
      (x
        ? card(
            `<h3>Bloc ${d.block + 1} · Étape ${d.step + 1}</h3><p>${E(fmt(x))}</p>` +
              (d.awaiting
                ? select(
                    "difficulty",
                    { "": "Choisir le ressenti", ...levels },
                    "",
                  ) +
                  grid(
                    field("Distance (km)", "distance") +
                      field("Durée réelle (s)", "duration"),
                  ) +
                  btn("result", "Enregistrer le ressenti", true)
                : `<h2 id="timer"></h2>` +
                  (d.runningSince === null && !d.elapsed
                    ? grid(
                        Object.keys(x)
                          .filter((k) => k !== "machine")
                          .map((k) =>
                            field(
                              {
                                speed: "Vitesse",
                                seconds: "Durée (s)",
                                incline: "Pente",
                                level: "Niveau",
                                resistance: "Résistance",
                              }[k],
                              "param:" + k,
                              Array.isArray(x[k]) ? "" : x[k],
                            ),
                          )
                          .join(""),
                      )
                    : "") +
                  btn(
                    "run",
                    d.runningSince === null ? "Démarrer / reprendre" : "Pause",
                    true,
                  )) +
              btn("skip", "Non réalisé"),
          )
        : "") +
      card(
        btn("guide:" + d.code, "Circuit " + d.code) +
          btn("guide:M", "Mobilité") +
          select(
            "global",
            { "": "Ressenti global facultatif", ...levels },
            h.global || "",
          ),
      )
    );
  }
  const elapsed = (g) =>
    g.elapsed + (g.since ? Math.max(0, (Date.now() - g.since) / 1000) : 0);
  const current = (g) =>
    g.resting
      ? { name: "Repos", n: g.rest, seconds: true }
      : g.steps[g.index % g.steps.length];
  function player(g) {
    const x = current(g);
    const asset = {
      Crunch: "G1B-01",
      "Crunch inversé": "G1B-06",
      "Talons total": "G1B-05",
      "Relevé jambes sol": "G1B-03",
      "Planche frontale": "G1B-04",
      "Latérale droite": "G1B-07",
      "Latérale gauche": "G1B-07",
      "V-ups": "FM2-01",
      "Russian Twists contrôlés total": "FM2-05",
    };
    const image =
      Object.hasOwn(asset, x.name) && !g.done
        ? '<img width="100%" alt="" src="./assets/guide/' +
          asset[x.name] +
          '.jpg">'
        : "";
    return (
      card(
        image +
          `<h2>${E(x.name)}</h2><p>${x.n} ${x.seconds ? "secondes" : "répétitions"} · Amplitude confortable</p><h3 id="timer"></h3><p>${summary(g)}</p>` +
          (g.done
            ? "Terminé"
            : btn("play", g.since ? "Pause" : "Lecture", true) +
              btn("next", "Suivant") +
              btn("voice", voice ? "Couper la voix" : "Activer la voix")) +
          btn("endGuide", "Fin et récapitulatif"),
      ) +
      (!g.index && !g.since && !g.elapsed
        ? card(
            "<details><summary>Paramètres</summary>" +
              grid(
                (guide !== "M"
                  ? field("Repos entre tours (s)", "pause", g.rest)
                  : "") +
                  g.steps
                    .map((x, i) =>
                      field(
                        x.name + (x.seconds ? " (s)" : ""),
                        "step:" + i,
                        x.n,
                      ),
                    )
                    .join(""),
              ) +
              "</details>",
          )
        : "")
    );
  }
  function speak(t) {
    if (voice && window.speechSynthesis) {
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(t);
      u.lang = "fr-FR";
      speechSynthesis.speak(u);
    }
  }
  function pause(g) {
    g.elapsed = elapsed(g);
    g.since = null;
  }
  function advance(g) {
    if (g.resting) g.resting = false;
    else if (++g.index % g.steps.length === 0) {
      if (guide === "M") {
        pause(g);
        g.done = true;
      } else g.resting = g.rest > 0;
    }
    g.mark = elapsed(g);
    speak(g.done ? "Terminé" : current(g).name);
    save();
    render();
  }
  let previous;
  function tick() {
    if (dayShown !== today()) {
      dayShown = today();
      void sync();
      if (!s.draft && !detail) render();
    }
    const h = s.draft,
      d = h?.cardio,
      t = $("#timer");
    if (!h) return;
    if (d?.runningSince != null) {
      const x = C.current(d);
      C.tick(d, Date.now());
      if (x !== C.current(d) || d.awaiting) {
        save();
        render();
        return;
      }
      if (t) t.textContent = time(Math.ceil(x.seconds - d.elapsed));
    }
    if (!t) return;
    if (guide) {
      const g = h.guides[guide],
        x = current(g),
        n = elapsed(g),
        left = Math.ceil(x.n - n + g.mark);
      t.textContent =
        time(n) +
        (x.seconds && !g.done ? " · " + Math.max(0, left) + " s" : "") +
        (n >= 1200 && guide !== "M" ? " · 20 min atteintes" : "");
      if (!g.since) return;
      if (n >= 1200 && !g.notified && guide !== "M") {
        g.notified = true;
        speak("Vingt minutes, continuez à votre rythme");
        navigator.vibrate?.(200);
      }
      if (x.seconds && left <= 0) advance(g);
      else if (x.seconds && left <= 3 && previous !== left) {
        previous = left;
        speak(String(left));
      }
    } else if (!d)
      t.textContent = S.remaining(h) ? "Repos · " + S.remaining(h) + " s" : "";
    else if (d.runningSince === null && C.current(d))
      t.textContent = time(C.current(d).seconds - d.elapsed);
  }
  function render() {
    const h = s.draft;
    const active = tab === "today" && h;
    const body =
      detail === "free"
        ? chooseFree()
        : detail === "check"
          ? check()
          : detail
            ? preview(detail)
            : active
              ? guide
                ? player(h.guides[guide])
                : card(
                    "<h2>" +
                      label(h.code) +
                      "</h2>" +
                      (h.cardio ? "" : '<b id="timer"></b>'),
                  ) +
                  (h.cardio
                    ? athletic(h)
                    : h.exercises
                        .map((e, i) => exercise(e, i, true))
                        .join("")) +
                  card(
                    (h.code === "LIBRE" ? chooseFree(true) : "") +
                      btn("finish", "Terminer la séance", true) +
                      btn("cancel", "Annuler la séance"),
                  )
              : tab === "today"
                ? home()
                : tab === "program"
                  ? program()
                  : tab === "progress"
                    ? progress()
                    : historyView();
    app.innerHTML = `<main class="app"><section class="screen ${tab === "program" ? "program-scroll-screen" : ""}">${header(names[tab], s.start && week() > 0 ? "Semaine " + Math.min(week(), 12) + " / 12" : "Programme 2027", "", tab === "program" ? "program-header" : "").replace(/<button class="cycle-chip".*?<\/button>/, "")}${error ? card(E(error) + btn("export", "Exporter")) : ""}${body}</section></main>`;
    all("[data-tab]").forEach((b) =>
      b.classList.toggle("on", b.dataset.tab === tab),
    );
    all("[data-open-comp]").forEach(
      (b) => (b.dataset.do = "detail:" + b.dataset.openComp),
    );
    all("[data-session-card]").forEach(
      (b, i) => (b.dataset.do = "detail:" + (plan()[i] || engine.plan(1)[i])),
    );
    if ($("#import"))
      $("#import").onchange = (e) => restore(e.target.files[0]).catch(report);
  }
  function leave() {
    if (guide) {
      pause(s.draft.guides[guide]);
      guide = "";
      window.speechSynthesis?.cancel();
      save();
    }
    detail = "";
    window.scrollTo(0, 0);
  }
  function value(k) {
    return $('[data-field="' + k + '"]')?.value ?? "";
  }
  function number(k) {
    return value(k) === "" ? null : Number(value(k));
  }
  function integer(n, max = 999) {
    if (!Number.isInteger(n) || n < 1 || n > max)
      throw Error("Valeur entière attendue de 1 à " + max);
    return n;
  }
  function chooseFree(inProgress = false) {
    const excluded = new Set(
      inProgress ? s.draft.exercises.map((e) => e.id) : [],
    );
    const items = Object.values(engine.catalog)
      .filter((e) => !excluded.has(e.id))
      .sort((a, b) => a.name.localeCompare(b.name, "fr"));
    if (!items.length) return "";
    return (
      (inProgress ? "" : btn("back", "Retour")) +
      card(
        "<h3>" +
          (inProgress ? "Ajouter un exercice" : "Séance libre") +
          "</h3>" +
          select(
            "freeExercise",
            Object.fromEntries(items.map((e) => [e.id, e.name])),
          ) +
          btn(
            inProgress ? "addFree" : "begin:LIBRE",
            inProgress ? "Ajouter" : "Commencer",
            true,
          ),
      )
    );
  }
  function start(code) {
    if (!canStart(code)) throw Error("Séance indisponible");
    const k = code.at(-1);
    const h =
      code === "LIBRE"
        ? S.start(code, Date.now(), value("freeExercise"))
        : engine.createDraft(code)
          ? S.start(code)
          : {
              code,
              sessionId: crypto.randomUUID(),
              startedAt: Date.now(),
              exercises: [],
              cardio: C.start(k),
              guides: { [k]: Fit.guide(k), M: Fit.guide("M") },
            };
    for (const e of h.exercises) {
      const params = s.settings[code + ":" + e.id];
      if (params) {
        e.loadBasis = params.loadBasis;
        e.restSeconds = params.restSeconds;
        e.conditions = params.conditions;
      }
    }
    if (h.cardio) {
      const previous = s.logs
        .slice()
        .reverse()
        .find((x) => x.code === code);
      if (previous) h.cardio.blocks = structuredClone(previous.cardio.blocks);
      if (k === "A") h.cardio.blocks[2][14].speed ??= 6.5;
      for (const [key, g] of Object.entries(h.guides)) {
        const priorGuide = s.logs
          .slice()
          .reverse()
          .find((x) => x.guides?.[key])?.guides[key];
        if (priorGuide) {
          g.steps = structuredClone(priorGuide.steps);
          g.rest = priorGuide.rest;
        }
      }
    }
    s.draft = { ...h, date: today(), week: week() };
    tab = "today";
    leave();
  }
  function finish() {
    const h = structuredClone(s.draft);
    if (h.exercises.some((e) => e.sets.some((x) => x.input)))
      throw Error("Validez les séries en cours avant de terminer.");
    if (!hasWork(h)) throw Error("Aucun exercice enregistré");
    if (!confirm("Terminer en conservant uniquement le travail réalisé ?"))
      return;
    if (!h.cardio) {
      h.exercises.forEach((e, i) =>
        e.sets.forEach((x, j) => {
          if (x.reps === null) S.skip(h, i, j);
        }),
      );
      S.finish(h);
    } else {
      C.pause(h.cardio, Date.now());
      Object.values(h.guides).forEach(pause);
      h.finishedAt = Date.now();
    }
    verifyCycle({ ...s, draft: null, logs: s.logs.concat(h) });
    s.logs.push(h);
    guide = "";
    s.draft = null;
    leave();
    tab = "history";
  }
  function saveCheck() {
    const x = {
      date: today(),
      measures: s.checks.find((c) => c.date === today())?.measures || {},
      recovery: {},
      notes: value("notes"),
    };
    for (const k in metrics) {
      const v = number(k);
      if (v === null) continue;
      if (k.endsWith("_5")) integer(v, 5);
      if (v < 0 || v > (k === "sleep_h" ? 24 : 400))
        throw Error("Mesure invalide");
      x.recovery[k] = v;
    }
    s.checks = s.checks.filter((c) => c.date !== x.date).concat(x);
    leave();
    tab = "progress";
  }

  async function replace(next) {
    if (!next.start && next.calendar !== "civil-monday")
      next = { ...next, calendar: "civil-monday" };
    verifyCycle(next);
    if (
      !confirm(
        "Restaurer ces données ? La version actuelle sera conservée pour retour arrière.",
      )
    )
      return;
    await store.save(next, true);
    s = next;
    await sync();
    location.reload();
  }
  async function restore(file) {
    if (!file) return;
    const b = JSON.parse(await file.text(), (k, v) => {
      if (["__proto__", "constructor", "prototype"].includes(k))
        throw Error("Clé interdite");
      return v;
    });
    if (b.format === "fitness-visits") {
      if (!Array.isArray(b.visits)) throw Error("Liste de visites invalide");
      const next = {
        ...s,
        visits: [...new Set([...s.visits, ...b.visits])].sort(),
      };
      verifyCycle(next);
      await store.save(next);
      s = next;
      await sync();
      render();
      return;
    }
    if (b?.format === "fitness-2027") {
      if (b.version !== 1 || !b.data || b.checksum !== backupChecksum(b.data))
        throw Error("Fichier Fitness 2027 incompatible ou endommagé.");
      return replace(b.data);
    }
    validateBackup(b);
    if (b.state.today || b.state.appRev > appRevision || s.start)
      throw Error(
        "Import ancien réservé à une transition sans séance en cours et avant démarrage.",
      );
    const imported = blank(b.state);
    const merged = new Map(s.archive.history.map((h) => [h.id, h]));
    for (const h of imported.archive.history) merged.set(h.id, h);
    const archive =
      merged.size === b.state.history.length
        ? b.state
        : {
            ...b.state,
            history: [...merged.values()].sort((a, b) =>
              a.date.localeCompare(b.date),
            ),
          };
    return replace(
      verifyCycle({
        ...blank(
          archive,
          [
            ...new Set([
              ...s.archives,
              JSON.stringify(s.archive),
              ...(b.archives || []),
            ]),
          ],
          b.ui,
          b.scroll,
        ),
        visits: [...s.visits],
      }),
    );
  }
  function exportFile() {
    const data = JSON.parse(JSON.stringify(s));
    const text = JSON.stringify({
      format: "fitness-2027",
      version: 1,
      data,
      checksum: backupChecksum(data),
    });
    verifyCycle(JSON.parse(text).data);
    download("fitness-2027-" + today() + ".json", text, "application/json");
  }
  async function action(raw) {
    const [a, i, j] = raw.split(":"),
      h = s.draft,
      d = h?.cardio,
      g = h?.guides?.[guide];
    switch (a) {
      case "sheet": {
        const sheet = raw.slice(6);
        if (!Object.values(FITNESS_OCCURRENCE_SHEETS).includes(sheet)) return;
        const dialog = document.createElement("dialog");
        dialog.className = "card";
        dialog.innerHTML =
          btn("close", "Fermer") +
          '<img width="100%" alt="Fiche technique" src="' +
          E(pathUrl(sheet)) +
          '">';
        dialog.onclose = () => dialog.remove();
        app.append(dialog);
        dialog.showModal();
        return;
      }
      case "close":
        $("dialog")?.close();
        return;
      case "back":
        leave();
        render();
        return;
      case "detail":
        leave();
        detail = i;
        render();
        return;
      case "export":
        return exportFile();
      case "rollback":
        return store
          .read("previous")
          .then((x) => {
            if (!x) throw Error("Pas de version précédente");
            return replace(x);
          })
          .catch(report);
      case "free":
        detail = "free";
        render();
        return;
      case "start": {
        const start = today();
        if (s.start || !Fit.isMonday(start)) return;
        if (!confirm("Activer le programme à partir du " + start + " ?"))
          return;
        if (today() !== start)
          throw Error("La date a changé. Vérifiez le jour avant d’activer.");
        s.calendar = "civil-monday";
        s.start = start;
        break;
      }
      case "check":
        detail = "check";
        render();
        return;
      case "saveCheck":
        saveCheck();
        break;
      case "addFree": {
        const id = value("freeExercise");
        if (h.code !== "LIBRE" || h.exercises.some((e) => e.id === id)) return;
        h.exercises.push(engine.freeDraft(id).exercises[0]);
        break;
      }
      case "begin":
        start(i);
        break;
      case "cancel":
        if (confirm("Abandonner ce brouillon ?")) {
          guide = "";
          s.draft = null;
          leave();
        }
        break;
      case "finish":
        finish();
        break;
      case "clear": {
        const x = h.exercises[i].sets[j];
        if (x.reps === null || confirm("Retirer cette série du brouillon ?"))
          h.exercises[i].sets[j] = { reps: null, load: null };
        break;
      }
      case "set": {
        const e = h.exercises[i],
          x = e.sets[j],
          key = i + ":" + j;
        S.record(h, i, j, number("rep:" + key), number("kg:" + key));
        delete x.input;
        break;
      }
      case "run": {
        if (d.runningSince !== null) {
          C.pause(d, Date.now());
          break;
        }
        const x = C.current(d);
        if (!d.elapsed) {
          const values = {};
          for (const k of Object.keys(x))
            if (
              k !== "machine" &&
              k !== "seconds" &&
              number("param:" + k) !== null
            )
              values[k] = number("param:" + k);
          const duration = integer(number("param:seconds"), 7200);
          C.configure(d, d.block, d.step, values);
          x.seconds = duration;
        }
        C.resume(d, Date.now());
        break;
      }
      case "skip":
        if (confirm("Marquer le bloc comme non réalisé ?"))
          C.recordBlock(d, { skipped: true });
        break;
      case "result":
        C.recordBlock(d, {
          difficulty: value("difficulty"),
          distanceKm: number("distance"),
          actualSeconds: number("duration"),
        });
        break;
      case "guide":
        if (d.runningSince !== null) C.pause(d, Date.now());
        guide = i;
        window.scrollTo(0, 0);
        break;
      case "voice":
        voice = !voice;
        if (voice) speak(current(g).name);
        else window.speechSynthesis?.cancel();
        break;
      case "play":
        if (g.since) pause(g);
        else {
          g.since = Date.now();
          speak(current(g).name);
        }
        break;
      case "next":
        return advance(g);
      case "endGuide":
        leave();
        break;
    }
    const publish = ["finish", "start", "saveCheck"].includes(a);
    const checkpoint = [
      "begin",
      "set",
      "clear",
      "cancel",
      "run",
      "play",
      "skip",
      "result",
    ].includes(a);
    if (publish || checkpoint) {
      // Only show a validated control state when the draft write has completed.
      all("button[data-do]").forEach((b) => (b.disabled = true));
      await save(publish);
    } else save();
    render();
    tick();
  }
  document.addEventListener("click", (e) => {
    try {
      const b = e.target.closest("[data-do],[data-tab]");
      if (!b) return;
      if (b.dataset.tab) {
        leave();
        tab = b.dataset.tab;
        render();
        tick();
      } else action(b.dataset.do).catch(report);
    } catch (e) {
      report(e);
    }
  });
  app.addEventListener("change", (ev) => {
    const el = ev.target,
      k = el.dataset.field;
    if (!k || !s.draft) return;
    const [kind, i] = k.split(":"),
      h = s.draft,
      e = h.exercises[i],
      g = h.guides?.[guide];
    try {
      if (kind === "global") h.global = el.value;
      else if (kind === "step") g.steps[i].n = integer(+el.value);
      else if (kind === "pause")
        g.rest = el.value === "0" ? 0 : integer(+el.value, 120);
      else if (["basis", "cond", "rest"].includes(kind)) {
        if (e.sets.some((x) => x.reps !== null))
          throw Error("Conditions verrouillées après la première série.");
        if (kind === "rest") e.restSeconds = integer(+el.value, 120);
        if (kind === "basis") e.loadBasis = el.value;
        if (kind === "cond") e.conditions = el.value;
        s.settings[h.code + ":" + e.id] = {
          restSeconds: e.restSeconds,
          loadBasis: e.loadBasis,
          conditions: e.conditions,
        };
        if (kind === "basis") render();
      } else return;
      save();
    } catch (e) {
      report(e);
      render();
    }
  });
  app.addEventListener("input", (ev) => {
    const el = ev.target,
      [kind, i, j] = (el.dataset.field || "").split(":");
    if (!["kg", "rep"].includes(kind)) return;
    const x = s.draft.exercises[i].sets[j];
    (x.input ??= {})[kind] = el.value;
    save();
  });
  if (
    s.draft?.cardio?.code === "A" &&
    s.draft.cardio.blocks[2][14].speed === null
  ) {
    s.draft.cardio.blocks[2][14].speed = 6.5;
    await save();
  }
  if (s.draft?.guides)
    guide =
      Object.keys(s.draft.guides).find((k) => s.draft.guides[k].since) || "";
  render();
  tick();
  setInterval(tick, 250);
};
