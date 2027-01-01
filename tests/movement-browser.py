"""Isolated UI check: existing movement + a newly registered fixture without media."""
from pathlib import Path
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
from threading import Thread
from playwright.sync_api import sync_playwright, expect
import json

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "captures-v87-movement"
OUT.mkdir(exist_ok=True)
NEW = {"id":"ex-v87-fixture-new","name":"Mouvement inédit de test","sets":4,"minReps":12,
       "maxReps":15,"restSeconds":90,"perSide":False,"note":"","catalogMatch":False,
       "initialReference":None,"loadBasis":"machine","muscle":"dos"}

class Handler(SimpleHTTPRequestHandler):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,directory=str(ROOT),**kwargs)
    def log_message(self,*args): pass

def click(page, selector):
    page.locator(selector).first.click()

def run(browser, url, width, fixture):
    ctx = browser.new_context(viewport={"width":width,"height":844},is_mobile=True,
                              has_touch=True,service_workers="block")
    page = ctx.new_page()
    errors=[]
    page.on("pageerror",lambda e: errors.append(str(e)))
    page.on("dialog",lambda d: (errors.append(d.message),d.dismiss()))
    if fixture:
        def inject(route):
            response=route.fetch()
            route.fulfill(response=response,body=response.text()+
                "\nwindow.FITNESS_PROGRAM_2027.sessions['G1.1'].push("+json.dumps(NEW)+");")
        page.route("**/program-2027.js?*",inject)
    page.goto(url,wait_until="domcontentloaded")
    expect(page.locator('[data-tab="program"]').first).to_be_visible(timeout=20000)
    click(page,'[data-tab="program"]')
    click(page,'[data-do="detail:G1A"]')
    ident=NEW["id"] if fixture else "ex-developpe-incline-avec-halteres"
    click(page,'[data-exercise-id="'+ident+'"][data-do^="sheet:"]')
    dlg=page.locator('dialog[data-overlay="sheet"]')
    expect(dlg).to_be_visible()
    expect(dlg.locator('[data-movement-id="'+ident+'"]')).to_be_visible()
    expect(dlg.get_by_text("Prochain objectif",exact=True)).to_be_visible()
    expect(dlg.get_by_text("Aucune réalisation comparable enregistrée.")).to_be_visible()
    assert dlg.locator(".movement-sheet").evaluate("(el)=>el.scrollWidth<=el.clientWidth+2")
    expect(dlg.locator(".movement-technique, .fiche-visual")).to_have_count(0)
    expect(dlg.locator(".movement-synthesis")).to_be_visible()
    expect(dlg.locator(".movement-recommendations")).to_be_visible()
    assert not dlg.locator(".movement-analysis").evaluate("(el)=>el.open")
    dlg.screenshot(path=str(OUT / ("fiche-"+str(width)+(".new" if fixture else "")+".png")))
    dlg.locator(".movement-settings > summary").click()
    expect(dlg.locator('[data-field="sheetRest"]')).to_be_visible()
    dlg.locator('[data-field="sheetRest"]').fill("60")
    dlg.locator('[data-do="saveSheet"]').click()
    expect(dlg).to_have_count(0)
    click(page,'[data-exercise-id="'+ident+'"][data-do^="sheet:"]')
    expect(dlg.locator(".movement-hero")).to_contain_text("60 s")
    expect(dlg.locator(".movement-technique, .fiche-visual")).to_have_count(0)
    dlg.locator('[data-do="close"]').click()
    expect(dlg).to_have_count(0)
    click(page,'[data-tab="progress"]')
    click(page,'[data-do="insight:pview:performance"]')
    click(page,'[data-do="insight:pd:'+ident+'"]')
    click(page,'[data-exercise-id="'+ident+'"][data-do^="sheet:"]')
    expect(dlg.locator('[data-movement-id="'+ident+'"]')).to_be_visible()
    expect(dlg.locator(".movement-recommendations")).to_contain_text("Établir une référence")
    expect(dlg.locator(".movement-pace")).to_contain_text("Rythme de progression")
    dlg.locator(".movement-analysis > summary").click()
    dlg.locator(".movement-pace details > summary").click()
    dlg.locator('[data-field="paceThreshold"]').select_option("8")
    dlg.locator('[data-do^="paceSave:"]').click()
    expect(dlg).to_have_count(0)
    click(page,'[data-exercise-id="'+ident+'"][data-do^="sheet:"]')
    dlg.locator(".movement-analysis > summary").click()
    dlg.locator(".movement-pace details > summary").click()
    expect(dlg.locator('[data-field="paceThreshold"]')).to_have_value("8")
    dlg.locator(".movement-anatomy > summary").click()
    expect(dlg.locator(".movement-anatomy")).to_contain_text("Muscles principaux")
    expect(dlg.locator(".movement-anatomy-figures svg")).to_have_count(2)
    if fixture:
        dlg.locator(".movement-anatomy details > summary").click()
        dlg.locator('[data-field="muscleRole-sideDelt"]').select_option("direct")
        dlg.locator('[data-do="muscleSave:'+ident+'"]').click()
        expect(dlg.locator(".movement-anatomy")).to_contain_text("Classification personnalisée")
    else:
        expect(dlg.locator('[data-field^="muscleRole-"]')).to_have_count(0)
        expect(dlg.locator('[data-muscle-anatomy="chestUpper"][data-role="direct"]')).to_have_count(1)
    dlg.screenshot(path=str(OUT / ("anatomie-"+str(width)+(".new" if fixture else "")+".png")))
    dlg.locator('[data-do="close"]').click()
    expect(dlg).to_have_count(0)
    click(page,'[data-tab="progress"]')
    back=page.locator('[data-do="insight:pd:"]')
    if back.count(): back.first.click()
    click(page,'[data-do="insight:pview:overview"]')
    click(page,'[data-do="muscles"]')
    muscle=page.locator('dialog[data-overlay="muscles"]')
    expect(muscle).to_be_visible()
    expect(muscle.locator(".muscle-figures svg")).to_have_count(2)
    expect(muscle.locator(".muscle-detail")).to_have_count(0)
    expect(muscle.locator(".muscle-region[aria-pressed=true]")).to_have_count(0)
    expect(muscle.locator(".muscle-group[open]")).to_have_count(0)
    bounds=muscle.locator(".muscle-modal").evaluate("(e)=>{const r=e.getBoundingClientRect();return [r.top,r.bottom,innerHeight,e.scrollTop]}")
    assert bounds[0]>=8 and bounds[1]<=bounds[2]-8 and bounds[3]==0,bounds
    muscle.locator('[data-do="muscleMetric:indirect"]').click()
    expect(muscle.locator('[data-do="muscleMetric:indirect"]')).to_have_attribute("aria-pressed","true")
    muscle.locator('[data-do="musclePeriod:cycle"]').click()
    expect(muscle.get_by_text("Cycle non activé",exact=True)).to_be_visible()
    muscle.locator('[data-do="musclePeriod:week"]').click()
    muscle.locator('.muscle-region[data-do="muscleZone:rearDelt"] path').first.click(force=True)
    expect(muscle.locator(".muscle-detail")).to_contain_text("Deltoïdes postérieurs")
    muscle.locator(".muscle-modal").evaluate("(el)=>el.scrollTop=0")
    assert muscle.locator(".muscle-modal").evaluate("(el)=>el.scrollWidth<=el.clientWidth+2")
    muscle.screenshot(path=str(OUT / ("muscles-"+str(width)+(".new" if fixture else "")+".png")))
    muscle.locator('[data-do="close"]').click()
    expect(muscle).to_have_count(0)
    click(page,'[data-do="muscles"]')
    expect(muscle.locator(".muscle-detail")).to_have_count(0)
    expect(muscle.locator(".muscle-group[open]")).to_have_count(0)
    muscle.locator('[data-do="close"]').click()
    expect(muscle).to_have_count(0)
    click(page,'[data-do="insight:pview:analysis"]')
    expect(page.get_by_text("Recommandations personnalisées",exact=True)).to_be_visible()
    click(page,'[data-do="priorityMuscles"]')
    priority=page.locator('dialog[data-overlay="priorities"]')
    expect(priority.locator('[data-priority-muscle="sideDelt"]')).to_be_checked()
    priority.locator('[data-priority-muscle="frontDelt"]').check()
    priority.locator('[data-do="prioritySave"]').click()
    expect(priority).to_have_count(0)
    expect(page.locator(".recommendation-priorities")).to_contain_text("Deltoïdes antérieurs")
    click(page,'[data-do="priorityMuscles"]')
    expect(priority.locator('[data-priority-muscle="frontDelt"]')).to_be_checked()
    priority.locator('[data-do="close"]').click()
    expect(priority).to_have_count(0)
    expect(page.locator(".analysis-body")).not_to_have_attribute("open","")
    page.locator(".analysis-body > summary").click()
    expect(page.get_by_text("Analyse croisée Fitness / Sculptex",exact=True)).to_be_visible()
    expect(page.get_by_text("Aucune donnée Sculptex exploitable dans la période sélectionnée. Fitness reste utilisable seul.")).to_be_visible()
    source=page.evaluate("""() => {
      const now=new Date(),date=now.getFullYear()+"-"+String(now.getMonth()+1).padStart(2,"0")+"-"+String(now.getDate()).padStart(2,"0");
      const stamp=now.toISOString(), device_id="synthetic-sculptex";
      const records=[
        {type:"phase",data:{phase:"construction",start:date}},
        {type:"waist",data:{cm:84}},
        {type:"weight",data:{kg:88}}
      ].map(r=>({...r,id:"sculptex:"+r.type+":"+date,date,device_id,updated_at:stamp,rev:1,deleted:false}));
      const raw=JSON.stringify({schema:"kaisercrea.sync",version:1,source:"sculptex",device_id,generated_at:stamp,records});
      localStorage.setItem("kc-sync:sculptex",raw);
      window.dispatchEvent(new StorageEvent("storage",{key:"kc-sync:sculptex",newValue:raw}));
      return raw;
    }""")
    if not page.locator(".analysis-body").evaluate("e=>e.open"): page.locator(".analysis-body > summary").click()
    expect(page.get_by_text("Phase Sculptex · Construction",exact=True)).to_be_visible()
    page.get_by_text("Repères corporels",exact=True).click()
    expect(page.get_by_text("Taille · 84 cm · relevé isolé",exact=True)).to_be_visible()
    assert page.evaluate('localStorage.getItem("kc-sync:sculptex")')==source
    page.locator(".analysis-strategy > summary").click()
    expect(page.get_by_text("Stratégie et bilans de cycle",exact=True)).to_be_visible()
    click(page,'[data-do="longTermGoal"]')
    goal=page.locator('dialog[data-overlay="longTermGoal"]')
    expect(goal.locator('[data-field="goalYear"]')).to_have_value("2032")
    goal.locator('[data-field="goalYear"]').fill("2034")
    goal.locator('[data-field="goalWeight"]').fill("92")
    goal.locator('[data-field="goalFat"]').fill("")
    goal.locator('[data-do="longTermGoalSave"]').click()
    expect(goal).to_have_count(0)
    if not page.locator(".analysis-strategy").evaluate("e=>e.open"): page.locator(".analysis-strategy > summary").click()
    click(page,'[data-do="longTermGoal"]')
    expect(goal.locator('[data-field="goalYear"]')).to_have_value("2034")
    expect(goal.locator('[data-field="goalWeight"]')).to_have_value("92")
    expect(goal.locator('[data-field="goalFat"]')).to_have_value("")
    goal.locator('[data-do="close"]').click()
    expect(goal).to_have_count(0)
    page.locator(".analysis-audit > summary").click()
    click(page,'[data-do="dataAudit"]')
    audit=page.locator('dialog[data-overlay="dataAudit"]')
    expect(audit).to_contain_text("Structure de sauvegarde valide")
    expect(audit).to_contain_text("Incohérences à vérifier · 0")
    expect(audit).to_contain_text("Saisies inhabituelles · 0")
    expect(audit).to_contain_text("Configurations à compléter · 0")
    audit.locator('[data-do="close"]').click()
    expect(audit).to_have_count(0)
    assert page.evaluate('localStorage.getItem("kc-sync:sculptex")')==source
    assert not errors,errors
    ctx.close()

if __name__=="__main__":
    server=ThreadingHTTPServer(("127.0.0.1",0),Handler)
    Thread(target=server.serve_forever,daemon=True).start()
    try:
        with sync_playwright() as p:
            with p.chromium.launch(args=["--no-sandbox"]) as browser:
                url=f"http://127.0.0.1:{server.server_port}/"
                for width in (320,390,430): run(browser,url,width,False)
                run(browser,url,390,True)
        print("Fiches dynamiques : catalogue, mouvement inédit sans média, réglage, accès Progression, 320/390/430 px.")
    finally:
        server.shutdown()
