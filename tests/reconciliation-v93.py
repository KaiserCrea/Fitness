"""V92 -> V93: confirmed historical equipment, independent prescriptions, offline and undo."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect
ROOT=Path.cwd()
sys.path.insert(0,str(ROOT/"tests/cross"))
from recette import serve,start_page,ready,f_action,f_tab,snapshot
from v80 import upgrade
OUT=ROOT/"captures-v93-reconciliation"
OUT.mkdir(exist_ok=True)
ID="ex-developpe-incline-avec-halteres"
def run(browser):
    errors=[]
    with serve(ROOT/"baseline-v92",ROOT) as (origin,versions,_),browser.new_context(
      viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Europe/Paris") as ctx:
        page=start_page(ctx,"Fitness",origin,"2027-01-18",errors)
        ready(page,"Fitness")
        expect(page.locator('[data-tab="today"]')).to_be_visible()
        seed=page.evaluate("""async()=>{
          const store=await cycleStore(),s=await store.read(),S=FITNESS_SESSION_2027,U=FitnessUsage,M=FitnessEquipment;
          const id="ex-developpe-incline-avec-halteres";
          s.calendar="civil-monday";s.start="2027-01-04";s.logs=[];
          let row;
          for(const [code,day,week,reps] of [["G1A","2027-01-04",1,[12,12,12,10]],["FULL MIX 1","2027-01-08",1,[12,12,11]],["G1B","2027-01-11",2,[12,12,12,11]],["FULL MIX 1","2027-01-15",2,[12,12,12]]]){
            const at=Date.parse(day+"T09:00:00Z");
            const h={...S.start(code,at),date:day,week};
            const index=h.exercises.findIndex(e=>e.id===id);
            if(index<0||h.exercises[index].sets.length!==reps.length)throw Error("Prescription fixture inattendue");
            row=h.exercises[index];
            reps.forEach((r,k)=>S.record(h,index,k,r,30,at+1000+k));
            if(day==="2027-01-15"){
              const j=h.exercises.findIndex(e=>e.id==="ex-flexion-laterale-avec-kettlebell"), old=h.exercises[j];
              old.target="12–15";
              old.sets.forEach((set,k)=>S.record(h,j,k,20,8,at+2000+k));
              old.attempt=U.assess(old,{load:8,reps:15},10);
              s.loadSteps={...s.loadSteps,[U.profile(old)]:10};
            }
            h.exercises.forEach((e,j)=>e.sets.forEach((set,k)=>{if(set.reps===null)S.skip(h,j,k);}));
            s.logs.push(S.finish(h,at+3600000));
          }
          s.equipment=M.assign(M.put(M.empty(),{id:"db-v92",name:"Haltères Basic Fit",type:"dumbbells",loads:[25,30,32]}),M.linkProfile(row),["db-v92"]);
          s.loadSteps={...s.loadSteps,[U.profile(row)]:32};s.visits=["2026-02-09"];
          await store.save(verifyCycle(s));return s;
        }""")
        page=upgrade(page,origin,"2027-01-18",versions,ROOT,93,errors,cache_name="fitness-2027-v93-final")
        assert snapshot(page)==seed
        f_tab(page,"progress")
        page.locator('[data-do="insight:pview:analysis"]').click()
        page.locator('[data-do="insight:ap:month"]').click()
        expect(page.locator(".analysis-dashboard")).to_be_visible()
        expect(page.locator(".analysis-performances")).not_to_have_attribute("open","")
        page.locator(".analysis-performances > summary").click()
        expect(page.locator(".analysis-last")).to_contain_text("Flexions latérales avec kettlebell")
        expect(page.locator(".analysis-last")).to_contain_text("20 / 20 / 20 / 20")
        expect(page.locator(".analysis-last")).to_contain_text("15–20")
        expect(page.locator(".analysis-current-goal")).to_contain_text("4 × 15")
        expect(page.locator(".analysis-current-goal")).not_to_contain_text("18 kg")
        page.locator(".analysis-last [data-do^=\"sheet:\"]").click()
        compare=page.locator('dialog[data-overlay="sheet"]')
        expect(compare.locator(".movement-goal-main")).to_contain_text("4 × 15")
        expect(compare.locator(".movement-goal-main")).not_to_contain_text("18 kg")
        compare.locator('[data-do="close"]').click()
        page.screenshot(path=str(OUT/"analyse.png"))
        assert snapshot(page)==seed
        def sheet(code):
            f_tab(page,"program")
            f_action(page,"detail:"+code)
            page.locator('[data-exercise-id="'+ID+'"][data-do^="sheet:"]').first.click()
            dlg=page.locator('dialog[data-overlay="sheet"]')
            expect(dlg).to_be_visible()
            return dlg
        dlg=sheet("G1A")
        expect(dlg.locator(".movement-status")).to_contain_text("0 séances comparables")
        expect(dlg.locator(".movement-reconcile")).to_contain_text("2 performance(s) à confirmer")
        dlg.locator(".movement-reconcile details > summary").first.click()
        expect(dlg.locator(".movement-reconcile [data-reconcile-key][type=checkbox]")).to_have_count(2)
        dlg.locator('.movement-reconcile [data-do="reconcileAll"]').click()
        dlg.locator('.movement-reconcile [data-do="reconcileSave"]').click()
        expect(dlg.locator(".movement-reconcile")).to_have_count(0)
        expect(dlg.locator(".movement-status")).to_contain_text("2 séances comparables")
        expect(dlg.locator(".movement-status")).to_contain_text("Progression")
        expect(dlg.locator(".movement-reps")).to_have_text("12 / 12 / 12 / 12")
        expect(dlg.locator(".movement-goal-main")).to_contain_text("30 kg par main")
        expect(dlg.locator(".movement-maturity")).to_contain_text("Rythme en apprentissage")
        state=snapshot(page)
        assert state["logs"]==seed["logs"] and state["equipment"]==seed["equipment"]
        assert state["loadSteps"]==seed["loadSteps"] and len(state["equipmentReconciliations"])==2
        dlg.locator(".movement-history > summary").click()
        expect(dlg.locator(".movement-history > .movement-history-row")).to_have_count(2)
        expect(dlg.locator(".movement-other-history")).to_contain_text("Autres protocoles · 2")
        assert not dlg.locator(".movement-other-history").evaluate("e=>e.open")
        expect(dlg.locator(".movement-other-reconcile")).to_contain_text("2")
        dlg.screenshot(path=str(OUT/"g1-historique.png"))
        dlg.locator(".movement-settings > summary").click()
        expect(dlg.locator(".automatic-step")).to_contain_text("Paliers automatiques")
        expect(dlg.locator('[data-field="sheetStep"]')).to_have_count(0)
        checkbox=dlg.locator("[data-equipment-id][type=checkbox]").first
        assert checkbox.evaluate("e=>e.getBoundingClientRect().width")<=22
        dlg.screenshot(path=str(OUT/"materiel.png"))
        dlg.locator('[data-do="close"]').click()
        dlg=sheet("FULL MIX 1")
        expect(dlg.locator(".movement-reconcile")).to_contain_text("2 performance(s) à confirmer")
        dlg.locator(".movement-reconcile details > summary").click()
        dlg.locator('.movement-reconcile [data-do="reconcileAll"]').click()
        dlg.locator('.movement-reconcile [data-do="reconcileSave"]').click()
        expect(dlg.locator(".movement-reconcile")).to_have_count(0)
        expect(dlg.locator(".movement-status")).to_contain_text("2 séances comparables")
        expect(dlg.locator(".movement-goal-main")).to_contain_text("32 kg par main")
        dlg.locator('[data-do="close"]').click()
        dlg=sheet("G1A")
        dlg.locator(".movement-history > summary").click()
        dlg.locator('[data-do^="movementPerformance:"]').click()
        expect(page.locator('select[data-insight-date="protocol"]')).to_have_value(seed["logs"][2]["sessionId"])
        page.locator('[data-do="insight:ps:history"]').click()
        expect(page.get_by_text("Historique du protocole sélectionné")).to_be_visible()
        expect(page.locator(".movement-other-history")).to_contain_text("Autres protocoles · 2")
        assert not page.locator(".movement-other-history").evaluate("e=>e.open")
        ctx.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        expect(page.locator('[data-tab="program"]')).to_be_visible(timeout=20000)
        dlg=sheet("G1A")
        expect(dlg.locator(".movement-status")).to_contain_text("2 séances comparables")
        dlg.locator(".movement-settings > summary").click()
        dlg.locator(".movement-confirmed-history > summary").click()
        dlg.locator('[data-do="reconcileUndo"]').first.click()
        expect(dlg.locator(".movement-reconcile")).to_contain_text("1 performance(s) à confirmer")
        expect(dlg.locator(".movement-status")).to_contain_text("1 séance comparable")
        expect(dlg.locator(".movement-status")).to_contain_text("Référence établie")
        state=snapshot(page)
        assert state["logs"]==seed["logs"] and len(state["equipmentReconciliations"])==3
        assert not errors,errors
        print("OK V92→V93, historique brut préservé, G1/FM1 séparés, matériel confirmé et annulable hors connexion.",flush=True)
if __name__=="__main__":
    with sync_playwright() as p,p.chromium.launch(args=["--no-sandbox"]) as browser:
        run(browser)
