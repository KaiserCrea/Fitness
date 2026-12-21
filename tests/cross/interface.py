"""Recette des composants restaurés, en données fictives et à dimensions identiques."""
from argparse import ArgumentParser
from pathlib import Path
from playwright.sync_api import sync_playwright
from recette import serve, start_page, ready, f_action, f_tab, f_field, snapshot, go_day, record_sets
from restauration import capture

MOTION = "ex-developpe-couche-a-la-machine-convergente-a-disques"

def position(page, selector):
    return page.locator(selector).evaluate("""element => {
        const {x,y,width,height}=element.getBoundingClientRect();
        return [x,y,width,height];
    }""")

def clean_labels(page):
    forbidden = r"\b(?:Fitness|Programme|Cycle|séance|séries?)\s+2027\b"
    import re
    assert page.title()=="Fitness"
    assert not re.search(forbidden,page.locator("body").inner_text(),re.I)

def compare(browser, versions, sculptex, directory):
    boxes={}
    for version, path in versions:
        with serve(path,sculptex) as (origin,_,_), browser.new_context(
            viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Europe/Paris"
        ) as ctx:
            errors=[]
            p=start_page(ctx,"Fitness",origin,errors=errors)
            if version=="original":
                p.locator("#install-go").click()
                p.evaluate("""id=>{
                    const key='fitness-reconstruit-v2', state=JSON.parse(localStorage.getItem(key));
                    state.params[id]={...state.params[id],series:'3',repetitions:'10',charge:'40'};
                    state.refs[id]='40';
                    localStorage.setItem(key,JSON.stringify(state));
                }""",MOTION)
                p.reload()
            else:
                if version=="restauration":
                    clean_labels(p)
                f_action(p,"start")
            f_tab(p,"history")
            if version=="original":
                p.locator('[data-hperiod="year"]').click()
            else:
                f_action(p,"insight:hp:year")
            p.locator("#history-period-picker").click()
            assert p.locator("#period-choice").input_value()=="2027"
            boxes[version]=position(p,".modal")
            capture(p,directory,version,"periode-equivalente")
            if version!="v77":
                p.go_back()
                p.locator(".modal").wait_for(state="hidden")
            else:
                f_action(p,"close")

            f_tab(p,"today")
            if version=="original":
                p.locator("#resume-session").click()
                card=p.locator(f'.exercise-card:has([data-id="{MOTION}"])')
                card.locator('[data-status="Échoué"]').click()
                p.locator("#failed-weight").fill("40")
                for i,reps in enumerate((10,8,0)):
                    p.locator(f'[data-set-reps="{i}"]').fill(str(reps))
                assert p.locator("#failed-weight").count()==1
                capture(p,directory,version,"saisie-meme-exercice")
                p.locator("#save-set-results").click()
                card.locator('[data-status="Échoué"].sel').wait_for()
                capture(p,directory,version,"carte-validee", ".exercise-card:has([data-id="+repr(MOTION)+"])")
                card.locator('[data-sheet]').click()
                p.locator(".fiche-visual img").evaluate("img=>img.decode()")
                capture(p,directory,version,"fiche-meme-exercice")
            else:
                f_action(p,"detail:G1A")
                f_action(p,"begin:G1A")
                index=[e["id"] for e in snapshot(p)["draft"]["exercises"]].index(MOTION)
                card=p.locator(f'[data-workout-card="{index}"]')
                card.locator(f'[data-do="exercise:{index}"]' if version=="restauration" else '[data-status="Échoué"]').click()
                modal=p.locator('dialog[data-workout-editor][open]')
                assert modal.locator('[data-field^="rep:"]').count()==3
                if version=="v77":
                    for i,reps in enumerate((10,8,0)):
                        f_field(p,f"kg:{index}:{i}",40)
                        f_field(p,f"rep:{index}:{i}",reps)
                    capture(p,directory,version,"saisie-meme-exercice")
                    modal.locator('[data-do="closeExercise"]').click()
                else:
                    assert modal.locator('[data-field^="load:"]').count()==1
                    assert not modal.locator('[data-field^="kg:"]').count()
                    f_field(p,f"load:{index}",40)
                    for i,reps in enumerate((10,8,0)):
                        f_field(p,f"rep:{index}:{i}",reps)
                    capture(p,directory,version,"saisie-meme-exercice")
                    f_action(p,f"recordExercise:{index}")
                    modal.wait_for(state="hidden")
                    current=snapshot(p)["draft"]["exercises"][index]
                    assert [x["reps"] for x in current["sets"]]==[10,8,0]
                    assert [x["load"] for x in current["sets"]]==[40,40,40]
                    assert current["attempt"]["status"] in ("initiale", "non_atteint")
                    capture(p,directory,version,"carte-validee", f'[data-workout-card="{index}"]')
                card.locator('.chev').click()
                selector=".fiche-visual img" if version=="restauration" else "dialog img"
                p.locator(selector).evaluate("img=>img.decode()")
                capture(p,directory,version,"fiche-meme-exercice")
                if version=="restauration":
                    assert p.locator('[data-field="sheetRest"]').is_disabled()
                    p.locator(".fiche-visual").press("Enter")
                    p.locator("[data-zoom-in]").click()
                    assert "scale(1.5)" in p.locator(".fullscreen-stage img").get_attribute("style")
                    p.locator("[data-zoom-close]").click()
                    f_action(p,"close")
                    clean_labels(p)
            if version=="original":
                p.locator("[data-close-sheet]").click()
                f_tab(p,"program")
                p.locator('[data-open-g="G1A"]').press("Enter")
                p.locator(".session-title").get_by_text("G1A",exact=True).wait_for()
                capture(p,directory,version,"detail-g1")
                p.go_back()
                p.locator('[data-open-g="G1B"]').press("Enter")
                p.locator("[data-program-circuit]").first.click()
                p.locator("#guide-step-name").get_by_text("Crunch classique",exact=True).wait_for()
            else:
                if p.locator("dialog[open]").count():
                    f_action(p,"close")
                f_action(p,"cancel")
                p.locator(".today-waiting-gym").wait_for()
                f_tab(p,"program")
                f_action(p,"detail:G1A")
                capture(p,directory,version,"detail-g1")
                f_tab(p,"today")
                f_action(p,"detail:ATHLÉTIQUE A")
                f_action(p,"begin:ATHLÉTIQUE A")
                f_action(p,"guide:A")
                if version=="restauration":
                    p.locator(".guide-active").get_by_role("heading",name="Crunch",exact=True).wait_for()
                else:
                    p.get_by_role("heading",name="Crunch",exact=True).wait_for()
            capture(p,directory,version,"circuit-crunch-pret")
            assert not errors,errors
    assert all(abs(a-b)<=3 for a,b in zip(boxes["original"],boxes["restauration"])),boxes
    assert abs(boxes["v77"][1]-boxes["original"][1])>25,boxes
    print("Modal de période centré comme l’original, fiche zoomable, saisie, couleur d’échec et circuit prêt contrôlés.",flush=True)

def live(browser, candidate, sculptex, directory):
    with serve(candidate,sculptex) as (origin,_,_), browser.new_context(
        viewport={"width":390,"height":844},is_mobile=True,has_touch=True
    ) as ctx:
        # Capture actual messages sent to the browser's voice API without relying on an installed voice.
        ctx.add_init_script("""window.voiceCalls=[];
            speechSynthesis.speak=utterance=>voiceCalls.push([utterance.lang,utterance.text]);""")
        errors=[]
        p=start_page(ctx,"Fitness",origin,errors=errors)
        ready(p,"Fitness")
        f_action(p,"start")
        f_action(p,"detail:G1A")
        f_action(p,"begin:G1A")
        p.locator('[data-workout-card="0"] .chev').click()
        f_field(p,"sheetRest",42)
        f_field(p,"sheetConditions","Banc fictif")
        f_action(p,"saveSheet")
        p.locator('dialog[open]').wait_for(state="hidden")
        draft=snapshot(p)["draft"]
        assert draft["exercises"][0]["restSeconds"]==42
        assert draft["exercises"][0]["conditions"]=="Banc fictif"

        f_action(p,"editTimes:start")
        f_field(p,"time:start","11h25")
        f_field(p,"time:end","12:05")
        f_action(p,"saveTimes")
        draft=snapshot(p)["draft"]
        assert (draft["reportedStart"],draft["reportedEnd"])==("11:25","12:05")
        f_action(p,"exercise:0")
        f_field(p,"load:0","28,5")
        f_field(p,"rep:0:0",11)
        p.go_back()
        p.locator("dialog[open]").wait_for(state="hidden")
        p.wait_for_function("""async()=>(
          await (await cycleStore()).read()).draft.exercises[0].sets[0].input?.rep==="11"
        """)
        record_sets(p,[11]*4,"28,5")
        saved=snapshot(p)
        assert saved["draft"]["exercises"][0]["sets"][0]["load"]==28.5
        assert saved["draft"]["transitions"][0]["seconds"]==120
        assert saved["draft"]["exercises"][0]["attempt"]["status"]=="initiale"
        p.locator('[data-do="cancel"]').click()
        p.get_by_role("button",name="Continuer la séance").click()
        p.locator('dialog[open]').wait_for(state="hidden")
        assert snapshot(p)==saved
        f_action(p,"finish")
        p.locator('[data-tab="history"].on').wait_for()
        assert len(snapshot(p)["logs"])==1

        # A previously saved draft can contain different loads for confirmed series.
        go_day(p,"2027-01-05")
        await_js="""async()=>{
          const store=await cycleStore(), state=await store.read();
          const time=Date.now()-40000,h=FITNESS_SESSION_2027.start('G1A',time);
          const values=[28,29,30,31];
          for(let i=0;i<4;i++)FITNESS_SESSION_2027.record(h,0,i,10+i,values[i],time+i*100);
          h.exercises[0].sets[1].input={rep:'11'};
          state.draft={...h,date:'2027-01-05',week:1};
          await store.save(state);
        }"""
        p.evaluate(await_js)
        p.reload()
        p.locator("#workout-load").wait_for()
        assert p.locator("#workout-load").input_value()==""
        f_action(p,"recordExercise:0")
        resumed=snapshot(p)["draft"]["exercises"][0]
        assert [x["load"] for x in resumed["sets"]]==[28,29,30,31]
        f_action(p,"cancel")
        p.locator(".today-waiting-gym").wait_for()
        assert len(snapshot(p)["logs"])==1 and snapshot(p)["draft"] is None

        go_day(p,"2027-01-11")
        f_action(p,"detail:ATHLÉTIQUE B")
        f_action(p,"begin:ATHLÉTIQUE B")
        f_action(p,"guide:B")
        p.locator('[data-field=guideVoice]').check()
        capture(p,directory,"restauration","circuit-pret")
        f_action(p,"play")
        p.get_by_text("PRÉPARATION",exact=True).wait_for()
        p.clock.run_for(3100)
        assert any(call[0]=="fr-FR" and call[1]=="3" for call in p.evaluate("voiceCalls"))
        p.locator(".guide-details summary").click()
        f_action(p,"next")
        assert p.locator(".guide-details").evaluate("node=>node.open")
        f_action(p,"play")
        paused=snapshot(p)["draft"]["guides"]["B"]
        assert paused["elapsed"]>=0 and paused["since"] is None
        capture(p,directory,"restauration","circuit-pause")
        p.go_back()
        p.locator(".v2418-guide").wait_for(state="hidden")
        f_action(p,"guide:M")
        capture(p,directory,"restauration","mobilite-prete")
        f_action(p,"endGuide")
        assert not errors,errors
    print("Paramètres, horaires, état du brouillon, confirmé/annulé, charges mixtes, compteur et appel vocal validés.",flush=True)

if __name__=="__main__":
    cli=ArgumentParser()
    for arg in ("original","v77","candidate","sculptex"):
        cli.add_argument("--"+arg,type=Path,required=True)
    cli.add_argument("--captures",type=Path)
    args=cli.parse_args()
    if args.captures: args.captures.mkdir(parents=True,exist_ok=True)
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
            compare(browser,[("original",args.original.resolve()),("v77",args.v77.resolve()),("restauration",args.candidate.resolve())],
                    args.sculptex.resolve(),args.captures)
            live(browser,args.candidate.resolve(),args.sculptex.resolve(),args.captures)
