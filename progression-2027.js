/* Pure progression engine. Only completed, comparable 2027 observations. */
(function (root) {
  "use strict";
  function valid(o) {
    return (
      o?.programId === "2027" &&
      typeof o.sessionId === "string" &&
      !!o.sessionId.trim() &&
      Number.isFinite(o.finishedAt) &&
      typeof o.exerciseId === "string" &&
      !!o.exerciseId.trim() &&
      /^\d+[–-]\d+$/.test(o.target) &&
      ["machine", "per_hand", "total", "bodyweight"].includes(o.loadBasis) &&
      o.restSeconds > 0 &&
      Number.isFinite(o.restSeconds) &&
      typeof o.perSide === "boolean" &&
      Array.isArray(o.sets) &&
      o.sets.length > 0 &&
      o.sets.every(
        (s) =>
          Number.isInteger(s.reps) &&
          s.reps > 0 &&
          Number.isFinite(s.load) &&
          (o.loadBasis === "bodyweight" ? s.load === 0 : s.load > 0),
      )
    );
  }
  function comparable(a, b) {
    return (
      valid(a) &&
      valid(b) &&
      [
        "exerciseId",
        "loadBasis",
        "restSeconds",
        "perSide",
        "target",
        "conditions",
      ].every((k) => a[k] === b[k]) &&
      (a.equipmentId || null) === (b.equipmentId || null) &&
      (a.loadMode || "total") === (b.loadMode || "total") &&
      a.sets.length === b.sets.length
    );
  }
  function compare(a, b) {
    if (!comparable(a, b)) return "incomparable";
    const dif = a.sets.map((s, i) => s.load - b.sets[i].load);
    const reps = a.sets.reduce((n, s, i) => n + s.reps - b.sets[i].reps, 0);
    if (dif.every((x) => x === 0))
      return reps > 0
        ? "progression_reps"
        : reps < 0
          ? "en_retrait"
          : "maintien";
    if (
      dif.every((x) => x >= 0) &&
      a.sets.every((s) => s.reps >= Number(a.target.split(/[–-]/)[0]))
    )
      return "progression_charge";
    if (dif.every((x) => x >= 0)) return "charge_hors_cible";
    if (
      dif.every((x) => x <= 0) &&
      a.sets.every((s, i) => s.reps <= b.sets[i].reps)
    )
      return "en_retrait";
    return "mixte";
  }
  // Use only the most recent dated check on or before the observation.
  function recoveryContext(checks, date) {
    if (!Fit.date(date)) return null;
    const day = Date.parse(date + "T00:00:00Z");
    const recent = checks
      .filter(
        (c) =>
          Fit.date(c?.date) &&
          c.date <= date &&
          day - Date.parse(c.date + "T00:00:00Z") <= 2 * 86400000,
      )
      .sort((a, b) => b.date.localeCompare(a.date))[0];
    const r = recent?.recovery || {};
    const scale = (v) => Number.isInteger(v) && v >= 1 && v <= 5;
    const signals = [];
    if (scale(r.fatigue_1_5) && r.fatigue_1_5 >= 4) signals.push("fatigue");
    if (scale(r.soreness_1_5) && r.soreness_1_5 >= 4)
      signals.push("courbatures");
    if (scale(r.readiness_1_5) && r.readiness_1_5 <= 2)
      signals.push("disponibilite");
    if (Number.isFinite(r.sleep_h) && r.sleep_h >= 0 && r.sleep_h < 6)
      signals.push("sommeil");
    return recent ? { date: recent.date, signals } : null;
  }
  // Dietary context is advisory only: use logged days before the session.
  function nutritionContext(records, date) {
    if (!Fit.date(date)) return null;
    const day = Date.parse(date + "T00:00:00Z");
    const recent = records.filter(
      (r) =>
        r?.type === "nutrition" &&
        !r.deleted &&
        Fit.date(r.date) &&
        r.date < date &&
        day - Date.parse(r.date + "T00:00:00Z") <= 7 * 86400000 &&
        r.data?.logged === true,
    );
    const days = [...new Map(recent.map((r) => [r.date, r.data])).values()];
    const low = (actual, target) => {
      const valid = days.filter(
        (d) =>
          Number.isFinite(d[actual]) &&
          d[actual] >= 0 &&
          Number.isFinite(d[target]) &&
          d[target] > 0,
      );
      return (
        valid.length >= 3 &&
        valid.filter((d) => d[actual] < 0.85 * d[target]).length >= 3
      );
    };
    const signals = [];
    if (low("protein_g", "target_protein_g")) signals.push("proteines");
    if (low("kcal", "target_kcal")) signals.push("energie");
    return { days: days.length, signals };
  }
  function analyze(current, history = [], checks = [], nutrition = []) {
    if (!valid(current))
      return {
        badge: "donnees_insuffisantes",
        trend: "indeterminee",
        advice: "verifier_saisie",
      };
    const prior = history
      .filter(
        (o) =>
          comparable(current, o) &&
          o.sessionId !== current.sessionId &&
          Number.isFinite(o.finishedAt) &&
          o.finishedAt < current.finishedAt,
      )
      .sort((a, b) => a.finishedAt - b.finishedAt);
    const unique = [...new Map(prior.map((o) => [o.sessionId, o])).values()];
    const seq = [...unique.slice(-3), current];
    const changes = seq.slice(1).map((o, i) => compare(o, seq[i]));
    const badge = changes.at(-1) || "reference_initiale";
    let trend = "donnees_insuffisantes";
    if (changes.length >= 3) {
      trend = changes.every((x) => x === "maintien")
        ? "stagnation"
        : changes.every((x) => x === "en_retrait" || x === "charge_hors_cible")
          ? "regression_persistante"
          : changes.every(
                (x) => x === "progression_charge" || x === "progression_reps",
              )
            ? "progression_reguliere"
            : "variable";
    }
    const max = Number(String(current.target).split(/[–-]/).at(-1));
    let advice = "maintenir";
    if (trend === "regression_persistante") advice = "analyser_recuperation";
    else if (badge === "en_retrait" || badge === "charge_hors_cible")
      advice = "observer";
    else if (
      Number.isFinite(max) &&
      max > 0 &&
      current.loadBasis !== "bodyweight" &&
      current.sets.every(
        (s) => s.reps >= max && s.load === current.sets[0].load,
      )
    )
      advice = "envisager_augmentation";
    else if (trend === "stagnation") advice = "analyser_stagnation";
    const recovery = recoveryContext(checks, current.date);
    if (recovery?.signals.length) {
      if (
        trend === "regression_persistante" ||
        badge === "en_retrait" ||
        badge === "charge_hors_cible"
      )
        advice = "recuperation_a_examiner";
      else if (advice === "envisager_augmentation")
        advice = "attendre_recuperation";
    }
    const dietary = nutritionContext(nutrition, current.date);
    if (
      dietary?.signals.length &&
      (badge === "en_retrait" ||
        badge === "charge_hors_cible" ||
        trend === "stagnation" ||
        trend === "regression_persistante")
    ) {
      if (advice !== "recuperation_a_examiner") advice = "nutrition_a_examiner";
    }
    return {
      badge,
      trend,
      advice,
      comparisons: changes.length,
      recovery,
      dietary,
    };
  }
  root.FITNESS_PROGRESSION_2027 = Object.freeze({ compare, comparable, analyze });
})(window);
