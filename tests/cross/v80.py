"""Recette des trois corrections V80 sur une origine locale et des données fictives."""
from argparse import ArgumentParser
from pathlib import Path

from playwright.sync_api import sync_playwright
from recette import (FITNESS, f_action, f_field, f_tab, go_day, open_sets, ready,
                     record_sets, serve, snapshot, start_page)
from updates import update
from usage import exact, wait_editor, workout


def capture(page, directory, name):
    if directory:
        page.screenshot(path=str(directory / (name + ".png")), animations="disabled")


def finish(page):
    f_action(page, "finish")
    page.locator('[data-tab="history"].on').wait_for()
    return snapshot(page)["logs"][-1]


def upgrade(page, origin, day, versions, candidate, revision, errors=None, cache_name=None):
    versions["Fitness"] = candidate
    update(page)
    try:
        page.wait_for_function(
            """async cacheName => {
              const reg = await navigator.serviceWorker.getRegistration();
              return await caches.has(cacheName) && reg.active?.state === "activated" &&
                !reg.installing && !reg.waiting;
            }""",
            arg=cache_name or f"fitness-2027-v{revision}", polling=100, timeout=45000,
        )
    except Exception as error:
        state = page.evaluate("""async () => {
          const reg = await navigator.serviceWorker.getRegistration();
          return {
            active: reg.active?.scriptURL,
            installing: reg.installing?.state,
            waiting: reg.waiting?.state,
            caches: await caches.keys(),
          };
        }""")
        raise AssertionError(state) from error
    context = page.context
    page.close()
    page = start_page(context, "Fitness", origin, day=day, errors=errors)
    loaded = 'revision => [...document.scripts].some(s => s.src.endsWith("fitness.js?v=" + revision))'
    for _ in range(3):
        if page.evaluate(loaded, revision):
            break
        page.wait_for_timeout(300)
        page.reload(wait_until="domcontentloaded")
    assert page.evaluate(loaded, revision), page.evaluate("""async () => ({
      scripts: [...document.scripts].map(script => script.src).slice(-3),
      worker: navigator.serviceWorker.controller?.scriptURL,
      caches: await caches.keys(),
    })""")
    page.locator('[data-tab="today"]').wait_for()
    return page


def from_v78(browser, old, candidate, sculptex, directory):
    errors = []
    with serve(old, sculptex) as (origin, versions, _), browser.new_context(
        viewport={"width":390,"height":775}, is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
    ) as context:
        page = start_page(context, "Fitness", origin, errors=errors)
        ready(page, "Fitness")
        f_action(page, "start")
        workout(page)
        record_sets(page, [12,12,12,10], 30)
        saved = finish(page)
        before = snapshot(page)
        assert "attempt" not in saved["exercises"][0]
        assert [s["reps"] for s in saved["exercises"][0]["sets"]] == [12,12,12,10]
        page = upgrade(page, origin, "2027-01-04", versions, candidate, 80, errors)
        assert snapshot(page) == before

        go_day(page,"2027-01-05")
        workout(page)
        page.locator('[data-workout-card="0"] .chev').click()
        f_field(page,"sheetStep",2)
        f_action(page,"saveSheet")
        page.locator('dialog[data-overlay="sheet"]').wait_for(state="hidden")
        open_sets(page)
        editor = wait_editor(page, 0)
        assert "4 × 12 · 30 kg par main" in editor.locator("[data-workout-goal]").inner_text()
        assert exact(page,"load:0") == "30"
        assert [exact(page,f"rep:0:{i}") for i in range(4)] == ["12","12","12","10"]
        capture(page,directory,"01-reference-V78-objectifs-V80")
        record_sets(page,[13,12,12,11],28)
        decreased = finish(page)
        drop = decreased["exercises"][0]
        assert {s["load"] for s in drop["sets"]} == {28}
        assert drop["attempt"]["status"] == "non_atteint"
        assert drop["attempt"]["next"]["objective"] == {"load":30,"reps":12}

        go_day(page,"2027-01-06")
        workout(page)
        open_sets(page)
        editor = wait_editor(page, 0)
        assert "28 kg par main" in editor.locator("[data-last-performance]").inner_text()
        assert "30 kg par main" in editor.locator("[data-proposed-load]").inner_text()
        assert exact(page,"load:0") == "30"
        assert [exact(page,f"rep:0:{i}") for i in range(4)] == ["12"]*4
        capture(page,directory,"02-charge-reelle-28-objectif-30")
        record_sets(page,[15,14,13,12],27)
        repeated = finish(page)
        assert repeated["exercises"][0]["attempt"]["next"]["objective"] == {"load":30,"reps":12}

        go_day(page,"2027-01-07")
        workout(page)
        open_sets(page)
        assert exact(page,"load:0") == "30"
        assert "27 kg par main" in page.locator("[data-last-performance]").inner_text()
        record_sets(page,[12]*4,30)
        mastered = finish(page)
        advanced = mastered["exercises"][0]["attempt"]
        assert advanced["status"] == "atteint"
        assert advanced["next"]["objective"] == {"load":32,"reps":8}
        assert advanced["next"]["reps"] == [8]*4

        go_day(page,"2027-01-08")
        workout(page)
        open_sets(page)
        assert exact(page,"load:0") == "32"
        assert [exact(page,f"rep:0:{i}") for i in range(4)] == ["8"]*4
        capture(page,directory,"03-palier-suivant-32-kg")
        record_sets(page,[10,9,8,8],34)
        changed = finish(page)
        calibration = changed["exercises"][0]["attempt"]
        assert calibration["status"] == "recalibrage"
        assert calibration["next"]["objective"] == {"load":34,"reps":8}
        final = snapshot(page)
        assert final["logs"][0:2] == [saved,decreased]
        assert final["start"] == before["start"]
        assert not errors, errors
    print("OK V78 réelle → V80, objectif 4 × 12 et archive identique, 28 puis 27 kg, reprise 30 kg, palier configuré à 32 kg, recalibrage à 34 kg",flush=True)


def from_v79(browser, old, candidate, sculptex, directory):
    with serve(old, sculptex) as (origin, versions, _), browser.new_context(
        viewport={"width":390,"height":775},is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
    ) as context:
        page = start_page(context,"Fitness",origin)
        ready(page,"Fitness")
        f_action(page,"start")
        workout(page)
        record_sets(page,[12]*4,30)
        finish(page)
        go_day(page,"2027-01-05")
        workout(page)
        record_sets(page,[12,12,11,10],28)
        old_reduction = finish(page)["exercises"][0]["attempt"]
        assert old_reduction["next"]["load"] == 28
        assert old_reduction["next"]["objective"] == {"load":30,"reps":8}

        go_day(page,"2027-01-06")
        workout(page)
        open_sets(page)
        assert exact(page,"load:0") == "28"
        capture(page,directory,"02-reference-V79-proposition-incoherente")
        f_field(page,"load:0",29)
        f_field(page,"rep:0:0",11)
        page.wait_for_function(
            """async () => {
              const set = (await (await cycleStore()).read()).draft.exercises[0].sets[0];
              return set.input?.kg === '29' && set.input?.rep === '11';
            }"""
        )
        before = snapshot(page)
        page = upgrade(page,origin,"2027-01-06",versions,candidate,80)
        wait_editor(page,0)
        assert snapshot(page) == before
        assert exact(page,"load:0") == "29" and exact(page,"rep:0:0") == "11"
        assert "30 kg par main" in page.locator("[data-proposed-load]").inner_text()
        f_action(page,"closeExercise")
        page.locator('dialog[data-workout-editor][open]').wait_for(state="hidden")
        open_sets(page)
        assert exact(page,"load:0") == "30"
        assert [exact(page,f"rep:0:{i}") for i in range(4)] == ["8"]*4
        assert snapshot(page)["logs"] == before["logs"]
    print("OK V79 réelle → V80, proposition incohérente reproduite puis corrigée à la lecture, charge et répétitions saisies conservées avec le brouillon",flush=True)


def visible_banner(page, destination):
    page.wait_for_function(
        """destination => {
          const panel = document.querySelector('#exercise-transition');
          const nav = document.querySelector('.bottom-nav');
          if (!panel || !nav) return false;
          if (panel.nextElementSibling?.dataset.workoutCard !== String(destination)) return false;
          const box = panel.getBoundingClientRect();
          const button = panel.querySelector('button').getBoundingClientRect();
          const top = visualViewport?.offsetTop ?? 0;
          const viewportBottom = top + (visualViewport?.height ?? innerHeight);
          const bottom = Math.min(viewportBottom, nav.getBoundingClientRect().top);
          return box.width > 0 && box.top >= top && box.bottom <= bottom &&
                 button.bottom <= bottom && box.left >= 0 && box.right <= innerWidth;
        }""", arg=destination, polling=100,
    )


def pass_rest(page, target, recorded, excess_seconds):
    page.clock.set_system_time((recorded["startedAt"] + (recorded["seconds"] + excess_seconds)*1000)/1000)
    page.clock.run_for(250)
    page.locator('[data-do="resumeTransition"]:enabled').wait_for()
    f_action(page,"resumeTransition")
    wait_editor(page,target)


def out_of_order(browser, candidate, sculptex, directory):
    errors = []
    with serve(candidate,sculptex) as (origin,_,_), browser.new_context(
        viewport={"width":320,"height":560},is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
    ) as context:
        page = start_page(context,"Fitness",origin,errors=errors)
        ready(page,"Fitness")
        f_action(page,"start")
        workout(page)
        last = len(snapshot(page)["draft"]["exercises"]) - 1
        record_sets(page,[13,13,13],20,index=last)
        visible_banner(page,0)
        initial = snapshot(page)["draft"]["transitions"][0]
        assert (initial["from"],initial["to"],initial["seconds"]) == (last,0,90)
        capture(page,directory,"04-dernier-exercice-fait-en-premier-320")
        f_action(page,"skipExercise:0")
        visible_banner(page,1)
        assert page.locator('[data-do="skipExercise:0"]').get_attribute("aria-pressed") == "true"
        assert page.locator('[data-do="exercise:0"]').is_disabled()
        f_action(page,"exercise:3")
        visible_banner(page,3)
        redirected = snapshot(page)["draft"]["transitions"][0]
        assert (redirected["to"],redirected["seconds"]) == (3,90)
        assert redirected["startedAt"] == initial["startedAt"]
        pass_rest(page,3,redirected,12)
        record_sets(page,[13,13,13],25,index=3)
        visible_banner(page,4)
        draft = snapshot(page)["draft"]
        assert len(draft["transitions"]) == 2
        second = draft["transitions"][-1]
        assert (second["from"],second["to"],second["seconds"]) == (3,4,90)
        f_action(page,"exercise:2")
        visible_banner(page,2)
        plan = snapshot(page)["draft"]["transitions"][-1]
        assert (plan["to"],plan["seconds"],plan["startedAt"]) == (2,120,second["startedAt"])

        context.set_offline(True)
        for width, height in ((320,560),(390,775),(430,844)):
            page.set_viewport_size({"width":width,"height":height})
            page.evaluate("window.scrollTo(0,0)")
            page.reload(wait_until="domcontentloaded")
            visible_banner(page,2)
            assert snapshot(page)["draft"]["transitions"][-1] == plan
            assert page.locator('[data-do="resumeTransition"]').is_disabled()
            capture(page,directory,f"05-transition-hors-ligne-reouverte-{width}")
        f_tab(page,"program")
        f_tab(page,"today")
        visible_banner(page,2)
        for index in (1,4,5,6):
            f_action(page,f"skipExercise:{index}")
        visible_banner(page,2)
        pass_rest(page,2,plan,20)
        record_sets(page,[13,13,13],12,index=2)
        assert not page.locator("#exercise-transition").count()
        latest = finish(page)
        assert len(latest["transitions"]) == 2
        waits = [t["completedAt"]-t["startedAt"]-t["seconds"]*1000 for t in latest["transitions"]]
        assert 12000 <= waits[0] < 16000 and 20000 <= waits[1] < 24000, waits
        assert latest["durations"]["waiting"] == sum(waits)
        assert latest["durations"]["effective"] == latest["durations"]["total"] - sum(waits)
        page.reload(wait_until="domcontentloaded")
        assert snapshot(page)["logs"][-1] == latest
        assert not errors, errors
    print("OK V80 hors ordre, retour en arrière, exercices explicitement ignorés, 90 → 120 s sans repartir de zéro, réouverture hors ligne à 320/390/430 px, durées exactes sans double attente",flush=True)


if __name__ == "__main__":
    cli = ArgumentParser()
    cli.add_argument("--fitness",type=Path,default=FITNESS)
    for name in ("v78","v79","sculptex"):
        cli.add_argument("--"+name,type=Path,required=True)
    cli.add_argument("--captures",type=Path)
    args = cli.parse_args()
    if args.captures:
        args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw, pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
        from_v78(browser,args.v78.resolve(),args.fitness.resolve(),args.sculptex.resolve(),args.captures)
        from_v79(browser,args.v79.resolve(),args.fitness.resolve(),args.sculptex.resolve(),args.captures)
        out_of_order(browser,args.fitness.resolve(),args.sculptex.resolve(),args.captures)
