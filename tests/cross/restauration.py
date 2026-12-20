"""Recette sans données personnelles et captures des interfaces à 390 × 844."""
from argparse import ArgumentParser
from pathlib import Path
from datetime import datetime, timedelta, timezone
from recette import serve, start_page, ready, f_tab, f_action, f_field, snapshot, go_day, log
from updates import failed_update, update
from playwright.sync_api import sync_playwright

SCREENS=("today","program","progress","history")


def capture(page, directory, version, name):
    if directory:
        page.screenshot(path=str(directory/f"{version}-{name}.png"), animations="disabled")


def compare(browser, original, v74, candidate, sculptex, directory):
    for version, path in (("original",original),("v74",v74),("restauration",candidate)):
        with serve(path,sculptex) as (origin,_,_), browser.new_context(
            viewport={"width":390,"height":844}, is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
        ) as ctx:
            errors=[]
            p=start_page(ctx,"Fitness",origin,errors=errors)
            if version=="original":
                if p.locator("#install-go").count():
                    p.locator("#install-go").click()
            else:
                p.locator('[data-do="start"]').wait_for()
            for tab in SCREENS:
                f_tab(p,tab)
                assert p.locator(".screen").count()==1
                capture(p,directory,version,tab)
            if version == "restauration":
                f_tab(p,"progress")
                p.locator(".overview-donut").wait_for()
                f_action(p,"insight:pview:performance")
                p.locator('[data-do^="insight:pd:"]').first.click()
                assert p.locator(".performance-chart-svg").count()==2
                assert p.locator(".chart-point").count()==0
                p.go_back()
                p.locator(".progress-list").wait_for()
            f_tab(p,"today")
            if version == "original":
                p.locator("#resume-session").click()
            else:
                f_action(p,"start")
                f_action(p,"detail:G1A")
                f_action(p,"begin:G1A")
            if version == "v74":
                p.locator('[data-do="finish"]').wait_for()
            else:
                p.locator(".today-screen").wait_for()
            capture(p,directory,version,"seance-vide")
            assert not errors,errors


def enter_sets(page, indexes, reps):
    for i in indexes:
        f_field(page,f"rep:0:{i}",reps)
        f_field(page,f"kg:0:{i}",28)
        f_action(page,f"set:0:{i}")
        page.wait_for_function(
            """i=>!!document.querySelector('[data-do="set:0:'+i+'"]')?.textContent.includes('Modifier')""",
            arg=i,polling=100,
        )


def upgrade_recipe(browser, v74, candidate, sculptex, directory):
    with serve(v74,sculptex) as (origin,versions,faults), browser.new_context(
        viewport={"width":390,"height":844}, is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
    ) as ctx:
        errors=[]
        p=start_page(ctx,"Fitness",origin,errors=errors)
        dialogs=[]
        p.on("dialog",lambda d: dialogs.append(d.message))
        ready(p,"Fitness")
        f_action(p,"start")
        f_action(p,"detail:G1A")
        f_action(p,"begin:G1A")
        enter_sets(p,range(4),10)
        f_action(p,"finish")
        p.locator('[data-tab="history"].on').wait_for()
        go_day(p,"2027-01-05")
        f_tab(p,"today")
        f_action(p,"detail:G1A")
        f_action(p,"begin:G1A")
        f_field(p,"rep:0:0",11)
        f_field(p,"kg:0:0",28)
        f_action(p,"set:0:0")
        f_field(p,"rep:0:1",12)
        p.wait_for_function("""async()=>(
          await (await cycleStore()).read()).draft?.exercises[0].sets[1].input?.rep==="12"
        """,polling=100)
        before=snapshot(p)
        assert before["draft"] and len(before["logs"])==1
        other=start_page(ctx,"sculptex",origin,errors=errors)
        ready(other,"sculptex")
        assert other.evaluate("caches.has('sculptex-v34')")
        versions["Fitness"]=candidate
        faults["/Fitness/fitness-insights.js"]=503
        failed_update(p)
        assert p.evaluate("caches.has('fitness-2027-v74')")
        assert snapshot(p)==before
        del faults["/Fitness/fitness-insights.js"]
        update(p)
        p.wait_for_function("async()=>await caches.has('fitness-2027-v75') && !(await caches.has('fitness-2027-v74'))",polling=100)
        p.wait_for_function("async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r.active&&!r.installing&&!r.waiting}",polling=100)
        for _ in range(3):
            p.reload(wait_until="domcontentloaded")
            if p.evaluate("[...document.scripts].some(s=>s.src.includes('fitness-insights.js?v=75'))"):
                break
            p.wait_for_timeout(500)
        try:
            p.locator(".exercise-card").first.wait_for(timeout=7000)
        except Exception as exc:
            raise AssertionError((p.locator("body").inner_text()[:750],errors)) from exc
        assert snapshot(p)==before
        # The installed clock is document-scoped after navigation during an update.
        started=datetime.fromtimestamp(before["draft"]["startedAt"]/1000,tz=timezone.utc)
        p.clock.set_system_time(started+timedelta(seconds=30))
        assert p.locator('[data-field="rep:0:1"]').input_value()=="12"
        f_action(p,"pauseRest")
        p.wait_for_function("async()=>!!(await (await cycleStore()).read()).draft.restPaused",polling=100)
        f_action(p,"pauseRest")
        p.wait_for_function("async()=>!(await (await cycleStore()).read()).draft.restPaused",polling=100)
        capture(p,directory,"restauration","seance-active")
        enter_sets(p,range(1,4),12)
        f_action(p,"finish")
        try:
            p.locator('[data-tab="history"].on').wait_for(timeout=9000)
        except Exception as exc:
            raise AssertionError((dialogs,errors,p.locator("body").inner_text()[:750])) from exc
        after=snapshot(p)
        assert after["logs"][0]==before["logs"][0] and len(after["logs"])==2 and after["draft"] is None
        assert after["start"]==before["start"] and after["archive"]==before["archive"]
        log("V74 → recette : reprise du brouillon et du minuteur, séances et archive identiques, même origine et mêmes bases.")
        f_tab(p,"progress")
        p.locator(".overview-donut").wait_for()
        f_action(p,"insight:pview:performance")
        exercise=after["logs"][0]["exercises"][0]["id"]
        f_action(p,"insight:pd:"+exercise)
        assert p.locator(".chart-point").count()==4
        capture(p,directory,"restauration","courbes-charge-repetitions")
        f_action(p,"insight:ps:stats")
        p.get_by_text("Séances comparables",exact=True).wait_for()
        f_action(p,"insight:ps:history")
        assert p.locator(".last-row").count()==2
        f_tab(p,"history")
        f_action(p,"insight:hp:week")
        p.locator('[data-do="insight:day:2027-01-05"]').click()
        session_id=after["logs"][-1]["sessionId"]
        p.locator(".calendar-day-details").locator('[data-do="insight:record:'+session_id+'"]').click()
        p.get_by_text("Durée non renseignée",exact=False).or_(p.get_by_text("G1.1",exact=True)).first.wait_for()
        f_action(p,"insight:record:")
        f_action(p,"insight:cal:year")
        assert p.locator(".annual-month").count()==12
        capture(p,directory,"restauration","calendrier-annuel")
        f_tab(p,"program")
        f_action(p,"programMode:groups")
        f_action(p,"library:Pectoraux")
        assert p.locator(".library-row").count()>0
        p.locator(".library-row summary").first.click()
        p.locator(".library-row[open] [data-do^='sheet:']").first.click()
        p.locator("dialog img").wait_for()
        p.wait_for_function("document.querySelector('dialog img').naturalWidth>0",polling=100)
        f_action(p,"close")
        f_action(p,"programMode:manage")
        f_action(p,"editPlan:new")
        p.locator('[data-field=planName]').fill("Séance fictive")
        p.locator("[data-plan-exercise]").first.check()
        f_action(p,"savePlan")
        p.get_by_text("Séance fictive",exact=True).wait_for()
        p.locator("[data-do^='openPlan:']").first.click()
        p.locator(".exercise-card").first.wait_for()
        assert snapshot(p)["draft"]["freeName"]=="Séance fictive"
        f_action(p,"cancel")
        p.locator(".today-waiting-gym").wait_for()
        assert len(snapshot(p)["logs"])==2
        other.wait_for_function("kcInbox('session').length===2",polling=100)
        assert other.evaluate("caches.has('sculptex-v34')")
        ctx.set_offline(True)
        p.reload(wait_until="domcontentloaded")
        other.reload(wait_until="domcontentloaded")
        f_tab(p,"progress")
        p.locator(".overview-donut").wait_for()
        assert len(snapshot(p)["logs"])==2
        assert not errors,errors
        log("Courbes, statistiques, calendrier, fiches, séance éphémère, Sync V34 et hors ligne vérifiés.")


if __name__=="__main__":
    cli=ArgumentParser()
    for arg in ("original","v74","candidate","sculptex"):
        cli.add_argument("--"+arg,type=Path,required=True)
    cli.add_argument("--captures",type=Path)
    args=cli.parse_args()
    if args.captures: args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
            compare(browser,args.original.resolve(),args.v74.resolve(),args.candidate.resolve(),args.sculptex.resolve(),args.captures)
            upgrade_recipe(browser,args.v74.resolve(),args.candidate.resolve(),args.sculptex.resolve(),args.captures)
