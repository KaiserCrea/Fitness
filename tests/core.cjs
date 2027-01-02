const test = require("node:test"),
  assert = require("node:assert/strict"),
  fs = require("node:fs"),
  vm = require("node:vm");
const store = new Map();
global.window = global;
global.localStorage = {
  getItem: (k) => store.get(k),
  setItem: (k, v) => store.set(k, v),
};
for (const name of [
  "program-2027",
  "engine-2027",
  "progression-2027",
  "session-2027",
  "athletic-2027",
  "cardio-session-2027",
  "cycle",
  "sync",
  "fitness-usage",
  "fitness-adaptive",
  "fitness-equipment",
  "fitness-movement",
  "fitness-muscles",
  "fitness-muscle-view",
  "fitness-recommendations",
  "fitness-cross",
  "fitness-strategy",
  "fitness-audit",
  "storage",
  "references-2027",
])
  vm.runInThisContext(fs.readFileSync(name + ".js", "utf8"));
const E = FITNESS_ENGINE_2027,
  P = FITNESS_PROGRESSION_2027,
  S = FITNESS_SESSION_2027,
  C = FITNESS_CARDIO_SESSION_2027;
test("12 semaines, 44 mouvements, 135 séries et rotation", () => {
  for (let w = 1; w <= 12; w++) {
    const p = E.plan(w),
      ex = p.flatMap((k) => E.sessions[k] || []);
    assert.equal(p[0], w % 2 ? "G1A" : "G1B");
    assert.equal(p[3].at(-1), "ABCD"[(w - 1) % 4]);
    assert.equal(ex.length, 44);
    assert.equal(Fit.sum(ex.map((x) => x.sets)), 135);
    assert(ex.every((x) => x.restSeconds <= 120));
  }
  assert.throws(() => E.plan(13));
});
test("les bilans de séance affichent les heures et les attentes courtes gardent les secondes", () => {
  const label = FitnessUsage.durationLabel;
  assert.equal(label(0), "0 s");
  assert.equal(label(20_000), "20 s");
  assert.equal(label(75_000), "1 min 15 s");
  for (const [minutes, expected] of [[85, "1 h 25"], [95, "1 h 35"],
    [97, "1 h 37"], [400, "6 h 40"]])
    assert.equal(label(minutes * 60_000), expected);
});
test("séance vide, partielle, poids du corps et repos", () => {
  let h = S.start("G2A", 0);
  assert.throws(() => S.finish(h));
  assert.throws(() => S.record(h, 0, 0, 8, 0));
  S.record(h, 7, 0, 10, null, 0);
  assert.equal(S.remaining(h, 1000), 89);
  assert.equal(h.exercises[7].sets[0].load, 0);
  h.exercises.forEach((e, i) =>
    e.sets.forEach((x, j) => {
      if (x.reps === null) S.skip(h, i, j);
    }),
  );
  assert.equal(S.finish(h).status, "finished");
  assert.throws(() => S.finish(h));
});
test("comparabilité stricte, quatre performances et doublons", () => {
  const a = [1, 2, 3, 4].map((i) => ({
    sessionId: String(i),
    programId: "2027",
    exerciseId: "a",
    finishedAt: i,
    loadBasis: "machine",
    perSide: false,
    target: "8–12",
    restSeconds: 90,
    sets: [{ load: 10, reps: 8 + i }],
  }));
  const x = a[3];
  assert.equal(P.analyze(x, [...a, ...a]).trend, "progression_reguliere");
  assert.equal(P.analyze(x, a).advice, "envisager_augmentation");
  for (const change of [
    { restSeconds: 60 },
    { perSide: true },
    { conditions: "autre" },
    { loadBasis: "total" },
    { programId: "2026" },
    { target: "5–8" },
    { sessionId: "" },
    { sets: [] },
    { exerciseId: "" },
  ])
    assert.equal(P.compare(x, { ...a[0], ...change }), "incomparable");
  assert.equal(
    P.analyze({ ...x, loadBasis: "bodyweight", sets: [{ load: 0, reps: 12 }] })
      .advice,
    "maintenir",
  );
});
test("cardio, pause et dernière minute à 6,5 km/h", () => {
  assert.deepEqual(
    [..."ABCD"].map((k) => FITNESS_ATHLETIC_2027.duration(k)),
    [2700, 2700, 3000, 3000],
  );
  const d = C.start("A");
  C.resume(d, 0);
  C.pause(d, 3000);
  assert.equal(d.elapsed, 3);
  C.resume(d, 5000);
  C.tick(d, 602000);
  assert(d.awaiting);
  assert.throws(() => C.recordBlock(d));
  C.recordBlock(d, { difficulty: "Modéré" });
  C.recordBlock(d, { skipped: true });
  C.resume(d, 0);
  C.tick(d, 840000);
  assert.equal(C.current(d).speed, 6.5);
  assert.notEqual(d.runningSince, null);
  C.tick(d, 900000);
  assert(d.awaiting);
});
test("visites et séances comptées séparément", () => {
  const s = {
    archive: { history: [{ date: "2026-10-10" }, { date: "2026-10-10" }] },
    logs: [],
    visits: ["2026-01-02"],
  };
  assert.deepEqual(Fit.attendance(s, 2026), {
    days: 2,
    sessions: 2,
    visits: 1,
  });
  assert.equal(Fit.attendance(s, 2027).days, 0);
});
test("sync, ordre, propriété, filtrage, tombstones et révisions", () => {
  const now = new Date().toISOString(),
    x = {
      id: "sculptex:weight:2027-01-01",
      type: "weight",
      date: "2027-01-01",
      device_id: "x",
      updated_at: now,
      rev: 1,
      deleted: false,
      data: { kg: 80, meal: "privé" },
    };
  const b = {
    schema: "kaisercrea.sync",
    version: 1,
    generated_at: now,
    device_id: "x",
    source: "sculptex",
    records: [x, { ...x, rev: 2, deleted: true }, { ...x, rev: 3.5 }],
  };
  store.set(Sync.incoming, JSON.stringify(b));
  Sync.receive();
  assert.equal(JSON.parse(store.get(Sync.cache)).records[0].deleted, true);
  b.records = [x];
  store.set(Sync.incoming, JSON.stringify(b));
  Sync.receive();
  assert.equal(JSON.parse(store.get(Sync.cache)).records[0].rev, 2);
  assert.deepEqual(Sync.decode(JSON.stringify(b), "sculptex")[0].data, {
    kg: 80,
  });
  const s = {
    archive: { history: [] },
    start: x.date,
    visits: [],
    logs: [],
    checks: [{ date: x.date, recovery: { sleep_h: 8 }, measures: {} }],
  };
  const pub = () => {
    Sync.publish(s, x.date, 1);
    return JSON.parse(store.get("kc-sync:fitness")).records.find(
      (r) => r.type === "recovery",
    );
  };
  assert.equal(pub().rev, 1);
  assert.equal(pub().rev, 1);
  s.checks = [];
  assert.equal(pub().rev, 2);
  assert(pub().deleted);
  assert(![...store.keys()].some((k) => k.startsWith("sculptex")));
});
test("scripts de la page dans le cache obligatoire", () => {
  const sw = fs.readFileSync("sw.js", "utf8"),
    html = fs.readFileSync("index.html", "utf8");
  for (const [, url] of html.matchAll(/<script src="([^"]+)"/g))
    assert(
      sw
        .split("const CORE = ")[1]
        .split("];")[0]
        .includes('"' + url + '"'),
    );
});

test("double progression et objectif minimal", () => {
  const b = {
    programId: "2027",
    sessionId: "a",
    exerciseId: "x",
    finishedAt: 1,
    loadBasis: "per_hand",
    restSeconds: 120,
    perSide: false,
    target: "8–12",
    sets: [{ load: 28, reps: 12 }],
  };
  assert.equal(
    P.compare({ ...b, sets: [{ load: 30, reps: 8 }] }, b),
    "progression_charge",
  );
  assert.equal(
    P.compare({ ...b, sets: [{ load: 30, reps: 5 }] }, b),
    "charge_hors_cible",
  );
});

test("sync refuse les valeurs corporelles invalides et conserve les valeurs valides", () => {
  const now = new Date().toISOString(),
    date = "2027-01-01";
  const rec = (type, data) => ({
    id: `sculptex:${type}:${date}`,
    type,
    date,
    device_id: "x",
    updated_at: now,
    rev: 1,
    deleted: false,
    data,
  });
  const raw = JSON.stringify({
    schema: "kaisercrea.sync",
    version: 1,
    source: "sculptex",
    device_id: "x",
    generated_at: now,
    records: [
      rec("weight", { kg: -80 }),
      rec("waist", { cm: "85" }),
      rec("nutrition", { kcal: 2200, protein_g: -5, logged: true }),
    ],
  });
  const result = Sync.decode(raw, "sculptex");
  assert.equal(result.length, 1);
  assert.deepEqual(result[0].data, { kcal: 2200, logged: true });
});
test("ouverture le 1er janvier et rotations alignées sur les lundis", () => {
  assert.equal(Object.values(E.sessions).flat().length, 68);
  const w = (date) => Fit.week(Fit.opening, date, "civil-2027");
  assert.equal(w("2026-12-31"), -1);
  assert.deepEqual(E.plan(w("2027-01-01")), [
    null,
    null,
    null,
    null,
    "FULL MIX 1",
    "FULL MIX 2",
    null,
  ]);
  assert.equal(w("2027-01-03"), 0);
  assert.equal(w("2027-01-04"), 1);
  assert.equal(w("2027-01-10"), 1);
  assert.equal(w("2027-01-11"), 2);
  assert.equal(w("2027-03-28"), 12);
  assert.equal(w("2027-03-29"), 13);
});
test("référence indicative et mémoire commune hors comparaisons de volume", () => {
  const d = E.createDraft("G1A").exercises[0];
  const entry = E.catalog[d.id];
  const mock = {
    id: d.id,
    actual: "2 × 26 kg",
    setReps: [10],
    status: "Réussi",
  };
  const a = { history: [{ date: "2026-12-01", exercises: [mock] }] };
  assert.equal(FitnessReferences.historical(a, d, entry).level, "indicative");
  assert.equal(FitnessReferences.historical(a, d, entry).kg, 26);
  assert.equal(
    FitnessReferences.historical(
      a,
      { ...d, conditions: "autre matériel" },
      entry,
    ).level,
    "a_calibrer",
  );
  const source = { ...d, sets: [{ reps: 10, load: 26 }], code: "FULL MIX 1" };
  assert.equal(FitnessReferences.common([source], d).suggestion, 26);
  assert.equal(
    FitnessReferences.common([source], { ...d, perSide: !d.perSide }),
    null,
  );
});
test("suppression de l’ancien cycle et des anciennes mensurations après restauration", () => {
  store.delete("kc-sync:fitness");
  const s = {
    start: Fit.opening,
    archive: { history: [] },
    visits: [],
    logs: [],
    checks: [],
  };
  const get = () => JSON.parse(store.get("kc-sync:fitness"));
  Sync.publish(s, Fit.opening, 0);
  const old = get();
  const cycle = old.records.find((x) => x.type === "cycle");
  old.records.push({
    ...cycle,
    type: "measure",
    id: "fitness:measure:2027-01-01:arm:left",
    data: { site: "arm", cm: 35, side: "left" },
  });
  store.set("kc-sync:fitness", JSON.stringify(old));
  Sync.publish({ ...s, start: null }, Fit.opening, 0);
  const tombstones = get().records.filter((x) => x.deleted);
  assert.equal(tombstones.length, 2);
  assert(tombstones.every((x) => x.rev === 2));
  Sync.publish({ ...s, start: null }, Fit.opening, 0);
  assert.deepEqual(
    get().records.filter((x) => x.deleted),
    tombstones,
  );
  assert.equal(
    get().records.filter((x) => !x.deleted && x.type === "measure").length,
    0,
  );
});
test("l’archive corporelle reste dans la sauvegarde Fitness", () => {
  const fields = {
    id: "m1",
    date: "2026-12-01",
    weight: "70",
    bodyFatPct: "17",
  };
  const archive = {
    history: [],
    measurements: [fields],
    bodySettings: { heightCm: "175" },
  };
  const state = {
    schema: 1,
    start: null,
    archive,
    archives: [],
    visits: [],
    logs: [],
    checks: [],
    draft: null,
    settings: {},
    strategy: {},
  };
  const restored = verifyCycle(JSON.parse(JSON.stringify(state)));
  assert.deepEqual(restored.archive, archive);
  assert(!fs.existsSync("body-transfer.js"));
});
test("Sculptex possède les mensurations et publie des suppressions par site", () => {
  const x = {
    type: "measure",
    id: "sculptex:measure:2027-01-04:arm:left",
    date: "2027-01-04",
    updated_at: new Date().toISOString(),
    device_id: "sc",
    rev: 1,
    deleted: false,
    data: { site: "arm", side: "left", cm: 34 },
  };
  const envelope = {
    schema: "kaisercrea.sync",
    version: 1,
    source: "sculptex",
    generated_at: x.updated_at,
    device_id: x.device_id,
    records: [
      x,
      { ...x, rev: 2, data: { ...x.data, cm: -1 } },
      { ...x, rev: 3, data: { ...x.data, side: "right" } },
    ],
  };
  assert.deepEqual(Sync.decode(JSON.stringify(envelope), "sculptex"), [x]);
  envelope.records.push({ ...x, rev: 4, deleted: true, data: {} });
  assert.equal(Sync.decode(JSON.stringify(envelope), "sculptex")[0].rev, 4);
});

test("démarrage lundi flexible et assiduité continue au changement d’année", () => {
  const start = "2026-12-21";
  assert(Fit.isMonday(start));
  assert(!Fit.isMonday("2027-01-01"));
  assert.equal(Fit.week(start, "2026-12-20", "civil-monday"), -1);
  assert.equal(Fit.week(start, "2026-12-21", "civil-monday"), 1);
  assert.equal(Fit.week(start, "2027-01-01", "civil-monday"), 2);
  assert.equal(Fit.week(start, "2027-01-04", "civil-monday"), 3);
  assert.equal(Fit.week(start, "2027-03-14", "civil-monday"), 12);
  assert.equal(Fit.week(start, "2027-03-15", "civil-monday"), 13);
  const s = {
    archive: { history: [{ date: "2026-12-28" }] },
    visits: ["2026-12-28"],
    logs: [
      { date: "2026-12-31" },
      { date: "2027-01-01" },
      { date: "2027-01-01" },
    ],
  };
  assert.deepEqual(Fit.weeklyAttendance(s, "2027-01-01"), {
    days: 3,
    sessions: 4,
    visits: 1,
  });
  assert.equal(Fit.attendance(s, "2027").days, 1);
  assert.equal(Fit.attendance(s, "2026").days, 2);
});

test("V67 : aucun suivi corporel visible, réception Sync conservée", () => {
  const ui = fs.readFileSync("fitness.js", "utf8");
  assert(
    !/bodyExport|BodyTransfer|Mensurations Sculptex|Poids moyen sur 7 jours|Tour de taille/.test(
      ui,
    ),
  );
  assert(ui.includes("Sync.receive()"));
  assert(!fs.readFileSync("index.html", "utf8").includes("body-transfer.js"));
  assert(!fs.readFileSync("sw.js", "utf8").includes("body-transfer.js"));
});

test("récupération récente contextualise sans modifier le badge ni la charge", () => {
  const b = {
    programId: "2027",
    sessionId: "a",
    exerciseId: "x",
    finishedAt: 1,
    loadBasis: "machine",
    restSeconds: 90,
    perSide: false,
    target: "8–12",
    sets: [{ load: 28, reps: 12 }],
  };
  const x = { ...b, sessionId: "b", finishedAt: 2, date: "2026-12-21" };
  const check = {
    date: "2026-12-20",
    recovery: { fatigue_1_5: 4, sleep_h: 5 },
  };
  const result = P.analyze(x, [b], [check]);
  assert.equal(result.badge, "maintien");
  assert.equal(result.advice, "attendre_recuperation");
  assert.equal(
    P.analyze(x, [b], [{ ...check, date: "2026-12-18" }]).advice,
    "envisager_augmentation",
  );
  assert.equal(
    P.analyze(x, [b], [{ ...check, date: "2026-12-22" }]).advice,
    "envisager_augmentation",
  );
  assert.equal(
    P.analyze(x, [b], [{ ...check, recovery: {} }]).advice,
    "envisager_augmentation",
  );
  assert.equal(
    P.analyze({ ...x, sets: [{ load: 28, reps: 9 }] }, [b], [check]).advice,
    "recuperation_a_examiner",
  );
  assert.equal(x.sets[0].load, 28);
});

test("nutrition contextualise une baisse sans changer le badge ni exploiter les jours incomplets", () => {
  const b = {
    programId: "2027",
    sessionId: "a",
    exerciseId: "x",
    finishedAt: 1,
    loadBasis: "machine",
    restSeconds: 90,
    perSide: false,
    target: "8–12",
    sets: [{ load: 28, reps: 12 }],
  };
  const x = {
    ...b,
    sessionId: "b",
    finishedAt: 2,
    date: "2026-12-21",
    sets: [{ load: 28, reps: 9 }],
  };
  const records = [18, 19, 20].map((d) => ({
    type: "nutrition",
    date: `2026-12-${d}`,
    deleted: false,
    data: {
      logged: true,
      protein_g: 100,
      target_protein_g: 160,
      kcal: 2000,
      target_kcal: 2000,
    },
  }));
  const result = P.analyze(x, [b], [], records);
  assert.equal(result.badge, "en_retrait");
  assert.equal(result.advice, "nutrition_a_examiner");
  assert.deepEqual(result.dietary.signals, ["proteines"]);
  assert.equal(P.analyze(x, [b], [], records.slice(1)).advice, "observer");
  assert.equal(
    P.analyze(
      x,
      [b],
      [],
      records.map((r) => ({ ...r, deleted: true })),
    ).advice,
    "observer",
  );
  assert.equal(
    P.analyze(
      x,
      [b],
      [],
      records.map((r) => ({ ...r, data: { ...r.data, logged: false } })),
    ).advice,
    "observer",
  );
  assert.equal(
    P.analyze(
      x,
      [b],
      [],
      records.map((r) => ({ ...r, date: "2026-12-21" })),
    ).advice,
    "observer",
  );
  assert.equal(
    P.analyze({ ...x, sets: [{ load: 30, reps: 10 }] }, [b], [], records).badge,
    "progression_charge",
  );
});

test("V70 : activation nettoie les anciennes versions sans perdre les images ni les caches tiers", async () => {
  const handlers = {},
    stores = new Map(),
    deleted = [];
  const img = { url: "https://example.test/Fitness/miniatures/a.png" };
  const js = { url: "https://example.test/Fitness/app.js" };
  const obsolete = { url: "https://example.test/Fitness/fiches/FM1/old.png" };
  const kept = { url: "https://example.test/Fitness/miniatures/kept.webp" };
  const external = { url: "https://example.test/Sculptex/fiches/keep.png" };
  const make = (entries) => ({
    keys: async () => [...entries.keys()],
    match: async (r) => entries.get(r),
    put: async (r, v) => entries.set(r, v),
    delete: async (r) => entries.delete(r),
  });
  stores.set(
    "fitness-2027-v69",
    make(
      new Map([
        [img, "image"],
        [js, "script"],
      ]),
    ),
  );
  stores.set("fitness-static-images-v24185",make(new Map([[obsolete,"old"],[kept,"thumb"],[external,"external"]])));
  stores.set("sculptex-v1", make(new Map()));
  stores.set("fitness-2027-v82", make(new Map()));
  stores.set("fitness-2027-v82-final", make(new Map()));
  stores.set("fitness-2027-v83-final", make(new Map()));
  stores.set("fitness-2027-v84-final", make(new Map()));
  const caches = {
    keys: async () => [...stores.keys()],
    open: async (k) => {
      if (!stores.has(k)) stores.set(k, make(new Map()));
      return stores.get(k);
    },
    delete: async (k) => {
      deleted.push(k);
      return stores.delete(k);
    },
  };
  vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
    URL,
    caches,
    self: {
      registration: { scope: "https://example.test/Fitness/" },
      addEventListener: (k, f) => (handlers[k] = f),
      clients: { claim: async () => {} },
    },
  });
  let done;
  handlers.activate({ waitUntil: (p) => (done = p) });
  await done;
  assert.deepEqual(deleted, ["fitness-2027-v69", "fitness-2027-v82"]);
  assert.equal(
    await stores.get("fitness-static-images-v24185").match(img),
    "image",
  );
  assert.equal(
    await stores.get("fitness-static-images-v24185").match(js),
    undefined,
  );
  assert.equal(await stores.get("fitness-static-images-v24185").match(obsolete),undefined);
  assert.equal(await stores.get("fitness-static-images-v24185").match(kept),"thumb");
  assert.equal(await stores.get("fitness-static-images-v24185").match(external),"external");
  assert(stores.has("sculptex-v1"));
  assert(stores.has("fitness-2027-v82-final"));
  assert(stores.has("fitness-2027-v83-final"));
  assert(stores.has("fitness-2027-v84-final"));
});

test("V71 : un échec de copie conserve aussi le cache historique", async () => {
  const handlers = {},
    deleted = [];
  const img = { url: "https://example.test/Fitness/miniatures/a.jpg" };
  const old = { keys: async () => [img], match: async () => "image" };
  const target = {
    keys: async () => [],
    delete: async () => true,
    match: async () => undefined,
    put: async () => {
      throw Error("quota");
    },
  };
  const caches = {
    keys: async () => [
      "fitness-v24-25-test",
      "fitness-2027-v70",
      "sculptex-v1",
    ],
    open: async (k) => (k === "fitness-static-images-v24185" ? target : old),
    delete: async (k) => deleted.push(k),
  };
  vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
    URL,
    caches,
    self: {
      registration: { scope: "https://example.test/Fitness/" },
      addEventListener: (k, f) => (handlers[k] = f),
      clients: { claim: async () => {} },
    },
  });
  let done;
  handlers.activate({ waitUntil: (p) => (done = p) });
  await done;
  assert.deepEqual(deleted, []);
});

test("V72 : recherche hors ligne limitée aux caches Fitness", async () => {
  const handlers = {},
    opened = [];
  const request = {
    url: "https://example.test/Fitness/miniatures/a.jpg",
    method: "GET",
  };
  const caches = {
    keys: async () => ["sculptex-v1", "fitness-2027-v71"],
    open: async (k) => {
      opened.push(k);
      return {
        match: async () =>
          k === "fitness-2027-v71" ? "legacy-image" : undefined,
      };
    },
  };
  vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
    URL,
    caches,
    self: {
      location: { origin: "https://example.test" },
      registration: { scope: "https://example.test/Fitness/" },
      addEventListener: (k, f) => (handlers[k] = f),
    },
  });
  let response;
  handlers.fetch({ request, respondWith: (p) => (response = p) });
  assert.equal(await response, "legacy-image");
  assert(!opened.includes("sculptex-v1"));
  const html = fs.readFileSync("index.html", "utf8");
  for (const [, src] of html.matchAll(/<script src="([^\"]+)"/g))
    assert(fs.readFileSync("sw.js", "utf8").includes('"' + src + '"'), src);
  assert(fs.readFileSync("app.js", "utf8").includes("sw.js?v=2027-v94"));
});

test("Sync normalise les horodatages et conserve une suppression à égalité", () => {
  const x = {
    type: "nutrition",
    id: "sculptex:nutrition:2027-01-01",
    date: "2027-01-01",
    updated_at: "2027-01-01T10:00:00Z",
    device_id: "sc",
    rev: 2,
    deleted: false,
    data: { logged: true, kcal: 2000 },
  };
  const newer = {
    ...x,
    updated_at: "2027-01-01T10:00:00.500Z",
    data: { ...x.data, kcal: 2200 },
  };
  const removed = {
    ...newer,
    updated_at: "2027-01-01T10:00:00.5000Z",
    deleted: true,
    data: {},
  };
  const b = {
    schema: "kaisercrea.sync",
    version: 1,
    source: "sculptex",
    generated_at: x.updated_at,
    device_id: x.device_id,
    records: [x, newer],
  };
  assert.equal(Sync.decode(JSON.stringify(b), "sculptex")[0].data.kcal, 2200);
  for (const records of [
    [x, newer, removed],
    [removed, newer, x],
  ]) {
    assert.equal(
      Sync.decode(JSON.stringify({ ...b, records }), "sculptex")[0].deleted,
      true,
    );
  }
});

test("l’ancien calendrier actif reste valide et un nouveau départ non lundi est refusé", () => {
  const state = {
    schema: 1,
    calendar: "civil-2027",
    start: Fit.opening,
    archive: { history: [] },
    visits: [],
    logs: [],
    draft: null,
    checks: [],
    archives: [],
    settings: {},
    strategy: {},
  };
  assert.equal(verifyCycle(state).calendar, "civil-2027");
  assert.throws(() => verifyCycle({ ...state, calendar: "civil-monday" }));
  assert.equal(
    verifyCycle({ ...state, calendar: "civil-monday", start: "2027-02-01" })
      .start,
    "2027-02-01",
  );
});

test("le worker ignore les API et les autres applications même sur la même origine", () => {
  const handlers = {};
  vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
    URL,
    self: {
      registration: { scope: "https://example.test/" },
      addEventListener: (k, f) => (handlers[k] = f),
    },
  });
  for (const [pathname, mode] of [
    ["/sculptex/", "navigate"],
    ["/api/backup", "cors"],
    ["/sculptex/app.js", "cors"],
    ["/sculptex/assets/photo.jpg", "cors"],
  ]) {
    handlers.fetch({
      request: { url: "https://example.test" + pathname, method: "GET", mode },
      respondWith: () => assert.fail("requête hors Fitness interceptée"),
    });
  }
});

test("le worker refuse un script qui reçoit une page HTML en HTTP 200", async () => {
  const handlers = {};
  vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
    URL,
    fetch: async () =>
      new Response("page", { headers: { "Content-Type": "text/html" } }),
    self: {
      registration: { scope: "https://example.test/Fitness/" },
      addEventListener: (k, f) => (handlers[k] = f),
      skipWaiting: () => assert.fail("installation activée"),
    },
  });
  let task;
  handlers.install({ waitUntil: (p) => (task = p) });
  await assert.rejects(task, /Ressource invalide|Version de page incompatible/);
});

test("Sculptex V31 communique les écarts nutritionnels sous forme booléenne", () => {
  const day = "2027-01-03",
    now = day + "T14:00:00Z";
  const record = {
    id: "sculptex:nutrition:" + day,
    type: "nutrition",
    date: day,
    updated_at: now,
    device_id: "sc",
    rev: 1,
    deleted: false,
    data: { logged: true, ecart: false, kcal: 1920, target_kcal: 1900 },
  };
  const envelope = {
    schema: "kaisercrea.sync",
    version: 1,
    source: "sculptex",
    generated_at: now,
    device_id: "sc",
    records: [record],
  };
  for (const value of [false, true, -20]) {
    record.data.ecart = value;
    assert.equal(
      Sync.decode(JSON.stringify(envelope), "sculptex")[0].data.ecart,
      value,
    );
  }
  record.data.ecart = null;
  assert(
    !("ecart" in Sync.decode(JSON.stringify(envelope), "sculptex")[0].data),
  );
});

test(
  "l’installation lit chaque corps avant d’attendre la requête suivante",
  { timeout: 3000 },
  async () => {
    const handlers = {},
      cache = new Map(),
      encoder = new TextEncoder();
    let ready = Promise.resolve(),
      activated = false;
    function limitedFetch(path) {
      const predecessor = ready;
      let release;
      ready = new Promise((resolve) => {
        release = resolve;
      });
      const kind = new URL(path).pathname.split(".").at(-1);
      const type = {
        js: "text/javascript",
        html: "text/html",
        webmanifest: "application/manifest+json",
        css: "text/css",
        png: "image/png",
      }[kind];
      const body = encoder.encode(
        kind === "html"
          ? '<script src="./app.js?v=2027-v94"></script>'
          : "fixture",
      );
      return predecessor.then(() => ({
        ok: true,
        status: 200,
        redirected: false,
        headers: new Headers({ "Content-Type": type }),
        arrayBuffer: async () => {
          release();
          return body.buffer;
        },
      }));
    }
    vm.runInNewContext(fs.readFileSync("sw.js", "utf8"), {
      URL,
      Response,
      TextDecoder,
      fetch: limitedFetch,
      caches: {
        open: async (key) =>
          key.startsWith("fitness-static")
            ? { match: async () => true }
            : { put: async (k, v) => cache.set(k, v) },
      },
      self: {
        registration: { scope: "https://example.test/Fitness/" },
        skipWaiting: async () => {
          activated = true;
        },
        addEventListener: (k, f) => (handlers[k] = f),
      },
    });
    let done;
    handlers.install({
      waitUntil: (p) => {
        done = p;
      },
    });
    await done;
    assert(activated);
    assert(cache.has("https://example.test/Fitness/app.js?v=2027-v94"));
  },
);

test("restauration : intervalles civils continus, y compris au changement d’année", () => {
  vm.runInThisContext(fs.readFileSync("fitness-insights.js", "utf8"));
  const week = FitnessInsights.ranges("week", "2027-01-01");
  assert.equal(week[0].start, "2026-12-28");
  assert.equal(week.at(-1).end, "2027-01-04");
  const month = FitnessInsights.ranges("month", "2027-01-29");
  assert.equal(month[0].start, "2027-01-01");
  assert.equal(month.at(-1).end, "2027-02-01");
  assert(month.slice(1).every((item, i) => item.start === month[i].end));
  assert.equal(FitnessInsights.groupOf({ muscle: "quadriceps" }), "Jambes");
});

test("progression globale : contribution comparable par exercice et hausse hors cible exclue", () => {
  const reading = (
    exerciseId,
    day,
    sets,
    conditions = "",
    loadBasis = "machine",
  ) => ({
    exerciseId,
    sessionId: String(day),
    finishedAt: day,
    programId: "2027",
    loadBasis,
    restSeconds: 90,
    perSide: false,
    target: "8–12",
    conditions,
    sets: sets.map(([load, reps]) => ({ load, reps })),
  });
  const a = reading("a", 1, [
    [20, 10],
    [20, 10],
  ]);
  const b = reading("a", 2, [
    [20, 12],
    [20, 12],
  ]);
  const c = reading(
    "b",
    1,
    [
      [0, 10],
      [0, 10],
    ],
    "",
    "bodyweight",
  );
  const d = reading(
    "b",
    2,
    [
      [0, 8],
      [0, 8],
    ],
    "",
    "bodyweight",
  );
  assert(Math.abs(FitnessInsights.progressionChange([a, b]) - 20) < 0.001);
  assert(Math.abs(FitnessInsights.globalProgress([a, b, c, d])) < 0.001);
  assert.equal(
    FitnessInsights.progressionChange([
      a,
      reading("a", 2, [
        [22, 7],
        [22, 7],
      ]),
    ]),
    null,
  );
  assert.equal(
    FitnessInsights.progressionChange([
      a,
      reading(
        "a",
        3,
        [
          [20, 12],
          [20, 12],
        ],
        "autre machine",
      ),
    ]),
    null,
  );
  assert.equal(
    FitnessInsights.progressionChange([
      a,
      reading("a", 3, [
        [20, null],
        [20, 12],
      ]),
    ]),
    null,
  );
  assert(
    Math.abs(
      FitnessInsights.progressionChange([
        a,
        reading("a", 3, [
          [22, 8],
          [22, 8],
        ]),
      ]) - 10,
    ) < 0.001,
  );
});

test("assiduité : jours civils écoulés, double enregistrement et futur exclus", () => {
  const week = FitnessInsights.ranges("week", "2027-01-01");
  const days = [
    "2026-12-29",
    "2027-01-01",
    "2027-01-01",
    "2027-01-02",
    "2027-01-04",
  ];
  assert.equal(FitnessInsights.attendancePercent(days, week, "2027-01-01"), 40);
  assert.equal(FitnessInsights.attendancePercent(days, week, "2027-01-03"), 43);
  assert.equal(FitnessInsights.attendancePercent([], week, "2026-12-27"), null);
  assert.equal(FitnessInsights.attendancePercent([], week, "2027-01-01"), 0);
});

test("objectif hebdomadaire : cinq jours en 2026 et toutes les années suivantes", () => {
  const objective = (anchor, days, today) =>
    FitnessInsights.weeklyObjective(days, FitnessInsights.ranges("week", anchor), today);
  const oldDays = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"];
  const newDays = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"];
  assert.equal(objective("2027-01-01", [...oldDays, oldDays[4]], "2027-01-03").percent, 100);
  assert.equal(objective("2027-01-04", newDays, "2027-01-10").percent, 100);
  const partial = objective("2027-01-04", newDays, "2027-01-06");
  assert.equal(partial.percent, 100);
  assert.deepEqual(Array.from(partial.weeks, (w) => [w.goal,w.target,w.achieved]), [[5,3,3]]);
  assert.equal(objective("2027-01-04", newDays, "2027-01-03").percent, null);
  const civilYear = FitnessInsights.ranges("year", "2027-01-01");
  const crossing = FitnessInsights.weeklyObjective(oldDays, civilYear, "2027-01-03");
  assert.equal(crossing.percent, 33);
  assert.deepEqual(Array.from(crossing.weeks,(w)=>[w.monday,w.goal,w.target,w.achieved]),[
    ["2026-12-28",5,3,1],
  ]);
});

test("l’excédent d'une semaine ne compense pas une autre et les bilans attribuent la semaine à son lundi", () => {
  const days = [
    "2026-12-28","2026-12-29","2026-12-30","2026-12-31",
    "2027-01-01","2027-01-02","2027-01-03","2027-01-04",
  ];
  const bounds = [{start:"2026-12-28",end:"2027-01-11"}];
  assert.equal(FitnessInsights.weeklyObjective(days,bounds,"2027-01-10").percent,60);
  assert.equal(FitnessInsights.annualWeeklyResults(2026,"2027-01-02",days).counts[7],0);
  assert.equal(FitnessInsights.annualWeeklyResults(2026,"2027-01-03",days).counts[7],1);
  assert.equal(FitnessInsights.annualWeeklyResults(2027,"2027-01-10",days).counts[7],0);
  assert.equal(FitnessInsights.annualWeeklyResults(2027,"2027-01-10",days).counts[1],1);
});

test("courbe combinée : indice commun, annotation des séries et interruption hors cible", () => {
  const reading = (day, load, a, b) => ({
    exerciseId: "a",
    sessionId: String(day),
    date: `2027-01-0${day}`,
    finishedAt: day,
    programId: "2027",
    loadBasis: "machine",
    restSeconds: 90,
    perSide: false,
    target: "8–12",
    conditions: "",
    sets: [{load,reps:a},{load,reps:b}],
  });
  const result = FitnessInsights.progressionCurve([
    reading(1,20,10,10),
    reading(2,20,12,10),
    reading(3,22,6,6),
    reading(4,22,8,7),
  ]);
  assert.equal(result.comparisons,2);
  assert.deepEqual(Array.from(result.points, (p)=>[Math.round(p.y),p.labelText,p.r,p.gap]),[
    [100,"20 kg","10/10",false],
    [110,"20 kg","12/10",false],
    [110,"22 kg","6/6",true],
    [138,"22 kg","8/7",false],
  ]);
});

test("une tentative à zéro répétition survit à la séance sans faux gain de progression", () => {
  const draft = S.start("G2A", 0);
  S.record(draft, 0, 0, 0, 40, 1000);
  for (let i = 0; i < draft.exercises.length; i++) {
    draft.exercises[i].sets.forEach((set, j) => {
      if (set.reps === null) S.skip(draft, i, j);
    });
  }
  const done = S.finish(draft, 2000);
  const exercise = done.exercises[0];
  assert.equal(exercise.sets[0].reps, 0);
  assert.equal(exercise.sets[0].load, 40);
  const observation = {
    ...exercise, programId: "2027", exerciseId: exercise.id,
    sessionId: done.sessionId, finishedAt: done.finishedAt,
  };
  const full = { ...observation, sets: exercise.sets.map(() => ({ reps: 8, load: 40 })) };
  const attempted = { ...observation, sets: [{ reps: 0, load: 40 }, ...full.sets.slice(1)] };
  assert.equal(P.compare(full, full), "maintien");
  assert.equal(P.compare(attempted, full), "incomparable");
});

test("double progression : échec, plafond, hausse configurée et progression au nouveau palier", () => {
  const draft = E.createDraft("G1A").exercises[0];
  const attempt = (kg, repetitions, goal, step = 2) => FitnessUsage.assess({
    ...draft, sets: repetitions.map((reps) => ({ load: kg, reps })),
  }, goal, step);
  const plateau = { load: 30, reps: 12 };
  const failed = attempt(30, [12, 12, 12, 10], plateau);
  assert.equal(failed.status, "non_atteint");
  assert.deepEqual(failed.next, {objective: plateau, reps: [12, 12, 12, 10], load: 30, awaitingLoad: false});
  const completed = attempt(30, [12, 12, 12, 12], plateau);
  assert.deepEqual(completed.next.objective, {load: 32, reps: 8});
  assert.deepEqual(completed.next.reps, [8, 8, 8, 8]);
  const next = attempt(32, [8, 8, 8, 8], completed.next.objective);
  assert.deepEqual(next.next.objective, {load: 32, reps: 9});
  assert.deepEqual(attempt(32, [11, 12, 10, 11], next.next.objective).next.reps, [11, 11, 11, 11]);
  assert.equal(attempt(30, [12, 12, 12, 12], plateau, null).next.awaitingLoad, true);
});

test("calibration, charge manuelle, valeur absente et zéro enregistré restent distincts", () => {
  const draft = E.createDraft("G1A").exercises[0];
  const record = (kg, reps) => ({ ...draft, sets: reps.map((r) =>
    r === null ? { reps: null, load: null } : { reps: r, load: kg }) });
  const goal = {load: 30, reps: 10};
  assert.equal(FitnessUsage.assess(record(30, [10, 10, 10, 8]), {load:null,reps:8}).status, "initiale");
  assert.equal(FitnessUsage.assess(record(40, [9, 9, 9, 9]), goal).status, "recalibrage");
  assert.equal(FitnessUsage.assess(record(29, [12, 12, 12, 12]), goal).status, "non_atteint");
  assert.equal(FitnessUsage.assess(record(30, [10, 10, 10, null]), goal).status, "partiel");
  assert.equal(FitnessUsage.assess(record(30, [10, 10, 10, 0]), goal).status, "non_atteint");
  const body = { ...record(0, [20, 20, 20, 20]), loadBasis: "bodyweight" };
  assert.deepEqual(FitnessUsage.assess(body, {load:0,reps:12}, 2).next.objective,{load:0,reps:12});
  const completed = record(30, [12, 12, 12, 12]);
  completed.attempt = FitnessUsage.assess(completed, goal);
  const changed = FitnessUsage.seed(draft, [completed], null, 2);
  assert.equal(changed.proposal.load, 32);
  assert.deepEqual(changed.last, [12, 12, 12, 12]);
  assert.deepEqual(changed.proposal.reps, [8, 8, 8, 8]);
  assert.equal(FitnessUsage.seed({ ...draft, target:"5–8" }, [completed]).proposal.load, null);
  const skipped = { ...completed, finishedAt:2, sets:completed.sets.map(() => ({reps:null,skipped:true})) };
  assert.deepEqual(FitnessUsage.seed(draft,[completed,skipped],null,2).last,[12,12,12,12]);
  assert.deepEqual(FitnessUsage.seed(draft,[],{kg:26,reps:[9,10,9,8],date:"2026-10-01"}).proposal,
    {load:26,reps:[9,10,9,8]});
});

test("60 transitions prescrites, changement de destination et déduction du seul dépassement", () => {
  const U = FitnessUsage, distribution = {90:0,120:0};
  const sessions = Object.keys(E.sessions);
  for (const code of sessions) {
    const h = S.start(code, 1_000);
    h.exercises.slice(0, -1).forEach((row, i) => {
      const next = h.exercises[i + 1], seconds = U.transitionSeconds(row, next);
      const same = FitnessInsights.groupOf(row) === FitnessInsights.groupOf(next);
      assert.equal(seconds, same && FitnessInsights.groupOf(next) !== "Abdos" ? 120 : 90);
      distribution[seconds]++;
    });
    h.exercises.slice(0, -1).forEach((e, i) => e.sets.forEach((_, j) => S.skip(h, i, j)));
    U.startTransition(h, h.exercises.length - 1, 2000);
    assert.equal(U.pending(h), null, code);
  }
  assert.deepEqual(distribution, {90:28,120:32});
  const h = S.start("G1A", 0);
  U.startTransition(h, 0, 1000);
  const initial = U.pending(h);
  assert.equal(U.resume(h, 50_000), null);
  U.redirect(h, 3);
  assert.equal(initial.startedAt, 1000);
  assert.equal(initial.seconds, U.transitionSeconds(h.exercises[0],h.exercises[3]));
  const stop = initial.startedAt + initial.seconds * 1000 + 195_000;
  assert.equal(U.resume(h, stop), 3);
  assert.equal(U.resume(h, stop + 20_000), null);
  U.startTransition(h, 0, stop + 30_000);
  assert.equal(h.transitions.length, 1);
  U.startTransition(h, 3, stop + 40_000);
  assert(U.validTransitions(h));
  assert.deepEqual(U.durations(h, 4_800_000),{total:4_800_000, waiting:195_000, effective:4_605_000});
  assert.throws(() => U.durations({...h, reportedStart:"12:20",reportedEnd:"12:00"},4_800_000));
});

test("Analyse : comparaisons par prescription, record réel et vigilance avant stagnation", () => {
  const draft = E.createDraft("G1A").exercises[0];
  const row = (n, kg, r) => ({ ...draft, exerciseId:draft.id, finishedAt:n, programId:"2027",
    sessionId:String(n), sets:draft.sets.map(() => ({reps:r,load:kg})) });
  const rows = [row(1,30,8),row(2,30,9),row(3,30,9),row(4,30,9),row(5,30,9),row(6,32,8)];
  const results = FitnessUsage.analysisRows(rows);
  assert.deepEqual(results[0].badges,[]);
  assert.deepEqual(results[1].badges,["Record personnel","Progression en répétitions"]);
  assert.equal(results[3].trend,"Stabilité");
  assert.equal(results[4].trend,"Vigilance");
  assert.deepEqual(results[5].badges,["Nouveau palier de charge","Record personnel"]);
  const other = { ...row(7,30,9), target:"5–8" };
  assert.equal(FitnessUsage.analysisRows([...rows,other]).at(-1).trend,"Calibration");
});

test("V80 : initialiser l’objectif à partir d’un relevé V78 sans réécrire ses séries", () => {
  const exercise = E.createDraft("G1A").exercises[0];
  const recorded = [12, 12, 12, 10];
  const v78 = { ...exercise, result: "Échoué", finishedAt: 1000,
    sets: recorded.map((reps) => ({ reps, load: 30 })) };
  const original = structuredClone(v78);
  const model = FitnessUsage.seed(exercise, [v78]);
  assert.deepEqual(model.objective, { load: 30, reps: 12 });
  assert.deepEqual(model.proposal, { load: 30, reps: recorded });
  assert.deepEqual(model.last, recorded);
  assert.deepEqual(v78, original);
  const full = { ...exercise, sets: recorded.map(() => ({ reps: 12, load: 30 })) };
  const attempt = FitnessUsage.assess(full, model.objective, 2);
  assert.equal(attempt.status, "atteint");
  assert.deepEqual(attempt.next.objective, { load: 32, reps: 8 });
  assert.deepEqual(attempt.next.reps, [8, 8, 8, 8]);
});

test("V80 : la prescription borne le repère et un objectif explicite reste prioritaire", () => {
  const exercise = E.createDraft("G1A").exercises[2];
  const baseline = (reps, loads = [12, 12, 12]) => ({
    ...exercise, sets: reps.map((rep, i) => ({ reps: rep, load: loads[i] })),
  });
  const comparable = baseline([11, 13, 12]);
  const U = FitnessUsage;
  assert.equal(U.seed(exercise, [comparable]).objective.reps, 13);
  assert.equal(U.seed(exercise, [baseline([17, 15, 13])]).objective.reps, 15);
  assert.equal(U.seed(exercise, [baseline([8, 7, 9])]).objective.reps, 10);
  assert.equal(U.seed(exercise, [baseline([15, 14, null])]).objective.reps, 10);
  assert.equal(U.seed(exercise, [baseline([15, 14, 14], [10, 12, 12])]).objective.reps, 10);
  assert.equal(U.seed(exercise, [{ ...comparable, target: "8–12" }]).objective.reps, U.minimum(exercise)); // V89: repère, pas objectif transféré
  const historical = { level: "fiable", kg: 12, reps: [11, 14, 12], date: "2026-12-01" };
  assert.deepEqual(U.seed(exercise, [], historical).objective, { load: 12, reps: 14 });
  const indicative = U.seed(exercise, [], { ...historical, level: "indicative" });
  assert.deepEqual(indicative.objective, { load: 12, reps: 10 });
  assert.deepEqual(indicative.proposal.reps, historical.reps);
  const established = { ...comparable, attempt: U.assess(comparable, { load: 12, reps: 11 }) };
  assert.deepEqual(U.seed(exercise, [established]).objective, { load: 12, reps: 12 });
});

test("V80 : diminutions successives, retour à la cible et recalibrage volontaire à la hausse", () => {
  const U = FitnessUsage;
  const exercise = E.createDraft("G1A").exercises[0];
  const row = (load, reps, finishedAt) => ({ ...exercise, finishedAt,
    sets: reps.map((n) => n === null ? { reps: null, load: null } : { reps: n, load }) });
  const aim = { load: 30, reps: 11 };
  const first = row(28, [14, 13, 12, 11], 1);
  first.attempt = U.assess(first, aim, 2);
  assert.equal(first.attempt.status, "non_atteint");
  assert.deepEqual(first.attempt.next, { objective: aim, load: 30, reps: [11, 11, 11, 11], awaitingLoad: false });
  const second = row(27, [13, 12, 11, null], 2);
  second.attempt = U.assess(second, first.attempt.next.objective, 2);
  assert.equal(second.attempt.status, "partiel");
  const next = U.seed(exercise, [first, second]);
  assert.deepEqual(next.proposal, { load: 30, reps: [11, 11, 11, 11] });
  assert.equal(next.load, 27);
  assert.deepEqual(next.last, [13, 12, 11, null]);
  assert.deepEqual(U.assess(row(30, [11, 11, 11, 11]), next.objective, 2).next.objective,
    { load: 30, reps: 12 });
  const heavier = U.assess(row(34, [10, 9, 8, 8]), next.objective, 2);
  assert.equal(heavier.status, "recalibrage");
  assert.deepEqual(heavier.next, { objective: { load: 34, reps: 9 },
    load: 34, reps: [10, 9, 8, 8], awaitingLoad: false });
});

test("V80 : corriger les propositions V79 historiques à la lecture, sans modifier l’effort enregistré", () => {
  const exercise = E.createDraft("G1A").exercises[0];
  const target = { load: 30, reps: 12 };
  const old = { ...exercise, finishedAt: 1, sets: [13, 12, 10, 9].map((reps) => ({ reps, load: 28 })),
    attempt: { objective: target, status: "non_atteint",
      next: { objective: target, load: 28, reps: [13, 12, 10, 9], awaitingLoad: false } } };
  const part = { ...old, finishedAt: 2, sets: [...old.sets.slice(0, 3), { reps: null, load: null }],
    attempt: { ...old.attempt, status: "partiel",
      next: { ...old.attempt.next, load: 30, reps: [13, 12, 10, null] } } };
  const snapshot = structuredClone([old, part]);
  for (const history of [[old], [old, part]]) {
    const model = FitnessUsage.seed(exercise, history);
    assert.deepEqual(model.proposal, { load: 30, reps: [12, 12, 12, 12] });
    assert.equal(model.load, 28);
  }
  assert.deepEqual([old, part], snapshot);
  const same = { ...part, sets: part.sets.map((set) => set.reps === null ? set : { ...set, load: 30 }) };
  assert.deepEqual(FitnessUsage.seed(exercise, [same]).proposal.reps, [13, 12, 10, null]);
});

test("V85 : priorité au premier exercice restant et distinction des exercices ignorés", () => {
  const U = FitnessUsage;
  const session = S.start("G1A", 0);
  const skip = (i) => session.exercises[i].sets.forEach((_, j) => S.skip(session, i, j));
  const last = session.exercises.length - 1;
  S.record(session, last, 0, 12, 30, 1000);
  skip(0);
  assert.equal(U.selectNext(session, 3), 1);
  U.startTransition(session, last, 1000);
  assert.deepEqual(U.pending(session), {
    from: last, to: 1, seconds: 90, startedAt: 1000, completedAt: null, abandoned: false,
  });
  U.redirect(session, 0);
  assert.equal(U.pending(session).to, 1);
  U.redirect(session, last);
  assert.equal(U.pending(session).to, 1);
  for (let i = 1; i < last; i++) skip(i);
  U.redirect(session, U.selectNext(session, last));
  assert.equal(U.pending(session).abandoned, true);
  assert.equal(U.resume(session, 500000), null);
  assert.equal(U.measuredWaiting(session), 0);
  const terminal = { ...session, transitions: [] };
  U.startTransition(terminal, last, 1000);
  assert.equal(terminal.transitions.length, 0);
});

test("V80 : changer de famille après un retour en arrière et ne déduire qu’une seule attente", () => {
  const U = FitnessUsage;
  const session = S.start("G1A", 0);
  // Pectoraux en 3, puis les exercices derrière lui sont tous résolus.
  session.exercises[3].sets.forEach((_, j) => S.record(session, 3, j, 13, 25, 1000));
  for (let i = 4; i < session.exercises.length; i++)
    session.exercises[i].sets.forEach((_, j) => S.skip(session, i, j));
  U.startTransition(session, 3, 1000);
  assert.equal(U.pending(session).to, 0);
  assert.equal(U.pending(session).seconds, 120);
  // L’utilisateur revient sur son choix « Non réalisé » pour le curl bayésien.
  session.exercises[4].sets.forEach((set) => delete set.skipped);
  U.redirect(session, 4);
  const reopened = JSON.parse(JSON.stringify(session));
  assert.equal(U.pending(reopened).startedAt, 1000);
  assert.equal(U.pending(reopened).seconds, 90);
  assert.equal(U.resume(reopened, 90000), null);
  assert.equal(U.resume(reopened, 95000), 4);
  assert.equal(U.resume(reopened, 120000), null);
  assert(U.validTransitions(reopened));
  assert.deepEqual(U.durations(reopened, 200000), { total: 200000, waiting: 4000, effective: 196000 });
});

test("Phase 2 : seuls deux exercices de la G2.1 du 22 décembre atteignent le plafond", () => {
  const U = FitnessUsage;
  const reported = [[12,12,11,10], [10,10,10], [12,12,12], [15,12,11],
    [10,8,8,8], [15,15,15], [12,10,10], [20,20,18]];
  const rows = E.createDraft("G2A").exercises.map((exercise, index) => {
    const load = exercise.loadBasis === "bodyweight" ? 0 : 30;
    return { ...exercise, sets: reported[index].map((reps) => ({ load, reps })) };
  });
  const results = rows.map((row) => U.assess(row, { load: row.sets[0].load, reps: U.minimum(row) }, 2));
  assert.deepEqual(results.flatMap((item,i) => item.status === "atteint" ? [i] : []), [2,5]);
  const first = U.assess(rows[2], { load: null, reps: U.minimum(rows[2]) });
  assert.equal(first.reference, "initiale");
  assert.equal(first.status, "atteint");
  assert.equal(first.next.awaitingLoad, true);
  assert.equal(U.assess(rows[0], { load: 31, reps: 8 }, 2).next.load, 31);
  const legacy = { ...rows[0], attempt: { ...results[0], status: "atteint" } };
  delete legacy.attempt.rule;
  const snapshot = structuredClone(legacy);
  assert.equal(U.currentAttempt(legacy).status, "non_atteint");
  assert.deepEqual(legacy, snapshot);
  const firstMax = { ...rows[2], finishedAt: 1 };
  firstMax.attempt = U.assess(firstMax, { load: 30, reps: U.maximum(firstMax) }, 2);
  for (let i=0; i<3; i++) assert.equal(U.seed(rows[2], [firstMax], null, 2).objective.load, 32);
});

test("Phase 2 : disques par côté distincts du total dans les profils et les comparaisons", () => {
  const U = FitnessUsage;
  const exercise = E.createDraft("G2A").exercises[1];
  const previous = { ...exercise, programId:"2027", exerciseId:exercise.id, sessionId:"ancien",
    finishedAt:1000, sets:exercise.sets.map(() => ({ load:27.5, reps:10 })) };
  const side = { ...previous, sessionId:"nouveau", finishedAt:2000, loadMode:"plates" };
  assert.equal(U.bar(previous), true);
  assert.equal(U.bar(E.createDraft("G2A").exercises[3]), false);
  assert.notEqual(U.profile(previous), U.profile(side));
  assert.equal(P.compare(previous, side), "incomparable");
  assert.equal(U.seed(side,[previous],null,2).objective.load, null);
  const mastered = { ...side, sets:side.sets.map((set) => ({ ...set, reps:U.maximum(side) })) };
  assert.equal(U.assess(mastered, {load:27.5,reps:U.maximum(side)}, 1.25).next.load, 28.75);
  assert.equal(U.assess(mastered, {load:27.5,reps:U.maximum(side)}).next.awaitingLoad, true);
});

test("Phase 2 : échauffement suspendu, verrouillage, remise à zéro et durée effective", () => {
  const U = FitnessUsage;
  const warmup = { elapsed:0, since:null, endedAt:null, notified:false };
  U.changeWarmup(warmup, "run", 30000);
  U.changeWarmup(warmup, "pause", 90000);
  assert.equal(U.warmupElapsed(warmup, 135000), 60000);
  U.changeWarmup(warmup, "reset", 140000);
  assert.equal(U.warmupElapsed(warmup, 160000), 0);
  U.changeWarmup(warmup, "run", 180000);
  assert.equal(U.warmupElapsed(JSON.parse(JSON.stringify(warmup)), 500000), 300000);
  U.changeWarmup(warmup, "continue", 510000);
  const session = { startedAt:0, finishedAt:1110000, warmup,
    transitions:[{ startedAt:600000, seconds:90, completedAt:710000 }] };
  assert.deepEqual(U.durations(session), { total:1110000, waiting:20000, effective:880000 });
});

test("barre : la courbe conserve les deux unités et ne relie pas des modes incompatibles", () => {
  const exercise = E.createDraft("G2A").exercises[1];
  const row = (day, load, loadMode) => ({
    ...exercise, loadMode, date: `2026-12-${day}`, finishedAt: day,
    programId: "2027", exerciseId: exercise.id, sessionId: String(day),
    sets: exercise.sets.map(() => ({ load, reps: 12 })),
  });
  const rows = [row(22, 27.5), row(23, 30), row(24, 27.5, "plates"), row(25, 28.75, "plates")];
  const totals = FitnessInsights.comparableSeries(rows, "23");
  const plates = FitnessInsights.comparableSeries(rows, "25");
  assert.deepEqual(totals.map((entry) => entry.sessionId), ["22", "23"]);
  assert.deepEqual(plates.map((entry) => entry.sessionId), ["24", "25"]);
  assert.deepEqual(FitnessInsights.progressionCurve(totals).points.map((point) => point.labelText),
    ["27,5 kg total", "30 kg total"]);
  assert.deepEqual(FitnessInsights.progressionCurve(plates).points.map((point) => point.labelText),
    ["27,5 kg/côté", "28,75 kg/côté"]);
  const unrelated = FitnessInsights.progressionCurve([rows[0], rows[2]]);
  assert.equal(unrelated.comparisons, 0);
  assert.equal(unrelated.points.at(-1).gap, true);
});

test("barre : l’incrément configuré après le plafond aligne bilan et séance suivante sans cumul", () => {
  const U = FitnessUsage;
  const exercise = { ...E.createDraft("G2A").exercises[1], loadMode: "plates" };
  const completed = { ...exercise, finishedAt: 1,
    sets: exercise.sets.map(() => ({ load: 27.5, reps: U.maximum(exercise) })) };
  const objective = { load: 27.5, reps: U.maximum(exercise) };
  completed.attempt = U.assess(completed, objective);
  const original = structuredClone(completed);
  assert.equal(U.currentAttempt(completed).next.awaitingLoad, true);
  assert.equal(U.currentAttempt(completed, Infinity).next.awaitingLoad, true);
  assert.equal(U.seed(exercise, [completed]).awaitingLoad, true);
  const target = { load: 28.75, reps: U.minimum(exercise) };
  for (let reopen = 0; reopen < 3; reopen++) {
    const history = U.currentAttempt(completed, 1.25);
    const next = U.seed(exercise, [completed], null, 1.25);
    assert.deepEqual(history.next.objective, target);
    assert.deepEqual(next.objective, target);
    assert.equal(history.next.awaitingLoad, false);
    assert.deepEqual(next.proposal.reps, history.next.reps);
  }
  assert.deepEqual(completed, original);
  const alreadyResolved = { ...completed, attempt: U.assess(completed, objective, 1.25) };
  assert.deepEqual(U.currentAttempt(alreadyResolved, 1.25).next.objective, target);
  assert.deepEqual(U.seed(exercise, [alreadyResolved], null, 1.25).objective, target);
  const total = { ...exercise, loadMode: undefined };
  assert.equal(U.seed(total, [completed], null, 2).objective.load, null);
});

test("V84 : les quatre ATH sont accessibles sans déplacer la rotation", () => {
  const normal = E.plan(1);
  assert.deepEqual(E.allowedSessions(1,"2026-12-26"), [
    ...normal.filter(Boolean), "ATHLÉTIQUE B", "ATHLÉTIQUE C", "ATHLÉTIQUE D"
  ]);
  assert.deepEqual(E.allowedSessions(1,"2026-12-27"), [
    "G1A", "G2A", "G3A", "ATHLÉTIQUE A", "FULL MIX 1", "FULL MIX 2",
    "ATHLÉTIQUE B", "ATHLÉTIQUE C", "ATHLÉTIQUE D",
  ]);
  assert.equal(E.plan(2)[0], "G1B");
  assert.equal(Fit.week("2026-12-21","2026-12-27","civil-monday"), 1);
  assert.equal(Fit.week("2026-12-21","2026-12-28","civil-monday"), 2);
});

test("V85 : quatre séries archivées préremplissent les trois séries de FM1 sans hausse de charge", () => {
  const id = E.createDraft("G1A").exercises[0].id;
  const fm = E.createDraft("FULL MIX 1").exercises.find((e) => e.id === id);
  const model = FitnessUsage.seed(fm, [], {kg:30, reps:[12,12,12,10], level:"indicative"});
  assert.deepEqual(model.last, [12,12,12,10]);
  assert.deepEqual(model.proposal, {load:30, reps:[12,12,12]});
  const observed = {...fm, finishedAt:2, sets:[12,12,11].map(reps=>({load:30,reps}))};
  observed.attempt = FitnessUsage.assess(observed,{load:30,reps:12});
  assert.deepEqual(FitnessUsage.seed(fm,[observed]).proposal, {load:30,reps:[12,12,11]});
});

test("V82 : objectifs intermédiaires calculés au minimum réalisé pour chaque prescription", () => {
  const U = FitnessUsage;
  const exercise = E.createDraft("G1A").exercises[0];
  const sets = (reps, load) => reps.map((reps) => ({ reps, load }));
  const history = [];
  for (const [actual, reps, load] of [
    [[8,8,8,8],9,30], [[9,9,8,8],9,30], [[9,9,9,9],10,30], [[10,10,10,9],10,30],
    [[11,11,11,11],12,30], [[12,12,12,11],12,30], [[12,12,12,12],8,32],
  ]) {
    const goal = U.seed(exercise, history, { kg: 30 }, 2).objective;
    const row = { ...exercise, sets: sets(actual, 30), finishedAt: history.length + 1 };
    row.attempt = U.assess(row, goal, 2);
    history.push(row);
    assert.deepEqual(U.seed(exercise, history, null, 2).objective, { load, reps });
    assert.equal(row.attempt.status === "atteint", load === 32);
  }
  for (const [min, max, start] of [[10,12,10],[10,15,12],[12,15,13],[15,20,16],[20,40,27],[41,50,48]]) {
    const item = { ...exercise, target: min + "–" + max, sets: sets([start,start,start],30) };
    const first = U.assess(item, { load:null, reps:min }, 2);
    assert.equal(first.status, "initiale");
    assert.deepEqual(first.next.objective, { load:30, reps:start+1 });
    for (const [actual, expected] of [
      [[start+1,start+1,start], {load:30,reps:start+1}],
      [[max,max,max-1], {load:30,reps:max}],
      [[max,max,max], {load:32,reps:min}],
    ]) assert.deepEqual(U.assess({ ...item, sets:sets(actual,30) },
      { load:30, reps:actual[0] }, 2).next.objective, expected);
  }
});

test("V82 : plafond dépassé, palier différé et historique intact", () => {
  const U = FitnessUsage;
  const drill = { ...E.createDraft("G2A").exercises[1], id:"ex-curl-biceps-au-pupitre-avec-barre-ez" };
  const target = { load:25, reps:12 };
  for (const [actual, mastered] of [
    [[13,13,13],true], [[13,13,12],true], [[13,13,11],false],
    [[12,12,12],true], [[12,12,11],false],
  ]) {
    const row = { ...drill, target:"8–12", finishedAt:1, sets:actual.map((reps) => ({ reps, load:25 })) };
    row.attempt = U.assess(row, target);
    const snapshot = structuredClone(row);
    assert.deepEqual(row.attempt.next.objective, target);
    assert.equal(row.attempt.next.awaitingLoad, mastered);
    for (let i=0; i<3; i++)
      assert.deepEqual(U.seed(row, [row], null, 2.5).objective, mastered ? {load:27.5,reps:8} : target);
    assert.deepEqual(row, snapshot);
    if (mastered) {
      const acquired = { ...row, attempt:U.assess(row,target,2.5) };
      assert.deepEqual(U.currentAttempt(acquired, 5).next.objective, { load:27.5,reps:8 });
    }
  }
});

test("V82 : autocontrôle des objectifs hérités et isolation des prescriptions et charges", () => {
  const U = FitnessUsage;
  const exercise = E.createDraft("G1A").exercises[0];
  const fm = E.createDraft("FULL MIX 1").exercises[0];
  const row = { ...exercise, sets:[10,10,10,10].map((reps) => ({reps,load:30})), finishedAt:1,
    attempt:{rule:2,status:"initiale",objective:{load:null,reps:8},
      next:{objective:{load:30,reps:8},load:30,reps:[10,10,10,10],awaitingLoad:false}} };
  const original = JSON.stringify(row);
  assert.deepEqual(U.currentAttempt(row).next.objective, { load:30,reps:11 });
  assert.deepEqual(U.seed(exercise,[row]).objective, { load:30,reps:11 });
  assert.deepEqual(U.seed(fm,[row]).proposal, { load:30,reps:[8,8,8] }); // V89: calibration du protocole
  assert.equal(JSON.stringify(row),original);
  const invalid = { ...row, attempt:{ ...row.attempt, objective:{load:30,reps:25}} };
  assert.deepEqual(U.currentAttempt(invalid).next.objective, { load:30,reps:12 });
  const bar = E.createDraft("G2A").exercises[1];
  const side = { ...bar, loadMode:"plates", finishedAt:2,
    sets:bar.sets.map(() => ({load:27.5,reps:U.maximum(bar)})) };
  side.attempt = U.assess(side, { load:27.5, reps:U.maximum(bar) }, 1.25);
  assert.deepEqual(U.seed(bar,[side]).objective, {load:null,reps:U.minimum(bar)});
  assert.deepEqual(U.seed(side,[side]).objective, {load:28.75,reps:U.minimum(bar)});
  assert.deepEqual(U.seed({ ...side, loadBasis:"per_hand" },[side]).objective, {load:null,reps:U.minimum(bar)});
});

test("V83 : reprise explicite le même jour, dimanche sans faux rattrapage", () => {
  const done = [{code:"G1B",date:"2026-12-28",week:2}];
  assert(E.canStartSession(2,"2026-12-28","G1B",done));
  assert(!E.canStartSession(2,"2027-01-03","G1B",done));
  assert(E.canStartSession(2,"2027-01-03","G2B",done));
  assert(E.canStartSession(2,"2027-01-03","ATHLÉTIQUE D",done));
  assert(E.canStartSession(2,"2026-12-28","LIBRE",done));
  assert(!E.canStartSession(13,"2027-03-15","LIBRE",done));
});
test("V83 : deux séances de même code et date, identifiants distincts et un jour d’assiduité", () => {
  const day = "2026-12-28", stamp = Date.parse(day+"T11:00:00Z");
  const make = (at, reps) => {
    const h = S.start("G1B",at);
    S.record(h,0,0,reps,30,at+1000);
    h.exercises.forEach((e,i)=>e.sets.forEach((x,j)=>{if(x.reps===null) S.skip(h,i,j);}));
    return {...S.finish(h,at+3600000),date:day,week:2};
  };
  const first=make(stamp,8), second=make(stamp+7200000,9);
  const state={schema:1,calendar:"civil-monday",start:"2026-12-21",archive:{history:[]},archives:[],
    logs:[first,second],visits:[],checks:[],draft:null,settings:{},strategy:{}};
  assert.notEqual(first.sessionId,second.sessionId);
  assert.deepEqual(verifyCycle(state).logs,[first,second]);
  assert.deepEqual(Fit.weeklyAttendance(state,day),{days:1,sessions:2,visits:0});
  assert.equal(first.exercises[0].sets[0].reps,8);
  assert.equal(second.exercises[0].sets[0].reps,9);
});
test("V83 : états de tendance sans confondre comparaison et tendance persistante", () => {
  const source=fs.readFileSync("fitness-insights.js","utf8");
  const presentation=vm.runInNewContext(source+"\nFitnessInsights.trendPresentation");
  assert.equal(presentation({badge:"progression_reps"},true)[2],"Progression");
  assert.equal(presentation({badge:"maintien"},true)[2],"Stable");
  assert.equal(presentation({badge:"maintien",trend:"stagnation"},true)[2],"Stagnation");
  assert.equal(presentation({badge:"en_retrait"},true)[2],"En retrait");
  assert.equal(presentation({badge:"en_retrait",trend:"regression_persistante"},true)[2],"Régression");
  assert.equal(presentation(null,true)[2],"Référence");
  assert.equal(presentation(null,false)[2],"À calibrer");
});

test("V84 : choix ATH tous les jours et rotation indépendante", () => {
  for(let week=1;week<=12;week++){
    const expected="ATHLÉTIQUE "+"ABCD"[(week-1)%4];
    assert.equal(E.plan(week)[3],expected);
    for(const day of ["2026-12-28","2026-12-29","2026-12-30","2026-12-31","2027-01-01","2027-01-02","2027-01-03"]){
      for(const letter of "ABCD") assert(E.canStartSession(week,day,"ATHLÉTIQUE "+letter,[]));
      assert(!E.canStartSession(week,day,"ATHLÉTIQUE Z",[]));
      assert.equal(E.plan(week)[3],expected);
    }
  }
  assert(!E.canStartSession(13,"2027-03-15","ATHLÉTIQUE A",[]));
  assert(!E.canStartSession(0,"2026-12-20","ATHLÉTIQUE A",[]));
});


test("V86 : toutes les semaines terminées, y compris les semaines sans activité",()=>{
  const annual=FitnessInsights.annualWeeklyResults;
  const r=annual(2026,"2026-12-30",["2026-02-09","2026-02-11","2026-02-11","2026-12-30"]);
  assert.equal(r.weeks,51);assert.equal(r.counts[0],50);assert.equal(r.counts[2],1);
  assert.equal(r.totalDays,2);assert.equal(r.goal,5);
  assert.equal(annual(2026,"2027-01-03",[]).counts[0],52);
  assert.equal(annual(2027,"2027-01-03",[]).weeks,0);
  assert.equal(annual(2027,"2027-01-10",[]).counts[0],1);
});
test("V86 : les années sans séances restent comparables et aucune année future n’est affichée",()=>{
  assert.deepEqual(FitnessInsights.annualYears("2029-01-01",["2026-02-09"]),[2026,2027,2028,2029]);
  assert.deepEqual(FitnessInsights.annualYears("2026-12-30",[]),[2026]);
  assert.equal(FitnessInsights.weeklyGoal("2032-01-05"),5);
});

test("V86 : répartition annuelle de la capture et programme sportif inchangé",()=>{
 const I=FitnessInsights, days=[];
 const counts=[17,2,2,0,8,10,10,2];let week=0;
 for(let n=0;n<8;n++)for(let k=0;k<counts[n];k++,week++)for(let d=0;d<n;d++) days.push(new Date(Date.UTC(2026,0,5+7*week+d)).toISOString().slice(0,10));
 assert.deepEqual(I.annualWeeklyResults(2026,"2026-12-30",days).counts,counts);
 for(let w=1;w<=12;w++)assert.equal(E.plan(w).filter(Boolean).length,6);
});

test("V87 : progression adaptative connectée aux charges irrégulières et historique intact",()=>{
  const U=FitnessUsage, M=FitnessEquipment;
  const e={id:"tirage",loadBasis:"machine",conditions:"",target:"12–15",restSeconds:90,perSide:false,sets:Array.from({length:4},()=>({load:null,reps:null}))};
  let lib=M.put(M.empty(),{id:"poulie",name:"Poulie",type:"cable",loads:[20,22.5,27.5,32.5]});
  lib=M.assign(lib,M.linkProfile(e),["poulie"],"poulie");
  const ctx={adaptive:true,resolve:(load,row)=>M.nextFor(lib,row,load,5)};
  const row=(reps,load,date)=>({...e,equipmentId:"poulie",sets:reps.map(reps=>({reps,load})),finishedAt:date});
  const first=row([13,13,13,13],20,1);
  first.attempt=U.assess(first,{load:20,reps:13},ctx);
  assert.equal(first.attempt.status,"intermediaire");
  assert.deepEqual(first.attempt.next.objective,{load:20,reps:14});
  assert.deepEqual(first.attempt.next.reps,[14,13,13,13]);
  const second=row([14,13,13,13],20,2);
  second.attempt=U.assess(second,first.attempt.next.objective,ctx);
  assert.equal(second.attempt.status,"non_atteint");
  assert.deepEqual(U.seed({...e,equipmentId:"poulie"},[first,second],null,ctx).proposal.reps,[14,14,13,13]);
  const last=row([16,15,15,15],20,3);
  last.attempt=U.assess(last,{load:20,reps:15},ctx);
  assert.equal(last.attempt.status,"atteint");
  assert.deepEqual(last.attempt.next.objective,{load:22.5,reps:12});
  assert.equal(U.validAttempt(last.attempt,last),true);
  const old=structuredClone(last);
  lib=M.put(lib,{id:"poulie",name:"Poulie",type:"cable",loads:[20,25,30]});
  assert.equal(U.seed({...e,equipmentId:"poulie"},[last],null,ctx).objective.load,25);
  assert.equal(U.currentAttempt(last).next.load,22.5);
  assert.deepEqual(last,old);
  assert.equal(U.validAttempt({...last.attempt,next:{...last.attempt.next,equipmentProposal:{state:"available",load:999,kind:"fixed",mode:"machine"}}},last),false);
});
test("V87 : sélection du matériel, limites et transition EZ sans confusion d'unité",()=>{
  const M=FitnessEquipment, U=FitnessUsage;
  const e={id:"ex-magic-triceps-a-la-barre-ez",loadBasis:"total",conditions:"",target:"12–15",restSeconds:90,perSide:false,sets:Array.from({length:4},()=>({reps:15,load:30}))};
  let lib=M.put(M.empty(),{id:"ez",name:"EZ",type:"hybridBar",fixedLoads:[10,15,20,25,30],barWeight:10,discs:[{weight:1.25,quantity:2},{weight:10,quantity:2}],preferredMode:"plates"});
  lib=M.put(lib,{id:"fixed",name:"Autre barre",type:"fixedBar",loads:[10,20,30]});
  lib=M.assign(lib,M.linkProfile(e),["ez","fixed"]);
  assert.equal(M.nextFor(lib,e,30,5).state,"select");
  lib=M.assign(lib,M.linkProfile(e),["ez","fixed"],"ez");
  assert.equal(M.nextFor(lib,e,25,5).load,30);
  const p=M.nextFor(lib,e,30,5);
  assert.equal(p.load,32.5);assert.equal(p.perSide,11.25);assert.equal(p.mode,"total");
  assert.equal(M.nextFor(lib,{...e,loadMode:"plates"},10,5).load,11.25);
  assert.equal(M.nextFor(lib,{...e,equipmentId:"fixed"},30,5).state,"limit");
  const removed=M.remove(lib,"ez");
  assert.equal(M.valid(removed),true);
  assert.equal(M.selection(removed,e).item.id,"fixed");
  assert.equal(M.nextFor(removed,{...e,equipmentId:"ez"},30,5).state,"select");
  const attempt=U.assess({...e,equipmentId:"ez"},{load:30,reps:15},{adaptive:true,resolve:(load,row)=>M.nextFor(lib,row,load,5)});
  assert.equal(U.validAttempt(attempt,e),true);
  assert.equal(attempt.next.objective.load,32.5);
});
test("V87 : les machines distinctes et les données héritées ne créent pas un faux record",()=>{
  const U=FitnessUsage,M=FitnessEquipment;
  const e={id:"tirage",exerciseId:"tirage",programId:"2027",sessionId:"s1",finishedAt:1,loadBasis:"machine",conditions:"",target:"12–15",restSeconds:90,perSide:false,sets:Array.from({length:4},()=>({reps:15,load:20}))};
  const known={...e,equipmentId:"p1"};
  const other={...known,equipmentId:"p2",sessionId:"s2",finishedAt:2};
  assert.equal(FITNESS_PROGRESSION_2027.comparable(known,other),false);
  assert.equal(FITNESS_PROGRESSION_2027.comparable(known,e),false);
  const ctx={adaptive:true,resolve:(load,row)=>FitnessAdaptive.nextLoad({load,mode:row.loadBasis,increment:5})};
  const seed=U.seed(known,[e],null,ctx);
  assert.equal(seed.indicative,true);assert.equal(seed.objective.load,20);
  assert.equal(U.seed(known,[other],null,ctx).objective.load,null);
});

test("V87 : fiche dynamique sans modèle individuel, sans photo ni historique",()=>{
  const e={id:"ex-nouveau-test",name:"Nouveau mouvement",loadBasis:"machine",muscle:"Dos",conditions:"",target:"12–15",restSeconds:90,perSide:false,sets:Array.from({length:4},()=>({load:null,reps:null}))};
  const proposal=FitnessUsage.seed(e,[],null,{adaptive:true,resolve:()=>({state:"configure"})});
  const m=FitnessMovement.build(e,[],proposal);
  assert.equal(m.sameProtocol,0);
  assert.equal(m.history.length,0);
  assert.equal(m.record,null);
  assert.equal(m.proposal.objective.reps,12);
  assert.match(m.advice,/première séance/);
  assert.equal(m.points.length,0);
});
test("V87 : une fiche se met à jour et conserve les protocoles séparés",()=>{
  const e={id:"ex-nouveau-test",name:"Nouveau mouvement",loadBasis:"machine",muscle:"Dos",conditions:"",target:"12–15",restSeconds:90,perSide:false,equipmentId:"machineA",sets:Array.from({length:4},()=>({load:null,reps:null}))};
  const make=(i,load,reps,overrides={})=>({...e,programId:"2027",exerciseId:e.id,sessionId:"s"+i,finishedAt:i,date:"2027-01-0"+i,code:"LIBRE",sets:reps.map(reps=>({load,reps})),...overrides});
  const first=make(1,20,[12,12,12,12]);
  const second=make(2,20,[13,13,13,13]);
  const alternate=make(3,30,[15,15,15,15],{equipmentId:"machineB"});
  const replacement=make(4,99,[15,15,15,15],{id:"ex-remplacement",exerciseId:"ex-remplacement"});
  const partial=make(5,20,[14,13,13,null]);
  const rows=[first,second,alternate,replacement,partial];
  const snapshot=structuredClone(rows);
  const ctx={adaptive:true,resolve:()=>({state:"configure"})};
  const m=FitnessMovement.build(e,rows,FitnessUsage.seed(e,rows,null,ctx));
  assert.equal(m.history.length,4);assert.equal(m.sameProtocol,2);assert.equal(m.otherProtocol,1);
  assert.equal(m.totalSets,15);assert.equal(m.record,second);assert.equal(m.last,second);
  assert.equal(m.latest,partial);assert.equal(m.repsRecord,second);
  assert.equal(m.points.length,2);assert.match(m.advice,/partielle/);
  assert.deepEqual(rows,snapshot);
  const changed=FitnessMovement.build({...e,restSeconds:60},rows,null);
  assert.equal(changed.sameProtocol,0);assert.equal(changed.history.length,4);
  const other=FitnessMovement.build({...e,id:"ex-remplacement"},rows,null);
  assert.equal(other.history.length,1);assert.equal(other.record,replacement);
});
test("V87 : le modèle unique fonctionne sur tout le catalogue",()=>{
  for(const id of Object.keys(E.catalog)){
    const row=E.freeDraft(id).exercises[0];
    const m=FitnessMovement.build(row,[],FitnessUsage.seed(row,[]));
    assert.equal(m.history.length,0);assert.equal(m.proposal.objective.reps,FitnessUsage.minimum(row));
  }
});

test("V87 : couverture anatomique du catalogue et exclusions explicites",()=>{
  const M=FitnessMuscles;
  for(const id of Object.keys(E.catalog)){
    const map=M.mapping(id);
    assert.equal(M.validEntry(map),true,id);
    if(!map.direct.length)assert.ok(map.note,id);
  }
  assert.deepEqual(M.mapping("ex-elevations-laterales-assis-avec-halteres").direct,["sideDelt"]);
  assert.deepEqual(M.mapping("ex-ecarte-unilateral-a-la-poulie-basse").direct,["chestUpper"]);
  assert.deepEqual(M.mapping("ex-ecarte-unilateral-a-la-poulie-basse").indirect,["frontDelt"]);
  const corrected=Object.values(E.sessions).flat().filter(e=>e.id==="ex-ecarte-unilateral-a-la-poulie-basse");
  assert.ok(corrected.length>0);
  assert.ok(corrected.every(e=>e.muscle==="pectoraux"&&e.sets===3&&e.minReps===12&&e.maxReps===15&&e.restSeconds===90&&e.perSide));
  assert.deepEqual(M.mapping("nouveau-id").direct,[]);
  assert.equal(M.validOverrides({"nouveau-id":{direct:["sideDelt"],indirect:["rearDelt"]}}),true);
  assert.equal(M.validOverrides({"nouveau-id":{direct:["sideDelt"],indirect:["sideDelt"]}}),false);
  assert.equal(M.validOverrides({"nouveau-id":{direct:["inconnu"],indirect:[]}}),false);
});
test("V87 : séries physiques, expositions multiples, corrections et unilatéral",()=>{
  const M=FitnessMuscles,range={start:"2027-01-04",end:"2027-01-11"};
  const e={id:"ex-rowing-barre",name:"Rowing",sets:[{load:30,reps:12},{load:30,reps:11},{load:30,reps:0},{load:30,reps:12,skipped:true},{load:null,reps:null}]};
  const u={id:"ex-tirage-vertical-unilateral-poulie-haute",name:"Tirage unilatéral",perSide:true,sets:[{load:25,reps:10},{load:25,reps:10}]};
  const unknown={id:"nouveau-id",name:"Nouveau",sets:[{load:20,reps:12}]};
  const logs=[{date:"2027-01-04",exercises:[e,u,unknown]},{date:"2027-01-11",exercises:[e]}];
  const snapshot=structuredClone(logs);
  const a=M.aggregate(logs,[],range);
  assert.equal(a.actual,5);
  assert.equal(a.unmappedActual,1);
  assert.equal(a.zones.lats.direct,4);
  assert.equal(a.zones.midBack.direct,2);
  assert.equal(a.zones.midBack.indirect,2);
  assert.equal(a.zones.biceps.indirect,4);
  assert.equal(a.zones.lats.dates.size,1);
  assert.equal(a.zones.lats.exercises[u.id].direct,2);
  const b=M.aggregate(logs,[],range,{"nouveau-id":{direct:["sideDelt"],indirect:["rearDelt"]}});
  assert.equal(b.actual,5);assert.equal(b.unmappedActual,0);
  assert.equal(b.zones.sideDelt.direct,1);assert.equal(b.zones.rearDelt.indirect,a.zones.rearDelt.indirect+1);assert.equal(b.zones.rearDelt.indirect,3);
  assert.deepEqual(logs,snapshot);
});
test("V87 : périodes civiles et prévisions du cycle sans séances athlétiques",()=>{
  const M=FitnessMuscles,state={start:"2027-01-04",calendar:"civil-monday"};
  const week=M.period(state,"week","2027-01-07");
  assert.deepEqual(week,{start:"2027-01-04",end:"2027-01-11"});
  const plan=M.planned(state,week,E);
  assert.equal(plan.length,5);
  assert.equal(M.aggregate([],plan,week).planned,135);
  const cycle=M.period(state,"cycle","2027-01-04");
  assert.equal(M.aggregate([],M.planned(state,cycle,E),cycle).planned,1620);
  assert.equal(M.planned({start:null},week,E).length,0);
  assert.equal(M.period({start:null},"cycle","2027-01-04"),null);
  const feb=M.period(state,"month","2028-02-20");
  assert.deepEqual(feb,{start:"2028-02-01",end:"2028-03-01"});
});
test("V87 : carte interactive et distinction prévu/réalisé",()=>{
  const M=FitnessMuscles,range=M.period({start:null},"week","2027-01-04");
  const model=M.aggregate([],[],range);
  const markup=FitnessMuscleView.render(model,{period:"week",key:"direct",zone:"sideDelt"},range,String,(a,b)=>b,false);
  assert.match(markup,/data-do="muscleZone:sideDelt"/);
  assert.match(markup,/data-muscle-detail="sideDelt"/);
  assert.match(markup,/Directes réalisées/);
  assert.match(markup,/Directes prévues/);
  assert.match(markup,/Aucun cycle actif/);
  const neutral=FitnessMuscleView.render(model,{period:"week",key:"direct",zone:null},range,String,(a,b)=>b,false);
  assert.doesNotMatch(neutral,/data-muscle-detail=/);
  assert.doesNotMatch(neutral,/aria-pressed="true" data-do="muscleZone:/);
  assert.doesNotMatch(neutral,/<details class="muscle-group" open/);
  assert.match(neutral,/Sélectionnez un muscle/);
});

test("V87 : seuils provisoires, vigilance, stagnation et retour au meilleur",()=>{
  const P=FITNESS_PROGRESSION_2027;
  const e={programId:"2027",id:"ex-rythme",exerciseId:"ex-rythme",loadBasis:"machine",restSeconds:90,perSide:false,target:"8–20"};
  const row=(i,reps,extra={})=>({...e,sessionId:"r"+i,finishedAt:i,date:"2027-01-01",sets:[{load:20,reps}],...extra});
  const rows=Array.from({length:7},(_,i)=>row(i+1,12));
  for(const [i,state] of [[0,"reference"],[1,"normal"],[2,"normal"],[3,"vigilance"],[4,"stagnation"],[6,"prolonged"]])
    assert.equal(P.analyze(rows[i],rows.slice(0,i)).rhythm.state,state);
  const rebound=[row(1,12),row(2,11),row(3,12),row(4,11),row(5,12)];
  const result=P.analyze(rebound.at(-1),rebound.slice(0,-1));
  assert.equal(result.rhythm.withoutGain,4);assert.equal(result.rhythm.gains,0);
  assert.equal(P.trendLabel(result),"Stagnation");
  assert.equal(P.analyze(row(6,13),rebound).rhythm.state,"progression");
  assert.equal(P.analyze(row(4,11),[row(1,12),row(2,11),row(3,11)]).rhythm.state,"regression");
  assert.equal(P.analyze(row(5,12,{equipmentId:"new"}),rows).rhythm.state,"reference");
  const mixed=row(8,15,{sets:[{load:19,reps:15}]});
  assert.equal(P.analyze(mixed,rows).rhythm.state,"uncertain");
});
test("V87 : apprentissage du rythme lent et seuil personnalisé",()=>{
  const P=FITNESS_PROGRESSION_2027;
  const row=(i,reps)=>({programId:"2027",exerciseId:"slow",id:"slow",sessionId:"s"+i,finishedAt:i,date:"2027-01-01",loadBasis:"machine",restSeconds:90,perSide:false,target:"8–20",sets:[{load:20,reps}]});
  const rows=Array.from({length:35},(_,i)=>row(i+1,8+Math.floor(i/6)));
  const result=P.analyze(rows.at(-1),rows.slice(0,-1));
  assert.equal(result.rhythm.usual,6);assert.equal(result.rhythm.source,"learned");
  assert.equal(result.rhythm.withoutGain,4);assert.equal(result.rhythm.state,"normal");
  assert.equal(result.rhythm.vigilance,7);assert.equal(result.rhythm.stagnation,8);
  const manual=P.analyze(rows.at(-1),rows.slice(0,-1),[],[],{threshold:4});
  assert.equal(manual.rhythm.source,"manual");assert.equal(manual.rhythm.state,"stagnation");
  assert.equal(P.validPaceSettings({slow:8}),true);assert.equal(P.validPaceSettings({slow:3}),false);
  assert.equal(P.validPaceSettings({slow:17}),false);
});
test("V87 : plafond matériel distinct, récupération et analyse cohérente",()=>{
  const P=FITNESS_PROGRESSION_2027;
  const row=(i,reps)=>({programId:"2027",exerciseId:"test",id:"test",sessionId:"m"+i,finishedAt:i,date:"2027-01-04",loadBasis:"machine",restSeconds:90,perSide:false,target:"8–12",sets:[{load:20,reps}]});
  const history=Array.from({length:6},(_,i)=>row(i+1,12));
  const current={...row(7,12),attempt:{status:"atteint",next:{awaitingLoad:true}}};
  assert.equal(P.analyze(current,history).rhythm.state,"ceiling");
  const checks=P.contextChecks([{date:"2027-01-04",recovery:{fatigue_1_5:4}}],{"2027-01-04":{minutes:300}});
  assert.equal(checks[0].recovery.sleep_h,5);
  const stable=Array.from({length:5},(_,i)=>row(i+1,10));
  const analysis=P.analyze(stable.at(-1),stable.slice(0,-1),checks);
  assert.equal(analysis.rhythm.state,"stagnation");assert.equal(analysis.advice,"recuperation_a_examiner");
  assert.deepEqual(analysis.recovery.signals,["fatigue","sommeil"]);
  assert.equal(FitnessUsage.analysisRows(stable,{checks}).at(-1).trend,P.trendLabel(analysis));
  assert.equal(P.comparable({...stable[0],sets:[{load:20,reps:10,skipped:true}]},stable[0]),false);
});

test("V87 : recommandations explicables, matériel et récupération sans modification",()=>{
  const R=FitnessRecommendations;
  const last={id:"a"},model={history:[last],last,latest:last,analysis:{rhythm:{state:"stagnation",withoutGain:5},badge:"maintien",trend:"stagnation",advice:"recuperation_a_examiner",recovery:{signals:["fatigue","sommeil"]},dietary:{signals:["proteines"]}},proposal:{awaitingLoad:true,equipmentProposal:{state:"limit"}}};
  const snapshot=structuredClone(model);
  const items=R.movement(model,{mapping:{direct:["sideDelt"]},priorities:["sideDelt"]});
  assert.deepEqual(items.map(x=>x.id),["recovery","nutrition","equipment","priority"]);
  assert.match(items.find(x=>x.id==="equipment").reason,/Aucune charge supérieure/);
  assert.deepEqual(model,snapshot);
  assert.equal(R.movement({history:[]})[0].id,"calibrate");
  assert.equal(R.movement({...model,latest:{id:"a"}})[0].id,"partial");
});
test("V87 : priorité musculaire uniquement sur jours écoulés, sans seuil de volume arbitraire",()=>{
  const R=FitnessRecommendations,state={start:"2027-01-04",calendar:"civil-monday",logs:[],priorityMuscles:["sideDelt","rearDelt"]};
  const range={start:"2027-01-04",end:"2027-01-11"};
  const early=R.global({state,engine:E,range,today:"2027-01-04"});
  assert.equal(early.hasPlan,false);assert.equal(early.out.some(x=>x.id==="coverage"),false);
  const full=R.global({state,engine:E,range,today:"2027-01-11"});
  assert.equal(full.hasPlan,true);assert.ok(full.zones[0].planned>0);assert.equal(full.zones[0].actual,0);
  assert.ok(full.out.some(x=>x.id==="coverage"&&x.level==="review"));
  const logs=FitnessMuscles.planned(state,range,E).map(x=>({...x,exercises:x.exercises.map(e=>({...e,sets:Array.from({length:e.sets},()=>({load:20,reps:12}))}))}));
  const done=R.global({state:{...state,logs},engine:E,range,today:"2027-01-11"});
  assert.equal(done.zones[0].actual,done.zones[0].planned);
  assert.ok(done.out.some(x=>x.id==="coverage"&&x.level==="info"));
  assert.equal(R.validPriorities(["sideDelt","sideDelt"]),false);
  assert.equal(R.validPriorities(["wrong"]),false);
  assert.equal(R.validPriorities([]),true);
  assert.deepEqual(R.priorityZones({priorityMuscles:[]}),[]);
});
test("V87 : recommandations filtrées par date et protocole",()=>{
  const R=FitnessRecommendations,base={id:"x",loadBasis:"machine",conditions:"",target:"8–12",restSeconds:90,perSide:false,sets:[{load:20,reps:10}]};
  const make=(date,finishedAt,state,extra={})=>({row:{...base,date,finishedAt,...extra},analysis:{rhythm:{state}}});
  const entries=[make("2027-01-03",1,"stagnation",{id:"out"}),make("2027-01-04",2,"stagnation"),make("2027-01-05",3,"progression"),make("2027-01-05",4,"regression",{id:"y"}),make("2027-01-06",5,"prolonged",{id:"future"})];
  const result=R.global({state:{start:null,logs:[]},engine:E,range:{start:"2027-01-04",end:"2027-01-11"},today:"2027-01-05",entries});
  assert.deepEqual(result.affected,["y"]);
});

test("V87 : analyse croisée Sync V1 en lecture seule et périodes alignées",()=>{
  const day=n=>"2027-01-"+String(n).padStart(2,"0");
  const rec=(type,date,data,extra={})=>({id:"sculptex:"+type+":"+date,type,date,data,deleted:false,device_id:"sc-test",rev:1,updated_at:"2027-01-31T12:00:00Z",...extra});
  const records=[
    ...[1,2,3].map(n=>rec("weight",day(n),{kg:88,water_probable:n===2})),
    ...[25,26,27].map(n=>rec("weight",day(n),{kg:89})),
    rec("weight",day(28),{kg:120},{deleted:true}),
    rec("weight","2027-02-01",{kg:120}),
    rec("waist",day(2),{cm:84}),rec("waist",day(26),{cm:83}),
    rec("measure",day(3),{site:"arm",side:"left",cm:40},{id:"sculptex:measure:"+day(3)+":arm:left"}),
    rec("measure",day(26),{site:"arm",side:"left",cm:41},{id:"sculptex:measure:"+day(26)+":arm:left"}),
    rec("measure",day(26),{site:"arm",side:"right",cm:42},{id:"sculptex:measure:"+day(26)+":arm:right"}),
    rec("phase",day(1),{phase:"entretien",start:day(1)}),
    rec("phase",day(20),{phase:"construction",start:day(20)}),
    ...[20,21,22].map(n=>rec("nutrition",day(n),{logged:true,kcal:2200,target_kcal:2200,protein_g:140,target_protein_g:160})),
    rec("nutrition",day(23),{logged:false,kcal:100,target_kcal:2200}),
    rec("energy",day(25),{maintenance_kcal:2300,source:"donnees"})
  ];
  const envelope={schema:"kaisercrea.sync",version:1,source:"sculptex",device_id:"sc-test",generated_at:"2027-01-31T12:00:00Z",records};
  const source=JSON.stringify(envelope),decoded=Sync.decode(source,"sculptex");
  const e={programId:"2027",id:"a",exerciseId:"a",loadBasis:"machine",restSeconds:90,perSide:false,target:"8–12",conditions:""};
  const row=(n,reps,extra={})=>({...e,date:day(n),sessionId:"s"+n,finishedAt:n,sets:[{load:20,reps}],...extra});
  const observations=[row(4,8),row(26,11),row(27,12,{equipmentId:"different"}),row(28,12,{sets:[{load:20,reps:12,skipped:true}]})];
  const snapshot=structuredClone({decoded,observations});
  const model=FitnessCross.build({records:decoded,observations,range:{start:day(1),end:"2027-02-01"},today:day(31)});
  assert.equal(model.weight.delta,1);assert.equal(model.weight.count,6);assert.equal(model.weight.waterDays,1);
  assert.equal(model.waist.delta,-1);
  assert.equal(model.measures.find(m=>m.key==="arm:left").delta,1);
  assert.equal(model.measures.find(m=>m.key==="arm:right").delta,null);
  assert.equal(model.phase,"construction");assert.equal(model.phaseChanged,true);
  assert.equal(model.nutrition.days,3);assert.equal(model.nutrition.energy.percent,100);assert.equal(model.nutrition.protein.percent,88);
  assert.equal(model.energy.maintenance,2300);
  assert.equal(model.sport.up,1);assert.equal(model.sport.insufficient,1);assert.equal(model.comparable,1);
  assert.ok(model.messages.some(m=>m.includes("ni un gain de muscle")));
  assert.deepEqual({decoded,observations},snapshot);
  assert.equal(JSON.stringify(envelope),source);
});
test("V87 : analyse croisée sans source, données insuffisantes et absence de projection",()=>{
  const range={start:"2027-01-04",end:"2027-01-11"};
  const blank=FitnessCross.build({range,today:"2027-01-08"});
  assert.equal(blank.weight.delta,null);assert.equal(blank.comparable,0);assert.equal(blank.phase,null);
  assert.equal(blank.end,"2027-01-09");
  const rec=(type,date,data)=>({type,date,data,deleted:false});
  const model=FitnessCross.build({range,today:"2027-01-08",records:[
    rec("weight","2027-01-04",{kg:88}),rec("weight","2027-01-08",{kg:87}),
    rec("weight","2027-01-09",{kg:90}),rec("waist","2027-01-04",{cm:84}),rec("waist","2027-01-08",{cm:82}),
    rec("nutrition","2027-01-06",{logged:true,kcal:2200,target_kcal:2200}),
    rec("phase","2027-01-09",{phase:"construction",start:"2027-01-09"})
  ]});
  assert.equal(model.weight.count,2);assert.equal(model.weight.delta,null);assert.equal(model.waist.delta,null);
  assert.equal(model.nutrition.energy.percent,null);assert.equal(model.phase,null);
  assert.equal(FitnessCross.build({range,today:"2027-01-02"}).active,false);
});

test("V87 : stratégie, objectifs modifiables et bilans aux semaines terminées",()=>{
  const T=FitnessStrategy,state={start:"2027-01-04",calendar:"civil-monday",logs:[],priorityMuscles:["sideDelt"]};
  assert.deepEqual(T.goal(state),{year:2032,weight:90,bodyFat:10});
  assert.equal(T.validGoal({year:2033,weight:null,bodyFat:null}),true);
  assert.equal(T.validGoal({year:2032,weight:90,bodyFat:100}),false);
  assert.equal(T.validGoal({year:2032,weight:NaN,bodyFat:10}),false);
  const initial=T.build({state,engine:E,today:"2027-01-04"});
  assert.deepEqual(initial.reviews.map(r=>r.status),["reference","pending","pending","pending"]);
  assert.equal(initial.reviews[1].date,"2027-02-01");
  assert.equal(initial.reviews[1].summary,null);
  const s4=T.build({state,engine:E,today:"2027-02-01"});
  assert.equal(s4.reviews[1].summary.planned,540);
  assert.equal(s4.reviews[2].summary,null);
  const final=T.build({state,engine:E,today:"2027-03-29"});
  assert.equal(final.reviews[3].summary.planned,1620);
  assert.equal(final.blocks[0].number,2);
  assert.equal(final.blocks[0].summary.planned,null);
  assert.equal(final.blocks[0].status,"ongoing");
  assert.equal(T.build({state:{...state,start:null},engine:E,today:"2027-01-04"}).active,false);
});
test("V87 : bilans recalculés sans archives mélangées, données futures ni projection",()=>{
  const T=FitnessStrategy;
  const state={start:"2027-01-04",calendar:"civil-monday",longTermGoal:{year:2034,weight:92,bodyFat:null},
    logs:[{date:"2027-01-05",exercises:[{id:"ex-rowing-barre",sets:[{load:20,reps:12},{load:20,reps:null}]}]},
      {date:"2027-04-01",cardio:{},exercises:[]},{date:"2027-04-03",exercises:[]}],
    archive:{history:[{date:"2027-01-06",exercises:[]}]}};
  const records=[{type:"weight",date:"2027-03-31",data:{kg:88},deleted:false},
    {type:"weight",date:"2027-04-01",data:{kg:99},deleted:true},{type:"weight",date:"2027-04-03",data:{kg:99},deleted:false}];
  const snapshot=structuredClone({state,records});
  const result=T.build({state,engine:E,records,today:"2027-04-01"});
  assert.deepEqual(result.target,state.longTermGoal);
  assert.deepEqual(result.weight,{date:"2027-03-31",kg:88,delta:4});
  assert.equal(result.reviews[3].summary.sessions,1);
  assert.equal(result.reviews[3].summary.sets,1);
  assert.equal(result.blocks[0].summary.sessions,1);
  assert.equal(result.blocks[0].summary.athletic,1);
  assert.equal(result.blocks[0].summary.planned,null);
  assert.deepEqual({state,records},snapshot);
});

test("V87 : autocontrôle sans correction et variations inhabituelles séparées",()=>{
  const A=FitnessAudit;
  const state={equipment:FitnessEquipment.empty(),muscleOverrides:{}};
  const base={programId:"2027",id:"ex-rowing-barre",exerciseId:"ex-rowing-barre",name:"Rowing",loadBasis:"total",restSeconds:90,target:"8–12",perSide:false,conditions:""};
  const row=(i,load,reps,extra={})=>({...base,date:"2027-01-0"+i,sessionId:"s"+i,finishedAt:i,sets:[{load,reps}],...extra});
  const first=row(1,20,10),second=row(2,50,10),third=row(3,50,25),different=row(4,200,10,{equipmentId:"archived"});
  const bad=row(5,50,10,{attempt:{rule:3,status:"atteint",objective:{load:50,reps:12},next:{objective:{load:55,reps:8},load:55,reps:[8],awaitingLoad:false}}});
  const observations=[first,second,third,different,bad],snapshot=structuredClone({state,observations});
  const result=A.scan({state,observations,catalog:{[base.id]:base},today:"2027-01-05",validate:()=>true});
  assert.equal(result.checked,5);
  assert.equal(result.issues.filter(x=>x.code==="jump").length,1);
  assert.equal(result.issues.find(x=>x.code==="jump").level,"review");
  assert.equal(result.issues.find(x=>x.code==="reps").level,"review");
  assert.equal(result.issues.find(x=>x.code==="ceiling").level,"error");
  assert.equal(result.issues.find(x=>x.code==="equipment_archived").level,"config");
  assert.deepEqual({state,observations},snapshot);
});
test("V87 : autocontrôle de structure, doublons, objectifs et disques",()=>{
  const A=FitnessAudit;
  const state={equipment:FitnessEquipment.empty()};
  const base={programId:"2027",id:"ex-rowing-barre",exerciseId:"ex-rowing-barre",name:"Rowing",loadBasis:"total",restSeconds:90,target:"8–12",perSide:false,conditions:"",date:"2027-01-04",sessionId:"s1",finishedAt:1,sets:[{load:30,reps:12}]};
  const attempt={rule:3,status:"atteint",objective:{load:30,reps:12},next:{objective:{load:32.5,reps:8},load:32.5,reps:[8],awaitingLoad:false,equipmentProposal:{state:"available",kind:"plates",mode:"total",load:32.5,total:32.5,perSide:11.25,discsPerSide:[{weight:5,quantityPerSide:1}]}}};
  const row={...base,attempt};
  const result=A.scan({state,observations:[row,row],catalog:{[base.id]:base},today:"2027-01-04",validate:()=>true,propose:()=>({objective:{load:32.5,reps:8},proposal:{load:99}})});
  assert.equal(result.issues.filter(x=>x.code==="duplicate").length,1);
  assert.equal(result.issues.filter(x=>x.code==="plates").length,1);
  assert.ok(result.issues.some(x=>x.code==="proposal"));
  const broken=A.scan({state,observations:[row],validate:()=>{throw Error("bad");}});
  assert.equal(broken.valid,false);assert.equal(broken.checked,0);assert.equal(broken.issues[0].code,"structure");
});
test("V87 : autocontrôle des paramètres manquants et sauvegarde vide valide",()=>{
  const state={equipment:FitnessEquipment.put(FitnessEquipment.empty(),{id:"ez",name:"EZ",type:"hybridBar",fixedLoads:[10,15,20,25,30],barWeight:null,discs:[],preferredMode:"plates"})};
  const result=FitnessAudit.scan({state,observations:[],validate:()=>true});
  assert.equal(result.issues.length,1);assert.equal(result.issues[0].code,"tare");
  const clean=FitnessAudit.scan({state:{},observations:[],validate:()=>true});
  assert.equal(clean.valid,true);assert.equal(clean.issues.length,0);
});

test("V88 : génération exacte et bornée des charges",()=>{
  const E=FitnessEquipment;
  assert.deepEqual(E.generateLoads(5,15,2.5),[5,7.5,10,12.5,15]);
  assert.deepEqual(E.generateLoads(1,2,0.3),[1,1.3,1.6,1.9]);
  assert.deepEqual(E.generateLoads(5,5,2.5),[5]);
  for(const args of [[0,10,1],[10,5,1],[1,10,0],[1,1000,0.001],[1,10,NaN]])assert.equal(E.generateLoads(...args),null);
});

test("V88 : une ancienne séance avec le libellé épaules reste valide et intacte",()=>{
  const date="2026-12-26",at=Date.parse(date+"T10:00:00Z");
  const code=Object.keys(E.sessions).find(c=>E.sessions[c].some(e=>e.id==="ex-ecarte-unilateral-a-la-poulie-basse"));
  const h=S.start(code,at);
  const i=h.exercises.findIndex(e=>e.id==="ex-ecarte-unilateral-a-la-poulie-basse");
  h.exercises[i].muscle="épaules";
  assert.equal(FitnessInsights.groupOf(h.exercises[i]),"Pectoraux");
  assert.equal(FitnessUsage.transitionSeconds(h.exercises[i-1],h.exercises[i]),120);
  assert.equal(FitnessUsage.transitionSeconds(E.sessions[code][i-1],E.sessions[code][i]),90);
  S.record(h,i,0,12,9,at+1000);
  FitnessUsage.startTransition(h,i,at+1000);
  FitnessUsage.redirect(h,i+1);
  assert.equal(FitnessUsage.pending(h).seconds,120);
  FitnessUsage.resume(h,at+121000);
  h.exercises.forEach((e,j)=>e.sets.forEach((x,k)=>{if(x.reps===null)S.skip(h,j,k);}));
  const log={...S.finish(h,at+3600000),date,week:1};
  const state={schema:1,calendar:"civil-monday",start:"2026-12-21",archive:{history:[]},archives:[],
    logs:[log],visits:[],checks:[],draft:null,settings:{},strategy:{}};
  const snapshot=structuredClone(log);
  assert.deepEqual(verifyCycle(state).logs[0],snapshot);
  const bad=structuredClone(state);bad.logs[0].exercises[i].muscle="dos";
  assert.throws(()=>verifyCycle(bad));
});

test("V88 : deux types de barres, même poids total, aucune comparaison artificielle",()=>{
  const U=FitnessUsage,M=FitnessEquipment,P=FITNESS_PROGRESSION_2027;
  const base={...E.createDraft("G2A").exercises.find(e=>e.id==="ex-rowing-barre"),exerciseId:"ex-rowing-barre",programId:"2027",sessionId:"fixed-1",finishedAt:1,equipmentId:"ez"};
  const e={...base,barKind:"fixed",sets:base.sets.map(()=>({reps:U.maximum(base),load:30}))};
  const fixedRack={id:"ez",name:"EZ mixte",type:"hybridBar",fixedLoads:[10,15,20,25,30],barWeight:10,
    discs:[{weight:1.25,quantity:4},{weight:10,quantity:2}],preferredMode:"total"};
  let lib=M.put(M.empty(),fixedRack);lib=M.assign(lib,M.linkProfile(e),["ez"]);
  const ctx={adaptive:true,resolve:(load,row)=>M.nextFor(lib,row,load,2.5)};
  const loaded={...e,barKind:"plates",sessionId:"loaded-2",finishedAt:2};
  assert.notEqual(U.protocol(e),U.protocol(loaded));
  assert.equal(P.comparable(e,loaded),false);
  assert.equal(P.comparable(e,{...e,barKind:undefined}),false);
  const p=M.nextFor(lib,e,30,2.5);
  assert.equal(p.kind,"plates");assert.equal(p.load,32.5);assert.equal(p.confirmEquipment,true);
  const first=U.seed({...loaded,sets:base.sets},[e],null,ctx);
  assert.equal(first.source,"transition");assert.equal(first.proposal.load,32.5);
  assert.equal(first.proposal.reps[0],U.minimum(e));assert.equal(first.indicative,true);
  const side=U.seed({...loaded,loadMode:"plates",sets:base.sets},[e],null,ctx);
  assert.equal(side.proposal.load,11.25);
  assert.equal(side.equipmentProposal.mode,"plates");
  assert.equal(M.nextFor(lib,loaded,15,2.5).kind,"plates");
  const mixed=U.seed({...loaded,sets:base.sets},[e,{...loaded,sets:loaded.sets.map(()=>({reps:U.minimum(base),load:20}))}],null,ctx);
  assert.equal(mixed.source,"séance");assert.equal(mixed.load,20);
  const old=U.seed({...e,sets:base.sets},[{...e,barKind:undefined}],null,ctx);
  assert.equal(old.indicative,true);assert.equal(old.objective.load,30);
  const unsupported=U.seed({...loaded,sets:base.sets},[{...e,sets:e.sets.map(()=>({load:30,reps:U.minimum(e)}))}],null,ctx);
  assert.notEqual(unsupported.source,"transition");
  lib=M.put(lib,{...fixedRack,barWeight:null});
  assert.equal(M.nextFor(lib,e,30,2.5).state,"configure");
});
test("V88 : la sauvegarde distingue les types de barre et les brouillons sans toucher à V87",()=>{
  const day="2027-01-04",at=Date.parse(day+"T11:00:00Z");
  const h={...S.start("G2A",at),date:day,week:1},e=h.exercises.find(e=>FitnessUsage.bar(e));
  const i=h.exercises.indexOf(e);
  const state={schema:1,calendar:"civil-monday",start:day,archive:{history:[]},archives:[],
    logs:[],visits:[],checks:[],draft:h,settings:{},strategy:{}};
  e.inputBarKind="fixed";assert.equal(verifyCycle(state).draft.exercises[i].inputBarKind,"fixed");
  delete e.inputBarKind;e.barKind="fixed";
  S.record(h,i,0,10,30,at+1000);
  h.exercises.forEach((ex,j)=>ex.sets.forEach((set,k)=>{if(set.reps===null)S.skip(h,j,k);}));
  const log={...S.finish(h,at+3600000),date:day,week:1};
  const finished={...state,draft:null,logs:[log]};
  assert.equal(verifyCycle(finished).logs[0].exercises[i].barKind,"fixed");
  const legacy=structuredClone(finished);delete legacy.logs[0].exercises[i].barKind;
  assert.deepEqual(verifyCycle(legacy).logs,legacy.logs);
  const bad=structuredClone(finished);bad.logs[0].exercises[i].loadMode="plates";
  assert.throws(()=>verifyCycle(bad));
  const invalid=structuredClone(finished);invalid.logs[0].exercises[i].inputBarKind="plates";
  assert.throws(()=>verifyCycle(invalid));
});

test("V89 : G1 et FM1 autonomes même lorsque l'autre protocole est plus récent",()=>{
  const U=FitnessUsage, g=E.createDraft("G1A").exercises[0],fm=E.createDraft("FULL MIX 1").exercises[0];
  const row=(e,reps,kg,finishedAt)=>({...e,finishedAt,sets:reps.map(reps=>({reps,load:kg}))});
  const failed=row(g,[12,12,12,11],30,1);
  failed.attempt=U.assess(failed,{load:30,reps:12},2.5);
  const completed=row(fm,[12,12,12],30,2);
  completed.attempt=U.assess(completed,{load:30,reps:12},2.5);
  const old=structuredClone([failed,completed]);
  assert.deepEqual(U.seed(g,[failed,completed],null,2.5).objective,{load:30,reps:12});
  assert.deepEqual(U.seed(g,[failed,completed],null,2.5).last,[12,12,12,11]);
  assert.deepEqual(U.seed(fm,[failed,completed],null,2.5).objective,{load:32.5,reps:8});
  const later=row(g,[12,12,12,12],30,3);
  assert.deepEqual(U.seed(fm,[completed,later],null,2.5).objective,{load:32.5,reps:8});
  const first=U.seed(fm,[later],null,2.5);
  assert.equal(first.indicative,true);
  assert.deepEqual(first.objective,{load:30,reps:8});
  assert.deepEqual(first.proposal.reps,[8,8,8]);
  const first4=U.seed(g,[completed],null,2.5);
  assert.deepEqual(first4.objective,{load:30,reps:8});
  assert.deepEqual([failed,completed],old);
  assert.equal(U.protocol(g),U.protocol(E.createDraft("G1B").exercises[0]));
});
test("V89 : prescription kettlebell actuelle et historique V88 conservé",()=>{
  const h=E.createDraft("FULL MIX 1");
  const e=h.exercises.find(x=>x.id==="ex-flexion-laterale-avec-kettlebell");
  assert.equal(e.target,"15–20");assert.equal(e.sets.length,4);assert.equal(e.restSeconds,90);assert.equal(e.perSide,true);
  const old=structuredClone(h);old.exercises.find(x=>x.id===e.id).target="12–15";
  assert.equal(E.savedPlan(old).find(x=>x.id===e.id).minReps,12);
  assert.equal(E.savedPlan(h).find(x=>x.id===e.id).minReps,15);
  const oldFree={code:"LIBRE",exercises:[{...e,target:"12–15"}]};
  assert.equal(E.savedPlan(oldFree)[0].minReps,12);
});

test("V89 : suggestions de matériel conservatrices et associations groupées",()=>{
  const M=FitnessEquipment,E=FITNESS_ENGINE_2027;
  let lib=M.empty();
  const put=(x)=>{lib=M.put(lib,x);};
  put({id:"db",name:"Haltères Basic Fit",type:"dumbbells",loads:[8,10,12]});
  put({id:"multi",name:"Matrix Poulie Multifonction",type:"stack",loads:[2.3,4.5,6.8,9]});
  put({id:"tirage",name:"Matrix Poulie de Tirage Vertical / Horizontal",type:"stack",loads:[4.5,11,18,25,32,39,45,52,59,66,73]});
  put({id:"ez",name:"Barre EZ Basic Fit",type:"hybridBar",fixedLoads:[10,15,20,25,30],barWeight:10,discs:[{weight:1.25,quantity:2},{weight:10,quantity:2}],preferredMode:"plates"});
  put({id:"kb",name:"Kettlebells",type:"kettlebells",loads:[8,10,12]});
  const get=id=>E.freeDraft(id).exercises[0];
  const rows=["ex-developpe-incline-avec-halteres","ex-tirage-vertical-poitrine","ex-tirage-horizontal-a-la-poulie-avec-double-poignee","ex-tirage-vertical-unilateral-poulie-haute","ex-barre-au-front-front-extension","ex-flexion-laterale-avec-kettlebell","ex-leg-extension","ex-ecarte-unilateral-a-la-poulie-basse"].map(get);
  const old=structuredClone(lib);
  assert.equal(M.selection(lib,rows[0]).item.id,"db");
  assert.equal(M.selection(lib,rows[1]).item.id,"tirage");
  assert.equal(M.selection(lib,rows[2]).item.id,"tirage");
  assert.equal(M.selection(lib,rows[3]).ambiguous,true);
  assert.equal(M.selection(lib,rows[4]).item.id,"ez");
  assert.equal(M.selection(lib,rows[5]).item.id,"kb");
  assert.equal(M.nextFor(lib,rows[5],8).load,10);
  assert.equal(M.selection(lib,rows[6]).item,undefined);
  assert.equal(M.selection(lib,rows[7]).item.id,"multi");
  const next=M.applyUniqueSuggestions(lib,rows);
  assert.equal(next.links.length,6);
  assert.deepEqual(lib,old);
  assert.equal(M.pendingSuggestions(next,rows).length,1);
  const chosen=M.assign(next,M.linkProfile(rows[3]),["multi","tirage"],"multi");
  assert.equal(M.selection(chosen,rows[3]).item.id,"multi");
  assert.equal(M.nextFor(chosen,{...rows[4],barKind:"fixed"},30).total,32.5);
});

test("V92 : historique confirmé sans écraser les données et sans mélanger les prescriptions",()=>{
  const U=FitnessUsage,M=FitnessMovement,F=FitnessEquipment;
  const e=E.createDraft("G1A").exercises.find(x=>x.id==="ex-developpe-incline-avec-halteres");
  const item={id:"db-v92",name:"Haltères Basic Fit",type:"dumbbells",mode:"per_hand",loads:[25,30,32]};
  const row={...e,equipmentId:item.id,equipmentName:item.name};
  const source=(id,reps,day,code)=>({...e,programId:"2027",exerciseId:e.id,sessionId:id,date:day,finishedAt:Date.parse(day),code,sets:reps.map(reps=>({load:30,reps}))});
  const rows=[source("g1",[12,12,12,10],"2026-12-21","G1A"),source("g2",[12,12,12,11],"2026-12-28","G1B"),source("fm",[12,12,12],"2027-01-01","FULL MIX 1")];
  const snapshot=structuredClone(rows);
  assert.equal(M.reconcileCandidates(row,rows).length,3);
  assert.equal(M.build(row,rows,U.seed(row,rows)).sameProtocol,0);
  const links=M.confirmEquipment(row,item,rows,[],rows.map(M.key));
  assert.equal(M.validReconciliations(links),true);
  assert.equal(M.validReconciliations([...links,links[0]]),false);
  assert.deepEqual(rows,snapshot);
  const effective=M.reconcileRows(rows,links);
  const opts={adaptive:true,resolve:(load,r)=>FitnessAdaptive.nextLoad({load,equipment:{kind:"fixed",mode:"per_hand",loads:item.loads},mode:"per_hand"})};
  const goal=U.seed(row,effective,null,opts);
  const model=M.build(row,effective,goal);
  assert.equal(model.sameProtocol,2);assert.equal(model.otherProtocol,1);
  assert.equal(model.last.sessionId,"g2");
  assert.deepEqual(goal.objective,{load:30,reps:12});
  assert.deepEqual(goal.proposal.reps,[12,12,12,12]);
  assert.equal(M.build({...row,sets:row.sets.slice(0,3)},effective,goal).sameProtocol,1);
  assert.equal(M.reconcileRows(rows,links.slice(1)).filter(x=>x.reconciled).length,2);
  assert.equal(M.reconcileRows([{...rows[0],sets:[{load:30,reps:8},...rows[0].sets.slice(1)]}],links)[0].equipmentId,undefined);
  assert.throws(()=>M.confirmEquipment(row,{...item,id:"wrong"},rows,[],rows.map(M.key)));
});
test("V92 : analyse anatomique de chaque mouvement, sans actions de cartographie globale",()=>{
  for(const id of Object.keys(E.catalog)){
    const map=FitnessMuscles.mapping(id),html=FitnessMuscleView.movement(map,String);
    assert.equal((html.match(/<svg /g)||[]).length,2,id);
    assert.doesNotMatch(html,/data-do="muscleZone:/,id);
    for(const z of map.direct)assert.ok(html.includes('data-muscle-anatomy="'+z+'" data-role="direct"'),id+z);
    for(const z of map.indirect)assert.ok(html.includes('data-muscle-anatomy="'+z+'" data-role="indirect"'),id+z);
  }
});

test("V93 : les confirmations prioritaires restent limitées au protocole ouvert",()=>{
  const U=FitnessUsage,M=FitnessMovement;
  const e=E.createDraft("G1A").exercises.find(x=>x.id==="ex-developpe-incline-avec-halteres");
  const item={id:"db-v93",name:"Haltères test",type:"dumbbells",mode:"per_hand",loads:[30,32]};
  const row={...e,equipmentId:item.id};
  const source=(id,reps)=>({...e,sessionId:id,date:"2027-01-01",finishedAt:1,sets:reps.map(reps=>({load:30,reps}))});
  const rows=[source("g",[12,12,12,11]),source("f",[12,12,12])];
  const initial=M.reconcileGroups(row,rows);
  assert.equal(initial.current.length,1);assert.equal(initial.other.length,1);
  const links=M.confirmEquipment(row,item,rows,[],initial.current.map(M.key));
  const result=M.reconcileGroups(row,rows,links);
  assert.equal(result.current.length,0);assert.equal(result.other.length,1);assert.equal(result.confirmed.length,1);
  assert.equal(M.reconcileGroups({...row,sets:row.sets.slice(0,3)},rows,links).current.length,1);
  assert.equal(M.reconcileGroups(row,rows,[]).current.length,1);
});

test("V94 : répartition des séries sans doublon et équivalents pondérés",()=>{
  const M=FitnessMuscles,range={start:"2027-01-04",end:"2027-01-11"};
  const a={id:"ex-developpe-incline-avec-halteres",muscle:"pectoraux",sets:Array.from({length:4},()=>({load:30,reps:12}))};
  const b={id:"ex-elevations-laterales-assis-avec-halteres",muscle:"épaules",perSide:true,sets:[{load:10,reps:15},{load:10,reps:15},{load:10,reps:15,skipped:true}]};
  const out=M.distribution([a,b],e=>e.muscle,["pectoraux","épaules"]);
  assert.equal(out.total,6);
  assert.deepEqual(out.groups.map(x=>x.count),[4,2]);
  assert.ok(Math.abs(out.groups.reduce((n,x)=>n+x.pct,0)-100)<1e-8);
  assert.deepEqual(M.distribution([],()=>"",["pectoraux"]),{total:0,groups:[]});
  const result=M.aggregate([{date:range.start,exercises:[a,b]}],[{date:range.start,exercises:[{...a,sets:4}]}],range);
  assert.equal(result.actual,6);
  assert.equal(result.zones.chestUpper.equivalent,4);
  assert.equal(result.zones.triceps.equivalent,2);
  assert.equal(result.zones.sideDelt.equivalent,2);
  assert.equal(result.zones.triceps.plannedEquivalent,2);
  assert.equal(result.zones.triceps.exercises[a.id].equivalent,2);
  const html=FitnessMuscleView.render(result,{period:"week",key:"equivalent",zone:"triceps"},range,String,(a,b)=>b,true);
  assert.match(html,/Équivalents de séries/);
  assert.match(html,/0,5 par série indirecte/);
});
test("V94 : soulevé roumain aux haltères par défaut, anciennes charges non converties",()=>{
  const U=FitnessUsage,F=FitnessEquipment,id="ex-souleve-de-terre-roumain";
  for(const code of ["G3A","FULL MIX 2"]){
    const e=E.createDraft(code).exercises.find(x=>x.id===id);
    assert.equal(e.loadBasis,"per_hand");
    assert.equal(U.bar(e),false);
    assert.equal(F.suggests({name:"Haltères Basic Fit",type:"dumbbells",mode:"per_hand"},e),true);
    assert.equal(F.suggests({name:"Barre droite",type:"fixedBar",mode:"total"},e),false);
    const old={...e,name:"Soulevé de terre roumain",loadBasis:"total",barKind:"plates",loadMode:"plates"};
    assert.equal(E.sameName(old,e),true);
    assert.equal(U.bar(old),true);
    assert.notEqual(U.protocol(old),U.protocol(e));
  }
});
