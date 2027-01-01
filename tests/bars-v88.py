"""Isolated UI regression: a confirmed fixed-to-loaded bar transition."""
from datetime import datetime, timezone
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
ROOT=Path(__file__).resolve().parents[1]
OUT=ROOT/"captures-v88"
OUT.mkdir(exist_ok=True)
class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args):pass
def click(p,action):p.locator('[data-do="'+action+'"]').first.click()
def run(browser,url,width):
    with browser.new_context(viewport={"width":width,"height":844},is_mobile=True,
        has_touch=True,service_workers="block",timezone_id="Europe/Paris") as ctx:
        p=ctx.new_page()
        p.clock.set_fixed_time(datetime(2027,1,4,11,0,tzinfo=timezone.utc))
        errors=[];prompts=[];answers=[]
        p.on("pageerror",lambda e: errors.append(str(e)))
        def dialog(d):
            prompts.append(d.message)
            if answers and answers.pop(0):d.accept()
            else:d.dismiss()
        p.on("dialog",dialog)
        p.goto(url,wait_until="domcontentloaded")
        expect(p.locator('[data-tab="today"]')).to_be_visible(timeout=20000)
        fixture=p.evaluate("""async()=>{
          const store=await cycleStore(),s=await store.read(),M=FitnessEquipment,U=FitnessUsage,S=FITNESS_SESSION_2027;
          const day="2027-01-04",at=Date.parse(day+"T08:00:00Z"),id="ex-curl-biceps-a-la-barre-ez";
          const prior={...S.start("LIBRE",at,id),date:day,week:1};
          const e=prior.exercises[0];
          let lib=M.put(M.empty(),{id:"ez-fixture",name:"EZ mixte de test",type:"hybridBar",fixedLoads:[10,15,20,25,30],
            barWeight:10,discs:[{weight:1.25,quantity:4},{weight:10,quantity:2}],preferredMode:"total"});
          lib=M.assign(lib,M.linkProfile(e),["ez-fixture"]);
          e.barKind="fixed";e.equipmentId="ez-fixture";e.equipmentName="EZ mixte de test";
          e.sets.forEach((set,i)=>S.record(prior,0,i,U.maximum(e),30,at+1000+i));
          e.attempt=U.assess(e,{load:30,reps:U.maximum(e)},{adaptive:true,resolve:(load,row)=>M.nextFor(lib,row,load,2.5)});
          s.calendar="civil-monday";s.start=day;s.logs=[S.finish(prior,at+3600000)];
          s.equipment=lib;s.draft={...S.start("LIBRE",Date.now()-60000,id),date:day,week:1};
          await store.save(verifyCycle(s));
          return {min:U.minimum(e),max:U.maximum(e),sets:e.sets.length,log:s.logs[0]};
        }""")
        p.reload(wait_until="domcontentloaded")
        expect(p.locator('[data-workout-card="0"]')).to_be_visible(timeout=20000)
        click(p,"exercise:0")
        editor=p.locator('dialog[data-workout-editor="0"]')
        kind=editor.locator('[data-field="barKind:0"]')
        expect(kind).to_have_value("fixed")
        expect(editor.locator('[data-field="loadMode:0"]')).to_have_count(0)
        expect(editor.locator('[data-field="load:0"]')).to_have_value("30")
        expect(editor).to_contain_text("Palier suivant : barre à disques")
        answers.append(False)
        kind.select_option("plates")
        expect(kind).to_have_value("fixed")
        answers.append(True)
        kind.select_option("plates")
        expect(kind).to_have_value("plates")
        expect(editor.locator('[data-field="load:0"]')).to_have_value("32.5")
        editor.locator('[data-field="loadMode:0"]').select_option("plates")
        expect(editor.locator('[data-field="load:0"]')).to_have_value("11.25")
        for i in range(fixture["sets"]):
            editor.locator('[data-field="rep:0:'+str(i)+'"]').fill(str(fixture["min"]))
        editor.locator('[data-field="load:0"]').fill("11.25")
        p.reload(wait_until="domcontentloaded")
        expect(kind).to_have_value("plates",timeout=20000)
        expect(editor.locator('[data-field="loadMode:0"]')).to_have_value("plates")
        expect(editor.locator('[data-field="load:0"]')).to_have_value("11.25")
        editor.screenshot(path=str(OUT/f"barre-disques-{width}.png"))
        click(p,"recordExercise:0")
        expect(editor).to_have_count(0)
        p.wait_for_function("""async()=>{const s=await(await cycleStore()).read();return s.draft?.exercises[0]?.barKind==="plates"}""")
        actual=p.evaluate("""async()=>{const s=await(await cycleStore()).read();return {log:s.logs[0],e:s.draft.exercises[0]}}""")
        assert actual["log"]==fixture["log"]
        assert actual["e"]["barKind"]=="plates" and actual["e"]["loadMode"]=="plates"
        assert actual["e"]["equipmentId"]=="ez-fixture"
        assert all(x["load"]==11.25 for x in actual["e"]["sets"])
        assert not errors,errors
        assert not answers,answers
        assert len(prompts)==2,prompts
if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p,p.chromium.launch(args=["--no-sandbox"]) as browser:
            for width in (320,390,430):run(browser,f"http://127.0.0.1:{server.server_port}/",width)
        print("OK barres : confirmation, total/par côté, recharge et conservation de l’historique à 320/390/430 px")
    finally:server.shutdown()
