const RELEASE = 94;
const CACHE = "fitness-2027-v" + RELEASE + "-final";
const IMAGE_CACHE = "fitness-static-images-v24185";
const CORE = [
  "./index.html",
  "./manifest.webmanifest?v=24240",
  "./icon-192-v241.png",
  "./fitness-restauration.css?v=94",
  "./app.css?v=gold-reference-v8-clean",
  "./data.js?v=ath-a-sled-2",
  "./thumbnail-map.js?v=94",
  "./program-2027.js?v=94",
  "./engine-2027.js?v=94",
  "./session-2027.js?v=94",
  "./progression-2027.js?v=94",
  "./bridge-2027.js?v=94",
  "./attendance-2027.js?v=94",
  "./athletic-2027.js?v=94",
  "./cardio-session-2027.js?v=94",
  "./cycle.js?v=94",
  "./fitness-usage.js?v=94",
  "./fitness-adaptive.js",
  "./fitness-equipment.js?v=94",
  "./fitness-load-ocr.js",
  "./fitness-movement.js?v=94",
  "./fitness-muscles.js?v=94",
  "./fitness-muscle-view.js?v=94",
  "./fitness-recommendations.js?v=94",
  "./fitness-cross.js",
  "./fitness-strategy.js",
  "./fitness-audit.js",
  "./storage.js?v=94",
  "./sync.js?v=94",
  "./references-2027.js?v=94",
  "./fitness-insights.js?v=94",
  "./fitness.js?v=94",
  "./app.js?v=2027-v94",
];
const OPTIONAL_IMAGES = [
  "./miniatures/FM1/08_crunch_poulie_haute_a_genoux.jpg.webp",
  "./assets/guide/G1B-01.jpg",
  "./assets/guide/G1B-06.jpg",
  "./assets/guide/G1B-05.jpg",
  "./assets/guide/G1B-03.jpg",
  "./assets/guide/G1B-04.jpg",
  "./assets/guide/G1B-07.jpg",
  "./assets/guide/FM2-01.jpg",
  "./assets/guide/FM2-05.jpg",
  "./miniatures/G1A/05_curl_biceps_barre_EZ_debout_v24251.png.webp",
  "./miniatures/G1A/05_curl_biceps_barre_EZ_debout_vertical_v24253.png.webp",
  "./assets/card-g1-maquette-finale-v24254.png",
  "./assets/card-g2-maquette-finale-v24254.png",
  "./assets/card-g3-portrait-valide-v24255.png",
  "./assets/card-g1-v22.jpg",
  "./assets/card-g1-v22.png",
  "./assets/card-g2-v22.jpg",
  "./assets/card-g2-v22.png",
  "./assets/hero-today-v20.jpg",
  "./assets/hero-progress-v20.jpg",
  "./assets/hero-history-v20.jpg",
  "./assets/today-waiting-v20.jpg",
  "./assets/guide/mensurations.jpg",
  "./miniatures/FM4/01_developpe_incline_halteres.jpg.webp",
  "./assets/hero-program-v2412.jpg",
  "./assets/hero-program-official.jpg",
  "./assets/hero-today-official.jpg",
  "./assets/hero-progress-official.jpg",
  "./assets/hero-history-official.jpg",
  "./assets/today-waiting-gym-official.jpg",
  "./assets/card-g1-official.jpg",
  "./assets/card-g2-official.jpg",
  "./assets/card-g3-official.jpg",
  "./assets/card-ath-official.jpg",
  "./assets/card-fm-official.jpg",
];

const scope = new URL(self.registration.scope);
const THUMBNAIL_ORIGINALS = new Set(["miniatures/FM1/01_developpe_incline_smith_machine.jpg", "miniatures/FM1/01_developpe_incline_smith_machine.png", "miniatures/FM1/02_ecarte_poulie_basse_vers_haut_debout.jpg", "miniatures/FM1/02_ecarte_poulie_basse_vers_haut_debout.png", "miniatures/FM1/03_developpe_epaules_assis_halteres.jpg", "miniatures/FM1/03_developpe_epaules_assis_halteres.png", "miniatures/FM1/04_elevations_laterales_halteres.jpg", "miniatures/FM1/04_elevations_laterales_halteres.png", "miniatures/FM1/05_rowing_barre_EZ.jpg", "miniatures/FM1/05_rowing_barre_EZ.png", "miniatures/FM1/06_biceps_black_jack_poulie_basse_barre_droite.jpg", "miniatures/FM1/06_biceps_black_jack_poulie_basse_barre_droite.png", "miniatures/FM1/07_magic_triceps_barre_EZ.jpg", "miniatures/FM1/07_magic_triceps_barre_EZ.png", "miniatures/FM1/08_crunch_poulie_haute_a_genoux.jpg", "miniatures/FM1/08_crunch_poulie_haute_a_genoux.png", "miniatures/FM1/09_releve_genoux_suspendu.jpg", "miniatures/FM1/09_releve_genoux_suspendu.png", "miniatures/FM1/10_wood_chop_poulie.jpg", "miniatures/FM1/10_wood_chop_poulie.png", "miniatures/FM2/01_rowing_poitrine_appuyee_banc_incline_halteres.jpg", "miniatures/FM2/01_rowing_poitrine_appuyee_banc_incline_halteres.png", "miniatures/FM2/02_tirage_vertical_prise_neutre.jpg", "miniatures/FM2/02_tirage_vertical_prise_neutre.png", "miniatures/FM2/03_tractions.jpg", "miniatures/FM2/03_tractions.png", "miniatures/FM2/04_curl_biceps_pupitre_barre_EZ.jpg", "miniatures/FM2/04_curl_biceps_pupitre_barre_EZ.png", "miniatures/FM2/05_spider_curl_halteres_banc_incline.jpg", "miniatures/FM2/05_spider_curl_halteres_banc_incline.png", "miniatures/FM2/06_extension_magic_triceps_halteres.jpg", "miniatures/FM2/06_extension_magic_triceps_halteres.png", "miniatures/FM2/07_extension_triceps_au_dessus_tete_corde.jpg", "miniatures/FM2/07_extension_triceps_au_dessus_tete_corde.png", "miniatures/FM2/08_elevation_laterale_unilaterale_poulie_derriere_corps.jpg", "miniatures/FM2/08_elevation_laterale_unilaterale_poulie_derriere_corps.png", "miniatures/FM2/09_pec_deck_butterfly.jpg", "miniatures/FM2/09_pec_deck_butterfly.png", "miniatures/FM2/10_circuit_abdos_intensif_8_min.jpg", "miniatures/FM2/10_circuit_abdos_intensif_8_min.png", "miniatures/FM3/01_leg_press_horizontale.jpg", "miniatures/FM3/01_leg_press_horizontale.png", "miniatures/FM3/02_leg_curl_assis.jpg", "miniatures/FM3/02_leg_curl_assis.png", "miniatures/FM3/03_fentes_bulgares_halteres.jpg", "miniatures/FM3/03_fentes_bulgares_halteres.png", "miniatures/FM3/04_mollets_debout_smith_machine.jpg", "miniatures/FM3/04_mollets_debout_smith_machine.png", "miniatures/FM3/05_leg_extension.jpg", "miniatures/FM3/05_leg_extension.png", "miniatures/FM3/06_developpe_militaire.jpg", "miniatures/FM3/06_developpe_militaire.png", "miniatures/FM3/07_elevation_laterale_unilaterale_poulie_basse_devant_corps.jpg", "miniatures/FM3/07_elevation_laterale_unilaterale_poulie_basse_devant_corps.png", "miniatures/FM3/08_extension_lombaire_banc_poids_poitrine.jpg", "miniatures/FM3/08_extension_lombaire_banc_poids_poitrine.png", "miniatures/FM3/09_extension_triceps_unilaterale_poulie.jpg", "miniatures/FM3/09_extension_triceps_unilaterale_poulie.png", "miniatures/FM3/10_pallof_press.jpg", "miniatures/FM3/10_pallof_press.png", "miniatures/FM4/01_developpe_incline_halteres.jpg", "miniatures/FM4/01_developpe_incline_halteres.png", "miniatures/FM4/02_ecarte_incline_poulie_basse.jpg", "miniatures/FM4/02_ecarte_incline_poulie_basse.png", "miniatures/FM4/03_elevation_laterale_unilaterale_poulie_derriere_corps.jpg", "miniatures/FM4/03_elevation_laterale_unilaterale_poulie_derriere_corps.png", "miniatures/FM4/04_oiseau_halteres_poitrine_appuyee_banc_incline.jpg", "miniatures/FM4/04_oiseau_halteres_poitrine_appuyee_banc_incline.png", "miniatures/FM4/05_curl_biceps_poulie_basse_V.jpg", "miniatures/FM4/05_curl_biceps_poulie_basse_V.png", "miniatures/FM4/06_extension_triceps_corde.jpg", "miniatures/FM4/06_extension_triceps_corde.png", "miniatures/FM4/07_tirage_vertical_prise_neutre.jpg", "miniatures/FM4/07_tirage_vertical_prise_neutre.png", "miniatures/FM4/08_adduction_hanche_machine.jpg", "miniatures/FM4/08_adduction_hanche_machine.png", "miniatures/FM4/09_abduction_hanche_machine.jpg", "miniatures/FM4/09_abduction_hanche_machine.png", "miniatures/FM4/10_face_pull_corde_poulie_haute.jpg", "miniatures/FM4/10_face_pull_corde_poulie_haute.png", "miniatures/G1A/01_developpe_couche_machine_convergente.jpg", "miniatures/G1A/01_developpe_couche_machine_convergente.png", "miniatures/G1A/02_ecarte_unilateral_poulie_basse.jpg", "miniatures/G1A/02_ecarte_unilateral_poulie_basse.png", "miniatures/G1A/03_pec_deck_butterfly.jpg", "miniatures/G1A/03_pec_deck_butterfly.png", "miniatures/G1A/04_dips_lestes.jpg", "miniatures/G1A/04_dips_lestes.png", "miniatures/G1A/05_curl_biceps_barre_EZ_debout_v24251.png", "miniatures/G1A/05_curl_biceps_barre_EZ_debout_vertical_v24253.png", "miniatures/G1A/05_curl_biceps_barre_EZ_pupitre.jpg", "miniatures/G1A/05_curl_biceps_barre_EZ_pupitre.png", "miniatures/G1A/06_curl_biceps_halteres.jpg", "miniatures/G1A/06_curl_biceps_halteres.png", "miniatures/G1A/07_curl_unilateral_pupitre_vertical.jpg", "miniatures/G1A/07_curl_unilateral_pupitre_vertical.png", "miniatures/G1A/08_crunch_abdominal.jpg", "miniatures/G1A/08_crunch_abdominal.png", "miniatures/G1A/09_abdominaux.jpg", "miniatures/G1A/09_abdominaux.png", "miniatures/G1B/01_ecarte_a_la_poulie_basse_assis_sur_banc.jpg", "miniatures/G1B/01_ecarte_a_la_poulie_basse_assis_sur_banc.png", "miniatures/G1B/02_developpe_couche_avec_halteres.jpg", "miniatures/G1B/02_developpe_couche_avec_halteres.png", "miniatures/G1B/03_ecarte_couche_avec_halteres.jpg", "miniatures/G1B/03_ecarte_couche_avec_halteres.png", "miniatures/G1B/04_pec_deck_butterfly.jpg", "miniatures/G1B/04_pec_deck_butterfly.png", "miniatures/G1B/05_spider_curl_barre_EZ.jpg", "miniatures/G1B/05_spider_curl_barre_EZ.png", "miniatures/G1B/06_curl_marteau_avec_halteres.jpg", "miniatures/G1B/06_curl_marteau_avec_halteres.png", "miniatures/G1B/07_curl_biceps_poulie_basse_V.jpg", "miniatures/G1B/07_curl_biceps_poulie_basse_V.png", "miniatures/G1B/08_circuit_abdos_8min.jpg", "miniatures/G1B/08_circuit_abdos_8min.png", "miniatures/G1C/01_developpe_incline_halteres.jpg", "miniatures/G1C/01_developpe_incline_halteres.png", "miniatures/G1C/02_ecarte_incline_halteres.jpg", "miniatures/G1C/02_ecarte_incline_halteres.png", "miniatures/G1C/03_ecarte_unilateral_poulie_basse.jpg", "miniatures/G1C/03_ecarte_unilateral_poulie_basse.png", "miniatures/G1C/04_chest_press.jpg", "miniatures/G1C/04_chest_press.png", "miniatures/G1C/05_curl_incline_halteres.jpg", "miniatures/G1C/05_curl_incline_halteres.png", "miniatures/G1C/06_curl_biceps_barre_EZ_prise_pronation.jpg", "miniatures/G1C/06_curl_biceps_barre_EZ_prise_pronation.png", "miniatures/G1C/07_curl_biceps_machine.jpg", "miniatures/G1C/07_curl_biceps_machine.png", "miniatures/G1C/08_gainage.jpg", "miniatures/G1C/08_gainage.png", "miniatures/G2A/01_tirage_horizontal_poulie_double_poignee.jpg", "miniatures/G2A/01_tirage_horizontal_poulie_double_poignee.png", "miniatures/G2A/02_tirage_bras_tendus_poulie_haute_barre.jpg", "miniatures/G2A/02_tirage_bras_tendus_poulie_haute_barre.png", "miniatures/G2A/03_rowing_unilateral_haltere.jpg", "miniatures/G2A/03_rowing_unilateral_haltere.png", "miniatures/G2A/04_tirage_vertical_prise_serree_V.jpg", "miniatures/G2A/04_tirage_vertical_prise_serree_V_v24187.jpg", "miniatures/G2A/05_extension_triceps_corde.jpg", "miniatures/G2A/05_extension_triceps_corde.png", "miniatures/G2A/06_barre_au_front_front_extension.jpg", "miniatures/G2A/06_barre_au_front_front_extension.png", "miniatures/G2A/07_dips_sur_banc.jpg", "miniatures/G2A/07_dips_sur_banc.png", "miniatures/G2A/08_releve_de_jambes.jpg", "miniatures/G2A/08_releve_de_jambes.png", "miniatures/G2A/09_flexions_laterales_du_buste.jpg", "miniatures/G2A/09_flexions_laterales_du_buste.png", "miniatures/G2B/01_tirage_vertical_prise_neutre_barre.jpg", "miniatures/G2B/01_tirage_vertical_prise_neutre_barre.png", "miniatures/G2B/02_tirage_horizontal_prise_large.jpg", "miniatures/G2B/02_tirage_horizontal_prise_large.png", "miniatures/G2B/03_rowing_assis_machine_seated_row.jpg", "miniatures/G2B/03_rowing_assis_machine_seated_row.png", "miniatures/G2B/04_tirage_vertical_prise_serree_V.jpg", "miniatures/G2B/04_tirage_vertical_prise_serree_V.png", "miniatures/G2B/05_extension_triceps_corde.jpg", "miniatures/G2B/05_extension_triceps_corde.png", "miniatures/G2B/06_extension_triceps_au_dessus_tete_haltere.jpg", "miniatures/G2B/06_extension_triceps_au_dessus_tete_haltere.png", "miniatures/G2B/07_extension_triceps_couche_halteres.jpg", "miniatures/G2B/07_extension_triceps_couche_halteres.png", "miniatures/G2B/08_crunch_leste_banc_decline_10kg.jpg", "miniatures/G2B/08_crunch_leste_banc_decline_10kg.png", "miniatures/G2B/09_flexion_laterale_lestee_banc_decline_kettlebell.jpg", "miniatures/G2B/09_flexion_laterale_lestee_banc_decline_kettlebell.png", "miniatures/G2C/01_souleve_de_terre_barre.jpg", "miniatures/G2C/01_souleve_de_terre_barre.png", "miniatures/G2C/02_rowing_barre.jpg", "miniatures/G2C/02_rowing_barre.png", "miniatures/G2C/03_lat_pulldown.jpg", "miniatures/G2C/03_lat_pulldown.png", "miniatures/G2C/04_rowing_poulie_basse_prise_large_haut_torse.jpg", "miniatures/G2C/04_rowing_poulie_basse_prise_large_haut_torse.png", "miniatures/G2C/05_extension_triceps_poulie_arriere.jpg", "miniatures/G2C/05_extension_triceps_poulie_arriere.png", "miniatures/G2C/06_extension_triceps_poulie_haute_prise_inversee.jpg", "miniatures/G2C/06_extension_triceps_poulie_haute_prise_inversee.png", "miniatures/G2C/07_dips_assis_machine.jpg", "miniatures/G2C/07_dips_assis_machine.png", "miniatures/G2C/08_circuit_abdos_8_min.jpg", "miniatures/G2C/08_circuit_abdos_8_min.png", "miniatures/G3A/01_developpe_epaules_assis_halteres.jpg", "miniatures/G3A/01_developpe_epaules_assis_halteres.png", "miniatures/G3A/02_tirage_menton_barre_EZ.jpg", "miniatures/G3A/02_tirage_menton_barre_EZ.png", "miniatures/G3A/03_elevation_laterale_unilaterale_poulie_basse.jpg", "miniatures/G3A/03_elevation_laterale_unilaterale_poulie_basse.png", "miniatures/G3A/04_elevations_laterales_halteres.jpg", "miniatures/G3A/04_elevations_laterales_halteres.png", "miniatures/G3A/05_hack_squat.jpg", "miniatures/G3A/05_hack_squat.png", "miniatures/G3A/06_leg_extension.jpg", "miniatures/G3A/06_leg_extension.png", "miniatures/G3A/07_leg_curl_allonge.jpg", "miniatures/G3A/07_leg_curl_allonge.png", "miniatures/G3A/08_mollets_debout_machine.jpg", "miniatures/G3A/08_mollets_debout_machine.png", "miniatures/G3A/09_circuit_abdos_complet_8min.jpg", "miniatures/G3A/09_circuit_abdos_complet_8min.png", "miniatures/G3B/01_developpe_militaire_barre.jpg", "miniatures/G3B/01_developpe_militaire_barre.png", "miniatures/G3B/02_oiseau_machine_reverse_pec_deck.jpg", "miniatures/G3B/02_oiseau_machine_reverse_pec_deck.png", "miniatures/G3B/03_elevations_frontales_sur_banc.jpg", "miniatures/G3B/03_elevations_frontales_sur_banc.png", "miniatures/G3B/04_squat_libre.jpg", "miniatures/G3B/04_squat_libre.png", "miniatures/G3B/05_leg_press.jpg", "miniatures/G3B/05_leg_press.png", "miniatures/G3B/06_mollets_assis_machine.jpg", "miniatures/G3B/06_mollets_assis_machine.png", "miniatures/G3B/07_releve_de_jambes.jpg", "miniatures/G3B/07_releve_de_jambes.png", "miniatures/G3B/08_exercice_8.jpg", "miniatures/G3B/08_exercice_8.png", "miniatures/G3B/09_exercice_9.jpg", "miniatures/G3B/09_exercice_9.png", "miniatures/G3C/01_developpe_militaire_debout_barre.jpg", "miniatures/G3C/01_developpe_militaire_debout_barre.png", "miniatures/G3C/02_oiseau_poulie.jpg", "miniatures/G3C/02_oiseau_poulie.png", "miniatures/G3C/03_elevation_Y_poulie_basse.jpg", "miniatures/G3C/03_elevation_Y_poulie_basse.png", "miniatures/G3C/03_elevations_laterales_assis_halteres.png", "miniatures/G3C/04_elevation_laterale_couchee_banc_incline_haltere.jpg", "miniatures/G3C/04_elevation_laterale_couchee_banc_incline_haltere.png", "miniatures/G3C/05_goblet_squat.jpg", "miniatures/G3C/05_goblet_squat.png", "miniatures/G3C/06_fentes_marchees.jpg", "miniatures/G3C/06_fentes_marchees.png", "miniatures/G3C/07_mollets_assis_machine.jpg", "miniatures/G3C/07_mollets_assis_machine.png", "miniatures/G3C/08_chaise_romaine.jpg", "miniatures/G3C/08_chaise_romaine.png", "miniatures/G3C/09_flexion_laterale_lestee_banc_decline_kettlebell.jpg", "miniatures/G3C/09_flexion_laterale_lestee_banc_decline_kettlebell.png", "miniatures/G3C/G3C_EX03_Elevations_laterales_assis_halteres.png"].map(p=>new URL(p,scope).pathname));
const OCR_CACHE = "fitness-local-ocr-v1";
const OCR_ASSETS = new Set([
  "vendor/ocr/tesseract.min.js", "vendor/ocr/worker.min.js",
  "vendor/ocr/lang/eng.traineddata.gz",
  ...["tesseract-core","tesseract-core-lstm","tesseract-core-simd","tesseract-core-simd-lstm"]
    .flatMap(name=>[".js",".wasm",".wasm.js"].map(ext=>"vendor/ocr/core/"+name+ext))
].map(path=>new URL(path,scope).href));
const allowedCore = new Set(CORE.map((path) => new URL(path, scope).href));

function inScope(url) {
  return url.origin === scope.origin && url.pathname.startsWith(scope.pathname);
}
function fitnessImage(url) {
  if (!inScope(url)) return false;
  const path = url.pathname.slice(scope.pathname.length);
  return (
    /^(?:(?:miniatures|assets)\/.*|icon-(?:192|512)-v241\.png)$/i.test(
      path,
    ) && /\.(?:png|jpe?g|webp|gif|svg|avif)$/i.test(path)
  );
}
function olderRelease(key) {
  const match = /^fitness-2027-v(\d+)$/.exec(key);
  return match
    ? Number(match[1]) <= RELEASE
    : /^fitness-v24-(?:18|19|20|21|22|23|24|25)-/.test(key);
}
function validResponse(url, response) {
  const type = response.headers.get("Content-Type") || "";
  if (!response.ok || response.status === 206 || response.redirected)
    return false;
  if (fitnessImage(url)) return type.startsWith("image/");
  if (url.pathname.endsWith(".js")) return /(?:java|ecma)script/i.test(type);
  if (url.pathname.endsWith(".css")) return type.startsWith("text/css");
  if (url.pathname.endsWith(".webmanifest")) return /json/i.test(type);
  return type.startsWith("text/html");
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      // Check the whole shell before marking the worker ready, including servers
      // that return an HTML error page with HTTP 200 for a missing script.
      const entries = await Promise.all(
        CORE.map(async (path) => {
          const url = new URL(path, scope);
          const response = await fetch(url.href, {
            cache: "reload",
            redirect: "error",
          });
          if (!validResponse(url, response))
            throw Error("Ressource invalide " + path);
          // Drain each response before awaiting the other downloads. Delaying
          // body reads can exhaust the origin’s HTTP connection slots.
          const body = await response.arrayBuffer();
          if (
            path === "./index.html" &&
            !new TextDecoder()
              .decode(body)
              .includes('src="./app.js?v=2027-v' + RELEASE + '"')
          )
            throw Error("Version de page incompatible");
          return [
            url.href,
            new Response(body, {
              headers: { "Content-Type": response.headers.get("Content-Type") },
              status: response.status,
            }),
          ];
        }),
      );
      const cache = await caches.open(CACHE);
      for (const [url, response] of entries) await cache.put(url, response);
      const images = await caches.open(IMAGE_CACHE);
      await Promise.allSettled(
        OPTIONAL_IMAGES.map(async (path) => {
          const url = new URL(path, scope);
          if (await images.match(url.href)) return;
          const response = await fetch(url.href, {
            cache: "reload",
            redirect: "error",
          });
          if (validResponse(url, response))
            await images.put(url.href, response);
        }),
      );
      await self.skipWaiting();
    })(),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const images = await caches.open(IMAGE_CACHE);
      // Remove only obsolete static illustration entries; never user data or thumbnails.
      try {
        for (const request of await images.keys()) {
          const url=new URL(request.url);
          if(inScope(url)&&url.pathname.slice(scope.pathname.length).startsWith("fiches/")) {
            try { await images.delete(request); } catch { /* Optional cleanup; keep activation available. */ }
          }
        }
      } catch { /* Cache enumeration failure must not block a working release. */ }
      for (const key of (await caches.keys()).filter(olderRelease)) {
        const old = await caches.open(key);
        let preserved = true;
        for (const request of await old.keys()) {
          const url = new URL(request.url);
          if (!inScope(url)) {
            preserved = false;
            continue;
          }
          if (!fitnessImage(url)) continue;
          try {
            if (await images.match(request)) continue;
            const response = await old.match(request);
            if (!response) {
              preserved = false;
              continue;
            }
            await images.put(request, response);
          } catch {
            preserved = false;
          }
        }
        if (preserved) await caches.delete(key);
      }
      await self.clients.claim();
    })(),
  );
});

async function readImage(request, url, persist) {
  const images = await caches.open(IMAGE_CACHE);
  const recent =
    (await images.match(request)) ||
    (await (await caches.open(CACHE)).match(request));
  if (recent) return recent;
  for (const key of (await caches.keys()).filter(olderRelease)) {
    const hit = await (await caches.open(key)).match(request);
    if (hit) return hit;
  }
  const response = await fetch(request);
  if (validResponse(url, response))
    persist(images.put(request, response.clone()).catch(() => {}));
  return response;
}
// A previously cached original remains usable offline until its replacement
// has been successfully cached. Only thumbnail entries are removed.
function thumbnailPair(url){
  if(!inScope(url))return null;
  const oldPath=url.pathname.endsWith(".webp")?url.pathname.slice(0,-5):url.pathname;
  if(!THUMBNAIL_ORIGINALS.has(oldPath))return null;
  const old=new URL(url.href);old.pathname=oldPath;old.search="";old.hash="";
  const next=new URL(old.href);next.pathname=oldPath+".webp";
  return {old:old.href,next:next.href};
}
async function readOptimizedThumbnail(url,persist){
  const pair=thumbnailPair(url);
  const images=await caches.open(IMAGE_CACHE);
  const hit=await images.match(pair.next);
  if(hit){
    if(typeof images.delete==="function")persist(images.delete(pair.old).catch(()=>{}));
    return hit;
  }
  let response,error;
  try{
    response=await fetch(pair.next);
    if(validResponse(new URL(pair.next),response)&&(response.headers.get("Content-Type")||"").split(";")[0].trim().toLowerCase()==="image/webp"){
      const copy=response.clone();
      persist((async()=>{
        await images.put(pair.next,copy);
        if(typeof images.delete==="function")await images.delete(pair.old);
      })().catch(()=>{}));
      return response;
    }
  }catch(e){error=e;}
  const old=await images.match(pair.old);
  if(old)return old;
  for(const key of (await caches.keys()).filter(olderRelease)){
    const fallback=await (await caches.open(key)).match(pair.old);
    if(fallback)return fallback;
  }
  if(response)return response;
  throw error||Error("Miniature indisponible");
}
async function readOcrAsset(request, url, persist) {
  const cache=await caches.open(OCR_CACHE);
  const hit=await cache.match(request);
  if(hit)return hit;
  const response=await fetch(request,{redirect:"error"});
  const type=response.headers.get("Content-Type")||"";
  const valid=response.ok&&!response.redirected&&response.status!==206&&
    (url.pathname.endsWith(".js")?/(?:java|ecma)script/i.test(type):
      /^(?:application\/(?:wasm|octet-stream|gzip|x-gzip)|binary\/octet-stream)/i.test(type));
  if(valid)persist(cache.put(request,response.clone()).catch(()=>{}));
  return response;
}
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (!inScope(url)) return;
  const appNavigation =
    request.mode === "navigate" &&
    (url.pathname === scope.pathname ||
      url.pathname === scope.pathname + "index.html");
  if (appNavigation || allowedCore.has(url.href)) {
    const key = appNavigation ? new URL("index.html", scope).href : request;
    event.respondWith(
      caches
        .open(CACHE)
        .then(async (cache) => (await cache.match(key)) || fetch(request)),
    );
  } else if (OCR_ASSETS.has(url.href)) {
    let write=Promise.resolve();
    const response=readOcrAsset(request,url,task=>{write=task;});
    event.respondWith(response);
    if(event.waitUntil)event.waitUntil(response.then(()=>write).catch(()=>{}));
  } else if (fitnessImage(url)) {
    // Keep the worker alive until the cache write completes.
    let write = Promise.resolve();
    const response = (thumbnailPair(url)?readOptimizedThumbnail(url,task=>{write=task;}):readImage(request, url, (task) => {
      write = task;
    }));
    event.respondWith(response);
    if (event.waitUntil)
      event.waitUntil(response.then(() => write).catch(() => {}));
  }
});
