/* Staged adapter: does not modify legacy state or activate the programme. */
(function (root) {
  "use strict";
  const p = root.FITNESS_PROGRAM_2027;
  if (!p) throw Error("Programme 2027 absent");
  const map = {
    G1A: "G1.1",
    G1B: "G1.2",
    G2A: "G2.1",
    G2B: "G2.2",
    G3A: "G3.1",
    G3B: "G3.2",
    "FULL MIX 1": "FM1",
    "FULL MIX 2": "FM2",
  };
  const sessions = Object.fromEntries(
    Object.entries(map).map(([code, key]) => [
      code,
      p.sessions[key].map((e, i) =>
        Object.freeze({ ...e, n: i + 1, remark: e.note || "" }),
      ),
    ]),
  );
  const catalog = Object.fromEntries(
    Object.values(sessions)
      .flat()
      .map((x) => [x.id, x]),
  );
  function plan(week) {
    if (week === 0)
      return [null, null, null, null, "FULL MIX 1", "FULL MIX 2", null];
    if (!Number.isInteger(week) || week < 1 || week > 12)
      throw Error("Semaine invalide");
    const c = week % 2 ? "A" : "B";
    return [
      "G1" + c,
      "G2" + c,
      "G3" + c,
      "ATHLÉTIQUE " + ["A", "B", "C", "D"][(week - 1) % 4],
      "FULL MIX 1",
      "FULL MIX 2",
      null,
    ];
  }
  const isSunday = (date) => new Date(date + "T12:00:00Z").getUTCDay() === 0;
  function allowedSessions(week, date) {
    const planned = plan(week).filter(Boolean);
    // The weekly plan is a recommendation; manual ATH choices are independent.
    if (week === 0) return planned;
    return [...new Set([...planned, ...["A", "B", "C", "D"].map((letter) => "ATHLÉTIQUE " + letter)])];
  }
  function canStartSession(week,date,code,logs=[]) {
  if (!Number.isInteger(week) || week < 0 || week > 12) return false;
  if (code === "LIBRE") return true;
  if (!allowedSessions(week,date).includes(code)) return false;
  // Same-day repetition is shown as an explicit choice, not as a catch-up.
  if (logs.some(entry=>entry.code===code && entry.date===date)) return true;
  return !(isSunday(date) && code.startsWith("G") && logs.some(entry=>entry.code===code && entry.week===week));
}
  function validPrescription(p) {
    return p && Number.isInteger(p.sets) && p.sets >= 1 && p.sets <= 16 &&
      Number.isInteger(p.minReps) && Number.isInteger(p.maxReps) && p.minReps >= 1 &&
      p.minReps <= p.maxReps && p.maxReps <= 999 && Number.isInteger(p.restSeconds) &&
      p.restSeconds >= 1 && p.restSeconds <= 120;
  }
  function occurrence(code, id) {
    return sessions[code]?.find((e) => e.id === id) || null;
  }
  function parameters(code, id) {
    const e = occurrence(code, id);
    if (!e) return null;
    return {
      type: "strength",
      series: String(e.sets),
      repetitions: String(e.minReps),
      target: `${e.minReps}–${e.maxReps}`,
      reposSeries: e.restSeconds + " s",
      perSide: e.perSide,
      initialReference: e.catalogMatch ? e.initialReference : null,
    };
  }
  function createDraft(code) {
    const entries = sessions[code];
    if (!entries) return null;
    return {
      programId: "2027",
      code,
      exercises: entries.map((e) => ({
        id: e.id,
        name: e.name,
        loadBasis: e.loadBasis,
        muscle: e.muscle,
        note: e.note,
        conditions: "",
        target: `${e.minReps}–${e.maxReps}`,
        restSeconds: e.restSeconds,
        perSide: e.perSide,
        reference: e.catalogMatch ? e.initialReference : null,
        sets: Array.from({ length: e.sets }, () => ({
          reps: null,
          load: null,
        })),
      })),
    };
  }
  function freeDraft(id) {
    const source = catalog[id];
    if (!source) return null;
    const code = Object.keys(sessions).find((k) =>
      sessions[k].includes(source),
    );
    const exercise = createDraft(code).exercises.find((e) => e.id === id);
    return { programId: "2027", code: "LIBRE", exercises: [exercise] };
  }
  root.FITNESS_ENGINE_2027 = Object.freeze({
    sessions: Object.freeze(sessions),
    plan,
    isSunday,
    allowedSessions,
    canStartSession,
    validPrescription,
    catalog: Object.freeze(catalog),
    freeDraft,
    occurrence,
    parameters,
    createDraft,
  });
})(window);
