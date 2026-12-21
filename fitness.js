"use strict";
window.runFitness = async function ({
  app,
  esc: E,
  header,
  programGCard,
  programCompCard,
  pathUrl,
  icon,
  groupLabel,
  bindSheetDoubleTapZoom,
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
    voice = localStorage.getItem("fitness-voice-2027") === "on",
    programMode = "sessions",
    libraryGroup = "",
    exerciseOpen = -1,
    freePlanEdit = "",
    dismissed = null;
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
  function sessionGroups(code) {
    if (code === "LIBRE") return "Séance hors-cycle";
    return engine.sessions[code]
      ? [...new Set(engine.sessions[code].map(FitnessInsights.groupOf))].join(
          " / ",
        )
      : groupLabel(code);
  }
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
  const verifiedBackupDate = () =>
    localStorage.getItem("fitness-last-verified-2027") || "";
  const controls = () => {
    const issues = [publicationError, receptionError].filter(Boolean);
    return card(
      btn("export", "Sauvegarder") +
        file +
        btn("rollback", "Annuler la restauration") +
        '<label class="btn">Vérifier une sauvegarde<input id="verify-backup" type="file" accept=".json,application/json" hidden></label>' +
        btn("exportCSV", "Exporter l’historique (CSV)") +
        `<p class="tiny muted">${verifiedBackupDate() ? "Sauvegarde vérifiée le " + E(verifiedBackupDate()) : "Aucun fichier de sauvegarde vérifié sur cet appareil."}</p>` +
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
  function program() {
    const p = plan();
    const tabs = `<div class="tabs program-tabs program-tabs-under" aria-label="Rubriques du programme">
      ${[
        ["sessions", "Séances", "dumbbell"],
        ["groups", "Groupes", "list"],
        ["manage", "Paramètres", "settings"],
      ]
        .map(
          ([key, title, ic]) =>
            `<button data-do="programMode:${key}" aria-pressed="${programMode === key}" class="${programMode === key ? "on" : ""}">${icon(ic)}<span>${title}</span></button>`,
        )
        .join("")}</div>`;
    if (programMode === "groups") return tabs + library();
    if (programMode === "manage")
      return (
        tabs +
        '<h2 class="section-title">Paramètres</h2>' +
        controls() +
        card(
          "<h3>Programme 2027</h3><p>Cycle de 12 semaines · alternance des variantes 1 et 2.</p>" +
            (s.start
              ? `<p>Départ le ${E(s.start)}.</p>`
              : btn("tabToday", "Choisir le lundi de départ")) +
            btn("check", "Bilan sportif") +
            (s.start ? btn("free", "Séance libre") : "") +
            btn(
              "voice",
              voice
                ? "Désactiver les instructions vocales"
                : "Activer les instructions vocales",
            ),
        ) +
        freePlans()
      );
    return (
      tabs +
      `<div class="program-home"><div class="row-between"><h2 class="section-title">Cycle principal G</h2><span class="tiny muted cycle-order">G1 → G2 → G3 ${icon("rotate")}</span></div>
      <div class="program-grid">${[1, 2, 3]
        .map((n) =>
          programGCard(n)
            .replace(n === 3 ? "<br>Abdos" : "__", "")
            .replace(
              /<span class="variant-row">.*?<\/span>/,
              `<span class="variant-row">${["A", "B"].map((l, i) => `<button class="${p[n - 1] === `G${n}${l}` ? "on" : ""}" data-do="detail:G${n}${l}">.${i + 1}</button>`).join("")}</span>`,
            ),
        )
        .join("")}</div>
      <h2 class="section-title">Séances complémentaires</h2><div class="complement-grid">${programCompCard("ATHLÉTIQUE", ["A", "B", "C", "D"], p[3]?.at(-1) || "A")}${programCompCard("FULL MIX", ["1", "2"], "1")}</div>
      <div class="card cycle-info"><div><span>Semaine actuelle</span><b>${s.start ? Math.max(0, Math.min(12, week())) + " / 12" : "À activer"}</b></div>
      <div><span>Progression du cycle</span><div class="progress-track"><i style="width:${s.start ? Math.min(100, (Math.max(0, week() - 1) * 100) / 12) : 0}%"></i></div></div></div></div>`
    );
  }
  const verifiedMedia = {
    "ex-releve-jambes-suspendu": {
      sheet: "fiches/ABDOS/A/G2A_EX08_Releve de jambes.png",
    },
    "ex-crunch-a-la-poulie-haute-a-genoux": {
      image: "miniatures/FM1/08_crunch_poulie_haute_a_genoux.jpg",
      sheet: "fiches/FM1/FM1_EX08_Crunch a la poulie haute a genoux.png",
    },
  };
  function media(id, code) {
    if (Object.hasOwn(verifiedMedia, id)) return verifiedMedia[id];
    const matches = Object.entries(FITNESS_DATA.sessions).flatMap(
      ([s, list]) => {
        const n = list.findIndex((e) => e.id === id) + 1;
        if (!n) return [];
        const slot = s + "|" + n;
        return [
          {
            code: s,
            image: FITNESS_THUMBNAILS[slot],
            sheet: FITNESS_OCCURRENCE_SHEETS[slot],
          },
        ];
      },
    );
    const exact = matches.find((m) => m.code === code);
    return {
      image: exact?.image || matches.find((m) => m.image)?.image,
      sheet: exact?.sheet || matches.find((m) => m.sheet)?.sheet,
    };
  }
  function thumb(id, clickable = true, code) {
    const { image, sheet } = media(id, code);
    if (!image && (!clickable || !sheet)) return "";
    const img = image
      ? `<img class="official-thumb" src="${E(pathUrl(image))}" loading="lazy" decoding="async" alt="">`
      : `<span class="workout-placeholder" aria-hidden="true">${icon("list")}</span>`;
    return clickable && sheet
      ? `<button class="thumb" data-do="sheet:${E(sheet)}" aria-label="Voir la fiche technique">${img}</button>`
      : `<span class="thumb">${img}</span>`;
  }
  function library() {
    const items = Object.values(engine.catalog).sort((a, b) =>
      a.name.localeCompare(b.name, "fr"),
    );
    const group = (e) => FitnessInsights.groupOf(e);
    if (!libraryGroup)
      return (
        '<h2 class="section-title">Groupes musculaires</h2><div class="group-card-grid">' +
        [...insights.groups, "Autres"]
          .map(
            (
              g,
            ) => `<button class="group-card" data-do="library:${E(g)}"><b>${E(g)}</b>
        <span>${items.filter((e) => group(e) === g).length} exercices</span></button>`,
          )
          .join("") +
        "</div>"
      );
    return `<div class="group-detail-head">${btn("library:", "Retour aux groupes")}<h2 class="section-title">${E(libraryGroup)}</h2></div>
      <section class="library-section"><div class="panel">${
        items
          .filter((e) => group(e) === libraryGroup)
          .map((e) => {
            const codes = Object.keys(engine.sessions).filter((code) =>
              engine.occurrence(code, e.id),
            );
            const first = engine
              .createDraft(codes[0])
              .exercises.find((x) => x.id === e.id);
            return `<details class="library-row"><summary>${thumb(e.id, false)}<span class="library-copy"><b class="ex-name">${E(e.name)}</b>
          <span class="ex-sub">${codes.length} séance(s) · ${first.sets.length} × ${E(first.target)} · ${first.restSeconds} s</span></span></summary>
          <div>${media(e.id).sheet ? btn("sheet:" + media(e.id).sheet, "Fiche technique") : ""}
          ${codes.map((code) => btn("detail:" + code, label(code))).join("")}${btn("performance:" + e.id, "Performances")}</div></details>`;
          })
          .join("") || '<div class="empty">Aucun exercice dans ce groupe.</div>'
      }</div></section>`;
  }
  const insights = FitnessInsights.create({
    esc: E,
    icon,
    pathUrl,
    button: btn,
    card,
    label,
    bases,
    thumb,
    media,
    series,
    badgeText,
    data: () => s,
    progressRows: observations,
    today,
  });
  function exerciseReference(e) {
    const common = FitnessReferences.common(observations(), e);
    if (common)
      return (
        "Dernière réalisation (" +
        label(common.code) +
        ") · " +
        series(common) +
        (common.suggestion
          ? " · Charge suggérée " + common.suggestion + " kg"
          : "")
      );
    const ref = FitnessReferences.historical(
      s.archive,
      e,
      engine.catalog[e.id],
    );
    if (ref.level === "poids_du_corps") return "Poids du corps";
    if (!ref.kg) return "À calibrer";
    return (
      (ref.level === "fiable"
        ? "Charge historique"
        : "Charge historique indicative") +
      " · " +
      ref.kg +
      " kg" +
      (ref.date ? " · " + ref.date : " · " + ref.source)
    );
  }
  function prescription(e) {
    return `${e.sets.length} × ${E(e.target)} ${e.perSide ? "/ côté" : ""} · ${e.restSeconds} s`;
  }
  function exercise(e, i, code) {
    return `<div class="session-row">${thumb(e.id, true, code)}<div class="session-copy">
      <div class="ex-name">${i + 1}. ${E(e.name)}</div><div class="program-prescription">${prescription(e)}</div>
      <div class="ex-sub">${E(e.note)} ${E(exerciseReference(e))}</div></div></div>`;
  }
  function exerciseStatus(e) {
    if (e.sets.every((set) => set.skipped)) return "Non réalisé";
    if (e.sets.some((set) => set.reps === null)) return "";
    const minimum = Number(e.target.split(/[–-]/)[0]);
    return e.sets.every((set) => set.reps >= minimum) ? "Réussi" : "Échoué";
  }
  // Same direct children as the original todayExerciseCard. The original
  // grid arranges thumb, information, chevron and the three status buttons.
  function activeExerciseCard(e, i, code, current) {
    const { image, sheet } = media(e.id, code);
    const status = exerciseStatus(e);
    const performed = series(e);
    const choices = [
      ["Réussi", "check", "exercise:" + i],
      ["Échoué", "x", "exercise:" + i],
      ["Non réalisé", "ban", "skipExercise:" + i],
    ];
    return `<article class="exercise-card ${current === i ? "current" : ""}" data-workout-card="${i}">
      <div class="thumb">${image ? `<img class="official-thumb" src="${E(pathUrl(image))}" loading="lazy" decoding="async" alt="">` : '<span class="workout-placeholder" aria-hidden="true">' + icon("dumbbell") + "</span>"}</div>
      <div class="ex-info"><div class="ex-name"><span class="inline-no">${i + 1}.</span> ${E(e.name)}</div>
        <div class="ex-sub">${E(FitnessInsights.groupOf(e))} · ${prescription(e)}</div>
        <div class="ex-ref">${E(exerciseReference(e))}</div>
        ${performed ? `<div class="tiny gold">Aujourd’hui : ${E(performed)}</div>` : ""}
      </div>
      ${sheet ? `<button class="backlink chev" data-do="sheet:${E(sheet)}" aria-label="Voir la fiche">${icon("chevron")}</button>` : ""}
      <div class="status-actions">${choices
        .map(([text, ic, action]) => {
          const skip = text === "Non réalisé";
          const selected = text === status;
          const caption = skip && selected ? "Rétablir" : text;
          const disabled = skip && e.sets.some((set) => set.reps !== null);
          return `<button class="status-btn ${selected ? "sel" : ""}" data-status="${text}" data-do="${action}"
          aria-label="${skip ? caption : text + " · saisir les séries"}"${skip ? ' aria-pressed="' + selected + '"' : ' aria-haspopup="dialog"'}${disabled ? " disabled" : ""}>
          ${icon(ic)} ${caption}</button>`;
        })
        .join("")}</div></article>`;
  }
  function exerciseEditor(e, i) {
    return `<dialog class="modal workout-editor" aria-labelledby="editor-heading" data-workout-editor="${i}">
      <h3 id="editor-heading">Répétitions réellement réalisées</h3>
      <p>${E(e.name)} · ${prescription(e)}</p>
      <p class="tiny muted">${E(exerciseReference(e))}</p>
      <div class="workout-rest"><b id="editor-timer"></b>${btn("pauseRest", "Pause / reprise du repos")}</div>
      <details class="workout-parameters"><summary>Paramètres de l’exercice</summary>${
        grid(
          select("basis:" + i, bases, e.loadBasis) +
            field("Repos (s)", "rest:" + i, e.restSeconds),
        ) + field("Conditions / matériel", "cond:" + i, e.conditions, "text")
      }</details>
      ${e.sets
        .map(
          (set, j) => `<div class="workout-set">${grid(
            field(
              "Série " + (j + 1) + " · reps",
              "rep:" + i + ":" + j,
              set.input?.rep ?? set.reps,
            ) +
              (e.loadBasis === "bodyweight"
                ? ""
                : field(
                    bases[e.loadBasis],
                    "kg:" + i + ":" + j,
                    set.input?.kg ?? set.load,
                  )),
          )}
        <div class="row-between">${btn("set:" + i + ":" + j, set.reps !== null ? "Modifier" : "Valider la série", set.reps === null)}
        ${btn("clear:" + i + ":" + j, "Effacer")}</div></div>`,
        )
        .join("")}
      <div class="modal-actions">${btn("closeExercise", "Retour à la séance", true)}</div></dialog>`;
  }
  function activeWorkout(h) {
    const current = h.exercises.findIndex((e) => !exerciseStatus(e));
    const status = h.exercises.map(exerciseStatus);
    const timeLabel = (value) => E(value || "--:--") + " " + icon("pencil");
    return `<div class="today-meta today-meta-single workout-meta"><div><div class="meta-label">Heure de début</div>
      <button class="time-edit" data-do="editTimes:start">${timeLabel(h.reportedStart || displayTime(h.startedAt))}</button></div>
      ${
        h.cardio
          ? ""
          : `<div class="workout-timer"><b id="timer" aria-live="polite"></b>
      <button class="btn ghost" data-do="pauseRest" aria-label="Pause ou reprise du repos"${!h.restPaused && h.restUntil <= Date.now() ? " hidden" : ""}>${icon("clock")}</button>
      ${btn("voice", voice ? "Voix activée" : "Activer la voix")}</div>`
      }</div>
      <div>${h.cardio ? athletic(h) : h.exercises.map((e, i) => activeExerciseCard(e, i, h.code, current)).join("")}</div>
      ${h.code === "LIBRE" ? chooseFree(true) : ""}
      <button class="btn session-cancel-bottom" data-do="cancel">${icon("x")} Annuler la séance</button>
      <div class="card finish-card"><div class="finish-head"><div><div class="finish-title">${icon("flag")} Fin de séance</div>
      <div class="tiny muted">Heure de fin</div><button class="time-edit" data-do="editTimes:end">${timeLabel(h.reportedEnd)}</button></div>
      <div class="finish-stat"><span>Durée actuelle</span><b id="workout-duration"></b></div>
      <div><div class="tiny serif gold">Bilan</div><div class="bilan">${[
        ["Réussi", "Réussis"],
        ["Échoué", "Échoués"],
        ["Non réalisé", "Non réalisés"],
      ]
        .map(
          ([key, title]) =>
            `<div><b>${status.filter((x) => x === key).length}</b><span>${title}</span></div>`,
        )
        .join("")}</div></div></div>
      <button class="btn gold block save-session-btn" data-do="finish">${icon("save")} Enregistrer la séance</button></div>`;
  }
  function annualBackupReminder() {
    if (!s.archive.history.length && !s.logs.length && !s.freePlans?.length)
      return "";
    const now = Date.now();
    const snooze = Number(
      localStorage.getItem("fitness-2027-backup-snooze") || 0,
    );
    if (snooze > 0 && now - snooze < 7 * 86400000) return "";
    const last =
      verifiedBackupDate() ||
      localStorage.getItem("fitness-last-verified-export-v2418");
    if (last) {
      const due = new Date(last);
      due.setFullYear(due.getFullYear() + 1);
      if (now < due.getTime()) return "";
    }
    return card(
      "<h3>Sauvegarde annuelle</h3><p>Exportez vos données pour conserver une copie hors de ce téléphone.</p>" +
        btn("export", "Exporter mes données", true) +
        btn("snoozeBackup", "Me le rappeler plus tard"),
    );
  }
  function waitingTodayHeader(date,session="", status=""){
    return `<div class="today-waiting-gym" aria-hidden="true"></div>
      <div class="waiting-copy"><h1>Aujourd’hui</h1><div class="subtitle">${E(date)}</div>
      ${session?`<div class="session-code">${E(label(session))}</div><div class="session-groups">${E(sessionGroups(session))}</div>`:""}</div>
      <button class="cycle-chip waiting-cycle-chip" data-do="tabProgram" aria-label="Réglages du cycle G"><b>Cycle G</b><span>${E(status)}</span></button>`;
  }
  const complementCategories = {
    ath: {name:"Athlétique", matches:(code)=>code?.startsWith("ATHLÉTIQUE")},
    fm: {name:"Full Mix", matches:(code)=>code?.startsWith("FULL MIX")},
  };
  function complementarySelector() {
    return `<section class="today-complement-picker"><h2 class="section-title">Séances complémentaires</h2><div class="today-complement-compact">
      ${Object.entries(complementCategories).map(([key,group])=>{
        const count=plan().filter(group.matches).length;
        return count?`<button type="button" class="today-complement-card" data-do="complement:${key}"><b>${E(group.name)}</b><span>${count} séance${count===1?"":"s"} · Choisir</span>${icon("chevron")}</button>`:"";
      }).join("")}</div></section>`;
  }
  function home() {
    const rawDate=new Date().toLocaleDateString("fr-FR",{weekday:"long",day:"numeric",month:"long",year:"numeric"});
    const date=rawDate.charAt(0).toUpperCase()+rawDate.slice(1);
    const currentWeek=week();
    const available=s.start&&currentWeek>=0&&currentWeek<=12;
    const planned=available?plan():[];
    const code=planned[(new Date().getDay()+6)%7];
    const main=planned.filter((item)=>item?.startsWith("G"));
    const completed=new Set(s.logs.filter((log)=>log.week===currentWeek).map((log)=>log.code));
    const showComplements=!!code&&main.length>0&&main.every((item)=>completed.has(item));
    const title=s.start?(currentWeek>12?"Cycle terminé":"Semaine "+Math.max(0,currentWeek)):"À activer";
    const hero=waitingTodayHeader(date,showComplements?"":code,title);
    if(showComplements)return hero+complementarySelector();
    let action="", heading="", instructions="";
    if(!s.start) {
      heading="Fitness 2027";
      instructions="Le cycle de 12 semaines commence le lundi de votre choix. Importez votre sauvegarde et vos visites avant d’activer le programme.";
      action=Fit.isMonday(today())?btn("start","Activer le programme 2027",true):"<p>Activation possible le lundi.</p>";
    } else if(currentWeek<0) {
      heading="Cycle à venir";
      instructions="Vérifiez la date du téléphone.";
    } else if(currentWeek>12) {
      heading="Cycle terminé";
      action=btn("check","Bilan final",true);
    } else if(code) {
      const canceled=dismissed?.date===today()&&dismissed.code===code;
      heading=canceled?"Séance annulée":"Prêt à s’entraîner";
      instructions=canceled?label(code)+" reste la prochaine séance prévue. Le cycle n’a pas avancé.":"Ouvrez votre prochaine séance pour commencer.";
      action=btn("detail:"+code,"Ouvrir "+label(code),true);
    } else {
      heading="Repos";
      instructions="Récupération";
    }
    return hero+`<div class="card cancelled-session-card"><div><h2 class="section-title" style="margin:0">${E(heading)}</h2>
      ${instructions?`<div class="small muted">${E(instructions)}</div>`:""}</div>${action}</div>`;
  }
  function homeExtras() {
    const latest=prior().at(-1);
    let status="";
    if(latest) {
      let food=[];
      try {food=Sync.decode(localStorage.getItem(Sync.cache),"sculptex");} catch (_) {}
      status=badgeText(FITNESS_PROGRESSION_2027.analyze(latest,prior(),s.checks,food));
    }
    const attendance=Fit.weeklyAttendance(s,today());
    return `<aside aria-label="Suivi du programme">
      ${card(`<h3>Assiduité · ${attendance.days}/7 jours</h3>${attendance.sessions} séances Fitness · ${attendance.visits} visites Basic-Fit`)}
      ${scheduleView()}${annualBackupReminder()}
      ${status?card(`<h3>Dernier badge</h3><p>${E(latest.name)} · ${E(status)}</p>`):""}
      <div class="today-complement-compact">${[["tabProgram","Programme"],["tabProgress","Progression"],["tabHistory","Historique"]]
        .map(([a,t])=>`<button class="today-complement-card" data-do="${a}"><b>${t}</b>${icon("chevron")}</button>`).join("")}</div></aside>`;
  }
  function scheduleView() {
    if(!s.start)return card(`<p>${s.archive.history.length} séances archivées · ${s.visits.length} visites importées</p>`)+controls();
    if(week()<0||week()>12)return "";
    return ([0,1,5,9].includes(week())?card(btn("check",week()<=1?"Bilan initial":"Bilan à "+(week()-1)+" semaines")):"")+
      complementarySelector()+
      card(plan().map((c,i)=>`<p>${["Lundi","Mardi","Mercredi","Jeudi","Vendredi","Samedi","Dimanche"][i]} · ${c?btn("detail:"+c,label(c)+(s.logs.some((h)=>h.week===week()&&h.code===c)?" ✓":"")):"Repos"}</p>`).join(""))+
      btn("check","Bilan sportif")+btn("free","Séance libre");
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
        ? draft.exercises.map((e, i) => exercise(e, i, code)).join("")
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
  let previous, spokenRestEnd;
  function tick() {
    if (dayShown !== today()) {
      dayShown = today();
      void sync();
      if (!s.draft && !detail) render();
    }
    const h = s.draft,
      d = h?.cardio,
      t = $("#timer");
    const duration = $("#workout-duration");
    if (duration && h)
      duration.textContent = time(
        Math.floor((Date.now() - h.startedAt) / 1000),
      );
    if (!h) return;
    if (d?.runningSince != null) {
      const x = C.current(d);
      C.tick(d, Date.now());
      if (x !== C.current(d) || d.awaiting) {
        const next = C.current(d);
        speak(
          d.awaiting
            ? "Bloc terminé, renseignez le ressenti"
            : next
              ? fmt(next)
              : "Séance athlétique terminée",
        );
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
    } else if (!d) {
      const remaining = S.remaining(h);
      if (h.restUntil && !remaining && h.restUntil !== spokenRestEnd) {
        spokenRestEnd = h.restUntil;
        speak("Récupération terminée");
      }
      const restText = h.restPaused
        ? "Repos en pause · " + Math.ceil(h.restPaused / 1000) + " s"
        : remaining
          ? "Repos · " + remaining + " s"
          : "";
      t.textContent = restText;
      const pauseButton = $(".workout-timer [data-do='pauseRest']");
      if (pauseButton) pauseButton.hidden = !restText;
      const editorTimer = $("#editor-timer");
      if (editorTimer) editorTimer.textContent = restText;
    } else if (d.runningSince === null && C.current(d))
      t.textContent = time(C.current(d).seconds - d.elapsed);
  }
  function render() {
    const h = s.draft;
    const active = tab === "today" && h;
    const previousEditor = $("dialog[data-workout-editor]");
    const editorScroll = previousEditor?.scrollTop || 0;
    const activeEditor =
      active && !guide && !detail && h.exercises[exerciseOpen];
    const waiting = tab === "today" && !h && !detail;
    const programHome =
      tab === "program" && !detail && programMode === "sessions";
    const performanceDetail = tab === "progress" && Boolean(insights.saveUI().pd);
    const screenClass = waiting
      ? "today-waiting-screen"
      : active
        ? "today-screen"
        : programHome
          ? "program-home-screen"
          : tab === "program"
            ? "program-scroll-screen"
            : tab === "history"
              ? "history-screen"
              : performanceDetail
                ? "progress-detail-screen"
                : "progress-screen";
    let headerMarkup = waiting || performanceDetail
      ? ""
      : header(
          names[tab],
          active
            ? new Date().toLocaleDateString("fr-FR", {
                weekday: "long",
                day: "numeric",
                month: "long",
                year: "numeric",
              })
            : tab === "program"
              ? "Organisation des Séances"
              : tab === "history"
                ? "Suivi du parcours"
                : tab === "progress"
                  ? "Suivi des performances"
                  : s.start && week() > 0
                    ? "Semaine " + Math.min(week(), 12) + " / 12"
                    : "Programme 2027",
          active
            ? `<div class="session-code">${E(h.freeName || label(h.code))}</div><div class="session-groups">${E(sessionGroups(h.code))}</div>`
            : "",
          active
            ? "tall " +
                (h.code.startsWith("G1")
                  ? "session-hero-g1"
                  : h.code.startsWith("G2")
                    ? "session-hero-g2"
                    : "")
            : tab === "program"
              ? "program-header"
              : "compact",
        );
    headerMarkup = headerMarkup.replace(
      /<button class="cycle-chip".*?<\/button>/,
      "",
    );
    const body =
      detail === "freePlan"
        ? freePlanEditor()
        : detail === "free"
          ? chooseFree()
          : detail === "check"
            ? check()
            : detail
              ? preview(detail)
              : active
                ? guide
                  ? player(h.guides[guide])
                  : activeWorkout(h)
                : tab === "today"
                  ? home()
                  : tab === "program"
                    ? program()
                    : tab === "progress"
                      ? insights.progress()
                      : insights.history(controls, recap);
    document.body.classList.toggle("lock-program-home", programHome);
    app.innerHTML = `<main class="app ${programHome ? "app-program-home" : waiting ? "app-today-waiting" : ""}"><section class="screen ${screenClass}">${headerMarkup}${error ? card(E(error) + btn("export", "Exporter")) : ""}${body}</section>${waiting?homeExtras():""}</main>`;
    if (activeEditor) {
      app.insertAdjacentHTML(
        "beforeend",
        exerciseEditor(activeEditor, exerciseOpen),
      );
      const dialog = $("dialog[data-workout-editor]");
      dialog.addEventListener("cancel", (event) => {
        event.preventDefault();
        closeExercise();
      });
      dialog.showModal();
      if (
        previousEditor?.dataset.workoutEditor === dialog.dataset.workoutEditor
      )
        dialog.scrollTop = editorScroll;
    }
    all("[data-tab]").forEach((b) =>
      b.classList.toggle("on", b.dataset.tab === tab),
    );
    all("[data-open-comp]").forEach(
      (b) => (b.dataset.do = "detail:" + b.dataset.openComp),
    );
    all("[data-session-card]").forEach(
      (b, i) => (b.dataset.do = "detail:" + (plan()[i] || engine.plan(1)[i])),
    );
    if ($("#verify-backup")) $("#verify-backup").onchange = fileCheck;
    if ($("#import"))
      $("#import").onchange = (e) => restore(e.target.files[0]).catch(report);
  }
  function closeExercise() {
    const index = exerciseOpen;
    exerciseOpen = -1;
    render();
    tick();
    $(`[data-workout-card="${index}"] button[data-do^="exercise:"]`)?.focus({
      preventScroll: true,
    });
  }
  function leave() {
    exerciseOpen = -1;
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
  function freePlans() {
    return (
      '<h2 class="section-title">Séances éphémères</h2>' +
      card(
        btn("editPlan:new", "Ajouter une séance éphémère", true) +
          (s.freePlans || [])
            .map(
              (
                p,
              ) => `<div class="ephemeral-row"><div><b>${E(p.name)}</b><span>${p.ids.length} exercice(s)</span></div>
        <div class="ephemeral-actions">${canStart("LIBRE") ? btn("openPlan:" + p.id, "Démarrer") : ""}
        ${btn("editPlan:" + p.id, "Modifier")}${btn("deletePlan:" + p.id, "Supprimer")}</div></div>`,
            )
            .join(""),
      )
    );
  }
  function freePlanEditor() {
    const p = (s.freePlans || []).find((x) => x.id === freePlanEdit);
    return (
      btn("back", "Retour") +
      card(
        "<h2>Séance éphémère</h2>" +
          field("Nom", "planName", p?.name || "", "text") +
          `<div class="library-section">${Object.values(engine.catalog)
            .sort((a, b) => a.name.localeCompare(b.name, "fr"))
            .map(
              (e) =>
                `<label class="history-row"><input type="checkbox" data-plan-exercise value="${E(e.id)}" ${p?.ids.includes(e.id) ? "checked" : ""}> ${E(e.name)}</label>`,
            )
            .join("")}</div>` +
          btn("savePlan", "Enregistrer", true),
      )
    );
  }
  function displayTime(stamp) {
    return new Date(stamp).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  function workoutTimes(h) {
    return `<div class="card param-grid"><label class="field">Heure de début<input type="time" data-field="reportedStart" value="${h.reportedStart || displayTime(h.startedAt)}"></label>
      <label class="field">Heure de fin<input type="time" data-field="reportedEnd" value="${h.reportedEnd || ""}"></label></div>`;
  }
  function fileCheck(e) {
    const file = e.target.files[0];
    if (!file) return;
    file
      .text()
      .then((text) => {
        const b = JSON.parse(text);
        if (b?.format === "fitness-2027") {
          if (
            b.version !== 1 ||
            !b.data ||
            b.checksum !== backupChecksum(b.data)
          )
            throw Error("Fichier Fitness 2027 incompatible ou endommagé.");
          verifyCycle(b.data);
        } else validateBackup(b);
        try {
          localStorage.setItem("fitness-last-verified-2027", today());
        } catch (_) {}
        alert("Sauvegarde vérifiée.");
        render();
        e.target.value = "";
      })
      .catch(report);
  }
  function exportCSV() {
    const entries = [
      ["Date", "Séance", "Durée (min)", "Type", "Exercice", "Séries", "Unité"],
    ];
    for (const h of s.archive.history)
      entries.push([
        h.date,
        "Séance Fitness archivée",
        h.duration ?? "",
        "Archive",
      ]);
    for (const h of s.logs) {
      const info = [
        h.date,
        h.freeName || label(h.code),
        Math.round(FitnessInsights.duration(h) ?? 0),
        "Fitness 2027",
      ];
      const exercises = h.exercises.filter((e) => series(e));
      if (!exercises.length) entries.push(info);
      else
        for (const e of exercises)
          entries.push([...info, e.name, series(e), bases[e.loadBasis]]);
    }
    for (const d of s.visits)
      entries.push([d, "Visite Basic-Fit", "", "Visite"]);
    const quote = (v) => {
      const str = String(v);
      return (
        '"' + (/^[=+@-]/.test(str) ? "'" : "") + str.replaceAll('"', '""') + '"'
      );
    };
    download(
      "fitness-historique-" + today() + ".csv",
      entries.map((r) => r.map(quote).join(";")).join("\r\n"),
      "text/csv;charset=utf-8",
    );
  }
  function start(code, preset) {
    if (!canStart(code)) throw Error("Séance indisponible");
    const k = code.at(-1);
    const h =
      code === "LIBRE"
        ? S.start(code, Date.now(), preset?.ids[0] || value("freeExercise"))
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
    if (preset) {
      h.freeName = preset.name;
      h.exercises.push(
        ...preset.ids.slice(1).map((id) => engine.freeDraft(id).exercises[0]),
      );
    }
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
    exerciseOpen = -1;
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
      delete h.restPaused;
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
  let committing = false;
  function openPeriodPicker(target, year) {
    const markup = insights.periodPicker(target, year);
    if (!markup) {
      render();
      return;
    }
    const current = $("dialog[data-period-dialog]");
    const dialog = current || document.createElement("dialog");
    dialog.innerHTML = markup;
    if (current) {
      dialog.querySelector("[autofocus], button")?.focus();
      return;
    }
    dialog.dataset.periodDialog = "";
    dialog.className = "modal workout-times";
    dialog.onclose = () => dialog.remove();
    app.append(dialog);
    dialog.showModal();
  }
  async function action(raw) {
    if (committing) return;
    const [a, i, j] = raw.split(":"),
      h = s.draft,
      d = h?.cardio,
      g = h?.guides?.[guide];
    switch (a) {
      case "sheet": {
        const sheet = raw.slice(6);
        if (
          !Object.values(FITNESS_OCCURRENCE_SHEETS).includes(sheet) &&
          !Object.values(verifiedMedia).some((m) => m.sheet === sheet)
        )
          return;
        const dialog = document.createElement("dialog");
        dialog.className = "card fitness-sheet";
        dialog.innerHTML =
          btn("close", "Fermer") +
          '<div class="sheet-canvas"><img width="100%" alt="Fiche technique" src="' +
          E(pathUrl(sheet)) +
          '"></div>';
        bindSheetDoubleTapZoom(
          dialog.querySelector("img"),
          dialog.querySelector(".sheet-canvas"),
        );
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
      case "complement": {
        const group=complementCategories[i];
        if(!group)return;
        const dialog=document.createElement("dialog");
        dialog.className="modal workout-times";
        dialog.innerHTML=`<h3>Choisir une séance ${E(group.name)}</h3><div class="today-complement-modal-options">
          ${plan().filter(group.matches).map((code)=>{
            const record=s.logs.filter((h)=>h.code===code).at(-1);
            return `<button type="button" class="today-complement-option" data-do="detail:${E(code)}"><b>${E(label(code))}</b>
            <span>${record?"Dernière réalisation : "+E(record.date):"Jamais réalisée"}</span>${icon("chevron")}</button>`;
          }).join("")}</div><div class="modal-actions">${btn("close","Retour")}</div>`;
        dialog.onclose=()=>dialog.remove();
        app.append(dialog);
        dialog.showModal();
        return;
      }
      case "detail":
        leave();
        detail = i;
        render();
        return;
      case "snoozeBackup":
        localStorage.setItem("fitness-2027-backup-snooze", String(Date.now()));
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
      case "period":
        openPeriodPicker(i);
        return;
      case "periodYear":
        if (+i >= 2000 && +i <= 2100) openPeriodPicker("overview", +i);
        return;
      case "periodMonth":
        if (!Fit.date(i)) return;
        $("dialog[data-period-dialog]")?.close();
        insights.change("oa", i);
        render();
        return;
      case "periodApply": {
        const input = $("#period-choice");
        if (!input || !input.reportValidity() || !input.value) return;
        const raw = input.value;
        const date = input.type === "number" ? raw + "-01-01" :
          input.type === "month" ? raw + "-01" : raw;
        if (!Fit.date(date)) return;
        $("dialog[data-period-dialog]")?.close();
        insights.change(i === "history" ? "ha" : "oa", date);
        render();
        return;
      }
      case "insight":
        insights.change(i, j || "");
        render();
        return;
      case "performance":
        tab = "progress";
        detail = "";
        insights.change("pview", "performance");
        insights.change("pd", i);
        render();
        return;
      case "programMode":
        programMode = i;
        detail = "";
        render();
        return;
      case "library":
        libraryGroup = i || "";
        render();
        return;
      case "tabToday":
      case "tabProgram":
      case "tabProgress":
      case "tabHistory":
        navigate(a.slice(3).toLowerCase());
        return;
      case "exercise":
        exerciseOpen = +i;
        render();
        tick();
        return;
      case "closeExercise":
        return closeExercise();
      case "editTimes": {
        const dialog = document.createElement("dialog");
        dialog.className = "modal workout-times";
        dialog.innerHTML =
          "<h3>Horaires de séance</h3>" +
          workoutTimes(h) +
          btn("close", "Retour à la séance", true);
        app.append(dialog);
        dialog.onclose = () => {
          dialog.remove();
          render();
          tick();
        };
        dialog.querySelector(
          `[data-field="reported${i === "start" ? "Start" : "End"}"]`,
        ).autofocus = true;
        dialog.showModal();
        return;
      }
      case "skipExercise": {
        const sets = h.exercises[i].sets;
        if (sets.some((x) => x.reps !== null)) return;
        const skipped = sets.every((x) => x.skipped);
        if (!skipped && sets.some((x) => x.input))
          throw Error(
            "Validez les séries saisies ou effacez la saisie avant de les marquer non réalisées.",
          );
        sets.forEach((x) => {
          delete x.input;
          if (skipped) delete x.skipped;
        });
        if (!skipped) sets.forEach((_, j) => S.skip(h, +i, j));
        break;
      }
      case "pauseRest":
        if (h.restPaused) {
          h.restUntil = Date.now() + h.restPaused;
          delete h.restPaused;
        } else if (h.restUntil > Date.now()) {
          h.restPaused = h.restUntil - Date.now();
          h.restUntil = null;
        }
        break;
      case "editPlan":
        freePlanEdit = i;
        detail = "freePlan";
        render();
        return;
      case "openPlan": {
        const preset = (s.freePlans || []).find((x) => x.id === i);
        if (!preset) throw Error("Séance éphémère inconnue.");
        start("LIBRE", preset);
        break;
      }
      case "savePlan": {
        const ids = all("[data-plan-exercise]:checked").map((el) => el.value);
        const name = value("planName").trim();
        if (!name || name.length > 80 || !ids.length)
          throw Error(
            "Indiquez un nom de 1 à 80 caractères et choisissez au moins un exercice.",
          );
        const existing = (s.freePlans || []).find((x) => x.id === freePlanEdit);
        if (existing) Object.assign(existing, { name, ids });
        else (s.freePlans ??= []).push({ id: crypto.randomUUID(), name, ids });
        detail = "";
        break;
      }
      case "deletePlan":
        if (
          confirm(
            "Retirer ce modèle de séance éphémère ? Les séances enregistrées restent dans l’historique.",
          )
        )
          s.freePlans = (s.freePlans || []).filter((x) => x.id !== i);
        break;
      case "exportCSV":
        return exportCSV();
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
          dismissed = {date:today(),code:s.draft.code};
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
        delete h.restPaused;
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
        speak(fmt(x));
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
        localStorage.setItem("fitness-voice-2027", voice ? "on" : "off");
        if (voice) speak(g ? current(g).name : "Instructions vocales activées");
        else window.speechSynthesis?.cancel();
        render();
        return;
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
      "openPlan",
      "savePlan",
      "deletePlan",
      "set",
      "clear",
      "skipExercise",
      "pauseRest",
      "cancel",
      "run",
      "play",
      "skip",
      "result",
    ].includes(a);
    if (publish || checkpoint) {
      // Only show a validated control state when the draft write has completed.
      committing = true;
      all("#app :is(button,input,select)").forEach(
        (control) => (control.disabled = true),
      );
      try {
        await save(publish);
      } finally {
        committing = false;
      }
    } else save();
    render();
    tick();
  }
  function navState() {
    return {
      fitnessNav: true,
      tab,
      detail,
      programMode,
      libraryGroup,
      freePlanEdit,
      insight: insights.saveUI(),
      scroll: window.scrollY,
    };
  }
  function rememberNavigation() {
    history.replaceState(navState(), "");
  }
  function routeAfter(before) {
    const after = navState();
    if (
      JSON.stringify({ ...before, scroll: 0 }) !==
      JSON.stringify({ ...after, scroll: 0 })
    ) {
      history.replaceState(before, "");
      history.pushState(after, "");
    }
  }
  function animateTab(previous) {
    const order = Object.keys(names);
    if (previous !== tab)
      $(".screen")?.classList.add(
        order.indexOf(tab) > order.indexOf(previous)
          ? "slide-from-right"
          : "slide-from-left",
      );
  }
  function navigate(next) {
    const previous = tab;
    leave();
    if (next === "progress") insights.change("pd", "");
    if (next === "history") insights.resetRecord();
    tab = next;
    render();
    animateTab(previous);
    tick();
    window.scrollTo(0, 0);
  }
  window.addEventListener("popstate", (ev) => {
    if (!ev.state?.fitnessNav) return;
    if ($("dialog")?.open) $("dialog").close();
    leave();
    const st = ev.state;
    const previous = tab;
    ({ tab, detail, programMode, libraryGroup, freePlanEdit } = st);
    insights.restoreUI(st.insight);
    render();
    animateTab(previous);
    tick();
    requestAnimationFrame(() => window.scrollTo(0, st.scroll || 0));
  });
  let tabSwipe = null;
  document.addEventListener(
    "pointerdown",
    (e) => {
      if (e.pointerType === "mouse" || detail || s.draft || $("dialog[open]"))
        return;
      if (
        e.target.closest(
          "input,select,textarea,.variant-row,.modal,.sheet,.chart,.training-calendar,.program-tabs,.filter-row",
        )
      )
        return;
      tabSwipe = { id: e.pointerId, x: e.clientX, y: e.clientY };
    },
    { passive: true },
  );
  document.addEventListener(
    "pointerup",
    (e) => {
      if (!tabSwipe || tabSwipe.id !== e.pointerId) return;
      const dx = e.clientX - tabSwipe.x,
        dy = e.clientY - tabSwipe.y;
      tabSwipe = null;
      if (Math.abs(dx) < 64 || Math.abs(dx) < Math.abs(dy) * 1.25) return;
      const tabs = Object.keys(names),
        next = tabs[tabs.indexOf(tab) + (dx < 0 ? 1 : -1)];
      if (next) {
        const before = navState();
        navigate(next);
        routeAfter(before);
      }
    },
    { passive: true },
  );
  document.addEventListener(
    "pointercancel",
    () => {
      tabSwipe = null;
    },
    { passive: true },
  );
  app.addEventListener("keydown", (event) => {
    if (event.key !== "Enter" && event.key !== " ") return;
    const bar = event.target.closest(".duration-bar-col[role=button]");
    if (!bar) return;
    event.preventDefault();
    bar.click();
  });
  document.addEventListener("click", (e) => {
    try {
      const month = e.target.closest("[data-calendar-month]");
      if (month) {
        const before = navState();
        insights.change("ca", month.dataset.calendarMonth);
        insights.change("cal", "month");
        insights.change("day", "");
        render();
        routeAfter(before);
        return;
      }
      const b = e.target.closest("[data-do],[data-tab]");
      if (!b) return;
      const before = navState();
      if (b.dataset.tab) {
        navigate(b.dataset.tab);
        routeAfter(before);
      } else {
        const route = [
          "detail",
          "free",
          "check",
          "performance",
          "programMode",
          "library",
          "insight",
          "period",
          "periodApply",
          "periodMonth",
          "tabToday",
          "tabProgram",
          "tabProgress",
          "tabHistory",
          "editPlan",
          "back",
        ].includes(b.dataset.do.split(":")[0]);
        action(b.dataset.do)
          .then(() => {
            if (route) routeAfter(before);
            else if (
              ["begin", "finish", "openPlan", "savePlan", "cancel"].includes(
                b.dataset.do.split(":")[0],
              )
            )
              rememberNavigation();
          })
          .catch(report);
      }
    } catch (e) {
      report(e);
    }
  });
  app.addEventListener("change", (ev) => {
    if (committing) return;
    const el = ev.target,
      k = el.dataset.field;
    if (el.dataset.insightDate) {
      const before = navState();
      if (el.type !== "date" || Fit.date(el.value))
        insights.change(el.dataset.insightDate, el.value);
      render();
      routeAfter(before);
      return;
    }
    if (!k || !s.draft) return;
    const [kind, i] = k.split(":"),
      h = s.draft,
      e = h.exercises[i],
      g = h.guides?.[guide];
    try {
      if (kind === "reportedStart" || kind === "reportedEnd") {
        if (el.value && !/^([01]\d|2[0-3]):[0-5]\d$/.test(el.value))
          throw Error("Horaire invalide.");
        if (el.value) h[kind] = el.value;
        else delete h[kind];
      } else if (kind === "global") h.global = el.value;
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
    if (committing) return;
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
  if (s.draft?.exercises?.length) {
    exerciseOpen = s.draft.exercises.findIndex((e) =>
      e.sets.some((set) => set.input),
    );
  }
  if (s.draft?.guides)
    guide =
      Object.keys(s.draft.guides).find((k) => s.draft.guides[k].since) || "";
  render();
  rememberNavigation();
  tick();
  setInterval(tick, 250);
};
