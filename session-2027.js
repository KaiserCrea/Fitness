/* Isolated session lifecycle; no writes to legacy storage. */
(function (root) {
  "use strict";
  const engine = root.FITNESS_ENGINE_2027;
  function start(code, now = Date.now(), exerciseId) {
    const draft =
      code === "LIBRE"
        ? engine.freeDraft(exerciseId)
        : engine.createDraft(code);
    if (!draft) throw Error("Séance inconnue");
    return {
      ...draft,
      sessionId: root.crypto.randomUUID(),
      startedAt: now,
      status: "active",
      restUntil: null,
    };
  }
  function record(
    session,
    exerciseIndex,
    setIndex,
    reps,
    load,
    now = Date.now(),
  ) {
    if (session.status !== "active") throw Error("Séance inactive");
    const e = session.exercises[exerciseIndex],
      s = e?.sets[setIndex];
    if (!s) throw Error("Série inconnue");
    if (
      !Number.isInteger(reps) ||
      reps < 1 ||
      reps > 999 ||
      (load !== null && (!Number.isFinite(load) || load < 0))
    )
      throw Error("Saisie invalide");
    if (e.loadBasis === "bodyweight") {
      if (load !== null && load !== 0)
        throw Error("Charge externe incompatible");
      load = 0;
    } else if (!(load > 0)) throw Error("Charge manquante");
    delete s.skipped;
    s.reps = reps;
    s.load = load;
    s.recordedAt = now;
    session.restUntil = now + e.restSeconds * 1000;
    return session;
  }
  function skip(session, i, j) {
    if (session.status !== "active") throw Error("Séance inactive");
    const s = session.exercises[i]?.sets[j];
    if (!s) throw Error("Série inconnue");
    if (s.reps !== null) throw Error("Série déjà enregistrée");
    s.skipped = true;
    return session;
  }
  function remaining(session, now = Date.now()) {
    return Math.max(0, Math.ceil(((session.restUntil || 0) - now) / 1000));
  }
  function finish(session, now = Date.now()) {
    if (session.status !== "active") throw Error("Séance inactive");
    if (
      session.exercises.some((e) =>
        e.sets.some((s) => s.reps === null && !s.skipped),
      )
    )
      throw Error("Séries non renseignées");
    if (!session.exercises.some((e) => e.sets.some((s) => s.reps !== null)))
      throw Error("Aucune série réalisée");
    if (now < session.startedAt) throw Error("Date invalide");
    session.status = "finished";
    session.finishedAt = now;
    session.restUntil = null;
    return JSON.parse(JSON.stringify(session));
  }
  function recommendation(exercise) {
    const max = Number(exercise.target.split("–")[1]);
    const sets = exercise.sets;
    if (sets.some((s) => s.reps === null)) return "incomplete";
    if (exercise.loadBasis === "bodyweight") return "maintain";
    if (
      sets.some((s) => s.load === null) ||
      !sets.every((s) => s.load === sets[0].load)
    )
      return "review";
    return sets.every((s) => s.reps >= max) ? "consider_increase" : "maintain";
  }
  root.FITNESS_SESSION_2027 = Object.freeze({
    start,
    record,
    skip,
    remaining,
    finish,
    recommendation,
  });
})(window);
