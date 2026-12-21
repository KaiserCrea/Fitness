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
  "storage",
  "references-2027",
])
  vm.runInThisContext(fs.readFileSync(name + ".js", "utf8"));
const E = FITNESS_ENGINE_2027,
  P = FITNESS_PROGRESSION_2027,
  S = FITNESS_SESSION_2027,
  C = FITNESS_CARDIO_SESSION_2027;
test("12 semaines, 44 mouvements, 132 séries et rotation", () => {
  for (let w = 1; w <= 12; w++) {
    const p = E.plan(w),
      ex = p.flatMap((k) => E.sessions[k] || []);
    assert.equal(p[0], w % 2 ? "G1A" : "G1B");
    assert.equal(p[3].at(-1), "ABCD"[(w - 1) % 4]);
    assert.equal(ex.length, 44);
    assert.equal(Fit.sum(ex.map((x) => x.sets)), 132);
    assert(ex.every((x) => x.restSeconds <= 120));
  }
  assert.throws(() => E.plan(13));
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
  const make = (entries) => ({
    keys: async () => [...entries.keys()],
    match: async (r) => entries.get(r),
    put: async (r, v) => entries.set(r, v),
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
  stores.set("sculptex-v1", make(new Map()));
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
  assert.deepEqual(deleted, ["fitness-2027-v69"]);
  assert.equal(
    await stores.get("fitness-static-images-v24185").match(img),
    "image",
  );
  assert.equal(
    await stores.get("fitness-static-images-v24185").match(js),
    undefined,
  );
  assert(stores.has("sculptex-v1"));
});

test("V71 : un échec de copie conserve aussi le cache historique", async () => {
  const handlers = {},
    deleted = [];
  const img = { url: "https://example.test/Fitness/miniatures/a.jpg" };
  const old = { keys: async () => [img], match: async () => "image" };
  const target = {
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
  assert(fs.readFileSync("app.js", "utf8").includes("sw.js?v=2027-v79"));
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
          ? '<script src="./app.js?v=2027-v79"></script>'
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
    assert(cache.has("https://example.test/Fitness/app.js?v=2027-v79"));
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

test("objectif hebdomadaire : cinq jours en 2026 et six à partir du lundi 2027", () => {
  const objective = (anchor, days, today) =>
    FitnessInsights.weeklyObjective(days, FitnessInsights.ranges("week", anchor), today);
  const oldDays = ["2026-12-28", "2026-12-29", "2026-12-30", "2026-12-31", "2027-01-01"];
  const newDays = ["2027-01-04", "2027-01-05", "2027-01-06", "2027-01-07", "2027-01-08"];
  assert.equal(objective("2027-01-01", [...oldDays, oldDays[4]], "2027-01-03").percent, 100);
  assert.equal(objective("2027-01-04", newDays, "2027-01-10").percent, 83);
  const partial = objective("2027-01-04", newDays, "2027-01-06");
  assert.equal(partial.percent, 100);
  assert.deepEqual(Array.from(partial.weeks, (w) => [w.goal,w.target,w.achieved]), [[6,3,3]]);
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
  assert.equal(FitnessInsights.weeklyObjective(days,bounds,"2027-01-10").percent,55);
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
    U.startTransition(h, h.exercises.length - 1, 2000);
    assert.equal(U.pending(h), null, code);
  }
  assert.deepEqual(distribution, {90:26,120:34});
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

test("Analyse : comparaisons par prescription, record réel et stagnation après quatre observations", () => {
  const draft = E.createDraft("G1A").exercises[0];
  const row = (n, kg, r) => ({ ...draft, exerciseId:draft.id, finishedAt:n, programId:"2027",
    sessionId:String(n), sets:draft.sets.map(() => ({reps:r,load:kg})) });
  const rows = [row(1,30,8),row(2,30,9),row(3,30,9),row(4,30,9),row(5,30,9),row(6,32,8)];
  const results = FitnessUsage.analysisRows(rows);
  assert.deepEqual(results[0].badges,[]);
  assert.deepEqual(results[1].badges,["Record personnel","Progression en répétitions"]);
  assert.equal(results[3].trend,"Stabilité");
  assert.equal(results[4].trend,"Stagnation");
  assert.deepEqual(results[5].badges,["Nouveau palier de charge","Record personnel"]);
  const other = { ...row(7,30,9), target:"5–8" };
  assert.equal(FitnessUsage.analysisRows([...rows,other]).at(-1).trend,"Calibration");
});
