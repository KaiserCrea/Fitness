"""Recette sans données personnelles et captures des interfaces à 390 × 844."""
from argparse import ArgumentParser
from pathlib import Path
from datetime import date, datetime, timedelta, timezone
from calendar import monthrange
from recette import serve, start_page, ready, f_tab, f_action, f_field, snapshot, go_day, log, open_sets, close_sets
from updates import failed_update, update
from playwright.sync_api import sync_playwright

def capture(page, directory, version, name, selector=None):
    if not directory:
        return
    target=directory/f"{version}-{name}.png"
    if selector:
        page.locator(selector).screenshot(path=str(target),animations="disabled")
    else:
        page.evaluate("window.scrollTo(0,0)")
        page.screenshot(path=str(target),animations="disabled")


def calendar_geometry(page, year, months=range(1,13), annual=True):
    grid=".annual-month-grid" if annual else ".training-calendar-grid"
    grids=page.locator(grid)
    assert grids.count()==len(months)
    blanks="annual-blank" if annual else "calendar-blank"
    days="annual-day" if annual else "training-day"
    for index,month in enumerate(months):
        offset,count=monthrange(year,month)
        cells=grids.nth(index).evaluate("""grid => ({
          columns:getComputedStyle(grid).gridTemplateColumns.split(' ').length,
          text:[...grid.childNodes].filter(n=>n.nodeType===3).map(n=>n.textContent.trim()).join(''),
          cells:[...grid.children].map(c=>{
            const r=c.getBoundingClientRect();
            return {blank:c.classList.contains('annual-blank')||c.classList.contains('calendar-blank'),
              kind:c.classList.value,text:c.querySelector('b')?.textContent,
              x:r.left+r.width/2,y:r.top,w:r.width,h:r.height};
          }),
        })""")
        assert cells["columns"]==7 and not cells["text"],(year,month,cells)
        nodes=cells["cells"]
        assert len(nodes)==7+offset+count,(year,month,len(nodes))
        assert all(blanks in node["kind"] and node["blank"] for node in nodes[7:7+offset]),(year,month)
        dated=nodes[7+offset:]
        assert all(days in node["kind"] and not node["blank"] for node in dated),(year,month)
        assert [int(node["text"]) for node in dated]==list(range(1,count+1)),(year,month)
        assert all(node["w"]>0 and node["h"]>0 for node in nodes),(year,month)
        for day,node in enumerate(dated):
            cell=offset+day
            heading=nodes[cell%7]
            assert abs(node["x"]-heading["x"])<1.5,(year,month,day+1)
            assert node["y"]>heading["y"],(year,month,day+1)
            if day>=7:
                previous=dated[day-7]
                assert node["y"]>previous["y"] and abs(node["x"]-previous["x"])<1.5,(year,month,day+1)
        for i in range(1,len(nodes)):
            before,after=nodes[i-1:i+1]
            if i%7:
                assert after["x"]>before["x"] and abs(after["y"]-before["y"])<1,(year,month,i)
            else:
                assert after["y"]>before["y"],(year,month,i)


def home_geometry(page):
    return page.locator(".today-waiting-screen").evaluate("""screen=>{
        const gym=screen.querySelector(".today-waiting-gym");
        const style=getComputedStyle(gym);
        const box=(item)=>[item.offsetLeft,item.offsetTop,item.offsetWidth,item.offsetHeight];
        return {size:style.backgroundSize,position:style.backgroundPosition,
            gym:box(gym), cards:box(screen.querySelector(".cancelled-session-card")),
            chip:box(screen.querySelector(".waiting-cycle-chip"))};
    }""")


def workout_geometry(page):
    return page.locator(".exercise-card").first.evaluate("""card=>{
      const box=node=>node.getBoundingClientRect().toJSON();
      const buttons=[...card.querySelectorAll(':scope > .status-actions > button')];
      const thumb=box(card.querySelector(':scope > .thumb')), info=box(card.querySelector(':scope > .ex-info'));
      const row=box(card.querySelector(':scope > .status-actions'));
      const bounds=box(card);
      return {labels:buttons.map(b=>b.dataset.status), cardHeight:bounds.height,
        positioned:thumb.right<=info.left+1&&row.top>=info.top&&Math.abs(row.left-info.left)<2&&row.right<=bounds.right,
        order:buttons.every((b,i)=>!i||box(buttons[i-1]).right<=box(b).left+1)};
    }""")


def seed_comparable_week(page, version):
    if version=="original":
        page.evaluate("""()=>{
          const key='fitness-reconstruit-v2', state=JSON.parse(localStorage.getItem(key));
          state.today=null;
          state.history=[4,5].map((n,i)=>({
            id:crypto.randomUUID(),date:'2027-01-0'+n,session:'G1A',start:'09:00',end:'09:40',duration:40,
            exercises:[{id:'ex-developpe-incline-avec-halteres',name:'Développé incliné haltères',
              status:'Réussi',actual:'2 × 28 kg',reps:i?12:10,setReps:Array(4).fill(i?12:10),no:1}],
          }));
          localStorage.setItem(key,JSON.stringify(state));
          localStorage.setItem('fitness-last-verified-export-v2418','2027-01-06T09:00:00Z');
        }""")
    else:
        page.evaluate("""async()=>{
          const store=await cycleStore(), state=await store.read(), motor=FITNESS_SESSION_2027;
          state.draft=null;
          state.logs=[4,5].map((n,i)=>{
            const date='2027-01-0'+n, time=Date.parse(date+'T09:00:00Z');
            const h=motor.start('G1A',time);
            for(let j=0;j<4;j++)motor.record(h,0,j,i?12:10,28,time+(j+1)*60000);
            h.exercises.slice(1).forEach((e,k)=>e.sets.forEach((_,j)=>motor.skip(h,k+1,j)));
            return {...motor.finish(h,time+40*60000),date,week:1};
          });
          await store.save(state);
          localStorage.setItem('fitness-last-verified-2027','2027-01-06');
        }""")
    go_day(page,"2027-01-06")
    f_tab(page,"progress")


def compare(browser, original, v74, v76, candidate, sculptex, directory):
    workout_heights={}
    home_layouts={}
    for version, path in (("original",original),("v74",v74),("v76",v76),("restauration",candidate)):
        with serve(path,sculptex) as (origin,_,_), browser.new_context(
            viewport={"width":390,"height":844}, is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
        ) as ctx:
            errors=[]
            p=start_page(ctx,"Fitness",origin,day="2027-01-04",errors=errors)
            if version=="original":
                p.locator("#install-go").click()
                assert p.evaluate("""()=>{
                  const state=JSON.parse(localStorage.getItem('fitness-reconstruit-v2'));
                  return state.installed&&state.cycle==='A'&&!state.today&&!state.history.length;
                }""")
            else:
                p.locator('[data-do="start"]').wait_for()
                f_action(p,"start")
                assert snapshot(p)["start"]=="2027-01-04"
                assert not snapshot(p)["draft"] and not snapshot(p)["logs"]
            # In every version the cycle is active, G1A is available, and
            # no workout has been started or recorded.
            for tab in ("today","program","progress"):
                f_tab(p,tab)
                assert p.locator(".screen").count()==1
                capture(p,directory,version,tab)
                if tab=="today" and version in ("original","restauration"):
                    home_layouts[version]=home_geometry(p)
            if version!="v74":
                f_tab(p,"program")
                mode="data-pmode" if version=="original" else "data-do"
                prefix="" if version=="original" else "programMode:"
                p.locator(f'[{mode}="{prefix}groups"]').click()
                assert p.locator(".group-card").count()>=7
                capture(p,directory,version,"groupes")
                p.locator(f'[{mode}="{prefix}manage"]').click()
                assert p.locator("#backup" if version=="original" else '[data-do="export"]').first.is_visible()
                capture(p,directory,version,"parametres")
                p.locator(f'[{mode}="{prefix}sessions"]').click()
            f_tab(p,"history")
            if version=="original":
                p.locator('[data-hperiod="year"]').click()
            elif version!="v74":
                f_action(p,"insight:hp:year")
            # V74 has annual totals only; it is not shown in the annual
            # calendar comparison. All three top-level histories are annual.
            capture(p,directory,version,"history")
            if version in ("original","restauration"):
                p.locator("#history-period-picker").click()
                assert p.locator("#period-choice").input_value()=="2027"
                capture(p,directory,version,"selecteur-annee")
                p.locator("#period-choice").fill("2026")
                p.locator("#period-confirm").click()
                assert p.locator("#history-period-picker").inner_text()=="2026"
                p.locator("#history-today").click()
                assert p.locator("#history-period-picker").inner_text()=="2027"
            if version!="v74":
                if version=="original":
                    p.locator("[data-calendar-open-year]").click()
                else:
                    f_action(p,"insight:cal:year")
                calendar_geometry(p,2027)
                capture(p,directory,version,"calendrier-annuel-vide",".training-calendar")
            if version=="restauration":
                for width in (320,390,430):
                    p.set_viewport_size({"width":width,"height":844})
                    calendar_geometry(p,2027)
                    assert p.evaluate("document.documentElement.scrollWidth<=innerWidth")
                f_action(p,"insight:cs:1")
                calendar_geometry(p,2028)
                f_action(p,"insight:cm:")
                calendar_geometry(p,2027,[1],False)
                f_action(p,"insight:cal:year")
                f_action(p,"insight:cs:1")
                p.locator('[data-calendar-month="2028-02-01"]').click()
                calendar_geometry(p,2028,[2],False)
                assert p.locator('[data-do="insight:day:2028-02-29"]').count()==1
                p.set_viewport_size({"width":390,"height":844})
                f_tab(p,"progress")
                p.locator(".overview-donut").wait_for()
                f_action(p,"insight:pview:performance")
                p.locator('[data-do^="insight:pd:"]').first.click()
                assert p.locator(".performance-chart-svg:visible").count()==1
                assert p.locator(".performance-chart-svg").count()==3
                capture(p,directory,version,"courbe-sans-donnees")
                assert p.locator(".chart-point").count()==0
                p.go_back()
                p.locator(".progress-list").wait_for()
            if version=="restauration":
                f_tab(p,"progress")
                f_action(p,"insight:pview:overview")
                f_action(p,"insight:op:month")
                p.locator("#overview-period-picker").click()
                assert p.locator(".overview-month-tile").count()==12
                p.get_by_role("button",name="Année précédente",exact=True).click()
                p.get_by_role("button",name="Afficher décembre 2026",exact=True).click()
                assert not p.locator("dialog[open]").count()
                assert p.locator("#overview-period-picker").inner_text()=="décembre 2026"
                p.locator("#overview-today").click()
                f_action(p,"insight:op:week")
                p.locator(".duration-bar-col[role=button]").nth(4).press("Enter")
                assert p.locator("#overview-today").is_visible()
                p.locator("#overview-today").click()
                p.locator(".header").first.dispatch_event("pointerdown",{"pointerId":2,"pointerType":"touch","clientX":250,"clientY":80})
                p.locator(".header").first.dispatch_event("pointerup",{"pointerId":2,"pointerType":"touch","clientX":95,"clientY":80})
                p.locator('[data-tab="history"].on').wait_for()
                p.go_back()
                p.locator('[data-tab="progress"].on').wait_for()
            f_tab(p,"today")
            if version=="original":
                p.locator("#resume-session").click()
            else:
                f_action(p,"detail:G1A")
                f_action(p,"begin:G1A")
            if version=="v74":
                p.locator('[data-do="finish"]').wait_for()
            else:
                p.locator(".today-screen").wait_for()
                workout_heights[version]={}
                for width in (320,390,430):
                    p.set_viewport_size({"width":width,"height":844})
                    layout=workout_geometry(p)
                    assert layout["labels"]==["Réussi","Échoué","Non réalisé"] and layout["positioned"] and layout["order"],(version,width,layout)
                    workout_heights[version][width]=layout["cardHeight"]
                p.set_viewport_size({"width":390,"height":844})
            capture(p,directory,version,"seance-vide")
            if version=="restauration":
                assert not p.locator('[data-field="rep:0:0"]').count()
                open_sets(p)
                assert p.locator('[data-field="rep:0:0"]').is_visible()
                capture(p,directory,version,"editeur-series")
                p.keyboard.press("Escape")
                assert not p.locator("dialog[open]").count()
                f_action(p,"cancel")
                f_tab(p,"program")
                f_action(p,"detail:G2A")
                assert not p.locator('[data-do$="G2C_EX03_Lat Pulldown.png"]').count()
                assert not p.locator('img[src*="03_lat_pulldown"]').count()
                f_action(p,"back")
                f_action(p,"detail:G2B")
                recovered=p.locator('[data-do$="G2A_EX08_Releve de jambes.png"]')
                assert recovered.count()==1
                recovered.click()
                p.locator("dialog img").evaluate("img=>img.decode()")
                f_action(p,"close")
                f_tab(p,"program")
                f_action(p,"detail:G1A")
                p.locator('[data-do^="sheet:"]').first.click()
                p.locator("dialog img").evaluate("img=>img.decode()")
                capture(p,directory,version,"fiche-originale")
                f_action(p,"close")
            seed_comparable_week(p,version)
            if version != "v74":
                assert p.locator(".overview-metric").first.locator("b").inner_text()=="2"
                p.locator(".overview-donut").wait_for()
                assert p.locator(".overview-donut").evaluate("node=>getComputedStyle(node).backgroundImage.startsWith('conic-gradient')")
            capture(p,directory,version,"progress-donnees")
            if version!="v74":
                exercise="ex-developpe-incline-avec-halteres"
                if version=="original":
                    p.locator('[data-prog-view="performance"]').click()
                    p.locator(f'[data-progress-id="{exercise}"]').click()
                    p.locator('[data-detail-period="all"]').click()
                else:
                    f_action(p,"insight:pview:performance")
                    f_action(p,"insight:pd:"+exercise)
                assert p.locator(".chart-point:visible").count() in (2,4)
                if version=="restauration":
                    assert not p.locator(".progress-detail-screen > .header").count()
                    assert p.locator(".detail-performance-hero h1").is_visible()
                capture(p,directory,version,"meme-courbe")
                p.go_back()
            f_tab(p,"history")
            if version=="original":
                p.locator('[data-hperiod="year"]').click()
                p.locator("[data-calendar-open-year]").click()
            elif version!="v74":
                f_action(p,"insight:hp:year")
                f_action(p,"insight:cal:year")
            if version!="v74":
                calendar_geometry(p,2027)
                assert p.locator(".annual-day.trained").count()==2
                capture(p,directory,version,"calendrier-annuel-donnees",".training-calendar")
            capture(p,directory,version,"history-donnees")
            if version!="v74":
                capture(p,directory,version,"bilan-hebdomadaire",".weekly-results")
            assert not errors,errors
    original_home,candidate_home=(home_layouts[v] for v in ("original","restauration"))
    for name in ("position","size","gym"):
        assert original_home[name]==candidate_home[name],home_layouts
    for name in ("cards","chip"):
        assert all(abs(a-b)<=3 for a,b in zip(original_home[name],candidate_home[name])),home_layouts
    for width in (320,390,430):
        assert workout_heights["restauration"][width]<=workout_heights["original"][width]+25,workout_heights
    log("Comparaisons à états alignés : page active, cadrage et cartes mesurés, zéro séance, historique annuel et G1A ouverte. Grille 7 colonnes validée à 320/390/430 px, dont février 2028.")


def enter_sets(page, indexes, reps):
    open_sets(page)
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
        p.wait_for_function("async()=>await caches.has('fitness-2027-v77') && !(await caches.has('fitness-2027-v74'))",polling=100)
        p.wait_for_function("async()=>{const r=await navigator.serviceWorker.getRegistration();return !!r.active&&!r.installing&&!r.waiting}",polling=100)
        # Inspect the saved draft within its rest window, including on reload.
        resume_at=datetime.fromtimestamp(before["draft"]["restUntil"]/1000,tz=timezone.utc)
        p.clock.set_system_time(resume_at-timedelta(seconds=30))
        for _ in range(3):
            p.reload(wait_until="domcontentloaded")
            if p.evaluate("[...document.scripts].some(s=>s.src.includes('fitness-insights.js?v=77'))"):
                break
            p.wait_for_timeout(500)
        try:
            p.locator(".exercise-card").first.wait_for(timeout=7000)
        except Exception as exc:
            raise AssertionError((p.locator("body").inner_text()[:750],errors)) from exc
        assert snapshot(p)==before
        open_sets(p)
        assert p.locator('[data-field="rep:0:1"]').input_value()=="12"
        p.locator("dialog[data-workout-editor] [data-do='pauseRest']").click()
        p.wait_for_function("async()=>!!(await (await cycleStore()).read()).draft.restPaused",polling=100)
        p.locator("dialog[data-workout-editor] [data-do='pauseRest']").click()
        p.wait_for_function("async()=>!(await (await cycleStore()).read()).draft.restPaused",polling=100)
        close_sets(p)
        capture(p,directory,"restauration","seance-active")
        enter_sets(p,range(1,4),12)
        close_sets(p)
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
        metric=p.locator(".overview-metric").last
        assert metric.locator("b").inner_text()=="+17,5 %"
        f_action(p,"insight:pview:performance")
        exercise=after["logs"][0]["exercises"][0]["id"]
        f_action(p,"insight:pd:"+exercise)
        assert p.locator(".chart-point:visible").count()==2
        capture(p,directory,"restauration","courbes-charge-repetitions")
        f_action(p,"insight:ps:stats")
        p.get_by_text("Séances comparables",exact=True).wait_for()
        f_action(p,"insight:ps:history")
        assert p.locator(".last-row").count()==2
        f_tab(p,"history")
        f_action(p,"insight:hp:week")
        rate=p.locator("[data-weekly-objective]")
        assert rate.locator("b").inner_text()=="100 %"
        p.locator('[data-do="insight:day:2027-01-05"]').click()
        session_id=after["logs"][-1]["sessionId"]
        p.locator(".calendar-day-details").locator('[data-do="insight:record:'+session_id+'"]').click()
        p.get_by_text("Durée non renseignée",exact=False).or_(p.get_by_text("G1.1",exact=True)).first.wait_for()
        f_action(p,"insight:record:")
        f_action(p,"insight:cal:year")
        calendar_geometry(p,2027)
        capture(p,directory,"restauration","calendrier-annuel",".training-calendar")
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
    for arg in ("original","v74","v76","candidate","sculptex"):
        cli.add_argument("--"+arg,type=Path,required=True)
    cli.add_argument("--captures",type=Path)
    args=cli.parse_args()
    if args.captures: args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
            compare(browser,args.original.resolve(),args.v74.resolve(),args.v76.resolve(),args.candidate.resolve(),args.sculptex.resolve(),args.captures)
            upgrade_recipe(browser,args.v74.resolve(),args.candidate.resolve(),args.sculptex.resolve(),args.captures)
