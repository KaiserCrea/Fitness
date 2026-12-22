"""Recette de la saisie et des données, avec horloge et profils Chromium isolés."""
from argparse import ArgumentParser
from pathlib import Path
import json
from playwright.sync_api import expect, sync_playwright
from recette import (FITNESS, download_json, f_action, f_field, f_tab, go_day, open_sets,
                     ready, record_sets, serve, snapshot, start_page)
from restauration import capture
from updates import update


def wait_editor(page, index):
    editor = page.locator(f'dialog[data-workout-editor="{index}"][open]')
    editor.wait_for()
    return editor


def exact(page, field):
    return page.locator(f'[data-field="{field}"]').input_value()


def workout(page, code="G1A"):
    f_tab(page, "today")
    f_action(page, "detail:" + code)
    f_action(page, "begin:" + code)
    page.locator('[data-do="finish"]').wait_for()


def assert_width(page):
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert page.locator(".bottom-nav").is_visible()


def live(browser, candidate, published, sculptex, directory):
    errors = []
    with serve(candidate, sculptex) as (origin, versions, _), browser.new_context(
        viewport={"width":390,"height":844}, is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
    ) as context:
        page = start_page(context, "Fitness", origin, day="2026-12-21", errors=errors)
        ready(page, "Fitness")
        f_action(page, "start")
        f_action(page, "detail:G1A")
        page.locator('[data-do="begin:G1A"]').click()
        sleep = page.locator('dialog[data-overlay="sleep"]')
        assert exact(page, "sleepMinutes") == ""
        assert exact(page, "sleepQuality") == ""
        assert not snapshot(page).get("sleep")
        sleep.locator('[data-field="sleepMinutes"]').select_option("420")
        f_action(page, "sleepStep:30")
        assert exact(page, "sleepMinutes") == "450"
        assert sleep.locator('[data-field="sleepMinutes"] option:checked').inner_text() == "7 h 30"
        sleep.locator('[data-field="sleepQuality"]').select_option("Bonne")
        capture(page, directory, "candidate", "sommeil-390")
        f_action(page, "saveSleep")
        page.locator('[data-do="finish"]').wait_for()
        assert snapshot(page)["sleep"] == {"2026-12-21":{"minutes":450,"quality":"Bonne"}}
        assert snapshot(page)["checks"][0]["recovery"] == {"sleep_h":7.5}
        assert page.locator('[data-field="fatigue_1_5"]').count() == 0

        card = page.locator('[data-workout-card="0"]')
        card.locator('.chev').click()
        f_field(page, "sheetStep", "2")
        f_action(page, "saveSheet")
        page.locator('dialog[data-overlay="sheet"]').wait_for(state="hidden")

        # A series field survives Escape, the independent image, navigation and reload.
        open_sets(page)
        editor = wait_editor(page, 0)
        f_field(page, "load:0", "30")
        f_field(page, "rep:0:0", 11)
        page.keyboard.press("Escape")
        editor.wait_for(state="hidden")
        card.locator('[data-do="thumbnail"]').click()
        page.locator('dialog[data-overlay="thumbnail"] img').evaluate("image=>image.decode()")
        f_action(page, "close")
        card.locator('.chev').click()
        page.locator("dialog .fiche-visual img").evaluate("image=>image.decode()")
        f_action(page, "close")
        f_tab(page, "history")
        f_tab(page, "today")
        page.reload(wait_until="domcontentloaded")
        open_sets(page)
        assert exact(page, "rep:0:0") == "11" and exact(page, "load:0") == "30"
        assert not editor.locator("#editor-timer").count()
        f_action(page, "closeExercise")
        open_sets(page)
        assert exact(page, "rep:0:0") == ""
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            assert_width(page)
            assert editor.locator('[data-field^="load:"]').count() == 1
            capture(page, directory, "candidate", f"saisie-{width}")

        record_sets(page, [12]*4, 30)
        panel = page.locator("#exercise-transition")
        panel.wait_for()
        first = snapshot(page)["draft"]["transitions"][0]
        assert first["seconds"] in (90,120) and first["completedAt"] is None
        assert panel.locator("button").is_disabled()
        f_action(page, "exercise:3")
        panel.wait_for()
        redirected = snapshot(page)["draft"]["transitions"][0]
        assert redirected["to"] == 3 and redirected["startedAt"] == first["startedAt"]

        f_tab(page, "program")
        f_tab(page, "today")
        context.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        panel.wait_for()
        target = redirected["startedAt"] + redirected["seconds"]*1000
        page.clock.set_system_time((target - 10000) / 1000)
        page.clock.run_for(250)
        assert panel.locator("button").is_disabled()
        capture(page, directory, "candidate", "transition-decompte")
        page.clock.set_system_time((target + 195000) / 1000)
        page.clock.run_for(250)
        assert panel.locator("button").is_enabled()
        capture(page, directory, "candidate", "transition-attente")
        f_action(page, "resumeTransition")
        wait_editor(page, 3)
        closed = snapshot(page)["draft"]["transitions"]
        assert len(closed) == 1 and 195000 <= closed[0]["completedAt"] - target <= 201000
        f_action(page, "closeExercise")
        f_action(page, "editTimes:start")
        f_field(page, "time:start", "12h20")
        f_field(page, "time:end", "12h00")
        f_action(page, "saveTimes")
        page.get_by_text("Horaires incompatibles", exact=False).wait_for()
        f_field(page, "time:start", "11h00")
        f_field(page, "time:end", "12h20")
        f_action(page, "saveTimes")
        page.locator('dialog[data-overlay="times"]').wait_for(state="hidden")
        expect(page.locator('[data-duration="total"]')).to_have_text("1 h 20")
        record_sets(page, [12]*4, 30)
        assert snapshot(page)["draft"]["transitions"] == closed
        f_action(page, "finish")
        page.locator('[data-tab="history"].on').wait_for()
        saved = snapshot(page)["logs"][0]
        assert saved["durations"]["total"] == 80*60000
        assert saved["durations"]["waiting"] == closed[0]["completedAt"] - target
        assert saved["durations"]["effective"] == saved["durations"]["total"] - saved["durations"]["waiting"]
        f_tab(page, "today")
        page.get_by_role("heading",name="Séance terminée").wait_for()
        page.reload(wait_until="domcontentloaded")
        page.get_by_role("heading",name="Séance terminée").wait_for()
        assert not page.locator('[data-do="begin:G1A"]').count()
        f_action(page, "viewRecord:" + saved["sessionId"])
        page.get_by_text("Attente supplémentaire",exact=True).wait_for()
        assert page.locator(".saved-durations .metric b").first.inner_text() == "1 h 20"
        assert snapshot(page)["logs"] == [saved]
        context.set_offline(False)

        # A second same-day session can amend the existing night without creating a row.
        workout(page, "G2A")
        f_action(page, "cancel")
        f_tab(page, "progress")
        f_action(page, "insight:pview:analysis")
        f_action(page, "check")
        assert exact(page, "sleepMinutes") == "450"
        page.locator('dialog [data-field="sleepQuality"]').select_option("Excellente")
        f_action(page, "saveSleep")
        page.locator('dialog[data-overlay="sleep"]').wait_for(state="hidden")
        assert snapshot(page)["sleep"] == {"2026-12-21":{"minutes":450,"quality":"Excellente"}}
        assert len(snapshot(page)["checks"]) == 1

        # A quarter-hour value already stored by the earlier release can be kept as is.
        page.evaluate("""async () => {
          const store = await cycleStore(), state = await store.read();
          state.sleep["2026-12-21"].minutes = 435;
          state.checks[0].recovery.sleep_h = 7.25;
          await store.save(verifyCycle(state));
        }""")
        page.reload(wait_until="domcontentloaded")
        f_tab(page, "progress")
        f_action(page, "insight:pview:analysis")
        f_action(page, "check")
        duration = page.locator('[data-field="sleepMinutes"]')
        assert duration.locator("option:checked").inner_text() == "7 h 15"
        f_action(page, "sleepStep:-30")
        assert duration.locator("option:checked").inner_text() == "7 h"
        duration.select_option("435")
        f_action(page, "sleepStep:30")
        assert duration.locator("option:checked").inner_text() == "7 h 30"
        duration.select_option("435")
        page.locator('dialog [data-field="sleepQuality"]').select_option("Bonne")
        f_action(page, "saveSleep")
        page.locator('dialog[data-overlay="sleep"]').wait_for(state="hidden")
        assert snapshot(page)["sleep"]["2026-12-21"] == {"minutes":435,"quality":"Bonne"}
        assert snapshot(page)["checks"][0]["recovery"]["sleep_h"] == 7.25

        # Begin a new day, use the reference then validate the maximum at 30 kg.
        go_day(page,"2026-12-22")
        workout(page)
        open_sets(page)
        assert exact(page,"load:0") == "30"
        record_sets(page,[12]*4,30)
        f_action(page,"finish")
        page.locator('[data-tab="history"].on').wait_for()
        assert snapshot(page)["logs"][-1]["exercises"][0]["attempt"]["next"]["objective"] == {"load":32,"reps":8}
        go_day(page,"2026-12-23")
        workout(page)
        open_sets(page)
        assert exact(page,"load:0") == "32" and exact(page,"rep:0:0") == "8"
        record_sets(page,[8]*4,32)
        f_action(page,"finish")
        page.locator('[data-tab="history"].on').wait_for()
        f_tab(page,"progress")
        f_action(page,"insight:pview:analysis")
        page.get_by_text("Nouveau palier de charge",exact=True).wait_for()
        keys = page.locator("[data-badge]").evaluate_all("(nodes)=>nodes.map(n=>n.dataset.badge)")
        assert len(keys) >= 3 and len(keys) == len(set(keys))
        page.reload()
        f_tab(page,"progress")
        f_action(page,"insight:pview:analysis")
        page.get_by_text("Nouveau palier de charge",exact=True).wait_for()
        assert page.locator("[data-badge]").evaluate_all("(nodes)=>nodes.map(n=>n.dataset.badge)") == keys
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            assert_width(page)
            capture(page, directory, "candidate", f"analyse-{width}")
            assert page.locator(".analysis-badge svg").count() == len(keys)
            capture(page, directory, "candidate", f"badges-{width}", ".analysis-badges")
            f_action(page,"insight:pview:performance")
            assert_width(page)
            capture(page, directory, "candidate", f"performances-{width}")
            f_action(page,"insight:pview:analysis")
        f_tab(page, "history")
        data = download_json(page, lambda: f_action(page,"export"))
        before = snapshot(page)
        assert data["data"] == before
        with page.expect_navigation(wait_until="domcontentloaded"):
            page.locator("#import").set_input_files({
                "name":"fitness-fictif.json","mimeType":"application/json",
                "buffer":json.dumps(data,ensure_ascii=False).encode()
            })
        assert snapshot(page) == before
        # Downgrade the code, keep the same origin and IndexedDB.
        versions["Fitness"] = published
        update(page)
        page.wait_for_function("""async () => {
          const reg=await navigator.serviceWorker.getRegistration();
          return reg.active.scriptURL.includes('v79') || await caches.has('fitness-2027-v78');
        }""")
        other = start_page(context,"Fitness",origin,day="2026-12-23",errors=errors)
        other.goto(origin+"Fitness/?audit-retour=1",wait_until="domcontentloaded")
        for _ in range(3):
            if other.evaluate("[...document.scripts].some(s=>s.src.includes('fitness.js?v=78'))"): break
            other.reload(wait_until="domcontentloaded")
        assert other.evaluate("[...document.scripts].some(s=>s.src.includes('fitness.js?v=78'))")
        other.locator('[data-tab="history"]').wait_for()
        assert snapshot(other) == before
        assert not errors,errors
    print("OK saisie, sommeil sans doublon, protection du brouillon, relance interdite, durée et transition hors ligne, badges, restauration et retour V78",flush=True)


def visuals(browser, candidate, published, original, sculptex, directory):
    original_code = "ex-developpe-couche-a-la-machine-convergente-a-disques"
    for label, sources in (("original",original),("publie", published),("candidate", candidate)):
        with serve(sources,sculptex) as (origin,_,_), browser.new_context(
            viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
        ) as context:
            page=start_page(context,"Fitness",origin)
            if label == "original":
                page.locator("#install-go").click()
                page.evaluate("""id => {
                  const key='fitness-reconstruit-v2', state=JSON.parse(localStorage.getItem(key));
                  state.params[id]={...state.params[id],series:'3',repetitions:'10',charge:'40'};
                  state.refs[id]='40';
                  localStorage.setItem(key,JSON.stringify(state));
                }""", original_code)
                page.reload()
            else:
                f_action(page,"start")
            for width in (320,390,430):
                page.set_viewport_size({"width":width,"height":844})
                for tab, screen in (("today","accueil"),("program","programme"),("progress","vue-ensemble"),("history","historique")):
                    f_tab(page,tab)
                    assert_width(page)
                    capture(page,directory,label,f"{screen}-{width}")
                f_tab(page,"progress")
                if label == "original":
                    page.locator('[data-prog-view="performance"]').click()
                    page.locator('[data-prog-period="all"]').click()
                else:
                    f_action(page,"insight:pview:performance")
                assert_width(page)
                capture(page,directory,label,f"performances-vides-{width}")
                f_tab(page,"today")
            if label == "original":
                page.locator("#resume-session").click()
            else:
                workout(page)
            for width in (320,390,430):
                page.set_viewport_size({"width":width,"height":844})
                capture(page,directory,label,f"seance-active-{width}")
            if label == "original":
                page.locator(f'.exercise-card:has([data-id="{original_code}"]) [data-status="Échoué"]').click()
                page.locator("#failed-weight").fill("40")
                for i,reps in enumerate((10,10,10)):
                    page.locator(f'[data-set-reps="{i}"]').fill(str(reps))
                assert page.locator("[data-set-reps]").count()==3
            else:
                index = [row["id"] for row in snapshot(page)["draft"]["exercises"]].index(original_code)
                open_sets(page,index)
                f_field(page,f"load:{index}",40)
                for i,reps in enumerate((10,10,10)):
                    f_field(page,f"rep:{index}:{i}",reps)
                assert page.locator("[data-set-reps]").count()==3
            for width in (320,390,430):
                page.set_viewport_size({"width":width,"height":844})
                capture(page,directory,label,f"editeur-equivalent-{width}")
    print("OK écrans d’origine, V78 et candidat, cycles actifs vides et même exercice, 320/390/430 px",flush=True)


if __name__ == "__main__":
    cli = ArgumentParser()
    cli.add_argument("--fitness",type=Path,default=FITNESS)
    for name in ("published","original","sculptex","captures"):
        cli.add_argument("--"+name,type=Path,required=True)
    cli.add_argument("--only", choices=["flows", "visuals"])
    args = cli.parse_args()
    args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw, pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
        if args.only != "visuals":
            live(browser,args.fitness.resolve(),args.published.resolve(),args.sculptex.resolve(),args.captures)
        if args.only != "flows":
            visuals(browser,args.fitness.resolve(),args.published.resolve(),args.original.resolve(),args.sculptex.resolve(),args.captures)
