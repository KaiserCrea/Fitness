"""V86 -> V87 isolated production-shell migration and cross-app checks."""
from pathlib import Path
import sys
from playwright.sync_api import sync_playwright, expect
from recette import (serve, start_page, ready, f_tab, f_action, f_session,
                     snapshot, s_reset, assert_no_foreign_cache, record_sets)
from v80 import upgrade
ROOT=Path.cwd()
OUT=ROOT/"captures-v87-release"
OUT.mkdir(exist_ok=True)

def run(browser):
    errors=[]
    with serve(ROOT/"baseline-v86", ROOT/"sculptex-v35") as (origin,versions,_), browser.new_context(
      viewport={"width":390,"height":844},is_mobile=True,has_touch=True,timezone_id="Europe/Paris",
      accept_downloads=True) as ctx:
        page=start_page(ctx,"Fitness",origin,"2027-01-04",errors)
        ready(page,"Fitness")
        f_action(page,"start")
        f_action(page,"detail:G1A")
        f_action(page,"begin:G1A")
        f_action(page,"warmup:continue")
        record_sets(page,[10]*4,28)
        f_action(page,"finish")
        page.locator('[data-tab="history"].on').wait_for()
        seed=page.evaluate("""async()=>{
          const store=await cycleStore(),s=await store.read();
          s.visits=['2026-02-09','2026-02-11'];
          s.archive.history=[{id:'v87-archive-fixture',date:'2026-02-09',exercises:[]}];
          await store.save(verifyCycle(s));return s;
        }""")
        assert len(seed["logs"])==1
        page=upgrade(page,origin,"2027-01-04",versions,ROOT,87,errors,cache_name="fitness-2027-v87-final")
        assert snapshot(page)==seed
        for width in (320,390,430):
            page.set_viewport_size({"width":width,"height":844})
            styles=[]
            for tab in ("today","program","progress","history"):
                f_tab(page,tab)
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"),(width,tab)
                styles.append(page.locator('.bottom-nav button.on').evaluate("""e=>[
                  getComputedStyle(e.closest('nav')).borderBottomColor,
                  getComputedStyle(e,'::after').backgroundImage,
                  getComputedStyle(e.querySelector('.nav-ico .icon')).filter]"""))
                if width==390: page.screenshot(path=str(OUT/(tab+".png")),animations="disabled")
            assert all(x==styles[0] for x in styles),styles
        page.set_viewport_size({"width":390,"height":844})
        sc=start_page(ctx,"sculptex",origin,"2027-01-04",errors)
        sc.wait_for_function("typeof kcSync==='function'")
        s_reset(sc)
        sc.evaluate("""()=>{S.weights=[{d:'2027-01-04',kg:88}];S.meas=[{d:'2027-01-04',arm_l:40}];save()}""")
        sc.wait_for_function("""()=>JSON.parse(localStorage.getItem('kc-sync:sculptex')||'{}').records?.some(r=>r.type==='weight'&&!r.deleted)""")
        ready(sc,"sculptex")
        sc.wait_for_function("""()=>kcInbox('session').length>=1""")
        f_tab(page,"progress")
        f_action(page,"insight:pview:analysis")
        expect(page.get_by_text("Analyse croisée Fitness / Sculptex",exact=True)).to_be_visible()
        expect(page.get_by_text("Dernière pesée Sculptex · 88 kg · 2027-01-04",exact=True)).to_be_visible()
        before=page.evaluate('localStorage.getItem("kc-sync:sculptex")')
        f_action(page,"dataAudit")
        expect(page.locator('dialog[data-overlay="dataAudit"]')).to_contain_text("Structure de sauvegarde valide")
        f_action(page,"close")
        assert page.evaluate('localStorage.getItem("kc-sync:sculptex")')==before
        assert snapshot(page)["logs"]==seed["logs"]
        # Use the actual equipment editor, then check saved data and reload.
        f_tab(page,"program")
        # Open via normal action dispatch using existing DOM button where visible.
        trigger=page.locator('[data-do="equipment"]')
        if not trigger.count():
            f_action(page,"programMode:manage")
        f_action(page,"equipment")
        f_action(page,"equipmentNew:cable")
        page.locator('[data-field="equipmentName"]').fill("Poulie test")
        # Real local OCR through the camera file input, not a mock OCR result.
        page.locator("[data-equipment-photo] > summary").click()
        photo=page.evaluate("""async()=> {
          const c=document.createElement("canvas");c.width=440;c.height=460;
          const x=c.getContext("2d");x.fillStyle="#fff";x.fillRect(0,0,c.width,c.height);
          x.fillStyle="#111";x.font="bold 64px Arial";x.textAlign="center";
          ["20","22.5","27.5"].forEach((v,i)=>x.fillText(v,220,90+i*130));
          return Array.from(new Uint8Array(await (await new Promise(ok=>c.toBlob(ok,"image/png"))).arrayBuffer()));
        }""")
        page.locator('[data-field="equipmentPhoto"]').set_input_files({"name":"poulie-test.png","mimeType":"image/png","buffer":bytes(photo)})
        page.locator('[data-field="equipmentKg"]').check()
        f_action(page,"equipmentScan")
        expect(page.locator('[data-field="equipmentDetected"]')).to_have_value("20 ; 22,5 ; 27,5",timeout=90000)
        page.locator('[data-field="equipmentOCRConfirmed"]').check()
        f_action(page,"equipmentUseScan")
        expect(page.locator('[data-field="equipmentLoads"]')).to_have_value("20 ; 22,5 ; 27,5")
        f_action(page,"equipmentSave:cable:")
        expect(page.locator('dialog[data-overlay="equipment"]')).to_contain_text("Poulie test")
        f_action(page,"close")
        saved=snapshot(page)
        assert saved["equipment"]["items"][0]["loads"]==[20,22.5,27.5]
        assert saved["logs"]==seed["logs"]
        # Real backup export and restore validation, no write to Sculptex.
        with page.expect_download() as downloaded:
            page.locator('[data-do="export"]').first.click()
        import json
        backup=json.loads(Path(downloaded.value.path()).read_text())
        assert backup["data"]["equipment"]==saved["equipment"]
        assert backup["data"]["logs"]==seed["logs"]
        assert page.evaluate("(b)=>{verifyCycle(b.data);return true}",backup)
        assert_no_foreign_cache(page,origin)
        ctx.set_offline(True)
        page.reload(wait_until="domcontentloaded")
        f_tab(page,"progress")
        f_action(page,"insight:pview:analysis")
        expect(page.get_by_text("Stratégie et bilans de cycle",exact=True)).to_be_visible()
        f_action(page,"dataAudit")
        expect(page.locator('dialog[data-overlay="dataAudit"]')).to_contain_text("Structure de sauvegarde valide")
        f_action(page,"close")
        # Warm OCR cache must support a new recognition with no connectivity.
        offline=page.evaluate("""async(bytes)=> {
          const f=new File([new Uint8Array(bytes)],"poulie-test.png",{type:"image/png"});
          return (await FitnessLoadOCR.recognize(f)).loads;
        }""",photo)
        assert offline==[20,22.5,27.5],offline
        assert snapshot(page)["equipment"]==saved["equipment"]
        assert snapshot(page)["logs"]==seed["logs"]
        assert not errors,errors
        print("OK migration V86 -> V87, historique et archives, Sculptex V35, équipement, sauvegarde, hors connexion, mobile 320/390/430",flush=True)

if __name__=="__main__":
    with sync_playwright() as p,p.chromium.launch(args=["--no-sandbox"]) as browser:
        run(browser)
