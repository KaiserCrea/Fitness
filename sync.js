"use strict";
const Sync = (() => {
  const schema = "kaisercrea.sync",
    out = "kc-sync:fitness",
    incoming = "kc-sync:sculptex",
    cache = "kc-sync-in:fitness",
    device = "kc-sync-device:fitness";
  const fields = {
    weight: "kg water_probable trend_kg",
    waist: "cm",
    measure: "site side cm",
    phase: "phase start",
    nutrition: "kcal protein_g target_kcal target_protein_g ecart logged",
    energy: "maintenance_kcal source surplus_or_deficit_kcal",
  };
  const stamp = (x) =>
    typeof x === "string" &&
    /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(x) &&
    Number.isFinite(Date.parse(x)) &&
    Fit.date(x.slice(0, 10));
  const str = (x) => typeof x === "string" && !!x.trim();
  const sites = ["arm", "thigh", "calf", "chest", "shoulders", "hips"];
  const sides = ["left", "right", "bilateral"];
  const fitnessTypes = new Set([
    "session",
    "performance",
    "recovery",
    "cycle",
    "attendance",
    "measure",
  ]);
  function validField(k, v) {
    if (k === "site") return sites.includes(v);
    if (k === "side") return sides.includes(v);
    if (k === "phase")
      return ["seche", "entretien", "construction"].includes(v);
    if (k === "start") return Fit.date(v);
    if (k === "source") return ["donnees", "formule"].includes(v);
    if (["water_probable", "logged"].includes(k)) return typeof v === "boolean";
    if (k === "ecart" && typeof v === "boolean") return true;
    if (typeof v !== "number" || !Number.isFinite(v)) return false;
    if (["kg", "trend_kg", "cm", "maintenance_kcal"].includes(k)) return v > 0;
    return ["ecart", "surplus_or_deficit_kcal"].includes(k) || v >= 0;
  }
  function decode(raw, source) {
    if (!raw) return [];
    const b = JSON.parse(raw);
    if (
      b.schema !== schema ||
      b.version !== 1 ||
      b.source !== source ||
      !str(b.device_id) ||
      !stamp(b.generated_at) ||
      !Array.isArray(b.records)
    )
      throw Error("Enveloppe incompatible");
    const results = new Map();
    for (let x of b.records) {
      if (
        !x ||
        !str(x.type) ||
        !Fit.date(x.date) ||
        !str(x.id) ||
        !x.id.startsWith(source + ":" + x.type + ":") ||
        !x.id.split(":").at(-1) ||
        !str(x.device_id) ||
        !stamp(x.updated_at) ||
        !Number.isSafeInteger(x.rev) ||
        x.rev < 1 ||
        typeof x.deleted !== "boolean" ||
        (!x.deleted &&
          (!x.data || typeof x.data !== "object" || Array.isArray(x.data)))
      )
        continue;
      if (source === "fitness" && !fitnessTypes.has(x.type)) continue;
      if (source === "sculptex") {
        const validMeasureId = sites.some((site) =>
          sides.some(
            (side) =>
              x.id === "sculptex:measure:" + x.date + ":" + site + ":" + side &&
              (x.deleted ||
                (x.data.site === site &&
                  x.data.side === side &&
                  validField("cm", x.data.cm))),
          ),
        );
        if (
          !Object.hasOwn(fields, x.type) ||
          (x.type === "measure"
            ? !validMeasureId
            : x.id !== source + ":" + x.type + ":" + x.date) ||
          (x.type === "energy" && new Date(x.date).getUTCDay() !== 1)
        )
          continue;
        x.data = x.deleted
          ? {}
          : Object.fromEntries(
              fields[x.type]
                .split(" ")
                .filter((k) => validField(k, x.data[k]))
                .map((k) => [k, x.data[k]]),
            );
        if (!x.deleted && !Object.keys(x.data).length) continue;
      }
      if (source === "sculptex") {
        const { id, type, date, updated_at, rev, device_id, deleted, data } = x;
        x = { id, type, date, updated_at, rev, device_id, deleted, data };
      }
      const old = results.get(x.id);
      if (!old || wins(x, old)) results.set(x.id, x);
    }
    return [...results.values()];
  }
  function wins(candidate, current) {
    if (candidate.rev !== current.rev) return candidate.rev > current.rev;
    const time =
      Date.parse(candidate.updated_at) - Date.parse(current.updated_at);
    if (time) return time > 0;
    const fraction = (x) =>
      (x.updated_at.split(".")[1] || "")
        .replace(/Z$|0+$/g, "")
        .replace(/0+$/, "");
    const a = fraction(candidate),
      b = fraction(current);
    if (a !== b) return a > b;
    if (candidate.device_id !== current.device_id)
      return candidate.device_id > current.device_id;
    return candidate.deleted && !current.deleted;
  }
  function envelope(records, source, device_id) {
    return {
      schema,
      version: 1,
      source,
      device_id,
      generated_at: new Date().toISOString(),
      records,
    };
  }
  function identity() {
    if (!localStorage.getItem(device))
      localStorage.setItem(device, crypto.randomUUID());
    return localStorage.getItem(device);
  }
  function receive() {
    const raw = localStorage.getItem(incoming);
    if (!raw) return;
    const previous = decode(localStorage.getItem(cache), "sculptex");
    const records = decode(
      JSON.stringify(
        envelope(
          [...previous, ...decode(raw, "sculptex")],
          "sculptex",
          identity(),
        ),
      ),
      "sculptex",
    );
    if (JSON.stringify(previous) === JSON.stringify(records)) return;
    localStorage.setItem(
      cache,
      JSON.stringify(envelope(records, "sculptex", identity())),
    );
  }
  function publish(s, today, week) {
    const device_id = identity(),
      now = new Date().toISOString(),
      old = new Map(
        decode(localStorage.getItem(out), "fitness").map((x) => [x.id, x]),
      ),
      next = new Map();
    function put(type, key, date, data, deleted = false) {
      const id = "fitness:" + type + ":" + key,
        prev = old.get(id);
      const same =
        prev &&
        prev.date === date &&
        prev.deleted === deleted &&
        JSON.stringify(data) === JSON.stringify(prev.data);
      next.set(
        id,
        same
          ? prev
          : {
              id,
              type,
              date,
              data,
              deleted,
              device_id,
              rev: (prev?.rev || 0) + 1,
              updated_at: now,
            },
      );
    }
    const program_id = "2027";
    if (s.start)
      put("cycle", program_id + ":" + s.start, s.start, {
        program_id,
        start_date: s.start,
        week: Math.max(0, Math.min(12, week)),
        planned_weeks: 12,
      });
    for (const h of s.logs) {
      let sets_total = 0,
        tonnage_kg = 0;
      const sets_by_muscle = {};
      for (const e of h.exercises) {
        const a = e.sets.filter((x) => x.reps !== null);
        if (!a.length) continue;
        sets_total += a.length;
        sets_by_muscle[e.muscle] = (sets_by_muscle[e.muscle] || 0) + a.length;
        // Sync V1 has no plate-only load basis. Do not send it as a total bar load.
        if (e.loadMode === "plates") continue;
        tonnage_kg += Fit.sum(
          a.map(
            (x) =>
              x.load *
              x.reps *
              (e.loadBasis === "per_hand" || e.perSide ? 2 : 1),
          ),
        );
        if (a.length !== e.sets.length) continue;
        const best = a.reduce((b, x) =>
          x.load > b.load || (x.load === b.load && x.reps > b.reps) ? x : b,
        );
        put("performance", h.sessionId + ":" + e.id, h.date, {
          program_id,
          session_id: h.sessionId,
          exercise_id: e.id,
          exercise_name: e.name,
          load_kg: best.load,
          load_basis: e.loadBasis,
          reps: best.reps,
          sets_count: a.length,
          reps_total: Fit.sum(a.map((x) => x.reps)),
          rest_s: e.restSeconds,
          e1rm_kg: best.load ? best.load * (1 + best.reps / 30) : null,
        });
      }
      put("session", h.sessionId, h.date, {
        program_id,
        session_type: h.cardio
          ? "athletique"
          : h.code === "LIBRE"
            ? "libre"
            : "musculation",
        cycle_week: h.week,
        name: h.code,
        duration_min: Math.round((h.finishedAt - h.startedAt) / 60000),
        sets_total,
        tonnage_kg,
        sets_by_muscle,
        rpe_avg: null,
      });
    }
    for (const c of s.checks) {
      if (Object.keys(c.recovery).length)
        put("recovery", c.date, c.date, c.recovery);
    }
    for (const y of new Set(
      [
        today,
        ...s.logs.map((h) => h.date),
        ...s.visits,
        ...s.archive.history.map((h) => h.date),
      ].map((d) => d.slice(0, 4)),
    )) {
      const a = Fit.attendance(s, y),
        period_start = y + "-01-01",
        period_end = y + "-12-31";
      put("attendance", period_start + ":" + period_end, period_start, {
        period_start,
        period_end,
        training_days: a.days,
        completed_sessions: a.sessions,
        target_sessions: null,
      });
    }
    for (const x of old.values())
      if (x.deleted && !next.has(x.id)) next.set(x.id, x);
      else if (!next.has(x.id))
        put(
          x.type,
          x.id.slice(("fitness:" + x.type + ":").length),
          x.date,
          {},
          true,
        );
    if (
      old.size === next.size &&
      [...next].every(([id, value]) => old.get(id) === value) &&
      localStorage.getItem(out)
    )
      return;
    localStorage.setItem(
      out,
      JSON.stringify(envelope([...next.values()], "fitness", device_id)),
    );
  }
  return { receive, publish, decode, cache, incoming };
})();
