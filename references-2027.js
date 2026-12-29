"use strict";
const FitnessReferences = (() => {
  function kilograms(value, basis) {
    if (typeof value !== "string") return null;
    const match = /^(?:(2)\s*[x×]\s*)?(\d+(?:[.,]\d+)?)\s*kg$/i.exec(
      value.trim(),
    );
    if (!match || (match[1] && basis !== "per_hand")) return null;
    const kg = Number(match[2].replace(",", "."));
    return kg > 0 ? kg : null;
  }

  function historical(archive, exercise, entry) {
    const bodyweight = exercise.loadBasis === "bodyweight";
    if (
      !entry?.catalogMatch ||
      exercise.loadBasis !== entry.loadBasis ||
      exercise.conditions
    )
      return { level: bodyweight ? "poids_du_corps" : "a_calibrer" };
    const rows = [...archive.history].sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        String(b.end ?? "").localeCompare(String(a.end ?? "")),
    );
    for (const session of rows) {
      for (const set of session.exercises) {
        if (
          set.id !== exercise.id ||
          !["Réussi", "Échoué"].includes(set.status) ||
          !Array.isArray(set.setReps) || !set.setReps.some((r) => Number.isInteger(r) && r >= 0) ||
          set.equipment ||
          (typeof set.perSide === "boolean" && set.perSide !== exercise.perSide) ||
          (set.loadBasis && set.loadBasis !== exercise.loadBasis)
        )
          continue;
        const kg = kilograms(set.actual, exercise.loadBasis);
        if (!kg && !bodyweight) continue;
        const confirmed =
          set.loadBasis === exercise.loadBasis &&
          set.perSide === exercise.perSide &&
          set.restSeconds === exercise.restSeconds &&
          set.target === exercise.target &&
          set.setReps.length === exercise.sets.length;
        return {
          level: bodyweight ? "poids_du_corps" : confirmed ? "fiable" : "indicative",
          comparable: confirmed,
          kg: bodyweight ? 0 : kg,
          reps: set.setReps.map((rep) => Number.isInteger(rep) && rep >= 0 && rep <= 999 ? rep : null),
          date: session.date,
          source: "serie",
        };
      }
    }
    if (bodyweight) return { level: "poids_du_corps" };
    const params = archive.params?.[exercise.id];
    for (const [source, value] of [
      ["mémoire historique", archive.sharedProgress?.[exercise.id]?.charge],
      ["référence historique", archive.refs?.[exercise.id]],
      ["paramètre historique", params?.charge],
    ]) {
      const kg = kilograms(value, exercise.loadBasis);
      if (kg && (!params?.loadBasis || params.loadBasis === exercise.loadBasis))
        return { level: "indicative", kg, source };
    }
    return { level: "a_calibrer" };
  }

  function common(history, exercise) {
    const persistent = history
      .filter(
        (x) =>
          x.id === exercise.id &&
          x.loadBasis === exercise.loadBasis &&
          x.perSide === exercise.perSide &&
          x.conditions === exercise.conditions &&
          x.sets.some((s) => s.reps !== null),
      )
      .sort((a, b) => b.finishedAt - a.finishedAt)[0];
    if (!persistent) return null;
    const performed = persistent.sets.filter((s) => s.reps !== null);
    const relevant = [...performed]
      .reverse()
      .find((s) => s.reps >= Number(exercise.target.split("–")[0]));
    return { ...persistent, suggestion: relevant?.load ?? null };
  }

  return { historical, common };
})();
