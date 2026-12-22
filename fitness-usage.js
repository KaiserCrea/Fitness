"use strict";

const FitnessUsage = (() => {
  const qualities = ["Mauvaise", "Moyenne", "Bonne", "Excellente"];
  const minimum = (e) => Number(e.target.split(/[–-]/)[0]);
  const maximum = (e) => Number(e.target.split(/[–-]/)[1]);
  const repsPresent = (value) => Number.isInteger(value) && value >= 0 && value <= 999;
  const validLoad = (value, e) => value === null ||
    (Number.isFinite(value) && (e.loadBasis === "bodyweight" ? value === 0 : value > 0));
  const uniformLoad = (sets) =>
    sets.length && sets.every((set) => set.load === sets[0].load) ? sets[0].load : null;
  const profile = (e) => JSON.stringify([e.id, e.loadBasis, e.conditions || ""]);
  const protocol = (e) => JSON.stringify([profile(e), e.target, e.restSeconds, e.perSide, e.sets.length]);
  const allRecorded = (e) => e.sets.every((set) => !set.skipped && repsPresent(set.reps));

  function heldObjective(e, objective, recorded) {
    const sameLoad = e.sets.every((set) => !repsPresent(set.reps) || set.load === objective.load);
    return {
      objective,
      load: objective.load,
      reps: sameLoad ? recorded : e.sets.map(() => objective.load === null ? null : objective.reps),
      awaitingLoad: false,
    };
  }

  function seed(e, rows, historical, increment) {
    const occurred = rows.filter((row) => row.id === e.id && row.loadBasis === e.loadBasis &&
      row.perSide === e.perSide && row.conditions === e.conditions &&
      row.sets.some((set) => !set.skipped && repsPresent(set.reps)))
      .sort((a, b) => a.finishedAt - b.finishedAt);
    const matches = occurred.filter((row) => protocol(row) === protocol(e));
    const latest = matches.at(-1), lastActual = occurred.at(-1);
    const established = matches.findLast((row) => row.attempt?.next);
    let planned = established?.attempt.next;
    if (planned?.awaitingLoad && increment > 0)
      planned = assess(established, established.attempt.objective, increment).next;
    else if (planned && ["non_atteint", "partiel"].includes(established.attempt.status))
      planned = heldObjective(established, planned.objective, planned.reps);
    const source = lastActual ? "séance" : historical?.date ? "archive" : historical?.kg ? "repère" : "";
    const measuredLoad = (row) => uniformLoad(row.sets.filter((set) => repsPresent(set.reps)));
    const load = e.loadBasis === "bodyweight" ? 0 :
      (latest ? measuredLoad(latest) : historical?.kg) ?? null;
    const archivedReps = historical?.reps;
    const actual = latest?.sets.map((set) => set.reps) || archivedReps || [];
    // Older records have no stored objective. Base the first prescription on
    // their highest observed series, only when all series are comparable.
    const comparable = latest ? allRecorded(latest) && measuredLoad(latest) !== null :
      historical?.comparable || historical?.level === "fiable";
    const objective = planned?.objective || {
      load: e.loadBasis === "bodyweight" && !actual.length ? null : load,
      reps: comparable && load !== null && actual.length === e.sets.length && actual.every(repsPresent)
        ? Math.max(minimum(e), Math.min(maximum(e), Math.max(...actual))) : minimum(e),
    };
    return {
      source,
      date: lastActual?.date || historical?.date,
      code: lastActual?.code,
      last: lastActual?.sets.map((set) => set.reps) || actual,
      load: lastActual ? measuredLoad(lastActual) : load,
      objective,
      proposal: {
        load: planned ? planned.load : load,
        reps: planned ? planned.reps :
          e.sets.map((_, i) => repsPresent(actual[i]) ? actual[i] : null),
      },
      awaitingLoad: planned?.awaitingLoad === true,
      indicative: !latest && historical?.level === "indicative",
    };
  }

  function assess(e, objective, increment) {
    const load = uniformLoad(e.sets);
    const recorded = e.sets.map((set) => set.reps);
    const next = (goal, values, weight = goal.load, awaitingLoad = false) => ({
      objective: goal, reps: values, load: weight, awaitingLoad,
    });
    const targetValues = (goal) => e.sets.map(() => goal);
    const result = (status, proposal) => ({ objective, status, next: proposal });
    if (!allRecorded(e) || load === null)
      return result("partiel", heldObjective(e, objective, recorded));
    if (objective.load === null || load > objective.load) {
      const goal = { load, reps: minimum(e) };
      return result(objective.load === null ? "initiale" : "recalibrage", next(goal, recorded));
    }
    const lowest = Math.min(...recorded);
    if (load !== objective.load || lowest < objective.reps)
      return result("non_atteint", heldObjective(e, objective, recorded));
    if (lowest >= maximum(e) && e.loadBasis !== "bodyweight") {
      const higher = Number.isFinite(increment) && increment > 0
        ? Math.round((load + increment) * 1000) / 1000 : null;
      if (higher > load) {
        const goal = { load: higher, reps: minimum(e) };
        return result("atteint", next(goal, targetValues(goal.reps)));
      }
      return result("atteint", next({load, reps: maximum(e)}, recorded, load, true));
    }
    const goal = { load, reps: Math.min(maximum(e), lowest + 1) };
    return result("atteint", next(goal, targetValues(goal.reps)));
  }

  function analysisRows(rows) {
    const engine = FITNESS_PROGRESSION_2027;
    const seriesByProtocol = new Map();
    const increasing = (tag) => tag === "progression_reps" || tag === "progression_charge";
    return rows.filter((row) => row.sets.some((set) => repsPresent(set.reps)))
      .sort((a, b) => a.finishedAt - b.finishedAt)
      .map((row) => {
        const key = protocol(row);
        const previous = seriesByProtocol.get(key) || [];
        const badges = [];
        let trend = "Calibration";
        if (!engine.comparable(row, row) || uniformLoad(row.sets) === null)
          return { row, badges, trend: "Données insuffisantes" };
        const atLeastMinimum = row.sets.every((set) => set.reps >= minimum(row));
        if (row.attempt?.status === "atteint") badges.push("Objectif atteint");
        if (previous.length) {
          const last = previous.at(-1);
          const comparison = engine.compare(row, last);
          const compared = [...previous.slice(-3), row];
          const changes = compared.slice(1).map((current, i) => engine.compare(current, compared[i]));
          const load = uniformLoad(row.sets);
          const previousMastered = previous.filter((item) => item.sets.every((set) => set.reps >= minimum(item)));
          const previousPeak = Math.max(...previousMastered.map((item) => uniformLoad(item.sets)));
          const comparableReps = previous.filter((item) => uniformLoad(item.sets) === load);
          const newPeak = row.loadBasis !== "bodyweight" && atLeastMinimum &&
            previousMastered.length > 0 && load > previousPeak;
          if (newPeak) badges.push("Nouveau palier de charge");
          if (newPeak || (comparableReps.length && comparableReps.every((item) =>
            engine.compare(row, item) === "progression_reps"))) badges.push("Record personnel");
          if (comparison === "progression_reps") badges.push("Progression en répétitions");
          if (comparison === "maintien") badges.push("Stabilité");
          if (increasing(comparison)) trend = "Progression";
          else if (changes.length === 3 && changes.every((tag) => ["maintien", "en_retrait"].includes(tag)))
            trend = "Stagnation";
          else if (comparison === "maintien") trend = "Stabilité";
          else if (comparison === "en_retrait") trend = "Régression";
          else trend = "Données insuffisantes";
        }
        seriesByProtocol.set(key, [...previous, row]);
        return { row, badges: [...new Set(badges)], trend };
      });
  }

  function transitionSeconds(from, to) {
    const group = FitnessInsights.groupOf;
    return group(to) !== "Abdos" && group(from) === group(to) ? 120 : 90;
  }

  const pending = (h) => h?.transitions?.at(-1)?.completedAt === null
    ? h.transitions.at(-1) : null;
  const remainingExercise = (e) => e && !e.attempt && !e.result &&
    !e.sets.every((set) => set.skipped || repsPresent(set.reps));

  function selectNext(h, from) {
    const after = h.exercises.findIndex((e, i) => i > from && remainingExercise(e));
    if (after !== -1) return after;
    const before = h.exercises.findIndex((e, i) => i < from && remainingExercise(e));
    return before === -1 ? null : before;
  }

  function redirect(h, to) {
    const active = pending(h);
    if (!active) return;
    if (to === null) {
      active.abandoned = true;
      return;
    }
    if (to === active.from || !remainingExercise(h.exercises[to])) return;
    active.to = to;
    active.abandoned = false;
    active.seconds = transitionSeconds(h.exercises[active.from], h.exercises[to]);
  }

  function startTransition(h, from, now) {
    const to = selectNext(h, from);
    if (to === null || pending(h) || h.transitions?.some((item) => item.from === from)) return;
    (h.transitions ??= []).push({
      from, to, seconds: transitionSeconds(h.exercises[from], h.exercises[to]),
      startedAt: now, completedAt: null, abandoned: false,
    });
  }

  function countdown(active, now) {
    const delta = now - active.startedAt - active.seconds * 1000;
    return { ready: !active.abandoned && delta >= 0, milliseconds: delta };
  }

  function resume(h, now) {
    const active = pending(h);
    if (!active || !remainingExercise(h.exercises[active.to]) || !countdown(active, now).ready) return null;
    active.completedAt = now;
    return active.to;
  }

  function measuredWaiting(h) {
    return (h.transitions || []).reduce((sum, item) =>
      sum + (item.completedAt === null ? 0 : item.completedAt - item.startedAt - item.seconds * 1000), 0);
  }

  function durations(h, end = h.finishedAt) {
    const timestamp = (time, fallback) => {
      if (!time) return fallback;
      const date = new Date(fallback);
      const [hour, minute] = time.split(":").map(Number);
      return date.setHours(hour, minute, 0, 0);
    };
    const start = timestamp(h.reportedStart, h.startedAt);
    const stop = timestamp(h.reportedEnd, end);
    const waiting = measuredWaiting(h);
    const total = stop - start;
    if (!Number.isFinite(total) || waiting < 0 || total < waiting || stop < start)
      throw Error("Horaires incompatibles avec l’attente mesurée. Corrigez le début et la fin.");
    return { total, waiting, effective: total - waiting };
  }

  function durationLabel(milliseconds) {
    const seconds = Math.floor(milliseconds / 1000);
    const minutes = Math.floor(seconds / 60);
    if (minutes >= 60)
      return Math.floor(minutes / 60) + " h " + String(minutes % 60).padStart(2, "0");
    if (minutes === 0) return seconds + " s";
    return minutes + " min" + (seconds % 60 ? " " + seconds % 60 + " s" : "");
  }

  function validAttempt(attempt, e) {
    if (!attempt) return false;
    const validObjective = (goal) => goal && Number.isInteger(goal.reps) &&
      goal.reps >= minimum(e) && goal.reps <= maximum(e) && validLoad(goal.load, e);
    return ["partiel", "initiale", "recalibrage", "atteint", "non_atteint"].includes(attempt.status) &&
      validObjective(attempt.objective) && validObjective(attempt.next?.objective) &&
      validLoad(attempt.next.load, e) && Array.isArray(attempt.next.reps) &&
      attempt.next.reps.length === e.sets.length &&
      attempt.next.reps.every((rep) => rep === null || repsPresent(rep)) &&
      typeof attempt.next.awaitingLoad === "boolean";
  }

  function validTransitions(h) {
    if (!Array.isArray(h.transitions) || h.cardio) return false;
    if (!Array.isArray(h.exercises)) return false;
    const origins = new Set();
    let previousEnd = h.startedAt;
    return h.transitions.every((t, i) => {
      if (!t || !Number.isInteger(t.from) || !Number.isInteger(t.to) ||
          t.from === t.to || !h.exercises[t.from] || !h.exercises[t.to] ||
          origins.has(t.from) || t.seconds !== transitionSeconds(h.exercises[t.from], h.exercises[t.to]) ||
          !Number.isFinite(t.startedAt) || t.startedAt < previousEnd || (h.finishedAt !== undefined && t.startedAt > h.finishedAt) || typeof t.abandoned !== "boolean")
        return false;
      origins.add(t.from);
      if (t.completedAt === null) return i === h.transitions.length - 1;
      previousEnd = t.completedAt;
      return !t.abandoned && Number.isFinite(t.completedAt) &&
        t.completedAt >= t.startedAt + t.seconds * 1000 &&
        (h.finishedAt === undefined || t.completedAt <= h.finishedAt);
    });
  }

  return { qualities, minimum, maximum, uniformLoad, profile, protocol, allRecorded,
    seed, assess, analysisRows, transitionSeconds, pending, remainingExercise, selectNext, redirect, startTransition,
    countdown, resume, durations, durationLabel, measuredWaiting, validAttempt, validTransitions };
})();
