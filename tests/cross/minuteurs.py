"""Chronomètres Fitness dans Chromium, avec une horloge accélérée."""
from pathlib import Path
import argparse
from playwright.sync_api import sync_playwright
from recette import open_sets,close_sets,record_sets,FITNESS, serve, start_page, ready, f_action, f_field, f_tab, go_day, snapshot

def run(browser,fitness,sculptex):
    with serve(fitness,sculptex) as (origin,_,_):
        ctx=browser.new_context(timezone_id="UTC")
        ctx.add_init_script("""window.voiceCalls=[];
          speechSynthesis.speak=utterance=>voiceCalls.push(utterance.text);""")
        p=start_page(ctx,"Fitness",origin)
        ready(p,"Fitness")
        f_action(p,"start")
        f_action(p,"detail:G1A")
        f_action(p,"begin:G1A")
        f_action(p,"voice")
        record_sets(p,[10]*4,30)
        panel=p.locator("#exercise-transition")
        panel.wait_for()
        assert panel.locator('[data-do=resumeTransition]').is_disabled()
        p.clock.fast_forward(10000)
        ctx.set_offline(True)
        p.reload(wait_until="domcontentloaded")
        assert panel.locator("#transition-label").inner_text()=="Récupération"
        p.clock.fast_forward(125000)
        assert panel.locator("#transition-label").inner_text()=="Attente supplémentaire"
        p.clock.run_for(1000)
        assert p.evaluate("window.voiceCalls.filter(x=>x==='Récupération terminée').length") == 1
        f_action(p,"resumeTransition")
        p.locator('dialog[data-workout-editor="1"][open]').wait_for()
        ctx.set_offline(False)
        close_sets(p)
        f_action(p,"finish")
        p.locator('[data-tab="history"].on').wait_for()

        go_day(p,"2027-01-11")
        f_tab(p,"today")
        f_action(p,"detail:ATHLÉTIQUE B")
        f_action(p,"begin:ATHLÉTIQUE B")
        f_action(p,"guide:B")
        p.get_by_text("Paramètres",exact=True).click()
        f_field(p,"step:0",3)
        f_action(p,"play")
        p.get_by_text("PRÉPARATION",exact=True).wait_for()
        p.clock.run_for(7200)
        p.locator(".guide-active").get_by_role("heading",name="Latérale droite",exact=True).wait_for()
        f_action(p,"play")
        old=snapshot(p)["draft"]["guides"]["B"]["elapsed"]
        p.clock.run_for(3500)
        assert snapshot(p)["draft"]["guides"]["B"]["elapsed"]==old
        f_action(p,"play")
        p.locator('[data-do=play]').get_by_text('Pause',exact=True).wait_for()
        p.reload(wait_until="domcontentloaded")
        p.locator(".guide-active").get_by_role("heading",name="Latérale droite",exact=True).wait_for()
        f_action(p,"endGuide")
        f_action(p,"guide:M")
        f_action(p,"play")
        p.clock.run_for(3200)
        f_action(p,"next")
        assert p.locator(".guide-active").get_by_role("heading",name="Wall Slide",exact=True).is_visible()
        f_action(p,"endGuide")
        close_sets(p)
        f_action(p,"finish")
        final=snapshot(p)["logs"][-1]
        assert final["guides"]["B"]["index"]>=1 and final["guides"]["M"]["index"]==1
        print("OK transition après rechargement hors ligne, dépassement et reprise, annonce vocale unique, progression chronométrée circuit B, pause/reprise et mobilité",flush=True)
        ctx.close()

if __name__=="__main__":
    cli=argparse.ArgumentParser()
    cli.add_argument("--fitness",type=Path,default=FITNESS)
    cli.add_argument("--sculptex",type=Path,required=True)
    args=cli.parse_args()
    with sync_playwright() as pw:
        with pw.chromium.launch(executable_path="/usr/bin/chromium",args=["--no-sandbox"]) as browser:
            run(browser,args.fitness.resolve(),args.sculptex.resolve())
