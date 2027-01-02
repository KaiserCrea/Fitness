"use strict";
async function cycleStore() {
  const db = await new Promise((ok, no) => {
    const r = indexedDB.open("fitness-cycle-2027", 1);
    r.onupgradeneeded = () => r.result.createObjectStore("versions");
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
    r.onblocked = () =>
      no(Error("Fermez les autres onglets Fitness puis réessayez."));
  });
  let rev = 0,
    queue = Promise.resolve();
  async function read(key = "current", adopt = true) {
    return new Promise((ok, no) => {
      const r = db.transaction("versions").objectStore("versions").get(key);
      r.onsuccess = () => {
        if (adopt && key === "current") rev = r.result?.rev || 0;
        ok(r.result?.value);
      };
      r.onerror = () => no(r.error);
    });
  }
  function save(value, protect = false) {
    const copy = structuredClone(value);
    queue = queue.then(
      () =>
        new Promise((ok, no) => {
          const tx = db.transaction("versions", "readwrite"),
            os = tx.objectStore("versions"),
            r = os.get("current");
          r.onsuccess = () => {
            if ((r.result?.rev || 0) !== rev) return tx.abort();
            if (protect && r.result) os.put(r.result, "previous");
            os.put({ value: copy, rev: rev + 1 }, "current");
            const check = os.get("current");
            check.onsuccess = () => {
              if (JSON.stringify(check.result.value) !== JSON.stringify(copy))
                tx.abort();
            };
          };
          tx.oncomplete = () => {
            rev++;
            ok();
          };
          tx.onabort = () =>
            no(tx.error || Error("Conflit de version. Rechargez la page."));
        }),
    );
    return queue;
  }
  return { read, peek: () => read("current", false), save };
}
function verifyCycle(s) {
  const fail = () => {
    throw Error("Données du cycle invalides");
  };
  if (
    !s ||
    s.schema !== 1 ||
    (s.calendar !== undefined &&
      (!["civil-2027", "civil-monday"].includes(s.calendar) ||
        (s.start !== null &&
          (s.calendar === "civil-2027"
            ? s.start !== Fit.opening
            : !Fit.isMonday(s.start))))) ||
    !Array.isArray(s.archive?.history) ||
    !Array.isArray(s.visits) ||
    !Array.isArray(s.logs) ||
    !Array.isArray(s.checks) ||
    !Array.isArray(s.archives) ||
    (s.start !== null && !Fit.date(s.start))
  )
    fail();
  if (
    s.visits.some(
      (x) => !Fit.date(x) || x < "2026-01-01" || x > "2026-09-13",
    ) ||
    new Set(s.visits).size !== s.visits.length
  )
    fail();
  if (
    !s.settings ||
    typeof s.settings !== "object" ||
    Array.isArray(s.settings) ||
    !s.strategy ||
    s.archives.some(
      (t) => typeof t !== "string" || !Array.isArray(JSON.parse(t)?.history),
    )
  )
    fail();
  if (s.freePlans !== undefined) {
    if (
      !Array.isArray(s.freePlans) ||
      !s.freePlans.every(
        (p) =>
          p &&
          typeof p.id === "string" &&
          /^[a-f0-9-]{36}$/.test(p.id) &&
          typeof p.name === "string" &&
          p.name.trim().length > 0 &&
          p.name.length <= 80 &&
          Array.isArray(p.ids) &&
          p.ids.length > 0 &&
          new Set(p.ids).size === p.ids.length &&
          p.ids.every((id) => Object.hasOwn(FITNESS_ENGINE_2027.catalog, id)) &&
          (p.prescriptions === undefined || (p.prescriptions && typeof p.prescriptions === "object" &&
            !Array.isArray(p.prescriptions) && Object.entries(p.prescriptions).every(([id, value]) =>
              p.ids.includes(id) && FITNESS_ENGINE_2027.validPrescription(value)))),
      ) ||
      new Set(s.freePlans.map((p) => p.id)).size !== s.freePlans.length
    )
      fail();
  }
  for (const [key, v] of Object.entries(s.settings)) {
    const [code, id] = key.split(":");
    if (
      !(code === "LIBRE"
        ? FITNESS_ENGINE_2027.catalog[id]
        : (FITNESS_ENGINE_2027.occurrence(code, id) ||
          FITNESS_ENGINE_2027.legacySessions[code]?.find(e => e.id === id))) ||
      !["bodyweight", "per_hand", "machine", "total"].includes(v.loadBasis) ||
      !Number.isInteger(v.restSeconds) ||
      v.restSeconds < 1 ||
      v.restSeconds > 120 ||
      typeof v.conditions !== "string"
    )
      fail();
  }
  for (const h of s.archive.history)
    if (
      !Array.isArray(h?.exercises) ||
      h.exercises.some((e) => !e || typeof e !== "object")
    )
      fail();
  const seen = new Set();
  for (const h of s.archive.history.concat(s.logs, s.draft ? [s.draft] : [])) {
    const id = h.sessionId || h.id;
    if (!id || seen.has(id) || !Fit.date(h.date) || !Array.isArray(h.exercises))
      fail();
    seen.add(id);
  }
  for (const h of [...s.logs, ...(s.draft ? [s.draft] : [])]) {
    if (
      !/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(
        h.sessionId,
      ) ||
      !Number.isFinite(h.startedAt) ||
      !s.start ||
      h.date < s.start ||
      (s.calendar && Fit.week(s.start, h.date, s.calendar) !== h.week) ||
      (!FITNESS_ENGINE_2027.allowedSessions(h.week, h.date).includes(h.code) &&
        h.code !== "LIBRE") ||
      !h.code
    )
      fail();
    if (h.transitions !== undefined && !FitnessUsage.validTransitions(h)) fail();
    if (h.warmup !== undefined) {
      const w = h.warmup;
      if (!w || !Number.isInteger(w.elapsed) || w.elapsed < 0 || w.elapsed > FitnessUsage.warmupLimit ||
          typeof w.notified !== "boolean" ||
          (w.since !== null && (!Number.isInteger(w.since) || w.since < h.startedAt)) ||
          (w.endedAt === null ? h !== s.draft : w.since !== null || !Number.isInteger(w.endedAt) ||
            w.endedAt - h.startedAt < w.elapsed || (h.finishedAt !== undefined && w.endedAt > h.finishedAt))) fail();
    }
    if (h.durations !== undefined) {
      const { total, waiting, effective } = h.durations ?? {};
      if (h === s.draft || ![total, waiting, effective].every((n) => Number.isInteger(n) && n >= 0) ||
          total !== waiting + effective + FitnessUsage.warmupExcluded(h, h.finishedAt) ||
          waiting !== FitnessUsage.measuredWaiting(h)) fail();
    }
    for (const k of ["reportedStart", "reportedEnd"])
      if (
        h[k] !== undefined &&
        (typeof h[k] !== "string" || !/^([01]\d|2[0-3]):[0-5]\d$/.test(h[k]))
      )
        fail();
    if (
      h.freeName !== undefined &&
      (h.code !== "LIBRE" ||
        typeof h.freeName !== "string" ||
        h.freeName.length > 80)
    )
      fail();
    if (!h.cardio && h.status !== (h === s.draft ? "active" : "finished"))
      fail();
    if (
      h !== s.draft &&
      (!Number.isFinite(h.finishedAt) || h.finishedAt < h.startedAt)
    )
      fail();
    if (h.cardio) {
      if (
        !h.code.startsWith("ATHLÉTIQUE ") ||
        h.exercises.length ||
        !h.guides?.M ||
        !h.guides?.[h.code.at(-1)]
      )
        fail();
      const blocks = FITNESS_ATHLETIC_2027.get(h.code.at(-1)),
        d = h.cardio;
      if (
        typeof d.finished !== "boolean" ||
        d.finished !== (d.block === blocks.length) ||
        (d.runningSince !== null && !Number.isFinite(d.runningSince)) ||
        !Number.isFinite(d.elapsed) ||
        d.elapsed < 0 ||
        !Array.isArray(d.blocks) ||
        !Array.isArray(d.results) ||
        d.blocks.length !== blocks.length ||
        d.results.length !== d.block ||
        !Number.isInteger(d.block) ||
        d.block < 0 ||
        d.block > blocks.length ||
        !Number.isInteger(d.step) ||
        d.step < 0 ||
        (!d.finished && !d.blocks[d.block]?.[d.step])
      )
        fail();
      for (const [i, b] of d.blocks.entries()) {
        if (
          !Array.isArray(b) ||
          b.length !== blocks[i].length ||
          b.some(
            (x, j) =>
              !x ||
              x.machine !== blocks[i][j].machine ||
              Object.keys(blocks[i][j]).some((key) => !Object.hasOwn(x, key)) ||
              Object.entries(x).some(
                ([k, v]) =>
                  !Object.hasOwn(blocks[i][j], k) ||
                  (k !== "machine" &&
                    JSON.stringify(v) !== JSON.stringify(blocks[i][j][k]) &&
                    !(
                      h.code === "ATHLÉTIQUE A" &&
                      i === 2 &&
                      j === 14 &&
                      k === "speed" &&
                      v === null
                    ) &&
                    (!Number.isFinite(v) || v < 0)),
              ) ||
              !Number.isInteger(x.seconds) ||
              x.seconds <= 0,
          )
        )
          fail();
      }
      if (
        d.results.some(
          (x, i) =>
            x.block !== i ||
            typeof x.skipped !== "boolean" ||
            (!x.skipped &&
              !FITNESS_ATHLETIC_2027.difficulty.includes(x.difficulty)),
        )
      )
        fail();
      if (
        h.cardio.code !== h.code.at(-1) ||
        !Array.isArray(h.cardio.results) ||
        !h.guides ||
        !Array.isArray(h.cardio.blocks)
      )
        fail();
      const expected = new Set(["M", h.code.at(-1)]);
      if (Object.keys(h.guides).some((key) => !expected.has(key))) fail();
      for (const [key, g] of Object.entries(h.guides))
        if (
          !g ||
          (g.since != null && !Number.isFinite(g.since)) ||
          !Number.isInteger(g.index) ||
          g.index < 0 ||
          !Number.isFinite(g.elapsed) ||
          g.elapsed < 0 ||
          !Number.isFinite(g.mark) ||
          !Number.isInteger(g.rest) ||
          g.rest < 0 ||
          g.rest > 120 ||
          !Array.isArray(g.steps) ||
          g.steps.length !== Fit.guide(key).steps.length ||
          g.steps.some(
            (x) =>
              !x ||
              typeof x.name !== "string" ||
              typeof x.seconds !== "boolean" ||
              !Number.isInteger(x.n) ||
              x.n < 1,
          ) ||
          (key === "M" && g.index > g.steps.length)
        )
          fail();
    } else {
      const plan = FITNESS_ENGINE_2027.savedPlan(h);
      if (
        h.code === "LIBRE" &&
        (!plan.length ||
          plan.some((e) => !e) ||
          new Set(plan.map((e) => e.id)).size !== plan.length)
      )
        fail();
      if (!plan || plan.length !== h.exercises.length) fail();
      h.exercises.forEach((e, i) => {
        const custom = e?.customPrescription;
        if (custom !== undefined && (h.code !== "LIBRE" || !FITNESS_ENGINE_2027.validPrescription(custom))) fail();
        const prescription = custom || plan[i];
        if (
          !e ||
          !FITNESS_ENGINE_2027.sameName(e,plan[i]) ||
          e.target !== prescription.minReps + "–" + prescription.maxReps ||
          e.perSide !== plan[i].perSide ||
          (e.muscle !== plan[i].muscle &&
            !(e.id === "ex-ecarte-unilateral-a-la-poulie-basse" && e.muscle === "épaules" && plan[i].muscle === "pectoraux")) ||
          e.id !== plan[i].id ||
          !Array.isArray(e.sets) ||
          e.sets.length !== prescription.sets ||
          !["machine", "total", "per_hand", "bodyweight"].includes(
            e.loadBasis,
          ) ||
          !Number.isInteger(e.restSeconds) ||
          e.restSeconds < 1 ||
          e.restSeconds > 120 ||
          (e.result !== undefined && !["Réussi", "Échoué"].includes(e.result))
        )
          fail();
        if (e.equipmentId !== undefined && (typeof e.equipmentId !== "string" || !/^[a-zA-Z0-9_-]{1,80}$/.test(e.equipmentId))) fail();
        if (e.equipmentName !== undefined && (!e.equipmentId || typeof e.equipmentName !== "string" || !e.equipmentName.trim() || e.equipmentName.length > 100)) fail();
        if (e.attempt !== undefined && !FitnessUsage.validAttempt(e.attempt, e)) fail();
        if (e.barKind !== undefined && (!FitnessUsage.bar(e) || !["fixed","plates"].includes(e.barKind) || e.barKind==="fixed"&&e.loadMode==="plates")) fail();
        if (e.inputBarKind !== undefined && (h!==s.draft || !FitnessUsage.bar(e) || !["unknown","fixed","plates"].includes(e.inputBarKind))) fail();
        if (e.loadMode !== undefined && (!FitnessUsage.bar(e) || e.loadMode !== "plates")) fail();
        if (e.inputLoadMode !== undefined && (h !== s.draft || !FitnessUsage.bar(e) ||
            !["total", "plates"].includes(e.inputLoadMode))) fail();
        for (const x of e.sets)
          if (
            !x ||
            (x.reps !== null &&
              (!Number.isInteger(x.reps) ||
                x.reps < 0 ||
                x.reps > 999 ||
                !Number.isFinite(x.load) ||
                (e.loadBasis === "bodyweight" ? x.load !== 0 : x.load <= 0)))
          )
            fail();
      });
    }
    if (h !== s.draft && !hasWork(h)) fail();
  }
  if (s.equipment !== undefined && !FitnessEquipment.valid(s.equipment)) fail();
  if (s.muscleOverrides !== undefined && !FitnessMuscles.validOverrides(s.muscleOverrides)) fail();
  if (s.equipmentReconciliations !== undefined && !FitnessMovement.validReconciliations(s.equipmentReconciliations)) fail();
  if (s.longTermGoal !== undefined && !FitnessStrategy.validGoal(s.longTermGoal)) fail();
  if (s.priorityMuscles !== undefined && !FitnessRecommendations.validPriorities(s.priorityMuscles)) fail();
  if (s.paceSettings !== undefined && !FITNESS_PROGRESSION_2027.validPaceSettings(s.paceSettings)) fail();
  if (s.loadSteps !== undefined && (!s.loadSteps || typeof s.loadSteps !== "object" ||
    Array.isArray(s.loadSteps) || Object.values(s.loadSteps).some((v) =>
      !Number.isFinite(v) || v <= 0))) fail();
  if (s.barModes !== undefined && (!s.barModes || typeof s.barModes !== "object" || Array.isArray(s.barModes) ||
    Object.entries(s.barModes).some(([id, mode]) => !FitnessUsage.bar({ id, loadBasis: "total" }) ||
      !["total", "plates"].includes(mode)))) fail();
  if (s.sleep !== undefined && (!s.sleep || typeof s.sleep !== "object" ||
    Array.isArray(s.sleep) || Object.entries(s.sleep).some(([date, night]) =>
      !Fit.date(date) || !night ||
      (night.minutes !== undefined && (!Number.isInteger(night.minutes) || night.minutes < 0 ||
        night.minutes > 1440 || night.minutes % 15)) ||
      (night.quality !== undefined && !FitnessUsage.qualities.includes(night.quality)) ||
      (night.minutes === undefined && night.quality === undefined)))) fail();
  for (const x of s.checks)
    if (
      !Fit.date(x.date) ||
      !x.measures ||
      !x.recovery ||
      Object.values({ ...x.measures, ...x.recovery }).some(
        (n) => !Number.isFinite(n) || n < 0,
      ) ||
      Object.keys(x.measures).some(
        (k) =>
          !/^(chest|shoulders|hips|(arm|thigh|calf)_(left|right))$/.test(k),
      ) ||
      Object.keys(x.recovery).some(
        (k) =>
          !["fatigue_1_5", "sleep_h", "soreness_1_5", "readiness_1_5"].includes(
            k,
          ),
      )
    )
      fail();
  return s;
}
function hasWork(h) {
  return (
    h.exercises.some((e) => e.sets.some((x) => x.reps !== null)) ||
    h.cardio?.results.some((x) => !x.skipped) ||
    Object.values(h.guides || {}).some((g) => g.index > 0)
  );
}
