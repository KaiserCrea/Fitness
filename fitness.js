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
  thumbnailPreviewMarkup,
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
  const completedOn = (code, date = today()) =>
    s.logs.findLast((entry) => entry.code === code && entry.date === date);
  const sunday = () => engine.isSunday(today());
  const canStart = (code) =>
    !s.draft && Boolean(s.start) && engine.canStartSession(week(), today(), code, s.logs);
  const label = (x) =>
    x
      ?.replace(/^LIBRE$/, "Séance libre")
      .replace(/^G(\d)A$/, "G$1.1")
      .replace(/^G(\d)B$/, "G$1.2")
      .replace(/^ATHLÉTIQUE ([A-D])$/, (_, letter) => "ATH" + ("ABCD".indexOf(letter)+1))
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
    if (tab === "progress" && !detail && !s.draft && !$("dialog[open]")) render();
  });
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) {
      void sync();
      tick();
      if (!s.draft && !detail && !$("dialog[open]")) render();
      requestAnimationFrame(showTransition);
    }
  });
  window.addEventListener("pageshow", ({ persisted }) => {
    if (persisted) requestAnimationFrame(showTransition);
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
  const select = (key, values, value, title = "") =>
    `<label class="field">${E(title)}<select aria-label="${E(title || key)}" data-field="${key}">${Object.entries(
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
      '<details class="settings-backup"><summary>Données et sauvegardes</summary><div class="settings-backup-actions">' + btn("export", "Sauvegarder") +
        file +
        btn("rollback", "Annuler la restauration") +
        '<label class="btn">Vérifier une sauvegarde<input id="verify-backup" type="file" accept=".json,application/json" hidden></label>' +
        btn("exportCSV", "Exporter l’historique (CSV)") + "</div>" +
        `<p class="tiny muted">${verifiedBackupDate() ? "Sauvegarde vérifiée le " + E(verifiedBackupDate()) : "Aucun fichier de sauvegarde vérifié sur cet appareil."}</p>` +
        `<p class="tiny muted">${E(issues.length ? "Synchronisation suspendue · " + issues.join(" · ") : "Données locales · Synchronisation sur la même origine")}</p></details>`,
    );
  };
  const bases = {
    per_hand: "kg par main",
    total: "kg au total",
    machine: "kg machine",
    bodyweight: "Poids du corps",
  };
  const barModes = { total: "Charge totale", plates: "Disques par côté (hors barre)" };
  const barKinds = {unknown:"Type non précisé",fixed:"Barre préchargée",plates:"Barre à disques"};
  const barKindLabel=e=>barKinds[e.barKind||(e.loadMode==="plates"?"plates":"unknown")];
  function barKindFor(e){
    if(!FitnessUsage.bar(e))return undefined;
    if(e.inputBarKind)return e.inputBarKind;
    if(e.inputLoadMode==="plates")return "plates";
    if(e.barKind)return e.barKind;
    if(e.loadMode==="plates")return "plates";
    if(e.sets?.some(set=>set.reps!==null))return "unknown";
    const item=equipmentSelection(e).item;
    if(item?.type==="fixedBar")return "fixed";
    if(item?.type==="plateBar")return "plates";
    const prior=observations().filter(row=>row.id===e.id&&row.loadBasis===e.loadBasis&&row.conditions===e.conditions&&
      (item?row.equipmentId===item.id:!row.equipmentId)&&row.sets.some(set=>set.reps!==null&&!set.skipped)).at(-1);
    return prior?.barKind||"unknown";
  }
  function barRow(e,kind){
    if(!FitnessUsage.bar(e))return e;
    const row={...e};
    delete row.inputBarKind;
    if(kind==="unknown"){delete row.barKind;if(e.inputBarKind==="unknown")row.inputBarKind="unknown";}
    else row.barKind=kind;
    if(kind==="fixed")delete row.loadMode;
    if(row.equipmentId&&e.inputBarKind&&kind!==(e.barKind||"unknown")&&!equipmentSelection(row).item){
      delete row.equipmentId;delete row.equipmentName;
    }
    return row;
  }
  const incrementFor = (e) => s.loadSteps?.[FitnessUsage.profile(e)];
  const equipmentContext = {adaptive:true,resolve:(load,row)=>
    FitnessEquipment.nextFor(s.equipment||FitnessEquipment.empty(),row,load,incrementFor(row))};
  const equipmentSelection=e=>FitnessEquipment.selection(s.equipment||FitnessEquipment.empty(),e);
  function equipmentRow(e){
    const row=FitnessUsage.bar(e)&&!e.sets.some(set=>set.reps!==null)&&!e.barKind?barRow(e,barKindFor(e)):e;
    if(row.equipmentId||row.sets.some(set=>set.reps!==null))return row;
    const item=equipmentSelection(row).item;
    return item?{...row,equipmentId:item.id,equipmentName:item.name}:row;
  }
  // Recorded achievements remain anchored to the stored attempt.
  const attemptFor = (e) => FitnessUsage.currentAttempt(e, e.attempt?.rule===3?undefined:incrementFor(e));
  const withMode = (e, mode) => {
    const row = { ...e };
    if (mode === "plates") row.loadMode = "plates";
    else delete row.loadMode;
    return row;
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
  const rawObservations = () => s.logs.flatMap((h) => h.exercises.map((e) => obs(h,e)));
  const observations = () => FitnessMovement.reconcileRows(rawObservations(),s.equipmentReconciliations||[]);
  const badgeText = (a) =>
    [a.badge, a.trend, a.advice]
      .map((k) => words[k])
      .filter(Boolean)
      .join(" · ");
  const series = (e) => {
    const sets = e.sets.filter((set) => set.reps !== null);
    if (!sets.length) return "";
    const load = FitnessUsage.uniformLoad(sets);
    return load === null
      ? sets.map((set) => set.reps + " × " + loadLabel(set.load, e)).join(" / ")
      : sets.map((set) => set.reps).join(" / ") + (load ? " · " + loadLabel(load, e) : " répétitions");
  };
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
    stagnation_prolongee:"Stagnation prolongée",
    vigilance:"Vigilance",
    ralentissement_normal:"Ralentissement normal",
    plafond_atteint:"Plafond atteint",
    surveiller_rythme:"Observer le rythme de progression",
    verifier_palier:"Vérifier le prochain palier",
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
  const sleepStep = 30;
  const maxSleep = 24 * 60;
  const sleepChoices = Array.from({ length: maxSleep / sleepStep + 1 }, (_, i) => i * sleepStep);
  const sleepLength = (minutes) =>
    minutes < 60 ? minutes + " min" :
      Math.floor(minutes / 60) + " h" +
      (minutes % 60 ? " " + String(minutes % 60).padStart(2, "0") : "");
  let sleepStart = null;
  function savedSleepDuration(date) {
    const previous = s.checks.find((row) => row.date === date)?.recovery?.sleep_h;
    return s.sleep?.[date]?.minutes ?? (Number.isFinite(previous) &&
      Number.isInteger(previous * 4) && previous >= 0 && previous <= 24 ? previous * 60 : null);
  }
  function sleepForm(date, starting) {
    const night = s.sleep?.[date];
    const duration = savedSleepDuration(date);
    const choices = duration !== null && duration % sleepStep
      ? [...sleepChoices, duration].sort((a, b) => a - b) : sleepChoices;
    return `<div class="modal"><h3>Sommeil</h3>${starting ? "<p>Saisie facultative de la nuit précédente.</p>" : ""}
      <label class="field">Date du réveil<input type="date" data-field="sleepDate" max="${E(today())}"
        value="${E(date)}" ${starting ? "readonly" : ""}></label>
      <label class="field" for="sleep-duration">Durée du sommeil</label>
      <div class="field sleep-duration-full">
        <select id="sleep-duration" data-field="sleepMinutes">
          <option value="" aria-label="Durée non renseignée">—</option>${choices.map((minutes) =>
            `<option value="${minutes}" ${minutes === duration ? "selected" : ""}>${E(sleepLength(minutes))}</option>`).join("")}</select>
      </div>
      <label class="field">Qualité<select data-field="sleepQuality">
        <option value="">Non renseignée</option>${FitnessUsage.qualities.map((quality) =>
          `<option value="${quality}" ${quality === night?.quality ? "selected" : ""}>${quality}</option>`).join("")}</select></label>
      <div class="modal-actions">${starting ? btn("skipSleep", "Passer") : btn("close", "Annuler")}
        ${btn("saveSleep", starting ? "Enregistrer et commencer" : "Enregistrer", true)}</div></div>`;
  }
  function openSleep(plan = null) {
    sleepStart = plan;
    openOverlay("sleep", sleepForm(today(), Boolean(plan)));
  }
  function applySleep() {
    const date = value("sleepDate");
    const duration = number("sleepMinutes");
    const quality = value("sleepQuality");
    if (!Fit.date(date) || date > today()) throw Error("Choisissez une date de réveil valide.");
    if (duration !== null && (!Number.isInteger(duration) || duration < 0 || duration > maxSleep ||
        (duration % sleepStep && duration !== savedSleepDuration(date))))
      throw Error("Choisissez une durée par tranches de 30 minutes.");
    if (quality && !FitnessUsage.qualities.includes(quality)) throw Error("Qualité du sommeil invalide.");
    if (duration === null && !quality) return;
    (s.sleep ??= {})[date] = { ...s.sleep?.[date],
      ...(duration === null ? {} : {minutes: duration}), ...(quality ? {quality} : {}) };
    // Preserve independent historical assessments and the existing V1 sleep projection.
    if (duration !== null) {
      let check = s.checks.find((row) => row.date === date);
      if (!check) {
        check = { date, measures: {}, recovery: {}, notes: "" };
        s.checks.push(check);
      }
      check.recovery.sleep_h = duration / 60;
    }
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
        tabs + freePlans() +
        '<h2 class="section-title">Paramètres</h2>' +
        card('<div class="settings-compact"><h3>Mon matériel</h3>'+btn("equipment","Gérer")+'</div>') +
        controls() + annualBackupReminder() +
        card('<button class="settings-voice" role="switch" aria-checked="'+Boolean(voice)+'" data-do="voice"><span>Instructions vocales</span><span class="voice-switch" aria-hidden="true"><i></i></span></button>') +
        (!s.start?card(btn("tabToday","Choisir le lundi de départ")):"")
      );
    return (
      tabs +
      `<div class="program-home phase3-program">
      <div class="card cycle-info"><div><span>Semaine actuelle</span><b>${s.start ? Math.max(0, Math.min(12, week())) + " / 12" : "À activer"}</b></div>
      <div><span>Progression du cycle</span><div class="progress-track"><i style="width:${s.start ? Math.min(100, (Math.max(0, week() - 1) * 100) / 12) : 0}%"></i></div></div><span class="tiny muted cycle-order">G1 → G2 → G3</span></div>
      <h2 class="section-title">Cycle principal G</h2><div class="program-grid">${[1, 2, 3]
        .map((n) =>
          programGCard(n)
            .replace(n === 3 ? "<br>Abdos" : "__", "")
            .replace(
              /<span class="variant-row">.*?<\/span>/,
              `<span class="variant-row">${["A", "B"].map((l, i) => `<button class="${p[n - 1] === `G${n}${l}` ? "on" : ""}" data-do="detail:G${n}${l}">G${n}.${i + 1}</button>`).join("")}</span>`,
            ),
        )
        .join("")}</div>
      <h2 class="section-title">Séances complémentaires</h2><div class="complement-grid">${programCompCard("ATHLÉTIQUE", ["A", "B", "C", "D"], p[3]?.at(-1) || "A")}${programCompCard("FULL MIX", ["1", "2"], "1")}</div>
      </div>`
    );
  }
  const verifiedMedia = {
    "ex-releve-jambes-suspendu": {
      // L’ancienne illustration statique n’est plus utilisée.
    },
    "ex-crunch-a-la-poulie-haute-a-genoux": {
      image: "miniatures/FM1/08_crunch_poulie_haute_a_genoux.jpg.webp",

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

          },
        ];
      },
    );
    const exact = matches.find((m) => m.code === code);
    return {
      image: exact?.image || matches.find((m) => m.image)?.image,

    };
  }
  const sheetAction = (id, code) =>
    `data-do="sheet:" data-exercise-id="${E(id)}" data-session-code="${E(code||"LIBRE")}"`;
  function thumb(id, clickable = true, code) {
    const { image } = media(id, code);
    if (!image) return '<span class="thumb"><span class="workout-placeholder" aria-hidden="true">' + icon("dumbbell") + "</span></span>";
    const img = `<img class="official-thumb" src="${E(pathUrl(image))}" loading="lazy" decoding="async" alt="">`;
    return clickable
      ? `<button class="thumb usage-thumb" data-do="thumbnail" data-exercise-id="${E(id)}" data-session-code="${E(code)}" aria-label="Agrandir la miniature">${img}</button>`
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
            const first = (codes.length?engine.createDraft(codes[0]):engine.freeDraft(e.id))?.exercises.find((x) => x.id === e.id);
            if(!first)return "";
            return `<details class="library-row"><summary>${thumb(e.id, false)}<span class="library-copy"><b class="ex-name">${E(e.name)}</b>
          <span class="ex-sub">${codes.length} séance(s) · ${first.sets.length} × ${E(first.target)} · ${first.restSeconds} s</span></span></summary>
          <div><button class="btn ghost" ${sheetAction(e.id, codes[0]||"LIBRE")}>Fiche intelligente</button>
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
    exerciseStatus,
    badgeText,
    data: () => s,
    progressRows: observations,
    proposals: (...args) => proposals(...args),
    currentGoal: from => {
      // A past observation is never the prescription of the next session.
      const data=sheetExercise(from.id,from.code);
      if(!data)return null;
      const row=equipmentRow(data.exercise);
      let goal=proposals(row,from.code);
      if(data.live?.sets.some(set=>set.reps!==null)){
        const next=attemptFor(data.live)?.next;
        if(next)goal={...goal,objective:next.objective,proposal:{load:next.load,reps:next.reps},awaitingLoad:next.awaitingLoad,equipmentProposal:next.equipmentProposal};
      }
      return {row,goal};
    },
    loadLabel: (...args) => loadLabel(...args),
    nextObjective: (...args) => nextObjective(...args),
    referenceLabel: (e) => attemptWords[attemptFor(e)?.reference] || "",
    movementSheetButton:(id)=>{const code=Object.keys(engine.sessions).find(code=>engine.occurrence(code,id))||"LIBRE";return `<button class="btn ghost block" ${sheetAction(id,code)}>Fiche intelligente</button>`;},
    today,
  });
  const proposals = (e, code, rows = observations()) => FitnessUsage.seed(equipmentRow(e), rows, FitnessUsage.plates(e) ? null : FitnessReferences.historical(
    s.archive, e, code === "LIBRE" ? engine.catalog[e.id] : engine.occurrence(code, e.id),
  ), equipmentContext);
  const loadLabel = (load, e) => e.loadBasis === "bodyweight" ? "Poids du corps" :
    load === null ? "À calibrer" : FitnessUsage.plates(e) ?
      `2 × ${load.toLocaleString("fr-FR")} kg (${(2 * load).toLocaleString("fr-FR")} kg de disques hors barre)` : load + " " + bases[e.loadBasis];
  const repTarget = (e, reps) => `${e.sets.length} × ${reps}${e.perSide ? " / côté" : ""}`;
  const equipmentNote=p=>!p?"":p.state==="limit"?"Limite du matériel atteinte":
    p.state==="select"?"Choisir le matériel":p.state==="configure"?"Palier à configurer":
    p.kind==="plates"&&Number.isFinite(p.total)&&Number.isFinite(p.perSide)?
      [p.confirmEquipment?"Barre à disques":"Disques",p.total.toLocaleString("fr-FR")+" kg au total",
        "2 × "+p.perSide.toLocaleString("fr-FR")+" kg hors barre",
        p.discsPerSide?.length?p.discsPerSide.map(d=>d.quantityPerSide+" × "+d.weight.toLocaleString("fr-FR")+" kg").join(" + ")+" par côté":""].filter(Boolean).join(" · "):
    p.equipmentName||"";
  const goalLoadLabel = (e, goal, awaitingLoad, proposal) =>
    loadLabel(goal.load, e) + (awaitingLoad ? " · "+(equipmentNote(proposal)||"Palier à configurer") : "");
  function exerciseReference(e, code) {
    const row = FitnessUsage.bar(e) && !s.draft && s.barModes?.[e.id] === "plates" ? withMode(e, "plates") : e;
    const model = proposals(row, code);
    return loadLabel(model.proposal.load, row) +
      (model.indicative && model.proposal.load !== null ? " · repère indicatif" : "");
  }
  function exercise(e, i, code) {
    const configured={...e,...s.settings[code+":"+e.id]};
    const row = FitnessUsage.bar(configured) ? withMode(configured, s.barModes?.[e.id]) : configured;
    const { objective, indicative, awaitingLoad, equipmentProposal } = proposals(row, code);
    return `<div class="session-row">
      ${thumb(e.id, true, code)}<div class="session-copy">
      <div class="ex-name"><span class="inline-no">${i + 1}.</span> ${E(e.name)}</div>
      <div class="ex-sub">${E(FitnessInsights.groupOf(e))}${e.note ? " · " + E(e.note) : ""}</div>
      <div class="program-prescription" data-program-goal>${E(repTarget(row, objective.reps))} · ${row.restSeconds} s</div>
      <div class="ex-sub">${E(goalLoadLabel(row, objective, awaitingLoad,equipmentProposal))}${indicative && objective.load !== null ? " · repère indicatif" : ""}</div></div>
      <button class="backlink chev" ${sheetAction(e.id, code)} aria-label="Fiche intelligente">${icon("chevron")}</button></div>`;
  }
  const attemptWords = {
    atteint: "Objectif atteint", intermediaire: "Objectif intermédiaire atteint", non_atteint: "Objectif non atteint", initiale: "Référence initiale",
    recalibrage: "Recalibrage", partiel: "Partiel",
  };
  function exerciseStatus(e) {
    if (e.sets.every((set) => set.skipped)) return "Non réalisé";
    return attemptWords[attemptFor(e)?.status] || "";
  }
  function nextObjective(e) {
    const attempt = attemptFor(e);
    if (!attempt) return "";
    const { objective, awaitingLoad,equipmentProposal } = attempt.next;
    return `${repTarget(e, objective.reps)} · ${goalLoadLabel(e, objective, awaitingLoad,equipmentProposal)}${!awaitingLoad&&equipmentNote(equipmentProposal)?" · "+equipmentNote(equipmentProposal):""}`;
  }
  const repList = (reps) => reps.some((rep) => rep !== null && rep !== undefined && rep !== "")
    ? reps.map((rep) => rep === "" ? "—" : rep ?? "—").join(" / ") : "";
  function activeExerciseCard(e, i, code, current, hasTransition) {
    const status = exerciseStatus(e);
    const attempt = attemptFor(e);
    const performed = repList(e.sets.map((set) => set.reps));
    const pending = status ? null : workoutValues(e, code);
    const proposedLoad = pending ? parseWorkoutLoad(String(pending.load), pending.edited) : null;
    const resolved = ["Réussi", "Objectif atteint","Objectif intermédiaire atteint"].includes(status) ? "Réussi" :
      ["Échoué", "Objectif non atteint"].includes(status) ? "Échoué" : "";
    return `<article class="exercise-card ${current === i ? "current" : ""}" data-workout-card="${i}">
      ${thumb(e.id, true, code)}
      <div class="ex-info"><div class="ex-name"><span class="inline-no">${i + 1}.</span> ${E(e.name)}</div>
        <div class="ex-sub">${E(FitnessInsights.groupOf(e))}</div>
        ${performed ? `<div class="ex-ref" data-workout-actual>Réalisé · ${E(series(e))}</div>` : ""}
        ${pending ? `<div class="ex-ref" data-card-goal>${E(repTarget(pending.edited, pending.target.reps))} · ${e.restSeconds} s<br>${E(goalLoadLabel(pending.edited, pending.target, pending.model.awaitingLoad,pending.model.equipmentProposal))}</div>
          ${repList(pending.reps)
            ? `<div class="ex-ref" data-card-proposal>Prérempli · ${E(repList(pending.reps))}${proposedLoad !== null && proposedLoad !== pending.target.load ? ` · ${E(loadLabel(proposedLoad, pending.edited))}` : ""}</div>` : ""}` : ""}
        ${attempt ? `<div class="ex-ref" data-next-objective>Prochain objectif · ${E(repTarget(e, attempt.next.objective.reps))} · ${e.restSeconds} s<br>${E(goalLoadLabel(e, attempt.next.objective, attempt.next.awaitingLoad,attempt.next.equipmentProposal))}${!attempt.next.awaitingLoad&&equipmentNote(attempt.next.equipmentProposal)?`<br><small>${E(equipmentNote(attempt.next.equipmentProposal))}</small>`:""}</div>` : ""}
        ${attempt?.reference && attempt.status === "atteint" ? `<div class="tiny muted">${attemptWords[attempt.reference]}</div>` : ""}
      </div>
      <button class="backlink chev" ${sheetAction(e.id, code)} aria-label="Fiche intelligente">${icon("chevron")}</button>
      <div class="status-actions">
        <button class="status-btn ${resolved ? "sel" : ""}" data-status="${resolved}" data-do="exercise:${i}" aria-haspopup="dialog"
          ${hasTransition && status === "Non réalisé" ? 'disabled title="Retirez le statut Non réalisé pour choisir cet exercice."' : ""}>
          ${E(status && status !== "Non réalisé" ? status : "Saisir")}</button>
        <button class="status-btn ${status === "Non réalisé" ? "sel" : ""}" data-status="Non réalisé" data-do="skipExercise:${i}" aria-pressed="${status === "Non réalisé"}">
          ${icon("ban")} Non réalisé</button>
      </div></article>`;
  }
  function enteredLoad(raw, basis) {
    const match = raw.trim().replaceAll(",", ".").match(/^(?:(2)\s*[×x]\s*)?(\d+(?:\.\d+)?)\s*(?:kg)?$/i);
    if (!match || (match[1] && ["machine", "bar_total"].includes(basis))) return null;
    const kg = Number(match[2]) * (match[1] && basis === "total" ? 2 : 1);
    return kg > 0 && Number.isFinite(kg) ? kg : null;
  }
  const parseWorkoutLoad = (raw, e) => enteredLoad(raw, FitnessUsage.bar(e) ?
    (FitnessUsage.plates(e) ? "plates" : "bar_total") : e.loadBasis);
  function editorLoad(e) {
    if (e.loadBasis === "bodyweight") return { common: "", mixed: false };
    const loads = e.sets.map((set) => set.input?.kg ?? set.load)
      .filter((load) => load !== null && load !== undefined);
    const distinct = new Set(loads.map((load) => parseWorkoutLoad(String(load), e) ?? load));
    return { common: distinct.size === 1 ? loads[0] : "", mixed: distinct.size > 1, hasValues: loads.length > 0 };
  }
  function workoutValues(e, code) {
    const currentMode = e.loadMode || "total", kind=barKindFor(e);
    const inputMode = kind==="fixed"?"total":e.inputLoadMode || currentMode;
    const edited = barRow(withMode(e, inputMode),kind);
    const kindChanged=!!e.inputBarKind&&kind!==(e.barKind||barKindFor({...e,inputBarKind:undefined}));
    const modeChanged = inputMode !== currentMode || kindChanged;
    let model = proposals(edited, code);
    const saved = e.sets.some((set) => set.reps !== null);
    // When the user explicitly changes to per-side entry, transfer only a
    // calibrated, matching plate proposal; never reinterpret an old number.
    if(!saved&&modeChanged&&inputMode==="plates"&&!model.source&&kind!=="fixed"){
      const prior=proposals(withMode(e,currentMode),code),p=prior.equipmentProposal;
      if(p?.kind==="plates"&&p.equipmentId&&p.perSide>0&&p.total===prior.objective.load&&
          p.equipmentId===equipmentSelection(edited).item?.id&&!prior.awaitingLoad){
        model={...model,objective:{load:p.perSide,reps:prior.objective.reps},
          proposal:{load:p.perSide,reps:prior.proposal.reps},equipmentProposal:{...p,mode:"plates",load:p.perSide},indicative:true};
      }
    }
    // Do not prefill a loaded-bar weight in the fixed-bar entry.
    if(kind==="fixed"&&model.equipmentProposal?.confirmEquipment&&model.equipmentProposal.kind==="plates"){
      const held={load:model.load,reps:FitnessUsage.maximum(edited)};
      model={...model,objective:held,proposal:{load:held.load,reps:edited.sets.map(()=>held.reps)}};
    }
    const { common, mixed, hasValues } = editorLoad(edited);
    const previousGoal = e.attempt?.objective || e.goal;
    const target = !modeChanged && FitnessUsage.validGoal(previousGoal, edited) ? previousGoal : model.objective;
    const load = modeChanged && !e.sets.some((set) => set.input?.kg !== undefined) ? (saved ? "" : model.proposal.load) :
      hasValues || saved ? common : model.proposal.load;
    const reps = e.sets.map((set,j) => set.input?.rep ?? (saved ? set.reps : model.proposal.reps[j]));
    return { edited, inputMode, model, saved, mixed, target, load, reps,kind,kindChanged };
  }
  function exerciseEditor(e, i) {
    const { edited, inputMode, model, saved, mixed, load: value, reps,kind } = workoutValues(e, s.draft.code);
    const showLast = model.source && model.last.length;
    const showProposal = !saved && e.loadBasis !== "bodyweight" && model.proposal.load !== null;
    const load = e.loadBasis === "bodyweight" ? "" :
      `<div class="field initial-failure-load">${FitnessUsage.bar(e) ? select("barKind:" + i, barKinds, kind, "Type de barre utilisée")+(kind==="fixed"?"":select("loadMode:" + i, barModes, inputMode, "Mode de charge")) : ""}
        <label for="workout-load">${inputMode === "plates" ? "Disques par côté (kg)" : `Charge utilisée (${E(bases[e.loadBasis])})`}</label>
        <div class="weight-entry"><input id="workout-load" type="text" inputmode="decimal" autocomplete="off" data-field="load:${i}" value="${E(value)}">${e.loadBasis === "machine" || FitnessUsage.bar(e) ? "" :
          '<button type="button" class="weight-times" data-do="loadTimes" aria-label="Insérer le signe multiplication">×</button>'}</div>
        ${mixed ? '<div class="tiny muted">Plusieurs charges dans ce brouillon. Laissez vide pour conserver celles déjà saisies.</div>' : ""}</div>`;
    return `<dialog class="modal-overlay fitness-overlay" aria-labelledby="editor-heading" data-workout-editor="${i}"><div class="modal" tabindex="-1" autofocus>
      <h3 id="editor-heading">Saisie des performances</h3>
      <p><b>${E(e.name)}</b></p>
      <div class="rep-target-callout workout-prescription"><span>Prescription</span><b data-workout-prescription>${E(repTarget(e, e.target))}</b></div>
      <div class="workout-series-rest"><span>Repos entre séries</span><b>${e.restSeconds} s</b></div>
      ${showLast || showProposal || model.indicative ? `<details class="phase2-references"><summary>Informations précédentes</summary><p class="tiny muted workout-charge-references">
        ${showLast ? `<span data-last-performance>
        ${model.source === "archive" ? "Archive" : "Dernière réalisation"}${model.date ? " · " + E(model.date) : ""}${model.code ? " · " + E(label(model.code)) : ""} · ${E(model.last.map((rep)=>rep ?? "—").join(" / "))}
        <br>Dernière charge utilisée · ${E(model.load === null && model.source === "séance" ? "Charges variées" : loadLabel(model.load, edited))}</span>` : ""}
        ${showLast && showProposal ? "<br>" : ""}
        ${showProposal ? `<span data-proposed-load>Charge proposée · ${E(loadLabel(model.proposal.load, edited))}</span>` : ""}
        ${model.indicative ? '<br>Charge proposée d’après un repère indicatif.' : ""}</p></details>` : ""}
      ${equipmentSelection(edited).item?'<p class="tiny muted">Matériel · '+E(equipmentSelection(edited).item.name)+'</p>':equipmentSelection(edited).ambiguous?'<p class="tiny muted">Plusieurs matériels : choisissez le matériel prioritaire dans la fiche du mouvement.</p>':""}
      ${model.equipmentProposal?.confirmEquipment&&kind==="fixed"?'<p class="tiny muted">Palier suivant : barre à disques. Sélectionnez ce type de barre avant de saisir la nouvelle charge.</p>':""}
      ${model.equipmentProposal?'<p class="tiny muted">'+E(equipmentNote(model.equipmentProposal))+'</p>':model.awaitingLoad?'<p class="tiny muted">Prochain palier à déterminer.</p>':""}
      ${load}
      <div class="phase2-series" style="--series-columns:${Math.min(4, e.sets.length)}">${e.sets.map((set, j) =>
        `<div class="field"><label for="workout-reps-${j}">Série ${j + 1}</label>
          <input id="workout-reps-${j}" data-set-reps="${j}" data-field="rep:${i}:${j}" inputmode="numeric" type="number" min="0" max="999" value="${E(reps[j])}"></div>`,
      ).join("")}</div>
      <p class="tiny muted">Un champ vide indique une série non renseignée.</p>
      <div class="field phase6-next-step" data-next-step hidden><label>Prochain palier : augmentation de charge (kg)<input data-field="nextLoadStep:${i}" type="number" inputmode="decimal" min="0.001" step="any"></label><p class="tiny muted">Indiquez l’augmentation disponible pour cette unité de charge, ou laissez vide pour la définir plus tard. Enregistrez à nouveau pour confirmer.</p></div>
      <div class="modal-actions">${btn("closeExercise", "Annuler")}${btn("recordExercise:" + i, "Enregistrer", true)}</div>
      </div></dialog>`;
  }
  function recordExercise(h, index) {
    const e = h.exercises[index];
    const {edited,inputMode:mode,target:objective,kind,kindChanged}=workoutValues(e,h.code);
    const modeChanged=mode!==(e.loadMode||"total")||kindChanged;
    if(FitnessUsage.bar(e)&&kind==="unknown"&&equipmentSelection(edited).item?.type==="hybridBar")
      throw Error("Précisez le type de barre réellement utilisé.");
    if(kind==="fixed"&&mode==="plates")throw Error("Une barre préchargée se saisit en charge totale.");
    const raw = value("load:" + index);
    const common = parseWorkoutLoad(raw, edited);
    const requiresLoad = e.loadBasis !== "bodyweight";
    if (requiresLoad && raw.trim() && common === null) throw Error("Indiquez une charge valide.");
    const barItem=FitnessUsage.bar(e)?equipmentSelection(edited).item:null;
    if(kind==="fixed"&&common!==null&&barItem){
      const available=barItem.type==="hybridBar"?barItem.fixedLoads:barItem.type==="fixedBar"?barItem.loads:null;
      if(available&&!available.includes(common)&&!confirm("Cette charge ne figure pas parmi les barres préchargées enregistrées. Confirmer la charge et le type de barre réellement utilisés ?"))return false;
    }
    const previous = e.attempt || e.result || e.sets.some((set) => set.reps !== null);
    const entries = e.sets.map((set, j) => {
      const rep = value("rep:" + index + ":" + j);
      if (!rep.trim()) return null;
      const reps = Number(rep);
      if (!Number.isInteger(reps) || reps < 0 || reps > 999)
        throw Error("Saisissez entre 0 et 999 répétitions.");
      const load = requiresLoad ? common ?? (modeChanged ? null : parseWorkoutLoad(String(set.input?.kg || set.load), edited)) : 0;
      if (load === null) throw Error("Indiquez la charge réellement utilisée.");
      return { reps, load };
    });
    if (!entries.some(Boolean)) throw Error("Renseignez au moins une série ou choisissez Non réalisé.");
    const ceiling = Number(edited.target.split(/[–-]/)[1]);
    const mastered = requiresLoad && entries.every(x=>x && x.reps>=ceiling && x.load===entries[0]?.load);
    const stepProposal=mastered?equipmentContext.resolve(entries[0].load,equipmentRow(edited)):null;
    if(mastered && stepProposal?.state==="configure" && (!equipmentSelection(edited).item||equipmentSelection(edited).item.type==="plateMachine") && !(incrementFor(edited)>0)){
      const prompt = $("[data-next-step]");
      if(prompt?.hidden){prompt.hidden=false;prompt.querySelector("input")?.focus();return false;}
      const rawStep=value("nextLoadStep:"+index).trim();
      if(rawStep){
        const step=Number(rawStep.replace(",","."));
        if(!Number.isFinite(step)||step<=0)throw Error("Indiquez une augmentation de charge positive.");
        (s.loadSteps??={})[FitnessUsage.profile(edited)]=step;
      }
    }
    const now = Date.now();
    e.sets = entries.map((entry, j) => {
      if (!entry) return { reps: null, load: null };
      const old = e.sets[j];
      return { ...entry, recordedAt: old.reps === entry.reps && old.load === entry.load ?
        old.recordedAt ?? now : now };
    });
    delete e.goal;
    delete e.result;
    delete e.inputLoadMode;
    delete e.inputBarKind;
    if(FitnessUsage.bar(e)&&(kind==="fixed"||kind==="plates"||mode==="plates"))e.barKind=mode==="plates"?"plates":kind;
    else delete e.barKind;
    if (mode === "plates") e.loadMode = "plates";
    else delete e.loadMode;
    if (FitnessUsage.bar(e)) (s.barModes ??= {})[e.id] = mode;
    const selected=equipmentSelection(edited).item;
    if(kindChanged||modeChanged&&!selected){delete e.equipmentId;delete e.equipmentName;}
    if(selected){e.equipmentId=selected.id;e.equipmentName=selected.name;}
    e.attempt = FitnessUsage.assess(e, objective, equipmentContext);
    if (!previous) FitnessUsage.startTransition(h, index, now);
    return true;
  }
  function transitionBanner(h, i) {
    const active = FitnessUsage.pending(h);
    if (!active || active.abandoned || active.to !== i || !FitnessUsage.remainingExercise(h.exercises[i])) return "";
    return `<div class="card transition-card" id="exercise-transition">
      <div><b id="transition-label" role="status">Récupération</b><div class="tiny muted">Exercice suivant · ${E(h.exercises[i].name)}</div></div>
      <b id="transition-clock"></b>
      <button class="btn" data-do="resumeTransition" disabled>Reprendre</button>
    </div>`;
  }
  function showTransition() {
    const panel = $("#exercise-transition");
    if (!panel || $("dialog[open]")) return;
    const bounds = panel.getBoundingClientRect();
    const viewport = window.visualViewport;
    const top = viewport?.offsetTop ?? 0;
    const visibleBottom = top + (viewport?.height ?? window.innerHeight);
    const bottom = Math.min(visibleBottom, $(".bottom-nav")?.getBoundingClientRect().top ?? visibleBottom);
    if (bounds.top >= top + 8 && bounds.bottom <= bottom - 8) return;
    const position = Math.max(top + 8, (top + bottom - bounds.height) / 2);
    window.scrollBy({ top: bounds.top - position, behavior: "instant" });
  }
  function activeWorkout(h) {
    const transition = FitnessUsage.pending(h);
    const current = transition && !transition.abandoned ? transition.to :
      h.exercises.findIndex((e) => !exerciseStatus(e));
    const status = h.exercises.map(exerciseStatus);
    const timeLabel = (value) => E(value || "--:--") + " " + icon("pencil");
    return `<div class="today-meta today-meta-single workout-meta"><div><div class="meta-label">Heure de début</div>
      <button class="time-edit" data-do="editTimes:start">${timeLabel(h.reportedStart || displayTime(h.startedAt))}</button></div>
      ${h.cardio ? "" : `<div class="workout-timer">${btn("voice", voice ? "Voix activée" : "Activer la voix")}</div>`}</div>
      <div>${h.cardio ? athletic(h) : h.exercises.map((e, i) =>
        transitionBanner(h, i) + activeExerciseCard(e, i, h.code, current, Boolean(transition))).join("")}</div>
      ${h.code === "LIBRE" ? chooseFree(true) : ""}
      <button class="btn session-cancel-bottom" data-do="cancel">${icon("x")} Annuler la séance</button>
      <div class="card finish-card"><div class="phase2-finish-heading"><div class="finish-title">${icon("flag")} Fin de séance</div>
      <div><div class="tiny muted">Heure de fin</div><button class="time-edit" data-do="editTimes:end">${timeLabel(h.reportedEnd)}</button></div></div>
      <div class="finish-stat workout-durations"><span>Durée d’entraînement</span><b data-duration="effective"></b></div>
      <div class="bilan">${[
        [["Objectif atteint"], "Objectifs atteints"],
        [["Objectif non atteint", "Référence initiale", "Recalibrage", "Partiel"], "Objectifs non atteints"],
        [["Non réalisé"], "Non réalisés"],
      ]
        .map(
          ([key, title]) =>
            `<div><b>${status.filter((x) => key.includes(x)).length}</b><span>${title}</span></div>`,
        )
        .join("")}</div>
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
      ${session?`<div class="session-code">${E(label(session))}</div><div class="session-groups">${E(sessionGroups(session))}</div>`:""}</div>`;
  }
  const availableChoices = () => s.start && week() >= 0 && week() <= 12
    ? engine.allowedSessions(week(), today()).filter(canStart) : [];
  function sessionChoiceMarkup(kind=""){
  const options=availableChoices().filter(code=>kind==="ath"?code.startsWith("ATHLÉTIQUE"):kind==="fm"?code.startsWith("FULL MIX"):true),fresh=options.filter(code=>!completedOn(code)),repeated=options.filter(code=>completedOn(code));
  const recommended=plan()[3];
  const choice=(code,repeat=false)=>{
    const ath=code.startsWith("ATHLÉTIQUE"), fm=code.startsWith("FULL MIX"), preferred=ath&&code===recommended;
    const desc=ath?"":fm?"Séance complète":sessionGroups(code).replaceAll(" / "," · ");
    return `<button type="button" class="phase5-choice${preferred?" is-recommended":""}${repeat?" is-repeat":""}" data-do="detail:${E(code)}"${preferred?' aria-label="'+E((repeat?"Refaire ":"")+label(code)+" · Séance prévue cette semaine")+'"':""}>
      ${repeat?icon("rotate"):""}<span><b class="phase5-choice-code">${E((repeat?"Refaire ":"")+label(code))}</b>${desc?`<small>${E(desc)}</small>`:""}</span>${repeat?icon("chevron"):""}</button>`;
  };
  const group=(title,codes,extra="",kind="")=>codes.length?`<section class="phase5-choice-section"><h4>${E(title)}</h4><div class="phase5-choice-grid ${kind}">${codes.map(code=>choice(code,kind==="phase5-repeat-grid")).join("")}</div>${extra}</section>`:"";
  const athletic=fresh.filter(code=>code.startsWith("ATHLÉTIQUE")).sort((a,b)=>a.localeCompare(b,"fr"));
  const personalized=!kind&&canStart("LIBRE")&&(s.freePlans||[]).length?`<section class="phase5-choice-section"><h4>Séances personnalisées</h4><div class="phase5-choice-grid">${s.freePlans.map(p=>`<button type="button" class="phase5-choice" data-do="openPlan:${E(p.id)}"><span><b class="phase5-choice-code">${E(p.name)}</b><small>${p.ids.length} exercice(s)</small></span></button>`).join("")}</div></section>`:"";
  return `<div class="modal phase5-session-picker"><h3>${kind==="ath"?"Choisir une séance Athlétique":kind==="fm"?"Choisir une séance Full Mix":"Choisir une séance"}</h3><div class="phase5-choice-sections">
    ${group(sunday()?"Séances G à rattraper":"Cycle principal G",fresh.filter(code=>code.startsWith("G")))}
    ${group("Athlétique",athletic,recommended?`<p class="phase5-choice-note"><i></i>${E(label(recommended))} · Séance prévue cette semaine</p>`:"","phase5-ath-grid")}
    ${group("Full Mix",fresh.filter(code=>code.startsWith("FULL MIX")))}
    ${personalized}${group("Séance déjà réalisée",repeated,"","phase5-repeat-grid")}
    </div><div class="phase5-picker-footer">${btn("close","Retour")}</div></div>`;
}
  function home() {
    const date = new Date().toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric" });
    const currentWeek = week();
    const available = s.start && currentWeek >= 0 && currentWeek <= 12;
    const dayIndex=(new Date().getDay()+6)%7;
    const weekly=available ? plan() : [];
    const primary=weekly.slice(0,3).filter(Boolean);
    const pendingMain=primary.find(code=>!s.logs.some(h=>h.code===code&&h.week===currentWeek));
    const todayLog=available && s.logs.findLast(h=>h.date===today());
    const mainComplete=available && !pendingMain;
    const dateTitle=date.charAt(0).toUpperCase()+date.slice(1);
    if(mainComplete){
      const choices=availableChoices();
      const groups=[["ath","Athlétique",choices.filter(c=>c.startsWith("ATHLÉTIQUE"))],
        ["fm","Full Mix",choices.filter(c=>c.startsWith("FULL MIX"))]].filter(([, , codes])=>codes.length);
      if(groups.length) return waitingTodayHeader(dateTitle)+
        `<section class="today-complement-picker"><h2 class="section-title">Séances complémentaires</h2><div class="today-complement-compact">${groups.map(([kind,name,codes])=>`<button type="button" class="today-complement-card" data-do="chooseSession:${kind}"><b>${E(name)}</b><span>${codes.length} séances · Choisir</span>${icon("chevron")}</button>`).join("")}</div></section>`;
    }
    const code = pendingMain || weekly[dayIndex] || null;
    const finished = pendingMain && todayLog && primary.indexOf(pendingMain)>dayIndex ? todayLog :
      !pendingMain && (code?completedOn(code):todayLog);
    const hero = waitingTodayHeader(dateTitle, finished?.code || code);
    let action = "", heading = "", instructions = "";
    if (!s.start) {
      heading = "Fitness";
      instructions = "Le cycle de 12 semaines commence le lundi de votre choix.";
      action = Fit.isMonday(today()) ? btn("start", "Activer le cycle", true) : "<p>Activation possible le lundi.</p>";
    } else if (currentWeek < 0) {
      heading = "Cycle à venir";
      instructions = "Vérifiez la date du téléphone.";
    } else if (currentWeek > 12) heading = "Cycle terminé";
    else if (finished) {
      heading = "Séance terminée";
      instructions = (finished.freeName || label(finished.code)) + " · Enregistrée dans l’historique";
      // History is consulted only from its calendar.
    } else if (code) {
      const canceled = dismissed?.date === today() && dismissed.code === code;
      heading = canceled ? "Séance annulée" : "Prêt à s’entraîner";
      action = btn("detail:" + code, "Ouvrir " + label(code), true);
    } else heading = "Repos recommandé";
    const choose = "";
    // A completed primary workout is not repeated by default; no chooser before G1–G3.
    return hero + `<div class="card cancelled-session-card${finished ? " phase4-completed phase5-completed" : ""}"><div>${finished ? '<span class="phase5-completed-icon" aria-hidden="true">'+icon("check")+'</span>' : ""}<h2 class="section-title">${E(heading)}</h2>
      ${instructions ? `<div class="small muted">${E(instructions)}</div>` : ""}</div>
      ${action || choose ? `<div class="phase3-home-actions">${finished ? choose+action : action+choose}</div>` : ""}</div>`;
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
    if (draft) for (const e of draft.exercises)
      Object.assign(e, s.settings[code + ":" + e.id]);
    const begin = canStart(code) ? btn("begin:" + code, completedOn(code) ? "Recommencer" : "Commencer", true) : "";
    const cover = code.startsWith("G1") ? "card-g1-maquette-finale-v24254.png" :
      code.startsWith("G2") ? "card-g2-maquette-finale-v24254.png" :
      code.startsWith("G3") ? "card-g3-official.jpg" :
      code.startsWith("ATH") ? "card-ath-official.jpg" : "card-fm-official.jpg";
    const hero = `<header class="session-header ${/^G[123]/.test(code) ? "session-hero-" + code.slice(0, 2).toLowerCase() : ""}" style="--session-image:url('./assets/${cover}')">
      <div class="session-header__content"><div class="backline">
        <button class="backlink" data-do="back">${icon("arrowleft")} ${names[tab]}</button></div>
        <div class="session-title">${E(label(code))}</div><div class="session-group">${E(sessionGroups(code))}</div>
      </div></header>`;
    return (
      hero + begin +
      (draft
        ? `<div class="panel session-list">${draft.exercises.map((e, i) => exercise(e, i, code)).join("")}</div>`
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
    const title = guide === "M" ? "Mobilité" : "Circuit " + guide;
    const image = Object.hasOwn(asset, x.name) && !g.done
      ? `<img class="guide-visual" src="./assets/guide/${asset[x.name]}.jpg" alt="">` : "";
    const target = (step) => `${step.n} ${step.seconds ? "secondes" : "répétitions"}`;
    const stepIndex = g.index % g.steps.length;
    const configurable = !g.index && !g.since && !g.elapsed && !guidePreparation;
    return `<div class="v2418-guide">
      <div class="v2418-guide-card" role="dialog" aria-modal="true" aria-label="${E(title)}">
        <div class="guide-heading"><div><div class="guide-eyebrow">SÉANCE GUIDÉE</div><h2>${E(title)}</h2></div>
          <button class="btn guide-close" data-do="endGuide">Fermer</button></div>
        <div class="guide-active"><div class="guide-eyebrow">${g.done ? "TERMINÉ" : g.resting ?
          "RÉCUPÉRATION" : `MOUVEMENT ${stepIndex + 1} / ${g.steps.length}`}</div>
          <h3 aria-live="polite">${E(g.done ? "Séance terminée" : x.name)}</h3>
          ${g.done ? "" : `<div class="guide-target">${target(x)} · Amplitude confortable</div>`}${image}</div>
        <div class="guide-time"><div class="guide-eyebrow" id="guide-phase"></div>
          <div id="timer" class="v2418-guide-clock"></div>
          <div class="guide-elapsed"><span>Temps écoulé</span><strong id="guide-elapsed-value"></strong>
            <span id="guide-elapsed-goal"></span></div></div>
        ${g.done ? `<div class="guide-finish-summary"><h3>Bilan</h3><p>${E(summary(g))}</p></div>` : ""}
        <details class="guide-details"${guideDetailsOpen ? " open" : ""}><summary>Voir le déroulement <span>${g.steps.length} mouvements</span></summary>
          <div class="guide-list">${g.steps.map((step, index) =>
            `<div class="guide-list-item ${index === stepIndex && !g.done ? "active" : ""} ${index < stepIndex ? "past" : ""}">
              <span class="guide-list-no">${index + 1}</span><div class="guide-list-text">
              <b>${E(step.name)}</b><small>${target(step)}</small></div></div>`).join("")}</div></details>
        ${configurable ? `<div class="guide-config"><details><summary>Paramètres</summary>
          ${grid((guide === "M" ? "" : field("Repos entre tours (s)", "pause", g.rest)) +
            g.steps.map((step, index) => field(step.name + (step.seconds ? " (s)" : ""), "step:" + index, step.n)).join(""))}</details></div>` : ""}
        <label class="guide-check"><input type="checkbox" data-field="guideVoice" ${voice ? "checked" : ""}> Coach vocal français</label>
        <div class="v2418-guide-actions" role="group" aria-label="Commandes de séance">
          ${g.done ? btn("endGuide", "Retour à la séance", true) :
            btn("play", g.since || guidePreparation ? "Pause" : g.elapsed ? "Reprendre" : "Démarrer", true) +
            `<button class="btn" data-do="next" ${!g.since ? "disabled" : ""}>Exercice terminé</button>
            <button class="btn guide-abandon" data-do="endGuide">Fin et récapitulatif</button>`}</div>
      </div></div>`;
  }
  function guideClock(seconds) {
    const t = Math.max(0, Math.ceil(seconds));
    return String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0");
  }
  function setVoice(enabled, g) {
    voice = enabled;
    localStorage.setItem("fitness-voice-2027", voice ? "on" : "off");
    if (voice) speak(g ? current(g).name : "Instructions vocales activées");
    else window.speechSynthesis?.cancel();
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
    previous = null;
    speak(g.done ? "Terminé" : current(g).name);
    save();
    render();
  }
  let previous, spokenTransitionEnd, guideDetailsOpen = false, guidePreparation = 0;
  let warmupAudio;
  function prepareWarmupSound() {
    try {
      const Audio = window.AudioContext || window.webkitAudioContext;
      if (!Audio) return;
      warmupAudio ??= new Audio();
      void warmupAudio.resume().catch(() => {});
    } catch (_) {}
  }
  function signalWarmupEnd() {
    navigator.vibrate?.([180, 90, 180]);
    if (warmupAudio?.state !== "running") return;
    const tone = warmupAudio.createOscillator(), gain = warmupAudio.createGain();
    const at = warmupAudio.currentTime;
    tone.frequency.value = 740;
    gain.gain.setValueAtTime(0.13, at);
    gain.gain.exponentialRampToValueAtTime(0.001, at + 0.6);
    tone.connect(gain).connect(warmupAudio.destination);
    tone.start(at);
    tone.stop(at + 0.6);
  }
  function warmupDialog(w) {
    const running = w.since !== null;
    return `<dialog class="modal-overlay fitness-overlay" data-warmup aria-labelledby="warmup-title"><div class="modal phase2-warmup">
      <h3 id="warmup-title">Échauffement</h3><div id="warmup-clock" class="finish-title" role="timer"></div>
      <p id="warmup-status" role="status">${running ? "En cours" : w.elapsed ? "En pause" : "5 minutes"}</p>
      <div class="modal-actions">${btn(running ? "warmup:pause" : "warmup:run", running ? "Pause" : w.elapsed ? "Reprendre" : "Démarrer", true)}
      ${btn("warmup:reset", "Réinitialiser")}</div>
      <button type="button" class="btn ghost block" data-do="warmup:continue">${running || w.elapsed ? "Continuer la séance" : "Passer l’échauffement"}</button></div></dialog>`;
  }
  function tick() {
    if (dayShown !== today()) {
      dayShown = today();
      void sync();
      if (!s.draft && !detail && !$("dialog[open]")) render();
    }
    const h = s.draft,
      d = h?.cardio,
      t = $("#timer");
    if (!h) return;
    const now = Date.now();
    if (h.warmup?.endedAt === null && !committing) {
      const remaining = FitnessUsage.warmupLimit - FitnessUsage.warmupElapsed(h.warmup, now);
      const clock = $("#warmup-clock");
      if (clock) clock.textContent = guideClock(Math.ceil(remaining / 1000));
      if (remaining === 0) {
        if (clock) {
          $("#warmup-status").textContent = "Échauffement terminé";
          const run = $('[data-do="warmup:run"], [data-do="warmup:pause"]');
          if (run) run.disabled = true;
        }
        if (!h.warmup.notified) {
          h.warmup.notified = true;
          FitnessUsage.changeWarmup(h.warmup, "pause", now);
          signalWarmupEnd();
          save();
        }
      }
    }
    const active = FitnessUsage.pending(h);
    const panel = $("#exercise-transition");
    if (panel && active && !committing) {
      const remaining = FitnessUsage.countdown(active, now);
      const seconds = remaining.ready ? Math.floor(remaining.milliseconds / 1000) :
        Math.ceil(-remaining.milliseconds / 1000);
      panel.classList.toggle("is-waiting", remaining.ready);
      $("#transition-clock").textContent = (remaining.ready ? "+" : "") + guideClock(seconds);
      const label = $("#transition-label");
      const phase = remaining.ready ? "Attente supplémentaire" : "Récupération";
      if (label.textContent !== phase) label.textContent = phase;
      if (remaining.ready && spokenTransitionEnd !== active.startedAt) {
        spokenTransitionEnd = active.startedAt;
        speak("Récupération terminée");
      }
      panel.querySelector("button").disabled = !remaining.ready;
    }
    const counters = all("[data-duration]");
    if (counters.length) {
      try {
        const measured = FitnessUsage.durations(h, now);
        for (const counter of counters)
          counter.textContent = FitnessUsage.durationLabel(measured[counter.dataset.duration]);
      } catch (_) {
        for (const counter of counters) counter.textContent = "—";
      }
    }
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
      const g = h.guides[guide];
      if (guidePreparation) {
        const left = Math.ceil((guidePreparation - Date.now()) / 1000);
        if (left > 0) {
          t.textContent = guideClock(left);
          $("#guide-phase").textContent = "PRÉPARATION";
          $("#guide-elapsed-value").textContent = guideClock(g.elapsed);
          if (previous !== left) {
            previous = left;
            speak(String(left));
          }
          return;
        }
        g.since = guidePreparation;
        guidePreparation = 0;
        previous = null;
        speak(current(g).name);
        save();
        render();
        return;
      }
      const x = current(g),
        n = elapsed(g),
        left = Math.ceil(x.n - n + g.mark);
      t.textContent = guideClock(x.seconds && !g.done ? left : n - g.mark);
      $("#guide-elapsed-value").textContent = guideClock(n);
      $("#guide-elapsed-goal").textContent = n >= 1200 && guide !== "M" ? "20 min atteintes" : summary(g);
      $("#guide-phase").textContent = g.done ? "TERMINÉ" : !g.since ?
        (n > 0 ? "EN PAUSE" : "PRÊT") : g.resting ? "REPOS" : "EN COURS";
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
    } else if (d?.runningSince === null && C.current(d))
      t.textContent = time(C.current(d).seconds - d.elapsed);
  }
  function render() {
    const h = s.draft;
    const active = tab === "today" && h;
    const oldGuide = $(".v2418-guide-card");
    const guideScroll = oldGuide?.scrollTop || 0;
    const guideFocus = oldGuide?.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    const previousEditor = $("dialog[data-workout-editor]");
    const editorScroll = previousEditor?.querySelector(".modal").scrollTop || 0;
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
    const sessionPreview = detail && detail !== "freePlan" && detail !== "free";
    let headerMarkup = waiting || performanceDetail || sessionPreview || (active && guide)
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
              ? "Organisation des séances"
              : tab === "history"
                ? "Historique des séances"
                : tab === "progress"
                  ? "Suivi des performances"
                  : s.start && week() > 0
                    ? "Semaine " + Math.min(week(), 12) + " / 12"
                    : "Cycle G",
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
              ? "program-header phase5-main-header"
              : (tab === "history" || tab === "progress") ? "compact phase5-main-header" : "compact",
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
                    : insights.history(recap);
    document.body.classList.toggle("lock-program-home", programHome);
    app.innerHTML = `<main class="app ${programHome ? "app-program-home" : waiting ? "app-today-waiting" : ""}"><section class="screen ${screenClass}">${headerMarkup}${error ? card(E(error) + btn("export", "Exporter")) : ""}${body}</section></main>`;
    const guideCard = $(".v2418-guide-card");
    if (guideCard) {
      guideCard.scrollTop = guideScroll;
      if (!oldGuide || guideFocus) {
        const focus = [...guideCard.querySelectorAll("[data-do]")].find((item) => item.dataset.do === guideFocus);
        (focus || guideCard.querySelector(".guide-close")).focus({ preventScroll: true });
      }
      guideCard.querySelector(".guide-details").addEventListener("toggle", (event) => {
        guideDetailsOpen = event.target.open;
      });
    }
    $(".bottom-nav").inert = !!guideCard;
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
      dialog.addEventListener("click", (event) => {
        if (event.target === dialog) closeExercise();
      });
      dialog.showModal();
      if (previousEditor?.dataset.workoutEditor === dialog.dataset.workoutEditor)
        dialog.querySelector(".modal").scrollTop = editorScroll;
    }
    all("[data-tab]").forEach((b) =>
      b.classList.toggle("on", b.dataset.tab === tab),
    );
    all("[data-open-comp]").forEach(
      (b) => {
        b.dataset.do = "detail:" + b.dataset.openComp;
        b.classList.toggle("on", plan().includes(b.dataset.openComp));
      },
    );
    all("[data-session-card]").forEach(
      (b, i) => (b.dataset.do = "detail:" + (plan()[i] || engine.plan(1)[i])),
    );
    if ($("#verify-backup")) $("#verify-backup").onchange = fileCheck;
    if ($("#import"))
      $("#import").onchange = (e) => restore(e.target.files[0]).catch(report);
    if (active && h.warmup?.endedAt === null) {
      app.insertAdjacentHTML("beforeend", warmupDialog(h.warmup));
      const dialog = $("dialog[data-warmup]");
      dialog.addEventListener("cancel", (event) => event.preventDefault());
      dialog.showModal();
    }
  }
  function closeExercise(discard = false) {
    const index = exerciseOpen;
    if (discard && s.draft?.exercises[index]) {
      const exercise = s.draft.exercises[index];
      if((exercise.inputBarKind||exercise.inputLoadMode||exercise.sets.some(set=>set.input))&&!confirm("Abandonner cette saisie non enregistrée ?"))return;
      exercise.sets.forEach((set) => delete set.input);
      delete exercise.goal;
      delete exercise.inputLoadMode;
      delete exercise.inputBarKind;
      save();
    }
    exerciseOpen = -1;
    if (history.state?.fitnessOverlay === "exercise") history.back();
    render();
    tick();
    $(`[data-workout-card="${index}"] button[data-do^="exercise:"]`)?.focus({ preventScroll: true });
  }
  function leave() {
    exerciseOpen = -1;
    if (guide) {
      pause(s.draft.guides[guide]);
      guide = "";
      guideDetailsOpen = false;
      guidePreparation = 0;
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
  function freePlans(){
  const plans=s.freePlans||[];
  return '<h2 class="section-title">Séances personnalisées</h2>'+
    `<div class="card phase4-plans">${btn("editPlan:new","Créer une séance",true)}
    ${plans.length?plans.map(p=>`<div class="ephemeral-row"><div><b>${E(p.name)}</b><span>${p.ids.length} exercice(s)</span></div>
      <div class="ephemeral-actions">${canStart("LIBRE")?btn("openPlan:"+p.id,"Démarrer"):""}
      ${btn("editPlan:"+p.id,"Modifier")}${btn("deletePlan:"+p.id,"Supprimer")}</div></div>`).join(""):
      '<p class="tiny muted phase4-plan-empty">Aucune séance personnalisée enregistrée.</p>'}</div>`;
}
  let planForm;
  function planFormDirty(){
    if(detail!=="freePlan"||!planForm)return false;
    const saved=(s.freePlans||[]).find(x=>x.id===planForm.id);
    return JSON.stringify([planForm.name,planForm.ids,planForm.prescriptions])!==JSON.stringify([saved?.name||"",saved?.ids||[],saved?.prescriptions||{}]);
  }
  function allowPlanLeave(){return !planFormDirty()||confirm("Abandonner les modifications non enregistrées de cette séance personnalisée ?");}
  function planGroupsAvailable(){
  const groups=new Set(Object.values(engine.catalog).map(FitnessInsights.groupOf));
  return ["Pectoraux","Dos","Épaules","Biceps","Triceps","Jambes","Abdos","Autres"].filter(g=>groups.has(g));
}
  function freePlanEditor(){
  if(planForm?.id!==freePlanEdit){
    const saved=(s.freePlans||[]).find(x=>x.id===freePlanEdit);
    planForm={id:freePlanEdit,name:saved?.name||"",ids:[...(saved?.ids||[])],prescriptions:structuredClone(saved?.prescriptions||{}),group:""};
  }
  const form=planForm,title=form.id==="new"?"Créer une séance personnalisée":"Modifier la séance personnalisée";
  const available=Object.values(engine.catalog).filter(e=>FitnessInsights.groupOf(e)===form.group).sort((a,b)=>a.name.localeCompare(b.name,"fr"));
  const catalog=form.group?
    `<div class="phase4-builder-toolbar">${btn("planGroups","Retour aux groupes")}${btn("planSelection","Ma séance ("+form.ids.length+")")}</div>
    <h3 class="section-title">${E(form.group)}</h3><div class="phase4-builder-exercises">${available.map(e=>{
      const chosen=form.ids.includes(e.id);
      return `<button type="button" class="phase4-builder-exercise${chosen?" is-chosen":""}" data-do="togglePlanExercise:${E(e.id)}" aria-pressed="${chosen}">
        ${thumb(e.id,false)}<span><b>${E(e.name)}</b><small>${E(FitnessInsights.groupOf(e))}</small></span><span class="phase4-builder-choice">${icon(chosen?"check":"plus")}<small>${chosen?"Ajouté":"Ajouter"}</small></span></button>`;
    }).join("")}</div>`:
    `<h3 class="section-title">Groupes musculaires</h3><div class="phase4-builder-groups">${planGroupsAvailable().map(g=>{
      const count=form.ids.filter(id=>FitnessInsights.groupOf(engine.catalog[id])===g).length;
      return `<button type="button" class="phase4-builder-group" data-do="planGroup:${E(g)}"><span>${E(g)}${count?`<small>${count} sélectionné(s)</small>`:""}</span>${icon("chevron")}</button>`;
    }).join("")}</div>`;
  const selected=`<div id="phase4-plan-selection"><h3 class="section-title">Ma séance · ${form.ids.length} exercice(s)</h3>
    ${form.ids.length?form.ids.map((id,i)=>{
      const e=engine.catalog[id],config=form.prescriptions[id]||e;
      return `<div class="phase3-plan-picked phase4-plan-picked"><div class="phase4-picked-heading">
        ${thumb(id,false)}<b>${i+1}. ${E(e.name)}</b><div class="ephemeral-order-tools">
        <button type="button" class="backlink" data-do="movePlan:${i}:-1" aria-label="Monter ${E(e.name)}" ${i===0?"disabled":""}>↑</button>
        <button type="button" class="backlink" data-do="movePlan:${i}:1" aria-label="Descendre ${E(e.name)}" ${i===form.ids.length-1?"disabled":""}>↓</button>
        <button type="button" class="backlink" data-do="removePlanExercise:${i}" aria-label="Retirer ${E(e.name)}">×</button></div></div>
        <div class="param-grid">${[["Séries","sets",1,16],["Rép. min.","minReps",1,999],["Rép. max.","maxReps",1,999],["Repos (s)","restSeconds",1,120]].map(([label,key,min,max])=>
          `<label class="field">${label}<input type="number" inputmode="numeric" min="${min}" max="${max}" data-plan-config="${key}" data-exercise-id="${E(id)}" value="${E(config[key])}"></label>`).join("")}</div></div>`;
    }).join(""):'<p class="small muted">Ajoutez les exercices dans l’ordre souhaité.</p>'}</div>`;
  return btn(form.group?"planGroups":"back","Retour")+`<div class="card phase4-builder"><h2>${title}</h2>
    ${field("Nom de la séance","planName",form.name,"text",'maxlength="80"')}
    ${catalog}${selected}<div class="modal-actions">${btn("savePlan","Enregistrer la séance",true)}</div></div>`;
}
  function displayTime(stamp) {
    return new Date(stamp).toLocaleTimeString("fr-FR", {
      hour: "2-digit",
      minute: "2-digit",
    });
  }
  function workoutTimes(h, focus) {
    const initial = h.reportedStart || displayTime(h.startedAt);
    const timeField = (id, label, value, placeholder) =>
      `<div class="field"><label for="${id}-edit">${label}</label>
        <input type="text" inputmode="numeric" maxlength="5" placeholder="${placeholder}" id="${id}-edit"
        data-field="time:${id}" value="${E((value || "").replace(":", "h"))}" ${focus === id ? "autofocus" : ""}></div>`;
    return `<div class="modal"><h3>Horaires de la séance</h3><p>Saisissez directement l’heure, par exemple 11h25 ou 11:25.</p>
      ${grid(timeField("start", "Heure de début", initial, "11h25") + timeField("end", "Heure de fin", h.reportedEnd, "12h40"))}
      <button class="btn block" data-do="timeNow:${focus}" style="margin-top:8px">Maintenant</button>
      <div class="time-error" id="time-error"></div>
      <div class="modal-actions">${btn("close", "Annuler")}${btn("saveTimes", "Valider", true)}</div></div>`;
  }
  function timeInput(raw) {
    const match = raw.trim().toLowerCase().replace(/\s+/g, "").match(/^(\d{1,2})(?:h|:)?(\d{2})$/);
    if (!match || +match[1] > 23 || +match[2] > 59) return "";
    return match[1].padStart(2, "0") + ":" + match[2];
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
            throw Error("Fichier Fitness incompatible ou endommagé.");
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
        "Fitness",
      ];
      const exercises = h.exercises.filter((e) => series(e));
      if (!exercises.length) entries.push(info);
      else
        for (const e of exercises)
          entries.push([...info, e.name, series(e), FitnessUsage.plates(e) ? "kg de disques par côté" : bases[e.loadBasis]]);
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
  function start(code, preset, freeId) {
    if (!canStart(code)) throw Error("Séance indisponible");
    const k = code.at(-1);
    const h =
      code === "LIBRE"
        ? S.start(code, Date.now(), preset?.ids[0] || freeId)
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
      if (FitnessUsage.bar(e) && s.barModes?.[e.id] === "plates") e.loadMode = "plates";
      const custom = preset?.prescriptions?.[e.id];
      if (custom) {
        e.customPrescription = { ...custom };
        e.target = `${custom.minReps}–${custom.maxReps}`;
        e.restSeconds = custom.restSeconds;
        e.sets = Array.from({length:custom.sets}, () => ({ reps:null, load:null }));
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
    s.draft = { ...h, date: today(), week: week(),
      warmup: { since: null, elapsed: 0, endedAt: null, notified: false } };
    exerciseOpen = -1;
    tab = "today";
    leave();
  }
  function finish() {
    const h = structuredClone(s.draft);
    if (h.exercises.some((e) => e.inputBarKind || e.inputLoadMode || e.sets.some((x) => x.input)))
      throw Error("Validez les séries en cours avant de terminer.");
    if (!hasWork(h)) throw Error("Aucun exercice enregistré");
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
    h.durations = FitnessUsage.durations(h);
    verifyCycle({ ...s, draft: null, logs: s.logs.concat(h) });
    s.logs.push(h);
    guide = "";
    s.draft = null;
    leave();
    tab = "history";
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
        throw Error("Fichier Fitness incompatible ou endommagé.");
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
    download("fitness-" + today() + ".json", text, "application/json");
  }
  let committing = false;
  const overlayBaselines=new WeakMap(),zoomClosers=new WeakMap();
  const topDialog=()=>all("dialog[open]").at(-1);
  function overlayFields(dialog){
    const fields=new Map();
    for(const el of dialog.querySelectorAll("input,select,textarea")){
      if(el.readOnly||el.disabled||el.type==="hidden")continue;
      const key=el.dataset.field||el.dataset.equipmentId&&"eq:"+el.dataset.equipmentId||
        el.dataset.priorityMuscle&&"priority:"+el.dataset.priorityMuscle;
      if(key)fields.set(key,JSON.stringify(el.type==="checkbox"?el.checked:el.type==="file"?[...el.files||[]].map(f=>[f.name,f.size,f.lastModified]):el.value));
    }
    return fields;
  }
  function markOverlaySaved(dialog,prefix){
    if(!dialog)return;
    const next=overlayFields(dialog),old=overlayBaselines.get(dialog);
    if(!prefix||!old){overlayBaselines.set(dialog,next);return;}
    for(const key of old.keys())if(key.startsWith(prefix))old.delete(key);
    for(const [key,val] of next)if(key.startsWith(prefix))old.set(key,val);
  }
  function overlayDirty(dialog){
    if(dialog?.dataset.overlay==="equipment")return equipmentDirty();
    const before=overlayBaselines.get(dialog);
    if(!before)return false;
    return [...overlayFields(dialog)].some(([key,val])=>before.has(key)&&before.get(key)!==val);
  }
  function allowOverlayClose(dialog){
    return !overlayDirty(dialog)||confirm("Abandonner les modifications non enregistrées ?");
  }
  function closeOverlayRequest(dialog){
    if(!dialog)return;
    if(dialog.dataset.overlay==="equipment"&&equipmentBack())return;
    if(dialog.querySelector(".fullscreen-sheet")){
      dialog.querySelector("[data-zoom-close]")?.click();return;
    }
    if(allowOverlayClose(dialog))dialog.close();
  }
  function openOverlay(kind, markup, classes = "modal-overlay fitness-overlay") {
    const parent=topDialog();
    const dialog = document.createElement("dialog");
    dialog.className = classes;
    dialog.dataset.overlay = kind;
    dialog.dataset.navId = crypto.randomUUID();
    dialog.innerHTML = markup;
    const title = dialog.querySelector("h3");
    if (title) dialog.setAttribute("aria-label", title.textContent);
    markOverlaySaved(dialog);
    dialog.onclose = () => {
      dialog.remove();
      if(kind==="sheet"&&parent?.dataset.overlay==="muscles"&&parent.open)muscleDialog();
      if (history.state?.fitnessOverlayId === dialog.dataset.navId) history.back();
    };
    dialog.addEventListener("cancel", event=>{
      event.preventDefault();
      closeOverlayRequest(dialog);
    });
    dialog.addEventListener("click", (event) => {
      if (event.target === dialog) closeOverlayRequest(dialog);
    });
    if(parent)history.replaceState({...history.state,...navState()},"");
    else rememberNavigation();
    app.append(dialog);
    history.pushState({ ...navState(), fitnessOverlay: kind,fitnessOverlayId:dialog.dataset.navId }, "");
    dialog.showModal();
    return dialog;
  }
  function applyOverlay(dialog) {
    // When a sub-sheet is opened over a parent, return to that parent instead of
    // redrawing the entire application and losing its position.
    if(dialog&&all("dialog[open]").some(d=>d!==dialog&&d.dataset.overlay)){
      markOverlaySaved(dialog);dialog.close();return;
    }
    history.replaceState(navState(), "");
    dialog?.close();
    render();
  }
  function openPeriodPicker(target, year) {
    const markup = insights.periodPicker(target, year);
    if (!markup) {
      render();
      return;
    }
    const current = $('dialog[data-overlay="period"] .modal');
    if (current) {
      current.innerHTML = markup;
      current.querySelector("button")?.focus();
      return;
    }
    openOverlay("period", `<div class="modal">${markup}</div>`);
  }
  let equipmentScan=null;
  function cancelEquipmentScan(){
    equipmentScan?.abort();
    equipmentScan=null;
  }
  function equipmentPhotoMarkup(){
    return '<details class="card" data-equipment-photo><summary>Photographier les charges</summary>'+
      '<p class="tiny muted">Cadrez une seule colonne de poids en kg, sans les numéros de plaques ni la colonne en livres. Vérifiez chaque valeur avant de la conserver.</p>'+
      '<div class="equipment-photo-actions"><label class="btn ghost">Prendre une photo<input type="file" accept="image/*" capture="environment" data-field="equipmentCamera"></label>'+
      '<label class="btn ghost">Importer depuis la galerie<input type="file" accept="image/*" data-field="equipmentPhoto"></label></div>'+
      '<p class="tiny muted" data-photo-name aria-live="polite">Aucune photo sélectionnée</p>'+
      '<img data-ocr-preview alt="Photo de la colonne" hidden style="max-width:100%;max-height:240px;object-fit:contain">'+
      select("equipmentCrop",{all:"Colonne entière",left:"Moitié gauche",right:"Moitié droite"},"all","Zone à lire")+
      '<label class="field"><span><input type="checkbox" data-field="equipmentKg"> Je confirme que cette colonne est en kg.</span></label>'+
      btn("equipmentScan","Lire la photo",true)+' <span class="tiny muted" data-ocr-status role="status" aria-live="polite"></span>'+
      '<div data-ocr-review hidden><h3>Charges détectées · à vérifier</h3>'+
      field("Liste à corriger (kg)","equipmentDetected","","text")+
      '<p class="tiny muted" data-ocr-rejected></p>'+
      '<details><summary>Texte lu sur la photo</summary><pre data-ocr-raw style="white-space:pre-wrap;overflow-wrap:anywhere"></pre></details>'+
      '<label class="field"><span><input type="checkbox" data-field="equipmentOCRConfirmed"> J’ai vérifié toutes les charges de la liste.</span></label>'+
      btn("equipmentUseScan","Utiliser cette liste")+'</div>'+
      '<p class="tiny muted">La photo est traitée sur cet appareil. Si la lecture échoue, saisissez les charges manuellement.</p></details>';
  }
  async function scanEquipmentPhoto(){
    const dialog=$('dialog[data-overlay="equipment"]');
    const panel=dialog?.querySelector("[data-equipment-photo]");
    if(!panel)return;
    const photo=panel.querySelector('[data-field="equipmentPhoto"]').files?.[0]||panel.querySelector('[data-field="equipmentCamera"]').files?.[0];
    const status=panel.querySelector("[data-ocr-status]");
    if(!photo){status.textContent="Sélectionnez une photo.";return;}
    if(!panel.querySelector('[data-field="equipmentKg"]').checked){status.textContent="Confirmez la colonne en kg.";return;}
    cancelEquipmentScan();
    const ctrl=new AbortController();equipmentScan=ctrl;
    const active=()=>equipmentScan===ctrl&&!ctrl.signal.aborted&&panel.isConnected;
    const review=panel.querySelector("[data-ocr-review]");
    review.hidden=true;
    const scanButton=panel.querySelector('[data-do="equipmentScan"]');
    scanButton.disabled=true;
    const cropKey=panel.querySelector('[data-field="equipmentCrop"]').value;
    const crop=cropKey==="left"?{x:0,y:0,w:.5,h:1}:cropKey==="right"?{x:.5,y:0,w:.5,h:1}:undefined;
    status.textContent="Préparation de la lecture…";
    try{
      const result=await FitnessLoadOCR.recognize(photo,{crop,signal:ctrl.signal,onProgress:m=>{
        if(active())status.textContent=m.status==="recognizing text"?
          "Lecture : "+Math.round((m.progress||0)*100)+" %":"Préparation du moteur de lecture…";
      }});
      if(!active())return;
      panel.querySelector('[data-field="equipmentDetected"]').value=FitnessLoadOCR.format(result.loads);
      panel.querySelector("[data-ocr-raw]").textContent=result.text;
      panel.querySelector("[data-ocr-rejected]").textContent=result.rejected.length?
        result.rejected.length+" ligne(s) ambiguë(s) non retenue(s). Vérifiez la photo.":"Comparez la liste à la photo, y compris les décimales.";
      panel.querySelector('[data-field="equipmentOCRConfirmed"]').checked=false;
      review.hidden=false;
      status.textContent=result.loads.length?result.loads.length+" charge(s) à vérifier.":"Aucune charge certaine. Corrigez la liste ou reprenez la photo.";
    }catch(e){if(active())status.textContent="Lecture indisponible : "+e.message;}
    finally{if(active()){scanButton.disabled=false;equipmentScan=null;}}
  }
  const equipmentLibrary = () => s.equipment || FitnessEquipment.empty();
  const equipmentNames = {...FitnessEquipment.kinds,cable:"Machines et poulies à goupille",stack:"Machines et poulies à goupille"};
  function equipmentLoadPicker(loads){
    return '<div class="equipment-picker">'+
      '<div class="equipment-range">'+field("Min. (kg)","equipmentMin",loads[0]??"")+field("Max. (kg)","equipmentMax",loads.at(-1)??"")+field("Incrément (kg)","equipmentStep",2.5)+'</div>'+
      btn("equipmentGenerate","Générer les charges")+
      '<div data-equipment-chips class="equipment-chips"></div>'+
      '<div class="equipment-add">'+field("Ajouter un poids (kg)","equipmentExtra","")+btn("equipmentAddLoad","Ajouter")+'</div>'+
      '<details class="equipment-manual"><summary>Saisir ou coller une liste de charges</summary>'+
      field("Charges (kg)","equipmentLoads",loads.join("; ").replace(/\./g,","),"text")+
      '<p class="tiny muted">Collez ici tous les poids séparés par des points-virgules. Exemple : 10 ; 15 ; 22,5 ; 30</p></details></div>';
  }
  function equipmentChips(){
    const host=$('[data-equipment-chips]');if(!host)return;
    const raw=value("equipmentLoads"),loads=FitnessEquipment.parseLoads(raw);
    host.innerHTML=loads?loads.map(kg=>'<button type="button" class="equipment-chip" data-do="equipmentRemoveLoad:'+kg+'" aria-label="Retirer '+E(kg.toLocaleString("fr-FR"))+' kg">'+E(kg.toLocaleString("fr-FR"))+' kg <span aria-hidden="true">×</span></button>').join(""):
      '<p class="tiny muted">'+(raw.trim()?"Liste invalide : vérifiez la saisie manuelle.":"Aucune charge ajoutée.")+'</p>';
  }
  function setEquipmentLoads(loads){
    $('[data-field="equipmentLoads"]').value=FitnessLoadOCR.format(loads);
    equipmentChips();
  }
  let equipmentForm=null,equipmentInitial=null,equipmentListScroll=0,equipmentCarry=null;
  function equipmentFields(){
    const out={};
    for(const el of $('dialog[data-overlay="equipment"]')?.querySelectorAll('[data-field]')||[]){
      if(["equipmentName","equipmentLoads","equipmentTare","equipmentDiscs","equipmentMode","equipmentMin","equipmentMax","equipmentStep","equipmentExtra"].includes(el.dataset.field))out[el.dataset.field]=el.value;
    }
    return out;
  }
  function suggestedEquipmentRows(){
    const rows=[];
    for(const code of Object.keys(engine.sessions)){
      for(const row of engine.createDraft(code).exercises){
        rows.push({...row,...s.settings[code+":"+row.id]});
      }
    }
    for(const id of Object.keys(engine.catalog)){
      const row=engine.freeDraft(id)?.exercises[0];
      if(row)rows.push({...row,...s.settings["LIBRE:"+id]});
    }
    return rows;
  }
  function equipmentSnapshot(){
    const dialog=$('dialog[data-overlay="equipment"]');
    return JSON.stringify([...dialog?.querySelectorAll('input,select,textarea')||[]]
      .filter(el=>el.dataset.field)
      .map(el=>[el.dataset.field,el.type==="file"?[...el.files||[]].map(f=>[f.name,f.size,f.lastModified]):el.type==="checkbox"?el.checked:el.value]));
  }
  function equipmentDirty(){return !!equipmentForm&&equipmentInitial!==equipmentSnapshot();}
  function equipmentBack(saved=false){
    if(!equipmentForm)return false;
    if(saved)equipmentInitial=equipmentSnapshot();
    if(history.state?.equipmentForm){history.back();return true;}
    if(equipmentDirty()&&!confirm("Abandonner les modifications non enregistrées de ce matériel ?"))return true;
    equipmentDialog();return true;
  }
  function equipmentDialog(id, type, fromHistory=false, carry=null) {
    cancelEquipmentScan();
    const lib = equipmentLibrary(), existing = lib.items.find(x=>x.id===id);
    const kind = type || existing?.type;
    const baseline=equipmentInitial;
    const editing = !!kind && Object.hasOwn(equipmentNames,kind);
    const isFixed = FitnessEquipment.fixed.includes(kind);
    const isHybrid = kind==="hybridBar";
    const list = lib.items.map(item => '<button class="card equipment-list-item" data-do="equipmentEdit:'+E(item.id)+'"><span><b>'+E(item.name)+'</b><small class="muted">'+
      E(equipmentNames[item.type])+' · '+E(item.loads?item.loads.length+" charges":item.fixedLoads?item.fixedLoads.length+" charges fixes et "+item.discs.length+" types de disques":item.discs.length+" types de disques")+
      '</small></span>'+icon("chevron")+'</button>').join("");
    const suggestions=FitnessEquipment.pendingSuggestions(lib,suggestedEquipmentRows());
    const unique=suggestions.filter(x=>x.choices.length===1),ambiguous=suggestions.filter(x=>x.choices.length>1);
    const suggestionMarkup=suggestions.length?'<section class="card equipment-suggestions"><h4>Associations suggérées</h4>'+
      (unique.length?'<p class="tiny muted">'+unique.length+' mouvement(s) avec un matériel reconnu.</p><details><summary>Voir les propositions</summary>'+
      unique.map(x=>'<p class="tiny">'+E(x.exercise.name)+' · '+E(x.choices[0].name)+'</p>').join("")+'</details>'+
      btn("equipmentAutoAssign","Associer les mouvements reconnus",true):"")+
      ambiguous.map(x=>'<div class="equipment-ambiguous"><b>'+E(x.exercise.name)+'</b>'+
      select("equipmentSuggestion:"+encodeURIComponent(x.profile),Object.fromEntries([["","Choisir le matériel"],...x.choices.map(item=>[item.id,item.name])]),"","Matériel compatible")+'</div>').join("")+'</section>':"";
    const types = Object.entries(equipmentNames).filter(([key])=>key!=="cable").map(([key,title])=>btn("equipmentNew:"+key,title)).join(" ");
    let body;
    if(editing) {
      body = '<p class="tiny muted">'+E(equipmentNames[kind])+'</p>'+
        field("Nom du matériel","equipmentName",existing?.name||"","text")+
        (existing?select("equipmentType",Object.fromEntries(Object.entries(equipmentNames).filter(([k])=>k!=="cable"||kind==="cable")),kind,"Type de matériel")+
        '<p class="tiny muted">Changez la catégorie pour corriger ce matériel. Pour un équipement physique différent, créez un nouveau matériel.</p>':"")+
        (isFixed||isHybrid?'<h4>'+ (isHybrid?"Charges fixes":"Charges disponibles") +'</h4>'+equipmentLoadPicker(existing?.loads||existing?.fixedLoads||[]):"")+
        (["cable","stack"].includes(kind)?equipmentPhotoMarkup():"")+
        (!isFixed?field(kind==="plateMachine"?"Charge à vide connue (kg)":"Poids de la barre à vide (kg)","equipmentTare",existing?.barWeight??"")+
          '<p class="tiny muted">Laissez vide si inconnue. Aucun passage automatique ne sera calculé sans cette donnée.</p>'+
          field("Disques : poids × quantité totale","equipmentDiscs",(existing?.discs||[]).map(d=>d.weight.toLocaleString("fr-FR")+" × "+d.quantity).join("; "),"text")+
          '<p class="tiny muted">Exemple : 1,25 × 2 ; 5 × 4 ; 10 × 2</p>'+
          (kind!=="plateMachine"?select("equipmentMode",{total:"Charge totale",plates:"Disques par côté"},existing?.preferredMode||"total","Affichage préféré"):""):"")+
        '<div class="modal-actions">'+btn("equipmentSave:"+kind+":"+(existing?.id||""),"Enregistrer",true)+" "+btn("equipment","Retour")+'</div>'+
        (existing?btn("equipmentDelete:"+existing.id,"Supprimer ce matériel"):"");
    } else body='<p class="tiny muted">'+lib.items.length+' équipement(s) enregistré(s)</p>'+
      (list||'<p class="muted">Aucun matériel enregistré.</p>')+suggestionMarkup+
      '<details class="equipment-types" '+(lib.items.length?"":"open")+'><summary>Ajouter un matériel</summary><div class="modal-actions">'+types+'</div></details>';
    const markup='<div class="modal equipment-page"><header class="equipment-header">'+btn(editing?"equipment":"close","← Retour")+'<h3>Mon matériel</h3></header>'+body+'</div>';
    const current=$('dialog[data-overlay="equipment"]');
    if(current){
      if(editing&&!equipmentForm)equipmentListScroll=current.querySelector(".modal")?.scrollTop||0;
      current.innerHTML=markup;
      const panel=current.querySelector(".modal");
      if(panel)panel.scrollTop=editing?0:equipmentListScroll;
    }else{
      const dialog=openOverlay("equipment",markup);
      dialog.addEventListener("close",()=>{cancelEquipmentScan();equipmentForm=null;equipmentInitial=null;equipmentListScroll=0;},{once:true});
    }
    const previous=equipmentForm;
    equipmentForm=editing?{id:existing?.id||null,type:kind}:null;
    if(carry){
      equipmentCarry=carry;
      for(const [key,val] of Object.entries(carry)){
        const el=$('[data-field="'+key+'"]');if(el)el.value=val;
      }
    }else equipmentCarry=null;
    equipmentChips();
    equipmentInitial=editing?(carry?baseline:equipmentSnapshot()):null;
    if(carry&&history.state?.equipmentForm)history.replaceState({...history.state,equipmentForm},"");
    if(editing&&current&&!previous&&!fromHistory)
      history.pushState({...navState(),fitnessOverlay:"equipment",fitnessOverlayId:current.dataset.navId,equipmentForm},"");
    if(!editing&&!fromHistory&&history.state?.equipmentForm)history.replaceState({...navState(),fitnessOverlay:"equipment",fitnessOverlayId:current?.dataset.navId},"");
  }
  function equipmentLinks(e, locked) {
    const lib=equipmentLibrary(), selection=FitnessEquipment.selection(lib,withMode(e,"total")), assigned=selection.choices;
    const choices=lib.items.filter(item=>FitnessEquipment.compatible(item,withMode(e,"total")));
    if(!choices.length)return '<p class="tiny muted">Matériel : aucun équipement compatible configuré. Disponible dans Programme → Paramètres → Mon matériel.</p>';
    return '<div class="sheet-params movement-equipment-links"><h3>Matériel associé</h3><p class="tiny muted">Sélectionnez les équipements utilisés pour ce mouvement.</p>'+
      choices.map(item=>'<label class="equipment-choice"><input type="checkbox" data-equipment-id="'+E(item.id)+'" '+
        (assigned.some(x=>x.id===item.id)?"checked ":"")+(locked?"disabled":"")+'> <span>'+E(item.name)+'</span></label>').join("")+
      (locked?"":select("equipmentPrimary",Object.fromEntries([["","Automatique si un seul matériel"],...choices.map(x=>[x.id,x.name])]),selection.item?.id||"","Matériel prioritaire"))+'</div>';
  }
  function movementChart(points,key,title,unit){
    const values=points.map(p=>p[key]);
    const usable=values.filter(Number.isFinite);
    if(usable.length<2)return '<p class="tiny muted">'+E(title)+' : deux relevés comparables nécessaires.</p>';
    const lo=Math.min(...usable),hi=Math.max(...usable),span=hi-lo||1;
    const x=i=>24+i*272/Math.max(1,values.length-1);
    const y=v=>hi===lo?48:78-60*(v-lo)/span;
    const lines=values.map((v,i)=>i&&Number.isFinite(v)&&Number.isFinite(values[i-1])?
      '<line x1="'+x(i-1)+'" y1="'+y(values[i-1])+'" x2="'+x(i)+'" y2="'+y(v)+'" stroke="currentColor" stroke-width="2" />':"").join("");
    const dots=values.map((v,i)=>Number.isFinite(v)?
      '<circle cx="'+x(i)+'" cy="'+y(v)+'" r="3" fill="currentColor"><title>'+E(points[i].date+" · "+v+" "+unit)+'</title></circle>':"").join("");
    return '<div class="movement-chart"><h4>'+E(title)+'</h4><div class="movement-axis"><span>'+E(hi.toLocaleString("fr-FR")+" "+unit)+'</span><span>'+E(lo===hi?"":lo.toLocaleString("fr-FR")+" "+unit)+'</span></div>'+
      '<svg viewBox="0 0 320 96" role="img" aria-label="'+E(title+" · "+usable.length+" relevés comparables")+'"><path d="M24 18 H296 M24 48 H296 M24 78 H296" stroke="#483a27" stroke-width="1" fill="none"/>'+lines+dots+'</svg>'+
      '<div class="movement-dates"><span>'+E(points[0].date)+'</span><span>'+E(points.at(-1).date)+'</span></div></div>';
  }
  let muscleView={period:"week",anchor:today(),key:"direct",zone:null};
  function muscleDialog(reset=false){
    if(reset){const u=insights.saveUI();muscleView={period:u.op||"week",anchor:u.oa||today(),key:"direct",zone:null};}
    const range=FitnessMuscles.period(s,muscleView.period,muscleView.anchor);
    const planRows=FitnessMuscles.planned(s,range,engine);
    const model=FitnessMuscles.aggregate(s.logs,planRows,range,s.muscleOverrides||{});
    const markup=FitnessMuscleView.render(model,muscleView,range,E,btn,!!s.start);
    const dialog=$('dialog[data-overlay="muscles"]');
    if(dialog){
      const scroll=reset?0:(dialog.querySelector(".modal")?.scrollTop||0);
      dialog.innerHTML=markup;
      dialog.querySelector(".modal").scrollTop=scroll;
    }else {const opened=openOverlay("muscles",markup);opened.querySelector(".modal").scrollTop=0;}
  }
  function muscleAnatomyMarkup(e,open=false){
    const map=FitnessMuscles.mapping(e.id,s.muscleOverrides||{});
    const names=ids=>ids.map(id=>FitnessMuscles.zones[id][0]).join(" · ")||"À renseigner";
    const advice={
      chestUpper:"Pour un développé incliné, une inclinaison modérée du banc est généralement un bon repère ; adapter à la mobilité et au confort.",
      chest:"Contrôler la trajectoire et l’amplitude ; garder une position stable sans forcer une amplitude douloureuse.",
      frontDelt:"Contrôler la trajectoire du bras et éviter de compenser par une extension excessive du dos.",
      sideDelt:"Guider l’élévation avec le bras, sans élan ni haussement forcé de l’épaule.",
      rearDelt:"Contrôler l’ouverture du bras sans transformer le mouvement en tirage avec élan.",
      lats:"Privilégier une trajectoire maîtrisée du coude et éviter les compensations du tronc.",
      midBack:"Contrôler le retour et la position des omoplates sans rechercher une amplitude forcée.",
      lowTrap:"Contrôler l’élévation du bras et le mouvement des omoplates.",
      biceps:"Limiter l’élan et contrôler la flexion puis le retour du coude.",
      brachialis:"Garder une prise confortable et contrôler le mouvement du coude.",
      triceps:"Contrôler l’extension du coude, avec une position stable et confortable du bras.",
      quads:"Contrôler la flexion et l’extension du genou dans une amplitude confortable.",
      hamstrings:"Garder une trajectoire maîtrisée et une amplitude adaptée au mouvement.",
      glutes:"Contrôler l’extension de hanche sans compensation excessive du bas du dos.",
      gastro:"Contrôler la montée et la descente du talon sans rebond.",
      soleus:"Contrôler la montée et la descente du talon, sans rebond.",
      abs:"Contrôler le mouvement sans tirer sur la nuque ni utiliser d’élan.",
      obliques:"Contrôler le mouvement du tronc sans à-coups ni amplitude forcée.",
      hipFlexors:"Éviter le balancement et adapter le mouvement du bassin à l’objectif.",
      adductors:"Contrôler l’amplitude de hanche sans forcer les extrémités.",
      abductors:"Stabiliser le bassin et éviter les compensations du tronc."
    };
    const specific=e.id==="ex-developpe-incline-avec-halteres"?advice.chestUpper:
      (map.direct[0]==="chestUpper"?"Contrôler la trajectoire ascendante du bras et choisir une amplitude confortable.":advice[map.direct[0]]);
    const known=FitnessMuscles.hasReference(e.id);
    return '<details class="movement-anatomy card" '+(open?"open":"")+'><summary>Analyse musculaire</summary>'+
      FitnessMuscleView.movement(map,E)+
      '<div class="anatomy-legend"><span><i class="direct"></i>Travail principal</span><span><i class="indirect"></i>Travail secondaire</span></div>'+
      '<h4>Muscles principaux</h4><p>'+E(names(map.direct))+'</p>'+
      '<h4>Muscles secondaires</h4><p>'+E(map.indirect.length?names(map.indirect):"Aucun attribué")+'</p>'+
      (map.direct.length?'<h4>Fonction du mouvement</h4><p>Travail principalement orienté vers '+E(names(map.direct).toLowerCase())+'.</p>':"")+
      (specific?'<h4>Repère biomécanique</h4><p>'+E(specific)+'</p>':"")+
      (map.note?'<p class="tiny muted">'+E(map.note)+'</p>':"")+
      '<p class="tiny muted">'+(map.custom?"Classification personnalisée conservée.":"Référence anatomique indicative.")+' Le schéma indique les rôles, pas une mesure de recrutement.</p>'+
      (known?"":'<details><summary>Renseigner la répartition</summary><p class="tiny muted">Mouvement non référencé : renseignez les muscles concernés. Cette classification recalcule les statistiques sans modifier les performances.</p>'+
      Object.entries(FitnessMuscles.zones).map(([id,z])=>select("muscleRole-"+id,{none:"Non attribué",direct:"Principal",indirect:"Secondaire"},map.direct.includes(id)?"direct":map.indirect.includes(id)?"indirect":"none",z[0])).join("")+
      '<div class="modal-actions">'+btn("muscleSave:"+e.id,"Enregistrer",true)+' '+btn("muscleReset:"+e.id,"Référence d’origine")+'</div></details>')+'</details>';
  }
  function historicalEquipmentMarkup(row,code,item,scope="current"){
    const groups=FitnessMovement.reconcileGroups(row,rawObservations(),s.equipmentReconciliations||[]);
    const format=o=>E(o.date.split("-").reverse().join("/"))+' · '+E(label(o.code))+' · '+o.sets.length+' séries · '+E(series(o)||"Partiel");
    if(scope==="confirmed"){
      if(!groups.confirmed.length)return "";
      return '<details class="movement-confirmed-history"><summary>Associations historiques confirmées · '+groups.confirmed.length+'</summary>'+
        groups.confirmed.map(o=>'<div class="reconcile-confirmed"><span>'+format(o)+'<small>'+E(o.equipmentName)+'</small></span><button class="btn ghost" data-do="reconcileUndo" data-exercise-id="'+E(row.id)+'" data-session-code="'+E(code)+'" data-reconcile-key="'+E(FitnessMovement.key(o))+'">Annuler</button></div>').join("")+
        '<p class="tiny muted">Les données originales restent intactes. Chaque association est réversible.</p></details>';
    }
    const candidates=groups[scope];
    if(!item||!candidates?.length)return "";
    const form='<div data-reconcile-scope="'+scope+'"><p>Ces relevés n’indiquent pas de matériel. Sélectionnez uniquement ceux réalisés avec <b>'+E(item.name)+(row.barKind?" · "+E(barKindLabel(row)):"")+'</b>. Les protocoles restent séparés.</p>'+
      '<button class="btn ghost" data-do="reconcileAll">Tout sélectionner</button>'+
      candidates.map((o,i)=>'<label class="equipment-choice reconcile-choice"><input type="checkbox" data-field="reconcile-'+scope+'-'+i+'" data-reconcile-key="'+E(FitnessMovement.key(o))+'"><span>'+format(o)+'</span></label>').join("")+
      '<button class="btn gold block" data-do="reconcileSave" data-exercise-id="'+E(row.id)+'" data-session-code="'+E(code)+'">Confirmer la sélection</button></div>';
    return scope==="current"?
      '<section class="card movement-reconcile"><div class="movement-kicker">Références historiques</div><h3>'+candidates.length+' performance(s) à confirmer</h3><p class="tiny muted">Protocole actuel uniquement.</p><details><summary>Confirmer les performances</summary>'+form+'</details></section>':
      '<details class="movement-other-reconcile"><summary>Références d’autres protocoles à confirmer · '+candidates.length+'</summary>'+form+'</details>';
  }
  function movementPaceMarkup(e,code,analysis){
    const p=analysis?.rhythm;
    const P=FITNESS_PROGRESSION_2027;
    const title=p?P.trendLabel(analysis):"À calibrer";
    const source=p?.source==="manual"?"Réglage personnalisé":p?.source==="learned"?"Rythme appris":"Repères provisoires";
    const current=s.paceSettings?.[e.id];
    const options=Object.fromEntries([["","Automatique (recommandé)"],...Array.from({length:13},(_,i)=>[String(i+4),(i+4)+" séances comparables"])]);
    return '<section class="movement-pace movement-subsection"><h3>Rythme de progression</h3><div class="pace-summary"><b>'+E(title)+'</b><small>'+E(source)+'</small></div>'+
      (p?'<div class="metrics movement-metrics"><div class="metric"><b>'+p.withoutGain+'</b><span>Séances sans nouveau meilleur</span></div><div class="metric"><b>'+E(p.usual===null?"—":p.usual.toLocaleString("fr-FR"))+'</b><span>Intervalle habituel entre progrès</span></div></div>'+
        '<p class="tiny muted">'+(p.usual===null?"Apprentissage : "+p.intervals+" / 3 intervalles terminés au minimum.":"Calcul sur "+p.intervals+" intervalles terminés.")+'</p>'+
        '<p class="tiny muted">Vigilance : '+p.vigilance+' · Stagnation : '+p.stagnation+' · Prolongée : '+p.prolonged+' séances sans nouveau meilleur.</p>':
        '<p class="tiny muted">Une première référence comparable est nécessaire.</p>')+
      '<p class="tiny muted">Un retour au meilleur résultat après une baisse n’est pas un nouveau record. Le repos, le matériel et la prescription doivent être comparables.</p>'+
      '<details><summary>Personnaliser le seuil d’alerte</summary>'+select("paceThreshold",options,current===undefined?"":String(current),"Stagnation après")+
      '<p class="tiny muted">Le réglage s’applique à ce mouvement. Il ne modifie ni les séries ni les charges.</p>'+
      btn("paceSave:"+e.id+":"+code,"Enregistrer",true)+'</details></section>';
  }
  function movementSheetMarkup(e,code,live){
    const row=equipmentRow(e);
    let goal=proposals(row,code);
    if(live?.sets.some(set=>set.reps!==null)){
      const next=attemptFor(live)?.next;
      if(next)goal={...goal,objective:next.objective,proposal:{load:next.load,reps:next.reps},awaitingLoad:next.awaitingLoad,equipmentProposal:next.equipmentProposal};
    }
    let nutrition=[];
    try{nutrition=Sync.decode(localStorage.getItem(Sync.cache),"sculptex");}catch(_){}
    const model=FitnessMovement.build(row,observations(),goal,{checks:FITNESS_PROGRESSION_2027.contextChecks(s.checks,s.sleep),nutrition,threshold:s.paceSettings?.[e.id]});
    const selected=equipmentSelection(row).item;
    const recommendations=FitnessRecommendations.movement(model,{mapping:FitnessMuscles.mapping(e.id,s.muscleOverrides||{}),priorities:FitnessRecommendations.priorityZones(s)});
    const fmtDate=d=>typeof d==="string"?d.split("-").reverse().join("/"):"—";
    const reps=model.last?model.last.sets.map(set=>set.reps).join(" / "):"—";
    const latest=model.latest;
    const summary=model.analysis?badgeText(model.analysis):"Référence à établir";
    const metric=(value,label)=>'<div class="metric"><b>'+E(value)+'</b><span>'+E(label)+'</span></div>';
    const renderHistory=rows=>rows.slice(-6).reverse().map(o=>
      '<div class="movement-history-row"><div><b>'+E(fmtDate(o.date))+'</b><small>'+E(label(o.code))+' · '+E([o.equipmentName||"Matériel non précisé",FitnessUsage.bar(o)?barKindLabel(o):""].filter(Boolean).join(" · "))+'</small></div><div><b>'+E(series(o)||"Partiel")+'</b><small>'+E(FitnessUsage.protocol(o)===FitnessUsage.protocol(row)?(FITNESS_PROGRESSION_2027.comparable(o,o)?"Comparable":"Relevé partiel"):(o.sets.length+" séries · autre protocole"))+(o.reconciled?" · Matériel confirmé":"")+'</small></div></div>').join("");
    const history=renderHistory(model.protocolHistory);
    const otherHistory=renderHistory(model.otherHistory);
    const loadRecord=model.record&&e.loadBasis!=="bodyweight"?loadLabel(FitnessUsage.uniformLoad(model.record.sets),row):"—";
    const repRecord=model.repsRecord?model.repsRecord.sets.reduce((n,set)=>n+set.reps,0)+" rép.":"—";
    const recordNote=model.repsRecord?"À "+loadLabel(FitnessUsage.uniformLoad(model.repsRecord.sets),row):"À charge identique";
    const suggestion=goal.proposal.reps.some(n=>Number.isInteger(n))?goal.proposal.reps.map(n=>n??"—").join(" / "):"À calibrer";
    const trend=model.sameProtocol===0?"À calibrer":model.sameProtocol===1?"Référence établie":FITNESS_PROGRESSION_2027.trendLabel(model.analysis);
    const rhythm=model.analysis?.rhythm;
    const maturity=model.sameProtocol===0?"En attente d’un relevé":model.sameProtocol===1?"Première référence":rhythm?.source==="learned"?"Rythme personnalisé appris":rhythm?.source==="manual"?"Seuil personnalisé · apprentissage en cours":"Rythme en apprentissage";
    const primary=recommendations[0];
    const remaining=recommendations.slice(1);
    const recommendationDetails=r=>'<details class="recommendation-item"><summary>'+E(r.title)+'</summary><p>'+E(r.reason)+'</p><p>'+E(r.action)+'</p></details>';
    const lastMarkup=model.last?
      '<b>'+E(loadLabel(FitnessUsage.uniformLoad(model.last.sets),row))+' · '+E(reps)+'</b><small>'+E(fmtDate(model.last.date))+' · '+E(label(model.last.code))+'</small>':
      '<p class="muted">Aucune réalisation comparable enregistrée.</p>';
    return '<section class="movement-sheet-content" data-movement-id="'+E(e.id)+'">'+
      '<div class="movement-hero">'+thumb(e.id,false,code)+'<div><span class="tiny muted">ANALYSE ADAPTATIVE</span><h2>'+E(e.name)+'</h2><p>'+E(FitnessInsights.groupOf(e))+' · '+E(repTarget(e,e.target))+' · '+e.restSeconds+' s</p></div></div>'+
      '<section class="card movement-goal movement-synthesis"><div class="movement-kicker">Synthèse intelligente</div>'+
      '<div class="movement-status"><strong>'+E(trend)+'</strong><span>'+model.sameProtocol+' séance'+(model.sameProtocol===1?'':'s')+' comparable'+(model.sameProtocol===1?'':'s')+'</span></div><p class="tiny muted movement-maturity">'+E(maturity)+'</p>'+
      '<div class="movement-target"><h3>Prochain objectif</h3><div class="movement-goal-main"><b>'+E(repTarget(row,goal.objective.reps))+'</b><strong>'+E(goalLoadLabel(row,goal.objective,goal.awaitingLoad,goal.equipmentProposal))+'</strong></div>'+
      '<p class="tiny muted">Suggestion série par série</p><div class="movement-reps">'+E(suggestion)+'</div>'+
      (selected?'<p class="tiny muted">Matériel · '+E(selected.name)+'</p>':"")+
      (goal.equipmentProposal?'<p class="tiny muted">'+E(equipmentNote(goal.equipmentProposal))+'</p>':"")+
      (goal.indicative?'<p class="tiny muted">Repère indicatif, à confirmer en séance.</p>':"")+'</div>'+
      '<div class="movement-last"><h4>Dernière réalisation comparable</h4>'+lastMarkup+
      (latest&&latest!==model.last?'<p class="tiny muted">Dernière saisie : '+E(series(latest)||"Partiel")+' · non comparable</p>':"")+
      (model.latestAttempt?'<p class="tiny muted">'+E(attemptWords[model.latestAttempt.status]||"")+'</p>':"")+'</div></section>'+
      historicalEquipmentMarkup(row,code,selected)+
      '<section class="card movement-recommendations"><div class="movement-kicker">Action recommandée</div>'+
      (primary?'<h3>'+E(primary.title)+'</h3><p class="movement-action-text">'+E(primary.action)+'</p><details class="recommendation-item"><summary>Pourquoi cette recommandation ?</summary><p>'+E(primary.reason)+'</p></details>':'<p>'+E(model.advice)+'</p>')+
      remaining.map(recommendationDetails).join("")+
      '<p class="tiny muted">Conseils indicatifs · aucune modification automatique.</p></section>'+
      '<details class="card movement-analysis"><summary>Analyse & progression</summary><section class="movement-subsection"><h3>Évolution & records</h3><p class="tiny muted">'+E(summary)+'</p>'+
      '<div class="metrics movement-metrics">'+metric(model.sameProtocol,"Séances comparables")+metric(loadRecord,"Charge maximale comparable")+metric(repRecord,"Record à charge égale")+metric(model.protocolHistory.reduce((n,o)=>n+o.sets.filter(FitnessMuscles.performed).length,0),"Séries réalisées · protocole actuel")+'</div>'+
      '<p class="tiny muted">'+E(recordNote)+' · Les différents matériels, repos et prescriptions sont séparés.</p>'+
      (e.loadBasis==="bodyweight"?"":movementChart(model.points,"load","Charges",FitnessUsage.plates(row)?"kg/côté":"kg"))+
      movementChart(model.points,"reps","Répétitions totales","rép.")+
      '<p class="tiny muted">12 dernières séances comparables au maximum. Une charge mixte interrompt sa courbe.</p></section>'+
      movementPaceMarkup(e,code,model.analysis)+'</details>'+
      muscleAnatomyMarkup(e)+
      '<details class="card movement-history"><summary>Historique & tendance'+(model.protocolHistory.length?' · '+model.protocolHistory.length:'')+'</summary><p class="tiny muted">Protocole actuel · '+E(repTarget(row,row.target))+' · '+row.restSeconds+' s</p>'+
      (history||'<p class="muted">Aucune performance enregistrée pour ce protocole.</p>')+
      (model.otherProtocol?'<details class="movement-other-history"><summary>Autres protocoles · '+model.otherProtocol+'</summary><p class="tiny muted">Conservés à titre indicatif, exclus des records et objectifs du protocole actuel.</p>'+otherHistory+historicalEquipmentMarkup(row,code,selected,"other")+'</details>':"")+
      (live?"":'<button class="btn ghost" data-do="movementPerformance:'+E(e.id)+'" data-protocol="'+E(model.last?.sessionId||"")+'">'+(model.last?"Historique et graphiques détaillés":"Consulter l’historique global")+'</button>')+'</details></section>';
  }
  function sheetExercise(id, code) {
    const live = s.draft?.code === code ? s.draft.exercises.find((e) => e.id === id) : null;
    const exercise = live || (code === "LIBRE" ? engine.freeDraft(id) : engine.createDraft(code))
      ?.exercises.find((e) => e.id === id);
    if (!exercise) return null;
    const preferences = s.settings[code + ":" + id];
    const configured = { ...exercise, ...preferences };
    return { exercise: live || withMode(configured, FitnessUsage.bar(configured) ? s.barModes?.[id] : undefined), live };
  }
  function openExerciseSheet(trigger) {
    const {exerciseId: id, sessionCode: code} = trigger?.dataset || {};
    const data = sheetExercise(id, code);
    if (!data) return;
    const { exercise: e } = data;
    const locked = data.live?.sets.some((set) => set.reps !== null);
    const increment = s.loadSteps?.[FitnessUsage.profile(e)];
    const automaticSteps=equipmentSelection(equipmentRow(e)).item;
    const hasAutomatic=automaticSteps&&FitnessEquipment.resolver(automaticSteps);
    const dialog = openOverlay("sheet", `<div class="sheet movement-sheet">
      <div class="movement-toolbar"><span>Fiche intelligente</span><button class="sheet-close" data-do="close" autofocus>Fermer</button></div>
      ${movementSheetMarkup(e,code,data.live)}
      <details class="movement-settings card"><summary>Paramètres du mouvement</summary>
      <div class="sheet-params"><h3>Paramètres de l’exercice</h3>
        <div class="rep-target-callout"><span>Répétitions cibles</span><b>${E(e.target)}</b></div>
        <div class="param-grid">
          ${field("Séries", "sheetSets", e.sets.length, "text", "readonly")}
          ${field("Répétitions", "sheetReps", e.target, "text", "readonly")}
          ${field("Charge / référence", "sheetReference", exerciseReference(e, code), "text", "readonly")}
          ${field("Repos entre séries (s)", "sheetRest", e.restSeconds, "number", locked ? "disabled" : "")}
          <label class="field">Unité de charge<select data-field="sheetBasis" ${locked ? "disabled" : ""}>
            ${Object.entries(bases).map(([key, title]) =>
              `<option value="${key}" ${key === e.loadBasis ? "selected" : ""}>${E(title)}</option>`).join("")}</select></label>
          ${FitnessUsage.bar(e) && !locked ? select("sheetMode", barModes, e.loadMode || s.barModes?.[e.id] || "total", "Mode de charge barre") : ""}
          ${field("Conditions / matériel", "sheetConditions", e.conditions, "text", locked ? "disabled" : "")}
          ${e.loadBasis === "bodyweight" ? "" : hasAutomatic ? '<div class="automatic-step"><b>Paliers automatiques</b><p class="tiny muted">Les charges disponibles du matériel associé déterminent le prochain palier.</p></div>' : field("Incrément manuel (kg ajoutés à la charge actuelle)", "sheetStep", increment, "number")}
        </div>
        ${e.loadBasis === "bodyweight" ? "" : equipmentLinks(e, locked)}
        ${locked ? '<p class="tiny muted">Paramètres verrouillés après la première série enregistrée.</p>' :
          `<button class="btn gold block" style="margin-top:10px" data-do="saveSheet" data-exercise-id="${E(id)}" data-session-code="${E(code)}">Enregistrer</button>`}
      </div><div class="movement-reconcile-settings">${historicalEquipmentMarkup(equipmentRow(e),code,automaticSteps,"confirmed")}</div></details></div>`, "sheet-overlay fitness-overlay");
    dialog.querySelector(".movement-sheet").scrollTop=0;
  }
  function openExercise(index) {
    const e = s.draft.exercises[index];
    if (!e.inputBarKind&&(!e.inputLoadMode || e.inputLoadMode === (e.loadMode || "total")))
      e.goal = workoutValues(e, s.draft.code).target;
    exerciseOpen = index;
    rememberNavigation();
    history.pushState({ ...navState(), fitnessOverlay: "exercise", fitnessEditor:index }, "");
    render();
    tick();
  }
  async function action(raw, trigger) {
    if (committing) return;
    const [a, i, j] = raw.split(":"),
      h = s.draft,
      d = h?.cardio,
      g = h?.guides?.[guide];
    switch (a) {
      case "thumbnail": {
        const image = media(trigger.dataset.exerciseId, trigger.dataset.sessionCode).image;
        if (!image) return;
        openOverlay("thumbnail", thumbnailPreviewMarkup(pathUrl(image), 'data-do="close"'),
          "thumb-preview-overlay fitness-overlay");
        return;
      }
      case "sheet":
        openExerciseSheet(trigger);
        return;
      case "movementPerformance": {
        if(!engine.catalog[i])return;
        history.replaceState(navState(),"");
        $('dialog[data-overlay="sheet"]')?.close();
        tab="progress";detail="";insights.change("pview","performance");insights.change("pd",i);insights.change("pp","all");if(trigger?.dataset.protocol)insights.change("protocol",trigger.dataset.protocol);render();rememberNavigation();
        return;
      }
      case "equipment":
        if(equipmentBack())return;
        equipmentDialog();
        return;
      case "equipmentScan":
        await scanEquipmentPhoto();
        return;
      case "equipmentUseScan": {
        const panel=$('dialog[data-overlay="equipment"] [data-equipment-photo]');
        if(!panel?.querySelector('[data-field="equipmentOCRConfirmed"]').checked)
          throw Error("Vérifiez la liste détectée avant de la confirmer.");
        const loads=FitnessEquipment.parseLoads(panel.querySelector('[data-field="equipmentDetected"]').value);
        if(!loads)throw Error("La liste des charges détectées doit être corrigée.");
        const field=$('[data-field="equipmentLoads"]');
        if(!field)return;
        if(field.value.trim()&&!confirm("Remplacer la liste actuelle par les charges vérifiées ?"))return;
        setEquipmentLoads(loads);
        panel.querySelector("[data-ocr-status]").textContent="Liste intégrée. Enregistrez le matériel pour la conserver.";
        panel.querySelector("[data-ocr-review]").hidden=true;
        return;
      }
      case "equipmentGenerate": {
        const loads=FitnessEquipment.generateLoads(number("equipmentMin"),number("equipmentMax"),number("equipmentStep"));
        if(!loads)throw Error("Vérifiez minimum, maximum et incrément (500 charges au maximum).");
        if(value("equipmentLoads").trim()&&!confirm("Remplacer la liste actuelle ?"))return;
        setEquipmentLoads(loads);return;
      }
      case "equipmentAddLoad": {
        const raw=value("equipmentLoads"),previous=raw.trim()?FitnessEquipment.parseLoads(raw):[];
        const next=FitnessEquipment.parseLoads(value("equipmentExtra"));
        if(!previous||!next||next.length!==1)throw Error("Indiquez un poids valide et corrigez la liste si nécessaire.");
        const loads=FitnessAdaptive.normalizeLoads([...new Set([...previous,next[0]])]);
        if(!loads||loads.length>500)throw Error("500 charges au maximum.");
        setEquipmentLoads(loads);$('[data-field="equipmentExtra"]').value="";return;
      }
      case "equipmentRemoveLoad": {
        const loads=FitnessEquipment.parseLoads(value("equipmentLoads"));
        if(loads)setEquipmentLoads(loads.filter(x=>x!==Number(i)));
        return;
      }
      case "equipmentAutoAssign": {
        const lib=equipmentLibrary(), next=FitnessEquipment.applyUniqueSuggestions(lib,suggestedEquipmentRows());
        s.equipment=next;
        await save();
        if(!error)equipmentDialog();
        return;
      }
      case "equipmentNew":
        equipmentDialog(null,i);
        return;
      case "equipmentEdit":
        equipmentDialog(i);
        return;
      case "equipmentDelete": {
        const item=equipmentLibrary().items.find(x=>x.id===i);
        if(!item||!confirm("Supprimer "+item.name+" et ses associations ? Les performances seront conservées.")) return;
        s.equipment=FitnessEquipment.remove(equipmentLibrary(),i);
        await save();
        if(!error&&!equipmentBack(true))equipmentDialog();
        return;
      }
      case "equipmentSave": {
        const lib=equipmentLibrary(), isFixed=FitnessEquipment.fixed.includes(i);
        const item={id:j||("eq-"+crypto.randomUUID()),name:value("equipmentName"),type:i};
        if(isFixed)item.loads=FitnessEquipment.parseLoads(value("equipmentLoads"));
        else {
          item.barWeight=number("equipmentTare");
          item.discs=FitnessEquipment.parseDiscs(value("equipmentDiscs"));
          item.preferredMode=value("equipmentMode");
          if(i==="hybridBar")item.fixedLoads=FitnessEquipment.parseLoads(value("equipmentLoads"));
        }
        const previous=lib.items.find(x=>x.id===item.id);
        let next=FitnessEquipment.put(lib,item);
        if(previous&&previous.type!==item.type){
          const incompatible=next.links.filter(link=>{
            if(!link.ids.includes(item.id))return false;
            try{
              const [id,loadBasis,conditions,mode]=JSON.parse(link.profile);
              return !FitnessEquipment.compatible(next.items.find(x=>x.id===item.id),{id,loadBasis,conditions,loadMode:mode});
            }catch(_){return true;}
          });
          if(!confirm("Confirmer le changement de catégorie ? Les anciennes performances restent intactes."+(incompatible.length?" "+incompatible.length+" association(s) incompatible(s) seront retirées.":"")))return;
          for(const link of incompatible){
            const ids=link.ids.filter(id=>id!==item.id);
            next=FitnessEquipment.assign(next,link.profile,ids,ids.includes(link.primary)?link.primary:undefined);
          }
        }
        s.equipment=next;
        await save();
        if(!error&&!equipmentBack(true))equipmentDialog();
        return;
      }
      case "reconcileAll": {
        const dialog=$('dialog[data-overlay="sheet"]');
        const scope=trigger.closest("[data-reconcile-scope]");
        if(!scope||!dialog?.contains(scope))return;
        const boxes=[...scope.querySelectorAll("[data-reconcile-key][type=checkbox]")];
        const checked=boxes.some(b=>!b.checked);
        boxes.forEach(b=>b.checked=checked);return;
      }
      case "reconcileSave":
      case "reconcileUndo": {
        const {exerciseId:id,sessionCode:code}=trigger.dataset;
        const data=sheetExercise(id,code),dialog=$('dialog[data-overlay="sheet"]');
        if(!data||!dialog)return;
        const row=equipmentRow(data.exercise),item=equipmentSelection(row).item;
        const previous=s.equipmentReconciliations||[];
        let next;
        if(a==="reconcileSave"){
          const scope=trigger.closest("[data-reconcile-scope]");
          if(!scope||!dialog.contains(scope))return;
          const keys=[...scope.querySelectorAll("[data-reconcile-key][type=checkbox]:checked")].map(b=>b.dataset.reconcileKey);
          if(!keys.length)throw Error("Sélectionnez les performances à confirmer.");
          if(!confirm("Confirmer que ces performances ont été réalisées avec le matériel indiqué ?"))return;
          next=FitnessMovement.confirmEquipment(row,item,rawObservations(),previous,keys);
        }else{
          if(!confirm("Annuler cette association historique ?"))return;
          next=previous.filter(x=>FitnessMovement.key(x)!==trigger.dataset.reconcileKey||x.id!==id);
        }
        s.equipmentReconciliations=next;
        verifyCycle(s);
        await save(false,true);
        if(!error){
          dialog.querySelector(".movement-sheet-content").outerHTML=movementSheetMarkup(data.exercise,code,data.live);
          dialog.querySelector(".movement-reconcile-settings").innerHTML=historicalEquipmentMarkup(row,code,item,"confirmed");
          markOverlaySaved(dialog,"reconcile-");
          dialog.querySelector(".movement-sheet").scrollTop=0;
        }
        return;
      }
      case "saveSheet": {
        const { exerciseId: id, sessionCode: code } = trigger.dataset;
        const data = sheetExercise(id, code);
        if (!data || data.live?.sets.some((set) => set.reps !== null)) return;
        const dialog = $('dialog[data-overlay="sheet"]');
        const restSeconds = integer(number("sheetRest"), 120);
        const loadBasis = value("sheetBasis");
        if (!Object.hasOwn(bases, loadBasis)) return;
        const preferences = { restSeconds, loadBasis, conditions: value("sheetConditions").trim() };
        const mode = value("sheetMode") || s.barModes?.[id] || "total";
        const manualStepField=dialog.querySelector('[data-field="sheetStep"]');
        const step = manualStepField?number("sheetStep"):null;
        if (step !== null && (!Number.isFinite(step) || step <= 0))
          throw Error("Renseignez une augmentation de charge positive ou laissez le champ vide.");
        const configured = withMode({ ...data.exercise, ...preferences }, mode);
        const profile = FitnessUsage.profile(configured);
        let selectedEquipment;
        if (s.equipment && loadBasis!=="bodyweight" && dialog.querySelector("[data-equipment-id]")) {
          const checked=Array.from(dialog.querySelectorAll("[data-equipment-id]:checked"),el=>el.dataset.equipmentId)
            .filter(id=>s.equipment.items.some(item=>item.id===id&&FitnessEquipment.compatible(item,withMode(configured,"total"))));
          const primary=checked.length===1?checked[0]:value("equipmentPrimary");
          if(checked.length>1&&!checked.includes(primary))throw Error("Choisissez le matériel prioritaire parmi les équipements cochés.");
          const linkProfile=FitnessEquipment.linkProfile(configured);
          const alternate=JSON.stringify([configured.id,configured.loadBasis,configured.conditions||"","plates"]);
          s.equipment=FitnessEquipment.assign(FitnessEquipment.assign(s.equipment,alternate,[]),linkProfile,checked,checked.includes(primary)?primary:undefined);
          selectedEquipment=FitnessEquipment.selection(s.equipment,{...configured,equipmentId:undefined}).item;
        }
        const steps = (s.loadSteps ??= {});
        if(manualStepField){
          if (step === null) delete steps[profile];
          else if (loadBasis !== "bodyweight") steps[profile] = step;
        }
        if (data.live) {
          if (data.live.loadBasis !== loadBasis || FitnessUsage.plates(data.live) !== FitnessUsage.plates(configured)||data.live.equipmentId!==selectedEquipment?.id) data.live.sets.forEach((set) => {
            if (set.input) {
              delete set.input.kg;
              if (!Object.keys(set.input).length) delete set.input;
            }
          });
          delete data.live.goal;
          Object.assign(data.live, preferences);
          delete data.live.equipmentId;delete data.live.equipmentName;
          if(selectedEquipment){data.live.equipmentId=selectedEquipment.id;data.live.equipmentName=selectedEquipment.name;}
          if (FitnessUsage.plates(configured)) data.live.loadMode = "plates";
          else delete data.live.loadMode;
          delete data.live.inputLoadMode;
          delete data.live.inputBarKind;
          if(!FitnessUsage.bar(data.live)||data.live.barKind==="fixed"&&mode==="plates")delete data.live.barKind;
        }
        if (FitnessUsage.bar(configured)) (s.barModes ??= {})[id] = mode;
        s.settings[code + ":" + id] = preferences;
        await save();
        applyOverlay(dialog);
        return;
      }
      case "close":
        closeOverlayRequest(topDialog());
        return;
      case "back":
        if(!allowPlanLeave())return;
        if(detail==="freePlan")planForm=null;
        leave();
        render();
        return;
      case "chooseSession":
        openOverlay("chooseSession", sessionChoiceMarkup(i));
        return;
      case "detail": {
        const chooser = $('dialog[data-overlay="chooseSession"]');
        if (chooser) applyOverlay(chooser);
        leave();
        detail = i;
        render();
        return;
      }
      case "viewRecord":
        if (!s.logs.some((entry) => entry.sessionId === i)) return;
        leave();
        tab = "history";
        insights.change("record", i);
        render();
        return;
      case "correctBarLoad": {
        const row = s.logs.find((entry) => entry.sessionId === i);
        const e = row?.exercises[j];
        if (!FitnessUsage.bar(e) || !e.sets.some((set) => set.reps !== null)) return;
        const mode = e.loadMode || "total";
        const loads = e.sets.filter((set) => set.reps !== null);
        openOverlay("correctBarLoad", `<div class="modal"><h3>Corriger la charge</h3>
          <p>${E(e.name)} · ${E(row.date)}</p><p>${E(series(e))}</p>
          ${select("correctBarKind", barKinds, e.barKind||(mode==="plates"?"plates":"unknown"), "Type de barre utilisée")}
          ${select("correctBarMode", barModes, mode, "Mode de charge")}
          ${field("Charge utilisée dans le mode choisi (kg)", "correctBarWeight", FitnessUsage.uniformLoad(loads), "text", 'inputmode="decimal"')}
          <div class="modal-actions">${btn("close", "Annuler")}${btn(`saveBarLoad:${i}:${j}`, "Enregistrer la correction", true)}</div></div>`);
        return;
      }
      case "saveBarLoad": {
        const row = s.logs.find((entry) => entry.sessionId === i);
        const previous = row?.exercises[j];
        const mode = value("correctBarMode"),kind=value("correctBarKind");
        if (!FitnessUsage.bar(previous) || !Object.hasOwn(barModes, mode)||!Object.hasOwn(barKinds,kind)) return;
        if(kind==="fixed"&&mode==="plates")throw Error("Une barre préchargée se saisit en charge totale.");
        const load = enteredLoad(value("correctBarWeight"), mode === "plates" ? "plates" : "bar_total");
        if (load === null) throw Error("Indiquez la charge réellement utilisée dans le mode choisi.");
        const corrected = withMode(previous, mode);
        if(mode==="plates"||kind!=="unknown")corrected.barKind=mode==="plates"?"plates":kind;
        else delete corrected.barKind;
        const typeChanged=(previous.barKind||null)!==(corrected.barKind||null);
        if(typeChanged&&corrected.equipmentId&&!equipmentSelection(corrected).item){
          if(!confirm("Ce matériel ne correspond pas au type choisi. Retirer cette association du relevé corrigé ?"))return;
          delete corrected.equipmentId;delete corrected.equipmentName;
        }
        corrected.sets = previous.sets.map((set) => set.reps === null ? set : { ...set, load });
        const priorRows = observations().filter((o) => o.finishedAt < row.finishedAt);
        const objective = !typeChanged&&mode === (previous.loadMode || "total") && previous.attempt ?
          previous.attempt.objective : proposals(corrected, row.code, priorRows).objective;
        delete corrected.result;
        corrected.attempt = FitnessUsage.assess(corrected, objective, corrected.equipmentId?equipmentContext:{adaptive:true,resolve:(load,row)=>FitnessAdaptive.nextLoad({load,mode:FitnessUsage.plates(row)?"plates":row.loadBasis,increment:incrementFor(row)})});
        const update = { ...s, logs: s.logs.map((h) => h === row ? { ...h,
          exercises: h.exercises.map((e) => e === previous ? corrected : e) } : h) };
        verifyCycle(update);
        committing = true;
        try {
          await store.save(update, true);
          s = update;
          await sync();
        } finally {
          committing = false;
        }
        applyOverlay($('dialog[data-overlay="correctBarLoad"]'));
        return;
      }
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
      case "annualComparison":
        openOverlay("annual",insights.annualComparison());
        return;
      case "annualRefresh": {
        const dialog=$('dialog[data-overlay="annual"]');
        if(!dialog)return;
        const a=dialog.querySelector("#annual-year-a")?.value;
        const b=dialog.querySelector("#annual-year-b")?.value;
        dialog.innerHTML=insights.annualComparison(a,b);
        dialog.querySelector('[data-do="annualRefresh"]')?.focus();
        return;
      }
      case "period":
        openPeriodPicker(i);
        return;
      case "periodYear":
        if (+i >= 2000 && +i <= 2100) openPeriodPicker("overview", +i);
        return;
      case "periodMonth":
        if (!Fit.date(i)) return;
        insights.change("oa", i);
        applyOverlay($('dialog[data-overlay="period"]'));
        return;
      case "periodApply": {
        const input = $("#period-choice");
        if (!input || !input.reportValidity() || !input.value) return;
        const raw = input.value;
        const date = input.type === "number" ? raw + "-01-01" :
          input.type === "month" ? raw + "-01" : raw;
        if (!Fit.date(date)) return;
        insights.change(i === "history" ? "ha" : "oa", date);
        applyOverlay($('dialog[data-overlay="period"]'));
        return;
      }
      case "dataAudit": {
        const rows=observations(),diagnostic=FitnessAudit.scan({state:s,observations:rows,catalog:engine.catalog,today:today(),
          propose:row=>proposals(row,row.code,rows)});
        const labels={error:"Incohérences à vérifier",review:"Saisies inhabituelles",config:"Configurations à compléter"};
        openOverlay("dataAudit",'<div class="modal"><h3>Autocontrôle des données</h3>'+
          '<p>'+diagnostic.checked+' relevé(s) contrôlé(s) · '+(diagnostic.valid?"Structure de sauvegarde valide":"Structure à vérifier")+'</p>'+
          Object.entries(labels).map(([level,title])=>{
            const issues=diagnostic.issues.filter(x=>x.level===level);
            return '<details class="recommendation-item" '+(issues.length&&level==="error"?"open":"")+'><summary>'+E(title)+' · '+issues.length+'</summary>'+
              (issues.length?issues.slice(0,100).map(issue=>'<div class="recommendation-zone"><b>'+E(issue.title)+'</b>'+
                '<p class="tiny muted">'+E([issue.name,issue.date].filter(Boolean).join(" · "))+'</p><p>'+E(issue.reason)+'</p></div>').join(""):"<p>Aucun signal détecté dans cette catégorie.</p>")+
              (issues.length>100?'<p class="tiny muted">100 premiers signalements affichés.</p>':"")+'</details>';
          }).join("")+
          '<p class="tiny muted">Un signal n’est pas une preuve d’erreur. Le contrôle ne modifie aucune donnée et ne garantit pas l’absence de toute anomalie.</p>'+
          '<div class="modal-actions">'+btn("close","Fermer")+'</div></div>');
        return;
      }
      case "longTermGoal": {
        const g=FitnessStrategy.goal(s);
        openOverlay("longTermGoal",'<div class="modal"><h3>Objectifs à long terme</h3>'+
          '<p>Repères personnels modifiables, non prédictifs. Sculptex reste responsable du suivi corporel.</p>'+
          field("Année cible","goalYear",g.year)+field("Poids cible (kg)","goalWeight",g.weight??"")+
          field("Masse grasse cible (%)","goalFat",g.bodyFat??"")+
          '<p class="tiny muted">Laissez une cible corporelle vide pour ne pas la suivre. Le pourcentage de masse grasse n’est pas transmis par Sync V1 ; aucun écart ne sera calculé.</p>'+
          '<div class="modal-actions">'+btn("longTermGoalSave","Enregistrer",true)+' '+btn("close","Annuler")+'</div></div>');
        return;
      }
      case "longTermGoalSave": {
        const dialog=$('dialog[data-overlay="longTermGoal"]');
        if(!dialog)return;
        const next={year:number("goalYear"),weight:number("goalWeight"),bodyFat:number("goalFat")};
        if(!FitnessStrategy.validGoal(next))throw Error("Objectifs invalides : vérifiez les valeurs et l’année.");
        s.longTermGoal=next;await save();if(!error)applyOverlay(dialog);
        return;
      }
      case "priorityMuscles": {
        const chosen=FitnessRecommendations.priorityZones(s);
        openOverlay("priorities",'<div class="modal"><h3>Priorités musculaires</h3><p>Choisissez les zones à suivre en priorité, sans modifier votre programme.</p>'+
          Object.entries(FitnessMuscles.zones).map(([id,z])=>'<label class="field"><span><input type="checkbox" data-priority-muscle="'+E(id)+'" '+(chosen.includes(id)?"checked":"")+'> '+E(z[0])+'</span></label>').join("")+
          '<div class="modal-actions">'+btn("prioritySave","Enregistrer",true)+' '+btn("close","Annuler")+'</div></div>');
        return;
      }
      case "prioritySave": {
        const dialog=$('dialog[data-overlay="priorities"]');
        if(!dialog)return;
        const chosen=Array.from(dialog.querySelectorAll("[data-priority-muscle]:checked"),el=>el.dataset.priorityMuscle);
        if(!FitnessRecommendations.validPriorities(chosen))throw Error("Priorités musculaires invalides.");
        s.priorityMuscles=chosen;await save();if(!error)applyOverlay(dialog);
        return;
      }
      case "paceSave": {
        if(!engine.catalog[i]||!sheetExercise(i,j))return;
        const raw=value("paceThreshold"),next={...(s.paceSettings||{})};
        if(raw==="")delete next[i];else next[i]=Number(raw);
        if(!FITNESS_PROGRESSION_2027.validPaceSettings(next))throw Error("Seuil de stagnation invalide.");
        s.paceSettings=next;await save();
        if(!error)applyOverlay($('dialog[data-overlay="sheet"]'));
        return;
      }
      case "muscles":
        muscleDialog(true);
        return;
      case "musclePeriod":
        if(["week","month","year","cycle"].includes(i)){muscleView.period=i;muscleDialog();}
        return;
      case "muscleMetric":
        if(Object.hasOwn(FitnessMuscleView.labels,i)){muscleView.key=i;muscleDialog();}
        return;
      case "muscleZone":
        if(Object.hasOwn(FitnessMuscles.zones,i)){muscleView.zone=i;muscleDialog();
          const panel=$('dialog[data-overlay="muscles"] .muscle-detail');panel?.scrollIntoView({block:"nearest"});}
        return;
      case "muscleMove": {
        const n=Number(i);if(![-1,1].includes(n)||muscleView.period==="cycle")return;
        const d=new Date(muscleView.anchor+"T12:00:00Z");
        if(muscleView.period==="week")muscleView.anchor=FitnessMuscles.shift(muscleView.anchor,n*7);
        else if(muscleView.period==="month")muscleView.anchor=new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+n,1)).toISOString().slice(0,10);
        else muscleView.anchor=new Date(Date.UTC(d.getUTCFullYear()+n,0,1)).toISOString().slice(0,10);
        muscleDialog();return;
      }
      case "muscleMovement": {
        if(!engine.catalog[i])return;
        const code=Object.keys(engine.sessions).find(code=>engine.occurrence(code,i))||"LIBRE";
        openExerciseSheet({dataset:{exerciseId:i,sessionCode:code}});
        return;
      }
      case "muscleSave":
      case "muscleReset": {
        if(!engine.catalog[i]||FitnessMuscles.hasReference(i))return;
        const section=$('dialog[data-overlay="sheet"] .movement-anatomy');
        if(!section)return;
        const overrides={...(s.muscleOverrides||{})};
        if(a==="muscleReset")delete overrides[i];
        else{
          const direct=[],indirect=[];
          for(const id of Object.keys(FitnessMuscles.zones)){
            const role=section.querySelector('[data-field="muscleRole-'+id+'"]')?.value;
            if(role==="direct")direct.push(id);
            if(role==="indirect")indirect.push(id);
          }
          if(!direct.length&&indirect.length)throw Error("Choisissez au moins un muscle principal.");
          overrides[i]={direct,indirect,note:""};
        }
        if(!FitnessMuscles.validOverrides(overrides))throw Error("Répartition musculaire invalide.");
        s.muscleOverrides=overrides;await save();
        if(!error){section.outerHTML=muscleAnatomyMarkup(engine.catalog[i],true);markOverlaySaved($('dialog[data-overlay="sheet"]'),"muscleRole-");}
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
      case "exercise": {
        const e = h?.exercises[i];
        if (!e) return;
        const active = FitnessUsage.pending(h);
        if (active && e.sets.every((set) => set.skipped)) return;
        if (active && +i !== active.from && FitnessUsage.remainingExercise(e)) {
          FitnessUsage.redirect(h, +i);
          break;
        }
        openExercise(+i);
        return;
      }
      case "loadTimes": {
        const input = $("#workout-load");
        if (!input) return;
        const cursor = input.selectionStart ?? input.value.length;
        input.setRangeText("×", cursor, input.selectionEnd ?? cursor, "end");
        input.dispatchEvent(new Event("input", { bubbles: true }));
        input.focus();
        return;
      }
      case "recordExercise":
        if(!recordExercise(h, +i)) return;
        if (history.state?.fitnessOverlay === "exercise") rememberNavigation();
        exerciseOpen = -1;
        break;
      case "resumeTransition": {
        const target = FitnessUsage.resume(h, Date.now());
        if (target === null) return;
        committing = true;
        try {
          await save();
        } finally {
          committing = false;
        }
        if (!error) openExercise(target);
        return;
      }
      case "closeExercise":
        return closeExercise(true);
      case "editTimes":
        openOverlay("times", workoutTimes(h, i));
        return;
      case "timeNow":
        $(`[data-field="time:${i}"]`).value = displayTime(Date.now()).replace(":", "h");
        return;
      case "saveTimes": {
        const edits = ["start", "end"].map((id) => {
          const raw = value("time:" + id).trim();
          return { raw, normalized: timeInput(raw) };
        });
        if (edits.some(({raw, normalized}) => raw && !normalized)) {
          $("#time-error").textContent = "Utilisez le format 11h25 ou 11:25.";
          return;
        }
        const proposed = { ...h };
        ["reportedStart", "reportedEnd"].forEach((key, index) => {
          if (edits[index].normalized) proposed[key] = edits[index].normalized;
          else delete proposed[key];
        });
        try {
          FitnessUsage.durations(proposed, Date.now());
        } catch (issue) {
          $("#time-error").textContent = issue.message;
          return;
        }
        s.draft = proposed;
        await save();
        applyOverlay($('dialog[data-overlay="times"]'));
        return;
      }
      case "skipExercise": {
        const e = h?.exercises[i];
        if (!e) return;
        const skipped = e.sets.every((set) => set.skipped);
        if (!skipped && e.sets.some((set) => set.reps !== null || set.input) &&
            !confirm("Marquer cet exercice non réalisé et retirer la saisie de ce brouillon ?")) return;
        delete e.result;
        delete e.goal;
        delete e.attempt;
        delete e.inputLoadMode;
        delete e.inputBarKind;
        delete e.barKind;
        e.sets = e.sets.map(() => ({ reps: null, load: null }));
        if (!skipped) e.sets.forEach((_, j) => S.skip(h, +i, j));
        const active = FitnessUsage.pending(h);
        if (active && (active.to === +i || active.abandoned))
          FitnessUsage.redirect(h, FitnessUsage.selectNext(h, active.from));
        break;
      }
      case "editPlan":
        planForm = null;
        freePlanEdit = i;
        detail = "freePlan";
        render();
        return;
      case "openPlan": {
        const preset = (s.freePlans || []).find((x) => x.id === i);
        if (!preset) throw Error("Séance personnalisée inconnue.");
        if (!canStart("LIBRE")) return;
        const chooser = $('dialog[data-overlay="chooseSession"]');
        if (chooser) applyOverlay(chooser);
        openSleep({ code: "LIBRE", preset });
        return;
      }
      case "planGroups":
        if (!planForm) return;
        planForm.group = "";
        render();
        window.scrollTo(0, 0);
        return;
      case "planGroup":
        if (!planForm || !planGroupsAvailable().includes(i)) return;
        planForm.group = i;
        render();
        window.scrollTo(0, 0);
        return;
      case "planSelection":
        if (!planForm) return;
        planForm.group = "";
        render();
        requestAnimationFrame(() => $("#phase4-plan-selection")?.scrollIntoView({block:"start"}));
        return;
      case "togglePlanExercise":
        if (!planForm || !Object.hasOwn(engine.catalog,i) || FitnessInsights.groupOf(engine.catalog[i]) !== planForm.group) return;
        if (planForm.ids.includes(i)) planForm.ids = planForm.ids.filter((id) => id !== i);
        else planForm.ids.push(i);
        render();
        return;
      case "movePlan": {
        const from = Number(i), to = from + Number(j);
        if (!planForm?.ids[from] || !planForm.ids[to]) return;
        [planForm.ids[from],planForm.ids[to]] = [planForm.ids[to],planForm.ids[from]];
        render();
        return;
      }
      case "removePlanExercise":
        planForm.ids.splice(Number(i),1);
        render();
        return;
      case "savePlan": {
        const { ids } = planForm;
        const name = planForm.name.trim();
        if (!name || name.length > 80 || !ids.length)
          throw Error(
            "Indiquez un nom de 1 à 80 caractères et choisissez au moins un exercice.",
          );
        const prescriptions = Object.fromEntries(ids.filter((id) => planForm.prescriptions[id]).map((id) => [id,planForm.prescriptions[id]]));
        if (!Object.values(prescriptions).every(engine.validPrescription))
          throw Error("Vérifiez les séries, la plage de répétitions et le repos (1 à 120 s).");
        const existing = (s.freePlans || []).find((x) => x.id === freePlanEdit);
        const saved = { name, ids: [...ids], ...(Object.keys(prescriptions).length ? { prescriptions } : {}) };
        if (existing) {
          delete existing.prescriptions;
          Object.assign(existing, saved);
        } else (s.freePlans ??= []).push({ id: crypto.randomUUID(), ...saved });
        planForm = null;
        detail = "";
        break;
      }
      case "deletePlan":
        if (
          confirm(
            "Retirer ce modèle de séance personnalisée ? Les séances enregistrées restent dans l’historique.",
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
        openSleep();
        return;
      case "saveSleep":
      case "skipSleep": {
        const plan = sleepStart;
        const dialog = $('dialog[data-overlay="sleep"]');
        if (!dialog?.open || (plan && !canStart(plan.code))) return;
        if (a === "saveSleep") applySleep();
        if (plan) start(plan.code, plan.preset, plan.freeId);
        sleepStart = null;
        rememberNavigation();
        dialog.close();
        break;
      }
      case "addFree": {
        const id = value("freeExercise");
        if (h.code !== "LIBRE" || h.exercises.some((e) => e.id === id)) return;
        const row = engine.freeDraft(id).exercises[0];
        if (FitnessUsage.bar(row) && s.barModes?.[id] === "plates") row.loadMode = "plates";
        h.exercises.push(row);
        break;
      }
      case "begin":
        if (canStart(i)) openSleep({ code: i, freeId: i === "LIBRE" ? value("freeExercise") : undefined });
        return;
      case "warmup":
        if (h?.warmup?.endedAt !== null || !["run", "pause", "reset", "continue"].includes(i)) return;
        if (i === "run") prepareWarmupSound();
        if (i === "reset") h.warmup.notified = false;
        FitnessUsage.changeWarmup(h.warmup, i, Date.now());
        break;
      case "cancel":
        if (hasWork(h) || h.reportedStart || h.reportedEnd ||
            h.exercises.some((e) => e.inputBarKind || e.inputLoadMode || e.sets.some((set) => set.input))) {
          openOverlay("cancel", `<div class="modal"><h3>Annuler la séance ?</h3>
            <p>Les informations saisies pour cette séance seront supprimées. Le cycle, l’historique et les statistiques ne seront pas modifiés.</p>
            <div class="modal-actions">${btn("close", "Continuer la séance")}${btn("cancelConfirmed", "Annuler la séance", true)}</div></div>`);
          return;
        }
        // An empty session uses the same cancellation path without a prompt.
      case "cancelConfirmed":
        dismissed = { date: today(), code: h.code };
        leave();
        s.draft = null;
        break;
      case "finish": {
        if (h.exercises.some((e) => e.inputBarKind || e.inputLoadMode || e.sets.some((set) => set.input)))
          throw Error("Validez les séries en cours avant de terminer.");
        if (!hasWork(h)) throw Error("Aucun exercice enregistré");
        const missing = h.exercises.filter((e) => !exerciseStatus(e)).length;
        if (missing || h.cardio) {
          openOverlay("finish", `<div class="modal">${missing ?
            `<h3>Statuts à compléter</h3><p>${missing} exercice(s) n’ont pas encore de statut. Les exercices sans saisie seront marqués non réalisés.</p>` :
            "<h3>Fin de séance</h3><p>Terminer en conservant le travail réalisé ?</p>"}
            <div class="modal-actions">${btn("close", "Revenir à la séance")}
            ${btn("finishConfirmed", missing ? "Marquer Non réalisé" : "Enregistrer", true)}</div></div>`);
          return;
        }
        finish();
        break;
      }
      case "finishConfirmed":
        finish();
        break;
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
        guideDetailsOpen = false;
        previous = null;
        rememberNavigation();
        history.pushState({ ...navState(), fitnessGuide: guide }, "");
        window.scrollTo(0, 0);
        break;
      case "voice":
        setVoice(!voice, g);
        render();
        return;
      case "play":
        if (guidePreparation) {
          guidePreparation = 0;
          window.speechSynthesis?.cancel();
        } else if (g.since) {
          pause(g);
          window.speechSynthesis?.cancel();
        } else if (!g.index && !g.elapsed) {
          guidePreparation = Date.now() + 3000;
          previous = null;
        } else {
          g.since = Date.now();
          speak(current(g).name);
        }
        break;
      case "next":
        return advance(g);
      case "endGuide":
        if (history.state?.fitnessGuide === guide) history.back();
        else {
          leave();
          render();
          tick();
        }
        return;
    }
    const publish = ["finish", "finishConfirmed", "start", "saveSleep"].includes(a);
    const checkpoint = [
      "skipSleep",
      "savePlan",
      "deletePlan",
      "recordExercise",
      "warmup",
      "exercise",
      "skipExercise",
      "cancel",
      "cancelConfirmed",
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
    if (["recordExercise", "exercise", "skipExercise"].includes(a)) showTransition();
  }
  function navState() {
    return {
      fitnessNav: true,
      tab,
      detail,
      programMode,
      libraryGroup,
      freePlanEdit,
      planGroup:detail==="freePlan"?planForm?.group||"":"",
      insight: insights.saveUI(),
      scroll: window.scrollY,
    };
  }
  function rememberNavigation() {
    history.replaceState(navState(), "");
  }
  // Store the current route on the existing history entry, not a new entry.
  // IndexedDB remains the sole source of workout data.
  window.addEventListener("pagehide",()=>{
    if(!history.state?.fitnessNav)return;
    try{history.replaceState({...history.state,...navState(),
      ...(history.state.fitnessOverlay==="exercise"?{fitnessEditor:exerciseOpen}:{}),
      ...(detail==="freePlan"&&planForm?{fitnessPlanDraft:planForm}:{})},"");}catch{}
  });
  function restoreReloadRoute(st){
    if(!st?.fitnessNav||!Object.hasOwn(names,st.tab))return false;
    tab=st.tab;
    programMode=["sessions","groups","manage"].includes(st.programMode)?st.programMode:"sessions";
    libraryGroup=typeof st.libraryGroup==="string"?st.libraryGroup:"";
    detail=typeof st.detail==="string"&&(engine.sessions[st.detail]||st.detail==="free"||/^ATHLÉTIQUE [A-D]$/.test(st.detail))?st.detail:"";
    if(st.detail==="freePlan"&&(st.freePlanEdit==="new"||s.freePlans?.some(p=>p.id===st.freePlanEdit))){
      detail="freePlan";freePlanEdit=st.freePlanEdit;
      const p=st.fitnessPlanDraft;
      if(p?.id===freePlanEdit&&typeof p.name==="string"&&Array.isArray(p.ids)&&p.ids.every(id=>Object.hasOwn(engine.catalog,id))&&p.prescriptions&&typeof p.prescriptions==="object")
        planForm={...p,group:planGroupsAvailable().includes(p.group)?p.group:""};
    }
    if(st.insight&&typeof st.insight==="object")insights.restoreUI(st.insight);
    if(st.fitnessOverlay==="exercise"&&tab==="today"&&s.draft?.exercises?.[st.fitnessEditor]&&!detail)exerciseOpen=st.fitnessEditor;
    if(tab!=="today"||detail)exerciseOpen=-1;
    if(tab==="today"&&!detail&&st.fitnessGuide&&s.draft?.guides?.[st.fitnessGuide])guide=st.fitnessGuide;
    return true;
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
    if(!allowPlanLeave())return;
    if(detail==="freePlan")planForm=null;
    const previous = tab;
    leave();
    if (next === "progress") insights.change("pd", "");
    if (next === "history") insights.resetRecord();
    tab = next;
    render();
    animateTab(previous);
    tick();
    window.scrollTo(0, 0);
    requestAnimationFrame(showTransition);
  }
  window.addEventListener("popstate", (ev) => {
    if (!ev.state?.fitnessNav) return;
    const eq=$('dialog[data-overlay="equipment"]');
    if(eq?.open&&ev.state.fitnessOverlay==="equipment"){
      if(equipmentForm&&!ev.state.equipmentForm){
        if(equipmentDirty()&&!confirm("Abandonner les modifications non enregistrées de ce matériel ?")){
          history.pushState({...navState(),fitnessOverlay:"equipment",fitnessOverlayId:eq.dataset.navId,equipmentForm},"");return;
        }
        equipmentDialog(null,null,true);return;
      }
      if(!equipmentForm&&ev.state.equipmentForm){
        const {id,type}=ev.state.equipmentForm;
        equipmentDialog(id,type,true);return;
      }
    }
    const top=topDialog();
    const target=all("dialog[open]").find(d=>ev.state.fitnessOverlayId&&d.dataset.navId===ev.state.fitnessOverlayId||
      ev.state.fitnessOverlay==="exercise"&&d.dataset.workoutEditor===String(ev.state.fitnessEditor));
    if(top?.dataset.overlay&&top!==target&&!allowOverlayClose(top)){
      history.pushState({...navState(),fitnessOverlay:top.dataset.overlay,fitnessOverlayId:top.dataset.navId,
        ...(top.dataset.overlay==="equipment"&&equipmentForm?{equipmentForm}:{})},"");return;
    }
    if(target){
      if(top&&top!==target)top.close();
      if(target.querySelector(".fullscreen-sheet")&&!ev.state.fitnessZoom)zoomClosers.get(target)?.();
      return;
    }
    if(top?.open)top.close();
    const st = ev.state;
    if(detail==="freePlan"&&(st.detail!=="freePlan"||st.freePlanEdit!==freePlanEdit)){
      if(!allowPlanLeave()){history.pushState(navState(),"");return;}
      planForm=null;
    }
    leave();
    const previous = tab;
    ({ tab, detail, programMode, libraryGroup, freePlanEdit } = st);
    if(detail==="freePlan"&&planForm?.id===freePlanEdit)planForm.group=planGroupsAvailable().includes(st.planGroup)?st.planGroup:"";
    insights.restoreUI(st.insight);
    render();
    animateTab(previous);
    tick();
    requestAnimationFrame(() => {
      window.scrollTo(0, st.scroll || 0);
      showTransition();
    });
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
    if (event.key === "Escape" && guide) {
      event.preventDefault();
      action("endGuide").catch(report);
      return;
    }
    if (event.key !== "Enter" && event.key !== " ") return;
    const control = event.target.closest(".duration-bar-col[role=button], .session-row[role=button], .progress-row[role=button], .muscle-entry[role=button], .muscle-region[role=button]");
    if (!control) return;
    event.preventDefault();
    if(control.classList.contains("muscle-region"))action(control.dataset.do,control).catch(report);
    else control.click();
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
          "viewRecord",
          "free",
          "check",
          "performance",
          "programMode",
          "library",
          "insight",
          "period",
          "tabToday",
          "tabProgram",
          "tabProgress",
          "tabHistory",
          "editPlan",
          "planGroups",
          "planGroup",
          "planSelection",
          "back",
        ].includes(b.dataset.do.split(":")[0]);
        action(b.dataset.do, b)
          .then(() => {
            if (route) routeAfter(before);
            else if (
              ["begin", "finish", "finishConfirmed", "openPlan", "savePlan", "cancelConfirmed"].includes(
                b.dataset.do.split(":")[0],
              )
            )
              if(!history.state?.fitnessOverlay || /Confirmed$/.test(b.dataset.do)) rememberNavigation();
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
    if (["equipmentPhoto","equipmentCamera","equipmentCrop","equipmentKg"].includes(k)) {
      cancelEquipmentScan();
      const panel=el.closest("[data-equipment-photo]");
      if(!panel)return;
      panel.querySelector("[data-ocr-review]").hidden=true;
      panel.querySelector("[data-ocr-status]").textContent="";
      panel.querySelector('[data-do="equipmentScan"]').disabled=false;
      if(k==="equipmentPhoto"||k==="equipmentCamera"){
        const other=panel.querySelector('[data-field="'+(k==="equipmentPhoto"?"equipmentCamera":"equipmentPhoto")+'"]');
        if(el.files?.length)other.value="";
        const image=panel.querySelector("[data-ocr-preview]"),file=el.files?.[0]||other.files?.[0];
        panel.querySelector("[data-photo-name]").textContent=file?.name||"Aucune photo sélectionnée";
        image.hidden=true;image.removeAttribute("src");
        if(file&&file.type.startsWith("image/")&&file.size<=25*1024*1024){
          const url=URL.createObjectURL(file);
          image.onload=()=>{URL.revokeObjectURL(url);if(image.isConnected)image.hidden=false;};
          image.onerror=()=>URL.revokeObjectURL(url);
          image.src=url;
        }
      }
      return;
    }
    if(k==="equipmentType"&&equipmentForm?.id&&Object.hasOwn(equipmentNames,el.value)){
      equipmentDialog(equipmentForm.id,el.value,true,{...(equipmentCarry||{}),...equipmentFields()});
      return;
    }
    if(k?.startsWith("equipmentSuggestion:")&&el.value){
      const profile=decodeURIComponent(k.slice("equipmentSuggestion:".length));
      const lib=equipmentLibrary(), suggestion=FitnessEquipment.pendingSuggestions(lib,suggestedEquipmentRows()).find(x=>x.profile===profile);
      if(!suggestion?.choices.some(x=>x.id===el.value))return;
      s.equipment=FitnessEquipment.assign(lib,profile,suggestion.choices.map(x=>x.id),el.value);
      save().then(()=>{if(!error)equipmentDialog();}).catch(report);
      return;
    }
    if (k === "sleepDate") {
      const dialog = $('dialog[data-overlay="sleep"]');
      if (!sleepStart && Fit.date(el.value) && el.value <= today()) dialog.innerHTML = sleepForm(el.value, false);
      return;
    }
    if (k === "correctBarMode"||k==="correctBarKind") {
      const mode=$('[data-field="correctBarMode"]'),kind=$('[data-field="correctBarKind"]');
      if(k==="correctBarKind"&&kind.value==="fixed")mode.value="total";
      if(k==="correctBarMode"&&mode.value==="plates")kind.value="plates";
      $('[data-field="correctBarWeight"]').value = "";
      return;
    }
    if (k === "sheetMode") {
      const owner = $('[data-do="saveSheet"]');
      const exercise = owner && sheetExercise(owner.dataset.exerciseId, owner.dataset.sessionCode)?.exercise;
      if (exercise) $('[data-field="sheetStep"]').value = incrementFor(withMode(exercise, el.value)) ?? "";
      return;
    }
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
      g = h.guides?.[guide];
    try {
      if(kind==="barKind"&&FitnessUsage.bar(h.exercises[i])&&Object.hasOwn(barKinds,el.value)){
        const e=h.exercises[i],next=el.value,prior=barKindFor(e);
        if(next===prior)return;
        if(!confirm("Confirmer : "+barKinds[next]+" ? La charge précédente ne sera pas réinterprétée.")){el.value=prior;return;}
        e.inputBarKind=next;
        delete e.goal;
        if(next==="fixed")e.inputLoadMode="total";
        else if(next==="plates"&&prior==="fixed")e.inputLoadMode="total";
        for(const set of e.sets)if(set.input){delete set.input.kg;if(!Object.keys(set.input).length)delete set.input;}
        save();render();return;
      }
      if (kind === "loadMode" && FitnessUsage.bar(h.exercises[i]) && Object.hasOwn(barModes, el.value)) {
        const exercise = h.exercises[i];
        exercise.inputLoadMode = el.value;
        if(el.value==="plates")exercise.inputBarKind="plates";
        for (const set of exercise.sets) if (set.input) {
          delete set.input.kg;
          if (!Object.keys(set.input).length) delete set.input;
        }
        save();
        render();
        return;
      }
      if (kind === "guideVoice") setVoice(el.checked, g);
      else if (kind === "global") h.global = el.value;
      else if (kind === "step") g.steps[i].n = integer(+el.value);
      else if (kind === "pause")
        g.rest = el.value === "0" ? 0 : integer(+el.value, 120);
      else return;
      save();
    } catch (e) {
      report(e);
      render();
    }
  });
  app.addEventListener("input", (ev) => {
    if (committing) return;
    const el = ev.target;
    if(el.dataset.field==="equipmentLoads"){equipmentChips();return;}
    if(el.dataset.field==="equipmentDetected"){
      const check=el.closest("[data-ocr-review]")?.querySelector('[data-field="equipmentOCRConfirmed"]');
      if(check)check.checked=false;
      return;
    }
    if (el.dataset.field === "planName") { planForm.name = el.value; return; }
    if (el.dataset.planConfig) {
      const id = el.dataset.exerciseId, e = engine.catalog[id];
      const config = (planForm.prescriptions[id] ??= { sets:e.sets, minReps:e.minReps, maxReps:e.maxReps, restSeconds:e.restSeconds });
      config[el.dataset.planConfig] = el.valueAsNumber;
      return;
    }
    const [kind, i, j] = (el.dataset.field || "").split(":");
    if (!s.draft?.exercises[i]) return;
    if (kind === "load") {
      for (const set of s.draft.exercises[i].sets) (set.input ??= {}).kg = el.value;
    } else if (kind === "rep") {
      const set = s.draft.exercises[i].sets[j];
      (set.input ??= {}).rep = el.value;
    } else return;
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
      e.inputBarKind || e.inputLoadMode || e.sets.some((set) => set.input),
    );
  }
  if (s.draft?.guides)
    guide =
      Object.keys(s.draft.guides).find((k) => s.draft.guides[k].since) || "";
  const reloadRoute=history.state;
  const restoredRoute=restoreReloadRoute(reloadRoute);
  if(tab!=="today"||detail)guide="";
  render();
  if(restoredRoute&&reloadRoute.fitnessOverlay==="exercise"&&exerciseOpen>=0){
    history.replaceState({...navState(),fitnessOverlay:"exercise",fitnessEditor:exerciseOpen},"");
  }else if(restoredRoute&&reloadRoute.fitnessGuide&&guide===reloadRoute.fitnessGuide){
    history.replaceState({...navState(),fitnessGuide:guide},"");
  }else rememberNavigation();
  tick();
  requestAnimationFrame(()=>{
    if(restoredRoute)window.scrollTo(0,Number.isFinite(reloadRoute.scroll)?reloadRoute.scroll:0);
    showTransition();
  });
  setInterval(tick, 250);
};
